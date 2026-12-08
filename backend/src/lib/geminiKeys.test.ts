/**
 * Run: npx tsx --test src/lib/geminiKeys.test.ts
 * Fake keys and a fake generate function — no real Gemini calls.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { generateWithFallback } from "./gemini";
import { getApiKeys, resetQuotaCooldowns, withKeyFallback } from "./geminiKeys";

const quota = () =>
  Object.assign(new Error('{"error":{"code":429,"message":"You exceeded your current quota"}}'), { status: 429 });
const busy = () => Object.assign(new Error("This model is currently experiencing high demand."), { status: 503 });
const noSleep = async () => {};

beforeEach(() => resetQuotaCooldowns());

test("keys: main key first, backup second, no duplicates or blanks", () => {
  const saved = { ...process.env };
  try {
    process.env.GEMINI_API_KEY = "main";
    process.env.GEMINI_API_KEY_RAG = "rag";
    process.env.GEMINI_API_KEY_FALLBACK = "backup";
    assert.deepEqual(getApiKeys(), ["rag", "backup"]);
    delete process.env.GEMINI_API_KEY_RAG;
    assert.deepEqual(getApiKeys(), ["main", "backup"]);
    process.env.GEMINI_API_KEY_FALLBACK = "  ";
    assert.deepEqual(getApiKeys(), ["main"]);
    process.env.GEMINI_API_KEY_FALLBACK = "main";
    assert.deepEqual(getApiKeys(), ["main"]);
  } finally {
    for (const k of ["GEMINI_API_KEY", "GEMINI_API_KEY_RAG", "GEMINI_API_KEY_FALLBACK"]) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});

test("quota used up on key 1: the same model answers with key 2", async () => {
  const calls: string[] = [];
  const result = await generateWithFallback(
    { contents: "q" },
    {
      models: ["best", "lite"],
      keys: ["k1", "k2"],
      sleepFn: noSleep,
      generate: async ({ model }, key) => {
        calls.push(`${model}/${key}`);
        if (key === "k1") throw quota();
        return { text: "ok" };
      },
    },
  );
  assert.deepEqual(calls, ["best/k1", "best/k2"]);
  assert.equal(result.model, "best");
});

test("a busy model is not retried with the other key", async () => {
  const calls: string[] = [];
  const result = await generateWithFallback(
    { contents: "q" },
    {
      models: ["best", "lite"],
      keys: ["k1", "k2"],
      sleepFn: noSleep,
      generate: async ({ model }, key) => {
        calls.push(`${model}/${key}`);
        if (model === "best") throw busy();
        return { text: "ok" };
      },
    },
  );
  assert.deepEqual(calls, ["best/k1", "best/k1", "lite/k1"]);
  assert.equal(result.model, "lite");
});

test("after a quota error, the key is skipped for that model on the next question", async () => {
  const calls: string[] = [];
  const deps = {
    models: ["best"],
    keys: ["k1", "k2"],
    sleepFn: noSleep,
    generate: async ({ model }: { model: string }, key: string) => {
      calls.push(`${model}/${key}`);
      if (key === "k1") throw quota();
      return { text: "ok" };
    },
  };
  await generateWithFallback({ contents: "q1" }, deps);
  await generateWithFallback({ contents: "q2" }, deps);
  assert.deepEqual(calls, ["best/k1", "best/k2", "best/k2"]);
});

test("a mistyped backup key is skipped instead of failing the answer", async () => {
  const result = await generateWithFallback(
    { contents: "q" },
    {
      models: ["best"],
      keys: ["k1", "typo"],
      sleepFn: noSleep,
      generate: async (_p, key) => {
        if (key === "k1") throw quota();
        throw Object.assign(new Error("API key not valid. Please pass a valid API key."), { status: 400 });
      },
    },
  ).catch((e: Error) => e);
  // Both keys unusable: the farmer gets the normal "busy" handling, not a crash.
  assert.equal((result as Error).name, "AiUnavailableError");
});

test("embeddings: quota on key 1 moves to key 2; other errors are not retried", async () => {
  const used: string[] = [];
  const out = await withKeyFallback(
    "Embedding",
    "embed",
    async (client) => {
      const key = (client as unknown as { apiKey?: string }).apiKey ?? "?";
      used.push(key);
      if (used.length === 1) throw quota();
      return "vector";
    },
    ["k1", "k2"],
  );
  assert.equal(out, "vector");
  assert.equal(used.length, 2);

  let calls = 0;
  await assert.rejects(
    withKeyFallback("Embedding", "embed2", async () => {
      calls++;
      throw new Error("bad request");
    }, ["k1", "k2"]),
    /bad request/,
  );
  assert.equal(calls, 1);
});
