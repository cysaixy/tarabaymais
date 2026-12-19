/**
 * Test harness for HTTP-level tests of the real routes, with no outside services.
 *
 * Import this module FIRST in a test file. On load it:
 *  - replaces every outside address and key with a dead or fake value, so a
 *    real `.env` (which may point at a shared, hosted database) is never used;
 *  - installs an in-memory fake Prisma client (see FakeDb) before any app code
 *    creates the real one (src/config/prisma.ts reuses `global.prisma`);
 *  - blocks every network call except to the local test server and the fake
 *    Gemini API that a test can switch on with `fakeGemini`.
 *
 * Each test file runs in its own process (node --test), so these changes stay
 * inside that file.
 */
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { Role } from "@prisma/client";

// ── 1. Safe environment ───────────────────────────────────────────────────────
// Set before any app module loads; dotenv never overrides a variable that is
// already set, so the values in a real .env are ignored for these keys.
const SAFE_ENV: Record<string, string> = {
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://test:test@127.0.0.1:1/never_used",
  DIRECT_URL: "postgresql://test:test@127.0.0.1:1/never_used",
  REDIS_URL: "",
  CACHE_ENABLED: "false",
  FIREBASE_PROJECT_ID: "demo-test",
  FIREBASE_CLIENT_EMAIL: "",
  FIREBASE_PRIVATE_KEY: "",
  GOOGLE_APPLICATION_CREDENTIALS: "",
  SUPABASE_URL: "http://127.0.0.1:1",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key",
  GEMINI_API_KEY: "test-gemini-key",
  GEMINI_API_KEY_RAG: "test-gemini-key",
  GEMINI_API_KEY_FALLBACK: "",
  KB_LLM_API_KEY: "",
  SEMAPHORE_API_KEY: "",
  DEMO_FARMER_PHONES: "",
};
for (const [key, value] of Object.entries(SAFE_ENV)) process.env[key] = value;

// ── 2. Fake Prisma ────────────────────────────────────────────────────────────

export interface FakeCall {
  key: string; // "model.method", e.g. "observation.create"
  args: unknown;
}

type Handler = (args: any) => unknown;

/**
 * A stand-in for PrismaClient. Any `prisma.<model>.<method>(args)` call is
 * recorded and answered by a handler the test registers with `on()`, or by a
 * simple default (find → null/[], count → 0, create → the data plus an id).
 */
export class FakeDb {
  calls: FakeCall[] = [];
  private handlers = new Map<string, Handler>();
  private seq = 0;

  on(key: string, handler: Handler): this {
    this.handlers.set(key, handler);
    return this;
  }

  reset(): void {
    this.calls = [];
    this.handlers.clear();
    this.seq = 0;
  }

  callsTo(key: string): FakeCall[] {
    return this.calls.filter((c) => c.key === key);
  }

  /** The `data` passed to every `<model>.create` call. */
  created(model: string): Record<string, unknown>[] {
    return this.callsTo(`${model}.create`).map(
      (c) => (c.args as { data: Record<string, unknown> }).data,
    );
  }

  readonly client: unknown = new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (typeof prop !== "string") return undefined;
        if (prop === "then") return undefined; // not a promise
        if (prop === "$transaction") {
          return async (arg: unknown) =>
            typeof arg === "function"
              ? (arg as (tx: unknown) => unknown)(this.client)
              : Promise.all(arg as Promise<unknown>[]);
        }
        if (prop.startsWith("$")) {
          return async (...args: unknown[]) => this.answer(prop, "", args);
        }
        return new Proxy(
          {},
          {
            get: (_t, method) =>
              typeof method === "string"
                ? async (args: unknown) => this.answer(prop, method, args)
                : undefined,
          },
        );
      },
    },
  );

  private async answer(model: string, method: string, args: unknown): Promise<unknown> {
    const key = method ? `${model}.${method}` : model;
    this.calls.push({ key, args });
    const handler = this.handlers.get(key);
    if (handler) return handler(args);
    return this.fallback(model, method, args);
  }

  private fallback(model: string, method: string, args: unknown): unknown {
    const data = ((args as { data?: Record<string, unknown> } | undefined)?.data ?? {}) as Record<
      string,
      unknown
    >;
    switch (method) {
      case "findFirst":
      case "findUnique":
        return null;
      case "findMany":
      case "groupBy":
        return [];
      case "count":
        return 0;
      case "aggregate":
        return { _count: 0, _sum: {}, _avg: {} };
      case "create":
        return { id: `${model}-${++this.seq}`, createdAt: new Date(), ...data };
      case "update":
      case "upsert":
        return { id: `${model}-${++this.seq}`, ...data };
      case "updateMany":
      case "deleteMany":
      case "createMany":
        return { count: 0 };
      case "delete":
        return {};
      case "": // $queryRaw, $executeRaw…
        return model === "$executeRaw" || model === "$executeRawUnsafe" ? 0 : [];
      default:
        return null;
    }
  }
}

export const db = new FakeDb();
(global as unknown as { prisma: unknown }).prisma = db.client;

// ── 3. Network guard and fake Gemini ──────────────────────────────────────────

type GeminiReply = (body: unknown, url: string) => unknown;
let geminiReply: GeminiReply | null = null;

/**
 * Makes calls to the Gemini API answer with `reply(requestBody)`. The reply is
 * the text the model "wrote", e.g. a JSON diagnosis. Embedding calls answer
 * with a zero vector. Pass null to block Gemini again.
 */
