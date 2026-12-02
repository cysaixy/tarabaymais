import { describe, expect, it } from "vitest";
import { filterByDateRange } from "./DateRangeFilter";

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const records = [{ date: daysAgo(5) }, { date: daysAgo(60) }, { date: daysAgo(200) }];

describe("filterByDateRange", () => {
  it("keeps only the last 30 days without a custom range", () => {
    expect(filterByDateRange(records, "30d", null)).toEqual([records[0]]);
  });

  it("keeps records since planting for the season", () => {
    expect(filterByDateRange(records, "season", null, daysAgo(100))).toEqual(records.slice(0, 2));
  });

  it("uses the chosen dates, and shows everything until they are chosen", () => {
    const range = { from: new Date(daysAgo(70)), to: new Date(daysAgo(50)) };
    expect(filterByDateRange(records, "custom", range)).toEqual([records[1]]);
    expect(filterByDateRange(records, "custom", null)).toEqual(records);
    expect(filterByDateRange(records, "all", null)).toEqual(records);
  });
});
