import { QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { qk } from "../../../lib/keys";
import { meKey, queryClient, sessionOptions } from "../../../lib/query";
import { PayCardDoneScreen, PayScreen } from "../screens";
import { usePayStore } from "../store";

/*
 * One card payment, two children. The plan goes to the child it was bought
 * for, never to whichever child's screen is open; when nothing says who it
 * was for, the parent is asked.
 */

const SESSION = { accountId: "amp|dana", token: "t" };
const PURCHASE = "11111111-1111-4111-8111-111111111111";
type Phase = "processing" | "paid" | "assigned";
let server: {
  phase: Phase;
  holder: string | null;
  /** Whom the checkout named (absent: one from before those did). */
  intended: string | null;
  claims: unknown[];
};

const child = (id: string, name: string) => ({
  id,
  name,
  deletedAt: null,
  access: [],
  stripeLinked: false,
  hasAccess: server.holder === id,
});
const me = () => ({
  signedIn: true,
  account: {
    id: SESSION.accountId,
    kind: "provider",
    email: "dana@example.test",
    emailVerified: true,
  },
  consent: { status: server.phase === "processing" ? "none" : "active" },
  learners: [child("ada", "Ada"), child("ben", "Ben")],
  familyClass: { orgId: "f1", classId: "c1" },
  fundedProgram: null,
  ...(server.phase === "paid"
    ? {
        unassignedPurchase: {
          id: PURCHASE,
          interval: "year",
          endsAt: "2027-12-22T00:00:00.000Z",
        },
      }
    : {}),
  family: {
    consent: { status: "active" },
    learners: [child("ada", "Ada"), child("ben", "Ben")],
  },
});

/** This tab came back from Stripe with a purchase opened for `learnerId`. */
const returnedFor = (learnerId: string) =>
  usePayStore.getState().checkoutReturned(SESSION.accountId, {
    learnerId,
    kind: "enrollment",
    checkoutId: PURCHASE,
  });

beforeEach(() => {
  server = { phase: "processing", holder: null, intended: null, claims: [] };
  sessionStorage.clear();
  usePayStore.setState({ accounts: {} });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/v1/me")) return Response.json(me());
      if (url.endsWith("/billing/enrollment"))
        return Response.json({
          available: true,
          notice: null,
          noticeDigest: null,
          purchase: {
            id: PURCHASE,
            interval: "year",
            phase: server.phase,
            learnerId: server.holder,
            intendedLearnerId: server.intended,
            url: null,
          },
        });
      if (url.endsWith("/billing/enrollment/claim")) {
        const body = JSON.parse(String(init?.body)) as { learnerId: string };
        server.claims.push(body);
        server.holder = body.learnerId;
        server.phase = "assigned";
        return Response.json({ assigned: true });
      }
      return new Promise<Response>(() => {});
    }),
  );
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function open(path: string) {
  queryClient.setQueryData(sessionOptions.queryKey, () => SESSION);
  queryClient.setQueryData(meKey(SESSION.accountId), me());
  queryClient.setQueryData(qk.fundingOffers(), {
    offers: [
      {
        id: "az-esa-12",
        revision: "r1",
        programId: "az-esa",
        programName: "Arizona Empowerment Scholarship Account",
        jurisdiction: "AZ",
        productTitle: "AMP Mathematics",
        productDescription: "AMP Mathematics, one learner",
        totalMinor: 43_200,
        taxMinor: 0,
        currency: "USD",
        instructions: "Download your invoice.",
        destinationUrl: "https://app.classwallet.com/",
        termMonths: 12,
        merchant: { supportEmail: "support@example.test" },
      },
    ],
  });
  queryClient.setQueryData(
    qk.account(SESSION.accountId, "funding-invoice-history"),
    { invoices: [], pendingAccessLimits: [] },
  );
  const root = createRootRoute();
  const page = createRoute({
    getParentRoute: () => root,
    path: "$",
    component: () =>
      router.state.location.pathname.endsWith("/done") ? (
        <PayCardDoneScreen />
      ) : (
        <PayScreen />
      ),
  });
  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
const pay = (id: string) => `/family/f1/kids/${id}/pay`;

test("a paid plan is never given to the child whose confirmation happens to be open: the parent is asked", async () => {
  server.phase = "paid";
  open(`${pay("ben")}/done`);
  await screen.findByText("Who is this plan for?");
  expect(server.claims).toEqual([]);
  // The one chosen gets it, once the parent says so.
  fireEvent.click(screen.getByRole("radio", { name: "Ada" }));
  expect(server.claims).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "Use it for Ada" }));
  await waitFor(() =>
    expect(server.claims).toEqual([
      { purchaseId: PURCHASE, learnerId: "ada" },
    ]),
  );
});

