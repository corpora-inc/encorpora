/**
 * Perception policy: the variability dial as versioned, validated config.
 * Multi-talker input is the T2-backed default; the dial adapts within
 * bounds and telemetry recalibrates the bounds — a dial, never dogma.
 */
export interface PerceptionPolicy {
  version: string;
  trialsPerSession: number;
  /** Talkers drawn per session at the start. */
  talkersInitial: number;
  talkersMin: number;
  talkersMax: number;
  /** Rolling accuracy at or above this ramps variability up. */
  rampUpAccuracy: number;
  /** Rolling accuracy below this ramps variability down. */
  rampDownAccuracy: number;
}

export const DEFAULT_PERCEPTION_POLICY: PerceptionPolicy = {
  version: "0.1.0",
  trialsPerSession: 20,
  talkersInitial: 3,
  talkersMin: 2,
  talkersMax: 6,
  rampUpAccuracy: 0.85,
  rampDownAccuracy: 0.55,
};

export function validatePerceptionPolicy(policy: PerceptionPolicy): string[] {
  const errors: string[] = [];
  if (!/^\d+\.\d+\.\d+$/.test(policy.version)) errors.push("version must be semver");
  if (!Number.isInteger(policy.trialsPerSession) || policy.trialsPerSession < 4) {
    errors.push("trialsPerSession must be an integer ≥ 4");
  }
  if (!Number.isInteger(policy.talkersMin) || policy.talkersMin < 1) {
    errors.push("talkersMin must be an integer ≥ 1 (single-talker arms are registered experiments)");
  }
  if (policy.talkersMax < policy.talkersMin) errors.push("talkersMax below talkersMin");
  if (
    policy.talkersInitial < policy.talkersMin ||
    policy.talkersInitial > policy.talkersMax
  ) {
    errors.push("talkersInitial outside [talkersMin, talkersMax]");
  }
  if (!(policy.rampDownAccuracy < policy.rampUpAccuracy)) {
    errors.push("rampDownAccuracy must be below rampUpAccuracy");
  }
  if (policy.rampUpAccuracy > 1 || policy.rampDownAccuracy < 0) {
    errors.push("ramp thresholds must sit within [0, 1]");
  }
  return errors;
}

/** The adaptive step: one notch per block, clamped to the policy bounds. */
export function nextTalkerCount(
  policy: PerceptionPolicy,
  current: number,
  rollingAccuracy: number,
): number {
  const step =
    rollingAccuracy >= policy.rampUpAccuracy ? 1 : rollingAccuracy < policy.rampDownAccuracy ? -1 : 0;
  return Math.min(policy.talkersMax, Math.max(policy.talkersMin, current + step));
}
