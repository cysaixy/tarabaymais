import "dotenv/config";
import { z } from "zod";

/**
 * Validates environment variables once at startup, so a missing secret fails
 * fast with a clear message instead of a confusing error on the first request.
 */
/** An empty "KEY=" line counts as unset. */
const unsetIfEmpty = (value: unknown) => (value === "" ? undefined : value);

/**
 * Keys that only some features need. A real server must have them, so a missing
 * one stops the start as before. With NODE_ENV=development or test (said
 * explicitly, as for the simulated sign-in in config/firebase.ts) they may be
 * left out, as in the Docker demo: those features then answer with a clear 503
 * (src/lib/features.ts) and the rest of the app works.
 */
const FEATURE_KEYS = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "GEMINI_API_KEY"] as const;
const featureKeysOptional =
  process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test";

const fields = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  /**
   * Optional direct or session-mode URL, read only by Prisma migrations
   * (prisma.config.ts, scripts/baseline-migrations.cjs) when DATABASE_URL is
   * Supabase's transaction pooler. The server itself never reads it.
   */
  DIRECT_URL: z.string().optional(),

  FIREBASE_PROJECT_ID: z.string().min(1, "FIREBASE_PROJECT_ID is required"),
  FIREBASE_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),

  SUPABASE_URL: z.preprocess(unsetIfEmpty, z.string().url("SUPABASE_URL must be a URL").optional()),
  SUPABASE_SERVICE_ROLE_KEY: z.preprocess(unsetIfEmpty, z.string().optional()),
  SUPABASE_STORAGE_BUCKET: z.string().optional(),
  /** Private bucket for knowledge-base documents (default "knowledge-documents"). */
  SUPABASE_KNOWLEDGE_BUCKET: z.string().optional(),

  GEMINI_API_KEY: z.preprocess(unsetIfEmpty, z.string().optional()),
  GEMINI_API_KEY_RAG: z.string().optional(),
  /** Optional backup key, used when the main key's quota is used up (see src/lib/geminiKeys.ts). */
  GEMINI_API_KEY_FALLBACK: z.string().optional(),
  GEMINI_MODEL: z.string().optional(),
  GEMINI_FALLBACK_MODELS: z.string().optional(),

  /** AI used to process uploaded knowledge-base documents. */
  KB_LLM_PROVIDER: z.enum(["gemini"]).default("gemini"),
  KB_LLM_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
  /** Optional separate key, so big uploads don't use up the farmers' chat quota. */
  KB_LLM_API_KEY: z.string().optional(),

  CACHE_ENABLED: z.string().optional(),
  REDIS_URL: z.string().optional(),

  /** Comma-separated exact origins, e.g. https://tarabaymais.vercel.app */
  CLIENT_ORIGINS: z.string().optional(),
  /** Vercel preview hosts are allowed only if they start with this, e.g. "tarabaymais-". */
  VERCEL_PREVIEW_PREFIX: z.string().optional(),

  /** Per-user daily AI limits (protects the Gemini quota). */
  AI_DAILY_SCAN_LIMIT: z.coerce.number().int().positive().default(30),
  AI_DAILY_CHAT_LIMIT: z.coerce.number().int().positive().default(60),

  /**
   * Comma-separated Firebase test numbers that always sign in as farmers
   * (demo accounts). Leave empty in production unless demo accounts are wanted.
   */
  DEMO_FARMER_PHONES: z.string().optional(),

  /** Optional SMS through Semaphore. SMS is off when the key is missing. */
  SEMAPHORE_API_KEY: z.string().optional(),
  SEMAPHORE_SENDER_NAME: z.string().optional(),
});

const schema = fields.superRefine((values, ctx) => {
  if (featureKeysOptional) return;
  for (const key of FEATURE_KEYS) {
    if (!values[key]) ctx.addIssue({ code: "custom", path: [key], message: `${key} is required` });
  }
});

export type Env = z.infer<typeof fields>;

function load(): Env {
  const parsed = schema.safeParse(process.env);
  if (parsed.success) return parsed.data;

  const problems = parsed.error.issues
    .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
    .join("\n");

  // Unit tests run without real secrets; only fail hard when serving.
  if (process.env.NODE_ENV === "test" || process.env.NODE_TEST_CONTEXT) {
    return fields.partial().parse({}) as Env;
  }
  console.error(`[Env] Invalid environment configuration:\n${problems}`);
  process.exit(1);
}

export const env: Env = load();
