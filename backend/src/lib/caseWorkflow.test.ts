import { test } from "node:test";
import assert from "node:assert/strict";
import { CaseStatus } from "@prisma/client";
import { CASE_TRANSITIONS, checkTransition, photoRoom } from "./caseWorkflow";

test("staff can add 3 inspection photos on top of the farmer's 3", () => {
  assert.equal(photoRoom(true, 0), 3);
  assert.equal(photoRoom(true, 3), 0);
  assert.equal(photoRoom(false, 3), 3);
  assert.equal(photoRoom(false, 6), 0);
  assert.equal(photoRoom(true, 5), 0);
});

test("normal review path is allowed", () => {
  assert.equal(checkTransition(CaseStatus.SUBMITTED, CaseStatus.UNDER_REVIEW).ok, true);
  assert.equal(checkTransition(CaseStatus.UNDER_REVIEW, CaseStatus.INSPECTED).ok, true);
  assert.equal(checkTransition(CaseStatus.INSPECTED, CaseStatus.ACTION).ok, true);
  assert.equal(checkTransition(CaseStatus.ACTION, CaseStatus.RESOLVED).ok, true);
});

test("a resolved case cannot move again", () => {
  for (const to of Object.values(CaseStatus)) {
    if (to === CaseStatus.RESOLVED) continue;
    assert.equal(checkTransition(CaseStatus.RESOLVED, to, "reason").ok, false, `RESOLVED -> ${to}`);
  }
});

test("cannot skip review straight to RESOLVED", () => {
  assert.equal(checkTransition(CaseStatus.SUBMITTED, CaseStatus.RESOLVED).ok, false);
});

test("cannot go backwards to SUBMITTED", () => {
  assert.equal(checkTransition(CaseStatus.UNDER_REVIEW, CaseStatus.SUBMITTED).ok, false);
});

test("rejecting requires a reason", () => {
  assert.equal(checkTransition(CaseStatus.SUBMITTED, CaseStatus.REJECTED).ok, false);
  assert.equal(checkTransition(CaseStatus.SUBMITTED, CaseStatus.REJECTED, "   ").ok, false);
  assert.equal(checkTransition(CaseStatus.SUBMITTED, CaseStatus.REJECTED, "Duplicate report").ok, true);
});

test("reopening a rejected case requires a reason", () => {
  assert.equal(checkTransition(CaseStatus.REJECTED, CaseStatus.UNDER_REVIEW).ok, false);
  assert.equal(checkTransition(CaseStatus.REJECTED, CaseStatus.UNDER_REVIEW, "New photos").ok, true);
});

test("same status is a no-op (e.g. adding a recommendation)", () => {
  assert.equal(checkTransition(CaseStatus.UNDER_REVIEW, CaseStatus.UNDER_REVIEW).ok, true);
});

test("every status has a transition entry", () => {
  for (const s of Object.values(CaseStatus)) {
    assert.ok(Array.isArray(CASE_TRANSITIONS[s]), s);
  }
});
