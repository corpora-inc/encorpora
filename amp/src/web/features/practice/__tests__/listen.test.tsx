import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { PublicProblem } from "../../../../math/contracts";
import { explanationAloud, problemAloud, sayable } from "../aloud";
import { canListen, ListenButton } from "../Listen";

const problem = (prompt: string, labels?: string[]) =>
  ({
    id: "p",
    prompt,
    response: labels
      ? {
          kind: "choice",
          label: "Choose one answer",
          options: labels.map((label, i) => ({ id: `option-${i}`, label })),
        }
      : { kind: "number", label: "Answer" },
  }) as unknown as PublicProblem;
const said: { text: string; onend?: () => void }[] = [];
const cancel = vi.fn();
beforeEach(() => {
  said.length = 0;
  cancel.mockReset();
  vi.stubGlobal("speechSynthesis", {
    cancel,
    getVoices: () => [
      { lang: "en-US", localService: false, default: true, name: "far" },
      { lang: "en-GB", localService: true, default: false, name: "here" },
    ],
    speak: (line: (typeof said)[number]) => said.push(line),
  });
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      constructor(readonly text: string) {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("a number sentence is said in words", () => {
  expect(sayable("Complete $14=\\square+\\square$ using a ten.")).toBe(
    "Complete 14 equals blank plus blank using a ten.",
  );
  expect(sayable("What is 9 − 4?")).toBe("What is 9 minus 4?");
});

test("the question, then each choice by the letter beside it", () => {
  expect(
    problemAloud(problem("Where is the cube?", ["below", "above"])),
  ).toEqual(["Where is the cube?", "A. below", "B. above"]);
  // One that names its own letter is not lettered twice.
  expect(
    problemAloud(problem("Which holds more?", ["A, the bottle", "B, the jug"])),
  ).toEqual(["Which holds more?", "A, the bottle", "B, the jug"]);
});

test("offered from kindergarten to grade 2, where the browser can speak", () => {
  for (const grade of ["K", "1", "2"]) expect(canListen(grade)).toBe(true);
  for (const grade of ["3", "10", "A1", undefined])
    expect(canListen(grade)).toBe(false);
  vi.unstubAllGlobals();
  expect(canListen("K")).toBe(false);
});

test("a tap reads it with a voice on the device, a second stops it, and so does leaving", () => {
  const view = render(
    <ListenButton
      title="Hear this problem read out loud"
      lines={() => problemAloud(problem("How many?", ["one", "two"]))}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Listen" }));
  expect(said.map((line) => line.text)).toEqual([
    "How many?",
    "A. one",
    "B. two",
  ]);
  expect(said[0]).toMatchObject({ voice: { name: "here" }, lang: "en-GB" });
  cancel.mockReset();
  fireEvent.click(screen.getByRole("button", { name: "Stop" }));
  expect(cancel).toHaveBeenCalled();
  expect(said).toHaveLength(3);
  expect(screen.getByRole("button", { name: "Listen" })).toBeTruthy();
  cancel.mockReset();
  view.unmount();
  expect(cancel).toHaveBeenCalled();
});

test("after a miss: how it went, the answer, then the steps as a teacher says them", () => {
  const steps = [
    "Saying 12 counts the ten twice.",
    "$22 - 14 = 8$, so the box □ is 8. The equal sign (=) means the same value.",
    "A dime is 10¢ and a penny is 1¢.",
    "Leo wrote 1 and 12.\n$\\begin{array}{rcc} & 2 & 2 \\\\ - & 1 & 4 \\end{array}$",
  ];
  const outcome = { correct: false, explanation: steps };
  expect(explanationAloud(outcome, "$8$")).toEqual([
    "Not quite. The answer is 8.",
    "Saying 12 counts the ten twice.",
    "22 minus 14 equals 8, so the box is 8. The equal sign means the same value.",
    "A dime is 10 cents and a penny is 1 cent.",
    "Leo wrote 1 and 12.",
  ]);
  expect(explanationAloud(outcome, null)[0]).toBe("Not quite.");
  expect(explanationAloud({ ...outcome, skipped: true }, "8")[0]).toBe(
    "The answer is 8.",
  );
  expect(explanationAloud({ ...outcome, correct: true }, "8")[0]).toBe(
    "That’s right.",
  );
});
