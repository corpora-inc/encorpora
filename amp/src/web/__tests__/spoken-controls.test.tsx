import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("node:crypto", () => ({
  createHash: (
    process as unknown as {
      getBuiltinModule: (id: string) => typeof import("node:crypto");
    }
  ).getBuiltinModule("node:crypto").createHash,
}));

import type { ComponentProps } from "react";
import { PracticeWorkspace } from "../PracticeWorkspace";
import { Calculator } from "../Calculator";
import { Select } from "../ui/Select";
import { generateProblem, templates } from "../../math/engine";
import { mediaMatches } from "../../../tests/fixtures/viewport-media";

/** What a screen reader hears and what voice control can press on the
 * practice screen (WCAG 2.2: 2.5.2, 2.5.3, 4.1.2, 4.1.3). */

afterEach(cleanup);
class Unobserved {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
globalThis.ResizeObserver ??= Unobserved as unknown as typeof ResizeObserver;
globalThis.IntersectionObserver ??=
  Unobserved as unknown as typeof IntersectionObserver;
if (!("fonts" in document))
  Object.defineProperty(document, "fonts", {
    value: { ready: Promise.resolve() },
  });
window.matchMedia = ((query: string) => ({
  matches: mediaMatches(query, 390, 844),
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;

type Props = ComponentProps<typeof PracticeWorkspace>;
function workspace(templateId: string, over: Partial<Props> = {}) {
  const problem = generateProblem(templateId, "spoken-0");
  const props = {
    problem: problem.public,
    meta: templates.find((t) => t.id === templateId)!,
    lesson: null,
    response: "",
    setResponse: () => {},
    outcome: null,
    hint: "",
    pending: false,
    busy: false,
    submit: () => {},
    next: () => {},
    requestHint: () => {},
    exit: () => {},
    exitHref: "#",
    requestLesson: async () => {
      throw new Error("No lesson in this test");
    },
    ...over,
  } as Props;
  return { problem, props };
}
const outcome = (correct: boolean) =>
  ({
    id: "outcome-1",
    correct,
    response: "4/100",
    answer: "7",
    explanation: ["Count on."],
  }) as unknown as Props["outcome"];

test("the result is said by a region that was there, empty, before it", () => {
  const { props } = workspace("join-within-10");
  const { container, rerender } = render(<PracticeWorkspace {...props} />);
  const live = container.querySelector("[data-answer-live]")!;
  expect(live.getAttribute("role")).toBe("status");
  expect(live.textContent).toBe("");
  rerender(<PracticeWorkspace {...props} outcome={outcome(false)} />);
  expect(container.querySelector("[data-answer-live]")).toBe(live);
  expect(live.textContent).toBe("Not quite. Answer: 7. You entered 4/100.");
  // Said once: the sheet that shows it is no second live region.
  expect(
    container.querySelectorAll(
      ".feedback [role=status], .feedback [aria-live]",
    ),
  ).toHaveLength(0);
  rerender(<PracticeWorkspace {...props} outcome={null} />);
  expect(live.textContent).toBe("");
  rerender(<PracticeWorkspace {...props} outcome={outcome(true)} />);
  expect(live.textContent).toBe("Correct.");
});

test("the problem and its keypad have a role to carry their names", () => {
  const { props } = workspace("join-within-10");
  render(<PracticeWorkspace {...props} />);
  screen.getByRole("region", { name: "Problem workspace" });
  screen.getByRole("group", { name: "Math keypad" });
});

test("a control's name holds the words on it", () => {
  render(
    <Select aria-label="Learner" value="b">
      <option value="a">Avery</option>
      <option value="b">Morgan</option>
    </Select>,
  );
  screen.getByRole("button", { name: "Learner Morgan" });
  cleanup();
  let steps = 0;
  for (let i = 0; i < 40 && !steps; i++) {
    const p = generateProblem("compose-flat-shape", `spoken-${i}`).public;
    if (p.response.kind !== "shape-composer" || p.response.stages.length < 2)
      continue;
    steps = p.response.stages.length;
    render(
      <PracticeWorkspace
        {...workspace("compose-flat-shape").props}
        problem={p}
      />,
    );
    screen.getByRole("button", { name: "Step 1: Make a shape" });
    screen.getByRole("button", { name: "Step 2: Use it as one piece" });
  }
  expect(steps).toBe(2);
});

test("an unfilled choice in worked steps is named by the words it shows", () => {
  let found = 0;
  for (const t of templates) {
    const p = generateProblem(t.id, "spoken-0").public;
    if (p.response.kind !== "structured-work" || !p.response.banks.length)
      continue;
    const { container } = render(
      <PracticeWorkspace {...workspace(t.id).props} problem={p} />,
    );
    for (const button of container.querySelectorAll(".work-choice")) {
      found++;
      const shown = button.querySelector("[data-shown]")!.textContent!;
      expect(button.getAttribute("aria-label")).toContain(shown);
    }
    cleanup();
    if (found) break;
  }
  expect(found).toBeGreaterThan(0);
});

test("a press outside the calculator closes it on release, and can be taken back", () => {
  const close = vi.fn();
  render(
    <>
      <button>Outside</button>
      <Calculator close={close} use={() => {}} />
    </>,
  );
  const outside = screen.getByRole("button", { name: "Outside" });
  const at = (x: number, y: number) => ({ clientX: x, clientY: y, button: 0 });
  fireEvent.pointerDown(outside, at(10, 10));
  expect(close).not.toHaveBeenCalled();
  fireEvent.pointerUp(outside, at(200, 10));
  expect(close).not.toHaveBeenCalled();
  fireEvent.pointerDown(outside, at(10, 10));
  fireEvent.pointerCancel(outside);
  fireEvent.pointerUp(outside, at(10, 10));
  expect(close).not.toHaveBeenCalled();
  fireEvent.pointerDown(outside, at(10, 10));
  fireEvent.pointerUp(outside, at(12, 10));
  expect(close).toHaveBeenCalledWith("pointer");
});
