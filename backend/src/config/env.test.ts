import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Loads config/env.ts in a fresh process with only the given settings. It runs
 * in an empty folder, so no .env file is read.
 */
function loadEnv(env: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "env-config-"));
  try {
    const target = pathToFileURL(join(__dirname, "env.ts")).href;
    return spawnSync(
      process.execPath,
      [
        "--import",
        pathToFileURL(require.resolve("tsx/esm")).href,
        "--input-type=module",
        "-e",
        `const { env } = await import(${JSON.stringify(target)}); console.log("LOADED", env.NODE_ENV);`,
      ],
      {
        cwd: dir,
        encoding: "utf8",
        env: { PATH: process.env.PATH ?? "", SystemRoot: process.env.SystemRoot ?? "", ...env },
        timeout: 60_000,
      },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const BASE = { DATABASE_URL: "postgresql://demo@db:5432/demo", FIREBASE_PROJECT_ID: "demo-tarabaymais" };
const FEATURE_KEYS = {
  SUPABASE_URL: "https://abcd.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
  GEMINI_API_KEY: "gemini-key",
};

test("a real server still stops at startup without the Gemini and Supabase keys", () => {
  for (const nodeEnv of ["production", undefined]) {
    const run = loadEnv({ ...BASE, ...(nodeEnv ? { NODE_ENV: nodeEnv } : {}) });
    assert.equal(run.status, 1, `NODE_ENV=${nodeEnv}`);
    assert.doesNotMatch(run.stdout, /LOADED/);
    for (const key of Object.keys(FEATURE_KEYS)) assert.match(run.stderr, new RegExp(`${key}: ${key} is required`));
  }
});

test("a real server starts with the keys set", () => {
  const run = loadEnv({ ...BASE, ...FEATURE_KEYS, NODE_ENV: "production" });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /LOADED production/);
});

test("with NODE_ENV=development (the Docker demo) the keys may be missing or empty", () => {
  const run = loadEnv({ ...BASE, NODE_ENV: "development", SUPABASE_URL: "", GEMINI_API_KEY: "" });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /LOADED development/);
});

test("a malformed SUPABASE_URL is still refused in development", () => {
  const run = loadEnv({ ...BASE, NODE_ENV: "development", SUPABASE_URL: "not a url" });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /SUPABASE_URL must be a URL/);
});
