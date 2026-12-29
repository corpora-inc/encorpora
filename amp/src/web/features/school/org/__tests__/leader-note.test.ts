import { expect, test } from "vitest";
import type {
  OverviewResponse,
  PracticeResponse,
} from "../../../../../schools/org-contracts";
import type { StandingCurve } from "../../../../../schools/standing-contracts";
import { practiced } from "../../../../../schools/practice-rules";
import { quartiles, summarize } from "../../../../../schools/practice-stats";
import { hasLeaderNote, leaderNote } from "../leader-note";

const view = (over: object = {}) =>
  ({
    org: { id: "o", name: "Alder Street School", kind: "school" },
    today: "2026-12-28",
    classes: null,
    week: { students: 139, active: 66 },
    schools: null,
    trend: [
      { week: "2026-10-05", minutes: 5400, students: 130 },
      { week: "2026-10-12", minutes: 6600, students: 138 },
      { week: "2026-10-19", minutes: 8400, students: 138 },
      { week: "2026-10-26", minutes: 8400, students: 139 },
      // This week, not finished: never part of a usual one.
      { week: "2026-12-28", minutes: 1820, students: 66 },
    ],
    ...over,
  }) as unknown as OverviewResponse;
const mean = (value: number, n = 35, sd = 0.3) => ({ mean: value, n, sd });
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
const levels = (over: object = {}) => {
  const curve = {
    n: 139,
    settling: 3,
    behind: 39,
    within: 45,
    ahead: 55,
    ...over,
  };
  const { settling, behind, within, ahead } = curve;
  return {
    ...curve,
    known: { n: curve.n - settling, behind, within, ahead },
  } as unknown as StandingCurve;
};

const growths = (points: [number, number][], over: object = {}) => {
  const at = practice();
  return {
    ...at,
    dose: { ...at.dose, students: points, quartiles: null, ...over },
  } as unknown as PracticeResponse;
};

test("a leader's summary says the term in the screens' own figures", () => {
  const all = Array.from({ length: 139 }, (_, i): [number, number] => [
    i,
    i / 100,
  ]);
  const note = leaderNote(
    view(),
    { ...practice(), dose: { ...practice().dose, students: all } },
    levels({ settling: 0 }),
  );
  expect(note).toBe(
    [
      "Math practice with AMP at Alder Street School, as of December 28",
      "139 students are enrolled. In at least half of the 4 full calendar weeks since October 5, 138 or more of them practiced (at least 5 minutes or 5 problems in the week). Together they practiced for about 480 hours in those weeks.",
      "By AMP’s estimate, at least half of the 139 students have grown half a grade or more this term.",
      "By AMP’s estimate, about 100 of 139 students work at grade level (within half a grade) or ahead.",
      "Among students with a growth estimate, those who practiced most (84 to 139 minutes a week) have grown about a grade on average, and those who practiced least (17 to 37 minutes a week) under half a grade.",
    ].join("\n\n"),
  );
});

test("growth names the students it is measured on: 12 of 100, never half the school", () => {
  const note = leaderNote(
    view({ week: { students: 100, active: 12 } }),
    growths(Array.from({ length: 12 }, () => [60, 0.6])),
    undefined,
  );
  expect(note).toContain(
    "AMP can estimate growth this term for 12 of the 100 students so far. At least half of those 12 have grown half a grade or more.",
  );
  expect(note).not.toMatch(/Half the students|100 students use/);
});

test("growth whose own range could be none is not said", () => {
  const row = { students: 12, placed: 12, growth: 0.6, growthLow: -0.4 };
  const note = leaderNote(
    view({ classes: [{ ...row, growthHigh: 1.5 }] }),
    growths(Array.from({ length: 12 }, () => [60, 0.6])),
    undefined,
  );
  expect(note).not.toMatch(/grown/);
});

test("more practice is set beside more growth only where the groups cited show it", () => {
  const points = (
    [
      [10, 0.5],
      [11, -0.5],
      [100, 2],
      [101, 0],
    ] as [number, number][]
  ).flatMap((point) => Array.from({ length: 10 }, () => point));
  const quarters = quartiles(points, ([minutes]) => minutes).map((group) => ({
    n: group.items.length,
    from: group.from,
    to: group.to,
    weeks: [null, summarize(group.items.map(([, growth]) => growth))],
  }));
  const note = leaderNote(
    view(),
    growths(points, { quartiles: quarters }),
    undefined,
  );
  expect(note).not.toMatch(/practiced (more|most|least)/);
});

test("the groups cited are read this week, and a clear way apart", () => {
  const cited = (least: unknown[], most: unknown[]) =>
    /practiced most/.test(
      leaderNote(
        view(),
        growths([], {
          quartiles: [
            { n: 35, from: 17, to: 37, weeks: least },
            { n: 35, from: 84, to: 139, weeks: most },
          ],
        }),
        undefined,
      ),
    );
  expect(cited([null, mean(0.2)], [null, mean(0.9)])).toBe(true);
  // One read this week, the other last week: not the same term so far.
  expect(cited([mean(0.2), null], [null, mean(0.9)])).toBe(false);
  // Both at last week only: those are not today's groups.
  expect(cited([mean(0.2), null], [mean(0.9), mean(1)])).toBe(false);
  // Too few read, too scattered to tell, or a group that went down.
  expect(cited([null, mean(0.2, 9)], [null, mean(0.9)])).toBe(false);
  expect(cited([null, mean(0.2, 10, 2)], [null, mean(0.9, 10, 2)])).toBe(false);
  expect(cited([null, mean(-0.2)], [null, mean(0.9)])).toBe(false);
});

