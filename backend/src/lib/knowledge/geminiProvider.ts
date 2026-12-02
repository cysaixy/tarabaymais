import { GoogleGenAI } from "@google/genai";
import { isTransientAiError } from "../gemini";
import { LlmError, type LlmCall, type LlmProvider } from "./llm";

/** Turns a Gemini API error into what the shared retry code needs to know. */
export function toLlmError(error: unknown): unknown {
  if (error instanceof LlmError || !isTransientAiError(error)) return error;
  const message = error instanceof Error ? error.message : String(error);
  // Daily limits are named e.g. "GenerateRequestsPerDayPerProjectPerModel-FreeTier".
  if (/PerDay/i.test(message)) return new LlmError("quota", "Daily Gemini limit reached.");
  const retryDelay = /"retryDelay"\s*:\s*"([\d.]+)s"/.exec(message)?.[1];
  return new LlmError("busy", message.slice(0, 300), retryDelay ? Number(retryDelay) * 1000 : 0);
}

export class GeminiProvider implements LlmProvider {
  private readonly client: GoogleGenAI;

  constructor(
    apiKey: string,
    private readonly model: string,
  ) {
    this.client = new GoogleGenAI({ apiKey });
  }

  async generateJson(call: LlmCall): Promise<string> {
    const response = await this.client.models
      .generateContent({
        model: this.model,
        contents: [
          {
            role: "user",
            parts: [
              ...call.files.map((file) => ({
                inlineData: { mimeType: file.mimeType, data: file.data.toString("base64") },
              })),
              { text: call.prompt },
            ],
          },
        ],
        config: {
          systemInstruction: call.system,
          responseMimeType: "application/json",
          responseJsonSchema: call.jsonSchema,
          temperature: 0,
          abortSignal: call.signal,
        },
      })
      .catch((error: unknown) => {
        throw toLlmError(error);
      });

    // Cut off (MAX_TOKENS) or blocked (SAFETY, RECITATION) answers are not usable.
    const reason = response.candidates?.[0]?.finishReason ?? response.promptFeedback?.blockReason;
    const text = response.text?.trim();
    if (!text || (reason && reason !== "STOP")) {
      throw new LlmError("invalid", `The answer was incomplete or blocked (${reason ?? "empty"}).`);
    }
    return text;
  }
}
