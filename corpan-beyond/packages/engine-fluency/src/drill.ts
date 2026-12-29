/**
 * E6 sprint builder. Input: the learner's items with their memory
 * stability. Output: timed rounds over well-known items only, shuffled
 * deterministically by seed so sessions vary but reproduce, plus a recap
 * contract that defers corrective feedback to session end (the host shows
 * misses then, never mid-sprint). Items below the mastery floor are
 * excluded with the reason stated.
 */
import { makeTrace, mulberry32 } from "@corpan-beyond/engine-fsrs";
import type { DecisionTrace } from "@corpan-beyond/schema";
import type { FluencyPolicyConfig } from "./policy.js";

export interface FluencyItem {
  id: string;
  /** Memory stability in days, from the E1 model's state. */
  stabilityDays: number;
}

export interface FluencySessionInput {
  policy: FluencyPolicyConfig;
  seed: number;
  items: readonly FluencyItem[];
  packVersions: Record<string, string>;
  nowMs: number;
}

export interface FluencyRound {
  itemIds: string[];
  secondsPerItem: number;
  trace: DecisionTrace;
}

export interface FluencyExclusion {
  itemId: string;
  reason: string;
}

export interface FluencySession {
  rounds: FluencyRound[];
  /** Feedback contract: the host collects misses during the sprint and
   * shows them only in a recap at session end. */
  recap: { feedback: "delayed"; show: "session-end"; collect: "missed-items" };
  excluded: FluencyExclusion[];
}

export function buildFluencySession(input: FluencySessionInput): FluencySession {
  const { policy, packVersions, nowMs } = input;
  const eligible: FluencyItem[] = [];
  const excluded: FluencyExclusion[] = [];
  for (const item of input.items) {
    if (item.stabilityDays >= policy.masteryFloorStabilityDays) {
      eligible.push(item);
    } else {
      excluded.push({
        itemId: item.id,
        reason:
          `stability ${item.stabilityDays}d below mastery floor ` +
          `${policy.masteryFloorStabilityDays}d: timed pressure stays on known material`,
      });
    }
  }

  // Deterministic order: sort for a stable base, then Fisher-Yates with
  // the seeded PRNG so different seeds give different sprints.
  const pool = [...eligible].sort((a, b) => a.id.localeCompare(b.id));
  const rand = mulberry32(input.seed);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }

  const budget = policy.maxRounds * policy.itemsPerRound;
  for (const item of pool.slice(budget)) {
    excluded.push({
      itemId: item.id,
      reason: `over session budget (${policy.maxRounds} rounds x ${policy.itemsPerRound} items)`,
    });
  }
  const rounds: FluencyRound[] = [];
  for (let r = 0; r < policy.maxRounds; r++) {
    const slice = pool.slice(r * policy.itemsPerRound, (r + 1) * policy.itemsPerRound);
    if (slice.length === 0) break;
    rounds.push({
      itemIds: slice.map((item) => item.id),
      secondsPerItem: policy.secondsPerItem,
      trace: makeTrace(
        { policyVersion: policy.version, packVersions, seed: input.seed, nowMs, domain: "E6" },
        "fluency-sprint",
        r,
      ),
    });
  }
  return {
    rounds,
    recap: { feedback: "delayed", show: "session-end", collect: "missed-items" },
    excluded,
  };
}
