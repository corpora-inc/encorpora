import { describe, expect, it } from "vitest";
import type { MergedPlan } from "@corpan-beyond/personalization";
import {
  DEFAULT_VOCABULARY_POLICY,
  donorWeights,
  selectIntroductionBatch,
  validateVocabularyPolicy,
  type Lexeme,
  type VocabularySelectionInput,
} from "../src/index.js";

const lex = (
  id: string,
  frequencyRank: number,
  extra: Partial<Lexeme> = {},
): Lexeme => ({ id, lemma: id, frequencyRank, ...extra });

const planWith = (donor: string, weight: number): MergedPlan => ({
  target: "en",
  mergeVersion: "0.1.0",
  cellsUsed: { [donor]: "test" },
  actions: [
    {
      kind: "exploit",
      propertyId: `${donor}-prop`,
      statement: "test property",
      engines: ["E3"],
      donor: donor as MergedPlan["actions"][number]["donor"],
      donorGroup: donor,
      memberScoped: false,
      weight,
      grade: "B",
      shipMode: "default",
      refs: [{ source: "test-fixture" }],
    },
  ],
  falseFriends: [],
  experimentFlags: [],
  paceModifier: 1,
});

const input = (
  overrides: Partial<VocabularySelectionInput> = {},
): VocabularySelectionInput => ({
  policy: DEFAULT_VOCABULARY_POLICY,
  candidates: [],
  known: new Set<string>(),
  packVersions: { "test-pack": "0.1.0" },
  nowMs: 1700000000000,
  ...overrides,
});

describe("vocabulary policy", () => {
  it("accepts the default and rejects bad dials", () => {
    expect(validateVocabularyPolicy(DEFAULT_VOCABULARY_POLICY)).toEqual([]);
    expect(
      validateVocabularyPolicy({ version: "x", batchSize: 0, cognateBoost: 2 }),
    ).toHaveLength(3);
  });
});

describe("selectIntroductionBatch", () => {
  it("follows frequency order and filters known lexemes", () => {
    const result = selectIntroductionBatch(
      input({
        candidates: [lex("c", 3), lex("a", 1), lex("b", 2)],
        known: new Set(["a"]),
      }),
    );
    expect(result.batch.map((p) => p.lexeme.id)).toEqual(["b", "c"]);
    expect(result.neverBatchViolations).toEqual([]);
  });

  it("never batches two members of one confusable set and defers the loser", () => {
    const result = selectIntroductionBatch(
      input({
        policy: { ...DEFAULT_VOCABULARY_POLICY, batchSize: 3 },
        candidates: [
          lex("lunes", 1, { confusableSets: ["weekdays"] }),
          lex("martes", 2, { confusableSets: ["weekdays"] }),
          lex("pan", 3),
          lex("agua", 4),
        ],
      }),
    );
    expect(result.batch.map((p) => p.lexeme.id)).toEqual(["lunes", "pan", "agua"]);
    expect(result.deferred.map((l) => l.id)).toEqual(["martes"]);
    expect(result.neverBatchViolations).toEqual([]);
  });

  it("accelerates cognates by donor weight from the plan", () => {
    const result = selectIntroductionBatch(
      input({
        policy: { ...DEFAULT_VOCABULARY_POLICY, batchSize: 2 },
        plan: planWith("es", 1),
        candidates: [
          lex("ordinary", 10),
          lex("cognate", 18, { cognateWith: ["es"] }),
          lex("early", 9),
        ],
      }),
    );
    // 18 * (1 - 0.5 * 1) = 9 ties "early"; id order breaks the tie.
    expect(result.batch.map((p) => p.lexeme.id)).toEqual(["cognate", "early"]);
    expect(result.batch[0]?.acceleratedBy).toBe("es");
    expect(result.batch[0]?.trace.selectionMode).toBe("cognate-boost:es");
    expect(result.batch[1]?.trace.selectionMode).toBe("frequency");
  });

  it("does not accelerate without a plan or with boost zero", () => {
    const candidates = [lex("b-cognate", 2, { cognateWith: ["es"] }), lex("a", 1)];
    const noPlan = selectIntroductionBatch(input({ candidates }));
    expect(noPlan.batch[0]?.lexeme.id).toBe("a");
    expect(noPlan.batch[1]?.acceleratedBy).toBeUndefined();
    const zeroBoost = selectIntroductionBatch(
      input({
        policy: { ...DEFAULT_VOCABULARY_POLICY, cognateBoost: 0 },
        plan: planWith("es", 1),
        candidates,
      }),
    );
    expect(zeroBoost.batch[0]?.lexeme.id).toBe("a");
  });

  it("is deterministic", () => {
    const candidates = [
      lex("a", 1, { confusableSets: ["s1"] }),
      lex("b", 1, { confusableSets: ["s1"] }),
      lex("c", 2, { cognateWith: ["es"] }),
    ];
    const one = selectIntroductionBatch(input({ candidates, plan: planWith("es", 0.8) }));
    const two = selectIntroductionBatch(input({ candidates, plan: planWith("es", 0.8) }));
    expect(one).toEqual(two);
  });

  it("derives donor weights as the max eligible action weight per donor", () => {
    const plan = planWith("es", 0.4);
    plan.actions.push({ ...plan.actions[0]!, propertyId: "second", weight: 0.9 });
    expect(donorWeights(plan).get("es")).toEqual({ weight: 0.9, propertyId: "second" });
    expect(donorWeights(undefined).size).toBe(0);
  });

  it("never lets a flag-gated action accelerate a default (evidence law)", () => {
    const plan = planWith("de", 0.9);
    plan.actions[0] = { ...plan.actions[0]!, grade: "C", shipMode: "experiment-flag" };
    expect(donorWeights(plan).size).toBe(0);
    const result = selectIntroductionBatch(
      input({
        plan,
        candidates: [lex("a", 1), lex("cognate", 2, { cognateWith: ["de"] })],
      }),
    );
    expect(result.batch[1]?.acceleratedBy).toBeUndefined();
    expect(result.batch[1]?.effectiveRank).toBe(2);
  });

  it("ignores contrast actions and non-lexicon engine scopes", () => {
    const contrastPlan = planWith("fr", 0.8);
    contrastPlan.actions[0] = { ...contrastPlan.actions[0]!, kind: "contrast" };
    expect(donorWeights(contrastPlan).size).toBe(0);
    const grammarPlan = planWith("fr", 0.8);
    grammarPlan.actions[0] = { ...grammarPlan.actions[0]!, engines: ["E4", "E10"] };
    expect(donorWeights(grammarPlan).size).toBe(0);
  });

  it("carries the audit pointer and an engine-scoped trace id", () => {
    const result = selectIntroductionBatch(
      input({
        plan: planWith("es", 1),
        candidates: [lex("cognate", 4, { cognateWith: ["es"] })],
      }),
    );
    expect(result.batch[0]?.acceleratedByProperty).toBe("es-prop");
    expect(result.batch[0]?.trace.traceId.startsWith("E12:")).toBe(true);
  });
});
