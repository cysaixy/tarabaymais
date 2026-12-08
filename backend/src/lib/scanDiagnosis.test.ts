import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanDiagnosisNames, DIAGNOSIS_PROMPT, stripOtherPrefix } from "./scanDiagnosis";

test("stripOtherPrefix removes the 'Other:' prefix in any case", () => {
  assert.equal(stripOtherPrefix("Other: Eyespot"), "Eyespot");
  assert.equal(stripOtherPrefix("other:Eyespot"), "Eyespot");
  assert.equal(stripOtherPrefix("  OTHER :  Eyespot "), "Eyespot");
  assert.equal(stripOtherPrefix("Common Rust"), "Common Rust");
});

test("cleanDiagnosisNames cleans the disease name and lookalikes", () => {
  const d = cleanDiagnosisNames({
    diseaseDetected: "Other: Eyespot",
    diseaseNameFil: "Other: Eyespot",
    possibleLookalikes: ["Other: Brown Spot", "Gray Leaf Spot", "Other:"],
  });
  assert.equal(d.diseaseDetected, "Eyespot");
  assert.equal(d.diseaseNameFil, "Eyespot");
  assert.deepEqual(d.possibleLookalikes, ["Brown Spot", "Gray Leaf Spot"]);
});

test("cleanDiagnosisNames turns a bare 'Other:' into None and leaves normal answers alone", () => {
  assert.equal(cleanDiagnosisNames({ diseaseDetected: "Other:" }).diseaseDetected, "None");
  const normal = { diseaseDetected: "Fall Armyworm", confidence: 0.8, possibleLookalikes: [] };
  assert.deepEqual(cleanDiagnosisNames(normal), normal);
});

test("the app prompt is the one with the fixed list of corn problems", () => {
  assert.match(DIAGNOSIS_PROMPT, /STEP 3/);
  assert.match(DIAGNOSIS_PROMPT, /"isCornPlant"/);
});
