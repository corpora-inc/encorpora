import { describe, expect, it } from "vitest";
import {
  isLanguageCode,
  mayShipAsDefault,
  toSrsBenchmarkRows,
  validateCell,
  validateIntroductionBatch,
  validatePack,
  validateProfile,
  type LearnerProfile,
  type ParameterPack,
  type ReviewEvent,
  type TransferCell,
} from "../src/index.js";

// Synthetic test fixtures. Values and refs are fabricated for validator
// tests only; real pair data lands in data/ with real sources.
const FIXTURE_REF = [{ source: "test-fixture" }];

function fixtureProfile(): LearnerProfile {
  return {
    native: "es",
    known: [
      { code: "en", proficiency: "B2", recency: "active" },
      { code: "pt-br", proficiency: "A2", recency: "dormant", heritage: true },
    ],
    target: "ja",
  };
}

function fixtureCell(): TransferCell {
  return {
    l1: "es",
    target: "en",
    memberScope: "test fixture: all members",
    paceModifier: 1,
    positiveProperties: [
      {
        id: "cognate-stock",
        statement: "large shared Latinate vocabulary",
        engines: ["E3", "E12"],
        grade: "A",
        refs: FIXTURE_REF,
      },
    ],
    negativeProperties: [
      {
        id: "vowel-inventory",
        statement: "five-vowel system vs larger target inventory",
        engines: ["E2"],
        grade: "B",
        refs: FIXTURE_REF,
      },
    ],
    falseFriendSets: [{ id: "ff-001", items: ["embarazada ≠ embarrassed"] }],
    fastTrack: false,
    evidenceGrade: "A",
    evidenceRefs: FIXTURE_REF,
  };
}

function fixturePack(): ParameterPack {
  return {
    id: "test-pair",
    scope: "pair",
    version: "0.1.0",
    memberScope: "test fixture: all members",
    engines: ["E1", "E2"],
    dials: {
      desiredRetention: { value: 0.9, grade: "T2", refs: FIXTURE_REF },
    },
  };
}

describe("validateProfile", () => {
  it("accepts a well-formed profile", () => {
    expect(validateProfile(fixtureProfile())).toEqual([]);
  });

  it("rejects target equal to native", () => {
    const profile = { ...fixtureProfile(), target: "es" };
    expect(validateProfile(profile)).toContainEqual(
      expect.stringContaining("target equals native"),
    );
  });

  it("rejects duplicate known languages", () => {
    const profile = fixtureProfile();
    profile.known.push({ code: "en", proficiency: "A1", recency: "recent" });
    expect(validateProfile(profile).join("\n")).toContain("duplicate language");
  });

  it("rejects invalid codes and levels", () => {
    const profile = fixtureProfile();
    profile.native = "Spanish";
    profile.known[0]!.proficiency = "fluent" as never;
    const errors = validateProfile(profile).join("\n");
    expect(errors).toContain("invalid language code");
    expect(errors).toContain("invalid proficiency");
  });
});

describe("validateCell", () => {
  it("accepts a well-formed cell", () => {
    expect(validateCell(fixtureCell())).toEqual([]);
  });

  it("rejects paceModifier outside bounds", () => {
    const cell = { ...fixtureCell(), paceModifier: 9 };
    expect(validateCell(cell).join("\n")).toContain("paceModifier");
  });

  it("rejects an empty memberScope", () => {
    const cell = { ...fixtureCell(), memberScope: " " };
    expect(validateCell(cell).join("\n")).toContain("memberScope");
  });

  it("rejects properties with unknown engines or missing refs", () => {
    const cell = fixtureCell();
    cell.negativeProperties[0]!.engines = ["E99"];
    cell.positiveProperties[0]!.refs = [];
    const errors = validateCell(cell).join("\n");
    expect(errors).toContain('unknown engine "E99"');
    expect(errors).toContain("no evidence refs");
  });
});

