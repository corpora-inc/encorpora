/**
 * What practice's points badge offers (docs/rewards.md, "The practice
 * screen"), read only from the server's rewards state: never a guess. The
 * server has already said whether rewards are on for this learner (a class
 * off, a student left off and a policy without points all answer
 * `enabled: false`), whether a visit is open, and whether one may start now
 * (the threshold and the class's opening rule: `market.open` and its
 * `reason`). This only turns that into what the badge shows, so the badge
 * never offers a way in the server would refuse.
 */
export type EntranceInput =
  | { enabled: false }
  | {
      enabled: true;
      balance: number;
      earnedSinceVisit: number;
      entryThreshold: number;
      market: {
        open: boolean;
        reason: "market-off" | "market-closed" | "market-locked" | null;
      };
      visit: { remainingSeconds: number } | null;
    };

export type Entrance =
  /** Rewards are off: practice shows nothing of them. */
  | { kind: "off" }
  /** Points only: this learner's policy has no market. */
  | { kind: "points"; balance: number }
  /** Points and the way to the next visit, which isn't open yet: the ring
   * fills with the points earned since the last visit. `full` when the
   * threshold is met but the class's rule keeps the market shut now. */
  | {
      kind: "progress";
      balance: number;
      earned: number;
      threshold: number;
      /** The share of the threshold earned, 0 to 1. */
      fraction: number;
    }
  /** A visit may start now: the badge is the way in. */
  | { kind: "open"; balance: number }
  /** A visit is open (another tab, a refresh, Back): the way back into it,
   * never a second start. */
  | { kind: "return"; balance: number };

export function entranceOf(state: EntranceInput | undefined): Entrance {
  if (!state || !state.enabled) return { kind: "off" };
  const { balance } = state;
  if (state.visit && state.visit.remainingSeconds > 0)
    return { kind: "return", balance };
  if (state.market.reason === "market-off") return { kind: "points", balance };
  if (state.market.open) return { kind: "open", balance };
  const threshold = Math.max(0, state.entryThreshold);
  const earned = Math.max(0, state.earnedSinceVisit);
  return {
    kind: "progress",
    balance,
    earned,
    threshold,
    fraction: threshold === 0 ? 1 : Math.min(1, earned / threshold),
  };
}

/** What a screen reader hears for the badge: the points, then what the
 * badge does or how far the market is. Never a judgement. */
export function entranceLabel(entrance: Entrance): string {
  if (entrance.kind === "off") return "";
  const points = `${entrance.balance.toLocaleString("en-US")} ${
    entrance.balance === 1 ? "point" : "points"
  }`;
  switch (entrance.kind) {
    case "points":
      return points;
    case "open":
      return `Open the market. ${points}`;
    case "return":
      return `Back to the market. ${points}`;
    case "progress":
      return entrance.earned >= entrance.threshold
        ? `${points}. The market is closed right now`
        : `${points}. ${entrance.earned} of ${entrance.threshold} toward the market`;
  }
}
