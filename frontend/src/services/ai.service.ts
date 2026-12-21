import { api, ApiError } from "../lib/api";
import { compressImage } from "../lib/compressImage";

export interface ScanDiagnosisResult {
  /** The saved scan. Sent along when the result is recorded on a crop. */
  scanId?: string;
  diseaseDetected?: string;
  confidence?: number;
  severity?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  description?: string;
  recommendedAction?: string;
  isCornPlant?: boolean;
  symptoms?: string[];
  recommendations?: string[];
  rawText?: string;
  /** Name farmers use in Filipino. */
  diseaseNameFil?: string;
  /** true when the advice came from the DA knowledge base. */
  grounded?: boolean;
  /** Knowledge-base documents the advice is based on. */
  sources?: { title: string; source: string }[];
  confidenceLevel?: "HIGH" | "MEDIUM" | "LOW";
  possibleLookalikes?: string[];
}

export interface RagChatSource {
  /** Set when the source is a technician's advice to this farmer, not a guide. */
  kind?: "TECHNICIAN";
  title: string;
  source: string;
  /** Full passage from the knowledge base. Missing on older saved answers. */
  passage?: string;
  /** Exact words from the passage that support the answer. */
  quotes?: string[];
  /** AI translation of each quote into the farmer's language; null where none was needed. */
  translations?: (string | null)[];
  pageStart?: number;
  pageEnd?: number;
  year?: number;
  url?: string;
}

/** A technician's check of one answer: CONFIRMED = tama, CORRECTED = may mali (note has the correction). */
export interface ChatReview {
  status: "CONFIRMED" | "CORRECTED";
  note?: string | null;
}

/** Languages Maisy can answer in; stored as FarmerProfile.preferredLanguage. */
export type ChatLanguage = "filipino" | "english" | "ilocano";

/** How much of an answer is backed by official guides. */
export type ChatGrounding = "FULL" | "PARTIAL" | "NONE";

export interface RagChatResponse {
  answer: string;
  sources: RagChatSource[];
  /** null for greetings and small talk, which need no proof. */
  grounding?: ChatGrounding | null;
  farmContextUsed: boolean;
  /** true when the AI was busy and the answer is taken directly from the DA knowledge base. */
  fallback?: boolean;
}

/**
 * Farmer-friendly message for a failed AI request. Uses the backend's own
 * Tagalog message for AI errors, and never shows raw provider/JSON text.
 */
export function aiErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const code = (err.details as { code?: string } | undefined)?.code;
    if (
      code === "AI_BUSY" ||
      code === "AI_ERROR" ||
      code === "AI_DAILY_LIMIT" ||
      // A server without a Gemini key (e.g. the Docker demo): retrying never helps,
      // so say why instead of "Maisy is busy".
      code === "AI_NOT_CONFIGURED"
    ) {
      return err.message;
    }
    if (err.status === 503 || err.status === 429) {
      return "Maraming gumagamit kay Maisy ngayon. Pakisubukan muli pagkalipas ng ilang minuto.";
    }
  }
  return "Paumanhin, may problema sa pagkuha ng sagot. Pakisubukan muli.";
}

/**
 * Uploads a leaf photo for Gemini Multimodal Plant Health Scan.
 * Endpoint: POST /api/v1/ai/scan (multipart/form-data with `image` field)
 */
export const scanPlantHealth = async (
  imageFile: File,
): Promise<ScanDiagnosisResult> => {
  const fd = new FormData();
  // 1024px is enough to read a leaf, and uploads faster than the 1600px default.
  fd.append("image", await compressImage(imageFile, { maxSide: 1024 }));

  // Do NOT set Content-Type: the api client lets the browser attach the
  // multipart boundary automatically for FormData bodies.
  const { data } = await api.post("/ai/scan", fd);
  // Backend wraps the result as { data: { diagnosis: {...}, scanId } }
  const result = (data.data?.diagnosis ?? data.data) as ScanDiagnosisResult;
  return data.data?.scanId ? { ...result, scanId: data.data.scanId } : result;
};

/**
 * Sends a farmer query to the RAG Agricultural Chat Advisor.
 * Endpoint: POST /api/v1/ai/chat
 */
export const sendRagChat = async (
  prompt: string,
  cropCycleId?: string,
  history?: { role: "user" | "assistant"; text: string }[],
  language?: ChatLanguage,
): Promise<RagChatResponse> => {
  // The server now keeps the conversation and adds recent turns itself;
  // `history` is accepted for backward compatibility but not sent.
  void history;
  const { data } = await api.post("/ai/chat", { prompt, cropCycleId, ...(language && { language }) });
  return data.data;
};

export interface ServerChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: RagChatSource[] | null;
  grounding?: ChatGrounding | null;
  review?: ChatReview | null;
  createdAt: string;
}

/** GET /api/v1/ai/chat/history — chat saved on the server (survives phone changes). */
export const getChatHistory = async (
  cropCycleId?: string,
): Promise<ServerChatMessage[]> => {
  const { data } = await api.get("/ai/chat/history", {
    params: cropCycleId ? { cropCycleId } : {},
  });
  return data.data.messages as ServerChatMessage[];
};

/** DELETE /api/v1/ai/chat/history */
export const clearServerChatHistory = async (cropCycleId?: string): Promise<void> => {
  await api.delete("/ai/chat/history", { params: cropCycleId ? { cropCycleId } : {} });
};
