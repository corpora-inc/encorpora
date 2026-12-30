import { expect, test } from "vitest";
import type { StandingCurve } from "../../../../../schools/standing-contracts";
import { settlingWords, splitWords } from "../parts";
import { splitOf } from "../split";

const curve = (over: object) => {
  const all = {
    n: 139,
    settling: 0,
    behind: 39.2,
    within: 45.3,
    ahead: 54.5,
    ...over,
  };
  const { settling, behind, within, ahead } = all;
  return {
    ...all,
    known: { n: all.n - settling, behind, within, ahead },
  } as unknown as StandingCurve;
};

test("a title counts the students whose level is found, and says so", () => {
  expect(splitWords(curve({}))).toBe(
    "About 100 of 139 students work at grade level or ahead",
  );
  const some = curve({
    n: 100,
    settling: 40,
    behind: 20.4,
    within: 21.6,
    ahead: 18,
  });
  expect(splitOf(some)).toEqual({
    behind: 20,
    within: 22,
    ahead: 18,
    found: 60,
    unknown: 40,
  });
  expect(splitWords(some)).toBe(
    "Of the 60 students with a level so far, about 40 work at grade level or ahead",
  );
});

test("mostly no level yet, everyone, no one and one student each read right", () => {
  expect(splitWords(curve({ settling: 100 }))).toBe(
    "Too early to know where students work",
  );
  const five = (behind: number, ahead: number, n = 5) =>
    splitWords(curve({ n, behind, within: 0, ahead }));
  expect(five(0, 5)).toBe("All 5 students likely work at grade level or ahead");
  expect(five(5, 0)).toBe("None of 5 students likely works at grade level yet");
  expect(five(0, 1, 1)).toBe(
    "The one student likely works at grade level or ahead",
  );
  const none = { n: 0, behind: 0, within: 0, ahead: 0 };
  expect(splitWords(curve({ ...none, ungraded: 3 }))).toBe(
    "No grades on file yet",
  );
  expect(settlingWords(curve({ n: 24, ungraded: 4 }), 20)).toBe(
    "4 more students have no grade on file, so AMP can’t say where they stand against it.",
  );
  expect(splitWords(curve({ ...none, ungraded: 0 }))).toBe("No students yet");
  // An older server sends no count of students without a grade: a roster
  // with no grades at all also comes as nobody.
  expect(splitWords({ ...none } as StandingCurve)).toBe(
    "No grade-level data yet",
  );
});
