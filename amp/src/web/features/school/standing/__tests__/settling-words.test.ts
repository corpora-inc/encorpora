import { expect, test } from "vitest";
import type { StandingCurve } from "../../../../../schools/standing-contracts";
import { withoutLevel } from "../../../../../learning/level-check";
import { settlingWords } from "../parts";

const curve = (n: number, settling: number, notStarted?: number) =>
  ({ n, settling, notStarted }) as StandingCurve;

test("a school's levels tell who has not started from who has no level yet", () => {
  expect(settlingWords(curve(24, 5, 2), 8)).toBe(
    "2 of 24 students have not started. 3 have started, with too few answers to be sure of a level yet (under 8).",
  );
  expect(settlingWords(curve(24, 1, 0), 8)).toBe(
    "1 of 24 students has started, with too few answers to be sure of a level yet (under 8).",
  );
  expect(settlingWords(curve(24, 24, 24), 8)).toBe("No one has started yet.");
  // One with a grade who never practiced, one without a grade who may have.
  expect(
    settlingWords({ n: 1, settling: 1, notStarted: 1, ungraded: 1 } as StandingCurve, 8),
  ).toBe(
    "No student with a grade on file has started yet. 1 more student has no grade on file, so AMP can’t say where they stand against it.",
  );
  expect(settlingWords(curve(14, 14, 0), 20)).toBe(
    "All 14 students have started, with too few answers to be sure of a level yet (under 20).",
  );
  expect(settlingWords(curve(24, 0, 0), 8)).toBe("");
});

test("no level is said as why: never started, or started and not found yet", () => {
  expect(withoutLevel(false)).toBe("Not started");
  expect(withoutLevel(true)).toBe("No level yet");
});