export function fakeGemini(reply: GeminiReply | null): void {
  geminiReply = reply;
}

const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const host = new URL(url).hostname;
  if (host === "127.0.0.1" || host === "localhost") return realFetch(input, init);

  if (host.endsWith("googleapis.com") && geminiReply) {
    const raw = init?.body ?? (input instanceof Request ? await input.text() : undefined);
    const body: unknown = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (/:(batchEmbedContents|embedContent)/.test(url)) {
      const values = new Array(768).fill(0);
      const json = url.includes("batchEmbed") ? { embeddings: [{ values }] } : { embedding: { values } };
      return Response.json(json);
    }
    const text = String(geminiReply(body, url));
    return Response.json({
      candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP", index: 0 }],
    });
  }

  throw new Error(`[test harness] Network call blocked: ${host}`);
}) as typeof fetch;

// ── 4. Users and sign-in ──────────────────────────────────────────────────────

export interface TestUser {
  id: string;
  role: Role;
  phone: string;
  municipality: string | null;
  isSuspended: boolean;
  isActive: boolean;
  lastActiveAt: Date;
  firstName: string;
  lastName: string;
  farmerProfile: null;
}

export const users = new Map<string, TestUser>();

export function makeUser(
  id: string,
  role: Role,
  extra: Partial<TestUser> = {},
): TestUser {
  const user: TestUser = {
    id,
    role,
    phone: `+6390000000${String(users.size).padStart(2, "0")}`, // clearly fake test number
    municipality: role === Role.OFFICER ? null : "Alcala",
    isSuspended: false,
    isActive: true,
    lastActiveAt: new Date(),
    firstName: id,
    lastName: "Test",
    farmerProfile: null,
    ...extra,
  };
  users.set(id, user);
  return user;
}

/** The bearer token the fake Firebase accepts for a user id. */
export const tokenFor = (id: string): string => `test-token:${id}`;

/** Answers the user lookups `authenticate` makes from the `users` map. */
function installUserLookups(): void {
  db.on("user.findUnique", ({ where }: { where: { id?: string } }) =>
    where.id ? (users.get(where.id) ?? null) : null,
  );
  db.on("user.findFirst", () => null);
}

// ── 5. The app ────────────────────────────────────────────────────────────────

/**
 * Same prefixes and order as src/server.ts (a test checks they stay in sync).
 * Security middleware (helmet, CORS, rate limits) is left out on purpose.
 */
export const MOUNTS: Array<[prefix: string, module: string]> = [
  ["/api/v1/auth", "authRoutes"],
  ["/api/v1/ai", "aiRoutes"],
  ["/api/v1/farm", "farmRoutes"],
  ["/api/v1/crop-cycles", "cropCycleRoutes"],
  ["/api/v1/case", "caseRoutes"],
  ["/api/v1/analytics", "analyticsRoutes"],
  ["/api/v1/officer", "officerRoutes"],
  ["/api/v1/notifications", "notificationRoutes"],
  ["/api/v1/admin/knowledge", "knowledgeRoutes"],
  ["/api/v1/", "activityRoutes"],
  ["/api/v1/register", "user.routes"],
  ["/api/v1/sync", "sync.routes"],
];

export interface TestResponse {
  status: number;
  body: any;
}

export interface TestApp {
  call(
    method: string,
    path: string,
    options?: { as?: string; token?: string; json?: unknown; form?: FormData },
  ): Promise<TestResponse>;
  close(): Promise<void>;
}

/** Every role claim the app tried to set, in order: [uid, claims]. */
export const claimCalls: [string, Record<string, unknown>][] = [];

export async function startTestApp(): Promise<TestApp> {
  const express = (await import("express")).default;
  const { errorMiddleware } = await import("../middlewares/error.middleware");
  const { auth } = await import("../config/firebase");

  // Fake Firebase: only tokens made by tokenFor() are valid.
  const fakeAuth = auth as unknown as {
    verifyIdToken: (token: string) => Promise<unknown>;
    setCustomUserClaims: (uid: string, claims: Record<string, unknown>) => Promise<void>;
  };
  fakeAuth.verifyIdToken = async (token: string) => {
    const match = /^test-token:(.+)$/.exec(token);
    if (!match) throw new Error("Firebase rejected the token");
    const uid = match[1]!;
    return { uid, phone_number: users.get(uid)?.phone };
  };
  fakeAuth.setCustomUserClaims = async (uid, claims) => {
    claimCalls.push([uid, claims]);
  };

  const app = express();
  app.use(express.json({ limit: "1mb" }));
  for (const [prefix, name] of MOUNTS) {
    const mod = (await import(`../routes/${name}`)) as { default: import("express").Router };
    app.use(prefix, mod.default);
  }
  app.use(errorMiddleware);

  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;

  return {
    async call(method, path, options = {}) {
      installUserLookups();
      const token = options.token ?? (options.as ? tokenFor(options.as) : undefined);
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      let body: string | FormData | undefined;
      if (options.form) body = options.form;
      else if (options.json !== undefined) {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(options.json);
      }
      const res = await realFetch(`http://127.0.0.1:${port}${path}`, {
        method,
        headers,
        ...(body !== undefined ? { body } : {}),
      });
      const text = await res.text();
      let parsed: unknown = text;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        // keep raw text
      }
      return { status: res.status, body: parsed };
    },
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      ),
  };
}
