/**
 * E12 selection policy: versioned, validated dials, never scattered
 * constants. Dial values are policy constants that telemetry recalibrates,
 * not evidence claims; the never-batch rule itself is the graded pedagogy
 * (T1) and is enforced constructively in selection, not dialed.
 */
export interface VocabularyPolicyConfig {
  version: string;
  /** Introduction batch size before review load shrinks it (mirrors E1's
   * newPerSession). */
  batchSize: number;
  /** How strongly a cognate with a weighty donor is pulled forward:
   * effectiveRank = frequencyRank * (1 - cognateBoost * donorWeight).
   * 0 disables cognate acceleration; corpus-supported direction is
   * front-loading, strength is a dial. */
  cognateBoost: number;
}

export const DEFAULT_VOCABULARY_POLICY: VocabularyPolicyConfig = {
  version: "0.1.0",
  batchSize: 8,
  cognateBoost: 0.5,
};

export function validateVocabularyPolicy(config: VocabularyPolicyConfig): string[] {
  const errors: string[] = [];
  if (!/^\d+\.\d+\.\d+$/.test(config.version)) {
    errors.push(`policy version "${config.version}" is not MAJOR.MINOR.PATCH`);
  }
  if (!(Number.isInteger(config.batchSize) && config.batchSize >= 1)) {
    errors.push(`batchSize ${config.batchSize} must be a positive integer`);
  }
  if (!(config.cognateBoost >= 0 && config.cognateBoost <= 0.9)) {
    errors.push(`cognateBoost ${config.cognateBoost} outside [0, 0.9]`);
  }
  return errors;
}
