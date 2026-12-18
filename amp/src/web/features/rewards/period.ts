import { localDay } from "../school/classes/time-range";

/** The report's periods, each ending today on this device. */
export type RewardPeriod = "today" | "week" | "month";
const SPAN: Record<RewardPeriod, number> = { today: 1, week: 7, month: 28 };
const DAY = 86_400_000;

export function rewardRange(period: RewardPeriod, today = localDay()) {
  const from = new Date(
    Date.parse(`${today}T00:00:00Z`) - (SPAN[period] - 1) * DAY,
  )
    .toISOString()
    .slice(0, 10);
  return { from, to: today };
}
/** A remembered period, or the week: a stored value that is nonsense
 * recovers, it never errors. */
export const periodOf = (raw: unknown): RewardPeriod =>
  raw === "today" || raw === "month" ? raw : "week";
