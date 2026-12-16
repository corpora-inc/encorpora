/**
 * E1 review policy: everything that is a decision rather than a prediction.
 * The policy is a versioned, validated configuration — never scattered
 * constants — and session planning is deterministic given (policy, seed,
 * inputs). The never-batch rule lives here as a constructive constraint:
 * an introduction batch takes at most one member per confusable set, and
 * queue ordering keeps set-mates at least `minConfusableGap` apart.
 */
import { validateIntroductionBatch } from "@corpan-beyond/schema";
import { mulberry32 } from "./rng.js";

export interface ReviewPolicyConfig {
  version: string;
  /** Target recall probability. Corpus-supported dial range 0.80–0.95. */
  desiredRetention: number;
  maximumIntervalDays: number;
  /** New items introduced per session, before review load shrinks it. */
  newPerSession: number;
  /** Minimum queue distance between members of one confusable set. */
  minConfusableGap: number;
}

export const DEFAULT_POLICY: ReviewPolicyConfig = {
  version: "0.1.0",
  desiredRetention: 0.9,
  maximumIntervalDays: 365,
  newPerSession: 8,
  minConfusableGap: 3,
};

export function validatePolicy(config: ReviewPolicyConfig): string[] {
  const errors: string[] = [];
  if (!/^\d+\.\d+\.\d+$/.test(config.version)) {
    errors.push(`policy version "${config.version}" is not MAJOR.MINOR.PATCH`);
  }
  if (!(config.desiredRetention >= 0.7 && config.desiredRetention <= 0.97)) {
    errors.push(`desiredRetention ${config.desiredRetention} outside [0.7, 0.97]`);
  }
  if (!(config.maximumIntervalDays >= 1 && config.maximumIntervalDays <= 36500)) {
    errors.push(`maximumIntervalDays ${config.maximumIntervalDays} outside [1, 36500]`);
  }
  if (!(Number.isInteger(config.newPerSession) && config.newPerSession >= 0)) {
    errors.push(`newPerSession ${config.newPerSession} must be a non-negative integer`);
  }
  if (!(Number.isInteger(config.minConfusableGap) && config.minConfusableGap >= 1)) {
    errors.push(`minConfusableGap ${config.minConfusableGap} must be a positive integer`);
  }
  return errors;
}

export interface SessionPlanInput {
  policy: ReviewPolicyConfig;
  seed: number;
  /** Due review item ids, ordered most-overdue first by the caller's store. */
  dueReviews: readonly string[];
  /** Candidate new item ids, in curriculum order. */
  newCandidates: readonly string[];
  /** Confusable sets: set id → member item ids. */
  confusableSets: ReadonlyMap<string, readonly string[]>;
  /** Hard cap on queue length (session budget). */
  maxItems: number;
}

export interface PlannedItem {
  id: string;
  mode: "review-due" | "new-intro";
}

export interface SessionPlan {
  queue: PlannedItem[];
  introduced: string[];
  /** Always empty if planning succeeded; populated only by verify(). */
  batchViolations: string[];
}

function setsOf(
  id: string,
  confusableSets: ReadonlyMap<string, readonly string[]>,
): string[] {
  const out: string[] = [];
  for (const [setId, members] of confusableSets) {
    if (members.includes(id)) out.push(setId);
  }
  return out;
}

/**
 * Deterministic session planner. Picks an introduction batch honoring the
 * never-batch rule, merges it with due reviews, and orders the queue so
 * set-mates sit at least `minConfusableGap` apart (greedy with
 * farthest-conflict fallback so planning always terminates).
 */
export function planSession(input: SessionPlanInput): SessionPlan {
  const { policy, confusableSets } = input;
  const rand = mulberry32(input.seed);

  // 1. Introduction batch: at most one member per confusable set.
  const introduced: string[] = [];
  const usedSets = new Set<string>();
  for (const candidate of input.newCandidates) {
    if (introduced.length >= policy.newPerSession) break;
    const memberships = setsOf(candidate, confusableSets);
    if (memberships.some((setId) => usedSets.has(setId))) continue;
    introduced.push(candidate);
    for (const setId of memberships) usedSets.add(setId);
  }

  // 2. Pool: due reviews first (most-overdue first), new items interleaved
  //    at deterministic pseudo-random offsets.
  const pool: PlannedItem[] = input.dueReviews
    .slice(0, input.maxItems)
    .map((id) => ({ id, mode: "review-due" as const }));
  for (const id of introduced) {
    const at = Math.floor(rand() * (pool.length + 1));
    pool.splice(at, 0, { id, mode: "new-intro" });
  }

  // 3. Gap enforcement: greedy pick of the first pool item whose sets have
  //    not appeared in the last (gap - 1) queue positions; if none is
  //    eligible, take the item whose most recent conflict is farthest back.
  const queue: PlannedItem[] = [];
  const lastSeenAt = new Map<string, number>();
  const remaining = [...pool];
  while (remaining.length > 0 && queue.length < input.maxItems) {
    let pick = -1;
    let bestDistance = -1;
    for (const [i, item] of remaining.entries()) {
      const memberships = setsOf(item.id, confusableSets);
      let nearest = Number.POSITIVE_INFINITY;
      for (const setId of memberships) {
        const at = lastSeenAt.get(setId);
        if (at !== undefined) nearest = Math.min(nearest, queue.length - at);
      }
      if (nearest >= policy.minConfusableGap) {
        pick = i;
        break;
      }
      if (nearest > bestDistance) {
        bestDistance = nearest;
        pick = i;
      }
    }
    const [item] = remaining.splice(pick, 1);
    if (!item) break;
    for (const setId of setsOf(item.id, confusableSets)) {
      lastSeenAt.set(setId, queue.length);
    }
    queue.push(item);
  }

  return { queue, introduced, batchViolations: [] };
}

/** Independent check of a plan against the never-batch rule. */
export function verifyPlan(
  plan: SessionPlan,
  confusableSets: ReadonlyMap<string, readonly string[]>,
): string[] {
  return validateIntroductionBatch(plan.introduced, confusableSets);
}
