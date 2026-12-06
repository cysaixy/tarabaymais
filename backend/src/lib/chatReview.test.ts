import { test } from "node:test";
import assert from "node:assert/strict";
import { isAdvice, tallyReviews } from "./chatReview";

const proof = (grounding: string | null) => ({ grounding, sources: [] });

test("greetings are not counted as advice; older answers without labels are", () => {
  assert.equal(isAdvice(proof(null)), false);
  assert.equal(isAdvice(proof("NONE")), true);
  assert.equal(isAdvice(proof("FULL")), true);
  assert.equal(isAdvice([{ title: "old source" }]), true);
  assert.equal(isAdvice(null), true);
});

test("the percentage comes only from technician checks, also per kind of answer", () => {
  const rows = [
    { reviewStatus: "CONFIRMED" as const, sources: proof("FULL") },
    { reviewStatus: "CONFIRMED" as const, sources: proof("FULL") },
    { reviewStatus: "CORRECTED" as const, sources: proof("NONE") },
    { reviewStatus: "CONFIRMED" as const, sources: [] },
    { reviewStatus: null, sources: proof("FULL") }, // not checked yet
  ];
  const t = tallyReviews(rows);
  assert.deepEqual([t.reviewed, t.correct, t.wrong, t.accuracy], [4, 3, 1, 75]);
  assert.deepEqual(t.byGrounding.FULL, { reviewed: 2, correct: 2, accuracy: 100 });
  assert.deepEqual(t.byGrounding.NONE, { reviewed: 1, correct: 0, accuracy: 0 });
  assert.deepEqual(t.byGrounding.OLD, { reviewed: 1, correct: 1, accuracy: 100 });
  assert.equal(t.byGrounding.PARTIAL.accuracy, null);
  assert.equal(tallyReviews([]).accuracy, null);
});

test("percentages are rounded to one decimal", () => {
  const rows = [true, true, false].map((ok) => ({
    reviewStatus: ok ? ("CONFIRMED" as const) : ("CORRECTED" as const),
    sources: proof("FULL"),
  }));
  assert.equal(tallyReviews(rows).accuracy, 66.7);
});
