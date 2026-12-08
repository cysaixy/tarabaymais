import { test } from "node:test";
import assert from "node:assert/strict";
import { isHealthyLabel, isNotCornLabel, sameProblem } from "./labelMatch";

test("same problem under different names counts as right", () => {
  assert.equal(sameProblem("Fall Armyworm", "Fall Armyworm (Spodoptera frugiperda)"), true);
  assert.equal(sameProblem("Northern Leaf Blight", "Turcicum Leaf Blight"), true);
  assert.equal(sameProblem("Gray Leaf Spot", "Grey leaf spot"), true);
  assert.equal(sameProblem("Healthy", "None"), true);
});

test("a general label accepts a specific answer", () => {
  assert.equal(sameProblem("Rust", "Common Rust"), true);
  assert.equal(sameProblem("Ear Rot", "Fusarium Ear Rot"), true);
  assert.equal(sameProblem("Leaf Blight", "Southern Corn Leaf Blight"), true);
});

test("a different problem is wrong", () => {
  assert.equal(sameProblem("Common Rust", "Southern Rust"), false);
  assert.equal(sameProblem("Fall Armyworm", "Asian Corn Borer"), false);
  assert.equal(sameProblem("Healthy", "Fall Armyworm"), false);
  assert.equal(sameProblem("Northern Leaf Blight", "Southern Leaf Blight"), false);
  assert.equal(sameProblem("Fall Armyworm", undefined), false);
});

test("folder names for healthy and not-corn photos", () => {
  assert.equal(isHealthyLabel("Healthy"), true);
  assert.equal(isHealthyLabel("Malusog"), true);
  assert.equal(isNotCornLabel("Not Corn"), true);
  assert.equal(isNotCornLabel("notcorn"), true);
  assert.equal(isNotCornLabel("Corn Rust"), false);
});
