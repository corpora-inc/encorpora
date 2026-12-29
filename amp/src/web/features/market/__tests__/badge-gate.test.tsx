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

// The router's own word for whether another screen is loading.
let routerStatus: "idle" | "pending" = "idle";
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({
    state: { location: { href: "/practice/l" } },
    navigate: vi.fn(),
  }),
  useRouterState: ({
    select,
  }: {
    select: (state: { status: string }) => unknown;
  }) => select({ status: routerStatus }),
}));
// A read again never lands in these tests: the cache is what the badge shows.
vi.mock("../../../lib/api", () => ({
  request: vi.fn(() => new Promise(() => {})),
}));
// The avatar's drawing is the studio's; here the badge's words are what
// matter, and whose outfit it wears.
vi.mock("../../avatar/AvatarFigure", () => ({
  AvatarFigure: ({ outfit }: { outfit: unknown }) => (
    <i data-outfit={JSON.stringify(outfit)} />
  ),
}));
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
  routerStatus = "idle";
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
      name: "598 points. 2 points more open the market",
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
      screen.getByRole("button", { name: "Open the market. 598 points" }),
    );
  });
  await vi.waitFor(() =>
    expect(
      screen.getByRole("img", {
        name: "598 points. 2 points more open the market",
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

/*
 * Back from a child's practice on a parent's device (founder, 2026-12-29:
 * "the avatar switches for a second before it goes back to the family
 * page"). The device goes back to the parent as the parent's screen loads
 * (lib/family-practice-history.ts), so the session in the cache is the
 * parent's while practice is still up. The badge read again under it, had
 * nothing yet, and drew nobody's avatar until the screen changed.
 */
/** The session in the cache changes, and every reader of it has drawn. */
const become = (next: typeof session) =>
  act(async () => {
    queryClient.setQueryData(sessionOptions.queryKey, next);
    await new Promise((done) => setTimeout(done, 0));
  });

test("the device going back to a parent: the badge stays the child's while the parent's screen loads", async () => {
  const { request } = await import("../../../lib/api");
  const parent = { accountId: "family:grown-up", token: "parent-token" };
  queryClient.setQueryData(rewardsKey(session, "l"), {
    ...opened(969),
    session: null,
    inventory: ["hair-sky-coils"],
    equipped: { hair: "hair-sky-coils" },
  });
  badge();
  const outfit = () =>
    tools.querySelector("[data-outfit]")?.getAttribute("data-outfit");
  const worn = outfit();
  expect(worn).toContain("hair-sky-coils");
  expect(
    screen.getByRole("button", { name: "Open the market. 969 points" }),
  ).toBeTruthy();
  vi.mocked(request).mockClear();

  // Back: the parent's screen is loading, and the session is already theirs.
  routerStatus = "pending";
  await become(parent);
  expect(outfit()).toBe(worn);
  expect(
    screen.getByRole("button", { name: "Open the market. 969 points" }),
  ).toBeTruthy();
  // Nothing of the child's is asked for under the parent's sign-in.
  expect(queryClient.getQueryState(rewardsKey(parent, "l"))).toBeUndefined();
  expect(request).not.toHaveBeenCalled();
});
