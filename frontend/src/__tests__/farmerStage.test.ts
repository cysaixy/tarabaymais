import { describe, expect, it, vi } from "vitest";
import { computeDAP, farmerStage, HARVEST_TARGET_DAP, resolveGrowthStage } from "../lib/farmerStage";

describe("computeDAP", () => {
  it("counts whole days since planting, never below 0", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-20T04:00:00Z"));
    expect(computeDAP("2026-12-10T04:00:00Z")).toBe(10);
    expect(computeDAP("2026-12-25T04:00:00Z")).toBe(0);
    vi.useRealTimers();
  });

  it("returns null for a date it can't read", () => {
    expect(computeDAP("not a date")).toBeNull();
  });
});

describe("farmerStage", () => {
  it("names the four stages farmers see", () => {
    expect(farmerStage(0)).toMatchObject({ index: 0, label: "Pagtatanim", progress: 0 });
    expect(farmerStage(20).label).toBe("Paglago");
    expect(farmerStage(60).label).toBe("Pagbubunga");
    expect(farmerStage(100).label).toBe("Pag-ani");
  });

  it("stays on the last stage, full, past the harvest day", () => {
    expect(farmerStage(HARVEST_TARGET_DAP + 30)).toMatchObject({ index: 3, progress: 1 });
  });
});

describe("resolveGrowthStage", () => {
  it("steps through the five dashboard stages", () => {
    expect([0, 20, 50, 70, 95].map((d) => resolveGrowthStage(d).tagalogLabel)).toEqual([
      "Binhi",
      "Paglaki",
      "Pamumulaklak",
      "Pagbubutil",
      "Pag-ani",
    ]);
  });
});
