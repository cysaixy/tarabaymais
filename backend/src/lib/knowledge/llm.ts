import { z } from "zod";
import { KnowledgeProcessingError } from "./queue";

/**
 * AI calls for knowledge-base processing. Providers only turn one request into
 * JSON text; retries, timeouts and validation here are shared by all of them.
 * To add one (e.g. Claude), implement LlmProvider and add it to llmProvider.ts.
 */

export interface LlmFile {
  mimeType: string;
  data: Buffer;
}

export interface LlmCall {
  system: string;
  prompt: string;
  /** JSON Schema the answer must follow. */
  jsonSchema: Record<string, unknown>;
  files: LlmFile[];
  signal: AbortSignal;
}

export interface LlmProvider {
  /** Makes one call and returns the JSON text. Throws LlmError when there is no usable answer. */
  generateJson(call: LlmCall): Promise<string>;
}

/**
 * - busy: overloaded, rate limited or a network problem; worth retrying
 * - quota: the daily limit is used up; retrying now is pointless
 * - invalid: the answer was empty, cut off, blocked or not what was asked for
 */
export class LlmError extends Error {
  constructor(
    public readonly kind: "busy" | "quota" | "invalid",
    message: string,
    /** How long the provider asked us to wait. */
    public readonly retryAfterMs = 0,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

export interface JsonRequest<T> {
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  files?: LlmFile[];
  /** Cancels the request, including while waiting to retry. */
  signal: AbortSignal;
}

const MAX_BUSY_RETRIES = 5;
const MAX_INVALID_RETRIES = 1;
const BASE_DELAY_MS = 2_000;
const MAX_DELAY_MS = 60_000;
const CALL_TIMEOUT_MS = 120_000;

function parseAnswer<T>(text: string, schema: z.ZodType<T>): T {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new LlmError("invalid", "The answer was not valid JSON.");
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new LlmError("invalid", z.prettifyError(parsed.error).slice(0, 1000));
  return parsed.data;
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, ms);
    if (signal.aborted) stop();
    else signal.addEventListener("abort", stop, { once: true });
  });
}

/** Runs one AI call with a time limit, and tries again while the AI is busy. */
export async function retryWhileBusy<T>(
  call: (signal: AbortSignal) => Promise<T>,
  signal: AbortSignal,
  { baseDelayMs = BASE_DELAY_MS, timeoutMs = CALL_TIMEOUT_MS } = {},
): Promise<T> {
  for (let retry = 0; ; retry++) {
    signal.throwIfAborted();
    const timeout = AbortSignal.timeout(timeoutMs);
    try {
      return await call(AbortSignal.any([signal, timeout]));
    } catch (cause) {
      signal.throwIfAborted();
      const error = timeout.aborted ? new LlmError("busy", "The AI took too long to answer.") : cause;
      if (!(error instanceof LlmError) || error.kind !== "busy" || retry >= MAX_BUSY_RETRIES) throw error;
      const backoff = Math.min(MAX_DELAY_MS, baseDelayMs * 2 ** retry);
      await sleep(Math.max(error.retryAfterMs, backoff / 2 + Math.random() * (backoff / 2)), signal);
    }
  }
}

/** Asks for JSON matching `schema`; retries when the AI is busy, and once when the answer is invalid. */
export async function requestJson<T>(
  provider: LlmProvider,
  request: JsonRequest<T>,
  timing: { baseDelayMs?: number; timeoutMs?: number } = {},
): Promise<T> {
  const jsonSchema = z.toJSONSchema(request.schema) as Record<string, unknown>;
  const { system, files = [] } = request;
  let { prompt } = request;

  for (let retry = 0; ; retry++) {
    try {
      const text = await retryWhileBusy(
        (signal) => provider.generateJson({ system, prompt, jsonSchema, files, signal }),
        request.signal,
        timing,
      );
      return parseAnswer(text, request.schema);
    } catch (error) {
      if (!(error instanceof LlmError) || error.kind !== "invalid" || retry >= MAX_INVALID_RETRIES) throw error;
      prompt = `${request.prompt}\n\nYour previous answer was rejected: ${error.message}\nAnswer again and fix this.`;
    }
  }
}

/** Like Promise.all(items.map(fn)), but runs only a few at a time. Stops starting new ones after a failure. */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (next < items.length && !failed) {
      const index = next++;
      try {
        results[index] = await fn(items[index]!);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Wraps document text so the AI can tell it apart from our instructions. */
export function asData(name: string, text: string): string {
  return `<${name}>\n${text.replaceAll(`</${name}`, `< /${name}`)}\n</${name}>`;
}

/** Rethrows an AI failure as a message for the officer, naming the pages when known. */
export function explainLlmError(error: unknown, firstPage: number | null, lastPage: number | null): never {
  if (!(error instanceof LlmError)) throw error;
  const part =
    firstPage === null
      ? "ang bahagi ng dokumento"
      : firstPage === lastPage
        ? `ang pahina ${firstPage}`
        : `ang mga pahina ${firstPage} hanggang ${lastPage}`;
  console.warn(`[Knowledge] AI failed on pages ${firstPage}-${lastPage}:`, error.kind, error.message);
  throw new KnowledgeProcessingError(
    {
      busy: `Abala ang AI kaya hindi naproseso ${part}. Subukan muli mamaya.`,
      quota: "Naubos na ang limitasyon ng AI para sa araw na ito. Subukan muli bukas.",
      invalid: `Hindi naproseso nang maayos ng AI ${part}. Subukan muli, o gumamit ng mas malinaw na kopya.`,
    }[error.kind],
  );
}
