import { arrivalLabels, chosenProgram } from "../../../lib/program-choice";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { AuthSession } from "../../../auth";

const state = vi.hoisted(() => ({
  session: null as AuthSession | null,
  /** The session check fails (a dropped request, a server hiccup). */
  sessionFails: false,
  posts: [] as { url: string; body: unknown }[],
  refundPolicy: undefined as string | undefined,
}));
vi.mock("../../../auth", () => ({
  accessSession: vi.fn(async () => {
    if (state.sessionFails) throw new TypeError("Failed to fetch");
    return state.session;
  }),
  authConfig: async () => ({
    mode: "accounts",
    passwords: true,
    providers: [],
  }),
  onSessionChanged: () => () => {},
  signIn: async () => {},
  signOut: async () => {},
  notifyAccountSessionChanged: () => {},
}));
vi.mock("../../../app/LegacyApp", () => ({
  LegacyApp: () => <h1>Signed-in app</h1>,
}));
vi.mock("../../home/Launcher", () => ({
  Launcher: () => <h1>Launcher</h1>,
}));
vi.mock("../../auth/SignInScreen", () => ({
  SignInScreen: () => <h1>Sign-up screen</h1>,
}));

const offer = (interval: "year" | "month", amountMinor: number) => ({
  id: interval.repeat(64).slice(0, 64),
  mode: "test",
  currency: "USD",
  amountMinor,
  formattedAmount: `$${amountMinor / 100}.00`,
  interval,
  learnerCount: 1,
});
function respond(url: string, init?: RequestInit) {
  const path = new URL(url, location.origin).pathname;
  if (init?.method === "POST")
    state.posts.push({ url: path, body: JSON.parse(String(init.body)) });
  const json =
    path === "/api/v1/billing/prices"
      ? {
          available: true,
          offers: [offer("year", 59900), offer("month", 5900)],
        }
      : path === "/api/v1/funding/invoice-offers"
        ? {
            offers: [
              {
                id: "ar-offer",
                revision: "r1",
                programName: "Arkansas EFA",
                productTitle: "AMP",
                ...(state.refundPolicy
                  ? {
                      refundPolicy: state.refundPolicy,
                      refundSummary: "Refund terms.",
                    }
                  : {}),
                totalMinor: 59900,
                currency: "USD",
                instructions: "Attach the invoice.",
                termMonths: 12,
              },
            ],
          }
        : path === "/api/v1/me"
          ? { signedIn: false }
          : {};
  return Promise.resolve(Response.json(json, { status: 200 }));
}

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  sessionStorage.clear();
  state.session = null;
  state.sessionFails = false;
  state.posts = [];
  state.refundPolicy = undefined;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
      respond(String(input instanceof Request ? input.url : input), init),
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function open(url: string) {
  history.replaceState(null, "", url);
  const { router } = await import("../../../app/router");
  const { queryClient } = await import("../../../lib/query");
  const analytics = await import("../../../lib/analytics");
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, analytics };
}

test("a signed-out visitor at / sees the pitch, with ad context kept", async () => {
  const { router, analytics } = await open(
    "/?utm_campaign=ar-efa-launch&utm_source=google&utm_medium=cpc&program=ar-efa",
  );
  // The file's first render imports the whole router and the pitch's lazy
  // chunk; under a loaded test machine that alone can pass 1 s.
  expect(
    await screen.findByRole(
      "heading",
      { name: "AMP + effort = mastery." },
      { timeout: 10_000 },
    ),
  ).toBeTruthy();
  expect(analytics.screenOf("/")).toBe("pitch");
  const [buy] = screen.getAllByRole("link", {
    name: "Buy with Arkansas EFA funds",
  });
  // The invoice's own address; the program and the ad's campaign are the
  // tab's arrival (lib/program-choice.ts), not the link's. (The router's
  // root search still retains them until it reads the same store.)
  const invoice = new URL(buy!.getAttribute("href")!, location.origin);
  expect(invoice.pathname).toBe("/invoice/arkansas-efa");
  expect(chosenProgram()).toBe("ar-efa");
  expect(arrivalLabels()).toEqual({
    utm_campaign: "ar-efa-launch",
    utm_source: "google",
    utm_medium: "cpc",
  });
  // An offer that has not stated its refund policy: the price only.
  expect(
    screen.getByText("$599 for the year, paid from your EFA balance."),
  ).toBeTruthy();
  // No status line is configured for this offer, so none is claimed.
  expect(screen.queryByText(/approved/i)).toBeNull();
  expect(document.querySelector("[data-funding-status]")).toBeNull();
  expect(screen.queryByText(/\.00/)).toBeNull();
  // The guarantee and its one footnote, on every page.
  expect(
    screen.getByRole("heading", { name: "Give it 30 days." }),
  ).toBeTruthy();
  // A purchase a scholarship program reimbursed is refunded to the program.
  expect(
    screen.getByText(/^\*Refunds go back the way you paid/).textContent,
  ).toContain(
    "If a scholarship program reimbursed the purchase, the refund goes to that program, not to the card.",
  );
  // Try it free goes through the free-parent sign-up with its intent.
  await act(async () =>
    fireEvent.click(screen.getAllByRole("button", { name: "Try it free" })[0]!),
  );
  await screen.findByRole("heading", { name: "Sign-up screen" });
  // Sign-up's plain address: why, the program and the campaign are the
  // tab's (lib/program-choice.ts), never its query.
  expect(router.state.location.pathname).toBe("/sign-up");
  expect(router.state.location.searchStr).toBe("");
  const { signUpIntent } = await import("../../../lib/program-choice");
  expect(signUpIntent()).toEqual({ entry: "pitch-try", free: true });
  expect(chosenProgram()).toBe("ar-efa");
  expect(arrivalLabels()).toMatchObject({ utm_campaign: "ar-efa-launch" });
  analytics.flush(true);
  const events = state.posts
    .filter((post) => post.url === "/api/v1/events")
    .flatMap((post) => (post.body as { events: { event: string }[] }).events)
    .map((event) => event.event);
  expect(events).toEqual(
    expect.arrayContaining(["landing_view", "pitch_view", "try_click"]),
  );
});

