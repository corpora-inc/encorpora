/**
 * E7 feedback policy: versioned, validated dials. The graded pedagogy is
 * structural: an automated judge may auto-mark only above a measured
 * precision gate (below it, judgment defers to the learner rather than
 * risk false corrections), and feedback timing follows the activity:
 * time-pressured work gets its feedback at session end (E6's recap
 * contract), untimed review gets immediate explicit correction.
 */
export interface FeedbackPolicyConfig {
  version: string;
  /** An automated judge may auto-mark only at or above this measured
   * precision. A false "wrong" is costlier than a deferred judgment. */
  precisionGate: number;
  /** And only when that precision was measured on at least this many
   * held-out judgments. */
  minJudgeSample: number;
}

export const DEFAULT_FEEDBACK_POLICY: FeedbackPolicyConfig = {
  version: "0.1.0",
  precisionGate: 0.95,
  minJudgeSample: 50,
};

export function validateFeedbackPolicy(config: FeedbackPolicyConfig): string[] {
  const errors: string[] = [];
  if (!/^\d+\.\d+\.\d+$/.test(config.version)) {
    errors.push(`policy version "${config.version}" is not MAJOR.MINOR.PATCH`);
  }
  if (!(config.precisionGate >= 0.8 && config.precisionGate <= 1)) {
    errors.push(`precisionGate ${config.precisionGate} outside [0.8, 1]`);
  }
  if (!(Number.isInteger(config.minJudgeSample) && config.minJudgeSample >= 1)) {
    errors.push(`minJudgeSample ${config.minJudgeSample} must be a positive integer`);
  }
  return errors;
}
