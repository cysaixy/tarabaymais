import { describe, expect, it } from "vitest";
import type { DisasterReport, ExpertCase } from "../services/case.service";
import {
  actionQueue,
  barangayRanking,
  caseStatusBreakdown,
  lossByBarangay,
  manilaWeekStart,
  searchFarms,
  waitingBadge,
  weekLabel,
  weeklyDamageReports,
} from "../lib/adminMetrics";

const NOW = new Date("2026-12-02T04:00:00Z").getTime(); // Wednesday noon in Manila
const daysAgo = (d: number) => new Date(NOW - d * 86_400_000).toISOString();

const farm = (barangay: string, municipality = "Tuguegarao City") => ({
  name: `Sakahan sa ${barangay}`,
  barangay,
  municipality,
  farmer: { firstName: "Ramon", lastName: "Cruz" },
});

const disaster = (over: Partial<DisasterReport> = {}): DisasterReport => ({
  id: Math.random().toString(36).slice(2),
  farmId: "f1",
  disasterType: "Bagyo",
  damagePercentage: 20,
  estimatedLoss: 1000,
  status: "SUBMITTED",
  createdAt: daysAgo(1),
  farm: farm("Ugac Sur"),
  ...over,
});

const expert = (over: Partial<ExpertCase> = {}): ExpertCase => ({
  id: Math.random().toString(36).slice(2),
  observationId: "o1",
  status: "SUBMITTED",
  createdAt: daysAgo(2),
  observation: {
    title: "Naninilaw na dahon",
    description: "",
    severity: "medium",
    imageUrl: "https://example.test/leaf.jpg",
    cropCycle: { farm: farm("Carig Sur") },
  },
  ...over,
});

describe("caseStatusBreakdown", () => {
  it("lists all six statuses in order, counting this season's cases", () => {
    const rows = caseStatusBreakdown(
      [
        disaster({ status: "SUBMITTED" }),
        disaster({ status: "ACTION" }),
        disaster({ status: "REJECTED" }),
        disaster({ status: "RESOLVED", createdAt: daysAgo(300) }), // last season, closed
        disaster({ status: "UNDER_REVIEW", createdAt: daysAgo(300) }), // old but still open
      ],
      [expert({ status: "INSPECTED" }), expert({ status: "RESOLVED" })],
      NOW,
    );
    expect(rows.map((r) => [r.status, r.count])).toEqual([
      ["SUBMITTED", 1],
      ["UNDER_REVIEW", 1],
      ["INSPECTED", 1],
      ["ACTION", 1],
      ["RESOLVED", 1],
      ["REJECTED", 1],
    ]);
    expect(rows[0].label).toBe("Bago, hindi pa nabubuksan");
  });
});

describe("weeklyDamageReports", () => {
  it("buckets reports by Monday in Philippine time", () => {
    // Sunday 23:30 in Manila still belongs to the week that started Monday Nov 23.
    expect(manilaWeekStart(new Date("2026-11-29T15:30:00Z").getTime())).toBe("2026-11-23");
    // Monday 00:30 in Manila starts the new week.
    expect(manilaWeekStart(new Date("2026-11-29T16:30:00Z").getTime())).toBe("2026-11-30");
    expect(weekLabel("2026-11-16")).toBe("Nobyembre 16");
  });

  it("returns the last N weeks, oldest first, with zeros filled in", () => {
    const weeks = weeklyDamageReports(
      [disaster({ createdAt: daysAgo(1) }), disaster({ createdAt: daysAgo(1) }), disaster({ createdAt: daysAgo(15) })],
      NOW,
      4,
    );
    expect(weeks.map((w) => w.weekStart)).toEqual(["2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30"]);
    expect(weeks.map((w) => w.count)).toEqual([0, 1, 0, 2]);
  });
});

describe("lossByBarangay", () => {
  it("sums this season's loss per barangay and skips rejected reports", () => {
    const rows = lossByBarangay(
      [
        disaster({ estimatedLoss: 5000 }),
        disaster({ estimatedLoss: "2500.50" }),
        disaster({ estimatedLoss: 9999, status: "REJECTED" }),
        disaster({ estimatedLoss: 9999, createdAt: daysAgo(400) }),
        disaster({ estimatedLoss: null, farm: farm("Caggay") }),
      ],
      NOW,
    );
    expect(rows.map((r) => [r.barangay, r.reports, r.loss])).toEqual([
      ["Ugac Sur", 2, 7500.5],
      ["Caggay", 1, 0],
    ]);
  });
});

