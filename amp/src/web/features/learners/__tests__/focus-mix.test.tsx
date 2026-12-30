import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { FocusLine, FocusSkills, type FocusEntry } from "../FocusMix";

afterEach(cleanup);

const skill = (id: string) => ({ id, title: `Skill ${id}` });
const mix: FocusEntry[] = [
  { key: "catching-up", count: 7, skills: ["a", "b", "c", "d"].map(skill) },
  { key: "reviewing", count: 11, skills: [skill("e")] },
  { key: "checking-earlier", count: 2, skills: [skill("f"), skill("g")] },
];
const reasons = () =>
  [...document.querySelectorAll("[data-focus-mix] [data-focus]")].map(
    (reason) => reason.textContent,
  );
const line = (
  entries: FocusEntry[],
  onPractice?: (skill: string) => void,
  disabled = false,
) => (
  <FocusLine
    answered={20}
    name="Pip"
    mix={entries}
    onPractice={onPractice}
    disabled={disabled}
  />
);
const withNew: FocusEntry[] = [
  ...mix,
  { key: "new-ground", count: 1, skills: [skill("n")] },
];

test("what a learner is catching up on and what is new, by name, each its own practice", () => {
  const practice = vi.fn();
  const { rerender } = render(line(withNew, practice));
  // Catching up and new ground speak first; reviewing waits for the sheet.
  expect(reasons()).toEqual(["Catching up Skill a", "New Skill n"]);
  fireEvent.click(
    screen.getByRole("button", { name: "New: practice Skill n with Pip" }),
  );
  expect(practice.mock.calls).toEqual([["n"]]);
  // One practice starts at a time.
  rerender(line(withNew, practice, true));
  fireEvent.click(screen.getAllByRole("button")[0]!);
  expect(practice).toHaveBeenCalledTimes(1);
});

test("who can't practice now has the words, and nothing to press", () => {
  render(line(withNew));
  expect(reasons()).toEqual(["Catching up Skill a", "New Skill n"]);
  expect(screen.queryByRole("button")).toBeNull();
});

test("never more than two, and never a count of nothing", () => {
  const { rerender } = render(line(mix));
  expect(reasons()).toEqual(["Catching up Skill a", "Reviewing Skill e"]);
  rerender(line([{ key: "chosen", count: 3, skills: [skill("h")] }]));
  expect(reasons()).toEqual(["Chosen Skill h"]);
});

test("nothing before an answer", () => {
  const { container } = render(<FocusLine answered={0} name="Pip" mix={[]} />);
  expect(container.innerHTML).toBe("");
});

test("the skills behind them: each reason that has any, its count, and every skill", () => {
  render(
    <FocusSkills
      mix={mix}
      skill={(entry) => <a href={`#${entry.id}`}>{entry.title}</a>}
    />,
  );
  const groups = [
    ...document.querySelectorAll("[data-focus-skills] [data-focus]"),
  ].map((group) => [
    group.querySelector("h3")!.textContent,
    [...group.querySelectorAll("li")].map((row) => row.textContent),
  ]);
  // All four of the first reason's skills: never "and 2 more".
  expect(groups).toEqual([
    ["Catching up7", ["Skill a", "Skill b", "Skill c", "Skill d"]],
    ["Reviewing11", ["Skill e"]],
    ["Checking earlier skills2", ["Skill f", "Skill g"]],
  ]);
  expect(document.body.textContent).not.toMatch(/and \d+ more/);
  // Skills are drawn by the caller (a link that opens the skill).
  expect(
    screen.getByRole("link", { name: "Skill a" }).getAttribute("href"),
  ).toBe("#a");
});
