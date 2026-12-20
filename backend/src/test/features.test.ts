// Harness first: it isolates the environment before any app code loads.
import { db, fakeGemini, makeUser, startTestApp, type TestApp } from "./harness";
import { after, afterEach, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { Role } from "@prisma/client";
import { isUnsetOrPlaceholder } from "../lib/features";

/**
 * Without a Gemini key or Supabase Storage (allowed in development, e.g. the
 * Docker demo), the features that need one answer 503 with a message naming
 * the missing setting, before anything is saved or sent; the rest still works.
 */
const FEATURE_ENV = ["GEMINI_API_KEY", "GEMINI_API_KEY_RAG", "GEMINI_API_KEY_FALLBACK", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
const saved = new Map<string, string | undefined>();

let app: TestApp;
let geminiCalls = 0;

before(async () => {
  makeUser("ana", Role.FARMER);
  makeUser("officer", Role.OFFICER);
  app = await startTestApp();
});
after(() => app.close());

beforeEach(() => {
  db.reset();
  geminiCalls = 0;
  fakeGemini(() => {
    geminiCalls++;
    return "{}";
  });
  for (const key of FEATURE_ENV) saved.set(key, process.env[key]);
  db.on("cropCycle.findFirst", () => ({ id: "cycle-ana" }));
});
afterEach(() => {
  for (const [key, value] of saved) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fakeGemini(null);
});

function removeGeminiKeys(): void {
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY_RAG;
  delete process.env.GEMINI_API_KEY_FALLBACK;
}

function photoForm(field: string): FormData {
  const form = new FormData();
  form.append(field, new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: "image/jpeg" }), "leaf.jpg");
  return form;
}

test("without a Gemini key, the scanner answers 503 AI_NOT_CONFIGURED and calls nothing", async () => {
  removeGeminiKeys();
  const res = await app.call("POST", "/api/v1/ai/scan", { as: "ana", form: photoForm("image") });
  assert.equal(res.status, 503);
  assert.equal(res.body.details.code, "AI_NOT_CONFIGURED");
  assert.match(res.body.error, /GEMINI_API_KEY/);
  assert.equal(geminiCalls, 0);
  assert.equal(db.created("plantScan").length, 0);
});

test("without a Gemini key, Maisy's chat answers 503 AI_NOT_CONFIGURED and saves nothing", async () => {
  removeGeminiKeys();
  const res = await app.call("POST", "/api/v1/ai/chat", { as: "ana", json: { prompt: "Ano ang gagawin sa harabas?" } });
  assert.equal(res.status, 503);
  assert.equal(res.body.details.code, "AI_NOT_CONFIGURED");
  assert.equal(geminiCalls, 0);
  assert.equal(db.created("chatMessage").length, 0);
});

test("a placeholder key from .env.example counts as missing", async () => {
  removeGeminiKeys();
  process.env.GEMINI_API_KEY = "your-gemini-api-key";
  const res = await app.call("POST", "/api/v1/ai/chat", { as: "ana", json: { prompt: "Kumusta?" } });
  assert.equal(res.status, 503);
  assert.equal(res.body.details.code, "AI_NOT_CONFIGURED");
});

test("without Supabase Storage, an observation with a photo answers 503 and saves nothing", async () => {
  delete process.env.SUPABASE_URL;
  const form = photoForm("image");
  form.append("title", "Dilaw na dahon");
  form.append("severity", "LOW");
  const res = await app.call("POST", "/api/v1/observations/cycle-ana", { as: "ana", form });
  assert.equal(res.status, 503);
  assert.equal(res.body.details.code, "STORAGE_NOT_CONFIGURED");
  assert.equal(db.created("observation").length, 0);
});

test("without Supabase Storage, an observation without a photo is still saved", async () => {
  delete process.env.SUPABASE_URL;
  const res = await app.call("POST", "/api/v1/observations/cycle-ana", {
    as: "ana",
    json: { title: "Dilaw na dahon", severity: "LOW" },
  });
  assert.equal(res.status, 201);
  assert.equal(db.created("observation").length, 1);
});

test("without Supabase Storage, a knowledge upload answers 503 before reading the file", async () => {
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const form = new FormData();
  form.append("file", new Blob(["Gabay sa mais"], { type: "text/plain" }), "gabay.txt");
  form.append("title", "Gabay");
  const res = await app.call("POST", "/api/v1/admin/knowledge/documents", { as: "officer", form });
  assert.equal(res.status, 503);
  assert.equal(res.body.details.code, "STORAGE_NOT_CONFIGURED");
  assert.equal(db.created("knowledgeDocument").length, 0);
});

test("placeholder detection", () => {
  for (const unset of [undefined, "", "  ", "your-gemini-api-key", "PASTE_KEY_HERE", "https://your-project-ref.supabase.co"]) {
    assert.equal(isUnsetOrPlaceholder(unset), true, String(unset));
  }
  for (const real of ["AIzaSyRealLookingKey", "https://abcd.supabase.co"]) {
    assert.equal(isUnsetOrPlaceholder(real), false, real);
  }
});