describe("barangayRanking", () => {
  const farms = [
    { id: "a", name: "A", barangay: "Ugac Sur", municipality: "Tuguegarao City", hectares: 1.25 },
    { id: "b", name: "B", barangay: "Ugac Sur", municipality: "Tuguegarao City", hectares: 2 },
    { id: "c", name: "C", barangay: "Caggay", municipality: "Tuguegarao City", hectares: 3 },
    { id: "d", name: "D", barangay: "Annafunan West", municipality: "Tuguegarao City", hectares: 1 },
  ];

  it("uses plain rules for the condition and sorts by open cases", () => {
    const rows = barangayRanking(
      farms,
      [
        disaster({ damagePercentage: 60 }), // severe and open in Ugac Sur
        disaster({ status: "RESOLVED", farm: farm("Caggay") }), // closed, but a report this season
      ],
      [expert(), expert(), expert()], // three open cases in Carig Sur (no registered farm)
      NOW,
    );
    const byName = Object.fromEntries(rows.map((r) => [r.barangay, r]));
    expect(rows[0].barangay).toBe("Carig Sur");
    expect(byName["Carig Sur"].condition).toBe("PANSIN");
    expect(byName["Ugac Sur"]).toMatchObject({ farms: 2, hectares: 3.3, openCases: 1, condition: "PANSIN" });
    expect(byName["Caggay"]).toMatchObject({ openCases: 0, seasonReports: 1, condition: "BANTAYAN" });
    expect(byName["Annafunan West"].condition).toBe("MAAYOS");
  });
});

describe("actionQueue", () => {
  it("keeps open cases only, longest waiting first", () => {
    const items = actionQueue(
      [
        disaster({ id: "new", createdAt: daysAgo(0.2), damagePercentage: 60 }),
        disaster({ id: "done", status: "RESOLVED", createdAt: daysAgo(9) }),
      ],
      [expert({ id: "old", createdAt: daysAgo(3) })],
      NOW,
    );
    expect(items.map((i) => i.id)).toEqual(["old", "new"]);
    expect(items[0]).toMatchObject({ type: "KONSULTASYON", detail: "may litrato", barangay: "Carig Sur" });
    expect(items[1]).toMatchObject({ type: "PINSALA", detail: "60% ng sakahan", farmer: "Ramon Cruz" });
  });

  it("describes waiting time in minutes, hours or days", () => {
    expect(waitingBadge(5 * 60_000)).toEqual({ value: 5, unit: "minuto" });
    expect(waitingBadge(5 * 3_600_000)).toEqual({ value: 5, unit: "oras" });
    expect(waitingBadge(3 * 86_400_000)).toEqual({ value: 3, unit: "araw" });
  });
});

describe("searchFarms", () => {
  const farms = [
    { id: "1", name: "Sakahan ni Ramon", ownerName: "Ramon Cruz", barangay: "Pengue-Ruyu", municipality: "Tuguegarao City", hectares: 1 },
    { id: "2", name: "Bukid sa Ilog", ownerName: "Nena Dela Cruz", barangay: "Ugac Sur", municipality: "Tuguegarao City", hectares: 2 },
    { id: "3", name: "Maisan", ownerName: "Rosa Peña", barangay: "Peñablanca Centro", municipality: "Peñablanca", hectares: 3 },
  ];

  it("needs at least two letters", () => {
    expect(searchFarms(farms, "r")).toEqual([]);
  });

  it("matches owner, barangay and accents, every word must match", () => {
    expect(searchFarms(farms, "cruz").map((f) => f.id)).toEqual(["2", "1"]);
    expect(searchFarms(farms, "penablanca").map((f) => f.id)).toEqual(["3"]);
    expect(searchFarms(farms, "ugac nena").map((f) => f.id)).toEqual(["2"]);
    expect(searchFarms(farms, "sakahan").map((f) => f.id)).toEqual(["1"]);
  });
});
