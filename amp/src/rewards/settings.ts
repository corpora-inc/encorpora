import { z } from "zod";
import { SchoolError } from "../schools/contracts.js";
import {
  DAYS_PER_WEEK,
  marketOpenings,
  parseDials,
  rewardVariables,
  type Dials,
} from "./variables.js";

/** A class's reward controls (`amp_reward_class_settings`). A family's are
 * its family class's, so a parent and a teacher use the same ones: the
 * switch, when the market opens, and the dials (variables.ts, `adult`). */
export { marketOpenings };
const weekday = z.number().int().min(0).max(DAYS_PER_WEEK - 1);
const answers = rewardVariables["schedule.practiceAnswers"] as {
  min: number;
  max: number;
};
const dialsSchema = z
  .record(z.string(), z.unknown())
  .transform((raw, ctx) => {
    try {
      return parseDials(raw);
    } catch (error) {
      ctx.addIssue({
        code: "custom",
        message: error instanceof Error ? error.message : String(error),
      });
      return z.NEVER;
    }
  });
export const rewardSettingsSchema = z.strictObject({
  /** Off by default: nothing is earned, shown or written. */
  enabled: z.boolean(),
  /** When the market may open: any time, once the learner has answered
   * `practiceAnswers` problems in their day, or on `marketDays` (0 Sunday). */
  marketOpens: z.enum(marketOpenings),
  marketDays: z.array(weekday).max(DAYS_PER_WEEK),
  practiceAnswers: z.number().int().min(answers.min).max(answers.max),
  /** The adults' choices of the reward variables (`DialId`); a dial not
   * here takes the policy's value. */
  dials: dialsSchema,
});
export type RewardSettings = Omit<
  z.infer<typeof rewardSettingsSchema>,
  "dials"
> & { dials: Dials };
export const DEFAULT_REWARD_SETTINGS: RewardSettings = Object.freeze({
  enabled: rewardVariables["rewards.switch"].default as boolean,
  marketOpens: rewardVariables["schedule.opens"]
    .default as RewardSettings["marketOpens"],
  marketDays: [],
  practiceAnswers: rewardVariables["schedule.practiceAnswers"]
    .default as number,
  dials: {},
}) as RewardSettings;
/** A write names only what changes; `dials` names only the dials that
 * change. */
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
  const next = rewardSettingsSchema.parse({
    ...current,
    ...change,
    dials: { ...current.dials, ...(change.dials ?? {}) },
  }) as RewardSettings;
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
  dials: Record<string, unknown> | null;
};
export function settingsFromRow(row: SettingsRow): RewardSettings {
  return {
    enabled: row.enabled,
    marketOpens: row.market_opens,
    marketDays: row.market_days.map(Number),
    practiceAnswers: row.practice_answers,
    dials: parseDials(row.dials ?? {}),
  };
}

/** What a learner's classes decide together, or null when rewards are off
 * for them. */
export type LearnerRewardSettings = {
  schedules: Pick<
    RewardSettings,
    "marketOpens" | "marketDays" | "practiceAnswers"
  >[];
  /** Each counted class's dials; the strictest choice of each holds
   * (variables.ts `resolveRewardValues`). */
  dials: Dials[];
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
 * turn them on, and its market rule and dials don't apply; an "off" its
 * adults chose still holds. So whoever turned rewards on for a learner can
 * always see the switch and turn it off. Every counted class's market rule
 * must hold, and of each dial the strictest choice holds.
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
  return {
    schedules: on.map(({ marketOpens, marketDays, practiceAnswers }) => ({
      marketOpens,
      marketDays,
      practiceAnswers,
    })),
    dials: on.map((c) => c.dials),
  };
}

/** Whether every class's market rule allows a visit now. */
export function marketScheduleOpen(
  settings: Pick<LearnerRewardSettings, "schedules">,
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

/** Whether a visit could start now, and if not, why: every class's rule,
 * then the day's limit, then the bank against the entry minimum. The one
 * rule the server applies (store.ts) and practice's badge reflects
 * (web/features/market/entrance.ts). */
export type GateReason = "market-closed" | "daily-limit" | "market-locked";
export type MarketGate =
  | { open: true; reason: null }
  | { open: false; reason: GateReason };
export function marketGateOf(input: {
  settings: Pick<LearnerRewardSettings, "schedules">;
  today: { weekday: number; answers: number };
  /** Seconds in the bank now. */
  balance: number;
  entrySeconds: number;
  /** Seconds spent in the learner's day, and the most they may spend. */
  spentToday: number;
  dailyLimit: number | null;
}): MarketGate {
  if (!marketScheduleOpen(input.settings, input.today))
    return { open: false, reason: "market-closed" };
  if (input.dailyLimit !== null && input.spentToday >= input.dailyLimit)
    return { open: false, reason: "daily-limit" };
  if (input.balance < input.entrySeconds)
    return { open: false, reason: "market-locked" };
  return { open: true, reason: null };
}
