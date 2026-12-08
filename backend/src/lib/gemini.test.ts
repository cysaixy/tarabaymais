/**
 * Run: npx tsx --test src/lib/gemini.test.ts
 * Uses a fake generate function — no real Gemini calls.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AiUnavailableError,
  generateWithFallback,
  getModelChain,
  isTransientAiError,
} from "./gemini";

const busy = () =>
  Object.assign(
    new Error('{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}'),
    { status: 503 },
  );
const noSleep = async () => {};

test("detects temporary Gemini errors", () => {
  assert.equal(isTransientAiError(busy()), true);
  assert.equal(isTransientAiError(Object.assign(new Error("quota"), { status: 429 })), true);
  assert.equal(isTransientAiError(new Error("RESOURCE_EXHAUSTED")), true);
  assert.equal(isTransientAiError(new Error("fetch failed")), true);
  assert.equal(isTransientAiError(Object.assign(new Error("API key not valid"), { status: 400 })), false);
});

test("retries the same model after a temporary error", async () => {
  const calls: string[] = [];
  const result = await generateWithFallback(
    { contents: "q" },
    {
      models: ["primary", "backup"],
      sleepFn: noSleep,
      generate: async ({ model }) => {
        calls.push(model);
        if (calls.length === 1) throw busy();
        return { text: "sagot" };
      },
    },
  );
  assert.deepEqual(calls, ["primary", "primary"]);
  assert.equal(result.model, "primary");
  assert.equal(result.text, "sagot");
});

test("falls back to the next model when the primary stays busy", async () => {
  const calls: string[] = [];
  const result = await generateWithFallback(
    { contents: "q" },
    {
      models: ["primary", "backup"],
      sleepFn: noSleep,
      generate: async ({ model }) => {
        calls.push(model);
        if (model === "primary") throw busy();
        return { text: "mula sa backup" };
      },
    },
  );
  assert.deepEqual(calls, ["primary", "primary", "backup"]);
  assert.equal(result.model, "backup");
});

test("skips a model the key cannot use", async () => {
  const calls: string[] = [];
  const result = await generateWithFallback(
    { contents: "q" },
    {
      models: ["retired", "backup"],
      sleepFn: noSleep,
      generate: async ({ model }) => {
        calls.push(model);
        if (model === "retired") throw Object.assign(new Error("models/retired is not found"), { status: 404 });
        return { text: "ok" };
      },
    },
  );
  assert.deepEqual(calls, ["retired", "backup"]);
  assert.equal(result.model, "backup");
});

test("treats an empty answer as temporary", async () => {
  let n = 0;
  const result = await generateWithFallback(
    { contents: "q" },
    { models: ["m"], sleepFn: noSleep, generate: async () => ({ text: n++ === 0 ? "  " : "laman" }) },
  );
  assert.equal(result.text, "laman");
});

test("throws AiUnavailableError when every model is busy", async () => {
  let count = 0;
  await assert.rejects(
    generateWithFallback(
      { contents: "q" },
      { models: ["a", "b"], sleepFn: noSleep, generate: async () => { count++; throw busy(); } },
    ),
    AiUnavailableError,
  );
  assert.equal(count, 4); // 2 attempts × 2 models
});

test("does not retry non-temporary errors", async () => {
  let count = 0;
  await assert.rejects(
    generateWithFallback(
      { contents: "q" },
      {
        models: ["a", "b"],
        sleepFn: noSleep,
        generate: async () => {
          count++;
          throw Object.assign(new Error("API key not valid"), { status: 400 });
        },
      },
    ),
    /API key not valid/,
  );
  assert.equal(count, 1);
});

test("model chain: primary from env first, de-duplicated, configurable fallbacks", () => {
  const saved = { m: process.env.GEMINI_MODEL, f: process.env.GEMINI_FALLBACK_MODELS };
  try {
    process.env.GEMINI_MODEL = "gemini-3.8-flash";
    process.env.GEMINI_FALLBACK_MODELS = "gemini-3.8-flash, gemini-2.5-flash";
    assert.deepEqual(getModelChain(), ["gemini-3.8-flash", "gemini-2.5-flash"]);
    delete process.env.GEMINI_FALLBACK_MODELS;
    assert.equal(getModelChain()[0], "gemini-3.8-flash");
    assert.ok(getModelChain().length > 1);
  } finally {
    if (saved.m === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = saved.m;
    if (saved.f === undefined) delete process.env.GEMINI_FALLBACK_MODELS; else process.env.GEMINI_FALLBACK_MODELS = saved.f;
  }
});

test("abandons a hung request and moves to the next model", async () => {
  const calls: string[] = [];
  const result = await generateWithFallback(
    { contents: "q" },
    {
      models: ["hangs", "backup"],
      sleepFn: noSleep,
      attemptTimeoutMs: 1000,
      generate: ({ model }) => {
        calls.push(model);
        return model === "hangs" ? new Promise(() => {}) : Promise.resolve({ text: "ok" });
      },
    },
  );
  assert.equal(result.model, "backup");
  assert.deepEqual(calls, ["hangs", "backup"]); // a timeout skips straight to the next model
});

test("asks for minimal thinking unless the caller sets it", async () => {
  const seen: unknown[] = [];
  await generateWithFallback(
    { contents: "q" },
    { models: ["a"], sleepFn: noSleep, generate: async (p) => (seen.push(p.config?.thinkingConfig), { text: "ok" }) },
  );
  await generateWithFallback(
    { contents: "q", config: { thinkingConfig: { thinkingBudget: 512 } } },
    { models: ["a"], sleepFn: noSleep, generate: async (p) => (seen.push(p.config?.thinkingConfig), { text: "ok" }) },
  );
  assert.deepEqual(seen, [{ thinkingLevel: "MINIMAL" }, { thinkingBudget: 512 }]);
});

test("skips a model whose quota is used up, without retrying it", async () => {
  const calls: string[] = [];
  const result = await generateWithFallback(
    { contents: "q" },
    {
      models: ["out", "backup"],
      sleepFn: noSleep,
      generate: async ({ model }) => {
        calls.push(model);
        if (model === "out") {
          throw Object.assign(new Error('{"error":{"code":429,"message":"You exceeded your current quota"}}'), { status: 429 });
        }
        return { text: "ok" };
      },
    },
  );
  assert.deepEqual(calls, ["out", "backup"]);
  assert.equal(result.model, "backup");
});

test("asks again without the fast settings when a model refuses them", async () => {
  const configs: unknown[] = [];
  const result = await generateWithFallback(
    { contents: "q", config: { responseMimeType: "application/json", maxOutputTokens: 100 } },
    {
      models: ["picky"],
      sleepFn: noSleep,
      generate: async (p) => {
        configs.push(p.config);
        if (p.config?.thinkingConfig) {
          throw Object.assign(new Error("Request contains an invalid argument. INVALID_ARGUMENT"), { status: 400 });
        }
        return { text: "ok" };
      },
    },
  );
  assert.equal(result.text, "ok");
  // MINIMAL refused, LOW refused, then the plain request without optional settings.
  assert.equal(configs.length, 3);
  assert.deepEqual(configs[2], { maxOutputTokens: 100 });
});

test("a model that refuses MINIMAL thinking is asked with LOW, and remembered", async () => {
  const levels: unknown[] = [];
  const generate = async (p: { config?: { thinkingConfig?: { thinkingLevel?: string } } }) => {
    const level = p.config?.thinkingConfig?.thinkingLevel;
    levels.push(level);
    if (level === "MINIMAL") {
      throw Object.assign(
        new Error('{"error":{"code":400,"message":"Thinking level MINIMAL is not supported for this model.","status":"INVALID_ARGUMENT"}}'),
        { status: 400 },
      );
    }
    return { text: "ok" };
  };
  await generateWithFallback({ contents: "q1", config: { responseMimeType: "application/json" } }, { models: ["like-3.8"], sleepFn: noSleep, generate });
  await generateWithFallback({ contents: "q2" }, { models: ["like-3.8"], sleepFn: noSleep, generate });
  // First question: MINIMAL refused, LOW works. Second question starts at LOW.
  assert.deepEqual(levels, ["MINIMAL", "LOW", "LOW"]);
});
