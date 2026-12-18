import { z } from "zod";
import { rarities, type RewardItem } from "./catalog.js";

/**
 * Every number in the reward economy (docs/rewards.md), as one validated,
 * frozen, versioned object, the pattern of `learning/frontier-policy.ts`.
 * A learner or a class is assigned a policy by version
 * (`amp_reward_policy_assignments`); each ledger row records the version
 * that paid it. A policy never changes once published: a new number is a new
 * version.
 */
const points = z.number().int().min(0).max(100);
const multiplier = z.number().finite().min(0).max(1);
export const rewardPolicySchema = z
  .object({
    schemaVersion: z.literal(1),
    version: z
      .string()
      .min(1)
      .max(100)
      .regex(/^[a-z0-9][a-z0-9.-]*$/),
    earn: z
      .object({
        /** A correct in-app answer, with or without a hint or a lesson:
         * help is never penalized. */
        correct: points,
        /** A correct answer whose previous answer on the same skill was a
         * miss. Paid on top of `correct`. */
        correctAfterMiss: points,
        /** A correct answer after the problem's lesson or film was opened.
         * Paid on top of `correct`; a film with no answer pays nothing. */
        lessonThenCorrect: points,
        /** A day's session: the learner answers `answers` problems in their
         * day. Paid once a day. */
        sessionFinished: z
          .object({ points, answers: z.number().int().min(1).max(500) })
          .strict(),
        /** Practicing on `days` different days of the learner's week
         * (Monday start). Paid once a week. */
        activeDays: z
          .object({ points, days: z.number().int().min(1).max(7) })
          .strict(),
      })
      .strict(),
    /** Rapid guessing earns less. A floor that trips multiplies the answer's
     * points by its `multiplier`, rounded down; both may trip. */
    integrity: z
      .object({
        /** Answered within `seconds` of the problem being served or of the
         * previous answer, whichever is later. */
        pace: z
          .object({
            seconds: z.number().finite().min(0).max(60),
            multiplier,
          })
          .strict(),
        /** Fewer than `minCorrectShare` of the previous `window` answers
         * correct (only once there are `window` of them). */
        accuracy: z
          .object({
            window: z.number().int().min(1).max(100),
            minCorrectShare: z.number().finite().min(0).max(1),
            multiplier,
          })
          .strict(),
      })
      .strict(),
    market: z
      .object({
        /** False: no market at all (the `none` comparison). */
        enabled: z.boolean(),
        /** Points earned since the last visit began that open the market. */
        entryThreshold: z.number().int().min(0).max(10_000),
        /** One clock for the whole visit: shop, avatar studio and games. */
        visitMinutes: z.number().int().min(1).max(120),
        /** Price = round(base price × rarity multiplier × all), at least 1
         * unless the base price is 0. */
        priceMultiplier: z
          .object({
            all: z.number().finite().min(0.1).max(10),
            rarity: z
              .object(
                Object.fromEntries(
                  rarities.map((rarity) => [
                    rarity,
                    z.number().finite().min(0.1).max(10),
                  ]),
                ) as Record<(typeof rarities)[number], z.ZodNumber>,
              )
              .strict(),
          })
          .strict(),
      })
      .strict(),
    games: z
      .object({
        /** Points per minute of game time. */
        pointsPerMinute: z.number().int().min(1).max(1_000),
        /** Game minutes a learner may buy in their day, across visits. */
        dailyCapMinutes: z.number().int().min(0).max(240),
      })
      .strict(),
  })
  .strict();
export type RewardParameters = z.infer<typeof rewardPolicySchema>;
type Frozen<T> = T extends object
  ? { readonly [K in keyof T]: Frozen<T[K]> }
  : T;
