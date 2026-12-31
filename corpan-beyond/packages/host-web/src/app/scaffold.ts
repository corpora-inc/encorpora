/**
 * E4 wiring: the pronunciation scaffold on vocabulary cards, for learners
 * whose native script is not Latin. Exposure and accuracy are direct
 * evidence, counted from this unit's own review events in the log, never
 * from a global timer; the learner's override always wins and is stored.
 */
import {
  decideScaffold,
  DEFAULT_SCRIPT_POLICY,
  type ScaffoldDecision,
  type ScaffoldKind,
  type ScaffoldLevel,
} from "@corpan-beyond/engine-script";
import type { StoredReview } from "@corpan-beyond/telemetry";

/** The scaffold a learner's native script calls for, limited to what the
 * lexicon can actually show: its pronunciations are katakana, so only a
 * Japanese native gets a scaffold today. A romanization scaffold for
 * other non-Latin scripts arrives with romanization content; labeling
 * katakana as romanization would be a lie in the trace and on screen. */
export function scaffoldKindFor(native: string): ScaffoldKind | undefined {
  return native === "ja" ? "furigana" : undefined;
}

export interface UnitEvidence {
  exposures: number;
  accuracy: number;
}

/** This unit's own track record from the log: every review of its card is
 * one exposure; a rating of Good or Easy counts as accurate. */
export function unitEvidence(
  reviews: readonly StoredReview[],
  cardId: string,
): UnitEvidence {
  let exposures = 0;
  let accurate = 0;
  for (const review of reviews) {
    if (review.cardId !== cardId) continue;
    exposures += 1;
    if (review.rating >= 3) accurate += 1;
  }
  return { exposures, accuracy: exposures === 0 ? 0 : accurate / exposures };
}

export function scaffoldFor(
  cardId: string,
  unitId: string,
  kind: ScaffoldKind,
  reviews: readonly StoredReview[],
  learnerOverride: ScaffoldLevel | undefined,
  packVersions: Record<string, string>,
  nowMs: number,
  sequence: number,
): ScaffoldDecision {
  const evidence = unitEvidence(reviews, cardId);
  return decideScaffold({
    policy: DEFAULT_SCRIPT_POLICY,
    unit: {
      unitId,
      scaffold: kind,
      exposures: evidence.exposures,
      accuracy: evidence.accuracy,
    },
    ...(learnerOverride !== undefined ? { learnerOverride } : {}),
    packVersions,
    nowMs,
    sequence,
  });
}
