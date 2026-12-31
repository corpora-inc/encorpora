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

/** Native languages written in Latin script need no pronunciation
 * scaffold; Japanese gets katakana glosses (furigana-style), others a
 * romanization-style reading. Content decides what the scaffold shows;
 * this only names the kind for the decision trace. */
export function scaffoldKindFor(native: string): ScaffoldKind | undefined {
  const latin = new Set([
    "en", "es", "pt", "fr", "it", "ro", "ca", "de", "nl", "sv", "no", "da",
    "pl", "cs", "tr", "fi", "hu", "id", "ms", "tl", "jv", "vi",
  ]);
  if (latin.has(native)) return undefined;
  return native === "ja" ? "furigana" : "romanization";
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
