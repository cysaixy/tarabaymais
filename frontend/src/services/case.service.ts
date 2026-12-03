import { api } from "../lib/api";
import { compressImage } from "../lib/compressImage";

export interface CreateDisasterReportPayload {
  disasterType: string; // e.g. "TYPHOON", "FLOOD", "DROUGHT"
  damagePercentage: number;
  estimatedLoss?: number;
  notes?: string;
}

/** Backend `CaseStatus` enum values (shared by expert + disaster cases). */
export type CaseStatus =
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "INSPECTED"
  | "ACTION"
  | "RESOLVED"
  | "REJECTED";

export interface DisasterReport {
  id: string;
  farmId: string;
  disasterType: string;
  damagePercentage: string | number;
  estimatedLoss?: string | number | null;
  status: CaseStatus;
  notes?: string | null;
  rejectionReason?: string | null;
  photoUrls?: string[];
  createdAt: string;
  updatedAt?: string;
  verifiedBy?: { firstName: string; lastName: string } | null;
  farm?: { name: string; barangay: string; municipality: string; areaHectares?: string | number; farmer?: { firstName: string; lastName: string; phone?: string } | null };
}

export interface ExpertCase {
  id: string;
  observationId: string;
  assignedTechnicianId?: string | null;
  status: CaseStatus;
  recommendation?: string | null;
  rejectionReason?: string | null;
  createdAt?: string;
  resolvedAt?: string | null;
  observation?: {
    title: string;
    description: string;
    severity: string;
    imageUrl?: string | null;
    cropCycle?: {
      variety?: string;
      plantingDate?: string;
      farm?: {
        name: string;
        barangay: string;
        municipality: string;
        areaHectares?: number | string;
        farmer?: { firstName: string; lastName: string; phone?: string } | null;
      };
    };
    farmer?: {
      firstName: string;
      lastName: string;
      phone?: string;
    } | null;
    aiDiagnosis?: {
      condition?: string;
      confidence?: number;
      recommendedAction?: string;
      [key: string]: unknown;
    } | null;
  };
  assignedTechnician?: {
    firstName: string;
    lastName: string;
    phone?: string;
  } | null;
}

export interface CasePipelineData {
  expertCases: ExpertCase[];
  disasterCases: DisasterReport[];
}

/**
 * Creates a disaster damage claim for a farm.
 * Endpoint: POST /api/v1/case/disaster-report/:farmId
 */
export const createDisasterReport = async (
  farmId: string,
  payload: CreateDisasterReportPayload,
): Promise<DisasterReport> => {
  const { data } = await api.post(`/case/disaster-report/${farmId}`, payload);
  return data.data.disasterReport;
};

/**
 * Fetches the unified case pipeline scoped to the authenticated caller.
 * Endpoint: GET /api/v1/case/pipeline
 */
export const getCasePipeline = async (): Promise<CasePipelineData> => {
  const { data } = await api.get("/case/pipeline");
  return data.data.pipeline;
};

/**
 * Updates the status of a disaster report or expert case.
 * Endpoint: PATCH /api/v1/case/pipeline/:caseId
 */
export const updateCaseStatus = async (
  caseId: string,
  payload: {
    caseType: "DISASTER_REPORT" | "EXPERT_REQUEST";
    status: string;
    /** Required by the server when rejecting or reopening a rejected case. */
    reason?: string;
  },
): Promise<void> => {
  await api.patch(`/case/pipeline/${caseId}`, payload);
};

/**
 * Resolves an expert request by sending an agronomic recommendation.
 * Endpoint: PATCH /api/v1/case/expert-requests/:caseId/resolve
 */
export const resolveExpertCase = async (
  caseId: string,
  payload: { recommendation: string; status?: CaseStatus; reason?: string },
): Promise<void> => {
  await api.patch(`/case/expert-requests/${caseId}/resolve`, payload);
};

/** Statuses the server accepts next (mirrors backend lib/caseWorkflow.ts). */
export const NEXT_STATUSES: Record<CaseStatus, CaseStatus[]> = {
  SUBMITTED: ["UNDER_REVIEW", "INSPECTED", "REJECTED"],
  UNDER_REVIEW: ["INSPECTED", "ACTION", "RESOLVED", "REJECTED"],
  INSPECTED: ["ACTION", "RESOLVED", "REJECTED"],
  ACTION: ["RESOLVED"],
  RESOLVED: [],
  REJECTED: ["UNDER_REVIEW"],
};

export type CaseKind = "DISASTER_REPORT" | "EXPERT_REQUEST";

export interface CaseThreadMessage {
  id: string;
  body: string;
  photoUrls: string[];
  createdAt: string;
  sender: { id: string; firstName: string; lastName: string; role: string };
}

export interface CaseThreadEvent {
  id: string;
  action: string;
  fromStatus: CaseStatus | null;
  toStatus: CaseStatus | null;
  note: string | null;
  createdAt: string;
  actor: { id: string; firstName: string; lastName: string; role: string } | null;
}

/** GET /api/v1/case/:caseType/:caseId/thread — messages + audit history. */
export const getCaseThread = async (
  caseType: CaseKind,
  caseId: string,
): Promise<{ messages: CaseThreadMessage[]; events: CaseThreadEvent[] }> => {
  const { data } = await api.get(`/case/${caseType}/${caseId}/thread`);
  return data.data;
};

/** POST /api/v1/case/:caseType/:caseId/messages */
export const postCaseMessage = async (
  caseType: CaseKind,
  caseId: string,
  body: string,
): Promise<CaseThreadMessage> => {
  const { data } = await api.post(`/case/${caseType}/${caseId}/messages`, { body });
  return data.data.message;
};

/**
 * Uploads inspection or farmer-evidence photos for a disaster report (up to 3).
 * Endpoint: POST /api/v1/case/disaster-report/:caseId/photos
 * Returns the saved public photo URLs.
 */
export const uploadDisasterPhotos = async (
  caseId: string,
  photos: File[],
): Promise<string[]> => {
  const formData = new FormData();
  const compressed = await Promise.all(photos.map((p) => compressImage(p)));
  compressed.forEach((photo) => formData.append("photos", photo));
  const { data } = await api.post(
    `/case/disaster-report/${caseId}/photos`,
    formData,
  );
  return data.data.photoUrls as string[];
};
