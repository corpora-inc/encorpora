// @vitest-environment jsdom
/**
 * The study's application asks one thing at a time (docs/research-join.md,
 * "The page"): until "I am" is answered it is the only question; then the
 * questions that answer needs, in that role's words, appear under it. A
 * learner gives their age next, and only an adult learner is asked more.
 * Answers outlive a change of role, every `research_join` event fires as
 * before, and Continue waits faintly until it can be used.
 *
 * A question not asked yet is in the markup, closed and inert (ui/Reveal),
 * so here "asked" means outside any inert subtree.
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
import { holdApplication } from "../join-draft";
import { PilotScreen } from "../PilotScreen";

vi.mock("../../../lib/analytics", () => ({ track: vi.fn() }));

let router: ReturnType<typeof makeRouter>;
function makeRouter() {
  const root = createRootRoute();
  const page = createRoute({
    getParentRoute: () => root,
    path: "$",
    component: PilotScreen,
  });
  return createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ["/research/pilot"] }),
  });
}

/** The page as a signed-out visitor sees it. */
async function open() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(qk.session(), null);
  router = makeRouter();
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await act(() => router.load());
  return document.querySelector<HTMLElement>("[data-join-step=apply]")!;
}

const live = (node: Element) => !node.closest("[inert]");

/** The questions asked, in the order they are read: each control's name. */
function asked(card: HTMLElement) {
  return [
    ...card.querySelectorAll<HTMLElement>(
      "[role=radiogroup], [role=group], input, button[aria-haspopup=listbox], button[type=submit]",
    ),
  ]
    .filter(live)
    .map((node) =>
      node.matches("input")
        ? document.getElementById(node.getAttribute("aria-labelledby")!)!
            .textContent
        : node.matches("[type=submit]")
          ? node.textContent
          : node.getAttribute("aria-label"),
    );
}

function choose(card: HTMLElement, group: string, option: string) {
  const radio = [
    ...card.querySelectorAll<HTMLElement>(
      `[role=radiogroup][aria-label="${group}"] [role=radio]`,
    ),
  ].find((node) => node.textContent === option)!;
  fireEvent.click(radio);
}
const continueButton = (card: HTMLElement) =>
  card.querySelector<HTMLButtonElement>("button[type=submit]")!;
const steps = () =>
  vi
    .mocked(track)
    .mock.calls.filter(([event]) => event === "research_join")
    .map(([, props]) => (props as { step: string }).step);

const parentAnswers: JoinApplication = {
  role: "parent",
  learners: 3,
  bands: ["3-5"],
  setting: "home",
  place: "AZ",
  tests: ["map"],
  source: "A friend",
};

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.mocked(track).mockClear();
});

test("before any answer, I am is the only question and nothing can be sent", async () => {
  const card = await open();
  expect(asked(card)).toEqual(["I am"]);
  expect(steps()).toEqual([]);
});

test("a parent is asked about their children, in a parent's words", async () => {
  const card = await open();
  choose(card, "I am", "Parent");
  expect(asked(card)).toEqual([
    "I am",
    "How many children",
    "Grades",
    "Where they learn math",
    "State",
    "Math tests they already take",
    "How you heard about the study (optional)",
    "Continue",
  ]);
});

test("an educator is asked about their students", async () => {
  const card = await open();
  choose(card, "I am", "Educator");
  expect(asked(card)).toEqual([
    "I am",
    "How many students",
    "Grades",
    "Where they learn math",
    "State",
    "Math tests they already take",
    "How you heard about the study (optional)",
    "Continue",
  ]);
});

test("a learner gives their age first; only an adult is asked more", async () => {
  const card = await open();
  choose(card, "I am", "Learner");
  expect(asked(card)).toEqual(["I am", "Your age"]);

  choose(card, "Your age", "13–17");
  expect(asked(card)).toEqual(["I am", "Your age"]);
  expect(card.querySelector("[data-join-minor]")?.textContent).toMatch(
    /a parent or guardian applies for you/,
  );

  choose(card, "Your age", "18+");
  expect(card.querySelector("[data-join-minor]")).toBeNull();
  expect(asked(card)).toEqual([
    "I am",
    "Your age",
    "Where you learn math",
    "State",
    "Math tests you already take",
    "How you heard about the study (optional)",
    "Continue",
  ]);
  expect(steps()).toEqual(["start", "ask-parent"]);
});

test("changing I am keeps every answer that still applies", async () => {
  holdApplication(parentAnswers);
  const card = await open();
  const count = () =>
    card.querySelector<HTMLInputElement>("input[inputmode=numeric]")!;
  const grade = () =>
    [
      ...card.querySelectorAll<HTMLElement>(
        "[role=group][aria-label=Grades] button",
      ),
    ].find((node) => node.textContent?.includes("3–5"))!;
  const picked = (name: string) =>
    card
      .querySelector(`button[aria-haspopup=listbox][aria-label="${name}"]`)!
      .getAttribute("data-value");
  expect(count().value).toBe("3");

  choose(card, "I am", "Learner");
  expect(live(count())).toBe(false);
  choose(card, "Your age", "18+");
  expect(picked("Where you learn math")).toBe("home");
  expect(picked("State")).toBe("AZ");
  const source = card.querySelector<HTMLInputElement>(
    "input[maxlength='300']",
  )!;
  expect(source.value).toBe("A friend");

  choose(card, "I am", "Educator");
  expect(live(count())).toBe(true);
  expect(count().value).toBe("3");
  expect(grade().getAttribute("aria-pressed")).toBe("true");
  expect(picked("Where they learn math")).toBe("home");
  expect(picked("State")).toBe("AZ");
});

test("Continue waits until every required answer is in; asked early, it names what's missing", async () => {
  const card = await open();
  choose(card, "I am", "Parent");
  expect(continueButton(card).hasAttribute("data-waiting")).toBe(true);
  fireEvent.click(continueButton(card));
  // Each missing answer's own message line: a field's (aria-live) or a
  // group's (role=alert).
  const missing = [...card.querySelectorAll("[role=alert], [aria-live=polite]")]
    .filter((node) => live(node) && node.textContent)
    .map((node) => node.textContent);
  expect(missing).toEqual([
    "Enter a number, like 2.",
    "Choose at least one.",
    "Choose one.",
    "Choose one.",
  ]);
  // The first missing answer has the focus.
  await act(() => new Promise((done) => requestAnimationFrame(done)));
  expect(document.activeElement).toBe(
    card.querySelector("input[inputmode=numeric]"),
  );
  expect(steps()).toEqual(["start"]);
  expect(router.state.location.pathname).toBe("/research/pilot");
});

test("a whole application sends with the same events as before", async () => {
  holdApplication(parentAnswers);
  const card = await open();
  expect(asked(card)).toContain("Continue");
  expect(continueButton(card).hasAttribute("data-waiting")).toBe(false);
  choose(card, "I am", "Parent");
  fireEvent.click(continueButton(card));
  await act(() => new Promise((done) => setTimeout(done, 0)));
  expect(steps()).toEqual(["start", "apply"]);
  expect(router.state.location.pathname).toBe("/sign-up");
});
