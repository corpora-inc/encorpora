// @vitest-environment jsdom
/**
 * "Do you teach math, too?" (docs/research-join.md): asked of a parent and an
 * adult learner only while `VITE_AMP_STUDY_TEACHES` is `1`. With it off, the
 * default, the page, its first paint and what is sent have no trace of it.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { JoinApplication } from "../../../../research/join-terms";
import { track } from "../../../lib/analytics";
import { qk } from "../../../lib/keys";
import { prerender, type PrerenderData } from "../../../prerender";
import { heldApplication, holdApplication } from "../join-draft";
import { PilotScreen } from "../PilotScreen";

vi.mock("../../../lib/analytics", async (original) => ({
  ...(await original<object>()),
  track: vi.fn(),
  trackOnce: vi.fn(),
}));

const QUESTION = "Do you teach math, too?";
const parentAnswers: JoinApplication = {
  role: "parent",
  learners: 3,
  bands: ["3-5"],
  setting: "home",
  place: "AZ",
  tests: [],
};
const adultAnswers: JoinApplication = {
  role: "learner",
  age: "adult",
  learners: 1,
  bands: [],
  setting: "home",
  place: "AZ",
  tests: [],
};

async function open() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(qk.session(), null);
  const root = createRootRoute();
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({
        getParentRoute: () => root,
        path: "$",
        component: PilotScreen,
      }),
    ]),
    history: createMemoryHistory({ initialEntries: ["/research/pilot"] }),
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await act(() => router.load());
  return document.querySelector<HTMLElement>("[data-join-step=apply]")!;
}
/** The question as it can be answered now: not in a folded part. */
const question = (card: HTMLElement) => {
  const group = card.querySelector(
    `[role=radiogroup][aria-label="${QUESTION}"]`,
  );
  return group && !group.closest("[inert]") ? group : null;
};
function choose(card: HTMLElement, group: string, option: string) {
  fireEvent.click(
    [
      ...card.querySelectorAll<HTMLElement>(
        `[role=radiogroup][aria-label="${group}"] [role=radio]`,
      ),
    ].find((node) => node.textContent === option)!,
  );
}
/** Continue: the application then held is what joining sends. */
async function send(card: HTMLElement) {
  fireEvent.click(card.querySelector("button[type=submit]")!);
  await act(() => new Promise((done) => setTimeout(done, 0)));
  return heldApplication();
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.mocked(track).mockClear();
});

test("off, the default: not on the page, in its first paint or in what is sent", async () => {
  expect(await prerender("/research/pilot", {} as PrerenderData)).not.toContain(
    "teach math",
  );
  holdApplication(parentAnswers);
  const card = await open();
  for (const role of ["Parent", "Educator", "Learner"]) {
    choose(card, "I am", role);
    expect(card.innerHTML).not.toContain("teach math");
  }
  choose(card, "I am", "Parent");
  expect(await send(card)).toEqual(parentAnswers);
});

test("off, an answer held from when it was on is not sent", async () => {
  holdApplication({ ...parentAnswers, teaches: true });
  expect(heldApplication()).toEqual(parentAnswers);
});

test("on: a parent is asked after where they learn math, before the state", async () => {
  vi.stubEnv("VITE_AMP_STUDY_TEACHES", "1");
  const card = await open();
  expect(question(card)).toBeNull();
  choose(card, "I am", "Parent");
  const names = [
    ...card.querySelectorAll("[role=radiogroup], button[aria-haspopup]"),
  ].map((node) => node.getAttribute("aria-label"));
  expect(names.slice(names.indexOf("Where they learn math"))).toEqual([
    "Where they learn math",
    QUESTION,
    "State",
  ]);
  expect(
    [...question(card)!.querySelectorAll("[role=radio]")].map(
      (node) => node.textContent,
    ),
  ).toEqual(["Yes", "No"]);
});

test("on: never asked of an educator, or of a learner until they are 18 or older", async () => {
  vi.stubEnv("VITE_AMP_STUDY_TEACHES", "1");
  const card = await open();
  choose(card, "I am", "Educator");
  expect(question(card)).toBeNull();
  choose(card, "I am", "Learner");
  expect(question(card)).toBeNull();
  for (const age of ["Under 13", "13–17"]) {
    choose(card, "Your age", age);
    expect(question(card)).toBeNull();
  }
  choose(card, "Your age", "18+");
  expect(question(card)).not.toBeNull();
});

test("on: unanswered never blocks Continue and is sent as nothing, not No", async () => {
  vi.stubEnv("VITE_AMP_STUDY_TEACHES", "1");
  holdApplication(parentAnswers);
  const card = await open();
  expect(
    card.querySelector("button[type=submit]")!.hasAttribute("data-waiting"),
  ).toBe(false);
  expect(await send(card)).toEqual(parentAnswers);
});

test.each([
  ["Yes", true],
  ["No", false],
] as const)(
  "on: %s goes with the application, the role unchanged",
  async (answer, teaches) => {
    vi.stubEnv("VITE_AMP_STUDY_TEACHES", "1");
    holdApplication(adultAnswers);
    const card = await open();
    choose(card, QUESTION, answer);
    expect(await send(card)).toEqual({ ...adultAnswers, teaches });
    // The funnel never carries it.
    expect(JSON.stringify(vi.mocked(track).mock.calls)).not.toContain("teach");
  },
);

test("on: changing to Educator leaves the answer out", async () => {
  vi.stubEnv("VITE_AMP_STUDY_TEACHES", "1");
  holdApplication(parentAnswers);
  const card = await open();
  choose(card, QUESTION, "Yes");
  choose(card, "I am", "Educator");
  expect(await send(card)).toEqual({ ...parentAnswers, role: "educator" });
});
