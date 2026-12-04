import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { CheckpointProgress } from "../../../../learning/checkpoint-progress";
import { freeAllowance } from "../../../../learning/free-allowance";
import { takeDeviceBack } from "../../../lib/family-practice-history";
import { learnerFrontierOptions } from "../../../lib/learning-view";
import { meOptions } from "../../../lib/query";
import { handedChildPage } from "../../../lib/student-device";
import { sheetOf, sheetState } from "../../../nav/sheet";
import { pricesOptions } from "../../billing/prices";
import { fundingOffersOptions } from "../../pay/api";
import { checkpointOptions } from "../api";
import { CHECKPOINT_SHEET, FIRST_RESULT_SHEET } from "../first-result";
import { CheckpointResult, FirstResult } from "../FirstResult";

/* The grown-up view of a family's child's result sheet (FirstResult.tsx
   `GrownUpView`, features/ask/rule.ts `grownUpOffer`): what AMP does, the
   levels with grades, what moved, the workbook, the plan with its price, and
   the way to it on this device. */

vi.mock("../../../lib/analytics");
vi.mock("../../../lib/session", () => ({
  useSession: () => ({ accountId: "school:p1", token: "t" }),
  useSessionOrNull: () => ({ accountId: "school:p1", token: "t" }),
}));
vi.mock("../../../lib/student-device", async (original) => ({
  ...(await original<typeof import("../../../lib/student-device")>()),
  handedChildPage: vi.fn(),
}));
vi.mock("../../../lib/family-practice-history", () => ({
  takeDeviceBack: vi.fn(),
}));

afterEach(cleanup);
beforeEach(() => {
  vi.mocked(handedChildPage).mockReset();
  vi.mocked(takeDeviceBack).mockReset();
});
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const session = { accountId: "school:p1", token: "t" };
const estimate = (level: number, answered: number) => ({
  level,
  sd: 0.9,
  answered,
  independent: answered,
  low: level - 1,
  high: level + 1,
});
const frontier = {
  expected: 4,
  overall: estimate(4, 30),
  strands: {
    operations: estimate(4, 12),
    fractions: estimate(3, 8),
    geometry: estimate(5, 10),
  },
};
const progress: CheckpointProgress = {
  at: 30,
  since: 20,
  answered: 10,
  independent: 7,
  rises: [],
  learned: [{ id: "t", title: "Area of rectangles" }],
  practiced: [],
};
const offer = (interval: "year" | "month", amountMinor: number) => ({
  id: interval.repeat(64).slice(0, 64),
  mode: "test" as const,
  currency: "USD" as const,
  amountMinor,
  formattedAmount: "fixture",
  interval,
  learnerCount: 1 as const,
});
const esa = {
  id: "az-annual",
  revision: "r1",
  programId: "az-esa",
  programName: "Arizona Empowerment Scholarship Account",
  productTitle: "AMP, one year",
  totalMinor: 43_210,
  currency: "USD",
  instructions: "",
  termMonths: 12,
  jurisdiction: "AZ",
  productDescription: "",
  taxMinor: 0,
  destinationUrl: "https://example.com/",
  merchant: { supportEmail: "billing@example.com" },
};
/** A family's child's own sign-in (`/me` for a student token). */
const studentMe = (over: { program?: "az-esa"; hasAccess?: boolean } = {}) => {
  const learner = {
    id: "l1",
    name: "Wren",
    birthYear: 2016,
    deletedAt: null,
    hasAccess: over.hasAccess ?? false,
    canPractice: true,
    learningAllowed: true,
    freeAllowance: freeAllowance(30, 1),
  };
  return {
    signedIn: true,
    account: {
      id: "school:p1",
      email: null,
      emailVerified: true,
      confirmationRequired: false,
      kind: "student",
    },
    consent: { status: "active", method: null },
    learners: [learner],
    family: { learners: [learner] },
    next: "practice",
    school: { orgName: "Family", family: true, levels: "shown" },
    fundedProgram: over.program
      ? { id: over.program, source: "account" }
      : null,
  };
};

