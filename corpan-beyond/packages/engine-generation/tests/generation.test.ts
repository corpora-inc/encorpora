import { describe, expect, it } from "vitest";
import {
  bandClassifier,
  DEFAULT_GENERATION_POLICY,
  defaultTokenizer,
  evaluateGenerator,
  gateCandidate,
  generatorCleared,
  selectCandidates,
  validateGenerationPolicy,
  type CandidateItem,
  type SelectionConstraints,
} from "../src/index.js";

function candidate(text: string, id = "c1"): CandidateItem {
  return { id, target: "en", text, source: { generator: "gen-a", version: "1.0.0" } };
}

const KNOWN = new Set(["the", "cat", "sat", "on", "a", "mat", "dog", "ran"]);

const BANDS = new Map<string, number>([
  ["the", 1], ["cat", 1], ["sat", 1], ["on", 1], ["a", 1], ["mat", 1],
  ["dog", 1], ["ran", 1], ["quickly", 3],
]);

function constraints(overrides: Partial<SelectionConstraints> = {}): SelectionConstraints {
  return {
    knownWords: KNOWN,
    maxNewWords: 1,
    maxBand: 2,
    classifier: bandClassifier(BANDS, 5),
    ...overrides,
  };
}

describe("tokenizer", () => {
  it("lowercases, strips punctuation, keeps apostrophes", () => {
    expect(defaultTokenizer("The cat — sat, on the MAT!")).toEqual([
      "the", "cat", "sat", "on", "the", "mat",
    ]);
    expect(defaultTokenizer("don't")).toEqual(["don't"]);
  });
});

describe("gates", () => {
  it("accepts an item within vocabulary and band", () => {
    const decision = gateCandidate(candidate("the cat sat on the mat"), constraints());
    expect(decision.accepted).toBe(true);
    expect(decision.reasons).toEqual([]);
    expect(decision.newWords).toEqual([]);
  });

  it("enforces the new-word budget and names the overflow", () => {
    const ok = gateCandidate(candidate("the dog sat on a rug"), constraints({ maxBand: 5 }));
    expect(ok.accepted).toBe(true); // "rug" alone fits the budget of 1
    expect(ok.newWords).toEqual(["rug"]);

    const over = gateCandidate(candidate("the dog chased a shiny rug"), constraints({ maxBand: 5 }));
    expect(over.accepted).toBe(false);
    expect(over.reasons.some((r) => r.startsWith("known-word:") && r.includes("chased"))).toBe(true);
  });

  it("rejects upward on the band classifier, unknown words hardest of all", () => {
    const high = gateCandidate(candidate("the cat ran quickly"), constraints({ maxNewWords: 2 }));
    expect(high.accepted).toBe(false);
    expect(high.reasons.some((r) => r.startsWith("level: classified band 3"))).toBe(true);

    const unknown = gateCandidate(candidate("the cat zoomed"), constraints({ maxNewWords: 2 }));
    expect(unknown.reasons.some((r) => r.includes("band 5"))).toBe(true);
  });

  it("runs custom gates and stacks reasons", () => {
    const noDogs = (c: CandidateItem): string | null =>
      c.text.includes("dog") ? "forbidden: no dogs in this deck" : null;
    const decision = gateCandidate(
      candidate("the dog ran quickly fast"),
      constraints({ customGates: [noDogs], maxNewWords: 0 }),
    );
    expect(decision.accepted).toBe(false);
    expect(decision.reasons.length).toBeGreaterThanOrEqual(3); // known-word, level, forbidden
  });

  it("rejects empty text", () => {
    expect(gateCandidate(candidate("…"), constraints()).accepted).toBe(false);
  });

  it("selectCandidates splits and preserves every decision deterministically", () => {
    const batch = [
      candidate("the cat sat", "a"),
      candidate("the cat ran quickly", "b"),
    ];
    const first = selectCandidates(batch, constraints());
    const second = selectCandidates(batch, constraints());
    expect(first).toEqual(second);
    expect(first.accepted.map((d) => d.candidate.id)).toEqual(["a"]);
    expect(first.rejected.map((d) => d.candidate.id)).toEqual(["b"]);
  });
});

describe("clearance", () => {
  const policy = { ...DEFAULT_GENERATION_POLICY, minSamples: 4, minAcceptRate: 0.75 };

  function decisionsFor(texts: string[]) {
    return selectCandidates(
      texts.map((t, i) => candidate(t, `c${i}`)),
      constraints(),
    );
  }

  it("builds a per-generator per-language report with a reason histogram", () => {
    const { accepted, rejected } = decisionsFor([
      "the cat sat",
      "the dog ran",
      "the cat ran quickly",
      "the dog chased a shiny rug",
    ]);
    const report = evaluateGenerator([...accepted, ...rejected], "gen-a", "1.0.0", "en");
    expect(report.total).toBe(4);
    expect(report.accepted).toBe(2);
    expect(report.acceptRate).toBe(0.5);
    expect(report.reasonHistogram["level"]).toBe(1);
    expect(report.reasonHistogram["known-word"]).toBe(1);
  });

  it("ignores other generators, versions, and targets", () => {
    const other: CandidateItem = {
      id: "x",
      target: "es",
      text: "the cat sat",
      source: { generator: "gen-b", version: "2.0.0" },
    };
    const decisions = selectCandidates([other], constraints());
    const report = evaluateGenerator(
      [...decisions.accepted, ...decisions.rejected],
      "gen-a",
      "1.0.0",
      "en",
    );
    expect(report.total).toBe(0);
    expect(report.acceptRate).toBe(0);
  });

  it("clears a generator only with enough samples at a high enough rate", () => {
    const good = decisionsFor(["the cat sat", "the dog ran", "the cat sat on a mat", "a dog sat"]);
    const report = evaluateGenerator([...good.accepted, ...good.rejected], "gen-a", "1.0.0", "en");
    expect(generatorCleared(report, policy).cleared).toBe(true);

    expect(generatorCleared({ ...report, total: 3 }, policy).cleared).toBe(false);
    const lowRate = generatorCleared({ ...report, acceptRate: 0.5 }, policy);
    expect(lowRate.cleared).toBe(false);
    expect(lowRate.reasons.some((r) => r.startsWith("accept-rate"))).toBe(true);
  });

  it("validates policy bounds", () => {
    expect(validateGenerationPolicy(DEFAULT_GENERATION_POLICY)).toEqual([]);
    expect(
      validateGenerationPolicy({ version: "x", minSamples: 0, minAcceptRate: 1.5 }).length,
    ).toBe(3);
  });
});
