import { Request, Response } from "express";
import { RagService, type RetrievedChunk } from "../services/rag.service";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { ApiError } from "../utils/ApiError";
import { AiUnavailableError, generateWithFallback } from "../lib/gemini";
import { z } from "zod";
import { Prisma, Role } from "@prisma/client";
import prisma from "../config/prisma";
import { assertChatQuota } from "../lib/aiQuota";
import { farmScope } from "../lib/jurisdiction";
import { farmContextText, technicianPassages } from "../lib/farmRecords";
import {
  buildChatPrompt,
  CHAT_MAX_OUTPUT_TOKENS,
  CHAT_LANGUAGES,
  toChatLanguage,
  groundAnswer,
  packProof,
  passageOnlyAnswer,
  pickChatChunks,
  unpackProof,
  withoutCitations,
} from "../lib/chatGrounding";

// ── Input schema ──────────────────────────────────────────────────────────────

const ragChatSchema = z.object({
  prompt: z.string().trim().min(1, "prompt is required").max(2000),
  cropCycleId: z.string().optional(),
  /** The farmer's backup language, used when the question's own language is unclear; remembered on their profile. */
  language: z.enum(CHAT_LANGUAGES).optional(),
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
  sendSuccess(res, 200, {
    data: {
      messages: messages.map(({ reviewStatus, reviewNote, reviewedAt, reviewedById: _by, ...m }) => ({
        ...m,
        ...unpackProof(m.sources),
        review: reviewStatus ? { status: reviewStatus, note: reviewNote, at: reviewedAt } : null,
      })),
    },
  });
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
    const profile = req.user!.farmerProfile;
    const language = parseResult.data.language ?? toChatLanguage(profile?.preferredLanguage);
    // Remembering the language never holds up the answer.
    if (profile && parseResult.data.language && profile.preferredLanguage !== language) {
      void prisma.farmerProfile
        .update({ where: { userId }, data: { preferredLanguage: language } })
        .catch((e: unknown) => console.warn("[RAG] Could not save the language choice:", e));
    }

    // These do not depend on each other, so they run at the same time.
    // If the farmer is over the daily limit, assertChatQuota rejects and so does the whole step.
    const [, history, knowledgeChunks, farmContext] = await Promise.all([
      assertChatQuota(userId),
      prisma.chatMessage.findMany({
        where: { userId, cropCycleId: cropCycleId ?? null },
        orderBy: { createdAt: "desc" },
        take: HISTORY_TURNS,
        select: { role: true, content: true },
      }),
      // 1. Relevant knowledge (top 4 chunks, without the loose matches)
      RagService.retrieveRelevantChunks(prompt, 4)
        .then(pickChatChunks)
        .catch((err: unknown): RetrievedChunk[] => {
          console.warn("⚠️ [RAG] Vector retrieval failed, proceeding with direct context:", err);
          return [];
        }),
      // 2. The farm's records, when the question is about a crop cycle
      cropCycleId ? RagService.buildFarmContext(cropCycleId, userId) : Promise.resolve(null),
    ]);
    const historyText = history
      .reverse()
      .map((m) => `${m.role === "user" ? "Magsasaka" : "Maisy"}: ${withoutCitations(m.content).slice(0, 600)}`)
      .join("\n");

    // Saved after the history was read, so the question is not in its own history.
    // Awaited before the answer is saved, so the two stay in order.
    const userSaved = saveChatMessage(userId, cropCycleId, "user", prompt);

    // 3. Build grounded system prompt
    // The technician's advice goes first: it is about this very farm.
    const passages = [...technicianPassages(farmContext), ...knowledgeChunks];
    const systemPrompt = buildChatPrompt({
      chunks: passages,
      farmText: farmContextText(farmContext),
      historyText,
      question: prompt,
      language,
    });

    // 4. Call Gemini (retries + backup models when busy)
    try {
      const result = await generateWithFallback({
        contents: systemPrompt,
        // Room for 6 steps plus the proof lines; stops a runaway answer.
        config: { maxOutputTokens: CHAT_MAX_OUTPUT_TOKENS },
      });
      const grounded = groundAnswer(result.text, passages);
      await userSaved;
      await saveChatMessage(userId, cropCycleId, "assistant", grounded.answer, packProof(grounded));
      return sendSuccess(res, 200, {
        data: {
          ...grounded,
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
      await userSaved;
      if (knowledgeChunks.length > 0) {
        const fallback = passageOnlyAnswer(knowledgeChunks);
        await saveChatMessage(userId, cropCycleId, "assistant", fallback.answer, packProof(fallback));
        return sendSuccess(res, 200, {
          data: {
            ...fallback,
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
