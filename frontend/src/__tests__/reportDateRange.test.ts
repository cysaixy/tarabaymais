import { describe, expect, it } from "vitest";
import {
  addDays,
  formatRangeLabel,
  manilaToday,
  rangeDayCount,
  rangeForPreset,
  validateRange,
} from "../lib/reportDateRange";

const TODAY = "2026-11-25";

describe("rangeForPreset", () => {
  it("7 and 30 days include today", () => {
    expect(rangeForPreset("7d", TODAY)).toMatchObject({ from: "2026-11-19", to: TODAY });
    expect(rangeDayCount(rangeForPreset("7d", TODAY))).toBe(7);
    expect(rangeDayCount(rangeForPreset("30d", TODAY))).toBe(30);
  });

  it("this month starts on the 1st", () => {
    expect(rangeForPreset("this-month", TODAY)).toMatchObject({ from: "2026-11-01", to: TODAY });
  });

  it("last month is the whole previous month, across a year boundary too", () => {
    expect(rangeForPreset("last-month", TODAY)).toMatchObject({ from: "2026-10-01", to: "2026-10-31" });
    expect(rangeForPreset("last-month", "2026-01-15")).toMatchObject({ from: "2025-12-01", to: "2025-12-31" });
    expect(rangeForPreset("last-month", "2028-03-10")).toMatchObject({ from: "2028-02-01", to: "2028-02-29" });
  });

  it("this year starts on January 1", () => {
    expect(rangeForPreset("this-year", TODAY)).toMatchObject({ from: "2026-01-01", to: TODAY });
  });
});

describe("validateRange", () => {
  it("accepts a normal range and rejects reversed, empty or future ones", () => {
    expect(validateRange({ preset: "custom", from: "2026-11-01", to: "2026-11-10" }, TODAY)).toBeNull();
    expect(validateRange({ preset: "custom", from: "2026-11-10", to: "2026-11-01" }, TODAY)).toMatch(/mas maaga/);
    expect(validateRange({ preset: "custom", from: "", to: TODAY }, TODAY)).toMatch(/Pumili/);
    expect(validateRange({ preset: "custom", from: "2026-12-01", to: "2026-12-05" }, TODAY)).toMatch(/hinaharap/);
  });
});

describe("formatRangeLabel", () => {
  it("formats same-month, cross-month, cross-year and single-day ranges", () => {
    expect(formatRangeLabel({ from: "2026-11-01", to: "2026-11-25" })).toBe("Nob 1 – 25, 2026");
    expect(formatRangeLabel({ from: "2026-10-28", to: "2026-11-03" })).toBe("Okt 28 – Nob 3, 2026");
    expect(formatRangeLabel({ from: "2025-12-20", to: "2026-01-05" })).toBe("Dis 20, 2025 – Ene 5, 2026");
    expect(formatRangeLabel({ from: TODAY, to: TODAY })).toBe("Nob 25, 2026");
  });
});

describe("dates", () => {
  it("addDays crosses month ends", () => {
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("manilaToday uses Philippine time, not UTC", () => {
    // 2026-11-25 17:30 UTC is already Nov 26 in Manila (+08:00)
    expect(manilaToday(new Date("2026-11-25T17:30:00Z"))).toBe("2026-11-26");
  });
});
