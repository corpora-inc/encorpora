import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { track } from "../../../lib/analytics";
import { meKey, queryClient } from "../../../lib/query";
import { qk } from "../../../lib/keys";
import { PlansOverlay } from "../PlansOverlay";

vi.mock("../../../lib/analytics", () => ({ track: vi.fn() }));

/* Plans: every price is an offer's; a program the account pays with leads,
   with its own refund terms; the scholarship line only without one. */

const SESSION = { accountId: "amp|dana", token: "t" };
const offer = (
  interval: "year" | "month",
  amountMinor: number,
  tier?: "extra",
) => ({
  id: `${interval}${tier ?? ""}`.padEnd(64, "x"),
  mode: "live",
  currency: "USD",
  amountMinor,
  formattedAmount: "",
  interval,
  learnerCount: 1,
  ...(tier ? { tier } : {}),
});

function seed(program: null | "az-esa", tutor = false) {
  queryClient.setQueryData(["session"], SESSION);
  queryClient.setQueryData(meKey(SESSION.accountId), {
    signedIn: true,
    account: { id: SESSION.accountId, kind: "provider" },
    learners: [],
    ...(tutor ? { setup: { persona: "tutor" } } : {}),
    fundedProgram: program ? { id: program, source: "account" } : null,
    family: {
      consent: { status: "active" },
      learners: [
        {
          id: "pip",
          name: "Pip",
          deletedAt: null,
          access: [],
          stripeLinked: false,
          hasAccess: false,
          freeAllowance: {
            problems: { total: 100, used: 37, remaining: 63 },
            workbooks: { total: 5, earned: 2, made: 2, available: 0, nextAt: null },
          },
        },
      ],
    },
  });
  queryClient.setQueryData(qk.prices(), {
    available: true,
    offers: [offer("year", 12_300), offer("month", 1_200)],
    extraOffers: [offer("year", 4_500, "extra"), offer("month", 600, "extra")],
  });
  queryClient.setQueryData(qk.fundingOffers(), {
    offers: [
      {
        id: "az-annual",
        revision: "r1",
        programId: "az-esa",
        programName: "Arizona Empowerment Scholarship Account",
        productTitle: "AMP, one year",
        totalMinor: 43_200,
        currency: "USD",
        instructions: "",
        termMonths: 12,
        refundPolicy: "purchase-to-account",
        refundSummary: "Refunds go back to the ESA account.",
        jurisdiction: "AZ",
        productDescription: "",
        taxMinor: 0,
        destinationUrl: "https://example.com/",
        merchant: { supportEmail: "billing@example.com" },
      },
    ],
  });
}

async function open() {
  const root = createRootRoute();
  const page = createRoute({
    getParentRoute: () => root,
    path: "$",
    component: PlansOverlay,
  });
  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ["/family/f1/plans"] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await router.load();
}

afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.mocked(track).mockClear();
});

test("a card parent: the trial so far, the offers' prices, the guarantee and the scholarship line", async () => {
  seed(null);
  await open();
  expect(await screen.findByText("37 of 100 free problems")).toBeTruthy();
  expect(screen.getByText("$123")).toBeTruthy();
  expect(screen.getByText("$12")).toBeTruthy();
  expect(screen.getByText(/Each additional child: \$45/)).toBeTruthy();
  expect(screen.getByText("Give it 30 days.")).toBeTruthy();
  expect(screen.getByText(/Cost in the way\?/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Choose a plan" })).toBeTruthy();
  expect(track).toHaveBeenCalledWith("plans_view", { from: "menu" });
});

test("an Arizona ESA parent: the invoice first, its refund terms, no scholarship line", async () => {
  seed("az-esa");
  await open();
  expect(await screen.findByText("Your Arizona ESA, by invoice")).toBeTruthy();
  expect(screen.getByText("$432")).toBeTruthy();
  expect(screen.getByText("Refunds go back to the ESA account.")).toBeTruthy();
  expect(screen.queryByText(/Cost in the way\?/)).toBeNull();
  expect(
    screen.getByRole("button", { name: "Pay with your Arizona ESA" }),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Pay by card" })).toBeTruthy();
  expect(track).toHaveBeenCalledWith("plans_view", {
    from: "menu",
    program: "az-esa",
  });
});

test("a tutor: each student's parent continues from their own page", async () => {
  seed(null, true);
  await open();
  expect(
    await screen.findByText(/Each student’s parent continues AMP/),
  ).toBeTruthy();
});
