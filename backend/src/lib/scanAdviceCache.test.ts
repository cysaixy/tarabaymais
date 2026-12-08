import { test } from "node:test";
import assert from "node:assert/strict";
import { clearAdviceCache, getCachedAdvice, setCachedAdvice } from "./scanAdviceCache";

test("remembers advice per disease, ignoring case and spaces", () => {
  clearAdviceCache();
  setCachedAdvice("Fall Armyworm", { text: "payo" }, 0);
  assert.deepEqual(getCachedAdvice("  fall   armyworm ", 1000), { text: "payo" });
  assert.equal(getCachedAdvice("Corn Rust", 1000), undefined);
});

test("forgets advice after a day and when cleared", () => {
  clearAdviceCache();
  setCachedAdvice("Corn Rust", "payo", 0);
  assert.equal(getCachedAdvice("Corn Rust", 24 * 60 * 60 * 1000), undefined);
  setCachedAdvice("Corn Rust", "payo", 0);
  clearAdviceCache();
  assert.equal(getCachedAdvice("Corn Rust", 1), undefined);
});
