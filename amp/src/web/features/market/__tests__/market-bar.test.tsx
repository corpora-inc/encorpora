import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { RewardsOn } from "../api";
import type { MarketView } from "../session";
import { bankWords } from "../units";

/*
 * The market's screens end the app's bar with the time left and the one way
 * back to practice (founder, 2026-12-18), in words the learner's values
 * choose (`copy.backToPractice`): "Earn more" unless an experiment says
 * otherwise. The press ends the visit and goes back to the problem that was
 * open. Nothing of it is in the screen's own content. With no visit open,
 * an overlay says why, with the one step that works.
 */
const navigate = vi.fn();
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({
    history: { location: { state: {}, href: "/learners/l/market" }, back() {} },
    navigate,
  }),
  Link: ({ children }: { children: unknown }) => (
    <a href="#">{children as never}</a>
  ),
}));
const endSession = vi.fn();
const startSession = vi.fn();
vi.mock("../api", async (original) => ({
  ...(await original<object>()),
  endSession: () => endSession(),
  startSession: () => startSession(),
}));

const { queryClient, sessionOptions } = await import("../../../lib/query");
const { useShellSlots } = await import("../../../lib/shell-slots");
const { MarketBar } = await import("../session");

const PRACTICE = "/practice/l";
const session = { accountId: "school:student", token: "st_fixture" };

function state(over: Partial<RewardsOn> = {}): RewardsOn {
  return {
    enabled: true,
    policy: "time-bank-v1",
    balance: 600,
    display: { unit: "points", pointsPerSecond: 1 },
    copy: { backToPractice: "Earn more" },
    earn: {
      basis: "right-answers",
      secondsPerRightAnswer: 60,
      secondsPerActiveMinute: 60,
    },
    entrySeconds: 600,
    market: { open: true, reason: null },
    session: {
      id: "visit-1",
      activity: "hub",
      active: true,
      standing: "running",
      rate: 0.25,
      limitLeftSeconds: null,
      ranOut: null,
      graceSeconds: null,
      checkInSeconds: 15,
      problemHoldSeconds: null,
    },
    ended: null,
    today: { spentSeconds: 0, limitSeconds: null },
    inventory: [],
    equipped: {},
    ...over,
  } as RewardsOn;
}
function view(on: RewardsOn | null): MarketView {
  return {
    learnerId: "l",
    activity: "hub",
    on,
    read: true,
    open: on?.session ?? null,
    refused: false,
    left: on?.session
      ? {
          seconds: 2400,
          bank: on.balance,
          grace: null,
          counting: true,
          startsIn: 0,
        }
      : null,
    practice: PRACTICE,
  };
}

let end: HTMLElement;
beforeEach(() => {
  queryClient.setQueryData(sessionOptions.queryKey, session);
  end = document.createElement("div");
  end.setAttribute("data-market-end", "");
  document.body.append(end);
  useShellSlots.getState().setMarketEnd(end);
  navigate.mockClear();
  endSession.mockReset();
  startSession.mockReset();
});
afterEach(() => {
  cleanup();
  useShellSlots.getState().setMarketEnd(null);
  end.remove();
  queryClient.clear();
});

function show(on: RewardsOn | null, shown: MarketView = view(on)) {
  return render(
    <QueryClientProvider client={queryClient}>
      <main data-testid="screen">
        <MarketBar view={shown} />
      </main>
    </QueryClientProvider>,
  );
}

test("the time left and Earn more are the bar's end, and nothing in the screen", () => {
  show(state());
  const bar = within(end);
  // 600 seconds in the bank are 10 minutes of games here too, though the
  // hub spends a quarter second each second: the number a parent reads.
  expect(bar.getByRole("timer").textContent).toBe("10:00");
  expect(bar.getByText("Time left")).toBeTruthy();
  expect(bar.getByRole("button", { name: "Earn more" })).toBeTruthy();
  const screenOwn = screen.getByTestId("screen");
  expect(screenOwn.textContent).toBe("");
  expect(screen.queryByText("Save time")).toBeNull();
  expect(screen.queryByText(/Sign out/)).toBeNull();
});

