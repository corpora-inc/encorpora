import assert from "node:assert/strict";
import { test } from "vitest";
import {
  standingCurve,
  type StandingCurve,
} from "../../../../../schools/standing-contracts";
import { curveOf } from "../../../../../schools/standing-curve";
import {
  expectedBetween,
  gridFor,
  mixtureDensity,
} from "../../../../../schools/standing-math";
import { splitOf } from "../split";
import { splitWords } from "../parts";

/* A release has both at once: a tab left open reads the new server's answer,
   and a new page can be answered by the old server. Every field the page of
   2026-12-28 read keeps the meaning it had. */

/** That page's own reading, as it stood on main. */
function mainSplitOf(curve: {
  n: number;
  behind: number;
  within: number;
  ahead: number;
}) {
  const exact = [curve.behind, curve.within, curve.ahead];
  const whole = exact.map(Math.floor);
  let left = curve.n - whole.reduce((sum, value) => sum + value, 0);
  const order = [0, 1, 2].sort(
    (a, b) => exact[b]! - whole[b]! - (exact[a]! - whole[a]!),
  );
  for (const index of order) {
    if (left <= 0) break;
    whole[index]! += 1;
    left -= 1;
  }
  return { behind: whole[0]!, within: whole[1]!, ahead: whole[2]! };
}
/** And its own schema: it knew none of the fields added since. */
const mainCurve = standingCurve.pick({
  n: true,
  median: true,
  mean: true,
  sd: true,
  middle: true,
  settling: true,
  notStarted: true,
  behind: true,
  within: true,
  ahead: true,
  density: true,
  typical: true,
});

// 24 students: 14 well behind their grade, 10 still on a starting guess.
const found = Array.from({ length: 14 }, () => ({ mu: -3, sd: 0.2 }));
const guesses = Array.from({ length: 10 }, () => ({ mu: 0, sd: 1.6 }));
const everyone = [...found, ...guesses];
const grid = gridFor(everyone);
const answer = () =>
  curveOf(
    everyone,
    everyone.map(() => 4),
    everyone.map((_, index) => index < 14),
    grid,
    "release",
    3,
  );
const wire = () => JSON.parse(JSON.stringify(answer())) as StandingCurve;

test("a page from before the release reads every student from the new server, and invents none", () => {
  const old = mainCurve.parse(wire());
  assert.equal(old.n, 24);
  assert.equal(old.settling, 10);
  const over = (low: number, high: number) =>
    expectedBetween(everyone, low, high);
  assert.ok(Math.abs(old.behind - over(-Infinity, -0.5)) < 0.01);
  assert.ok(Math.abs(old.within - over(-0.5, 0.5)) < 0.01);
  assert.ok(Math.abs(old.ahead - over(0.5, Infinity)) < 0.01);
  // Fourteen, and the ten guesses where their chances fall.
  assert.deepEqual(mainSplitOf(old), { behind: 18, within: 2, ahead: 4 });
  // The curve it draws is everyone's too.
  const drawn = mixtureDensity(everyone, grid);
  old.density.forEach((value, index) =>
    assert.ok(Math.abs(value - drawn[index]!) < 1e-3),
  );
  assert.ok(Math.abs(old.mean! - (14 * -3) / 24) < 0.001);
});

test("the new page reads the known levels from the new server's own field", () => {
  const curve = standingCurve.parse(wire());
  assert.deepEqual(splitOf(curve), {
    behind: 14,
    within: 0,
    ahead: 0,
    found: 14,
    unknown: 10,
  });
  assert.equal(
    splitWords(curve),
    "None of 14 students with a level so far likely works at grade level yet",
  );
});

test("the new page never takes an older server's counts for known levels", () => {
  // Ten of the 24 are on a guess, and the counts hold them.
  const older = standingCurve.parse({
    ...mainCurve.parse(wire()),
    behind: 12,
    within: 7,
    ahead: 5,
  });
  const split = splitOf(older);
  assert.equal(split.found, null);
  assert.deepEqual(
    [split.behind, split.within, split.ahead, split.unknown],
    [12, 7, 5, 0],
  );
  assert.equal(
    splitWords(older),
    "About 12 of 24 students work at grade level or ahead",
  );
});
