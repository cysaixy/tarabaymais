import { Request, Response } from "express";
import { RagService } from "../services/rag.service";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { ApiError } from "../utils/ApiError";
import { AiUnavailableError, generateWithFallback } from "../lib/gemini";
import { z } from "zod";
import { Prisma, Role } from "@prisma/client";
import prisma from "../config/prisma";
import { assertChatQuota } from "../lib/aiQuota";
import { farmScope } from "../lib/jurisdiction";

// ── Input schema ──────────────────────────────────────────────────────────────

const ragChatSchema = z.object({
  prompt: z.string().trim().min(1, "prompt is required").max(2000),
  cropCycleId: z.string().optional(),
});

/** Last few turns sent back to the model so follow-up questions make sense. */
const HISTORY_TURNS = 6;

async function saveChatMessage(
  userId: string,
  cropCycleId: string | undefined,
  role: "user" | "assistant",
  content: string,
  sources?: unknown,
): Promise<void> {
  await prisma.chatMessage
    .create({
      data: {
        userId,
        cropCycleId: cropCycleId ?? null,
        role,
        content,
        ...(sources !== undefined && { sources: sources as Prisma.InputJsonValue }),
      },
    })
    .catch((e: unknown) => console.warn("[RAG] Could not save chat message:", e));
}

/**
 * GET /api/v1/ai/chat/history?cropCycleId=&farmerId=
 * Farmers read their own history. Staff may pass farmerId to see what the
 * AI told a farmer (useful before answering a consultation).
 */
export const getChatHistory = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user!;
  const cropCycleId = (req.query["cropCycleId"] as string | undefined) || undefined;
  const requestedFarmer = (req.query["farmerId"] as string | undefined) || undefined;
  const userId = user.role === Role.FARMER || !requestedFarmer ? user.id : requestedFarmer;

  if (userId !== user.id) {
    const visible = await prisma.farm.count({ where: { farmerId: userId, ...farmScope(user) } });
    if (visible === 0) throw ApiError.forbidden("Farmer is outside your municipality.");
  }

  const messages = await prisma.chatMessage.findMany({
    where: { userId, ...(cropCycleId ? { cropCycleId } : {}) },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  sendSuccess(res, 200, { data: { messages } });
});

/** DELETE /api/v1/ai/chat/history?cropCycleId= — farmer clears their own chat. */
export const clearChatHistory = asyncHandler(async (req: Request, res: Response) => {
  const cropCycleId = (req.query["cropCycleId"] as string | undefined) || undefined;
  const { count } = await prisma.chatMessage.deleteMany({
    where: { userId: req.user!.id, ...(cropCycleId ? { cropCycleId } : {}) },
  });
  sendSuccess(res, 200, { data: { deleted: count } });
});

// ── Controller ────────────────────────────────────────────────────────────────

