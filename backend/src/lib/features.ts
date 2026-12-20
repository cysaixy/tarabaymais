import type { RequestHandler } from "express";
import { ApiError } from "../utils/ApiError";
import { getApiKeys } from "./geminiKeys";

/**
 * Outside services that some features need. In development (for example the
 * Docker demo) the server starts without them: the features that need one
 * answer with a 503 that names the missing setting, and the rest of the app
 * keeps working. A real server still needs them at startup (src/config/env.ts).
 */

/** Unset, empty, or a placeholder copied from .env.example. */
export function isUnsetOrPlaceholder(value: string | undefined): boolean {
  const v = value?.trim();
  return !v || /^(your-|paste_)/i.test(v) || v.includes("your-project-ref");
}

/** Gemini: the plant scanner, Maisy's chat and knowledge-base processing. */
export function aiConfigured(): boolean {
  return getApiKeys().some((key) => !isUnsetOrPlaceholder(key));
}

/** Supabase Storage: activity and damage-report photos, knowledge-base files. */
export function storageConfigured(): boolean {
  return (
    !isUnsetOrPlaceholder(process.env.SUPABASE_URL) &&
    !isUnsetOrPlaceholder(process.env.SUPABASE_SERVICE_ROLE_KEY)
  );
}

export function aiNotConfigured(): ApiError {
  return new ApiError(
    503,
    "Hindi pa naka-set up ang AI sa server na ito (walang GEMINI_API_KEY). Gumagana pa rin ang ibang bahagi ng app.",
    { code: "AI_NOT_CONFIGURED" },
  );
}

export function storageNotConfigured(): ApiError {
  return new ApiError(
    503,
    "Hindi pa naka-set up ang imbakan ng litrato at dokumento sa server na ito (walang SUPABASE_URL). Gumagana pa rin ang ibang bahagi ng app.",
    { code: "STORAGE_NOT_CONFIGURED" },
  );
}

/** Route guard, placed before the upload is read: 503 when Gemini has no key. */
export const requireAi: RequestHandler = (_req, _res, next) => {
  next(aiConfigured() ? undefined : aiNotConfigured());
};

/** Route guard: 503 when Supabase Storage is not set up. */
export const requireStorage: RequestHandler = (_req, _res, next) => {
  next(storageConfigured() ? undefined : storageNotConfigured());
};
