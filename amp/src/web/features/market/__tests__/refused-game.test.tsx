import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AppError } from "../../../lib/AppError";
import type { RewardsOn } from "../api";

/*
 * An adult turned a game off (docs/rewards.md, "Adults choose the games"),
 * and the learner's visit went on elsewhere: another tab opened the market.
 * Back on the game's page, the server refuses its word (404
 * `game-not-found`) with a visit still open. The page must stop the game:
 * before, any open visit was enough, and the game played on for nothing.
 */
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({
    history: { location: { state: {} } },
    state: { location: { pathname: "/learners/l/arcade/flip" } },
  }),
}));
const request = vi.fn();
vi.mock("../../../lib/api", () => ({
  request: (...args: unknown[]) => request(...args),
}));
vi.mock("../../../lib/keepalive", () => ({
  keepaliveFetch: vi.fn(() => new Promise(() => {})),
}));

const { queryClient, sessionOptions } = await import("../../../lib/query");
const { rewardsKey } = await import("../api");
const { useMarketSession } = await import("../session");

const session = { accountId: "family:parent", token: "fixture-token" };
const visit = {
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
};
const state = {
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
  session: visit,
  ended: null,
  today: { spentSeconds: 0, limitSeconds: null },
  inventory: [],
  equipped: {},
} as unknown as RewardsOn;

function Page() {
  const view = useMarketSession("l", "game:flip", { active: true });
  return <p>{view.refused ? "refused" : view.open ? "open" : "closed"}</p>;
}

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 });
  vi.spyOn(console, "error").mockImplementation(() => {});
  queryClient.setQueryData(sessionOptions.queryKey, session);
  queryClient.setQueryData(rewardsKey(session, "l"), state);
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test("the server refuses the game's word: the page knows, until the game is on again", async () => {
  let off = true;
  request.mockImplementation(async () => {
    if (off)
      throw new AppError(
        "unavailable",
        "That game isn’t in the arcade.",
        false,
        null,
        "game-not-found",
        404,
      );
    return {
      session: { ...visit, activity: "game:flip" },
      ended: null,
      balance: 634,
      market: { open: true, reason: null },
    };
  });
  render(
    <QueryClientProvider client={queryClient}>
      <Page />
    </QueryClientProvider>,
  );
  await act(() => vi.advanceTimersByTimeAsync(100));
  expect(screen.getByText("refused")).toBeTruthy();
  off = false;
  await act(() => vi.advanceTimersByTimeAsync(15_100));
  expect(screen.getByText("open")).toBeTruthy();
});
