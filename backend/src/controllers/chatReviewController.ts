import { Request, Response } from "express";
import { Prisma, Role, ScanReviewStatus } from "@prisma/client";
import { z } from "zod";
import prisma from "../config/prisma";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { ApiError } from "../utils/ApiError";
import { farmScope } from "../lib/jurisdiction";
import { unpackProof } from "../lib/chatGrounding";
import { isAdvice, MIN_REVIEWS_FOR_FARMERS, tallyReviews } from "../lib/chatReview";
import { NotificationService } from "../services/notification.service";

/** Maisy's answers to farmers in the caller's area. */
function answerScope(user: NonNullable<Request["user"]>): Prisma.ChatMessageWhereInput {
  const scope = farmScope(user);
  return {
    role: "assistant",
    user: { role: Role.FARMER, ...(Object.keys(scope).length > 0 && { farms: { some: scope } }) },
  };
}

/** GET /api/v1/ai/chat/review-queue?limit=20 — answers no technician has checked yet, newest first. */
export const listChatReviewQueue = asyncHandler(async (req: Request, res: Response) => {
  const limit = Math.min(Number(req.query["limit"]) || 20, 50);
  const candidates = await prisma.chatMessage.findMany({
    where: { ...answerScope(req.user!), reviewStatus: null },
    orderBy: { createdAt: "desc" },
    take: limit * 3, // some are greetings and are skipped
    include: { user: { select: { firstName: true, lastName: true } } },
  });
  const answers = candidates.filter((m) => isAdvice(m.sources)).slice(0, limit);

  // The farmer's question is the message just before the answer, in the same conversation.
  const items = await Promise.all(
    answers.map(async (m) => {
      const question = await prisma.chatMessage.findFirst({
        where: {
          userId: m.userId,
          cropCycleId: m.cropCycleId,
          role: "user",
          createdAt: { lte: m.createdAt },
        },
        orderBy: { createdAt: "desc" },
        select: { content: true },
      });
      return {
        id: m.id,
        question: question?.content ?? null,
        answer: m.content,
        ...unpackProof(m.sources),
        createdAt: m.createdAt,
        farmer: { firstName: m.user.firstName, lastName: m.user.lastName },
      };
    }),
  );
  sendSuccess(res, 200, { data: { answers: items } });
});

const reviewSchema = z
  .object({
    verdict: z.enum(["CORRECT", "WRONG"]),
    note: z.string().trim().max(1000, "Masyadong mahaba ang paliwanag.").optional(),
  })
  .refine((v) => v.verdict === "CORRECT" || (v.note?.length ?? 0) >= 5, {
    message: "Isulat kung ano ang mali at ang tamang payo.",
    path: ["note"],
  });

/** PATCH /api/v1/ai/chat/:messageId/review — Tama, or May mali with the correction. */
export const reviewChatAnswer = asyncHandler(async (req: Request, res: Response) => {
  const parsed = reviewSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    throw ApiError.badRequest("Kulang ang pagsusuri.", parsed.error.flatten().fieldErrors);
  }
  const id = req.params["messageId"] as string;
  const message = await prisma.chatMessage.findFirst({
    where: { id, ...answerScope(req.user!) },
    select: { id: true, userId: true, cropCycleId: true, reviewStatus: true, reviewNote: true },
  });
  if (!message) throw ApiError.notFound("Hindi nakita ang sagot.");

  const wrong = parsed.data.verdict === "WRONG";
  const note = parsed.data.note || null;
  const updated = await prisma.chatMessage.update({
    where: { id },
    data: {
      reviewStatus: wrong ? ScanReviewStatus.CORRECTED : ScanReviewStatus.CONFIRMED,
      reviewNote: note,
      reviewedById: req.user!.id,
      reviewedAt: new Date(),
    },
    select: { id: true, reviewStatus: true, reviewNote: true, reviewedAt: true },
  });

  // The farmer may already be following the advice, so tell them right away.
  const correctionChanged = wrong && (message.reviewStatus !== "CORRECTED" || message.reviewNote !== note);
  if (correctionChanged) {
    void NotificationService.notifyUser(message.userId, {
      type: "CHAT_CORRECTION",
      title: "May pagwawasto sa sagot ni Maisy",
      body: `Sinuri ng technician ang isang sagot ni Maisy at may mali ito: ${note!.slice(0, 160)}`,
      data: { chatMessageId: id, ...(message.cropCycleId && { cropCycleId: message.cropCycleId }) },
    });
  }
  sendSuccess(res, 200, { data: { review: updated } });
});

/**
 * GET /api/v1/ai/chat/accuracy — how often technicians found Maisy's answers correct.
 * The same province-wide figure for everyone; staff also get how many wait in their area.
 */
export const getChatAccuracy = asyncHandler(async (req: Request, res: Response) => {
  const user = req.user!;
  const reviewedRows = await prisma.chatMessage.findMany({
    where: { role: "assistant", reviewStatus: { not: null }, user: { role: Role.FARMER } },
    select: { reviewStatus: true, sources: true },
  });
  const tally = tallyReviews(reviewedRows);

  let pending: number | null = null;
  if (user.role !== Role.FARMER) {
    const waiting = await prisma.chatMessage.findMany({
      where: { ...answerScope(user), reviewStatus: null },
      select: { sources: true },
      take: 2000,
    });
    pending = waiting.filter((m) => isAdvice(m.sources)).length;
  }

  sendSuccess(res, 200, {
    data: { ...tally, pending, minimumForFarmers: MIN_REVIEWS_FOR_FARMERS },
  });
});