test("no student is given the minutes of those who did not count as practicing", () => {
  // Each week one practices five minutes; nine, four minutes and one problem.
  const week = [[5, 0], ...Array.from({ length: 9 }, () => [4, 1])];
  const row = {
    minutes: week.reduce((sum, [minutes]) => sum + minutes!, 0),
    students: week.filter(([m, problems]) => practiced(m!, problems!)).length,
  };
  expect(row).toEqual({ minutes: 41, students: 1 });
  const note = leaderNote(
    view({
      week: { students: 10, active: 1 },
      trend: [
        { week: "2026-12-14", ...row },
        { week: "2026-12-21", ...row },
      ],
    }),
    undefined,
    undefined,
  );
  expect(note).not.toMatch(/41|\beach\b/);
  expect(note).toContain(
    "10 students are enrolled. In at least half of the 2 full calendar weeks since December 14, 1 or more of them practiced (at least 5 minutes or 5 problems in the week).",
  );
});

test("weeks with no practice count: two of five is not a usual week", () => {
  const note = leaderNote(
    view({
      week: { students: 10, active: 0 },
      trend: [10, 0, 0, 0, 10].map((students, i) => ({
        week: new Date(Date.UTC(2026, 10, 23 + 7 * i))
          .toISOString()
          .slice(0, 10),
        students,
        minutes: students * 10,
      })),
    }),
    undefined,
    undefined,
  );
  expect(note).toContain(
    "At least one of them practiced (at least 5 minutes or 5 problems in the week) in 2 of the 5 full calendar weeks since November 23. Together they practiced for about 3 hours in those weeks.",
  );
  expect(note).not.toMatch(/all of them|usual/);
});

test("levels count only students whose level is found, never a starting guess", () => {
  // 40 of 100 have no level: the curve counts the other 60 alone.
  const curve = levels({
    n: 100,
    settling: 40,
    behind: 20,
    within: 22,
    ahead: 18,
  });
  expect(leaderNote(view(), undefined, curve)).toContain(
    "By AMP’s estimate, about 40 of the 60 students with enough answers for a level work at grade level (within half a grade) or ahead.",
  );
  expect(leaderNote(view(), undefined, levels({ settling: 100 }))).not.toMatch(
    /grade level/,
  );
  // An older server's counts have the guesses in them: nothing is said.
  expect(
    leaderNote(view(), undefined, { ...curve, known: undefined }),
  ).not.toMatch(/grade level/);
});

test("a demo is said to be one", () => {
  expect(leaderNote(view(), undefined, undefined, true)).toMatch(
    /a demo school: its students are made up/,
  );
});

test("no summary for a handful of students, or before two weeks have finished", () => {
  expect(hasLeaderNote(view())).toBe(true);
  expect(hasLeaderNote(view({ week: { students: 9, active: 9 } }))).toBe(false);
  expect(
    hasLeaderNote(
      view({ trend: [{ week: "2026-12-28", minutes: 300, students: 40 }] }),
    ),
  ).toBe(false);
});

test("a count that could be one child is not said, of those at grade level or of the rest", () => {
  const ten = view({ week: { students: 10, active: 10 } });
  // One of ten at grade level: whoever knows the nine knows the tenth.
  expect(
    leaderNote(
      ten,
      undefined,
      levels({ n: 10, settling: 0, behind: 8.99, within: 1, ahead: 0.01 }),
    ),
  ).not.toMatch(/grade level/);
  // Seven of 139 behind: the same, from the other side.
  expect(
    leaderNote(
      view(),
      undefined,
      levels({ n: 139, settling: 0, behind: 7, within: 60, ahead: 72 }),
    ),
  ).not.toMatch(/grade level/);
  // Everyone there: no smaller group is left to tell apart.
  expect(
    leaderNote(
      view(),
      undefined,
      levels({ n: 139, settling: 0, behind: 0, within: 60, ahead: 79 }),
    ),
  ).toContain("about 139 of 139 students work at grade level");
});

test("last week's few are never today's groups: practice and growth are set side by side from this week's reading only", () => {
  const at = practice(0.5);
  const quarters = (low: unknown[], high: unknown[]) =>
    ({
      ...at,
      dose: {
        ...at.dose,
        quartiles: [
          { n: 100, from: 10, to: 11, weeks: low },
          { n: 100, from: 99, to: 100, weeks: high },
        ],
      },
    }) as unknown as PracticeResponse;
  // Ten of each hundred, read last week; nothing this week.
  expect(
    leaderNote(
      view(),
      quarters([mean(0.2, 10, 0), null], [mean(1, 10, 0), null]),
      undefined,
    ),
  ).not.toMatch(/practiced most/);
  // This week, but ten of each hundred: not the groups the words name.
  expect(
    leaderNote(
      view(),
      quarters([null, mean(0.2, 10, 0)], [null, mean(1, 10, 0)]),
      undefined,
    ),
  ).not.toMatch(/practiced most/);
  // This week, most of each group: said.
  expect(
    leaderNote(
      view(),
      quarters([null, mean(0.2, 80, 0.1)], [null, mean(1, 80, 0.1)]),
      undefined,
    ),
  ).toMatch(
    /practiced most \(99 to 100 minutes a week\) have grown about a grade/,
  );
});
