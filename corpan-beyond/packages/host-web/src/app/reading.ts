/**
 * E5 comprehensible input over host-authored texts, and E14's
 * generate-and-select audit. The two compose deliberately: generated
 * candidates pass through E14's gates, but none is served to the learner
 * here because the demo generator has not cleared the per-language
 * clearance rule (samples far below the policy minimum). The audit shows
 * the gates and the refusal; the reading the learner gets comes from the
 * hand-authored texts, selected by E5's coverage gate.
 *
 * Coverage counts content words only, and "known" includes words seeded
 * by placement savings credit at or below the placed band: seeded is the
 * documented E8 semantic (seeded, never mastered), and the screen says so.
 */
import {
  DEFAULT_INPUT_POLICY,
  selectInput,
  type InputSelectionResult,
  type InputText,
} from "@corpan-beyond/engine-input";
import {
  bandClassifier,
  DEFAULT_GENERATION_POLICY,
  evaluateGenerator,
  generatorCleared,
  selectCandidates,
  type CandidateItem,
  type ClearanceDecision,
  type EvalReport,
  type SelectionResult,
} from "@corpan-beyond/engine-generation";
import type { PlacementBand } from "@corpan-beyond/engine-placement";
import type { CardStore } from "./cards.js";
import { bandAtMost, LEXICON, lexiconById } from "./lexicon.js";
import { knownLexemeIds } from "./vocab.js";

export interface ReadingText extends InputText {
  /** The sentence as the learner sees it; lexemeIds carry the content
   * words for the coverage math. */
  display: string;
}

export const READING_TEXTS: readonly ReadingText[] = [
  {
    id: "rt-hotel",
    display: "The taxi took us to the hotel. We drank juice at a table by the door.",
    lexemeIds: ["vx-taxi", "vx-hotel", "vx-juice", "vx-table", "vx-door"],
  },
  {
    id: "rt-borrow",
    display: "You can borrow a book and learn at home. Please promise to lend it back.",
    lexemeIds: ["vx-borrow", "vx-learn", "vx-promise", "vx-lend"],
  },
  {
    id: "rt-news",
    display: "The news said prices would decrease. A reliable person will assess the report.",
    lexemeIds: ["vx-news", "vx-decrease", "vx-reliable", "vx-assess"],
  },
] as const;

/** Lexeme ids known for coverage: direct evidence (cards in the store)
 * plus placement-seeded bands, labeled as seeded on screen. */
export function coverageKnown(
  store: CardStore,
  placedBand: PlacementBand | undefined,
): Set<string> {
  const known = knownLexemeIds(store);
  if (placedBand) {
    for (const entry of LEXICON) {
      if (bandAtMost(entry.band, placedBand)) known.add(entry.id);
    }
  }
  return known;
}

// ---------- E14: the generated candidates and their audit ----------

const GENERATOR = { generator: "demo-gen", version: "0.1.0" } as const;

/** Candidates as a generator would emit them; two are built to fail. */
export const GENERATED_CANDIDATES: readonly CandidateItem[] = [
  { id: "gen-1", target: "en", text: "The hotel door was open.", source: { ...GENERATOR, promptId: "p1" } },
  { id: "gen-2", target: "en", text: "We drank juice at the table.", source: { ...GENERATOR, promptId: "p1" } },
  { id: "gen-3", target: "en", text: "The ubiquitous reverberation obfuscated the colloquium.", source: { ...GENERATOR, promptId: "p2" } },
  { id: "gen-4", target: "en", text: "I will assess the thorough report tomorrow.", source: { ...GENERATOR, promptId: "p2" } },
] as const;

/** Function and basic words every text may assume. */
const CORE_WORDS = new Set([
  "the", "a", "an", "and", "at", "to", "by", "of", "in", "on", "it", "i",
  "we", "you", "us", "was", "is", "are", "will", "would", "can", "said",
  "please", "back", "home", "open", "book", "person", "prices", "report",
  "drank", "took", "tomorrow",
]);

const BAND_NUMBER: Record<PlacementBand, number> = {
  A0: 1, A1: 1, A2: 2, B1: 3, B2: 3, C1: 4,
};

const wordBands = (): Map<string, number> => {
  const bands = new Map<string, number>();
  for (const word of CORE_WORDS) bands.set(word, 1);
  for (const entry of LEXICON) bands.set(entry.lemma, BAND_NUMBER[entry.band]);
  return bands;
};

export interface GenerationAudit {
  gates: SelectionResult;
  report: EvalReport;
  clearance: ClearanceDecision;
}

/** Gate the generated candidates against what this learner knows and
 * apply the clearance rule. Nothing accepted here is served: clearance
 * decides shipping, and this generator has not earned it. */
export function auditGeneration(known: ReadonlySet<string>): GenerationAudit {
  const knownWords = new Set(CORE_WORDS);
  for (const id of known) {
    const entry = lexiconById.get(id);
    if (entry) knownWords.add(entry.lemma);
  }
  const gates = selectCandidates(GENERATED_CANDIDATES, {
    knownWords,
    maxNewWords: 2,
    maxBand: 2,
    classifier: bandClassifier(wordBands(), 4),
  });
  const report = evaluateGenerator(
    [...gates.accepted, ...gates.rejected],
    GENERATOR.generator,
    GENERATOR.version,
    "en",
  );
  return {
    gates,
    report,
    clearance: generatorCleared(report, DEFAULT_GENERATION_POLICY),
  };
}

// ---------- E5: the reading selection ----------

export function buildReading(
  known: ReadonlySet<string>,
  packVersions: Record<string, string>,
  nowMs: number,
): InputSelectionResult {
  return selectInput({
    policy: DEFAULT_INPUT_POLICY,
    candidates: READING_TEXTS,
    known,
    packVersions,
    nowMs,
  });
}

export const readingDisplay = (textId: string): string =>
  READING_TEXTS.find((t) => t.id === textId)?.display ?? textId;
