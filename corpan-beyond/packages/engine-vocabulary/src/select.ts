/**
 * E12 introduction selection. Frequency order is the backbone; a lexeme
 * cognate with a weighty donor from the merged plan is pulled forward
 * (cognate-aware acceleration); the never-batch rule (T1) is enforced
 * constructively: at most one member of any confusable set per batch,
 * deferred set-mates stay in rank order for later batches. Deterministic
 * given (policy, inputs); every pick carries a decision trace.
 */
import { makeTrace } from "@corpan-beyond/engine-fsrs";
import type { MergedPlan } from "@corpan-beyond/personalization";
import {
  validateIntroductionBatch,
  type DecisionTrace,
  type LanguageCode,
} from "@corpan-beyond/schema";
import type { Lexeme } from "./lexeme.js";
import type { VocabularyPolicyConfig } from "./policy.js";

export interface VocabularySelectionInput {
  policy: VocabularyPolicyConfig;
  /** Lexemes not yet introduced, any order. */
  candidates: readonly Lexeme[];
  /** Ids the learner already has (introduced or credited). */
  known: ReadonlySet<string>;
  /** Merged plan; donor weights drive cognate acceleration. Absent plan
   * means no acceleration, plain frequency order. */
  plan?: MergedPlan;
  /** Pack versions pinned for the decision trace. */
  packVersions: Record<string, string>;
  /** Clock for trace ids; selection itself never reads the clock. */
  nowMs: number;
}

export interface VocabularyPick {
  lexeme: Lexeme;
  /** Rank after cognate acceleration; equals frequencyRank when none. */
  effectiveRank: number;
  /** The donor that accelerated this pick, when one did. */
  acceleratedBy?: LanguageCode;
  /** The default-shipping exploit action behind the acceleration; links
   * the pick to that action's grade and refs in the plan. */
  acceleratedByProperty?: string;
  trace: DecisionTrace;
}

export interface VocabularySelection {
  batch: VocabularyPick[];
  /** Candidates deferred by the never-batch rule, in rank order; they lead
   * the next batch's consideration. */
  deferred: Lexeme[];
  /** Violations from the schema validator; empty by construction. */
  neverBatchViolations: string[];
}

/** The strongest acceleration-eligible action per donor language. Only
 * actions that may drive a DEFAULT may accelerate (the evidence law: a
 * flag-gated hypothesis never changes selection silently), only exploit
 * actions count (a contrast action is an interference warning, not an
 * asset), and only lexicon-scoped ones (E3/E12) speak for vocabulary. */
export interface DonorStrength {
  weight: number;
  /** The plan action behind the weight; the audit pointer to its grade
   * and refs. */
  propertyId: string;
}

const LEXICON_ENGINES = new Set(["E3", "E12"]);

export function donorWeights(
  plan: MergedPlan | undefined,
): Map<LanguageCode, DonorStrength> {
  const weights = new Map<LanguageCode, DonorStrength>();
  if (!plan) return weights;
  for (const action of plan.actions) {
    if (action.kind !== "exploit") continue;
    if (action.shipMode !== "default") continue;
    if (!action.engines.some((e) => LEXICON_ENGINES.has(e))) continue;
    const current = weights.get(action.donor);
    if (!current || action.weight > current.weight) {
      weights.set(action.donor, {
        weight: action.weight,
        propertyId: action.propertyId,
      });
    }
  }
  return weights;
}

interface Ranked {
  lexeme: Lexeme;
  effectiveRank: number;
  acceleratedBy?: LanguageCode;
  acceleratedByProperty?: string;
}

export function selectIntroductionBatch(
  input: VocabularySelectionInput,
): VocabularySelection {
  const { policy, known, packVersions, nowMs } = input;
  const weights = donorWeights(input.plan);

  const ranked: Ranked[] = input.candidates
    .filter((lexeme) => !known.has(lexeme.id))
    .map((lexeme) => {
      let bestDonor: LanguageCode | undefined;
      let bestProperty: string | undefined;
      let bestWeight = 0;
      for (const donor of lexeme.cognateWith ?? []) {
        const strength = weights.get(donor);
        if (strength && strength.weight > bestWeight) {
          bestWeight = strength.weight;
          bestDonor = donor;
          bestProperty = strength.propertyId;
        }
      }
      const factor = 1 - policy.cognateBoost * bestWeight;
      return {
        lexeme,
        effectiveRank: lexeme.frequencyRank * factor,
        ...(bestDonor !== undefined && policy.cognateBoost > 0
          ? {
              acceleratedBy: bestDonor,
              ...(bestProperty !== undefined
                ? { acceleratedByProperty: bestProperty }
                : {}),
            }
          : {}),
      };
    })
    .sort(
      (a, b) =>
        a.effectiveRank - b.effectiveRank ||
        a.lexeme.id.localeCompare(b.lexeme.id),
    );

  const batch: VocabularyPick[] = [];
  const deferred: Lexeme[] = [];
  const setsInBatch = new Set<string>();
  for (const candidate of ranked) {
    if (batch.length >= policy.batchSize) break;
    const sets = candidate.lexeme.confusableSets ?? [];
    if (sets.some((s) => setsInBatch.has(s))) {
      deferred.push(candidate.lexeme);
      continue;
    }
    for (const s of sets) setsInBatch.add(s);
    const mode = candidate.acceleratedBy
      ? `cognate-boost:${candidate.acceleratedBy}`
      : "frequency";
    batch.push({
      lexeme: candidate.lexeme,
      effectiveRank: candidate.effectiveRank,
      ...(candidate.acceleratedBy !== undefined
        ? {
            acceleratedBy: candidate.acceleratedBy,
            ...(candidate.acceleratedByProperty !== undefined
              ? { acceleratedByProperty: candidate.acceleratedByProperty }
              : {}),
          }
        : {}),
      trace: makeTrace(
        { policyVersion: policy.version, packVersions, seed: 0, nowMs, domain: "E12" },
        mode,
        batch.length,
      ),
    });
  }

  const confusableSets = new Map<string, readonly string[]>();
  for (const candidate of ranked) {
    for (const s of candidate.lexeme.confusableSets ?? []) {
      confusableSets.set(s, [
        ...(confusableSets.get(s) ?? []),
        candidate.lexeme.id,
      ]);
    }
  }
  return {
    batch,
    deferred,
    neverBatchViolations: validateIntroductionBatch(
      batch.map((p) => p.lexeme.id),
      confusableSets,
    ),
  };
}
