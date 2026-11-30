import { api, ApiError } from "../lib/api";
import { compressImage } from "../lib/compressImage";

export interface ScanDiagnosisResult {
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
  title: string;
  source: string;
}

export interface RagChatResponse {
  answer: string;
  sources: RagChatSource[];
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
    if (code === "AI_BUSY" || code === "AI_ERROR" || code === "AI_DAILY_LIMIT") {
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
  fd.append("image", await compressImage(imageFile));

  // Do NOT set Content-Type: the api client lets the browser attach the
  // multipart boundary automatically for FormData bodies.
  const { data } = await api.post("/ai/scan", fd);
  // Backend wraps the result as { data: { diagnosis: {...} } }
  return (data.data?.diagnosis ?? data.data) as ScanDiagnosisResult;
};

/**
 * Sends a farmer query to the RAG Agricultural Chat Advisor.
 * Endpoint: POST /api/v1/ai/chat
 */
export const sendRagChat = async (
  prompt: string,
  cropCycleId?: string,
  history?: { role: "user" | "assistant"; text: string }[],
): Promise<RagChatResponse> => {
  // The server now keeps the conversation and adds recent turns itself;
  // `history` is accepted for backward compatibility but not sent.
  void history;
  const { data } = await api.post("/ai/chat", { prompt, cropCycleId });
  return data.data;
};

export interface ServerChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: RagChatSource[] | null;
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
