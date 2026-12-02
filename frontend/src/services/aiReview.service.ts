/**
 * Technician review of AI leaf-scan results, and how often the AI was right.
 * Backed by GET /ai/scans/accuracy, GET /ai/scans/review-queue and
 * PATCH /ai/scans/:scanId/review (staff only, limited to their area).
 */
import { api } from "../lib/api";

export interface AiAccuracy {
  reviewed: number;
  confirmed: number;
  corrected: number;
  pending: number;
  /** Percent of reviewed scans the technician agreed with; null before any review. */
  accuracy: number | null;
  topCorrections: { aiSaid: string | null; technicianSaid: string | null; count: number }[];
}

export interface ReviewScan {
  id: string;
  diagnosis: string | null;
  severity?: string | null;
  confidence?: number | string | null;
  verdict?: string | null;
  createdAt: string;
  farmer?: { id: string; firstName: string; lastName: string } | null;
  observation?: { id: string; imageUrl: string | null; title: string | null } | null;
}

export const getAiAccuracy = async (): Promise<AiAccuracy> => {
  const { data } = await api.get<{ data: AiAccuracy }>("/ai/scans/accuracy");
  return data.data;
};

export const getReviewQueue = async (limit = 30): Promise<ReviewScan[]> => {
  const { data } = await api.get<{ data: { scans: ReviewScan[] } }>("/ai/scans/review-queue", {
    params: { limit },
  });
  return data.data.scans;
};

export const reviewScan = async (
  scanId: string,
  body:
    | { reviewStatus: "CONFIRMED"; note?: string }
    | { reviewStatus: "CORRECTED"; correctedDiagnosis: string; note?: string },
): Promise<void> => {
  await api.patch(`/ai/scans/${scanId}/review`, body);
};
