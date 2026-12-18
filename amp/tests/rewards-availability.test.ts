import test from "node:test";
import assert from "node:assert/strict";
import {
  rewardsAvailability,
  rewardsAvailableFor,
} from "../src/rewards/availability.js";

/* Where a class's adults may see and turn on rewards (AMP_REWARDS): nowhere
   unless a deployment says so. Every id here is made up. */
const school = "11111111-1111-4111-8111-111111111111";
const district = "22222222-2222-4222-8222-222222222222";
const klass = "33333333-3333-4333-8333-333333333333";
const other = "44444444-4444-4444-8444-444444444444";
const target = { classId: klass, orgId: school, path: [district, school] };

test("unset or off: rewards are open nowhere", () => {
  for (const value of [undefined, "", "  ", "off"]) {
    const availability = rewardsAvailability({ AMP_REWARDS: value });
    assert.equal(availability, undefined);
    assert.equal(rewardsAvailableFor(availability, target), false);
  }
});

test("all: every class and family", () => {
  assert.equal(
    rewardsAvailableFor(rewardsAvailability({ AMP_REWARDS: "all" }), target),
    true,
  );
});

test("a list opens the classes it names and every class under an org it names", () => {
  const open = (list: string) =>
    rewardsAvailableFor(rewardsAvailability({ AMP_REWARDS: list }), target);
  assert.equal(open(klass), true);
  assert.equal(open(` ${other} , ${school.toUpperCase()} `), true);
  assert.equal(open(district), true);
  assert.equal(open(other), false);
});

test("a value that is none of these stops the server", () => {
  assert.throws(
    () => rewardsAvailability({ AMP_REWARDS: "on" }),
    /AMP_REWARDS is "all", "off" or a comma-separated list/,
  );
  assert.throws(() => rewardsAvailability({ AMP_REWARDS: `${klass},x` }));
});
