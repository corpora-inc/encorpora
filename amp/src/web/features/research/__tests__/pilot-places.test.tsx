// @vitest-environment jsdom
/**
 * The study's places on `/research/pilot` (docs/research-join.md, "Places"
 * and "Keeping a place"): how a place is kept is said with what taking part
 * means, after the application; and when the choice is sent with every
 * place taken, the card says so once, with the way to the account's own
 * AMP as its one action, and the application stays in the browser.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { SignedInMe } from "../../../../account/contracts";
import {
  researchConsent,
  type JoinApplication,
} from "../../../../research/join-terms";
import { pilotPage } from "../../../../research/report";
import type { AuthSession } from "../../../auth";
import { meOptions, queryClient, sessionOptions } from "../../../lib/query";
import { heldApplication, holdApplication } from "../join-draft";
import { PilotScreen } from "../PilotScreen";

const server = vi.hoisted(() => ({
  joins: [] as { consent: { version: string } }[],
  answer: {} as object,
}));
vi.mock("../../../lib/api", async (actual) => ({
  ...(await actual<typeof import("../../../lib/api")>()),
  request: vi.fn(
    async (path: string, _schema: unknown, options?: { body?: unknown }) => {
      if (path === "/research/join") {
        server.joins.push(options?.body as (typeof server.joins)[number]);
        return server.answer;
      }
      if (path === "/me") return { signedIn: true };
      throw new Error(`Not asked in this test: ${path}`);
    },
  ),
}));
vi.mock("../../../lib/analytics", () => ({
  track: vi.fn(),
  trackOnce: vi.fn(),
  landingProps: () => ({}),
}));
vi.mock("../destination", () => ({
  joinedDestination: vi.fn(async () => "/start/parent"),
}));
vi.mock("../../home/destination", () => ({
  homeDestination: vi.fn(async () => "/family/home/today"),
}));

const application: JoinApplication = {
  role: "parent",
  learners: 2,
  bands: ["3-5"],
  setting: "home",
  place: "GA",
  tests: [],
};
const session: AuthSession = { accountId: "amp|parent", token: "t" };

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
async function open(signedIn: boolean) {
  queryClient.setQueryData(sessionOptions.queryKey, signedIn ? session : null);
  if (signedIn)
    queryClient.setQueryData(meOptions(session).queryKey, {
      signedIn: true,
    } as SignedInMe);
  router = makeRouter();
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await act(() => router.load());
}
const card = () => document.querySelector<HTMLElement>("[data-join-step]")!;

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  localStorage.clear();
  server.joins = [];
});
afterEach(() => {
  cleanup();
  queryClient.clear();
});

test("how a place is kept is said once, after what you receive and provide", async () => {
  await open(false);
  const main = document.body;
  const headings = [...main.querySelectorAll("h2, h3")].map(
    (node) => node.textContent,
  );
  expect(headings).toEqual([
    pilotPage.form.heading,
    pilotPage.exchange.heading,
    pilotPage.exchange.receive.label,
    pilotPage.exchange.provide.label,
    pilotPage.places.heading,
  ]);
  for (const words of pilotPage.places.paragraphs)
    expect(main.textContent!.split(words).length - 1, words).toBe(1);
  // Outside the card: the application is not made longer by it.
  expect(card().textContent).not.toContain(pilotPage.places.paragraphs[0]);
});

test("with every place taken the card says so, with the way to the account's AMP as its one action", async () => {
  holdApplication(application);
  server.answer = { study: "rr3", full: true, places: 1000 };
  await open(true);
  expect(card().dataset.joinStep).toBe("agree");
  // The words in force, the new paragraph among them, then the box.
  expect(card().textContent).toContain(
    "Free study access lasts while someone on the account, or in an educator’s class, practices at least once every 30 days. We write before access lapses. Sharing continues until you stop it.",
  );
  fireEvent.click(
    screen.getByRole("checkbox", { name: researchConsent.agree }),
  );
  fireEvent.click(screen.getByRole("button", { name: researchConsent.action }));
  await waitFor(() => expect(card().dataset.joinStep).toBe("full"));
  expect(server.joins).toHaveLength(1);
  expect(server.joins[0]!.consent.version).toBe(researchConsent.version);

  expect(card().querySelector("h2")!.textContent).toBe(
    "All 1,000 places are taken.",
  );
  expect(card().querySelector("p")!.textContent).toBe(
    "We’ll write when a place opens.",
  );
  // The answer has the focus and is brought to the top of the screen: the
  // choice's card was taller, and its button was at its foot.
  expect(document.activeElement).toBe(card().querySelector("[data-join-full]"));
  expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts.at(-1)).toBe(
    card(),
  );
  // One action, no failure line, no second button.
  expect(card().querySelector("[role=alert]")).toBeNull();
  const buttons = [...card().querySelectorAll("button")];
  expect(buttons.map((button) => button.textContent)).toEqual(["Open AMP"]);
  // The application waits in this browser for another day.
  expect(heldApplication()).toEqual(application);

  // To the account's own AMP, where `/` would take it.
  fireEvent.click(buttons[0]!);
  await waitFor(() =>
    expect(router.state.location.pathname).toBe("/family/home/today"),
  );
});

test("with a place free the page goes on as before", async () => {
  holdApplication(application);
  server.answer = {
    study: "rr3",
    sharing: true,
    since: new Date(0).toISOString(),
    stoppedAt: null,
    access: true,
  };
  await open(true);
  fireEvent.click(
    screen.getByRole("checkbox", { name: researchConsent.agree }),
  );
  fireEvent.click(screen.getByRole("button", { name: researchConsent.action }));
  await waitFor(() =>
    expect(router.state.location.pathname).toBe("/start/parent"),
  );
  expect(document.querySelector("[data-join-full]")).toBeNull();
  expect(heldApplication()).toBeNull();
});