describe("validatePack", () => {
  it("accepts a well-formed pack", () => {
    expect(validatePack(fixturePack())).toEqual([]);
  });

  it("rejects bad scope, version, and ungraded dials", () => {
    const pack = fixturePack();
    pack.scope = "global" as never;
    pack.version = "v1";
    pack.dials["speed"] = { value: 2, grade: "high" as never, refs: [] };
    const errors = validatePack(pack).join("\n");
    expect(errors).toContain("invalid scope");
    expect(errors).toContain("MAJOR.MINOR.PATCH");
    expect(errors).toContain('invalid grade "high"');
    expect(errors).toContain("no evidence refs");
  });
});

describe("validateIntroductionBatch (never-batch rule)", () => {
  const sets = new Map<string, readonly string[]>([
    ["colors", ["item-red", "item-blue", "item-green"]],
    ["radical-木", ["item-tree", "item-forest"]],
  ]);

  it("allows one member of a confusable set per batch", () => {
    expect(
      validateIntroductionBatch(["item-red", "item-tree", "item-dog"], sets),
    ).toEqual([]);
  });

  it("rejects two members of one set in a batch", () => {
    const errors = validateIntroductionBatch(
      ["item-red", "item-blue", "item-dog"],
      sets,
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('"colors"');
  });
});

describe("toSrsBenchmarkRows", () => {
  it("computes per-card order and day deltas", () => {
    const day = 24 * 60 * 60 * 1000;
    const base: Omit<ReviewEvent, "cardId" | "timestampMs" | "rating"> = {
      type: "review",
      learnerId: "local-1",
      state: "review",
      target: "en",
    };
    const events: ReviewEvent[] = [
      { ...base, cardId: "a", timestampMs: 10 * day, rating: 3 },
      { ...base, cardId: "b", timestampMs: 10 * day, rating: 1 },
      { ...base, cardId: "a", timestampMs: 13 * day, rating: 4 },
    ];
    const rows = toSrsBenchmarkRows(events);
    expect(rows).toContainEqual({ card_id: "a", review_th: 1, delta_t: -1, rating: 3 });
    expect(rows).toContainEqual({ card_id: "a", review_th: 2, delta_t: 3, rating: 4 });
    expect(rows).toContainEqual({ card_id: "b", review_th: 1, delta_t: -1, rating: 1 });
  });
});

describe("mayShipAsDefault", () => {
  it("allows strong grades and refuses hypotheses", () => {
    for (const grade of ["T1", "T2", "T3", "A", "B"] as const) {
      expect(mayShipAsDefault(grade)).toBe(true);
    }
    for (const grade of ["T4", "T5", "T6", "C*", "C"] as const) {
      expect(mayShipAsDefault(grade)).toBe(false);
    }
  });
});

describe("isLanguageCode", () => {
  it("accepts lowercase codes and rejects everything else", () => {
    for (const code of ["en", "cmn", "pt-br", "zh-hant"]) {
      expect(isLanguageCode(code)).toBe(true);
    }
    for (const value of ["EN", "e", "", 42, null, undefined]) {
      expect(isLanguageCode(value)).toBe(false);
    }
  });
});

describe("validateCell: false-friend sets", () => {
  it("rejects out-of-group members, target as member, and empty items", () => {
    const cell = fixtureCell();
    cell.falseFriendSets = [
      { id: "ok", items: ["a ≠ b"], members: [cell.l1Members?.[0] ?? cell.l1] },
      { id: "bad-member", items: ["a ≠ b"], members: ["xx"] },
      { id: "bad-target", items: ["a ≠ b"], members: [cell.target] },
      { id: "bad-items", items: [" "] },
      { id: "", items: ["a ≠ b"] },
      { id: "ok", items: ["dup id"] },
    ];
    const errors = validateCell(cell);
    expect(errors.some((e) => e.includes('member "xx"'))).toBe(true);
    expect(errors.some((e) => e.includes("listed as a member"))).toBe(true);
    expect(errors.some((e) => e.includes("empty item"))).toBe(true);
    expect(errors.some((e) => e.includes("empty id"))).toBe(true);
    expect(errors.some((e) => e.includes("duplicate set id"))).toBe(true);
    expect(errors.some((e) => e.includes("falseFriendSets[0]"))).toBe(false);
  });
});
