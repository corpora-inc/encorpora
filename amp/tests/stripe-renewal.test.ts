import assert from "node:assert/strict";
import test from "node:test";
import { endsWithPeriod } from "../src/billing/stripe/renewal.js";

const END = 1_800_204_160;

test("a cancelled subscription ends with its period in either of Stripe's forms", () => {
  // Flexible billing mode, from the portal: a date and no flag.
  assert.equal(
    endsWithPeriod({ cancel_at_period_end: false, cancel_at: END }, END),
    true,
  );
  assert.equal(
    endsWithPeriod({ cancel_at_period_end: true, cancel_at: null }, END),
    true,
  );
});

test("a subscription nobody cancelled, or one that ends in a later period, renews", () => {
  assert.equal(
    endsWithPeriod({ cancel_at_period_end: false, cancel_at: null }, END),
    false,
  );
  assert.equal(
    endsWithPeriod({ cancel_at_period_end: false, cancel_at: END + 1 }, END),
    false,
  );
});