test("the words are the learner's values': each of the experiment's choices", () => {
  for (const words of ["Back to earning", "Save time", "Earn more"] as const) {
    cleanup();
    show(state({ copy: { backToPractice: words } }));
    expect(within(end).getByRole("button").textContent).toBe(words);
  }
});

test("the press ends the visit and goes back to the problem that was open", async () => {
  endSession.mockResolvedValue({ session: null, ended: "saved", balance: 590 });
  show(state());
  await act(async () => {
    fireEvent.click(within(end).getByRole("button", { name: "Earn more" }));
  });
  await vi.waitFor(() => expect(endSession).toHaveBeenCalledTimes(1));
  await vi.waitFor(() =>
    expect(navigate).toHaveBeenCalledWith({ href: PRACTICE, replace: true }),
  );
  // Leaving: the visit's end is not news to show on the way.
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("a day's limit under the bank is what is left today", () => {
  const on = state();
  const left = view(on).left!;
  show(on, { ...view(on), left: { ...left, seconds: 1200 } });
  expect(within(end).getByRole("timer").textContent).toBe("5:00");
  expect(within(end).getByText("Left today")).toBeTruthy();
});

test("the bank's words hold the points and the time of games they are", () => {
  const points = { unit: "points", pointsPerSecond: 1 } as const;
  expect(bankWords(600, points)).toBe("600 points · 10 minutes of games");
  expect(bankWords(75, points)).toBe("75 points · 1 minute of games");
  expect(bankWords(40, points)).toBe("40 points · under 1 minute of games");
  expect(bankWords(0, points)).toBe("0 points · 0 minutes of games");
  expect(bankWords(600, { ...points, unit: "minutes" })).toBe(
    "10 minutes of games",
  );
});

test("paused, the last round and a free place show in the same box", () => {
  const on = state();
  const left = view(on).left!;
  show(on, { ...view(on), left: { ...left, counting: false } });
  expect(within(end).getByText("Paused")).toBeTruthy();
  cleanup();
  show(on, { ...view(on), left: { ...left, seconds: 0, grace: 14 } });
  expect(within(end).getByText("Last round")).toBeTruthy();
  expect(within(end).getByRole("timer").textContent).toBe("0:14");
  cleanup();
  show(on, { ...view(on), left: { ...left, seconds: null } });
  expect(within(end).getByText("Free")).toBeTruthy();
  expect(within(end).getByRole("button", { name: "Earn more" })).toBeTruthy();
});

test("with no visit open, an overlay says so with the step that works", async () => {
  startSession.mockReturnValue(new Promise(() => {}));
  show(state({ session: null }));
  const note = await screen.findByRole("dialog", { name: "Market" });
  expect(within(note).getByText("You have 10 minutes to play.")).toBeTruthy();
  fireEvent.click(
    within(note).getByRole("button", { name: "Open the market" }),
  );
  await vi.waitFor(() => expect(startSession).toHaveBeenCalledTimes(1));
  // The bar's end holds its place; its press is straight back to practice.
  expect(end.querySelector("[data-market-time='none']")).toBeTruthy();
  expect(
    within(end).getByRole("button", { name: "Earn more", hidden: true }),
  ).toBeTruthy();
});

test("rewards turned off under the page: the bar's end is empty", () => {
  show(null);
  expect(end.textContent).toBe("");
});

test("below the minimum, the way back to practice has the bar's own words", async () => {
  for (const words of ["Earn more", "Save time"] as const) {
    cleanup();
    show(
      state({
        session: null,
        balance: 439,
        market: { open: false, reason: "market-locked" },
        copy: { backToPractice: words },
      }),
    );
    const note = await screen.findByRole("dialog", { name: "Market" });
    expect(
      within(note).getByText("3 minutes more open the market."),
    ).toBeTruthy();
    expect(within(note).getByText(words)).toBeTruthy();
    expect(within(note).queryByText("Practice")).toBeNull();
  }
});
