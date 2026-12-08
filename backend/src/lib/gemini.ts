import type { GenerateContentParameters } from "@google/genai";
import { clientFor, getApiKeys, isCoolingDown, isQuotaError, markQuotaUsedUp } from "./geminiKeys";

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
const TOTAL_BUDGET_MS = 20_000;
/** A single call that takes longer than this is treated as "busy" and abandoned. */
const ATTEMPT_TIMEOUT_MS = 8_000;
/**
 * Google refuses a request deadline under 10s (400 "Minimum allowed deadline is 10s").
 * So Google is given 10s, and our own timer (withTimeout) gives up at ATTEMPT_TIMEOUT_MS.
 */
const GOOGLE_MIN_DEADLINE_MS = 10_000;

/**
 * Maisy's answers are short and the prompts spell out what to do, so the
 * model's own "thinking" step only adds seconds. Models accept different levels
 * (checked Dec 2026): the lite models and Gemma take MINIMAL, gemini-3.8-flash
 * refuses MINIMAL but takes LOW. thinkingBudget: 0 is rejected by several.
 * So each model is asked with the fastest level first, then the next one.
 */
const THINKING_STEPS = ["MINIMAL", "LOW", "MODEL_DEFAULT"] as const;
/** The fastest step each model accepted, so a refusal is not repeated on every question. */
const acceptedStep = new Map<string, number>();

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

/**
 * The model rejected an optional setting (thinking level, JSON mode). Not an
 * auth or key problem: the same request without those settings may work.
 */
function isUnsupportedSetting(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return errorStatus(error) === 400 && !/API key|deadline/i.test(msg) && /INVALID_ARGUMENT|not supported|not enabled/i.test(msg);
}

/** Google refused the key itself: mistyped, deleted, or without access to Gemini. */
function isKeyRefused(error: unknown): boolean {
  const status = errorStatus(error);
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return status === 401 || status === 403 || /API key not valid|API_KEY_INVALID|PERMISSION_DENIED/i.test(msg);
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

type GenerateFn = (
  params: GenerateContentParameters,
  apiKey: string,
) => Promise<{ text?: string | undefined }>;

/**
 * generateContent with retries, API-key fallback and model fallback.
 *
 * Each model is tried with key 1 first. When a key's quota is used up, the same
 * model is tried with the next key (GEMINI_API_KEY_FALLBACK), so a better model
 * is kept as long as any key has quota. When a model is busy or slow, switching
 * keys does not help (the overload is Google's), so the next model is tried.
 *
 * Throws AiUnavailableError if every model is temporarily unavailable;
 * re-throws non-temporary errors (bad request, auth) immediately.
 */
export async function generateWithFallback(
  params: Omit<GenerateContentParameters, "model">,
  deps: {
    generate?: GenerateFn;
    models?: string[];
    keys?: string[];
    sleepFn?: (ms: number) => Promise<void>;
    attemptTimeoutMs?: number;
  } = {},
): Promise<GenerateResult> {
  const generate: GenerateFn =
    deps.generate ??
    ((p, apiKey) =>
      clientFor(apiKey).models.generateContent({
        ...p,
        config: { ...p.config, httpOptions: { ...p.config?.httpOptions, timeout: GOOGLE_MIN_DEADLINE_MS } },
      }));
  const attemptTimeout = deps.attemptTimeoutMs ?? ATTEMPT_TIMEOUT_MS;
  const models = deps.models ?? getModelChain();
  const found = deps.keys ?? getApiKeys();
  const keys = found.length > 0 ? found : [""]; // clientFor reports the missing key
  const wait = deps.sleepFn ?? sleep;
  const started = Date.now();
  let attempts = 0;
  let lastError: unknown;

  // Step 0 and 1: a low thinking level (unless the caller set one). Last step: no
  // optional settings at all, for a model that refuses thinking levels or JSON mode.
  const { thinkingConfig: _t, responseMimeType: _r, ...plainConfig } = params.config ?? {};
  const configFor = (step: number) =>
    THINKING_STEPS[step] === "MODEL_DEFAULT"
      ? plainConfig
      : { thinkingConfig: { thinkingLevel: THINKING_STEPS[step]! }, ...params.config };
  const lastStep = THINKING_STEPS.length - 1;

  modelLoop: for (const model of models) {
    for (const [k, key] of keys.entries()) {
      const keyName = keys.length > 1 ? ` (key ${k + 1})` : "";
      // This key ran out on this model a moment ago: don't ask again yet.
      if (isCoolingDown(key, model)) continue;
      // Moves on when this model refuses a setting; starts where it last worked.
      let step = acceptedStep.get(model) ?? 0;
      for (let attempt = 1; attempt <= ATTEMPTS_PER_MODEL; attempt++) {
        if (Date.now() - started > TOTAL_BUDGET_MS) throw new AiUnavailableError(lastError);
        attempts++;
        try {
          // Never wait longer than the per-attempt limit, or past the overall budget.
          const remaining = TOTAL_BUDGET_MS - (Date.now() - started);
          const response = await withTimeout(
            generate({ ...params, model, config: configFor(step) }, key),
            Math.max(1000, Math.min(attemptTimeout, remaining)),
          );
          const text = response.text?.trim();
          if (!text) throw Object.assign(new Error("Empty response from model"), { status: 503 });
          if (model !== models[0] || k > 0 || attempt > 1) {
            console.info(`[AI] Answered by ${model}${keyName} after ${attempts} attempt(s).`);
          }
          return { text, model, attempts };
        } catch (error) {
          lastError = error;
          if (isModelNotFound(error)) {
            // Another key may belong to a project that has this model.
            console.warn(`[AI] Model ${model} is not available${keyName}, skipping.`);
            break; // next key, or the next model after the last key
          }
          if (step < lastStep && isUnsupportedSetting(error)) {
            step++;
            acceptedStep.set(model, step);
            console.warn(`[AI] ${model} refused a setting, asking again with thinking ${THINKING_STEPS[step]}.`);
            attempt--; // this retry does not count as one of the model's attempts
            continue;
          }
          if (isQuotaError(error)) {
            markQuotaUsedUp(key, model);
            const next = k < keys.length - 1 ? `trying key ${k + 2}` : "trying the next model";
            console.warn(`[AI] ${model} quota used up${keyName}, ${next}.`);
            break; // next key, or the next model after the last key
          }
          // With a backup key, one bad key must not take the AI down: skip it.
          if (keys.length > 1 && isKeyRefused(error)) {
            console.error(`[AI] Google refused${keyName}. Check that key in .env. Trying the other key.`);
            break;
          }
          if (!isTransientAiError(error)) throw error;
          console.warn(
            `[AI] ${model} attempt ${attempt} failed (temporary): ${error instanceof Error ? error.message.slice(0, 160) : error}`,
          );
          // Busy or slow: another key would wait on the same overloaded model.
          if (isSlowFailure(error)) continue modelLoop;
          if (attempt < ATTEMPTS_PER_MODEL) {
            const backoff = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (attempt - 1));
            await wait(backoff / 2 + Math.random() * (backoff / 2));
          } else {
            continue modelLoop;
          }
        }
      }
    }
  }
  throw new AiUnavailableError(lastError);
}
