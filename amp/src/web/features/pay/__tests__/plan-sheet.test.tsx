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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { track } from "../../../lib/analytics";
import { qk } from "../../../lib/keys";
import {
  chooseProgram,
  resetProgramChoiceForTests,
} from "../../../lib/program-choice";
import { meKey, queryClient, sessionOptions } from "../../../lib/query";
import { PayScreen } from "../screens";
import { usePayStore } from "../store";

vi.mock("../../../lib/analytics", async (original) => ({
  ...(await original<typeof import("../../../lib/analytics")>()),
  track: vi.fn(),
}));

/*
 * "Choose your plan", the one sheet every way in opens: what a plan adds,
 * then Card | Education funds. The program it pays with is the account's
 * alone (`/me` `fundedProgram`): the wizard opens past its Program step
 * when the account has one, saves the one chosen there, and never shows a
 * program the person didn't choose.
 */

const SESSION = { accountId: "amp|dana", token: "t" };
const PAY = "/family/f1/kids/pip/pay";

type Program = { id: "ar-efa" | "az-esa" | "nh-efa" | null; source: string };
/** The server's account: what `/me` answers. */
let server: { fundedProgram: Program | null };
let saves: unknown[];
let failSave = false;
/** While set, the program's save waits for it (a slow connection). */
let hold: Promise<void> | null = null;

const fundingOffer = (programId: string, name: string, months: 1 | 12) => ({
  id: `${programId}-${months}`,
  revision: "r1",
  programId,
  programName: name,
  jurisdiction: programId.slice(0, 2).toUpperCase(),
  productTitle: "AMP Mathematics",
  productDescription: "AMP Mathematics, one learner",
  totalMinor: months === 12 ? 43_200 : 4_300,
  taxMinor: 0,
  currency: "USD",
  instructions: "Download your invoice. Submit it.",
  destinationUrl: "https://app.classwallet.com/",
  termMonths: months,
  merchant: { supportEmail: "support@example.test" },
});
const PROGRAMS = [
  ["az-esa", "Arizona Empowerment Scholarship Account"],
  ["ar-efa", "Arkansas Education Freedom Account"],
  ["nh-efa", "New Hampshire Education Freedom Account"],
] as const;

const me = () => ({
  signedIn: true,
  account: {
    id: SESSION.accountId,
    kind: "provider",
    email: "dana@example.test",
    emailVerified: true,
  },
  consent: { status: "active" },
  learners: [],
  fundedProgram: server.fundedProgram,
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
          workbooks: {
            total: 5,
            earned: 2,
            made: 2,
            available: 0,
            nextAt: null,
          },
        },
      },
    ],
  },
});

function seed({
  program = null,
  selling = PROGRAMS.map(([id]) => id),
  limits = [],
}: {
  program?: Program | null;
  selling?: readonly string[];
  /** Where the account is at the limit of unpaid access while a program
   * pays: a program, or a program for one learner. */
  limits?: readonly { programId: string; learnerId: string | null }[];
} = {}) {
  server = { fundedProgram: program };
  queryClient.setQueryData(sessionOptions.queryKey, () => SESSION);
  queryClient.setQueryData(meKey(SESSION.accountId), me());
  queryClient.setQueryData(qk.fundingOffers(), {
    offers: PROGRAMS.filter(([id]) => selling.includes(id)).flatMap(
      ([id, name]) => [fundingOffer(id, name, 12), fundingOffer(id, name, 1)],
    ),
  });
  queryClient.setQueryData(
    qk.account(SESSION.accountId, "funding-invoice-history"),
    { invoices: [], pendingAccessLimits: limits },
  );
}

beforeEach(() => {
  saves = [];
  failSave = false;
  hold = null;
  sessionStorage.clear();
  resetProgramChoiceForTests();
  usePayStore.setState({ accounts: {} });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/v1/me/funded-program")) {
        const body = JSON.parse(String(init?.body)) as {
          program: Program["id"];
        };
        saves.push(body);
        if (hold) await hold;
        if (failSave) return Response.json({}, { status: 503 });
        server.fundedProgram = { id: body.program, source: "account" };
        return Response.json({ fundedProgram: server.fundedProgram });
      }
      if (url.endsWith("/api/v1/me")) return Response.json(me());
      // Card checkout's reads (the hidden tab's) stay loading here.
      return new Promise<Response>(() => {});
    }),
  );
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.unstubAllGlobals();
  vi.mocked(track).mockClear();
});

