import { test } from "node:test";
import assert from "node:assert/strict";
import { Role } from "@prisma/client";
import { buildOriginChecker } from "./cors";
import { canAccessFarm, farmScope, staffMunicipality } from "./jurisdiction";
import { quotaExceeded, startOfPhDay } from "./aiQuota";
import { computeCycleFinancials } from "./cropFinancials";

// ── CORS ──────────────────────────────────────────────────────────────────────

test("CORS allows configured origins and this project's Vercel deploys only", () => {
  const ok = buildOriginChecker({ clientOrigins: "https://app.example.ph/" });
  assert.equal(ok(undefined), true);
  assert.equal(ok("http://localhost:5173"), true);
  assert.equal(ok("https://app.example.ph"), true);
  assert.equal(ok("https://tarabaymais.vercel.app"), true);
  assert.equal(ok("https://tarabaymais-git-main-team.vercel.app"), true);
  assert.equal(ok("https://evil-site.vercel.app"), false);
  assert.equal(ok("http://tarabaymais.vercel.app"), false); // not https
  assert.equal(ok("https://tarabaymais.vercel.app.evil.com"), false);
  assert.equal(ok("not a url"), false);
});

test("CORS prefix can be overridden", () => {
  const ok = buildOriginChecker({ vercelPrefix: "maisapp-" });
  assert.equal(ok("https://maisapp-preview.vercel.app"), true);
  assert.equal(ok("https://tarabaymais.vercel.app"), false);
});

// ── Jurisdiction ──────────────────────────────────────────────────────────────

const farmer = { id: "f1", role: Role.FARMER, municipality: null };
const provTech = { id: "t1", role: Role.TECHNICIAN, municipality: null };
const tuguegarao = { id: "t2", role: Role.TECHNICIAN, municipality: "Tuguegarao City" };

test("farmers only reach their own farms", () => {
  assert.deepEqual(farmScope(farmer), { farmerId: "f1" });
  assert.equal(canAccessFarm(farmer, { farmerId: "f1", municipality: "Aparri" }), true);
  assert.equal(canAccessFarm(farmer, { farmerId: "f2", municipality: "Aparri" }), false);
});

test("province-wide staff see everything", () => {
  assert.equal(staffMunicipality(provTech), null);
  assert.deepEqual(farmScope(provTech), {});
  assert.equal(canAccessFarm(provTech, { farmerId: "x", municipality: "Aparri" }), true);
});

test("municipal staff are limited to their municipality (case-insensitive)", () => {
  assert.equal(staffMunicipality(tuguegarao), "Tuguegarao City");
  assert.equal(canAccessFarm(tuguegarao, { farmerId: "x", municipality: "tuguegarao city " }), true);
  assert.equal(canAccessFarm(tuguegarao, { farmerId: "x", municipality: "Aparri" }), false);
});

// ── AI quota ──────────────────────────────────────────────────────────────────

test("PH day starts at 00:00 UTC+8", () => {
  // 2026-11-25 01:30 PH time == 2026-11-24 17:30 UTC
  const start = startOfPhDay(new Date("2026-11-24T17:30:00Z"));
  assert.equal(start.toISOString(), "2026-11-24T16:00:00.000Z");
});

test("quota is exceeded once usage reaches the limit", () => {
  assert.equal(quotaExceeded(29, 30), false);
  assert.equal(quotaExceeded(30, 30), true);
});

// ── Harvest financials ────────────────────────────────────────────────────────

test("crop cycle income", () => {
  const f = computeCycleFinancials({ yieldKg: 5000, pricePerKg: 18.5, totalCost: 40000, areaHectares: 1 });
  assert.deepEqual(f, { revenue: 92500, totalCost: 40000, netIncome: 52500, yieldPerHectare: 5000 });
});

test("no harvest data means no revenue figures", () => {
  const f = computeCycleFinancials({ yieldKg: null, pricePerKg: null, totalCost: 1200, areaHectares: 2 });
  assert.equal(f.revenue, null);
  assert.equal(f.netIncome, null);
  assert.equal(f.yieldPerHectare, null);
});
