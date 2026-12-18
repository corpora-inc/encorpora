import { z } from "zod";
import { SchoolError } from "../schools/contracts.js";

/** A class's reward controls (`amp_reward_class_settings`). A family's are
 * its family class's, so a parent and a teacher use the same ones. */
export const marketOpenings = ["always", "after-practice", "days"] as const;
const weekday = z.number().int().min(0).max(6);
export const rewardSettingsSchema = z.strictObject({
  /** Off by default: nothing is earned, shown or written. */
  enabled: z.boolean(),
  /** When the market may open: any time, once the learner has answered
   * `practiceAnswers` problems in their day, or on `marketDays` (0 Sunday). */
  marketOpens: z.enum(marketOpenings),
  marketDays: z.array(weekday).max(7),
  practiceAnswers: z.number().int().min(1).max(500),
  /** Game minutes a day; null leaves the policy's cap. */
  dailyPlayMinutes: z.number().int().min(0).max(240).nullable(),
});
export type RewardSettings = z.infer<typeof rewardSettingsSchema>;
export const DEFAULT_REWARD_SETTINGS: RewardSettings = Object.freeze({
  enabled: false,
  marketOpens: "always",
  marketDays: [],
  practiceAnswers: 20,
  dailyPlayMinutes: null,
}) as RewardSettings;
/** A write names only what changes. */
export const rewardSettingsWriteSchema = rewardSettingsSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, "empty");

/** Applies a write to what a class has, or throws when the result can't
 * work (set days with no day). */
export function applyRewardSettings(
  current: RewardSettings,
  raw: unknown,
): RewardSettings {
  const change = rewardSettingsWriteSchema.parse(raw);
  const next = rewardSettingsSchema.parse({ ...current, ...change });
  next.marketDays = [...new Set(next.marketDays)].sort();
  if (next.marketOpens === "days" && next.marketDays.length === 0)
    throw new SchoolError(400, "market_days_required");
  return next;
}

/** The class-scope key, in `amp_scope_settings` beside the classroom
 * settings, listing the roster people an adult left off rewards. Like the
 * standings' `leftOff` (schools/classroom-settings.ts): `resolveSettings`
 * reads only its own keys, and every writer there keeps the others. Left off
 * in any of their classes, a learner has rewards off. */
export const REWARDS_LEFT_OFF_KEY = "rewardsLeftOff";

export type SettingsRow = {
  enabled: boolean;
  market_opens: RewardSettings["marketOpens"];
  market_days: number[];
  practice_answers: number;
  daily_play_minutes: number | null;
};
export function settingsFromRow(row: SettingsRow): RewardSettings {
  return {
    enabled: row.enabled,
    marketOpens: row.market_opens,
    marketDays: row.market_days.map(Number),
    practiceAnswers: row.practice_answers,
    dailyPlayMinutes: row.daily_play_minutes,
  };
}

/** What a learner's classes decide together, or null when rewards are off
 * for them. */
export type LearnerRewardSettings = {
  schedules: Pick<
    RewardSettings,
    "marketOpens" | "marketDays" | "practiceAnswers"
  >[];
  dailyPlayMinutes: number | null;
};
/** One of a learner's classes as their rewards read it: its stored controls
 * (null when its adults never set them), whether rewards are open to it
 * (`AMP_REWARDS`, availability.ts), and whether its adults left this learner
 * off. */
export type ClassRewardVote = {
  settings: RewardSettings | null;
  available: boolean;
  leftOff: boolean;
};
/**
 * Rewards are on for a learner when at least one class open to rewards
 * turned them on, and none of their classes turned them off or left them
 * off. A class whose adults never set the switch neither turns rewards on
 * nor blocks them. A class rewards aren't open to counts as off: it cannot
 * turn them on, and its market rule and cap don't apply; an "off" its adults
 * chose still holds. So whoever turned rewards on for a learner can always
 * see the switch and turn it off. Every counted class's market rule must
 * hold, and the smallest play cap wins.
 */
export function learnerRewardSettings(
  classes: readonly ClassRewardVote[],
): LearnerRewardSettings | null {
  if (classes.some((c) => c.leftOff || c.settings?.enabled === false))
    return null;
  const on = classes
    .filter((c) => c.available && c.settings?.enabled)
    .map((c) => c.settings!);
  if (!on.length) return null;
  const caps = on
    .map((c) => c.dailyPlayMinutes)
    .filter((cap): cap is number => cap !== null);
  return {
    schedules: on.map(({ marketOpens, marketDays, practiceAnswers }) => ({
      marketOpens,
      marketDays,
      practiceAnswers,
    })),
    dailyPlayMinutes: caps.length ? Math.min(...caps) : null,
  };
}

/** Whether every class's market rule allows a visit now. */
export function marketScheduleOpen(
  settings: LearnerRewardSettings,
  today: { weekday: number; answers: number },
): boolean {
  return settings.schedules.every((rule) =>
    rule.marketOpens === "always"
      ? true
      : rule.marketOpens === "days"
        ? rule.marketDays.includes(today.weekday)
        : today.answers >= rule.practiceAnswers,
  );
}

/** Whether a visit could start now, and if not, why: the policy's market,
 * every class's rule, then the points earned since the last visit began.
 * The one rule the server applies (store.ts `marketGate`) and practice's
 * badge reflects (web/features/market/entrance.ts). */
export type MarketGate =
  | { open: true; reason: null }
  | {
      open: false;
      reason: "market-off" | "market-closed" | "market-locked";
    };
export function marketGateOf(input: {
  marketEnabled: boolean;
  entryThreshold: number;
  settings: LearnerRewardSettings;
  today: { weekday: number; answers: number };
  earnedSinceVisit: number;
}): MarketGate {
  if (!input.marketEnabled) return { open: false, reason: "market-off" };
  if (!marketScheduleOpen(input.settings, input.today))
    return { open: false, reason: "market-closed" };
  if (input.earnedSinceVisit < input.entryThreshold)
    return { open: false, reason: "market-locked" };
  return { open: true, reason: null };
}
