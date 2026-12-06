/**
 * Technician checks of Maisy's chat answers, and the accuracy they add up to.
 * Backed by GET /ai/chat/accuracy (everyone), GET /ai/chat/review-queue and
 * PATCH /ai/chat/:messageId/review (staff only, limited to their area).
 */
import { api } from "../lib/api";
import type { ChatGrounding, RagChatSource } from "./ai.service";

interface Tally {
  reviewed: number;
  correct: number;
  /** Percent correct; null before any check. */
  accuracy: number | null;
}

export interface ChatAccuracy extends Tally {
  wrong: number;
  /** Answers waiting for a check in the technician's area; null for farmers. */
  pending: number | null;
  /** Farmers see the percentage only from this many checks. */
  minimumForFarmers: number;
  byGrounding: Record<ChatGrounding | "OLD", Tally>;
}

export interface ChatAnswerToReview {
  id: string;
  question: string | null;
  answer: string;
  sources: RagChatSource[];
  grounding: ChatGrounding | null;
  createdAt: string;
  farmer: { firstName: string; lastName: string };
}

export const getChatAccuracy = async (): Promise<ChatAccuracy> => {
  const { data } = await api.get<{ data: ChatAccuracy }>("/ai/chat/accuracy");
  return data.data;
};

export const getChatReviewQueue = async (limit = 20): Promise<ChatAnswerToReview[]> => {
  const { data } = await api.get<{ data: { answers: ChatAnswerToReview[] } }>("/ai/chat/review-queue", {
    params: { limit },
  });
  return data.data.answers;
};

export const reviewChatAnswer = async (
  messageId: string,
  body: { verdict: "CORRECT" } | { verdict: "WRONG"; note: string },
): Promise<void> => {
  await api.patch(`/ai/chat/${messageId}/review`, body);
};
