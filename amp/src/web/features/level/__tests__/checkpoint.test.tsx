import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { CheckpointProgress } from "../../../../learning/checkpoint-progress";
import { freeAllowance } from "../../../../learning/free-allowance";
import { track } from "../../../lib/analytics";
import { sheetOf, sheetState } from "../../../nav/sheet";
import { checkpointOptions } from "../api";
import {
  checkpointTitle,
  grownUpTitle,
  progressLines,
} from "../checkpoint-words";
import { CHECKPOINT_SHEET } from "../first-result";
import { CheckpointResult } from "../FirstResult";

vi.mock("../../../lib/analytics");
vi.mock("../../../lib/session", () => ({
  useSession: () => ({ accountId: "a1", token: "t" }),
}));
// Who is asked is the ask's own (features/ask, its tests); here, only where
// the checkpoint puts it.
vi.mock("../../ask/AskCard", () => ({
  AskCard: ({ moment, quiet }: { moment: string; quiet?: boolean }) => (
    <div data-ask={moment} data-quiet={quiet ? "" : undefined} />
  ),
}));

afterEach(cleanup);
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const progress = (
  over: Partial<CheckpointProgress> = {},
): CheckpointProgress => ({
  at: 30,
  since: 20,
  answered: 9,
  independent: 6,
  rises: [],
  learned: [],
  practiced: [
    { id: "a", title: "Adding fractions" },
    { id: "b", title: "Angles" },
  ],
  ...over,
});
const rise = { area: "geometry", title: "Geometry", from: 4.6, to: 5.2 };

test("what moved, in at most two lines: a rise first, with grades for an adult only", () => {
  const moved = progress({
    rises: [rise],
    learned: [{ id: "t", title: "Area of triangles" }],
  });
  expect(progressLines(moved, { kind: "own" })).toEqual([
    // Within one grade: no grades to name.
    "You moved up in Geometry.",
    "You learned Area of triangles without help.",
  ]);
  expect(
    progressLines(progress({ rises: [{ ...rise, from: 4.4 }] }), {
      kind: "grown-up",
      name: "Pip",
    })[0],
  ).toBe("Pip moved up in Geometry: Grade 4 to Grade 5.");
  const child = progressLines(progress({ rises: [{ ...rise, from: 4.4 }] }), {
    kind: "child",
  });
  expect(child[0]).toBe("You moved up in Geometry.");
  expect(child.join(" ")).not.toMatch(/\bGr(ade)? ?\d|\bK\b/);
});

test("nothing moved: the answers right without help when most were, else what was practiced, never a judgment", () => {
  expect(progressLines(progress(), { kind: "own" })).toEqual([
    "You got 6 of the last 9 right without help.",
    "You practiced Adding fractions and Angles.",
  ]);
  expect(progressLines(progress(), { kind: "child" })[0]).toBe(
    "You got 6 of the last 9 right without help.",
  );
  // Fewer than half right: not said.
  expect(progressLines(progress({ independent: 2 }), { kind: "own" })).toEqual([
    "You practiced Adding fractions and Angles.",
  ]);
  // Nothing the title doesn't already say: no line at all, for any reader.
  const still = progress({ independent: 0, answered: 0, practiced: [] });
  for (const reader of [
    { kind: "own" },
    { kind: "child" },
    { kind: "grown-up", name: "Pip" },
  ] as const)
    expect(progressLines(still, reader)).toEqual([]);
  expect(checkpointTitle(30)).toBe("30 problems done.");
  expect(grownUpTitle("Pip")).toBe("Pip’s math so far");
});

const session = { accountId: "a1", token: "t" };

