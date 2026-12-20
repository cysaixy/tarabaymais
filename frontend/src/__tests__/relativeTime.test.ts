import { describe, expect, it } from "vitest";
import { monthDayLabel } from "../lib/relativeTime";

describe("monthDayLabel", () => {
  it("shows month and day in Filipino, as the admin review lists did", () => {
    expect(monthDayLabel("2026-11-16T04:00:00.000Z")).toBe("Nobyembre 16");
    expect(monthDayLabel("2026-06-01T04:00:00.000Z")).toBe("Hunyo 1");
  });
});