/** POST /api/v1/ai/chat */
export const handleRagChat = asyncHandler(
  async (req: Request, res: Response) => {
    const parseResult = ragChatSchema.safeParse(req.body);
    if (!parseResult.success) {
      throw ApiError.badRequest(
        "Invalid request body",
        parseResult.error.flatten().fieldErrors,
      );
    }

    const { prompt, cropCycleId } = parseResult.data;
    const userId = req.user!.id;

    await assertChatQuota(userId);

    const history = await prisma.chatMessage.findMany({
      where: { userId, cropCycleId: cropCycleId ?? null },
      orderBy: { createdAt: "desc" },
      take: HISTORY_TURNS,
      select: { role: true, content: true },
    });
    const historyText = history
      .reverse()
      .map((m) => `${m.role === "user" ? "Magsasaka" : "Maisy"}: ${m.content.slice(0, 600)}`)
      .join("\n");

    await saveChatMessage(userId, cropCycleId, "user", prompt);

    // 1. Fetch relevant vector knowledge (top 4 chunks)
    let knowledgeChunks: any[] = [];
    try {
      knowledgeChunks = await RagService.retrieveRelevantChunks(prompt, 4);
    } catch (err) {
      console.warn("⚠️ [RAG] Vector retrieval failed, proceeding with direct context:", err);
    }

    // 2. Optionally enrich with farm context if a crop cycle is provided
    let farmContext = null;
    if (cropCycleId && userId) {
      farmContext = await RagService.buildFarmContext(cropCycleId, userId);
    }

    // 3. Build grounded system prompt
    const contextText = knowledgeChunks
      .map(
        (c, idx) =>
          `[Source ${idx + 1}: ${c.title} (${c.source})]\n${c.content}`,
      )
      .join("\n\n");

    const farmText = farmContext
      ? `FARM CONTEXT:
        - Location: ${farmContext.location}
        - Crop Variety: ${farmContext.variety}
        - Age: ${farmContext.daysAfterPlanting} Days After Planting (DAP)
        - Recent Field Observations: ${JSON.stringify(farmContext.recentObservations)}`
      : "FARM CONTEXT: None provided.";

    const systemPrompt = `You are Tarabay-Mais AI, an agricultural decision-support assistant for corn farmers in Cagayan, Philippines.
Use the provided official knowledge sources and farm context to answer the farmer's question.

SAFETY RULES:
- Provide causes, potential issues, and general guidance.
- DO NOT prescribe exact pesticide/chemical dosage prescriptions autonomously. Suggest field inspection or expert validation if severe.
- Speak in clear, accessible language (Tagalog/Filipino or English as preferred by the user).

OFFICIAL KNOWLEDGE SOURCES:
${contextText || "No specific document retrieved."}

${farmText}

RECENT CONVERSATION:
${historyText || "None."}

FARMER QUESTION:
${prompt}`;

    const sources = knowledgeChunks.map((c) => ({ title: c.title, source: c.source }));

    // 4. Call Gemini (retries + backup models when busy)
    try {
      const result = await generateWithFallback({ contents: systemPrompt });
      await saveChatMessage(userId, cropCycleId, "assistant", result.text, sources);
      return sendSuccess(res, 200, {
        data: {
          answer: result.text,
          sources,
          farmContextUsed: !!farmContext,
          model: result.model,
        },
      });
    } catch (error) {
      if (!(error instanceof AiUnavailableError)) {
        // Config / request problems: keep details in the server log, not in the farmer's chat.
        console.error("[RAG] AI request failed:", error);
        throw new ApiError(502, "May problema sa AI ngayon. Pakisubukan muli mamaya.", {
          code: "AI_ERROR",
        });
      }
      console.warn("[RAG] All AI models busy:", error.lastError);

      // Every model is busy. If the knowledge base had relevant DA guidance,
      // share it directly (clearly labelled) instead of leaving the farmer with nothing.
      const relevant = knowledgeChunks.filter(
        (c) => typeof c.similarity !== "number" || c.similarity >= MIN_FALLBACK_SIMILARITY,
      );
      if (relevant.length > 0) {
        const answer = buildKnowledgeFallbackAnswer(relevant);
        const fallbackSources = relevant.map((c) => ({ title: c.title, source: c.source }));
        await saveChatMessage(userId, cropCycleId, "assistant", answer, fallbackSources);
        return sendSuccess(res, 200, {
          data: {
            answer,
            sources: fallbackSources,
            farmContextUsed: false,
            fallback: true,
          },
        });
      }

      throw new ApiError(
        503,
        "Maraming gumagamit kay Maisy ngayon. Pakisubukan muli pagkalipas ng ilang minuto.",
        { code: "AI_BUSY" },
      );
    }
  },
);

/** Knowledge-base matches below this similarity are too loose to show on their own. */
const MIN_FALLBACK_SIMILARITY = 0.55;
const MAX_FALLBACK_CHARS_PER_SOURCE = 700;

/** Plain answer made only of official knowledge-base text, used when the AI is unavailable. */
function buildKnowledgeFallbackAnswer(
  chunks: Array<{ title: string; content: string }>,
): string {
  const sections = chunks.slice(0, 2).map((c) => {
    const text = c.content.replace(/\s+/g, " ").trim();
    const clipped =
      text.length > MAX_FALLBACK_CHARS_PER_SOURCE
        ? `${text.slice(0, MAX_FALLBACK_CHARS_PER_SOURCE).replace(/\s+\S*$/, "")}…`
        : text;
    return `**${c.title}**\n${clipped}`;
  });
  return [
    "Maraming gumagamit sa AI ngayon, kaya hindi kita masagot nang buo. Narito muna ang nakita ko sa gabay ng DA tungkol sa tanong mo:",
    ...sections,
    "Subukan muling magtanong pagkalipas ng ilang minuto para sa mas detalyadong sagot. Kung malala ang problema, humingi ng tulong sa inyong technician.",
  ].join("\n\n");
}
