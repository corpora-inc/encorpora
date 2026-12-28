import { expect, test } from "vitest";
import type { PracticeResponse } from "../../../../../schools/org-contracts";
import { doingWell, halfHaveGrown, quietRows } from "../quiet";

const weeks = [
  "2026-11-23",
  "2026-11-30",
  "2026-12-07",
  "2026-12-14",
  "2026-12-21",
  "2026-12-28",
];
const cell = (minutes: number, practiced = minutes > 0 ? 20 : 0) => ({
  n: 20,
  minutes: { mean: minutes, median: minutes, sd: 0 },
  problems: { mean: 0, median: 0, sd: 0 },
  practiced,
});
const data = (
  rows: Record<string, readonly number[]>,
  { today = "2026-12-28", growth = [] as number[] } = {},
) =>
  ({
    today,
    weeks,
    current: "2026-12-28",
    rowKind: "class",
    rows: Object.entries(rows).map(([name, minutes]) => ({
      id: name,
      name,
      target: 60,
      students: 20,
      cells: minutes.map((value) => cell(value)),
    })),
    dose: {
      students: growth.map((value) => [60, value]),
      minimum: { students: 3, groups: 5 },
    },
  }) as unknown as PracticeResponse;
const names = (response: PracticeResponse) =>
  quietRows(response).map((row) => [row.name, row.why]);

test("a class well under its target and well under the rest is quiet", () => {
  const rows = quietRows(
    data({
      Third: [30, 20, 30, 40, 18, 1],
      Fourth: [100, 60, 120, 140, 60, 25],
      Fifth: [60, 50, 60, 60, 50, 20],
    }),
  );
  expect(rows).toMatchObject([
    { name: "Third", why: "quiet", minutes: 27, target: 60, weeks: 4 },
  ]);
});

test("weeks when everyone practices less name nobody", () => {
  expect(
    names(data({ Third: [9, 9, 9, 9, 9, 0], Fourth: [10, 10, 10, 10, 10, 0] })),
  ).toEqual([]);
});

test("nobody yet this week counts from Wednesday, once the rest have", () => {
  const rows = {
    Third: [70, 70, 70, 70, 70, 0],
    Fourth: [70, 70, 70, 70, 70, 30],
  };
  expect(names(data(rows))).toEqual([]);
  expect(names(data(rows, { today: "2026-12-30" }))).toEqual([
    ["Third", "stopped"],
  ]);
  expect(
    names(
      data(
        { ...rows, Fourth: [70, 70, 70, 70, 70, 0] },
        { today: "2026-12-30" },
      ),
    ),
  ).toEqual([]);
});

test("the growth sentence never says more than the figures", () => {
  expect(halfHaveGrown(data({}, { growth: [0.2, 0.79, 0.9, 1.4] }))).toBe(0.7);
  expect(halfHaveGrown(data({}, { growth: [0.79, 0.9] }))).toBeNull();
  expect(halfHaveGrown(data({}, { growth: [-0.4, 0.05, 0.9] }))).toBeNull();
});

test("the class to praise is the one furthest past its target", () => {
  const rows = {
    Third: [30, 20, 30, 40, 18, 1],
    Fourth: [70, 60, 70, 70, 60, 25],
    Fifth: [80, 80, 90, 70, 80, 20],
  };
  expect(doingWell(data(rows))).toMatchObject({ name: "Fifth", minutes: 80 });
  // None at its target, or nothing to compare it with: no praise made up.
  expect(
    doingWell(
      data({
        ...rows,
        Fourth: [5, 5, 5, 5, 5, 5],
        Fifth: [50, 50, 50, 50, 50, 5],
      }),
    ),
  ).toBeNull();
  expect(doingWell(data({ Fifth: rows.Fifth }))).toBeNull();
});
