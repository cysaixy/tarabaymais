import { test } from "node:test";
import assert from "node:assert/strict";
import {
  confidenceLevel,
  containsDosage,
  isActionableDiagnosis,
  pickSources,
  sanitizeAdvice,
} from "./scanGrounding";

test("confidence levels", () => {
  assert.equal(confidenceLevel(0.92), "HIGH");
  assert.equal(confidenceLevel(0.85), "HIGH");
  assert.equal(confidenceLevel(0.7), "MEDIUM");
  assert.equal(confidenceLevel(0.4), "LOW");
  assert.equal(confidenceLevel(90), "HIGH"); // percent form
  assert.equal(confidenceLevel(undefined), "LOW");
});

test("only real problems are looked up", () => {
  assert.equal(isActionableDiagnosis({ diseaseDetected: "Fall Armyworm" }), true);
  assert.equal(isActionableDiagnosis({ diseaseDetected: "None" }), false);
  assert.equal(isActionableDiagnosis({ diseaseDetected: "" }), false);
  assert.equal(isActionableDiagnosis({ isCornPlant: false, diseaseDetected: "Rust" }), false);
});

test("weak and duplicate sources are dropped", () => {
  const base = { id: "x", content: "" };
  const picked = pickSources([
    { ...base, title: "FAW Guide", source: "DA-RFO II", similarity: 0.8 },
    { ...base, title: "FAW Guide", source: "DA-RFO II", similarity: 0.7 },
    { ...base, title: "Weak", source: "S", similarity: 0.3 },
    { ...base, title: "IPM", source: "PhilRice", similarity: 0.6 },
  ]);
  assert.deepEqual(picked.map((p) => p.title), ["FAW Guide", "IPM"]);
});

test("dosage detection", () => {
  assert.equal(containsDosage("Mag-spray ng 20 ml per 16 litro"), true);
  assert.equal(containsDosage("2 tbsp kada galon"), true);
  assert.equal(containsDosage("Suriin ang 10 halaman bawat hanay"), false);
});

test("chemical advice always gets the safety line", () => {
  const out = sanitizeAdvice("• Gumamit ng insecticide kung marami ang uod.");
  assert.match(out, /kumonsulta muna sa inyong agricultural technician/);
  assert.equal(sanitizeAdvice("• Tanggalin ang apektadong dahon."), "• Tanggalin ang apektadong dahon.");
});