async function mount(
  sheet: "first-result" | "checkpoint",
  me: ReturnType<typeof studentMe>,
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(meOptions(session).queryKey, me as never);
  client.setQueryData(learnerFrontierOptions(session, "l1").queryKey, frontier);
  client.setQueryData(checkpointOptions(session, "l1", 30).queryKey, progress);
  client.setQueryData(pricesOptions.queryKey, {
    available: true,
    offers: [offer("year", 12_345), offer("month", 1_234)],
  });
  client.setQueryData(fundingOffersOptions.queryKey, {
    offers: [esa],
  } as never);
  const history = createMemoryHistory({ initialEntries: ["/practice"] });
  history.replace(
    "/practice",
    sheetState(
      sheet === "checkpoint" ? CHECKPOINT_SHEET : FIRST_RESULT_SHEET,
    ) as never,
  );
  const learner = { id: "l1", name: "Wren" };
  const router = createRouter({
    routeTree: createRootRoute({
      component: () =>
        sheet === "checkpoint" ? (
          <CheckpointResult
            learner={learner}
            viewer="child"
            at={30}
            allowance={freeAllowance(30, 1)}
            workbook
          />
        ) : (
          <FirstResult
            learner={learner}
            viewer="child"
            upNext="Adding fractions"
            workbook
          />
        ),
    }),
    history,
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await screen.findByRole("dialog");
  // The child's own view: no price anywhere.
  expect(document.body.textContent).not.toMatch(/\$|\ba (year|month)\b/);
  await act(async () => screen.getByText("Show a grown-up").click());
  return history;
}

const plain = () =>
  document.querySelector("[role=dialog]")!.textContent!.replaceAll(" ", " ");

test("handed to the child on the parent's device: the grown-up view, in order, with the price and See plans", async () => {
  vi.mocked(handedChildPage).mockReturnValue("/family/f1/kids/l1");
  vi.mocked(takeDeviceBack).mockResolvedValue({
    accountId: "amp|parent",
    token: "p",
  } as Awaited<ReturnType<typeof takeDeviceBack>>);
  const history = await mount("checkpoint", studentMe());
  expect(screen.getByText("Wren’s math so far")).toBeTruthy();
  const view = document.querySelector("[data-grown-up-view]")!;
  const parts = [
    view.querySelector("[data-grown-up-about]"),
    view.querySelector("[data-area]"),
    view.querySelector("[data-progress-lines]"),
    view.querySelector("[data-first-workbook]"),
    view.querySelector("[data-grown-up-plan]"),
    view.querySelector("[data-keep-going]"),
    view.querySelector("[data-send-link]"),
  ];
  expect(parts.every(Boolean)).toBe(true);
  // In this order, top to bottom.
  for (let i = 1; i < parts.length; i++)
    expect(
      parts[i - 1]!.compareDocumentPosition(parts[i]!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  expect(view.querySelector("[data-grown-up-about]")!.textContent).toBe(
    "AMP finds Wren’s level in each part of math and picks every next problem from it.",
  );
  // The levels with grade names, and what moved, in the adult's words.
  expect(view.querySelectorAll("[data-area]")).toHaveLength(5);
  expect(plain()).toMatch(/Gr(ade)? ?\d/);
  expect(
    screen.getByText("Wren learned Area of rectangles without help."),
  ).toBeTruthy();
  // The checkpoint's own line and the bare price from the offers.
  expect(plain()).toContain(
    "Skills Wren learns come back for review, so they stay learned.",
  );
  expect(plain()).toContain("$123.45 a year or $12.34 a month.");
  expect(plain()).not.toContain("Unlimited practice");
  expect(
    view
      .querySelector("[data-grown-up-plan]")!
      .getAttribute("data-grown-up-plan"),
  ).toBe("take-back");
  expect(screen.getByText("Send a link")).toBeTruthy();
  expect(screen.queryByText("Send me a link")).toBeNull();
  // See plans: the device back to the parent, then paying over the child's page.
  await act(async () => screen.getByText("See plans").click());
  expect(takeDeviceBack).toHaveBeenCalledOnce();
  expect(history.location.pathname).toBe("/family/f1/kids/l1/pay");
});

test("on the child's own sign-in: no pay button; where plans are and Send me a link, with the program's price", async () => {
  vi.mocked(handedChildPage).mockReturnValue(null);
  await mount("first-result", studentMe({ program: "az-esa" }));
  expect(screen.getByText("Wren’s math so far")).toBeTruthy();
  expect(document.querySelectorAll("[data-area]")).toHaveLength(5);
  expect(document.querySelector("[data-first-workbook]")).toBeTruthy();
  expect(plain()).toContain("Keep Wren going with a plan.");
  expect(plain()).toContain(
    "$432.10 a year, paid from your Arizona ESA by invoice.",
  );
  expect(screen.queryByText("See plans")).toBeNull();
  expect(
    screen.getByText("Plans are on your own AMP page at amp.corpora.inc."),
  ).toBeTruthy();
  // One link control: the plan's own, worded for the adult.
  expect(document.querySelectorAll("[data-send-link]")).toHaveLength(1);
  expect(screen.getByText("Send me a link")).toBeTruthy();
  expect(takeDeviceBack).not.toHaveBeenCalled();
});

test("Keep practicing goes back to practice, and the sheet opens again on the child's view", async () => {
  vi.mocked(handedChildPage).mockReturnValue(null);
  const history = await mount("checkpoint", studentMe());
  await act(async () => screen.getByText("Keep practicing").click());
  expect(sheetOf(history.location.state)).toBeNull();
});

test("a covered learner: the grown-up view without a plan, Send a link still there", async () => {
  vi.mocked(handedChildPage).mockReturnValue("/family/f1/kids/l1");
  await mount("checkpoint", studentMe({ hasAccess: true }));
  expect(document.querySelector("[data-grown-up-plan]")).toBeNull();
  expect(plain()).not.toMatch(/\$/);
  expect(screen.getByText("Send a link")).toBeTruthy();
});