function open(path = PAY) {
  const root = createRootRoute();
  const page = createRoute({
    getParentRoute: () => root,
    path: "$",
    component: PayScreen,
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

const how = () => screen.findByRole("radiogroup", { name: "How to pay" });
const tab = async (name: "Card" | "Education funds") =>
  within(await how()).getByRole("radio", { name });
const funds = () =>
  screen.getByRole("region", { name: "Education funds", hidden: true });
const stepper = () =>
  within(funds()).getByRole("navigation", { name: "Education funds" });
const stepNow = () => within(stepper()).getByText(/^Step \d of 3$/).textContent;
const tile = (name: RegExp) =>
  within(funds()).getByRole("radio", { name, hidden: true });

test("the tab's older pay memory can't put a program the account didn't choose into the wizard", async () => {
  // Earlier in this tab: Arkansas's invoice, opened at its Plan step, kept
  // for the tab (the pay store's first version kept a program).
  sessionStorage.setItem(
    "amp.pay.v1",
    JSON.stringify({
      state: {
        accounts: {
          [SESSION.accountId]: {
            learners: {
              pip: { method: "card", program: "ar-efa", esaStep: "plan" },
            },
          },
        },
      },
      version: 1,
    }),
  );
  await usePayStore.persist.rehydrate();
  // Then the account chose no program.
  seed({ program: { id: null, source: "account" } });
  open();
  fireEvent.click(await tab("Education funds"));
  await waitFor(() => expect(stepNow()).toBe("Step 1 of 3"));
  for (const [, name] of PROGRAMS)
    expect(
      tile(new RegExp(name.split(" ")[0]!)).getAttribute("aria-checked"),
    ).toBe("false");
});

test("with no program, the sheet opens on Card; Education funds asks for the program first", async () => {
  seed();
  open();
  expect((await tab("Card")).getAttribute("aria-checked")).toBe("true");
  fireEvent.click(await tab("Education funds"));
  expect(stepNow()).toBe("Step 1 of 3");
  expect(track).toHaveBeenCalledWith("pay_method", { method: "esa" });
  expect(track).toHaveBeenCalledWith("pay_step", { step: "program" });
});

test("one program on sale is still the person's to choose, never chosen for them", async () => {
  seed({ selling: ["ar-efa"] });
  open();
  fireEvent.click(await tab("Education funds"));
  expect(stepNow()).toBe("Step 1 of 3");
  expect(tile(/Arkansas/).getAttribute("aria-checked")).toBe("false");
});

test("the Program step's choice is the account's: saved, shown at once, kept through Card", async () => {
  seed();
  open();
  fireEvent.click(await tab("Education funds"));
  fireEvent.click(tile(/Arkansas/));
  await waitFor(() => expect(stepNow()).toBe("Step 2 of 3"));
  expect(saves).toEqual([{ program: "ar-efa" }]);
  await waitFor(() =>
    expect(
      (
        queryClient.getQueryData(meKey(SESSION.accountId)) as ReturnType<
          typeof me
        >
      ).fundedProgram,
    ).toEqual({ id: "ar-efa", source: "account" }),
  );
  // Card and back: the program stands, and nothing more is saved.
  fireEvent.click(await tab("Card"));
  fireEvent.click(await tab("Education funds"));
  expect(stepNow()).toBe("Step 2 of 3");
  fireEvent.click(within(stepper()).getByRole("button", { name: "Program" }));
  expect(stepNow()).toBe("Step 1 of 3");
  expect(tile(/Arkansas/).getAttribute("aria-checked")).toBe("true");
  // Changing it mid-flow saves the new one.
  fireEvent.click(tile(/New Hampshire/));
  await waitFor(() => expect(stepNow()).toBe("Step 2 of 3"));
  expect(saves).toEqual([{ program: "ar-efa" }, { program: "nh-efa" }]);
});

test("a remembered program opens the sheet on Education funds, past its Program step", async () => {
  seed({ program: { id: "az-esa", source: "arrival" } });
  vi.mocked(track).mockClear();
  open();
  expect((await tab("Education funds")).getAttribute("aria-checked")).toBe(
    "true",
  );
  expect(stepNow()).toBe("Step 2 of 3");
  // Program is done, and a tap back to it.
  expect(
    within(stepper()).getByRole("button", { name: "Program" }),
  ).toBeTruthy();
  await waitFor(() =>
    expect(track).toHaveBeenCalledWith("pay_open", {
      method: "esa",
      program: "az-esa",
    }),
  );
  expect(track).toHaveBeenCalledWith("pay_step", { step: "plan" });
});

test("the program this tab arrived with opens the wizard on it, before the account has one", async () => {
  chooseProgram("nh-efa");
  seed();
  open();
  expect((await tab("Education funds")).getAttribute("aria-checked")).toBe(
    "true",
  );
  expect(stepNow()).toBe("Step 2 of 3");
});

test("a program that didn't save goes back to the Program step, says so, and the account is as it was", async () => {
  seed();
  failSave = true;
  open();
  fireEvent.click(await tab("Education funds"));
  fireEvent.click(tile(/Arizona/));
  expect(
    await within(funds()).findByText(
      "That didn’t save. Check your connection, then choose again.",
    ),
  ).toBeTruthy();
  expect(stepNow()).toBe("Step 1 of 3");
  expect(
    (
      queryClient.getQueryData(meKey(SESSION.accountId)) as ReturnType<
        typeof me
      >
    ).fundedProgram,
  ).toBeNull();
});

test("who it is for and their free problems left, then what a plan adds in three short lines, no price above the tabs", async () => {
  seed();
  open();
  await how();
  expect(screen.getByText("For Pip · 63 free problems left")).toBeTruthy();
  const pitch = document.querySelector("[data-pay-pitch]") as HTMLElement;
  expect(within(pitch).getAllByRole("listitem")).toHaveLength(3);
  expect(
    within(pitch)
      .getByRole("link", { name: "Refund policy" })
      .getAttribute("href"),
  ).toBe("https://corpora.inc/legal/refund/");
  expect(pitch.textContent).not.toMatch(/\$/);
});

test("Change on a chosen row goes to its step; the same program again goes on, saved once", async () => {
  seed({ program: { id: "ar-efa", source: "account" } });
  open();
  await how();
  expect(stepNow()).toBe("Step 2 of 3");
  fireEvent.click(
    within(funds()).getByRole("button", { name: "Change program" }),
  );
  expect(stepNow()).toBe("Step 1 of 3");
  expect(tile(/Arkansas/).getAttribute("aria-checked")).toBe("true");
  fireEvent.click(tile(/Arkansas/));
  expect(stepNow()).toBe("Step 2 of 3");
  expect(saves).toEqual([]);
  fireEvent.click(within(funds()).getByRole("button", { name: "Continue" }));
  expect(stepNow()).toBe("Step 3 of 3");
  fireEvent.click(within(funds()).getByRole("button", { name: "Change plan" }));
  expect(stepNow()).toBe("Step 2 of 3");
});

test("changing a known program to another stays on Education funds, every frame, until Plan shows", async () => {
  seed({ program: { id: "az-esa", source: "account" } });
  open();
  expect((await tab("Education funds")).getAttribute("aria-checked")).toBe(
    "true",
  );
  fireEvent.click(
    within(funds()).getByRole("button", { name: "Change program" }),
  );
  // Every render from here on: still Education funds.
  const seen: (string | null)[] = [];
  const watch = new MutationObserver(() =>
    seen.push(
      screen
        .queryByRole("radio", { name: "Education funds" })
        ?.getAttribute("aria-checked") ?? null,
    ),
  );
  watch.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
  });
  fireEvent.click(tile(/Arkansas/));
  await waitFor(() => expect(stepNow()).toBe("Step 2 of 3"));
  await waitFor(() =>
    expect(
      within(funds()).getByText("Arkansas EFA", { selector: "dd" }),
    ).toBeTruthy(),
  );
  await new Promise((done) => setTimeout(done, 50));
  watch.disconnect();
  expect(seen.filter((state) => state !== "true")).toEqual([]);
  expect((await tab("Education funds")).getAttribute("aria-checked")).toBe(
    "true",
  );
  expect(saves).toEqual([{ program: "ar-efa" }]);
});

test("a slow change of program: Program and the pressed tile while it saves, Education funds throughout, then Plan with it", async () => {
  seed({ program: { id: "az-esa", source: "account" } });
  let release!: () => void;
  hold = new Promise((done) => (release = done));
  open();
  await how();
  fireEvent.click(
    within(funds()).getByRole("button", { name: "Change program" }),
  );
  fireEvent.click(tile(/Arkansas/));
  await waitFor(() => expect(saves).toEqual([{ program: "ar-efa" }]));
  // Saving: still Program, the tile pressed shown chosen, the tab kept.
  expect(stepNow()).toBe("Step 1 of 3");
  expect(tile(/Arkansas/).getAttribute("aria-checked")).toBe("true");
  expect(tile(/Arizona/).getAttribute("aria-checked")).toBe("false");
  expect((await tab("Education funds")).getAttribute("aria-checked")).toBe(
    "true",
  );
  release();
  await waitFor(() => expect(stepNow()).toBe("Step 2 of 3"));
  expect(
    within(funds()).getByText("Arkansas EFA", { selector: "dd" }),
  ).toBeTruthy();
  expect((await tab("Education funds")).getAttribute("aria-checked")).toBe(
    "true",
  );
});

test("a known program's change that fails: Program with the error, Education funds kept, the account as it was", async () => {
  seed({ program: { id: "az-esa", source: "account" } });
  failSave = true;
  open();
  await how();
  fireEvent.click(
    within(funds()).getByRole("button", { name: "Change program" }),
  );
  fireEvent.click(tile(/Arkansas/));
  expect(
    await within(funds()).findByText(
      "That didn’t save. Check your connection, then choose again.",
    ),
  ).toBeTruthy();
  expect(stepNow()).toBe("Step 1 of 3");
  expect(tile(/Arizona/).getAttribute("aria-checked")).toBe("true");
  expect((await tab("Education funds")).getAttribute("aria-checked")).toBe(
    "true",
  );
  expect(
    (
      queryClient.getQueryData(meKey(SESSION.accountId)) as ReturnType<
        typeof me
      >
    ).fundedProgram,
  ).toEqual({ id: "az-esa", source: "account" });
});

test("what creating the invoice gives is the account's: practice at once, or once the program pays", async () => {
  for (const [limits, reached] of [
    [[], false],
    // Another program's limit, or another learner's, changes nothing here.
    [[{ programId: "nh-efa", learnerId: null }], false],
    [[{ programId: "az-esa", learnerId: "another" }], false],
    [[{ programId: "az-esa", learnerId: null }], true],
    [[{ programId: "az-esa", learnerId: "pip" }], true],
  ] as const) {
    seed({ program: { id: "az-esa", source: "arrival" }, limits });
    open();
    expect((await tab("Education funds")).getAttribute("aria-checked")).toBe(
      "true",
    );
    fireEvent.click(
      within(funds()).getByRole("button", { name: "Continue", hidden: true }),
    );
    await waitFor(() => expect(stepNow()).toBe("Step 3 of 3"));
    const strip = within(funds())
      .getAllByRole("listitem", { hidden: true })
      .filter((item) => item.closest("[data-pay-instant]"))
      .map((item) => item.textContent?.replace(/\s+/g, " ").trim());
    const note = funds().querySelector("[data-pay-starts]")?.textContent;
    if (reached) {
      expect(strip).toEqual([
        "Create the invoice",
        "Your program pays",
        "Full access starts",
      ]);
      expect(note).toBe(
        "We email the invoice to dana@example.test. Arizona ESA can take a few days to pay. Full access starts when it does.",
      );
    } else {
      expect(strip).toEqual([
        "Create the invoice",
        "Start right away",
        "Your program pays",
      ]);
      expect(note).toBe(
        "Pip gets full access as soon as it’s created. We email the invoice to dana@example.test.",
      );
    }
    cleanup();
    queryClient.clear();
    usePayStore.setState({ accounts: {} });
  }
});

test("a consented family's card payment being confirmed leaves no other way to pay for that child", async () => {
  seed({ program: { id: "az-esa", source: "account" } });
  queryClient.setQueryData(
    qk.account(SESSION.accountId, "billing", "status", "pip"),
    { learnerId: "pip", phase: "payment-processing", interval: "year" },
  );
  open();
  expect(await screen.findByText(/There’s nothing more to pay/)).toBeTruthy();
  expect(screen.queryByRole("radiogroup", { name: "How to pay" })).toBeNull();
  expect(
    screen.getByRole("link", { name: "See your payment" }).getAttribute("href"),
  ).toBe(`${PAY}/done`);
});
