import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { isDesignatedFarmerPhone, normalizePhilippinePhone } from "./phone";

// Clearly fake numbers; the real demo numbers live only in each deployment's env.
const original = process.env.DEMO_FARMER_PHONES;
afterEach(() => {
  if (original === undefined) delete process.env.DEMO_FARMER_PHONES;
  else process.env.DEMO_FARMER_PHONES = original;
});

test("no number is a demo farmer when DEMO_FARMER_PHONES is unset or empty", () => {
  delete process.env.DEMO_FARMER_PHONES;
  assert.equal(isDesignatedFarmerPhone("+639000000001"), false);
  process.env.DEMO_FARMER_PHONES = "";
  assert.equal(isDesignatedFarmerPhone("+639000000001"), false);
  assert.equal(isDesignatedFarmerPhone(null), false);
  assert.equal(isDesignatedFarmerPhone(undefined), false);
});

test("listed numbers match in any common format; others don't", () => {
  process.env.DEMO_FARMER_PHONES = " +639000000001, 09000000002 ,";
  assert.equal(isDesignatedFarmerPhone("+639000000001"), true);
  assert.equal(isDesignatedFarmerPhone("0900 000 0001"), true);
  assert.equal(isDesignatedFarmerPhone("+639000000002"), true);
  assert.equal(isDesignatedFarmerPhone("+639000000003"), false);
});

test("phone numbers are normalized to +63", () => {
  assert.equal(normalizePhilippinePhone("0917 123 4567"), "+639171234567");
  assert.equal(normalizePhilippinePhone("639171234567"), "+639171234567");
  assert.equal(normalizePhilippinePhone("9171234567"), "+639171234567");
});
