import { describe, expect, it } from "vitest";
import { matchesSearch, normalizeSearchText } from "../lib/search";

describe("matchesSearch", () => {
  it("ignores case and accents", () => {
    expect(normalizeSearchText("  PEÑABLANCA  ")).toBe("penablanca");
    expect(matchesSearch("penablanca", ["Peñablanca"])).toBe(true);
  });

  it("requires every word to match somewhere", () => {
    expect(matchesSearch("juan leonarda", ["Juan dela Cruz", "Leonarda"])).toBe(true);
    expect(matchesSearch("juan baybayog", ["Juan dela Cruz", "Leonarda"])).toBe(false);
  });

  it("matches phone numbers in any PH format", () => {
    for (const q of ["0917 123", "+63917123", "917-1234", "09171234567"]) {
      expect(matchesSearch(q, ["Juan"], ["09171234567"])).toBe(true);
    }
    expect(matchesSearch("0928", ["Juan"], ["09171234567"])).toBe(false);
  });

  it("treats an empty query as matching everything", () => {
    expect(matchesSearch("   ", ["anything"])).toBe(true);
  });
});
