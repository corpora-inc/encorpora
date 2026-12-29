import { playWords, savedWords, toPlayWords, wordsToOpen } from "./units";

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
  | { kind: "progress"; balance: number; fraction: number; entry: number }
  /** Enough in the bank, but the schedule or the day's limit keeps the
   * market shut now. */
  | {
      kind: "closed";
      balance: number;
      reason: "market-closed" | "daily-limit";
    }
  /** The market may open now: the badge is the way in. */
  | { kind: "open"; balance: number };

export function entranceOf(state: EntranceInput | undefined): Entrance {
  if (!state || !state.enabled) return { kind: "off" };
  const { balance } = state;
  if (state.market.open) return { kind: "open", balance };
  if (state.market.reason === "market-locked") {
    const entry = Math.max(0, state.entrySeconds);
    return {
      kind: "progress",
      balance,
      entry,
      fraction: entry === 0 ? 1 : Math.min(1, balance / entry),
    };
  }
  return {
    kind: "closed",
    balance,
    reason:
      state.market.reason === "daily-limit" ? "daily-limit" : "market-closed",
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

/**
 * The badge's two lines: the minutes, in the words a parent reads on Today
 * ("3 of 10 min"), and what they are for. `still`: over a paused game, the
 * bank alone.
 */
export function badgeWords(
  entrance: Entrance,
  still = false,
): { amount: string; use: string } {
  if (entrance.kind === "off") return { amount: "", use: "" };
  const amount = playWords(entrance.balance);
  if (still || entrance.kind === "open") return { amount, use: "to play" };
  if (entrance.kind === "closed") return { amount, use: "saved" };
  return {
    amount: savedWords(entrance.balance, entrance.entry),
    use: "for games",
  };
}

/** What a screen reader hears for the badge: the time saved, then what the
 * badge does or how far the market is. Never a judgement. */
export function entranceLabel(entrance: Entrance, still = false): string {
  if (entrance.kind === "off") return "";
  const bank = toPlayWords(entrance.balance);
  if (still) return bank;
  switch (entrance.kind) {
    case "open":
      return `Open the market. ${bank}`;
    case "closed":
      return entrance.reason === "daily-limit"
        ? `${bank}. That’s today’s market time`
        : `${bank}. The market is closed right now`;
    case "progress":
      return `${savedWords(entrance.balance, entrance.entry)} for games. ${wordsToOpen(
        entrance.entry - entrance.balance,
      )}`;
  }
}
