import { GoogleGenAI } from "@google/genai";

/**
 * Gemini API keys, in the order they are used.
 *
 *   1. GEMINI_API_KEY_RAG, or GEMINI_API_KEY when that is unset (the main key)
 *   2. GEMINI_API_KEY_FALLBACK (optional): used when the main key's quota runs out
 *
 * Keys are never logged; logs name them "key 1", "key 2".
 */
export function getApiKeys(): string[] {
  const main = process.env.GEMINI_API_KEY_RAG?.trim() || process.env.GEMINI_API_KEY?.trim();
  const fallback = process.env.GEMINI_API_KEY_FALLBACK?.trim();
  return [...new Set([main, fallback].filter((k): k is string => !!k))];
}

const clients = new Map<string, GoogleGenAI>();

/** One client per key for the whole server. */
export function clientFor(apiKey: string): GoogleGenAI {
  if (!apiKey) throw new Error("[AI] GEMINI_API_KEY environment variable is not configured");
  let client = clients.get(apiKey);
  if (!client) {
    client = new GoogleGenAI({ apiKey });
    clients.set(apiKey, client);
  }
  return client;
}

/** The key's quota is used up (429 "exceeded your current quota"). */
export function isQuotaError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return /exceeded your current quota/i.test(msg);
}

/**
 * After a quota error, that key + model pair is skipped for this long instead of
 * being asked again on every question. Short, because some quotas are per minute.
 */
export const QUOTA_COOLDOWN_MS = 60_000;
const cooldowns = new Map<string, number>();

export function markQuotaUsedUp(apiKey: string, model: string, now = Date.now()): void {
  cooldowns.set(`${apiKey}|${model}`, now + QUOTA_COOLDOWN_MS);
}

export function isCoolingDown(apiKey: string, model: string, now = Date.now()): boolean {
  const until = cooldowns.get(`${apiKey}|${model}`);
  if (until === undefined) return false;
  if (until <= now) {
    cooldowns.delete(`${apiKey}|${model}`);
    return false;
  }
  return true;
}

/** For tests. */
export function resetQuotaCooldowns(): void {
  cooldowns.clear();
}

/**
 * Runs a request with the main key, and again with the next key whenever a
 * key's quota is used up. Other errors are thrown as they are.
 */
export async function withKeyFallback<T>(
  label: string,
  model: string,
  request: (client: GoogleGenAI) => Promise<T>,
  keys = getApiKeys(),
): Promise<T> {
  if (keys.length === 0) keys = [""]; // clientFor reports the missing key
  let lastError: unknown;
  for (const [i, key] of keys.entries()) {
    if (keys.length > 1 && isCoolingDown(key, model)) continue;
    try {
      return await request(clientFor(key));
    } catch (error) {
      if (!isQuotaError(error)) throw error;
      lastError = error;
      markQuotaUsedUp(key, model);
      if (i < keys.length - 1) console.warn(`[AI] ${label}: key ${i + 1} quota used up, trying key ${i + 2}.`);
    }
  }
  throw lastError ?? new Error(`[AI] ${label}: every Gemini key is out of quota`);
}
