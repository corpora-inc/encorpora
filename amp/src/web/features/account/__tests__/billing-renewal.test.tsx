import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { meKey, queryClient } from "../../../lib/query";
import { BillingPanel } from "../BillingPage";

afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
});

const SESSION = { accountId: "amp|parent", token: "t" };
const DAY = 86_400_000;
const child = (name: string, cardRenews: boolean, status = "active") => ({
  id: name.toLowerCase(),
  name,
  deletedAt: null,
  stripeLinked: true,
  cardRenews,
  hasAccess: status === "active",
  access: [
    {
      channel: "stripe",
      status,
      startsAt: new Date(Date.now() - DAY).toISOString(),
      endsAt: new Date(Date.now() + 30 * DAY).toISOString(),
    },
  ],
});

async function open(learners: unknown[]) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      calls.push(String(input instanceof Request ? input.url : input));
      return Response.json({ error: "unavailable" }, { status: 503 });
    }),
  );
  queryClient.setQueryData(["session"], SESSION);
  queryClient.setQueryData(meKey(SESSION.accountId), {
    signedIn: true,
    account: { id: SESSION.accountId, email: "dana@example.com" },
    learners: [],
    families: [],
    family: { consent: { status: "active" }, learners },
  });
  const root = createRootRoute();
  const router = createRouter({
    routeTree: root.addChildren([
      createRoute({
        getParentRoute: () => root,
        path: "$",
        component: () => <BillingPanel />,
      }),
    ]),
    history: createMemoryHistory({ initialEntries: ["/account/billing"] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByText("Your plans");
  return calls;
}

test("a cancelled plan says it won't renew, with the way to renew it beside it", async () => {
  const calls = await open([child("Wren", true), child("Pip", false)]);
  expect(screen.getByText(/^Renews /)).toBeTruthy();
  expect(screen.getByText(/^Ends .* It won’t renew\.$/)).toBeTruthy();
  // Only the cancelled plan offers it.
  const renew = screen.getAllByRole("button", { name: /^Renew the plan/ });
  expect(renew.map((button) => button.getAttribute("aria-label"))).toEqual([
    "Renew the plan for Pip",
  ]);
  fireEvent.click(renew[0]!);
  await vi.waitFor(() =>
    expect(calls.some((url) => url.endsWith("/billing/portal"))).toBe(true),
  );
});

test("a refunded plan is bought again, not renewed: renewing would give nothing today", async () => {
  await open([child("Pip", false, "revoked")]);
  expect(screen.queryByRole("button", { name: /^Renew the plan/ })).toBeNull();
  expect(screen.getByRole("button", { name: "Choose a plan" })).toBeTruthy();
});
