import { QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  useLocation,
} from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { queryClient, sessionOptions } from "../../../lib/query";
import { CardDone, type CardOutcome } from "../CardDone";
import { payState, usePayStore } from "../store";

/* Paying's Done puts the person back where paying started (the practice
   the pause was on), not on the screen the overlay was drawn over; with no
   record of where it started, it closes to that screen. */

const SESSION = { accountId: "amp|adult", token: "t" };
const LEARNER = { id: "own", name: "Avery", adult: true } as never;

afterEach(() => {
  cleanup();
  queryClient.clear();
  usePayStore.setState({ accounts: {} });
  outcome = { state: "active" };
  vi.useRealTimers();
});

let outcome: CardOutcome = { state: "active" };

/** The overlay at its address; anywhere else, the screen behind. */
function Screen() {
  const pathname = useLocation({ select: (location) => location.pathname });
  return pathname.includes("/pay/") ? (
    <CardDone
      learner={LEARNER}
      outcome={outcome}
      retry={() => undefined}
    />
  ) : (
    <p>{pathname}</p>
  );
}

function mount() {
  queryClient.setQueryData(sessionOptions.queryKey, () => SESSION);
  const root = createRootRoute();
  const screen_ = createRoute({
    getParentRoute: () => root,
    path: "$",
    component: Screen,
  });
  const router = createRouter({
    routeTree: root.addChildren([screen_]),
    history: createMemoryHistory({
      initialEntries: ["/account", "/account/pay/own/done"],
    }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

test("Done returns to the practice paying started from, and names nothing elsewhere", async () => {
  usePayStore.getState().open(SESSION.accountId, {
    learnerId: "own",
    returnTo: "/practice/own",
  });
  const router = mount();
  fireEvent.click(await screen.findByRole("button", { name: "Done" }));
  await expect.poll(() => router.state.location.pathname).toBe("/practice/own");
  expect(payState(SESSION.accountId).opener).toMatchObject({
    returnTo: "/practice/own",
    stage: "naming",
  });
});

test("with nothing recorded, Done closes to the screen behind", async () => {
  const router = mount();
  fireEvent.click(await screen.findByRole("button", { name: "Done" }));
  await expect.poll(() => router.state.location.pathname).toBe("/account");
});

const shown = () =>
  [...document.querySelectorAll("p")]
    .filter((line) => !line.closest('[aria-hidden="true"]'))
    .map((line) => line.textContent)
    .join(" ");

test("a slow confirmation says so, says not to pay again, and can always be closed", async () => {
  outcome = { state: "confirming", then: "starts", since: Date.now() };
  const router = mount();
  await screen.findByText(/usually takes a few seconds/);
  expect(shown()).toMatch(/usually takes a few seconds/);
  expect(shown()).not.toMatch(/longer than usual/);
  // Nothing on it is dead while it waits.
  for (const button of screen.getAllByRole("button"))
    expect(button).toHaveProperty("disabled", false);
  cleanup();
  // Half a minute after Stripe sent the parent back, a reload included.
  outcome = { state: "confirming", then: "starts", since: Date.now() - 31_000 };
  mount();
  await screen.findByText(/longer than usual/);
  expect(shown()).toMatch(
    /longer than usual\. Don’t pay again\. You can close this: your plan starts by itself/,
  );
  expect(shown()).not.toMatch(/few seconds/);
  expect(shown()).not.toMatch(/receipt/i);
  void router;
});

test("the words change by themselves when the wait turns slow, and Close leaves", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  outcome = { state: "confirming", then: "open-again" };
  const router = mount();
  await screen.findByText(/usually takes a few seconds/);
  await act(() => vi.advanceTimersByTimeAsync(31_000));
  expect(shown()).toMatch(/open Plans to start your plan/);
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  await expect.poll(() => router.state.location.pathname).toBe("/account");
});
