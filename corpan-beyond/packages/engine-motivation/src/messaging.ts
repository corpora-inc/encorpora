/**
 * Honest difficulty messaging: copy follows the E1 model's predicted
 * recall and tells the learner what to actually expect. No cheerleading,
 * no shame, and no "research shows" framing anywhere in this module; the
 * bands are presentation policy over the model's numbers.
 */
export type DifficultyBand = "stretch" | "steady" | "secure";

export interface DifficultyMessage {
  band: DifficultyBand;
  /** Plain statement of what accuracy to expect and why that is fine. */
  copy: string;
}

export function difficultyBand(predictedRecall: number): DifficultyBand {
  if (!(predictedRecall >= 0 && predictedRecall <= 1)) {
    throw new Error(`predictedRecall ${predictedRecall} outside [0, 1]`);
  }
  if (predictedRecall < 0.7) return "stretch";
  if (predictedRecall <= 0.9) return "steady";
  return "secure";
}

const COPY: Record<DifficultyBand, string> = {
  stretch:
    "This is stretch material. Missing around half at first is normal here, and the misses are what move it.",
  steady:
    "This is working territory. Expect to miss some; each miss gets scheduled back exactly when it helps.",
  secure:
    "This should feel easy today. That is the plan working, not wasted time; it keeps the material cheap to hold.",
};

export function difficultyMessage(predictedRecall: number): DifficultyMessage {
  const band = difficultyBand(predictedRecall);
  return { band, copy: COPY[band] };
}

/** Anxiety-aware timer visibility: hidden unless the learner opted in. */
export function timersVisible(
  policyDefault: boolean,
  learnerOptIn: boolean | undefined,
): boolean {
  return learnerOptIn ?? policyDefault;
}
