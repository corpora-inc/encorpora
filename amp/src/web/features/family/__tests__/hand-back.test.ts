import { expect, test } from "vitest";
import type { FamilyDashboard } from "../api";
import { handBackWords } from "../hand-back";

const board = (problems: number, correct: number, from = "2026-12-28") =>
  ({
    familyId: "f",
    week: { from, to: from },
    children: [{ id: "pip", name: "Pip", week: { problems, correct } }],
  }) as unknown as FamilyDashboard;
const before = {
  family: "f",
  learner: "pip",
  from: "2026-12-28",
  problems: 20,
  correct: 15,
};

test("what a child did since the hand-over, as counts", () => {
  expect(handBackWords(before, board(29, 22))).toBe("Pip: 9 problems, 7 right");
  expect(handBackWords(before, board(21, 15))).toBe("Pip: 1 problem, 0 right");
});

test("nothing where there is nothing sure to say", () => {
  expect(handBackWords(before, board(20, 15)), "no problems").toBeNull();
  expect(
    handBackWords(before, board(3, 2, "2027-01-04")),
    "a new week",
  ).toBeNull();
  expect(handBackWords({ ...before, family: "g" }, board(29, 22))).toBeNull();
  expect(
    handBackWords({ ...before, learner: "wren" }, board(29, 22)),
  ).toBeNull();
});
