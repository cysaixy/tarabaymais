// Harness first: it isolates the environment before any app code loads.
import { claimCalls, db, makeUser, MOUNTS, startTestApp, users, type TestApp } from "./harness";
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Role } from "@prisma/client";

const { FARMER: F, TECHNICIAN: T, OFFICER: O } = Role;

let app: TestApp;

before(async () => {
  makeUser("farmer-1", F);
  makeUser("tech-1", T);
  makeUser("officer-1", O);
  makeUser("suspended-1", F, { isSuspended: true });
  app = await startTestApp();
});
after(() => app.close());
beforeEach(() => db.reset());

test("the harness mounts the routes exactly like server.ts", () => {
  const source = readFileSync(join(__dirname, "..", "server.ts"), "utf8");
  const imports = new Map<string, string>();
  for (const m of source.matchAll(/^import (\w+) from "\.\/routes\/([\w.]+)";$/gm)) {
    imports.set(m[1]!, m[2]!);
  }
  const mounted = [...source.matchAll(/^app\.use\("(\/api\/v1[^"]*)",.*?(\w+)\);$/gm)].map(
    (m) => [m[1]!, imports.get(m[2]!)] as [string, string | undefined],
  );
  assert.deepEqual(mounted, MOUNTS);
});

test("a request without a token is refused with 401", async () => {
  const res = await app.call("GET", "/api/v1/farm");
  assert.equal(res.status, 401);
  assert.equal(res.body.success, false);
});

test("a token Firebase rejects is refused with 401", async () => {
  const res = await app.call("GET", "/api/v1/farm", { token: "forged" });
  assert.equal(res.status, 401);
});

test("a signed-in user with no profile yet cannot use role-guarded routes", async () => {
  const res = await app.call("GET", "/api/v1/farm", { as: "not-registered" });
  assert.equal(res.status, 401);
  assert.match(res.body.error ?? res.body.message ?? "", /not synchronized/i);
});

test("a suspended account is refused with 403 ACCOUNT_SUSPENDED", async () => {
  const res = await app.call("GET", "/api/v1/farm", { as: "suspended-1" });
  assert.equal(res.status, 403);
  assert.equal(res.body.code ?? res.body.details?.code, "ACCOUNT_SUSPENDED");
});

/**
 * Who may call what. A role not listed must get 403. A listed role must get
 * past the guard: any answer except 401/403 (the handler may still say 400 or
 * 404 for the empty test data).
 */
const ACCESS: Array<[method: string, path: string, allowed: Role[]]> = [
  ["POST", "/api/v1/farm", [F]],
  ["GET", "/api/v1/farm", [F, T]],
  ["POST", "/api/v1/crop-cycles/farm/farm-x", [F]],
  ["POST", "/api/v1/activities/cycle-x", [F]],
  ["POST", "/api/v1/observations/cycle-x", [F]],
  ["GET", "/api/v1/observations", [F, T, O]],
  ["POST", "/api/v1/sync", [F]],
  ["GET", "/api/v1/case/pipeline", [F, T, O]],
  ["POST", "/api/v1/case/disaster-report/farm-x", [F]],
  ["PATCH", "/api/v1/case/pipeline/case-x", [T, O]],
  ["PATCH", "/api/v1/case/expert-requests/case-x/resolve", [T, O]],
  ["GET", "/api/v1/analytics/barangays", [T, O]],
  ["GET", "/api/v1/officer/accounts", [T, O]],
  ["PATCH", "/api/v1/officer/accounts/user-x", [O]],
  ["POST", "/api/v1/officer/announcements", [T, O]],
  ["GET", "/api/v1/admin/knowledge/documents", [O]],
  ["GET", "/api/v1/ai/scans/review-queue", [T, O]],
  ["PATCH", "/api/v1/ai/scans/scan-x/review", [T, O]],
  ["GET", "/api/v1/ai/chat/review-queue", [T, O]],
  ["DELETE", "/api/v1/ai/chat/history", [F]],
  ["GET", "/api/v1/notifications", [F, T, O]],
];

const ACCOUNT: Record<Role, string> = { FARMER: "farmer-1", TECHNICIAN: "tech-1", OFFICER: "officer-1" };

for (const [method, path, allowed] of ACCESS) {
  test(`${method} ${path}: only ${allowed.join(", ")}`, async () => {
    for (const role of [F, T, O]) {
      const res = await app.call(method, path, {
        as: ACCOUNT[role],
        ...(method === "GET" ? {} : { json: {} }),
      });
      if (allowed.includes(role)) {
        assert.ok(
          res.status !== 401 && res.status !== 403,
          `${role} should pass the guard, got ${res.status}`,
        );
      } else {
        assert.equal(res.status, 403, `${role} should be refused`);
      }
    }
  });
}

// H3: demo farmer numbers come only from DEMO_FARMER_PHONES (empty by default).
test("a demo farmer number gets the farmer role claim only when DEMO_FARMER_PHONES lists it", async () => {
  const phone = users.get("farmer-1")!.phone;
  claimCalls.length = 0;
  await app.call("GET", "/api/v1/farm", { as: "farmer-1" });
  assert.deepEqual(claimCalls, [], "unset: no special handling");

  process.env.DEMO_FARMER_PHONES = phone.replace(/^\+63/, "0"); // local format still matches
  try {
    await app.call("GET", "/api/v1/farm", { as: "farmer-1" });
    assert.deepEqual(claimCalls, [["farmer-1", { role: "farmer" }]]);
  } finally {
    process.env.DEMO_FARMER_PHONES = "";
  }
});

test("a staff account on a demo farmer number keeps its role", async () => {
  const tech = users.get("tech-1")!;
  claimCalls.length = 0;
  process.env.DEMO_FARMER_PHONES = tech.phone;
  try {
    const res = await app.call("POST", "/api/v1/farm", { as: "tech-1", json: {} });
    assert.equal(res.status, 403, "still not let into farmer-only routes");
    assert.deepEqual(claimCalls, [], "no farmer claim");
    assert.equal(users.get("tech-1")!.role, Role.TECHNICIAN);
  } finally {
    process.env.DEMO_FARMER_PHONES = "";
  }
});
