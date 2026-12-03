import { test } from "node:test";
import assert from "node:assert/strict";
import { farmContextText, technicianPassages, type FarmContext } from "./farmRecords";
import { groundAnswer } from "./chatGrounding";

const farm = (over: Partial<FarmContext> = {}): FarmContext => ({
  location: "Atulu, Iguig",
  variety: "NK6410",
  daysAfterPlanting: 34,
  activities: [],
  observations: [],
  technicianAdvice: [],
  ...over,
});
const observation = {
  title: "[Hinihinging Tulong sa LGU Technician] Harabas",
  severity: "HIGH",
  aiDiagnosis: { diseaseDetected: "Fall Armyworm" },
  date: new Date("2026-11-30T20:00:00Z"),
  review: null,
};

test("activities are listed with their date in the Philippines", () => {
  const text = farmContextText(
    farm({ activities: [{ type: "FERTILIZER", description: "Urea\nsa gilid", performedAt: new Date("2026-11-25") }] }),
    new Date("2026-12-02T17:00:00Z"),
  );
  assert.match(text, /today is 2026-12-03/);
  assert.match(text, /2026-11-25: FERTILIZER, Urea sa gilid/);
});

test("an unchecked AI result says so", () => {
  const text = farmContextText(farm({ observations: [observation] }));
  assert.match(text, /2026-12-01, HIGH: Harabas \(AI scan: Fall Armyworm, not checked by a technician\)/);
});

test("a scan without a problem is not listed as a problem called None", () => {
  const healthy = { ...observation, title: "None", severity: "LOW", aiDiagnosis: { diseaseDetected: "None" } };
  assert.match(farmContextText(farm({ observations: [healthy] })), /LOW: AI scan found no problem/);
});

test("a corrected scan shows the technician's diagnosis and drops the wrong title", () => {
  const review = {
    status: "CORRECTED" as const,
    aiSaid: "Fall Armyworm",
    correctedDiagnosis: "Corn Borer",
    note: "May butas sa tangkay",
  };
  const text = farmContextText(farm({ observations: [{ ...observation, review }] }));
  assert.match(text, /technician checked the photo and says it is "Corn Borer"/);
  assert.match(text, /"Fall Armyworm" was WRONG/);
  assert.doesNotMatch(text, /Harabas/);
});

test("no farm and no records are handled", () => {
  assert.equal(farmContextText(null), "FARM CONTEXT: None provided.");
  assert.deepEqual(technicianPassages(null), []);
  assert.match(farmContextText(farm()), /None recorded/);
});

test("technician advice can be cited, even when it is very short", () => {
  const passages = technicianPassages(
    farm({ technicianAdvice: [{ id: "c1", about: observation.title, text: "Magpatubig agad.", date: observation.date }] }),
  );
  assert.equal(passages[0]!.source, "Tungkol sa: Harabas · 2026-12-01");
  const out = groundAnswer('- Magpatubig agad [1].\n===PATUNAY===\n[1] "Magpatubig agad"', passages);
  assert.equal(out.grounding, "FULL");
  assert.equal(out.sources[0]!.kind, "TECHNICIAN");
});

test("repeating the farmer's own records needs no source, but advice still does", () => {
  const record = "- Nag-abono ka noong Nobyembre 25 [R].";
  assert.equal(groundAnswer(record, []).grounding, null);
  assert.equal(groundAnswer(record, []).answer, "- Nag-abono ka noong Nobyembre 25.");
  assert.equal(groundAnswer(`${record}\n- Maghintay muna [W].`, []).grounding, "NONE");
  assert.equal(groundAnswer("- Nag-abono ka na, kaya maghintay [R][W].", []).grounding, "NONE");
});
