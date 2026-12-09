import { describe, expect, it } from "vitest";
import { CAGAYAN_LOCATION_DATA, CAGAYAN_MUNICIPALITIES } from "../data/cagayanLocations";
import {
  findNearestBarangay,
  formatAccuracy,
  gpsFillLevel,
  nearestBarangayCandidateCount,
} from "../lib/nearestBarangay";

describe("findNearestBarangay", () => {
  it("has barangay points that match the form dropdowns", () => {
    expect(nearestBarangayCandidateCount).toBeGreaterThan(0);
  });

  it("returns a municipality/barangay pair that exists in the dropdown", () => {
    const result = findNearestBarangay(17.6389, 121.7245); // Annafunan East, Tuguegarao
    expect(result).not.toBeNull();
    expect(result!.municipality).toBe("Tuguegarao City");
    expect(CAGAYAN_LOCATION_DATA[result!.municipality]).toContain(result!.barangay);
  });

  it("places Carig readings in Carig, not Ugac", () => {
    // CSU Carig campus / Carig Integrated School area
    expect(findNearestBarangay(17.6592, 121.7533)?.barangay).toBe("Carig Sur");
    expect(findNearestBarangay(17.6646, 121.7494)?.barangay).toBe("Carig Sur");
    // Carig Primary School
    expect(findNearestBarangay(17.6746, 121.7561)?.barangay).toBe("Carig Norte");
    // Ugac is by the river, west of the centro
    expect(findNearestBarangay(17.6166, 121.7201)?.barangay).toBe("Ugac Norte");
  });

  it("matches the Centro barangays to their dropdown names", () => {
    expect(findNearestBarangay(17.6132, 121.7259)?.barangay).toBe("Centro 03 (Pob.)");
  });

  it("only names a barangay when the GPS reading is precise enough", () => {
    expect(gpsFillLevel(25)).toBe("barangay");
    expect(gpsFillLevel(1200)).toBe("town");
    expect(gpsFillLevel(8000)).toBe("none");
    expect(gpsFillLevel(undefined)).toBe("barangay"); // map pin
    expect(formatAccuracy(1200)).toBe("±1.2 km");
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
