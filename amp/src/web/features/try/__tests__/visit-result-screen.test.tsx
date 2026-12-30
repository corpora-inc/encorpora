import { VISIT_ANSWERS } from "../../../../learning/visit-start";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { FREE_ONLINE_PROBLEMS } from "../../../../learning/free-allowance";
import { TRIAL_WORKBOOKS_MAX } from "../../../../learning/trial-workbooks";
import type { VisitResultData } from "../api";
import { VisitResult } from "../VisitResult";

afterEach(cleanup);
const level = (value: number) => ({
  level: value,
  sd: 0.8,
  answered: 4,
  independent: 4,
  low: value - 1,
  high: value + 1,
});
const result: VisitResultData = {
  frontier: {
    expected: 4,
    overall: level(3),
    strands: { operations: level(3), geometry: level(4) },
  },
  next: null,
  upNext: "Generating equivalent fractions",
  upNextArea: "number",
  answers: [{ skill: "Rounding whole numbers", area: "number", correct: true }],
  answered: 8,
};
const show = (value: VisitResultData | null) =>
  render(
    <VisitResult
      result={value}
      failed={false}
      retry={() => {}}
      keep={() => {}}
      study={() => {}}
    />,
  );
const before = (a: Element, b: Element) =>
  !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

test("the learner's own sentence, then one filled button, then the levels", () => {
  show(result);
  const starts = document.querySelector("[data-visit-starts]")!;
  expect(starts.textContent).toBe(
    "After 8 answers, practice starts with Generating equivalent fractions.",
  );
  const keep = screen.getByRole("button", { name: "Create a free account" });
  const levels = document.querySelector("[data-visit-pathways]")!;
  expect(before(starts, keep)).toBe(true);
  expect(before(keep, levels)).toBe(true);
  // The study is asked for beside it, ahead of the levels too.
  const [study] = screen.getAllByRole("button", { name: "Join the study" });
  expect(before(study!, levels)).toBe(true);
  expect(levels.querySelectorAll("[data-pathway]")).toHaveLength(5);
});

test("both ways are there while the result loads", () => {
  show(null);
  screen.getByRole("button", { name: "Create a free account" });
  screen.getByRole("button", { name: "Join the study" });
});

test("a free account is said with the limits the server counts by", () => {
  show(result);
  screen.getByText(
    `${FREE_ONLINE_PROBLEMS - VISIT_ANSWERS} more problems and ${TRIAL_WORKBOOKS_MAX} workbooks, free. No card.`,
  );
});
