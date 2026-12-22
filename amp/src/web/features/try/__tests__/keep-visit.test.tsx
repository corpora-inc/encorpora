import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { queryClient } from "../../../lib/query";
import { openProblem } from "../../practice/open-problem";
import { KeepVisit } from "../KeepVisit";
import { heldVisit, holdVisit } from "../visit-store";

const state = vi.hoisted(() => ({
  bodies: [] as { visit: { next?: string } }[],
  open: () => {},
  /** A server from before `next`: its refusal of a request that has it. */
  before: false,
}));
vi.mock("../../../lib/session", async (original) => ({
  ...(await original<object>()),
  useSession: () => ({ token: "t", accountId: "amp|new" }),
}));
vi.mock("../../../lib/query", async (original) => ({
  ...(await original<object>()),
  refreshMe: async () => {},
  invalidateAccount: async () => {},
}));
vi.mock("../../../lib/api", async (original) => ({
  ...(await original<object>()),
  request: async (_path: string, _schema: unknown, ask: { body: never }) => {
    state.bodies.push(ask.body);
    const { visit } = ask.body as { visit: { next?: string } };
    if (state.before && visit.next)
      throw Object.assign(new Error(), {
        status: 400,
        code: "Invalid request",
        validationPaths: [["visit"]],
      });
    return { learnerId: "pip", home: null, answered: 1, next: "problem-9" };
  },
}));
// Opening practice takes a while: a grant, then its screen.
vi.mock("../../onboarding/setup/FamilySetup", () => ({
  familyToday: () => "/",
  usePracticeHere: () => () =>
    new Promise<void>((resolve) => (state.open = resolve)),
}));

beforeEach(() => {
  state.bodies = [];
  state.before = false;
  localStorage.clear();
  sessionStorage.clear();
  holdVisit({
    start: "3-5",
    nonce: `n.${Math.floor(Date.now() / 1000).toString(36)}`,
    entries: [{ problem: "p", digest: "d", record: "{}", mac: "m" }],
    open: null,
    next: "sealed-next",
  });
});
afterEach(() => {
  cleanup();
  queryClient.clear();
});

async function keep() {
  const root = createRootRoute({ component: KeepVisit });
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({ getParentRoute: () => root, path: "/" }),
    ]),
    history: createMemoryHistory(),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole("radio", { name: "A child" }));
  fireEvent.click(screen.getByRole("button", { name: "Birth year" }));
  fireEvent.click(
    await screen.findByRole("option", {
      name: String(new Date().getFullYear() - 9),
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Keep these answers" }));
  await vi.waitFor(() => expect(heldVisit()).toBeNull());
  await act(async () => {});
}

test("practice opens on the problem the result named", async () => {
  await keep();
  expect(state.bodies[0]!.visit.next).toBe("sealed-next");
  expect(openProblem("pip")).toBe("problem-9");
});

test("kept, the screen stays busy until practice opens", async () => {
  await keep();
  const button = screen.getByRole("button", { name: "Keep these answers" });
  expect(button.getAttribute("aria-busy")).toBe("true");
  expect(button).toHaveProperty("disabled", true);
  expect(
    screen.getByRole("button", { name: "Start without these answers" }),
  ).toHaveProperty("disabled", true);
});

test("starting without them is an action of the step, beside keeping them", async () => {
  await keep();
  expect(
    screen.getByRole("button", { name: "Start without these answers" })
      .parentElement,
  ).toBe(
    screen.getByRole("button", { name: "Keep these answers" }).parentElement,
  );
});

test("a server from before the named problem keeps the answers without it", async () => {
  state.before = true;
  await keep();
  expect(state.bodies.map(({ visit }) => visit.next)).toEqual([
    "sealed-next",
    undefined,
  ]);
  expect(heldVisit()).toBeNull();
});
