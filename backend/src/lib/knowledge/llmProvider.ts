import { env } from "../../config/env";
import { GeminiProvider } from "./geminiProvider";
import type { LlmProvider } from "./llm";

/** The AI used to process documents, chosen with KB_LLM_PROVIDER, KB_LLM_MODEL and KB_LLM_API_KEY. */
export function createLlmProvider(): LlmProvider {
  switch (env.KB_LLM_PROVIDER) {
    case "gemini":
      return new GeminiProvider(
        env.KB_LLM_API_KEY || env.GEMINI_API_KEY_RAG || env.GEMINI_API_KEY || "",
        env.KB_LLM_MODEL,
      );
  }
}
