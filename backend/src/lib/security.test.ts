import { test } from "node:test";
import assert from "node:assert/strict";
import { Role } from "@prisma/client";
import { buildOriginChecker } from "./cors";
import { alertRecipients, canAccessFarm, farmScope, resolveAssignment, staffMunicipality } from "./jurisdiction";
import { CAGAYAN_MUNICIPALITIES, canonicalMunicipality } from "./municipalities";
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
const unassigned = { id: "t1", role: Role.TECHNICIAN, municipality: null };
const officer = { id: "o1", role: Role.OFFICER, municipality: "Alcala" };
const tuguegarao = { id: "t2", role: Role.TECHNICIAN, municipality: "Tuguegarao City" };

test("farmers only reach their own farms", () => {
  assert.deepEqual(farmScope(farmer), { farmerId: "f1" });
  assert.equal(canAccessFarm(farmer, { farmerId: "f1", municipality: "Aparri" }), true);
  assert.equal(canAccessFarm(farmer, { farmerId: "f2", municipality: "Aparri" }), false);
});

test("officers are province-wide, even with an old municipality on record", () => {
  assert.equal(staffMunicipality(officer), null);
  assert.deepEqual(farmScope(officer), {});
  assert.equal(canAccessFarm(officer, { farmerId: "x", municipality: "Aparri" }), true);
});

test("a technician without a municipality sees nothing", () => {
  for (const blank of [unassigned, { ...unassigned, municipality: "  " }]) {
    assert.notEqual(staffMunicipality(blank), null);
    assert.notDeepEqual(farmScope(blank), {});
    for (const m of CAGAYAN_MUNICIPALITIES) {
      assert.equal(canAccessFarm(blank, { farmerId: "x", municipality: m }), false);
    }
    assert.equal(canAccessFarm(blank, { farmerId: "x", municipality: "" }), false);
  }
});

test("the list has all 29 places and fixes the spelling", () => {
  assert.equal(new Set(CAGAYAN_MUNICIPALITIES).size, 29);
  assert.equal(canonicalMunicipality("  tuguegarao  city "), "Tuguegarao City");
  assert.equal(canonicalMunicipality("Peñablanca".normalize("NFD")), "Peñablanca");
  assert.equal(canonicalMunicipality("Tuguegarao"), null);
});

test("a technician needs a valid municipality; other roles never keep one", () => {
  assert.deepEqual(resolveAssignment(Role.TECHNICIAN, "aparri"), { ok: true, municipality: "Aparri" });
  assert.equal(resolveAssignment(Role.TECHNICIAN, null).ok, false);
  assert.equal(resolveAssignment(Role.TECHNICIAN, " ").ok, false);
  assert.equal(resolveAssignment(Role.TECHNICIAN, "Manila").ok, false);
  assert.deepEqual(resolveAssignment(Role.OFFICER, "Alcala"), { ok: true, municipality: null });
  assert.deepEqual(resolveAssignment(Role.FARMER, "Alcala"), { ok: true, municipality: null });
});

test("alerts go to the municipality's technicians, else to the officers", () => {
  const staff = [
    { id: "t-alcala", role: Role.TECHNICIAN, municipality: "Alcala" },
    { id: "t-alcala-2", role: Role.TECHNICIAN, municipality: "alcala " },
    { id: "t-blank", role: Role.TECHNICIAN, municipality: null },
    { id: "o1", role: Role.OFFICER, municipality: null },
  ];
  assert.deepEqual(alertRecipients(staff, "Alcala"), ["t-alcala", "t-alcala-2"]);
  assert.deepEqual(alertRecipients(staff, "Baggao"), ["o1"]);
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
