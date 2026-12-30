/**
 * E5 comprehensible-input selection. A text passes when its token coverage
 * meets the gate AND it introduces no more distinct unknown lexemes than
 * the budget. Among passing texts, the ones that teach the most (more new
 * lexemes, then higher coverage) come first; a text with nothing new is
 * eligible but ranks last. Deterministic; every selection carries a
 * decision trace, and the rejected list says why each text failed, so a
 * session is reproducible and auditable from its output.
 */
import { makeTrace } from "@corpan-beyond/engine-fsrs";
import type { DecisionTrace } from "@corpan-beyond/schema";
import type { InputPolicyConfig } from "./policy.js";

/** A candidate text as a stream of lexeme ids (repeats allowed). */
export interface InputText {
  id: string;
  /** One entry per token, each the id of the token's lexeme. */
  lexemeIds: readonly string[];
}

export interface InputSelectionInput {
  policy: InputPolicyConfig;
  candidates: readonly InputText[];
  known: ReadonlySet<string>;
  packVersions: Record<string, string>;
  nowMs: number;
}

export interface InputSelection {
  text: InputText;
  /** Fraction of tokens whose lexeme is known. */
  coverage: number;
  /** Distinct unknown lexeme ids, in first-appearance order. */
  newLexemes: string[];
  trace: DecisionTrace;
}

export interface InputRejection {
  textId: string;
  reason: string;
  coverage?: number;
}

export interface InputSelectionResult {
  selections: InputSelection[];
  rejected: InputRejection[];
}

interface Scored {
  text: InputText;
  coverage: number;
  newLexemes: string[];
}

export function selectInput(input: InputSelectionInput): InputSelectionResult {
  const { policy, known, packVersions, nowMs } = input;
  const passing: Scored[] = [];
  const rejected: InputRejection[] = [];

  for (const text of input.candidates) {
    if (text.lexemeIds.length === 0) {
      rejected.push({ textId: text.id, reason: "empty text" });
      continue;
    }
    let knownTokens = 0;
    const newLexemes: string[] = [];
    const seenUnknown = new Set<string>();
    for (const lexemeId of text.lexemeIds) {
      if (known.has(lexemeId)) {
        knownTokens += 1;
      } else if (!seenUnknown.has(lexemeId)) {
        seenUnknown.add(lexemeId);
        newLexemes.push(lexemeId);
      }
    }
    const coverage = knownTokens / text.lexemeIds.length;
    if (coverage < policy.minCoverage) {
      rejected.push({
        textId: text.id,
        reason: `coverage ${coverage.toFixed(3)} below gate ${policy.minCoverage}`,
        coverage,
      });
      continue;
    }
    if (newLexemes.length > policy.maxNewLexemes) {
      rejected.push({
        textId: text.id,
        reason: `${newLexemes.length} new lexemes over budget ${policy.maxNewLexemes}`,
        coverage,
      });
      continue;
    }
    passing.push({ text, coverage, newLexemes });
  }

  passing.sort(
    (a, b) =>
      b.newLexemes.length - a.newLexemes.length ||
      b.coverage - a.coverage ||
      a.text.id.localeCompare(b.text.id),
  );

  const selections = passing.slice(0, policy.maxTexts).map((scored, i) => ({
    text: scored.text,
    coverage: scored.coverage,
    newLexemes: scored.newLexemes,
    trace: makeTrace(
      { policyVersion: policy.version, packVersions, seed: 0, nowMs, domain: "E5" },
      "coverage-gated",
      i,
    ),
  }));
  for (const scored of passing.slice(policy.maxTexts)) {
    rejected.push({
      textId: scored.text.id,
      reason: `over selection budget ${policy.maxTexts}`,
      coverage: scored.coverage,
    });
  }
  return { selections, rejected };
}
