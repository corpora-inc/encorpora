import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { SignedInMe } from "../../../../account/contracts";
import { findAliases, followAlias } from "../../../app/legacy-aliases";
import { router } from "../../../app/router";
import { meOptions, queryClient, sessionOptions } from "../../../lib/query";
import { fundedReturnOf } from "../../../lib/funded-entry";
import { payState, usePayStore } from "../store";

/* Every older pay address reaches the one pay screen in one hop, seeding
   the pay store with what it carried (a program goes to the account, its
   one owner); the new addresses carry nothing. */

const session = { accountId: "parent-1", token: "fixture-session" };
const FAMILY = "fam-1";
/** August's pay overlay over his own page. */
const OVER_AUGUST = `/family/${FAMILY}/kids/august/pay`;
const child = (id: string, name: string, extra = {}) => ({
  id,
  name,
  deletedAt: null,
  access: [],
  stripeLinked: false,
  hasAccess: false,
  ...extra,
});
const family = (learners: ReturnType<typeof child>[]): SignedInMe => ({
  signedIn: true,
  account: {
    id: session.accountId,
    email: "parent@example.test",
    emailVerified: true,
  },
  consent: { status: "none", method: null },
  learners: learners
    .filter((entry) => !("simulation" in entry))
    .map((entry) => ({
      id: entry.id,
      name: entry.name,
      birthYear: 2017,
      entitlement: { active: true, plan: null, endsAt: null },
    })),
  familyClass: {
    orgId: FAMILY,
    classId: "class-1",
    className: "Family",
    notice: false,
  },
  family: {
    consent: {
      status: "not-recorded",
      policyVersion: null,
      recordedAt: null,
      withdrawnAt: null,
    },
    learners,
    retained: {
      identity: "",
      financial: "",
      backups: "",
      privacyAuditDays: 30,
    },
  },
  next: "practice",
});
const offers = {
  offers: [
    {
      id: "az-esa-annual-invoice",
      revision: "r1",
      programId: "az-esa",
      programName: "Arizona Empowerment Scholarship Account",
      jurisdiction: "AZ",
      productTitle: "AMP Mathematics",
      productDescription: "AMP Mathematics, one learner",
      totalMinor: 59900,
      taxMinor: 0,
      currency: "USD",
      instructions: "Download your invoice. Submit it.",
      destinationUrl: "https://app.classwallet.com/",
      termMonths: 12,
      merchant: { supportEmail: "support@example.test" },
    },
    {
      id: "az-esa-monthly-invoice",
      revision: "r1",
      programId: "az-esa",
      programName: "Arizona Empowerment Scholarship Account",
      jurisdiction: "AZ",
      productTitle: "AMP Mathematics",
      productDescription: "AMP Mathematics, one learner",
      totalMinor: 5900,
      taxMinor: 0,
      currency: "USD",
      instructions: "Download your invoice. Submit it.",
      destinationUrl: "https://app.classwallet.com/",
      termMonths: 1,
      merchant: { supportEmail: "support@example.test" },
    },
  ],
};

let me = family([child("august", "August")]);
/** Where an address hops: an old one through its app/legacy-aliases.ts
 * row, any other through its route's own guard. */
const hop = async (
  path: string,
  search: Record<string, unknown> = {},
  params: Record<string, string> = {},
) => {
  const pathname = path.replace(/\$(\w+)/g, (_, name: string) => params[name]!);
  const searchStr = new URLSearchParams(
    search as Record<string, string>,
  ).toString();
  const location = {
    pathname,
    search,
    searchStr: searchStr ? `?${searchStr}` : "",
  };
  try {
    if (findAliases(location).length) await followAlias(location);
    else {
      const route = router.routesById[
        path as keyof typeof router.routesById
      ] as {
        options: { beforeLoad: (input: unknown) => Promise<unknown> };
      };
      await route.options.beforeLoad({ params, location });
    }
  } catch (thrown) {
    return (thrown as { options: { href?: string; to?: string } }).options;
  }
  return null;
};

/** The programs the hops saved as the account's. */
let saved: unknown[] = [];
const accountProgram = () =>
  (queryClient.getQueryData(meOptions(session).queryKey) as SignedInMe)
    .fundedProgram?.id;

