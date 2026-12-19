/**
 * Transfer-matrix cell: what is known about one ordered language pair
 * (first language → target). Cells are authored as text files in data/ and
 * validated against this contract.
 */
import type { CellGrade, EvidenceRef } from "./evidence.js";
import type { LanguageCode } from "./profile.js";

/** A set of items that must be introduced as paired contrasts, never as a
 * same-session batch of lookalikes. */
export interface FalseFriendSet {
  id: string;
  /** Lemmas or word pairs, in "l1-form ≠ target-form" or lemma form. */
  items: string[];
  /** Donor members this inventory applies to; absent = the whole group.
   * A pair-specific inventory must never fire for a sibling language. */
  members?: LanguageCode[];
  /** Optional provenance for the inventory. */
  refs?: EvidenceRef[];
  note?: string;
}

/** One property transferred from the first language, with its own grade so a
 * cell can mix well-studied and inferred properties honestly. */
export interface TransferProperty {
  id: string;
  /** Human-readable statement of what helps or interferes. */
  statement: string;
  /** Engine(s) this property configures, e.g. ["E2"] or ["E10"]. */
  engines: string[];
  /** Member languages this property applies to; absent = the whole group.
   * A member-specific finding must never fire for a sibling. */
  members?: LanguageCode[];
  grade: CellGrade;
  refs: EvidenceRef[];
}

export interface TransferCell {
  /** Donor language or language-group id (lowercase). */
  l1: LanguageCode;
  /** When l1 is a learner-group id (e.g. "rom", "slb"), the member language
   * codes the group covers. Group-level values are family defaults; an A
   * grade attaches only to the pairs named in memberScope, and siblings
   * inherit at most B. */
  l1Members?: LanguageCode[];
  target: LanguageCode;
  /** Which members/varieties of the groups the values describe. A value
   * measured for one variety must not be silently applied to a sibling. */
  memberScope: string;
  /** Relative time-to-goal multiplier; 1 = the pair's family baseline.
   * Used for expectation copy only, never for gating. */
  paceModifier: number;
  positiveProperties: TransferProperty[];
  negativeProperties: TransferProperty[];
  falseFriendSets: FalseFriendSet[];
  /** Whether a receptive-first fast-track conversion course applies to this
   * ordered pair (asymmetric: pt→es may be true while es→pt is false). */
  fastTrack: boolean;
  /** The cell's overall grade: the weakest link of what it asserts. */
  evidenceGrade: CellGrade;
  evidenceRefs: EvidenceRef[];
}

/** Bounds for paceModifier sanity checking. */
export const PACE_MODIFIER_MIN = 0.25;
export const PACE_MODIFIER_MAX = 4;
