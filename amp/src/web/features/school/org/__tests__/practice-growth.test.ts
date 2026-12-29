import { expect, test } from "vitest";
import type { PracticeResponse } from "../../../../../schools/org-contracts";
import { quartiles, summarize } from "../../../../../schools/practice-stats";
import { practiceFinding, practiceLink, quartersNow } from "../practice-growth";

const WEEKS = ["2026-12-21", "2026-12-28"];
const mean = (value: number, n = 35, sd = 0.3) => ({ mean: value, n, sd });
const data = (quarters: unknown[], fit: object | null = { rLow: 0.2 }) =>
  ({
    weeks: WEEKS,
    current: WEEKS[1],
    dose: { studentFit: fit, quartiles: quarters },
  }) as unknown as PracticeResponse;
const now = (...means: number[]) =>
  means.map((value, at) => ({
    n: 35,
    from: at * 20,
    to: at * 20 + 19,
    weeks: [mean(value), mean(value)],
  }));

test("the title says more practice went with more growth where its bars show it", () => {
  expect(practiceFinding(data(now(0.2, 0.9, 0.9, 1.1)))).toBe(
    "Students who practiced more grew more",
  );
  expect(
    practiceLink(data(now(1.1, 0.6, 0.6, 0.2), { rLow: -0.5, rHigh: -0.1 })),
  ).toBe("less");
  expect(practiceFinding(data(now(0.2, 1), null))).toBe("Practice and growth");
});

test("a line through every student is not enough: the bars have to show it", () => {
  // (minutes a week, growth), ten students each: the line slopes, the groups
  // go up, down, up and down.
  const points = (
    [
      [10, 0.5],
      [11, -0.5],
      [100, 2],
      [101, 0],
    ] as [number, number][]
  ).flatMap((point) => Array.from({ length: 10 }, () => point));
  const groups = quartiles(points, ([minutes]) => minutes).map((group) => {
    const read = summarize(group.items.map(([, growth]) => growth));
    return {
      n: group.items.length,
      from: group.from,
      to: group.to,
      weeks: [read, read],
    };
  });
  const none = "Practice time and growth, no clear link yet";
  expect(practiceFinding(data(groups))).toBe(none);
  // The ends apart, and a step between them the other way.
  expect(practiceFinding(data(now(0.2, 1.6, 0.4, 1.1)))).toBe(none);
  // Apart by less than the words can say.
  expect(practiceFinding(data(now(0.8, 0.9, 0.9, 1.1)))).toBe(none);
});

test("last week's groups are shown as last week's, and claim nothing", () => {
  const last = now(0.2, 1.1).map((quarter) => ({
    ...quarter,
    weeks: [quarter.weeks[0], null],
  }));
  expect(quartersNow(data(last))).toMatchObject({
    week: WEEKS[0],
    current: false,
  });
  expect(practiceLink(data(last))).toBe(null);
  // This week, over ten of each hundred: not the groups the bars name.
  const few = [0.2, 1.1].map((value, at) => ({
    n: 100,
    from: at,
    to: at,
    weeks: [null, mean(value, 10, 0)],
  }));
  expect(practiceLink(data(few))).toBe(null);
});
