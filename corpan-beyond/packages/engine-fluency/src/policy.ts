/**
 * E6 fluency policy: versioned, validated dials. The graded pedagogy is
 * structural and enforced in the builder, not dialed: timed retrieval runs
 * on well-known material only (time pressure on unlearned material is
 * harmful), and corrective feedback is deferred to a recap after the timed
 * block so the sprint itself stays fluent. Dial values are policy constants
 * that telemetry recalibrates.
 */
export interface FluencyPolicyConfig {
  version: string;
  itemsPerRound: number;
  maxRounds: number;
  /** Response window per item; the dial range worth exploring is
   * roughly 2 to 5 seconds. */
  secondsPerItem: number;
  /** Only items at or above this memory stability (days) enter a sprint;
   * "known material" made operational. */
  masteryFloorStabilityDays: number;
}

export const DEFAULT_FLUENCY_POLICY: FluencyPolicyConfig = {
  version: "0.1.0",
  itemsPerRound: 10,
  maxRounds: 3,
  secondsPerItem: 3,
  masteryFloorStabilityDays: 7,
};

export function validateFluencyPolicy(config: FluencyPolicyConfig): string[] {
  const errors: string[] = [];
  if (!/^\d+\.\d+\.\d+$/.test(config.version)) {
    errors.push(`policy version "${config.version}" is not MAJOR.MINOR.PATCH`);
  }
  if (!(Number.isInteger(config.itemsPerRound) && config.itemsPerRound >= 1)) {
    errors.push(`itemsPerRound ${config.itemsPerRound} must be a positive integer`);
  }
  if (!(Number.isInteger(config.maxRounds) && config.maxRounds >= 1)) {
    errors.push(`maxRounds ${config.maxRounds} must be a positive integer`);
  }
  if (!(config.secondsPerItem >= 1 && config.secondsPerItem <= 10)) {
    errors.push(`secondsPerItem ${config.secondsPerItem} outside [1, 10]`);
  }
  if (!(config.masteryFloorStabilityDays >= 1)) {
    errors.push(
      `masteryFloorStabilityDays ${config.masteryFloorStabilityDays} must be at least 1`,
    );
  }
  return errors;
}
