/**
 * Placement policy: versioned, validated, every pedagogical dial graded
 * with sources. The savings rule is the heart — placement-correct items
 * are relearned material, not new material [MT§6].
 */
import type { Graded } from "@corpan-beyond/schema";
import type { ReviewRating } from "@corpan-beyond/schema";

export const PLACEMENT_BANDS = ["A0", "A1", "A2", "B1", "B2", "C1"] as const;
export type PlacementBand = (typeof PLACEMENT_BANDS)[number];

export interface PlacementPolicy {
  version: string;
  /** Staircase answers needed before a conclusion may be drawn. */
  minProbeAnswers: number;
  /** Hard stop for a probe. */
  maxProbeAnswers: number;
  /** How a placement-correct item seeds the E1 scheduler: the rating a
   * simulated first review is given, so the item starts as relearned
   * material on an accelerated schedule rather than as new. */
  savingsSeed: Graded<{ seedRating: ReviewRating }>;
}

export const DEFAULT_PLACEMENT_POLICY: PlacementPolicy = {
  version: "0.1.0",
  minProbeAnswers: 6,
  maxProbeAnswers: 18,
  savingsSeed: {
    value: { seedRating: 4 },
    grade: "T2",
    refs: [
      {
        source: "de Bot, Martens & Stoessel 2004",
        note: "T2/T3 — savings: forgotten FL vocabulary relearns measurably faster than new material",
      },
      {
        source: "internal corpus: foundations/multilingualism-transfer.md",
        locator: "§6 returning learners — a placement that relearns rather than retests",
      },
    ],
  },
};

export function validatePlacementPolicy(policy: PlacementPolicy): string[] {
  const errors: string[] = [];
  if (!/^\d+\.\d+\.\d+$/.test(policy.version)) errors.push("version must be semver");
  if (!Number.isInteger(policy.minProbeAnswers) || policy.minProbeAnswers < 2) {
    errors.push("minProbeAnswers must be an integer ≥ 2");
  }
  if (policy.maxProbeAnswers < policy.minProbeAnswers) {
    errors.push("maxProbeAnswers below minProbeAnswers");
  }
  const rating = policy.savingsSeed.value.seedRating;
  if (![1, 2, 3, 4].includes(rating)) errors.push("savingsSeed rating must be 1-4");
  if (policy.savingsSeed.refs.length === 0) {
    errors.push("savingsSeed is a pedagogical default and must carry refs");
  }
  return errors;
}
