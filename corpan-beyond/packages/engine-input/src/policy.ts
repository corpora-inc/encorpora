/**
 * E5 input policy: versioned, validated dials. The coverage gate is the
 * graded pedagogy (comprehensible input needs the text mostly known;
 * corpus-supported gate band is roughly 0.90 to 0.98 token coverage);
 * the exact default inside that band is a policy constant that telemetry
 * recalibrates, not an evidence claim.
 */
export interface InputPolicyConfig {
  version: string;
  /** Minimum fraction of TOKENS (not types) the learner must know. */
  minCoverage: number;
  /** Most distinct unknown lexemes a text may introduce. */
  maxNewLexemes: number;
  /** Selection budget per request. */
  maxTexts: number;
}

export const DEFAULT_INPUT_POLICY: InputPolicyConfig = {
  version: "0.1.0",
  minCoverage: 0.95,
  maxNewLexemes: 4,
  maxTexts: 3,
};

export function validateInputPolicy(config: InputPolicyConfig): string[] {
  const errors: string[] = [];
  if (!/^\d+\.\d+\.\d+$/.test(config.version)) {
    errors.push(`policy version "${config.version}" is not MAJOR.MINOR.PATCH`);
  }
  if (!(config.minCoverage >= 0.8 && config.minCoverage <= 1)) {
    errors.push(`minCoverage ${config.minCoverage} outside [0.8, 1]`);
  }
  if (!(Number.isInteger(config.maxNewLexemes) && config.maxNewLexemes >= 0)) {
    errors.push(`maxNewLexemes ${config.maxNewLexemes} must be a non-negative integer`);
  }
  if (!(Number.isInteger(config.maxTexts) && config.maxTexts >= 1)) {
    errors.push(`maxTexts ${config.maxTexts} must be a positive integer`);
  }
  return errors;
}
