/**
 * The selection side of generate-and-select: deterministic gates with
 * named rejection reasons. Nothing generated ships without passing every
 * gate, and no gate ever calls a model, the network, or the clock.
 */
import type { LanguageCode } from "@corpan-beyond/schema";

export interface CandidateItem {
  id: string;
  target: LanguageCode;
  text: string;
  /** Provenance: which generator produced this, at which version. */
  source: { generator: string; version: string; promptId?: string };
}

/** Splits text into content tokens. The default is deliberately simple;
 * language-specific tokenizers arrive with each language's content. */
export type Tokenizer = (text: string) => string[];

export const defaultTokenizer: Tokenizer = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}'’-]+/gu, " ")
    .split(" ")
    .filter((t) => t.length > 0);

/** A classifier places text in a coarse band (higher = harder). The corpus
 * rates CEFR classifiers T4, so gates work in bands and reject upward. */
export type LevelClassifier = (tokens: readonly string[]) => number;

/** Baseline classifier: the hardest token's band; unknown tokens are the
 * hardest band of all. */
export function bandClassifier(
  bands: ReadonlyMap<string, number>,
  unknownBand: number,
): LevelClassifier {
  return (tokens) => {
    let hardest = 0;
    for (const token of tokens) {
      hardest = Math.max(hardest, bands.get(token) ?? unknownBand);
    }
    return hardest;
  };
}

export interface SelectionConstraints {
  /** Words the learner already knows. */
  knownWords: ReadonlySet<string>;
  /** New words this item is allowed to introduce. */
  maxNewWords: number;
  /** Highest band the item may classify at. */
  maxBand: number;
  classifier: LevelClassifier;
  tokenizer?: Tokenizer;
  /** Extra predicates; a non-null return is a rejection reason. */
  customGates?: ReadonlyArray<(candidate: CandidateItem) => string | null>;
}

export interface GateDecision {
  candidate: CandidateItem;
  accepted: boolean;
  /** Named reasons; empty when accepted. */
  reasons: string[];
  /** The new words the item would introduce (within budget or not). */
  newWords: string[];
}

export function gateCandidate(
  candidate: CandidateItem,
  constraints: SelectionConstraints,
): GateDecision {
  const tokenize = constraints.tokenizer ?? defaultTokenizer;
  const tokens = tokenize(candidate.text);
  const reasons: string[] = [];

  if (tokens.length === 0) reasons.push("empty: no content tokens");

  const newWords = [...new Set(tokens.filter((t) => !constraints.knownWords.has(t)))];
  if (newWords.length > constraints.maxNewWords) {
    reasons.push(
      `known-word: introduces ${newWords.length} new words, budget ${constraints.maxNewWords} (${newWords.join(", ")})`,
    );
  }

  const band = constraints.classifier(tokens);
  if (band > constraints.maxBand) {
    reasons.push(`level: classified band ${band} above cap ${constraints.maxBand}`);
  }

  for (const gate of constraints.customGates ?? []) {
    const reason = gate(candidate);
    if (reason !== null) reasons.push(reason);
  }

  return { candidate, accepted: reasons.length === 0, reasons, newWords };
}

export interface SelectionResult {
  accepted: GateDecision[];
  rejected: GateDecision[];
}

/** Gate a batch; order is preserved and every decision is kept. */
export function selectCandidates(
  candidates: readonly CandidateItem[],
  constraints: SelectionConstraints,
): SelectionResult {
  const decisions = candidates.map((c) => gateCandidate(c, constraints));
  return {
    accepted: decisions.filter((d) => d.accepted),
    rejected: decisions.filter((d) => !d.accepted),
  };
}
