import { expect, test } from "vitest";
import type {
  OverviewResponse,
  PracticeResponse,
} from "../../../../../schools/org-contracts";
import type { StandingCurve } from "../../../../../schools/standing-contracts";
import { hasLeaderNote, leaderNote } from "../leader-note";

const view = (over: object = {}) =>
  ({
    org: { id: "o", name: "Alder Street School", kind: "school" },
    today: "2026-12-28",
    week: { students: 139, active: 66 },
    schools: null,
    trend: [
      { week: "2026-10-05", minutes: 5400, students: 130 },
      { week: "2026-10-12", minutes: 6600, students: 138 },
      { week: "2026-10-19", minutes: 8400, students: 138 },
      // This week, not finished: never part of a usual one.
      { week: "2026-12-28", minutes: 1820, students: 66 },
    ],
    ...over,
  }) as unknown as OverviewResponse;
const mean = (value: number) => ({ mean: value, n: 35 });
const practice = (rLow = 0.2) =>
  ({
    weeks: ["2026-12-21", "2026-12-28"],
    current: "2026-12-28",
    dose: {
      minimum: { students: 3, groups: 3 },
      students: [
        [20, 0.2],
        [60, 0.7],
        [90, 1.1],
      ],
      studentFit: { rLow },
      quartiles: [
        { n: 35, from: 17, to: 37, weeks: [null, mean(0.2)] },
        { n: 35, from: 84, to: 139, weeks: [null, mean(0.9)] },
      ],
    },
  }) as unknown as PracticeResponse;
const levels = (over: object = {}) =>
  ({
    n: 139,
    settling: 3,
    behind: 39,
    within: 45,
    ahead: 55,
    ...over,
  }) as unknown as StandingCurve;

test("a leader's summary says the term in the screens' own figures", () => {
  expect(leaderNote(view(), practice(), levels())).toBe(
    [
      "Math practice with AMP at Alder Street School, October 5 to December 28",
      "139 students use AMP. In a usual week 138 of them practice, for about 50 minutes each. That is about 340 hours of math since October 5.",
      "Half the students have grown at least half a grade this term.",
      "About 100 of 139 work at grade level or ahead.",
      "Students who practiced more grew more: a grade for those at 84 to 139 minutes a week, under half a grade for those at 17 to 37 minutes a week.",
    ].join("\n\n"),
  );
});

test("it leaves out what is not known yet, and says a demo is one", () => {
  const note = leaderNote(
    view(),
    practice(-0.1),
    levels({ settling: 100 }),
    true,
  );
  expect(note).not.toMatch(/grade level|grew more/);
  expect(note).toMatch(/a demo school: its students are made up/);
  expect(leaderNote(view(), undefined, undefined).split("\n\n")).toHaveLength(
    2,
  );
});

test("no summary for a handful of students, or before there is a usual week", () => {
  expect(hasLeaderNote(view())).toBe(true);
  expect(hasLeaderNote(view({ week: { students: 9, active: 9 } }))).toBe(false);
  expect(
    hasLeaderNote(
      view({ trend: [{ week: "2026-12-28", minutes: 300, students: 40 }] }),
    ),
  ).toBe(false);
});
