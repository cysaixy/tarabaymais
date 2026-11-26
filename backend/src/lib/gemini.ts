import { GoogleGenAI, type GenerateContentParameters } from "@google/genai";

/**
 * Resilient Gemini calls for the chat advisor and plant scanner.
 *
 * Gemini regularly returns 503 "model is experiencing high demand" or 429
 * "resource exhausted" for a few seconds at a time. Instead of failing on the
 * first error we:
 *   1. retry the same model with exponential backoff + jitter, then
 *   2. fall back to the next model in the chain (lighter/older models are
 *      rarely overloaded at the same moment), within an overall time budget.
 *
 * Configure with GEMINI_MODEL (primary) and GEMINI_FALLBACK_MODELS (comma list).
 */

const DEFAULT_PRIMARY = "gemini-3.8-flash";
// Checked against this project's key (Nov 2026). The "-latest" lite alias and
// Gemma run on separate capacity and stayed up while the Flash models were overloaded.
const DEFAULT_FALLBACKS = [
  "gemini-3.7-flash",
  "gemini-flash-lite-latest",
  "gemini-3.5-flash-lite",
  "gemma-4-31b-it",
];

const ATTEMPTS_PER_MODEL = 2;
const BASE_DELAY_MS = 700;
const MAX_DELAY_MS = 4000;
/** Stop trying after this long so the farmer isn't left waiting. */
const TOTAL_BUDGET_MS = 40_000;
/** A single call that takes longer than this is treated as "busy" and abandoned. */
const ATTEMPT_TIMEOUT_MS = 10_000;

/** Thrown when every model in the chain failed with a temporary error. */
export class AiUnavailableError extends Error {
  constructor(public readonly lastError: unknown) {
    super("All Gemini models are temporarily unavailable");
    this.name = "AiUnavailableError";
  }
}

export function getModelChain(): string[] {
  const raw = process.env.GEMINI_MODEL?.trim() || DEFAULT_PRIMARY;
  // Legacy config: gemini-2.0 models are retired.
  const primary = raw.includes("gemini-2.0") ? DEFAULT_PRIMARY : raw;
  const fallbacks = process.env.GEMINI_FALLBACK_MODELS
    ? process.env.GEMINI_FALLBACK_MODELS.split(",").map((m) => m.trim()).filter(Boolean)
    : DEFAULT_FALLBACKS;
  return [...new Set([primary, ...fallbacks])];
}

let client: GoogleGenAI | null = null;
function getClient(): GoogleGenAI {
  if (client) return client;
  const apiKey = process.env.GEMINI_API_KEY_RAG || process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("[AI] GEMINI_API_KEY environment variable is not configured");
  client = new GoogleGenAI({ apiKey });
  return client;
}

function errorStatus(error: unknown): number | undefined {
  const e = error as { status?: unknown; code?: unknown };
  if (typeof e?.status === "number") return e.status;
  if (typeof e?.code === "number") return e.code;
  return undefined;
}

/** 503/429/500/504, "UNAVAILABLE", "RESOURCE_EXHAUSTED", overload, timeouts, network drops. */
export function isTransientAiError(error: unknown): boolean {
  const status = errorStatus(error);
  if (status !== undefined && [429, 500, 502, 503, 504].includes(status)) return true;
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return /\b(429|500|502|503|504)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|overloaded|high demand|DEADLINE_EXCEEDED|timed? ?out|ECONNRESET|ETIMEDOUT|fetch failed|socket hang up/i.test(
    msg,
  );
}

/**
 * Slow failures (timeouts / DEADLINE_EXCEEDED). Retrying the same overloaded
 * model would burn the time budget, so these go straight to the next model.
 */
function isSlowFailure(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return errorStatus(error) === 504 || /DEADLINE_EXCEEDED|timed? ?out/i.test(msg);
}

/** A model name the key can't use (404 / not found) — skip it rather than retry. */
function isModelNotFound(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return errorStatus(error) === 404 || /NOT_FOUND|is not found|not supported for generateContent/i.test(msg);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Rejects with a temporary (504) error if the promise doesn't settle in time. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(Object.assign(new Error(`AI request timed out after ${ms}ms`), { status: 504 })),
      ms,
    );
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export interface GenerateResult {
  text: string;
  model: string;
  attempts: number;
}

type GenerateFn = (params: GenerateContentParameters) => Promise<{ text?: string | undefined }>;

/**
 * generateContent with retries and model fallback.
 * Throws AiUnavailableError if every model is temporarily unavailable;
 * re-throws non-temporary errors (bad request, auth) immediately.
 */
export async function generateWithFallback(
  params: Omit<GenerateContentParameters, "model">,
  deps: {
    generate?: GenerateFn;
    models?: string[];
    sleepFn?: (ms: number) => Promise<void>;
    attemptTimeoutMs?: number;
  } = {},
): Promise<GenerateResult> {
  const generate: GenerateFn =
    deps.generate ??
    ((p) =>
      getClient().models.generateContent({
        ...p,
        config: { ...p.config, httpOptions: { ...p.config?.httpOptions, timeout: ATTEMPT_TIMEOUT_MS } },
      }));
  const attemptTimeout = deps.attemptTimeoutMs ?? ATTEMPT_TIMEOUT_MS;
  const models = deps.models ?? getModelChain();
  const wait = deps.sleepFn ?? sleep;
  const started = Date.now();
  let attempts = 0;
  let lastError: unknown;

  for (const model of models) {
    for (let attempt = 1; attempt <= ATTEMPTS_PER_MODEL; attempt++) {
      if (Date.now() - started > TOTAL_BUDGET_MS) throw new AiUnavailableError(lastError);
      attempts++;
      try {
        // Never wait longer than the per-attempt limit, or past the overall budget.
        const remaining = TOTAL_BUDGET_MS - (Date.now() - started);
        const response = await withTimeout(
          generate({ ...params, model }),
          Math.max(1000, Math.min(attemptTimeout, remaining)),
        );
        const text = response.text?.trim();
        if (!text) throw Object.assign(new Error("Empty response from model"), { status: 503 });
        if (model !== models[0] || attempt > 1) {
          console.info(`[AI] Answered by ${model} after ${attempts} attempt(s).`);
        }
        return { text, model, attempts };
      } catch (error) {
        lastError = error;
        if (isModelNotFound(error)) {
          console.warn(`[AI] Model ${model} is not available for this key, skipping.`);
          break;
        }
        if (!isTransientAiError(error)) throw error;
        console.warn(
          `[AI] ${model} attempt ${attempt} failed (temporary): ${error instanceof Error ? error.message.slice(0, 160) : error}`,
        );
        if (isSlowFailure(error)) break; // don't wait on the same slow model again
        if (attempt < ATTEMPTS_PER_MODEL) {
          const backoff = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (attempt - 1));
          await wait(backoff / 2 + Math.random() * (backoff / 2));
        }
      }
    }
  }
  throw new AiUnavailableError(lastError);
}
