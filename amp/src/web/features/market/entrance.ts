import { shownWords, type Display } from "./units";

/**
 * What practice's badge offers (docs/rewards.md, "What a child sees"), read
 * only from the server's rewards state: never a guess. The server has
 * already said whether rewards are on for this learner (a class off, a
 * student left off and the none policy all answer `enabled: false`) and
 * whether the market may open now (the bank against the entry minimum,
 * the schedule and the day's limit: `market.open` and its `reason`). This
 * only turns that into what the badge shows, so it never offers a way in
 * the server would refuse.
 */
export type EntranceInput =
  | { enabled: false }
  | {
      enabled: true;
      balance: number;
      entrySeconds: number;
      display: Display;
      market: {
        open: boolean;
        reason: "market-closed" | "daily-limit" | "market-locked" | null;
      };
    };

export type Entrance =
  /** Rewards are off: practice shows nothing of them. */
  | { kind: "off" }
  /** Saving toward the market: the ring fills with the bank toward the
   * entry minimum. */
  | { kind: "progress"; balance: number; fraction: number; display: Display }
  /** Enough in the bank, but the schedule or the day's limit keeps the
   * market shut now. */
  | {
      kind: "closed";
      balance: number;
      reason: "market-closed" | "daily-limit";
      display: Display;
    }
  /** The market may open now: the badge is the way in. */
  | { kind: "open"; balance: number; display: Display };

export function entranceOf(state: EntranceInput | undefined): Entrance {
  if (!state || !state.enabled) return { kind: "off" };
  const { balance, display } = state;
  if (state.market.open) return { kind: "open", balance, display };
  if (state.market.reason === "market-locked") {
    const entry = Math.max(0, state.entrySeconds);
    return {
      kind: "progress",
      balance,
      display,
      fraction: entry === 0 ? 1 : Math.min(1, balance / entry),
    };
  }
  return {
    kind: "closed",
    balance,
    display,
    reason: state.market.reason === "daily-limit" ? "daily-limit" : "market-closed",
  };
}

/** How full the ring is: the share of the way to the entry minimum; full
 * when the bank holds it. */
export function ringOf(entrance: Entrance): number | null {
  switch (entrance.kind) {
    case "progress":
      return entrance.fraction;
    case "open":
    case "closed":
      return 1;
    default:
      return null;
  }
}

/** What a screen reader hears for the badge: the bank, then what the badge
 * does or how far the market is. Never a judgement. */
export function entranceLabel(
  entrance: Entrance,
  entrySeconds = 0,
): string {
  if (entrance.kind === "off") return "";
  const bank = shownWords(entrance.balance, entrance.display);
  switch (entrance.kind) {
    case "open":
      return `Open the market. ${bank}`;
    case "closed":
      return entrance.reason === "daily-limit"
        ? `${bank}. That’s today’s market time`
        : `${bank}. The market is closed right now`;
    case "progress":
      return `${bank}. ${shownWords(
        Math.max(0, entrySeconds - entrance.balance),
        entrance.display,
      )} more open the market`;
  }
}
