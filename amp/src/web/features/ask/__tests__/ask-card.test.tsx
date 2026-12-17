import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { track } from "../../../lib/analytics";
import { meKey, queryClient } from "../../../lib/query";
import { qk } from "../../../lib/keys";
import { AskCard } from "../AskCard";
import { useAskStore } from "../store";

vi.mock("../../../lib/analytics", () => ({ track: vi.fn() }));

/* The ask card says what the offers say: its prices are the server's,
   never the screen's, and a program is named as how the account pays. */

const SESSION = { accountId: "amp|dana", token: "t" };
// Amounts no screen could have written in: only the offers carry them.
const offer = (interval: "year" | "month", amountMinor: number) => ({
  id: interval.repeat(64).slice(0, 64),
  mode: "test",
  currency: "USD",
  amountMinor,
  formattedAmount: "",
  interval,
  learnerCount: 1,
});
const fundingOffer = {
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

function seed({
  used = 30,
  program = null as null | "az-esa",
  asks,
}: {
  used?: number;
  program?: null | "az-esa";
  asks?: "none" | "school";
} = {}) {
  queryClient.setQueryData(["session"], SESSION);
  queryClient.setQueryData(meKey(SESSION.accountId), {
    signedIn: true,
    account: {
      id: SESSION.accountId,
      kind: "provider",
      ...(asks ? { asks } : {}),
    },
    learners: [],
    fundedProgram: program ? { id: program, source: "arrival" } : null,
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
            problems: { total: 100, used, remaining: 100 - used },
            workbooks: {
              total: 5,
              earned: 1,
              made: 1,
              available: 0,
              nextAt: null,
            },
          },
        },
      ],
    },
  });
  queryClient.setQueryData(qk.prices(), {
    available: true,
    offers: [offer("year", 12_345), offer("month", 1_234)],
  });
  queryClient.setQueryData(qk.fundingOffers(), { offers: [fundingOffer] });
}

async function at(path: string, node: ReactNode) {
  const root = createRootRoute();
  const page = createRoute({
    getParentRoute: () => root,
    path: "$",
    component: () => <>{node}</>,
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
  await router.load();
}

beforeEach(() => useAskStore.setState({ dismissed: {} }));
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.mocked(track).mockClear();
});

test("a checkpoint card: what moved, its one line, the plans' own prices bare, and Choose your plan for the learner over this screen", async () => {
  seed();
  queryClient.setQueryData(
    qk.account(SESSION.accountId, "checkpoint", "pip", 30),
    {
      at: 30,
      since: 20,
      answered: 9,
      independent: 7,
      rises: [{ area: "geometry", title: "Geometry", from: 3.2, to: 3.9 }],
      learned: [],
      practiced: [],
    },
  );
  await at("/family/f1", <AskCard moment="30" learnerId="pip" progress />);
  expect(
    await screen.findByText("Pip moved up in Geometry: Grade 3 to Grade 4."),
  ).toBeTruthy();
  expect(
    screen.getByText(
      "Skills Pip learns come back for review, so they stay learned.",
    ),
  ).toBeTruthy();
  // The price alone: the line above says what a plan adds.
  expect(screen.getByText("$123.45 a year or $12.34 a month.")).toBeTruthy();
  expect(screen.queryByText(/Unlimited practice/)).toBeNull();
  expect(
    screen.getByRole("link", { name: "See plans" }).getAttribute("href"),
  ).toBe("/family/f1/pay/pip");
  expect(track).toHaveBeenCalledWith("ask_view", {
    moment: "30",
    persona: "parent",
  });
});

test("a program account reads its refund terms and invoice, and no scholarship line", async () => {
  seed({ program: "az-esa", used: 60 });
  await at("/family/f1", <AskCard moment="60" learnerId="pip" />);
  expect(
    await screen.findByText(
      "$432.10 a year, paid from your Arizona ESA by invoice.",
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/money‑back guarantee/)).toBeNull();
  cleanup();
  seed({ program: "az-esa", used: 92 });
  await at("/family/f1", <AskCard moment="90" learnerId="pip" />);
  expect(await screen.findByText("Pip has 8 free problems left.")).toBeTruthy();
  expect(screen.queryByText(/Cost in the way/)).toBeNull();
  cleanup();
  seed({ used: 92 });
  await at("/family/f1", <AskCard moment="90" learnerId="pip" />);
  const fact = await screen.findByText(/Cost in the way\? Write to us at/);
  expect(fact.textContent).toBe(
    "Pip has 8 free problems left. Cost in the way? Write to us at support@corpora.inc.",
  );
  expect(fact.querySelector("a")?.getAttribute("href")).toBe(
    "mailto:support@corpora.inc",
  );
});

test("an account that pays with a program sees its invoice, never an approval", async () => {
  seed({ program: "az-esa" });
  await at("/family/f1", <AskCard moment="first-result" learnerId="pip" />);
  expect(
    await screen.findByText(
      "Unlimited practice and workbooks: $432.10 a year, paid from your Arizona ESA by invoice.",
    ),
  ).toBeTruthy();
  expect(screen.queryByText(/approved|covered|guarantee/i)).toBeNull();
});

test("Not now sets it aside, and says so once", async () => {
  seed();
  await at("/family/f1", <AskCard moment="first-result" learnerId="pip" />);
  fireEvent.click(await screen.findByRole("button", { name: "Not now" }));
  expect(screen.queryByRole("link", { name: "See plans" })).toBeNull();
  expect(track).toHaveBeenCalledWith("ask_dismiss", {
    moment: "first-result",
    persona: "parent",
  });
});

test("nothing for an account the asks leave out, or the wrong milestone", async () => {
  seed({ asks: "none" });
  await at("/family/f1", <AskCard moment="first-result" learnerId="pip" />);
  expect(screen.queryByText(/Keep Pip going/)).toBeNull();
  cleanup();
  // Not the learner's checkpoint: at 30, the 50 card is not theirs.
  seed({ used: 30 });
  await at("/family/f1", <AskCard moment="50" learnerId="pip" />);
  expect(screen.queryByText(/free problems left/)).toBeNull();
  expect(track).not.toHaveBeenCalled();
});
