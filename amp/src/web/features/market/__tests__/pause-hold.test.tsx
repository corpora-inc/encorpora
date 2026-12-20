import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { RewardsOn } from "../api";

/*
 * The bar's count while the page says the learner is away (docs/rewards.md,
 * "The market's bar"): the bar's pause, the idle cover, a hidden page,
 * loading, a spend's question, a problem. The server charges nothing then,
 * so the count holds exactly where it was and reads "Paused", and on play
 * it goes on from that number. Before, the page counted down from the
 * server's last answer until the next check-in's answer said away, up to
 * 15 seconds later, then jumped back up.
 */

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({
    history: { location: { state: {} } },
    state: { location: { pathname: "/learners/l/arcade/flip" } },
  }),
}));
// No server answer lands in these tests: the count is this page's alone.
vi.mock("../../../lib/api", () => ({
  request: vi.fn(() => new Promise(() => {})),
}));
vi.mock("../../../lib/keepalive", () => ({
  keepaliveFetch: vi.fn(() => new Promise(() => {})),
}));

const { queryClient, sessionOptions } = await import("../../../lib/query");
const { rewardsKey } = await import("../api");
const { TimeLeft, useMarketSession } = await import("../session");

const session = { accountId: "family:parent", token: "fixture-token" };

function state(): RewardsOn {
  return {
    enabled: true,
    policy: "time-bank-v1",
    balance: 634,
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
      activity: "game:flip",
      active: true,
      standing: "running",
      rate: 1,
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
  } as RewardsOn;
}

function Bar({ active }: { active: boolean }) {
  const view = useMarketSession("l", "game:flip", { active });
  return view.left ? <TimeLeft view={view} /> : null;
}

let visibility: DocumentVisibilityState = "visible";
const setVisible = (shown: boolean) => {
  visibility = shown ? "visible" : "hidden";
  document.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 });
  visibility = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(
    () => visibility,
  );
  queryClient.setQueryData(sessionOptions.queryKey, session);
  queryClient.setQueryData(rewardsKey(session, "l"), state());
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const show = (active: boolean) =>
  render(
    <QueryClientProvider client={queryClient}>
      <Bar active={active} />
    </QueryClientProvider>,
  );
const pass = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });
const shown = () => ({
  time: screen.getByRole("timer").textContent,
  label: screen.getByRole("timer").previousSibling?.textContent,
});

test("paused by the page: the count holds where it was and says Paused, then goes on from there", () => {
  const view = show(true);
  pass(5_000);
  expect(shown()).toEqual({ time: "10:29", label: "Time left" });

  view.rerender(
    <QueryClientProvider client={queryClient}>
      <Bar active={false} />
    </QueryClientProvider>,
  );
  expect(shown()).toEqual({ time: "10:29", label: "Paused" });
  pass(5_000);
  expect(shown()).toEqual({ time: "10:29", label: "Paused" });

  view.rerender(
    <QueryClientProvider client={queryClient}>
      <Bar active />
    </QueryClientProvider>,
  );
  expect(shown()).toEqual({ time: "10:29", label: "Time left" });
  pass(3_000);
  expect(shown()).toEqual({ time: "10:26", label: "Time left" });
});

test("a hidden page holds the count, and coming back goes on from the same number", () => {
  show(true);
  pass(4_000);
  expect(shown().time).toBe("10:30");
  act(() => setVisible(false));
  // A hidden tab's timers barely run: a minute passes with no tick.
  vi.setSystemTime(Date.now() + 60_000);
  act(() => setVisible(true));
  expect(shown()).toEqual({ time: "10:30", label: "Time left" });
  pass(2_000);
  expect(shown().time).toBe("10:28");
});
