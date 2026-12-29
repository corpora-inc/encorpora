import { expect, test } from "vitest";
import type { DashboardChild } from "../api";
import { readyQuestions } from "../insights/ready";

const child = (id: string, problems: number, correct: number, answered = 40) =>
  ({
    id: id.toLowerCase(),
    name: id,
    week: { problems, correct },
    level: answered ? { answered } : null,
  }) as unknown as DashboardChild;
const missing = {
  title: "Wren keeps missing powers of 10 and place value",
  students: [{ id: "wren", name: "Wren" }],
} as never;

test("what a child keeps missing first, then whoever got the fewest right", () => {
  expect(
    readyQuestions(
      [child("Pip", 27, 22), child("Wren", 30, 7), child("Theo", 0, 0)],
      [missing],
    ),
  ).toEqual([
    "How can I help Wren with powers of 10 and place value?",
    "What should Wren work on next?",
    "What should Pip work on next?",
    "How has Theo been doing lately?",
  ]);
});

test("a child's own page asks about that child only, and nothing from a few answers", () => {
  expect(readyQuestions([child("Pip", 27, 22)], [missing])).toEqual([
    "What should Pip work on next?",
  ]);
  expect(readyQuestions([child("Sol", 0, 0, 0)], [missing])).toEqual([]);
  expect(readyQuestions([child("Sol", 3, 2, 3)]), "a few answers").toEqual([]);
});
