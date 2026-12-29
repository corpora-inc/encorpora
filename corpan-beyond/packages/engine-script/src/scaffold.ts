/**
 * E4 scaffold fading. A scaffold (romanization, furigana, vowel marks)
 * fades per unit, earned by that unit's own exposure and accuracy, never
 * on a global timer. The learner's override always wins in both
 * directions and is never punished or nagged; forcing a scaffold away
 * before it is earned helps nobody, and clinging to one costs only pace.
 * Decisions are deterministic, reasoned, and traced.
 */
import { makeTrace } from "@corpan-beyond/engine-fsrs";
import type { DecisionTrace } from "@corpan-beyond/schema";

export type ScaffoldKind = "romanization" | "furigana" | "vowel-marks";
export type ScaffoldLevel = "full" | "partial" | "none";

export interface ScriptPolicyConfig {
  version: string;
  /** Exposures before a unit may drop from full to partial scaffold. */
  partialAfterExposures: number;
  /** Exposures before a unit may drop from partial to none. */
  noneAfterExposures: number;
  /** Accuracy a unit must also hold to advance a fade step. */
  minAccuracyToFade: number;
}

export const DEFAULT_SCRIPT_POLICY: ScriptPolicyConfig = {
  version: "0.1.0",
  partialAfterExposures: 15,
  noneAfterExposures: 40,
  minAccuracyToFade: 0.8,
};

export function validateScriptPolicy(config: ScriptPolicyConfig): string[] {
  const errors: string[] = [];
  if (!/^\d+\.\d+\.\d+$/.test(config.version)) {
    errors.push(`policy version "${config.version}" is not MAJOR.MINOR.PATCH`);
  }
  if (!(Number.isInteger(config.partialAfterExposures) && config.partialAfterExposures >= 1)) {
    errors.push(`partialAfterExposures ${config.partialAfterExposures} must be a positive integer`);
  }
  if (!(Number.isInteger(config.noneAfterExposures) && config.noneAfterExposures > config.partialAfterExposures)) {
    errors.push(
      `noneAfterExposures ${config.noneAfterExposures} must be an integer above partialAfterExposures`,
    );
  }
  if (!(config.minAccuracyToFade >= 0.5 && config.minAccuracyToFade <= 1)) {
    errors.push(`minAccuracyToFade ${config.minAccuracyToFade} outside [0.5, 1]`);
  }
  return errors;
}

/** One script unit's learner state (a kana row, a character, a word's
 * vowel-marked form), from the host's store. */
export interface ScriptUnitState {
  unitId: string;
  scaffold: ScaffoldKind;
  exposures: number;
  /** Rolling accuracy on this unit, 0 to 1. */
  accuracy: number;
}

export interface ScaffoldDecisionInput {
  policy: ScriptPolicyConfig;
  unit: ScriptUnitState;
  /** The learner's explicit choice for this unit or scaffold kind, if any.
   * It always wins. */
  learnerOverride?: ScaffoldLevel;
  packVersions: Record<string, string>;
  nowMs: number;
  sequence: number;
}

export interface ScaffoldDecision {
  unitId: string;
  level: ScaffoldLevel;
  reason: string;
  overridden: boolean;
  trace: DecisionTrace;
}

export function decideScaffold(input: ScaffoldDecisionInput): ScaffoldDecision {
  const { policy, unit } = input;
  let level: ScaffoldLevel;
  let reason: string;
  let overridden = false;

  if (input.learnerOverride !== undefined) {
    level = input.learnerOverride;
    reason = "learner override: the learner's choice always wins";
    overridden = true;
  } else if (
    unit.exposures >= policy.noneAfterExposures &&
    unit.accuracy >= policy.minAccuracyToFade
  ) {
    level = "none";
    reason =
      `earned: ${unit.exposures} exposures >= ${policy.noneAfterExposures} ` +
      `at accuracy ${unit.accuracy} >= ${policy.minAccuracyToFade}`;
  } else if (
    unit.exposures >= policy.partialAfterExposures &&
    unit.accuracy >= policy.minAccuracyToFade
  ) {
    level = "partial";
    reason =
      `earned: ${unit.exposures} exposures >= ${policy.partialAfterExposures} ` +
      `at accuracy ${unit.accuracy} >= ${policy.minAccuracyToFade}`;
  } else {
    level = "full";
    reason =
      unit.exposures < policy.partialAfterExposures
        ? `${unit.exposures} exposures below ${policy.partialAfterExposures}: scaffold stays`
        : `accuracy ${unit.accuracy} below ${policy.minAccuracyToFade}: fading waits for accuracy`;
  }

  const base = makeTrace(
    {
      policyVersion: policy.version,
      packVersions: input.packVersions,
      seed: 0,
      nowMs: input.nowMs,
    },
    `scaffold:${unit.scaffold}:${level}`,
    input.sequence,
  );
  return {
    unitId: unit.unitId,
    level,
    reason,
    overridden,
    // E4's own id space: traceId is the join key telemetry carries back.
    trace: { ...base, traceId: `E4:${base.traceId}` },
  };
}
