import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Loads config/firebase.ts in a fresh process with only the given settings,
 * then runs `script` with its `auth`. It runs in an empty folder, so no .env
 * file is read.
 */
function loadFirebaseConfig(
  env: Record<string, string>,
  script = "",
): Promise<{ status: number | null; stdout: string; stderr: string }> {
  const dir = mkdtempSync(join(tmpdir(), "firebase-config-"));
  const target = pathToFileURL(join(__dirname, "firebase.ts")).href;
  const code = `const { auth } = await import(${JSON.stringify(target)}); console.log("LOADED"); ${script}`;
  const child = spawn(
    process.execPath,
    ["--import", pathToFileURL(require.resolve("tsx/esm")).href, "--input-type=module", "-e", code],
    { cwd: dir, env: { PATH: process.env.PATH ?? "", SystemRoot: process.env.SystemRoot ?? "", ...env } },
  );
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => (stdout += chunk));
  child.stderr.on("data", (chunk) => (stderr += chunk));
  const timer = setTimeout(() => child.kill(), 60_000);
  return new Promise((resolve) => {
    child.on("close", (status) => {
      clearTimeout(timer);
      rmSync(dir, { recursive: true, force: true });
      resolve({ status, stdout, stderr });
    });
  });
}

/**
 * Stands in for the Firebase Auth emulator's account lookup, which Firebase
 * Admin calls on every sign-in in emulator mode (to refuse disabled users).
 */
async function fakeEmulator(accounts: Record<string, { disabled?: boolean }>) {
  const lookups: string[] = [];
  const server: Server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      lookups.push(req.url ?? "");
      const ids: string[] = JSON.parse(body || "{}").localId ?? [];
      const users = ids.filter((id) => accounts[id]).map((id) => ({ localId: id, ...accounts[id] }));
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(users.length ? { users } : {}));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const host = `127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { host, lookups, close: () => new Promise((resolve) => server.close(resolve)) };
}

/** An unsigned ID token like the emulator issues. */
function emulatorToken(uid: string, project: string): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: `https://securetoken.google.com/${project}`, aud: project, sub: uid, user_id: uid,
    auth_time: now, iat: now, exp: now + 3600, phone_number: "+639000000101",
    firebase: { identities: { phone: ["+639000000101"] }, sign_in_provider: "phone" },
  };
  return [{ alg: "none", typ: "JWT" }, payload]
    .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
    .join(".") + ".";
}

const PROJECT = "demo-tarabaymais";

test("the Auth emulator is refused with NODE_ENV=production", async () => {
  const run = await loadFirebaseConfig({ FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099", FIREBASE_PROJECT_ID: PROJECT, NODE_ENV: "production" });
  assert.notEqual(run.status, 0);
  assert.doesNotMatch(run.stdout, /LOADED/);
  assert.match(run.stderr, /FIREBASE_AUTH_EMULATOR_HOST is set/);
});

test("the Auth emulator is refused when NODE_ENV is not set", async () => {
  const run = await loadFirebaseConfig({ FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099", FIREBASE_PROJECT_ID: PROJECT });
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /FIREBASE_AUTH_EMULATOR_HOST is set/);
});

test("with NODE_ENV=development, sign-in is checked by the emulator, not the simulated sign-in", async () => {
  const emulator = await fakeEmulator({ "demo-farmer": {}, "demo-blocked": { disabled: true } });
  try {
    const check = (label: string, token: string) =>
      `await auth.verifyIdToken(${JSON.stringify(token)}).then(
         (t) => console.log(${JSON.stringify(label)}, "ACCEPTED", t.uid),
         (e) => console.log(${JSON.stringify(label)}, "REFUSED", e.code));`;
    const run = await loadFirebaseConfig(
      { FIREBASE_AUTH_EMULATOR_HOST: emulator.host, FIREBASE_PROJECT_ID: PROJECT, NODE_ENV: "development" },
      [
        check("demo", emulatorToken("demo-farmer", PROJECT)),
        // The simulated sign-in would accept both of these.
        check("other-project", emulatorToken("demo-farmer", "another-project")),
        check("disabled", emulatorToken("demo-blocked", PROJECT)),
      ].join("\n"),
    );
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /demo ACCEPTED demo-farmer/);
    assert.match(run.stdout, /other-project REFUSED/);
    assert.match(run.stdout, /disabled REFUSED auth\/user-disabled/);
    assert.match(run.stderr, /Demo mode: sign-in uses the Firebase Auth emulator/);
    assert.ok(emulator.lookups.some((url) => url.includes(`/projects/${PROJECT}/accounts:lookup`)), emulator.lookups.join());
  } finally {
    await emulator.close();
  }
});
