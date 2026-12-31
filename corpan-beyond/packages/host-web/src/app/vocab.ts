/**
 * E12 introduction batches over the host lexicon, with E11 choosing each
 * pick's display surface for the target variety. Known means direct
 * evidence only: a lexeme is known when its card exists in the store
 * (introduced or placement-seeded), never from a prediction.
 */
import {
  DEFAULT_VOCABULARY_POLICY,
  selectIntroductionBatch,
  type VocabularySelection,
} from "@corpan-beyond/engine-vocabulary";
import {
  DEFAULT_REGISTER_POLICY,
  selectSurface,
  type SurfaceSelection,
} from "@corpan-beyond/engine-register";
import type { MergedPlan } from "@corpan-beyond/personalization/browser";
import type { CardStore } from "./cards.js";
import { LEXICON, REGISTER_CORES, TARGET_VARIETY } from "./lexicon.js";

export const vocabCardId = (lexemeId: string): string => `vox:${lexemeId}`;

/** Lexeme ids whose cards exist in the store: direct learner evidence. */
export function knownLexemeIds(store: CardStore): Set<string> {
  const known = new Set<string>();
  for (const entry of LEXICON) {
    if (vocabCardId(entry.id) in store) known.add(entry.id);
  }
  return known;
}

export function buildVocabBatch(
  plan: MergedPlan,
  store: CardStore,
  nowMs: number,
): VocabularySelection {
  return selectIntroductionBatch({
    policy: DEFAULT_VOCABULARY_POLICY,
    candidates: LEXICON,
    known: knownLexemeIds(store),
    plan,
    packVersions: plan.cellsUsed,
    nowMs,
  });
}

/** The E11 surface for a lexeme, when its meaning has variant surfaces;
 * entries without a core have one invariant form and need no decision. */
export function surfaceFor(
  lexemeId: string,
  nowMs: number,
  sequence: number,
  packVersions: Record<string, string>,
): SurfaceSelection | undefined {
  const core = REGISTER_CORES[lexemeId];
  if (!core) return undefined;
  return selectSurface({
    policy: DEFAULT_REGISTER_POLICY,
    core,
    targetVariety: TARGET_VARIETY,
    packVersions,
    nowMs,
    sequence,
  });
}
