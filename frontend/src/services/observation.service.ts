import { compressImage } from "../lib/compressImage";
import { api } from "../lib/api";

export type SeverityLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface CreateObservationParams {
  cropCycleId: string;
  title: string;
  description: string;
  severity: SeverityLevel;
  image?: File | null;
  aiDiagnosis?: Record<string, unknown> | null;
  /** The AI scan this record came from, so a technician's correction follows it. */
  scanId?: string;
  idempotencyKey?: string;
}

export interface ObservationRecord {
  id: string;
  cropCycleId: string;
  farmerId: string;
  title: string;
  description: string;
  imageUrl?: string | null;
  severity: SeverityLevel;
  /** The scan result as the scanner saved it. Read it with lib/aiResult. */
  aiDiagnosis?: {
    diseaseDetected?: string;
    diseaseNameFil?: string;
    isCornPlant?: boolean;
    /** Nothing sets this; lib/aiResult still reads it first. */
    condition?: string;
    confidence?: number;
    recommendedAction?: string;
    [key: string]: unknown;
  } | null;
  createdAt: string;
}

export interface ObservationResponse {
  observation: ObservationRecord;
  autoEscalatedCase?: {
    id: string;
    observationId: string;
    status: string;
  } | null;
}

/**
 * Creates an observation with optional photo attachment.
 * Endpoint: POST /api/v1/observations/:cropCycleId (multipart/form-data)
 */
export const createObservation = async (
  params: CreateObservationParams,
): Promise<ObservationResponse> => {
  const fd = new FormData();
  fd.append("title", params.title);
  fd.append("description", params.description);
  fd.append("severity", params.severity);

  if (params.aiDiagnosis) {
    fd.append("aiDiagnosis", JSON.stringify(params.aiDiagnosis));
  }
  if (params.scanId) {
    fd.append("scanId", params.scanId);
  }
  if (params.idempotencyKey) {
    fd.append("idempotencyKey", params.idempotencyKey);
  }
  if (params.image) {
    fd.append(
      "image",
      params.image instanceof File ? await compressImage(params.image) : params.image,
    );
  }

  // Do NOT set Content-Type: the api client lets the browser attach the
  // multipart boundary automatically for FormData bodies.
  const { data } = await api.post(`/observations/${params.cropCycleId}`, fd);
  return data.data;
};

/**
 * Lists observations for a crop cycle or all observations for the authenticated user.
 * Endpoint: GET /api/v1/observations/:cropCycleId or GET /api/v1/observations
 */
export const listObservations = async (
  cropCycleId?: string,
): Promise<ObservationRecord[]> => {
  const url = cropCycleId ? `/observations/${cropCycleId}` : "/observations";
  const { data } = await api.get(url);
  return data.data.observations;
};
