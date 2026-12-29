import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { AppError } from "../../../lib/AppError";
import type { RewardsOn, SessionReply } from "../api";

/*
 * Practice's badge after the market (docs/rewards.md, "The market's bar"):
 * "Earn more" with the bank under the entry minimum came back to a badge
 * that still read "Open the market", from the gate cached when the visit
 * began. A tap was refused (409 `market-locked`), and a toast covered the
 * keypad. Now every session answer carries the gate, so the badge is right
 * the moment practice paints; and a stale tap's refusal corrects it
 * quietly, with no toast.
 */

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({
    state: { location: { href: "/practice/l" } },
    navigate: vi.fn(),
  }),
}));
// A read again never lands in these tests: the cache is what the badge shows.
vi.mock("../../../lib/api", () => ({
  request: vi.fn(() => new Promise(() => {})),
}));
// The avatar's drawing is the studio's; here the badge's words are what matter.
vi.mock("../../avatar/AvatarFigure", () => ({ AvatarFigure: () => null }));
const startSession = vi.fn();
vi.mock("../api", async (original) => ({
  ...(await original<object>()),
  startSession: () => startSession(),
}));

const { queryClient, sessionOptions } = await import("../../../lib/query");
const { LayerToolsProvider } = await import("../../../lib/shell-tools");
const { putSession, rewardsKey } = await import("../api");
const { entranceOf } = await import("../entrance");
const { PracticePoints } = await import("../PracticePoints");

const session = { accountId: "family:parent", token: "fixture-token" };

/** The state as it was cached when the visit opened: the gate open. */
function opened(balance: number): RewardsOn {
  return {
    enabled: true,
    policy: "time-bank-v1",
    balance,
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
  } as RewardsOn;
}
const cached = () =>
  queryClient.getQueryData(rewardsKey(session, "l")) as RewardsOn;

let tools: HTMLElement;
beforeEach(() => {
  queryClient.setQueryData(sessionOptions.queryKey, session);
  tools = document.createElement("div");
  document.body.append(tools);
  startSession.mockReset();
});
afterEach(() => {
  cleanup();
  tools.remove();
  queryClient.clear();
  vi.restoreAllMocks();
});

const badge = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <LayerToolsProvider value={tools}>
        <PracticePoints learnerId="l" outcome={null} />
      </LayerToolsProvider>
    </QueryClientProvider>,
  );

test("Earn more below the minimum: the answer's gate is the badge's at once", () => {
  queryClient.setQueryData(rewardsKey(session, "l"), opened(610));
  const saved: SessionReply = {
    session: null,
    ended: "saved",
    balance: 598,
    market: { open: false, reason: "market-locked" },
  };
  putSession(queryClient, session, "l", saved);
  expect(entranceOf(cached()).kind).toBe("progress");
  badge();
  expect(
    screen.getByRole("img", {
      name: "9 of 10 min for games. 1 minute more opens the market",
    }),
  ).toBeTruthy();
  expect(screen.queryByRole("button")).toBeNull();
});

test("an older server's answer with no gate, the visit closed: the state is read again", () => {
  queryClient.setQueryData(rewardsKey(session, "l"), opened(610));
  const read = vi.spyOn(queryClient, "invalidateQueries");
  putSession(queryClient, session, "l", {
    session: null,
    ended: "saved",
    balance: 598,
  });
  expect(read).toHaveBeenCalledWith({ queryKey: rewardsKey(session, "l") });
});

test("a stale tap refused as market-locked corrects the badge quietly: no toast over the keypad", async () => {
  const errors = vi.spyOn(console, "error");
  queryClient.setQueryData(rewardsKey(session, "l"), {
    ...opened(598),
    session: null,
  });
  startSession.mockRejectedValue(
    new AppError(
      "validation",
      "The market opens after a little more practice.",
      false,
      "req-1",
      "market-locked",
      409,
    ),
  );
  badge();
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", {
        name: "Open the market. 9 minutes to play",
      }),
    );
  });
  await vi.waitFor(() =>
    expect(
      screen.getByRole("img", {
        name: "9 of 10 min for games. 1 minute more opens the market",
      }),
    ).toBeTruthy(),
  );
  expect(screen.queryByText(/opens after a little more practice/)).toBeNull();
  expect(document.querySelector("[role=status],[role=alert]")).toBeNull();
  expect(
    errors.mock.calls.some(([first]) =>
      String(first).includes("couldn’t open the market"),
    ),
  ).toBe(false);
});