test("confirmed while another child's confirmation is open: still asked, never that child's", async () => {
  // Ada's checkout, paid; no record of whose it was on this device. Ben's
  // sheet led here while it was confirming.
  open(`${pay("ben")}/done`);
  await screen.findByText(/confirming the payment/);
  server.phase = "paid";
  await queryClient.invalidateQueries({
    queryKey: qk.account(SESSION.accountId, "billing", "enrollment"),
  });
  // Between the payment's news and the account's, nothing is claimed.
  expect(server.claims).toEqual([]);
  queryClient.setQueryData(meKey(SESSION.accountId), me());
  await screen.findByText("Who is this plan for?");
  expect(server.claims).toEqual([]);
});

test("back from Stripe in the tab that opened the checkout, its child gets the plan without being asked", async () => {
  server.phase = "paid";
  returnedFor("ada");
  open(`${pay("ada")}/done`);
  await waitFor(() =>
    expect(server.claims).toEqual([
      { purchaseId: PURCHASE, learnerId: "ada" },
    ]),
  );
});

test("another child's confirmation, in that same tab, never takes the plan", async () => {
  server.phase = "paid";
  returnedFor("ada");
  open(`${pay("ben")}/done`);
  const link = await screen.findByRole("link", { name: "See Ada’s plan" });
  expect(link.getAttribute("href")).toBe(`${pay("ada")}/done`);
  expect(server.claims).toEqual([]);
});

test("while one child's payment is confirming, another's sheet says whose it is and leads there", async () => {
  returnedFor("ada");
  open(pay("ben"));
  expect(
    await screen.findByText(/Ada’s card payment is being confirmed/),
  ).toBeTruthy();
  expect(
    screen
      .getByRole("link", { name: "See Ada’s payment" })
      .getAttribute("href"),
  ).toBe(`${pay("ada")}/done`);
  // Ben's plan can still be paid with education funds.
  expect(screen.getByRole("radio", { name: "Education funds" })).toBeTruthy();
});

test("while a child's card payment is confirming, there is no second way to pay for the same child", async () => {
  returnedFor("ada");
  open(pay("ada"));
  await screen.findByRole("link", { name: "See your payment" });
  expect(screen.queryByRole("radio", { name: "Education funds" })).toBeNull();
  expect(screen.queryByText(/^Step 1 of 3$/)).toBeNull();
});

test("a payment that may be this child's holds every way to pay, until the parent can say", async () => {
  open(pay("ben"));
  expect(
    await screen.findByText(/When it is, you choose who the plan is for/),
  ).toBeTruthy();
  expect(screen.queryByRole("radio", { name: "Education funds" })).toBeNull();
});

test("on another device, the server says whose payment it is: hers needs nothing, his says so", async () => {
  server.intended = "ada";
  open(pay("ben"));
  expect(
    await screen.findByRole("link", { name: "See Ada’s payment" }),
  ).toBeTruthy();
  cleanup();
  queryClient.clear();
  open(`${pay("ada")}/done`);
  expect(await screen.findByText(/Ada’s plan starts by itself/)).toBeTruthy();
  expect(server.claims).toEqual([]);
});

test("a confirmation that may be another child's names nobody", async () => {
  open(`${pay("ben")}/done`);
  expect(
    await screen.findByText(/open Plans to choose who the plan is for/),
  ).toBeTruthy();
  expect(screen.queryByText("For Ben")).toBeNull();
});
