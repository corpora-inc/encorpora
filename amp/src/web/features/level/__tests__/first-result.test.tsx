import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { learnerFrontierOptions } from "../../../lib/learning-view";
import { sheetOf, sheetState } from "../../../nav/sheet";
import {
  countingToFirstResult,
  FIRST_RESULT_ANSWERS,
  FIRST_RESULT_SHEET,
  firstResultDue,
  firstResultViewer,
} from "../first-result";
import { FirstResult } from "../FirstResult";
import { FindingLevel } from "../LevelDots";
import { ResultOfferSlot } from "../ResultOfferSlot";
import { track } from "../../../lib/analytics";

vi.mock("../../../lib/analytics");
vi.mock("../../../lib/session", () => ({
  useSession: () => ({ accountId: "a1", token: "t" }),
}));
// The ask decides for itself who is asked (features/ask, its own tests and
// scripts/verify-first-result-ui.ts); here, only where the slot puts it.
vi.mock("../../ask/AskCard", () => ({
  AskCard: ({ moment, learnerId }: { moment: string; learnerId?: string }) => (
    <div data-ask={moment} data-learner={learnerId} />
  ),
}));

afterEach(cleanup);
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

test("the result is eight answers, one constant shared with the server", () => {
  expect(FIRST_RESULT_ANSWERS).toBe(8);
  expect(countingToFirstResult(undefined)).toBe(true);
  expect(countingToFirstResult(7)).toBe(true);
  expect(countingToFirstResult(8)).toBe(false);
  expect([6, 7, 8, 9, 40].map(firstResultDue)).toEqual([
    false,
    false,
    true,
    false,
    false,
  ]);
});

test("an adult reads their own; a family's child theirs; a class's student and a profile none", () => {
  const base = { native: false, student: false, familyStudent: false };
  expect(firstResultViewer({ ...base, learner: { adult: true } })).toBe(
    "adult",
  );
  // A child practicing on a parent's device, handed or not.
  expect(firstResultViewer({ ...base, learner: {} })).toBe("child");
  // A family's child signed in on their own device.
  expect(
    firstResultViewer({
      ...base,
      student: true,
      familyStudent: true,
      learner: {},
    }),
  ).toBe("child");
  // A school class's student: their practice runs in class.
  expect(firstResultViewer({ ...base, student: true, learner: {} })).toBeNull();
  // An adult practicing as someone else.
  expect(
    firstResultViewer({ ...base, learner: { adult: true, simulation: true } }),
  ).toBeNull();
  expect(
    firstResultViewer({ ...base, native: true, learner: { adult: true } }),
  ).toBeNull();
  expect(firstResultViewer({ ...base, learner: null })).toBeNull();
});

test("the offer slot holds the first result's ask, about its learner", () => {
  const { container } = render(<ResultOfferSlot learnerId="l1" />);
  const ask = container.querySelector("[data-ask]");
  expect(ask?.getAttribute("data-ask")).toBe("first-result");
  expect(ask?.getAttribute("data-learner")).toBe("l1");
});

test("under an answer: a dot per answer, and a miss is never judged", () => {
  render(<FindingLevel answered={3} missed />);
  expect(screen.getByRole("img", { name: "3 of 8 answers" })).toBeTruthy();
  expect(screen.getByText("Every answer helps find your level")).toBeTruthy();
  expect(
    document.querySelectorAll("[data-level-dots] i[data-filled]"),
  ).toHaveLength(3);
  cleanup();
  render(<FindingLevel answered={8} missed={false} />);
  expect(screen.getByText("Finding your level")).toBeTruthy();
});

test("a visit's first answers are a warm-up, then they find the start", () => {
  const words = (answered: number, missed: boolean) => {
    cleanup();
    render(<FindingLevel answered={answered} missed={missed} warmUp />);
    return document.querySelector("[data-finding-level] span:last-child")
      ?.textContent;
  };
  expect(words(1, false)).toBe("Warm-up");
  expect(words(3, true)).toBe("Warm-up");
  expect(words(4, false)).toBe("Finding where practice starts");
  expect(words(6, true)).toBe("Every answer helps find the start");
  // A visit never says "level".
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8])
    for (const missed of [true, false])
      expect(words(n, missed)).not.toMatch(/level/i);
});

const session = { accountId: "a1", token: "t" };
const estimate = (level: number, answered: number) => ({
  level,
  sd: 0.9,
  answered,
  independent: answered,
  low: level - 1,
  high: level + 1,
});
const frontier = {
  expected: 5,
  overall: estimate(5, 8),
  strands: {
    operations: estimate(5, 3),
    fractions: estimate(4, 2),
    geometry: estimate(6, 2),
    data: estimate(5, 1),
  },
};

async function mount(viewer: "adult" | "child") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(learnerFrontierOptions(session, "l1").queryKey, frontier);
  const history = createMemoryHistory({ initialEntries: ["/practice"] });
  history.replace("/practice", sheetState(FIRST_RESULT_SHEET) as never);
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <FirstResult
          learner={{ id: "l1", name: "Kid" }}
          viewer={viewer}
          upNext="Adding fractions"
          workbook={false}
        />
      ),
    }),
    history,
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole("dialog");
  return history;
}

test("an adult's result: where they start by area, with grades, what's next, and Keep going", async () => {
  const history = await mount("adult");
  expect(screen.getByText("Here’s where you start.")).toBeTruthy();
  expect(
    screen.getByText("From 8 answers. It sharpens as you go."),
  ).toBeTruthy();
  expect(document.querySelectorAll("[data-area]")).toHaveLength(5);
  expect(
    screen.getByRole("img", {
      name: /^Number & operations: likely .*best guess/,
    }),
  ).toBeTruthy();
  expect(screen.getByText("Adding fractions")).toBeTruthy();
  expect(screen.queryByText("Show a grown-up")).toBeNull();
  expect(screen.queryByText("Tell a grown-up")).toBeNull();
  expect(document.querySelector('[data-ask="first-result"]')).toBeTruthy();
  await act(async () => screen.getByText("Keep going").click());
  expect(sheetOf(history.location.state)).toBeNull();
  expect(track).toHaveBeenCalledWith("first_result_keep_going", {
    for: "adult",
  });
});

test("a child's result names no grade and has one action beside Keep going: Show a grown-up", async () => {
  await mount("child");
  expect(screen.getByText("8 answers done.")).toBeTruthy();
  expect(screen.getByText("Your practice is set.")).toBeTruthy();
  expect(document.querySelectorAll("[data-area]")).toHaveLength(0);
  expect(document.body.textContent).not.toMatch(/\bGr(ade)? ?\d|\bK\b|\$/);
  expect(screen.getByText("Adding fractions")).toBeTruthy();
  // The child's own view has no place for an ask, nor a link to send.
  expect(document.querySelector("[data-ask], [data-send-link]")).toBeNull();
  const actions = [
    ...document.querySelectorAll("[data-first-result] button"),
  ].map((button) => button.textContent);
  expect(actions).toEqual(["Keep going", "Show a grown-up"]);
  await act(async () => screen.getByText("Show a grown-up").click());
  // The grown-up view (its own tests: grown-up-view.test.tsx).
  expect(screen.getByText("Kid’s math so far")).toBeTruthy();
  expect(document.querySelectorAll("[data-area]")).toHaveLength(5);
  expect(document.querySelector("input, textarea")).toBeNull();
  expect(track).toHaveBeenCalledWith("show_grown_up", {});
});
