/**
 * E13 motivation policy: versioned, validated dials. The graded pedagogy
 * is structural and honest by construction: a streak never lies (every
 * grace day used is named in the output, never silently absorbed),
 * anxiety-aware defaults keep timers invisible unless the learner opts in,
 * and difficulty copy states the truth about expected accuracy instead of
 * cheerleading or shaming.
 */
export interface MotivationPolicyConfig {
  version: string;
  /** Missed days a streak may absorb per calendar month, each one named
   * in the output. 0 disables grace. */
  graceDaysPerMonth: number;
  /** Anxiety-aware default: timers are hidden unless the learner opts in. */
  timersDefaultVisible: boolean;
}

export const DEFAULT_MOTIVATION_POLICY: MotivationPolicyConfig = {
  version: "0.1.0",
  graceDaysPerMonth: 2,
  timersDefaultVisible: false,
};

export function validateMotivationPolicy(config: MotivationPolicyConfig): string[] {
  const errors: string[] = [];
  if (!/^\d+\.\d+\.\d+$/.test(config.version)) {
    errors.push(`policy version "${config.version}" is not MAJOR.MINOR.PATCH`);
  }
  if (!(Number.isInteger(config.graceDaysPerMonth) && config.graceDaysPerMonth >= 0 && config.graceDaysPerMonth <= 10)) {
    errors.push(`graceDaysPerMonth ${config.graceDaysPerMonth} outside [0, 10]`);
  }
  if (typeof config.timersDefaultVisible !== "boolean") {
    errors.push("timersDefaultVisible must be a boolean");
  }
  return errors;
}