async function mount(
  viewer: "adult" | "child",
  at: 20 | 30 | 90,
  used: number,
  made: number,
  data = progress({ at, since: at === 20 ? 8 : at - 10 }),
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(checkpointOptions(session, "l1", at).queryKey, data);
  const history = createMemoryHistory({ initialEntries: ["/practice"] });
  history.replace("/practice", sheetState(CHECKPOINT_SHEET) as never);
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <CheckpointResult
          learner={{ id: "l1", name: "Pip" }}
          viewer={viewer}
          at={at}
          allowance={freeAllowance(used, made)}
          workbook={freeAllowance(used, made).workbooks.available > 0}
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

test("an adult at 20: their lines, a workbook from these answers, the quiet ask, and Keep practicing", async () => {
  const history = await mount("adult", 20, 20, 1);
  expect(screen.getByText("20 problems done.")).toBeTruthy();
  expect(
    screen.getByText("You got 6 of the last 9 right without help."),
  ).toBeTruthy();
  expect(screen.getByText("A workbook from these answers")).toBeTruthy();
  const ask = document.querySelector("[data-ask]");
  expect(ask?.getAttribute("data-ask")).toBe("20");
  expect(ask?.hasAttribute("data-quiet")).toBe(true);
  // No level rows: a checkpoint stays compact.
  expect(document.querySelectorAll("[data-area]")).toHaveLength(0);
  expect(
    document.querySelector("[data-show-grown-up], [data-send-link]"),
  ).toBeNull();
  await act(async () => screen.getByText("Keep practicing").click());
  expect(sheetOf(history.location.state)).toBeNull();
  expect(track).toHaveBeenCalledWith("checkpoint_keep_going", {
    at: 20,
    for: "adult",
  });
});

test("at 30 the free workbooks left; at 90, all five made, nothing", async () => {
  await mount("adult", 30, 30, 2);
  expect(screen.getByText("3 free workbooks left to print.")).toBeTruthy();
  expect(screen.queryByText("A workbook from these answers")).toBeNull();
  cleanup();
  await mount("adult", 90, 90, 5);
  expect(screen.queryByText(/workbook/i)).toBeNull();
});

test("a child's checkpoint: no grade, no workbook, no ask, no price; one action beside Keep practicing", async () => {
  await mount(
    "child",
    30,
    30,
    1,
    progress({ rises: [{ ...rise, from: 4.4 }] }),
  );
  expect(screen.getByText("30 problems done.")).toBeTruthy();
  expect(screen.getByText("You moved up in Geometry.")).toBeTruthy();
  expect(document.body.textContent).not.toMatch(/\bGr(ade)? ?\d|\bK\b|\$/);
  expect(document.querySelector("[data-ask], [data-send-link]")).toBeNull();
  expect(screen.queryByText(/workbook/i)).toBeNull();
  const actions = [
    ...document.querySelectorAll("[data-checkpoint] button"),
  ].map((button) => button.textContent);
  expect(actions).toEqual(["Keep practicing", "Show a grown-up"]);
  await act(async () => screen.getByText("Show a grown-up").click());
  expect(screen.getByText("Pip’s math so far")).toBeTruthy();
  expect(
    screen.getByText("Pip moved up in Geometry: Grade 4 to Grade 5."),
  ).toBeTruthy();
  expect(document.querySelector("input, textarea")).toBeNull();
  expect(track).toHaveBeenCalledWith("show_grown_up", { at: 30 });
});

/** A window where nothing moved: every answer skipped. */
const still = (at: 20 | 30 | 90) =>
  progress({
    at,
    since: at === 20 ? 8 : at - 10,
    answered: 0,
    independent: 0,
    practiced: [],
  });

test("nothing moved: an adult's checkpoint is the title, the workbook and the offer, and no line under the title", async () => {
  await mount("adult", 20, 20, 1, still(20));
  expect(screen.getByText("20 problems done.")).toBeTruthy();
  expect(screen.getByText("A workbook from these answers")).toBeTruthy();
  expect(document.querySelector("[data-ask]")).toBeTruthy();
  expect(screen.queryByText(/more problems done/)).toBeNull();
  // No list at all, so the sheet's spacing holds no empty row.
  expect(document.querySelector("[data-progress-lines]")).toBeNull();
});

test("nothing moved: a child's checkpoint, and the grown-up view from it, say no line", async () => {
  await mount("child", 30, 30, 1, still(30));
  expect(screen.getByText("30 problems done.")).toBeTruthy();
  expect(screen.queryByText(/more problems done/)).toBeNull();
  expect(document.querySelector("[data-progress-lines]")).toBeNull();
  await act(async () => screen.getByText("Show a grown-up").click());
  expect(screen.getByText("Pip’s math so far")).toBeTruthy();
  expect(screen.queryByText(/more problems done/)).toBeNull();
  expect(document.querySelector("[data-progress-lines]")).toBeNull();
});
