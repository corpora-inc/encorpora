import { QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { qk } from "../../../lib/keys";
import { meKey, queryClient, sessionOptions } from "../../../lib/query";
import { PayScreen } from "../screens";
import { usePayStore } from "../store";

/*
 * The card tab's plan: the additional child's price belongs to buying for a
 * child. An adult paying for their own practice ("For your own practice")
 * sees their plan alone; a parent paying for a child sees what each
 * additional child costs.
 */

const SESSION = { accountId: "amp|dana", token: "t" };
const offer = (amountMinor: number, interval: "year" | "month", tier: string) => ({
  id: `${tier}-${interval}`.padEnd(64, "x"),
  mode: "test",
  currency: "USD",
  amountMinor,
  formattedAmount: `$${amountMinor / 100}`,
  interval,
  learnerCount: 1,
  tier,
});
const learner = (id: string, name: string, adult: boolean) => ({
  id,
  name,
  adult,
  deletedAt: null,
  access: [],
  stripeLinked: false,
  hasAccess: false,
  freeAllowance: {
    problems: { total: 100, used: 100, remaining: 0 },
    workbooks: { total: 5, earned: 5, made: 5, available: 0, nextAt: null },
  },
});

function seed() {
  queryClient.setQueryData(sessionOptions.queryKey, () => SESSION);
  queryClient.setQueryData(meKey(SESSION.accountId), {
    signedIn: true,
    account: {
      id: SESSION.accountId,
      kind: "provider",
      email: "dana@example.test",
      emailVerified: true,
    },
    consent: { status: "active" },
    learners: [],
    fundedProgram: null,
    family: {
      consent: { status: "active" },
      learners: [learner("you", "Dana", true), learner("pip", "Pip", false)],
    },
  });
  queryClient.setQueryData(qk.fundingOffers(), { offers: [] });
  queryClient.setQueryData(qk.account(SESSION.accountId, "billing", "offer"), {
    available: true,
    offer: offer(12_345, "year", "full"),
    offers: [offer(12_345, "year", "full"), offer(1_234, "month", "full")],
    extraOffers: [offer(8_000, "year", "extra"), offer(800, "month", "extra")],
  });
  for (const id of ["you", "pip"])
    queryClient.setQueryData(
      qk.account(SESSION.accountId, "billing", "status", id),
      { learnerId: id, phase: "ready", tier: "full" },
    );
}

beforeEach(() => {
  sessionStorage.clear();
  usePayStore.setState({ accounts: {} });
  // Nothing else is read here: every other request stays waiting.
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>(() => {})),
  );
  seed();
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
});

function open(path: string) {
  const root = createRootRoute();
  const page = createRoute({
    getParentRoute: () => root,
    path: "$",
    component: PayScreen,
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider
        router={createRouter({
          routeTree: root.addChildren([page]),
          history: createMemoryHistory({ initialEntries: [path] }),
        })}
      />
    </QueryClientProvider>,
  );
}

test("an adult paying for their own practice sees no additional child's price", async () => {
  open("/account/pay/you");
  await screen.findByRole("radio", { name: /Annual/ });
  expect(screen.getByText(/^For your own practice/)).toBeTruthy();
  expect(document.querySelector("[data-additional-child]")).toBeNull();
  expect(screen.queryByText(/Each additional child/)).toBeNull();
});

test("a parent paying for a child sees what each additional child costs", async () => {
  open("/family/f1/kids/pip/pay");
  await screen.findByRole("radio", { name: /Annual/ });
  expect(screen.getByText(/^For Pip/)).toBeTruthy();
  expect(
    document
      .querySelector("[data-additional-child]")
      ?.textContent?.replaceAll(" ", " "),
  ).toBe("Each additional child: $80 a year");
});
