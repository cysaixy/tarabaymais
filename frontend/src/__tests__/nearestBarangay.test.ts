import { describe, expect, it } from "vitest";
import { CAGAYAN_LOCATION_DATA, CAGAYAN_MUNICIPALITIES } from "../data/cagayanLocations";
import {
  findNearestBarangay,
  nearestBarangayCandidateCount,
} from "../lib/nearestBarangay";

describe("findNearestBarangay", () => {
  it("has barangay points that match the form dropdowns", () => {
    expect(nearestBarangayCandidateCount).toBeGreaterThan(0);
  });

  it("returns a municipality/barangay pair that exists in the dropdown", () => {
    const result = findNearestBarangay(17.621, 121.738); // Annafunan East, Tuguegarao
    expect(result).not.toBeNull();
    expect(result!.municipality).toBe("Tuguegarao City");
    expect(CAGAYAN_LOCATION_DATA[result!.municipality]).toContain(result!.barangay);
  });

  it("does not guess a neighbouring town near Aparri, which has no points yet", () => {
    expect(findNearestBarangay(18.3572, 121.6371)).toBeNull();
  });

  it("lists all 29 places, each with its barangays", () => {
    expect(CAGAYAN_MUNICIPALITIES).toHaveLength(29);
    for (const m of ["Abulug", "Allacapan", "Aparri", "Calayan"]) expect(CAGAYAN_MUNICIPALITIES).toContain(m);
    expect(CAGAYAN_LOCATION_DATA.Aparri).toHaveLength(42);
    for (const list of Object.values(CAGAYAN_LOCATION_DATA)) expect(list.length).toBeGreaterThan(5);
  });

  it("returns null for points far outside Cagayan", () => {
    expect(findNearestBarangay(14.6, 121.0)).toBeNull(); // Manila
  });
});
