import { test } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { toNumber } from "./toNumber";

test("an empty SUM (null or undefined) counts as 0", () => {
  assert.equal(toNumber(null), 0);
  assert.equal(toNumber(undefined), 0);
});

test("bigint counts, plain numbers and Prisma Decimals become numbers", () => {
  assert.equal(toNumber(12n), 12);
  assert.equal(toNumber(3.5), 3.5);
  assert.equal(toNumber(new Prisma.Decimal("1234.56")), 1234.56);
});

test("numeric strings are parsed; other text is NaN, as before", () => {
  assert.equal(toNumber("42.25"), 42.25);
  assert.ok(Number.isNaN(toNumber("abc")));
});