test("a refunding program's Buy carries the guarantee; the block names the amount", async () => {
  state.refundPolicy = "full-to-account";
  await open("/?program=ar-efa");
  await screen.findAllByRole("link", { name: "Buy with Arkansas EFA funds" });
  const terms = document.querySelector("[data-buy-terms]")!;
  expect(terms.textContent).toBe(
    "$599 for the year, paid from your EFA balance.30\u2011day money\u2011back guarantee*",
  );
  expect(screen.getByText(/we’ll refund every cent/)).toBeTruthy();
});

test("a program refunding the purchase as received is promised your purchase", async () => {
  state.refundPolicy = "purchase-to-account";
  await open("/?program=az-esa");
  await screen.findAllByRole("link", { name: "Buy with Arizona ESA funds" });
  expect(screen.getByText(/we’ll refund your purchase/)).toBeTruthy();
  expect(screen.queryByText(/every cent|full refund/)).toBeNull();
});

test("a program that allows no refunds shows its price only beside Buy", async () => {
  state.refundPolicy = "none";
  await open("/?program=nh-efa");
  await screen.findAllByRole("link", {
    name: "Buy with New Hampshire EFA funds",
  });
  expect(
    screen.getByText("$599 for the year, paid from your EFA balance."),
  ).toBeTruthy();
});

test("without a program, Buy is the card plan and continues to checkout after sign-up", async () => {
  const { router } = await open("/");
  const [buy] = await screen.findAllByRole("button", { name: "Buy AMP" });
  fireEvent.click(screen.getByRole("radio", { name: /Monthly/ }));
  await act(async () => fireEvent.click(buy!));
  await screen.findByRole("heading", { name: "Sign-up screen" });
  expect(router.state.location.searchStr).toBe("");
  const { signUpIntent } = await import("../../../lib/program-choice");
  expect(signUpIntent()).toEqual({ entry: "pitch-buy" });
  const { chosenPlan } = await import("../../../lib/pending-trial");
  expect(chosenPlan()).toBe("month");
});

test("a signed-in parent at / sees the launcher, never a redirect", async () => {
  state.session = { token: "t", accountId: "parent" } as AuthSession;
  const { analytics, router } = await open("/");
  expect(await screen.findByRole("heading", { name: "Launcher" })).toBeTruthy();
  expect(router.state.location.pathname).toBe("/");
  expect(screen.queryByText("AMP + effort = mastery.")).toBeNull();
  expect(analytics.screenOf("/")).toBe("home");
});

test("Arizona ESA's Buy never promises a full refund", async () => {
  await open("/?program=az-esa");
  await screen.findAllByRole("link", { name: "Buy with Arizona ESA funds" });
  expect(
    screen.getByText("$599 for the year, paid from your ESA balance."),
  ).toBeTruthy();
  expect(screen.queryByText(/full refund/)).toBeNull();
});

// The session check itself failing never blocks the pitch: a browser no
// account was last signed in on gets the landing page and a working Try it
// free; one that was keeps the error and its Try again, never the pitch.
test("an unreadable session at / is the pitch unless an account was known", async () => {
  state.sessionFails = true;
  const { router } = await open("/");
  expect(
    await screen.findByRole(
      "heading",
      { name: "AMP + effort = mastery." },
      { timeout: 10_000 },
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/AMP couldn’t be reached/)).toBeNull();
  await act(async () =>
    fireEvent.click(screen.getAllByRole("button", { name: "Try it free" })[0]!),
  );
  await screen.findByRole(
    "heading",
    { name: "Sign-up screen" },
    { timeout: 10_000 },
  );
  expect(router.state.location.pathname).toBe("/sign-up");
}, 30_000);

test("an unreadable session for a known account keeps the error, not the pitch", async () => {
  state.sessionFails = true;
  const { noteSignedIn } = await import("../../../lib/session-hint");
  noteSignedIn(true);
  await open("/");
  expect(
    await screen.findByText(
      "AMP couldn’t be reached. This page opens as soon as it can.",
      {},
      { timeout: 10_000 },
    ),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  expect(screen.queryByText("AMP + effort = mastery.")).toBeNull();
}, 30_000);

test("an unreadable session just after a provider's sign-in is never the pitch", async () => {
  state.sessionFails = true;
  await open("/?signed-in");
  expect(
    await screen.findByText(
      "AMP couldn’t be reached. This page opens as soon as it can.",
      {},
      { timeout: 10_000 },
    ),
  ).toBeTruthy();
  expect(screen.queryByText("AMP + effort = mastery.")).toBeNull();
}, 30_000);

test("sign-up keeps the error for an account known here when the session can't be read", async () => {
  state.sessionFails = true;
  const { noteSignedIn } = await import("../../../lib/session-hint");
  noteSignedIn(true);
  await open("/sign-up");
  expect(
    await screen.findByText(
      "AMP couldn’t be reached. This page opens as soon as it can.",
      {},
      { timeout: 10_000 },
    ),
  ).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Sign-up screen" })).toBeNull();
}, 30_000);
