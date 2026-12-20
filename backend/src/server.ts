// Must be first: loads .env and exits with a clear message if config is invalid.
import { env } from "./config/env";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

import authRoutes from "./routes/authRoutes";
import farmRoutes from "./routes/farmRoutes";
import cropCycleRoutes from "./routes/cropCycleRoutes";
import caseRoutes from "./routes/caseRoutes";
import aiRoutes from "./routes/aiRoutes";
import analyticsRoutes from "./routes/analyticsRoutes";
import activityRoutes from "./routes/activityRoutes";
import userRoutes from "./routes/userRoutes";
import syncRoutes from "./routes/syncRoutes";
import officerRoutes from "./routes/officerRoutes";
import notificationRoutes from "./routes/notificationRoutes";
import knowledgeRoutes from "./routes/knowledgeRoutes";

import { errorMiddleware } from "./middlewares/errorMiddleware";
import { closeCache } from "./lib/cache";
import { startInactivitySweep } from "./lib/inactivity";
import { knowledgeQueue } from "./lib/knowledge/processor";
import { isAllowedOrigin } from "./lib/cors";
import { aiConfigured, storageConfigured } from "./lib/features";

// Migrations run once per deploy via `npm run db:migrate:deploy` (prestart /
// Render pre-deploy command), not inside every server process.

const app = express();
const port = env.PORT;

// Render sits behind one trusted proxy; rate limiting needs the client IP.
app.set("trust proxy", 1);

// ── Security headers ──────────────────────────────────────────────────────────
app.use(helmet());

// ── CORS ──────────────────────────────────────────────────────────────────────
// Exact origins from CLIENT_ORIGINS plus this project's own Vercel deployments
// (VERCEL_PREVIEW_PREFIX, default "tarabay"). See lib/cors.ts.
app.use(
  cors({
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) return callback(null, true);
      return callback(new Error(`CORS: origin '${origin}' is not permitted`));
    },
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type"],
    credentials: true,
  }),
);

// ── Body parsing ──────────────────────────────────────────────────────────────
app.use(express.json({ limit: "1mb" }));

// ── Rate limiting ─────────────────────────────────────────────────────────────
/** Strict limiter for auth and AI endpoints */
const sensitiveRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 60, // max 60 requests per window per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: "Too many requests — please try again later",
  },
});

/** General API limiter */
const generalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: "Too many requests — please try again later",
  },
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/api/v1/auth", sensitiveRateLimiter, authRoutes);
app.use("/api/v1/ai", sensitiveRateLimiter, aiRoutes);

app.use("/api/v1/farm", generalRateLimiter, farmRoutes);
app.use("/api/v1/crop-cycles", generalRateLimiter, cropCycleRoutes);
app.use("/api/v1/case", generalRateLimiter, caseRoutes);
app.use("/api/v1/analytics", generalRateLimiter, analyticsRoutes);
app.use("/api/v1/officer", generalRateLimiter, officerRoutes);
app.use("/api/v1/notifications", generalRateLimiter, notificationRoutes);
app.use("/api/v1/admin/knowledge", generalRateLimiter, knowledgeRoutes);
app.use("/api/v1/", generalRateLimiter, activityRoutes);
app.use("/api/v1/register", generalRateLimiter, userRoutes);
app.use("/api/v1/sync", generalRateLimiter, syncRoutes);

// ── Health check ──────────────────────────────────────────────────────────────
app.get("/api/health", (_req, res) => {
  res.json({ success: true, data: { status: "ok" } });
});

// ── Centralized error handler (MUST be last) ──────────────────────────────────
app.use(errorMiddleware);

const server = app.listen(port, () => {
  console.info(`[Server] Running at http://localhost:${port}`);
  // Only possible in development (config/env.ts): say which features are off.
  if (!aiConfigured()) {
    console.warn("[Server] GEMINI_API_KEY is not set: the plant scanner, Maisy's chat and knowledge uploads answer 503 AI_NOT_CONFIGURED.");
  }
  if (!storageConfigured()) {
    console.warn("[Server] Supabase Storage is not set: photo and document uploads answer 503 STORAGE_NOT_CONFIGURED.");
  }
  startInactivitySweep();
  knowledgeQueue.start();
});

// ── Graceful shutdown ─────────────────────────────────────────────────────────
async function shutdown(signal: string) {
  console.info(`[Server] ${signal} received, shutting down gracefully...`);
  // Before server.close, which can wait on open connections until the forced exit.
  const queueStopped = knowledgeQueue
    .stop()
    .catch((err: unknown) => console.error("[Server] Error stopping document queue:", err));
  server.close(async () => {
    console.info("[Server] HTTP server closed");
    await queueStopped;
    try {
      await closeCache();
      console.info("[Server] Redis connection closed");
    } catch (err) {
      console.error("[Server] Error closing Redis:", err);
    }
    process.exit(0);
  });

  // Force exit after 10s
  setTimeout(() => {
    console.error("[Server] Forced shutdown after timeout");
    process.exit(1);
  }, 10_000);
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
