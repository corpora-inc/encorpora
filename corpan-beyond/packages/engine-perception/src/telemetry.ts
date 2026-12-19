/**
 * Telemetry glue: a trial result becomes a ReviewEvent in the same
 * local-first log every engine shares. The card is the (contrast, pair),
 * not the trial — the scheduler reasons about what is being learned.
 */
import type { CardState, LanguageCode, ReviewEvent } from "@corpan-beyond/schema";
import type { PerceptionTrial } from "./session.js";

export interface TrialResultInput {
  trial: PerceptionTrial;
  correct: boolean;
  learnerId: string;
  timestampMs: number;
  target: LanguageCode;
  durationMs?: number;
  state?: CardState;
  sessionPosition?: number;
  traceId?: string;
}

export function trialToReviewEvent(input: TrialResultInput): ReviewEvent {
  return {
    type: "review",
    learnerId: input.learnerId,
    cardId: `perc:${input.trial.contrastId}:${input.trial.pairIndex}`,
    timestampMs: input.timestampMs,
    rating: input.correct ? 3 : 1,
    state: input.state ?? "learning",
    target: input.target,
    modality: "listen",
    ...(input.durationMs !== undefined ? { durationMs: input.durationMs } : {}),
    ...(input.sessionPosition !== undefined ? { sessionPosition: input.sessionPosition } : {}),
    ...(input.traceId !== undefined ? { traceId: input.traceId } : {}),
  };
}
