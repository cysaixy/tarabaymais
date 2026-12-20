import { describe, expect, it } from "vitest";
import { aiProblemName, aiResultLabel } from "../lib/aiResult";

// The shape the scanner saves (FarmerScannerPage → createObservation).
const armyworm = {
  diseaseDetected: "Fall Armyworm",
  diseaseNameFil: "Harabas",
  severity: "HIGH",
  confidence: 0.87,
  isCornPlant: true,
  recommendedAction: "Suriin ang ibang halaman.",
};
const healthy = { diseaseDetected: "None", diseaseNameFil: "None", severity: "LOW", confidence: 0.91, isCornPlant: true };
const notCorn = { diseaseDetected: "None", diseaseNameFil: "None", confidence: 0, isCornPlant: false };

describe("aiResultLabel", () => {
  it("shows the Filipino name of the problem a saved scan found", () => {
    expect(aiResultLabel(armyworm)).toBe("Harabas");
  });

  it("falls back to the English name when there is no Filipino one", () => {
    expect(aiResultLabel({ ...armyworm, diseaseNameFil: "" })).toBe("Fall Armyworm");
    expect(aiResultLabel({ ...armyworm, diseaseNameFil: undefined })).toBe("Fall Armyworm");
  });

  it("says the corn is healthy instead of None, like the scanner", () => {
    expect(aiResultLabel(healthy)).toBe("Malusog ang mais");
    expect(aiResultLabel({ diseaseDetected: " none " })).toBe("Malusog ang mais");
  });

  it("says when the photo was not corn, like the scanner", () => {
    expect(aiResultLabel(notCorn)).toBe("Hindi dahon ng mais");
  });

  it("still reads a condition field first", () => {
    expect(aiResultLabel({ condition: " Corn Borer ", diseaseNameFil: "Harabas" })).toBe("Corn Borer");
  });

  it("is null for a record without an AI result", () => {
    expect(aiResultLabel(null)).toBeNull();
    expect(aiResultLabel(undefined)).toBeNull();
    expect(aiResultLabel({})).toBeNull();
    expect(aiResultLabel({ recommendedAction: "Ipasuri sa technician." })).toBeNull();
  });
});

describe("aiProblemName", () => {
  it("names only a problem, never a healthy or non-corn result", () => {
    expect(aiProblemName(armyworm)).toBe("Harabas");
    expect(aiProblemName(healthy)).toBeNull();
    expect(aiProblemName(notCorn)).toBeNull();
    expect(aiProblemName(null)).toBeNull();
  });
});