beforeEach(() => {
  saved = [];
  sessionStorage.clear();
  localStorage.clear();
  queryClient.clear();
  usePayStore.setState({ accounts: {} });
  me = family([child("august", "August")]);
  queryClient.setQueryData(sessionOptions.queryKey, session);
  queryClient.setQueryData(meOptions(session).queryKey, me);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/me/funded-program")) {
        const { program } = JSON.parse(String(init?.body)) as {
          program: "az-esa";
        };
        saved.push(program);
        me = { ...me, fundedProgram: { id: program, source: "account" } };
        return Response.json({ fundedProgram: me.fundedProgram });
      }
      if (url.includes("/funding/invoice-offers")) return Response.json(offers);
      if (url.includes("/billing/purchase/"))
        return Response.json({ learnerId: "august" });
      return Response.json(me);
    }),
  );
});
afterEach(() => {
  queryClient.clear();
  vi.unstubAllGlobals();
});

test("the pay overlays hang under their screens and carry no query", () => {
  for (const path of [
    "/family/$family/kids/$learner/pay",
    "/family/$family/kids/$learner/pay/done",
    "/family/$family/kids/$learner/pay/invoice/$invoiceId",
    "/family/$family/pay/$learner",
    "/family/$family/pay/$learner/done",
    "/family/$family/pay/$learner/invoice/$invoiceId",
    "/family/$family/settings/pay/$learner",
    "/family/$family/settings/pay/$learner/done",
    "/account/pay/$learner",
    "/account/pay/$learner/done",
    "/account/pay/$learner/invoice/$invoiceId",
    // Over the adult's levels and over practice (mixed or held to a focus):
    // the pause's Continue with AMP and a checkpoint's See plans.
    "/me/pay/$learner",
    "/me/pay/$learner/done",
    "/me/pay/$learner/invoice/$invoiceId",
    "/practice/$practiced/pay/$learner",
    "/practice/$practiced/pay/$learner/done",
    "/practice/$practiced/pay/$learner/invoice/$invoiceId",
    "/practice/$practiced/types/$focusId/pay/$learner",
    "/practice/$practiced/skills/$focusId/pay/$learner",
    "/practice/$practiced/areas/$focusId/pay/$learner/done",
  ]) {
    const route = (
      router.routesByPath as unknown as Record<
        string,
        { options: { validateSearch?: unknown } }
      >
    )[path];
    expect(route, path).toBeTruthy();
    expect(route!.options.validateSearch, path).toBeUndefined();
  }
});

test("/continue/<learner>?interval= opens that learner's pay screen on the card tab, plan kept", async () => {
  expect(
    await hop(
      "/continue/$learnerId",
      { interval: "month" },
      { learnerId: "august" },
    ),
  ).toMatchObject({ href: OVER_AUGUST, replace: true });
  expect(payState(session.accountId).learners.august).toEqual({
    method: "card",
    interval: "month",
  });
});

test("/continue for a practice profile opens the paused child's", async () => {
  me = family([
    child("august", "August"),
    child("profile", "Practice profile", { simulation: true }),
  ]);
  queryClient.setQueryData(meOptions(session).queryKey, me);
  expect(
    await hop("/continue/$learnerId", {}, { learnerId: "profile" }),
  ).toMatchObject({ href: OVER_AUGUST });
});

test("/purchase/funded?learner=&program=&interval= opens the education-funds tab with them", async () => {
  expect(
    await hop("/purchase/funded", {
      learner: "august",
      program: "az-esa",
      interval: "month",
    }),
  ).toMatchObject({ href: OVER_AUGUST });
  expect(payState(session.accountId).learners.august).toEqual({
    method: "esa",
    interval: "month",
  });
  expect(saved).toEqual(["az-esa"]);
  expect(accountProgram()).toBe("az-esa");
});

test("an old offer link names its program, kept for the account, and its plan", async () => {
  expect(
    await hop("/purchase/funded", { offer: "az-esa-monthly-invoice" }),
  ).toMatchObject({ href: OVER_AUGUST });
  expect(payState(session.accountId).learners.august).toEqual({
    method: "esa",
    interval: "month",
  });
  expect(accountProgram()).toBe("az-esa");
});

test("a program's entry opens its tab for the account's one learner; an account already on it saves nothing", async () => {
  expect(await hop("/purchase/arizona-esa")).toMatchObject({
    href: OVER_AUGUST,
  });
  expect(payState(session.accountId).learners.august).toEqual({
    method: "esa",
  });
  expect(accountProgram()).toBe("az-esa");
  expect(await hop("/purchase/arizona-esa")).toMatchObject({
    href: OVER_AUGUST,
  });
  expect(saved).toEqual(["az-esa"]);
});

