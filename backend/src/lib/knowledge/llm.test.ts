import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { toLlmError } from "./geminiProvider";
import { LlmError, mapLimit, requestJson, type LlmCall, type LlmProvider } from "./llm";

/** Answers with each step in turn; an Error is thrown instead. */
function fakeProvider(steps: Array<string | Error>) {
  const calls: LlmCall[] = [];
  const provider: LlmProvider = {
    async generateJson(call) {
      calls.push(call);
      const step = steps[calls.length - 1] ?? new Error("unexpected extra call");
      if (step instanceof Error) throw step;
      return step;
    },
  };
  return { provider, calls };
}

const request = () => ({
  system: "s",
  prompt: "p",
  schema: z.object({ n: z.number() }),
  signal: new AbortController().signal,
});
const fast = { baseDelayMs: 1 };
const busy = () => new LlmError("busy", "overloaded");
const kind = (expected: string) => (e: unknown) => e instanceof LlmError && e.kind === expected;

test("retries while the AI is busy, then gives up", async () => {
  const ok = fakeProvider([busy(), busy(), '{"n":1}']);
  assert.deepEqual(await requestJson(ok.provider, request(), fast), { n: 1 });
  assert.equal(ok.calls.length, 3);

  const down = fakeProvider(Array.from({ length: 10 }, busy));
  await assert.rejects(requestJson(down.provider, request(), fast), kind("busy"));
  assert.equal(down.calls.length, 6);
});

test("an invalid answer is retried once, telling the AI what was wrong", async () => {
  const fixed = fakeProvider(['{"n":"one"}', '{"n":1}']);
  assert.deepEqual(await requestJson(fixed.provider, request(), fast), { n: 1 });
  assert.match(fixed.calls[1]!.prompt, /rejected: .*expected number/s);

  const broken = fakeProvider(["not json", "{}"]);
  await assert.rejects(requestJson(broken.provider, request(), fast), kind("invalid"));
  assert.equal(broken.calls.length, 2);
});

test("a used-up daily limit and unknown errors are not retried", async () => {
  for (const error of [new LlmError("quota", "daily"), new Error("bad key")]) {
    const { provider, calls } = fakeProvider([error]);
    await assert.rejects(requestJson(provider, request(), fast), error);
    assert.equal(calls.length, 1);
  }
});

test("a call that hangs times out, and cancelling stops the waiting", async () => {
  const hang: LlmProvider = {
    generateJson: (call) =>
      new Promise((_, reject) => {
        call.signal.addEventListener("abort", () => reject(call.signal.reason));
      }),
  };
  // Keeps the process alive: AbortSignal.timeout alone does not.
  const alive = setInterval(() => undefined, 1000);
  try {
    await assert.rejects(requestJson(hang, request(), { baseDelayMs: 1, timeoutMs: 5 }), kind("busy"));

    const controller = new AbortController();
    const waiting = requestJson(
      fakeProvider([new LlmError("busy", "x", 60_000)]).provider,
      { ...request(), signal: controller.signal },
      fast,
    );
    setTimeout(() => controller.abort(new Error("stopped")), 10);
    await assert.rejects(waiting, /stopped/);
  } finally {
    clearInterval(alive);
  }
});

test("Gemini errors are sorted into busy, daily limit and other", () => {
  const apiError = (status: number, message: string) => Object.assign(new Error(message), { status });

  const limited = toLlmError(apiError(429, '{"error":{"details":[{"retryDelay": "37s"}]}}')) as LlmError;
  assert.equal(limited.kind, "busy");
  assert.equal(limited.retryAfterMs, 37_000);

  const daily = apiError(429, '{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}');
  assert.equal((toLlmError(daily) as LlmError).kind, "quota");

  const badRequest = apiError(400, "API key not valid");
  assert.equal(toLlmError(badRequest), badRequest);
});

test("mapLimit keeps order, respects the limit and stops after a failure", async () => {
  let active = 0;
  let most = 0;
  const doubled = await mapLimit([1, 2, 3, 4, 5], 3, async (n) => {
    most = Math.max(most, ++active);
    await new Promise((r) => setTimeout(r, 6 - n));
    active--;
    return n * 2;
  });
  assert.deepEqual(doubled, [2, 4, 6, 8, 10]);
  assert.equal(most, 3);

  const seen: number[] = [];
  const failing = mapLimit([1, 2, 3, 4], 1, async (n) => {
    seen.push(n);
    if (n === 2) throw new Error("no");
  });
  await assert.rejects(failing, /no/);
  assert.deepEqual(seen, [1, 2]);
});
