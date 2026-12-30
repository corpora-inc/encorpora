import { expect, test } from "vitest";
import type { DashboardChild } from "../api";
import { readyQuestions as ready } from "../insights/ready";

const readyQuestions = (...given: Parameters<typeof ready>) =>
  ready(...given).map(({ words }) => words);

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
  action: { kind: "skill", skillId: "powers", label: "" },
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

test("what is sent is which question and whose, never a name or a sentence", () => {
  const sent = ready(
    [child("Wren", 30, 7), child("Theo", 0, 0)],
    [missing],
  ).map(({ ask }) => ask);
  expect(sent).toEqual([
    { ready: "help", learner: "wren", skill: "powers" },
    { ready: "next", learner: "wren" },
    { ready: "lately", learner: "theo" },
  ]);
});

test("on a Sunday the week ahead comes first, for several children", () => {
  const kids = [child("Pip", 27, 22), child("Wren", 30, 7)];
  expect(readyQuestions(kids, [missing], "2026-12-27")[0]).toBe(
    "What should we do this week?",
  );
  expect(ready(kids, [], "2026-12-27")[0]!.ask).toEqual({ ready: "plan" });
  expect(readyQuestions(kids, [missing], "2026-12-28")[0]).toMatch(/^How can/);
  expect(readyQuestions(kids.slice(0, 1), [], "2026-12-27")).toEqual([
    "What should Pip work on next?",
  ]);
});