test('an older Plans address opens "Choose your plan" over the same screen', async () => {
  me = family([
    child("august", "August", { hasAccess: true }),
    child("wren", "Wren"),
  ]);
  queryClient.setQueryData(meOptions(session).queryKey, me);
  expect(await hop(`/family/${FAMILY}/plans`)).toMatchObject({
    href: `/family/${FAMILY}/pay/wren`,
  });
  expect(await hop(`/family/${FAMILY}/settings/plans`)).toMatchObject({
    href: `/family/${FAMILY}/settings/pay/wren`,
  });
  // A child's page holds only its own child's sheet: the waiting one's.
  expect(await hop(`/family/${FAMILY}/kids/august/plans`)).toMatchObject({
    href: `/family/${FAMILY}/kids/wren/pay`,
  });
  expect(await hop(`/family/${FAMILY}/kids/wren/plans`)).toMatchObject({
    href: `/family/${FAMILY}/kids/wren/pay`,
  });
  expect(await hop("/account/plans")).toMatchObject({
    href: "/account/pay/wren",
  });
});

test("signed out, a program's entry is its public invoice form; its labels are the arrival's, not the address's", async () => {
  queryClient.setQueryData(sessionOptions.queryKey, null);
  expect(
    await hop("/purchase/arizona-esa", { utm_source: "google", learner: "x" }),
  ).toMatchObject({ href: "/invoice/arizona-esa" });
});

test("a new account's program entry (a sign-up from the finished invoice) opens the program's first run, kept for the account", async () => {
  me = { ...family([]), next: "start" };
  queryClient.setQueryData(meOptions(session).queryKey, me);
  expect(await hop("/purchase/arizona-esa")).toMatchObject({
    href: "/start/name",
  });
  expect(fundedReturnOf(session.accountId)).toBe("arizona-esa");
  // Without a program named, there is nothing to set up for: Billing.
  expect(await hop("/purchase/funded")).toMatchObject({
    href: "/account/billing",
  });
});

test("with several children and none named, the flow starts from Billing", async () => {
  me = family([child("august", "August"), child("wren", "Wren")]);
  queryClient.setQueryData(meOptions(session).queryKey, me);
  expect(await hop("/purchase/annual")).toMatchObject({
    href: "/account/billing",
  });
  expect(await hop("/purchase/choose")).toMatchObject({
    href: "/account/billing",
  });
  expect(await hop("/purchase/funded")).toMatchObject({
    href: "/account/billing",
  });
});

test("an old invoice link goes to Billing, where its record is", async () => {
  expect(
    await hop("/purchase/funded", { invoice: "a-saved-invoice" }),
  ).toMatchObject({
    href: "/account/billing",
  });
});

test("Stripe's learner-checkout return resolves its learner once and lands on a clean confirmation", async () => {
  const purchase = "1dc64558-2238-45a4-bafb-3e9fc53d5517";
  expect(
    await hop("/purchase/annual", { billing: "processing", purchase }),
  ).toMatchObject({ href: `${OVER_AUGUST}/done` });
  expect(payState(session.accountId).returned).toMatchObject({
    learnerId: "august",
    kind: "learner",
    checkoutId: purchase,
  });
});

test("leaving Stripe returns to the plan on the card tab", async () => {
  const purchase = "1dc64558-2238-45a4-bafb-3e9fc53d5517";
  expect(
    await hop("/purchase/annual", { billing: "canceled", purchase }),
  ).toMatchObject({ href: OVER_AUGUST });
  expect(payState(session.accountId).learners.august).toEqual({
    method: "card",
  });
});

test("an enrollment checkout returns to the overlay it was opened from, on its confirmation", async () => {
  usePayStore.getState().checkoutOpened(session.accountId, {
    learnerId: "august",
    kind: "enrollment",
    base: `/account/billing/pay/august`,
  });
  expect(
    await hop("/start/purchase", {
      billing: "processing",
      purchase: "1dc64558-2238-45a4-bafb-3e9fc53d5517",
    }),
  ).toMatchObject({ href: "/account/billing/pay/august/done" });
});

test("the pay address of a day ago opens the overlay over the learner's page", async () => {
  expect(
    await hop("/pay/$learnerId", {}, { learnerId: "august" }),
  ).toMatchObject({
    href: OVER_AUGUST,
  });
});

test("an overlay needs a signed-in adult: signed out, one hop to sign in", async () => {
  queryClient.setQueryData(sessionOptions.queryKey, null);
  const route = (
    router.routesByPath as unknown as Record<
      string,
      { options: { beforeLoad: (input: never) => Promise<unknown> } }
    >
  )["/family/$family/kids/$learner/pay"]!;
  await expect(
    route.options.beforeLoad({
      location: { pathname: "/family/f/kids/k/pay", searchStr: "", search: {} },
    } as never),
  ).rejects.toMatchObject({ options: { to: "/sign-in" } });
});
