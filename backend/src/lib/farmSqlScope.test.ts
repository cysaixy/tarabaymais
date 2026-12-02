import { test } from "node:test";
import assert from "node:assert/strict";
import { barangayWhere } from "./farmSqlScope";

test("no filters means every farm", () => {
  assert.deepEqual(barangayWhere(), { whereSql: "TRUE", params: [] });
  assert.deepEqual(barangayWhere(undefined, "  "), { whereSql: "TRUE", params: [] });
});

test("barangay search alone uses $1", () => {
  const w = barangayWhere("Ugac");
  assert.equal(w.whereSql, 'f."barangay" ILIKE $1');
  assert.deepEqual(w.params, ["%Ugac%"]);
});

test("municipality alone limits staff to their area", () => {
  const w = barangayWhere(undefined, " Tuguegarao City ");
  assert.equal(w.whereSql, 'LOWER(TRIM(f."municipality")) = LOWER($1::text)');
  assert.deepEqual(w.params, ["Tuguegarao City"]);
});

test("both filters number their placeholders in order", () => {
  const w = barangayWhere("Ugac", "Tuguegarao City");
  assert.equal(
    w.whereSql,
    'f."barangay" ILIKE $1 AND LOWER(TRIM(f."municipality")) = LOWER($2::text)',
  );
  assert.deepEqual(w.params, ["%Ugac%", "Tuguegarao City"]);
});
