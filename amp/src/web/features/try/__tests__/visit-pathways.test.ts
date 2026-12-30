import { expect, test } from "vitest";
import type { VisitResultData } from "../api";
import { visitPathways } from "../visit-pathways";

const estimate = (
  level: number,
  answered: number,
  low: number,
  high: number,
) => ({
  level,
  sd: 0.8,
  answered,
  independent: answered,
  low,
  high,
});
const result: VisitResultData = {
  frontier: {
    expected: 4,
    overall: estimate(1.6, 8, 0.6, 2.8),
    strands: {
      operations: estimate(1.2, 4, 0.4, 2.2),
      geometry: estimate(2.1, 2, 1, 3.4),
      measurement: estimate(2, 2, 0.8, 3.2),
      // A strand with no answers places nothing.
      algebra: estimate(3, 0, 1, 5),
    },
  },
  next: null,
  upNext: "One- and two-step word problems",
  upNextArea: "number",
  answers: [
    { skill: "Adding within 20", area: "number", correct: true },
    { skill: "Subtracting within 20", area: "number", correct: false },
    { skill: "Adding within 20", area: "number", correct: false },
    { skill: "Subtracting within 20", area: "number", correct: true },
    { skill: "Flat shapes", area: "geometry", correct: false },
    { skill: "Flat shapes", area: "geometry", correct: false },
    { skill: "Comparing lengths", area: "measurement", correct: true },
    { skill: "Telling time", area: "measurement", correct: true },
  ],
  answered: 8,
};

test("five pathways in order, each with the skills asked there once", () => {
  const rows = visitPathways(result);
  expect(rows.map((row) => row.area)).toEqual([
    "number",
    "algebra",
    "geometry",
    "measurement",
    "data",
  ]);
  const number = rows[0]!;
  // A skill is right when any answer to it was.
  expect(number.skills).toEqual([
    { title: "Adding within 20", right: true },
    { title: "Subtracting within 20", right: true },
  ]);
  expect(rows[2]!.skills).toEqual([{ title: "Flat shapes", right: false }]);
  // What comes next is marked on its own pathway only.
  expect(rows.map((row) => row.next)).toEqual([
    true,
    false,
    false,
    false,
    false,
  ]);
});

test("an area no answer reached has no place; practice starts it", () => {
  const rows = visitPathways(result);
  expect(rows[1]!.at).toBeNull();
  expect(rows[4]!.at).toBeNull();
  expect(rows[4]!.skills).toEqual([]);
});

test("placed areas share one scale, with room ahead of every marker", () => {
  const rows = visitPathways(result);
  const placed = rows.flatMap((row) => (row.at === null ? [] : [row.at]));
  expect(placed).toHaveLength(3);
  for (const at of placed) {
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at).toBeLessThan(0.8);
  }
  // A higher level sits further on, whatever its area.
  expect(rows[2]!.at!).toBeGreaterThan(rows[0]!.at!);
});

test("a result from a server that sends no answers still draws", () => {
  const rows = visitPathways({
    ...result,
    answers: [],
    upNextArea: null,
  });
  expect(rows.every((row) => row.skills.length === 0 && !row.next)).toBe(true);
  expect(rows[0]!.at).not.toBeNull();
});