export type RewardPolicy = Frozen<RewardParameters>;
const compiled = new WeakSet<object>();
function freeze<T>(value: T): Frozen<T> {
  if (value !== null && typeof value === "object") {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value as Frozen<T>;
}
/** Validates and freezes. Save the source JSON with experiment results. */
export function createRewardPolicy(input: unknown): RewardPolicy {
  const policy = freeze(rewardPolicySchema.parse(structuredClone(input)));
  compiled.add(policy);
  return policy;
}
export function assertRewardPolicy(policy: RewardPolicy): void {
  if (!compiled.has(policy))
    throw new Error("Use createRewardPolicy to validate reward parameters");
}

/** The starting dials (build plan, 2026-12-06): one point per correct
 * answer with or without help, the market opens after 20 points earned
 * since the last visit, one 10-minute clock for the visit, game time a point
 * a minute. The other earn rules exist and pay nothing. */
export const DEFAULT_REWARD_POLICY = createRewardPolicy({
  schemaVersion: 1,
  version: "rewards-default-v1",
  earn: {
    correct: 1,
    correctAfterMiss: 0,
    lessonThenCorrect: 0,
    sessionFinished: { points: 0, answers: 20 },
    activeDays: { points: 0, days: 3 },
  },
  integrity: {
    pace: { seconds: 2, multiplier: 0 },
    accuracy: { window: 10, minCorrectShare: 0.2, multiplier: 0 },
  },
  market: {
    enabled: true,
    entryThreshold: 20,
    visitMinutes: 10,
    priceMultiplier: {
      all: 1,
      rarity: { common: 1, uncommon: 1, rare: 1, epic: 1, legendary: 1 },
    },
  },
  games: { pointsPerMinute: 1, dailyCapMinutes: 20 },
} satisfies RewardParameters);

/** No points and no market: the comparison condition. */
export const NONE_REWARD_POLICY = createRewardPolicy({
  ...structuredClone(DEFAULT_REWARD_POLICY),
  version: "rewards-none-v1",
  earn: {
    correct: 0,
    correctAfterMiss: 0,
    lessonThenCorrect: 0,
    sessionFinished: { points: 0, answers: 20 },
    activeDays: { points: 0, days: 3 },
  },
  market: { ...structuredClone(DEFAULT_REWARD_POLICY.market), enabled: false },
} satisfies RewardParameters);

/** Every published policy, by version. An assignment names one of these. */
export const rewardPolicies: ReadonlyMap<string, RewardPolicy> = new Map(
  [DEFAULT_REWARD_POLICY, NONE_REWARD_POLICY].map((policy) => [
    policy.version,
    policy,
  ]),
);
export function rewardPolicy(version: string): RewardPolicy {
  const policy = rewardPolicies.get(version);
  if (!policy) throw new Error(`Unknown reward policy: ${version}`);
  return policy;
}

/** Whether a policy gives a learner anything at all. */
export const policyActive = (policy: RewardPolicy) =>
  policy.market.enabled ||
  policy.earn.correct > 0 ||
  policy.earn.correctAfterMiss > 0 ||
  policy.earn.lessonThenCorrect > 0 ||
  policy.earn.sessionFinished.points > 0 ||
  policy.earn.activeDays.points > 0;

/** An item's price under a policy: 0 for a starter, otherwise at least 1. */
export function itemPrice(item: RewardItem, policy: RewardPolicy): number {
  if (item.basePrice === 0) return 0;
  const { all, rarity } = policy.market.priceMultiplier;
  return Math.max(1, Math.round(item.basePrice * rarity[item.rarity] * all));
}

/** What a learner's screen needs to know about their policy. */
export function policySummary(policy: RewardPolicy) {
  return {
    version: policy.version,
    pointsPerCorrect: policy.earn.correct,
    market: policy.market.enabled,
    entryThreshold: policy.market.entryThreshold,
    visitMinutes: policy.market.visitMinutes,
    gamePointsPerMinute: policy.games.pointsPerMinute,
    dailyGameMinutes: policy.games.dailyCapMinutes,
  };
}
export type RewardPolicySummary = ReturnType<typeof policySummary>;
