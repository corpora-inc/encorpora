import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { LearnerProfile } from "@corpan-beyond/schema";
import { loadCells } from "../src/loader.js";
import { DEFAULT_MERGE_CONFIG, mergeProfile } from "../src/merge.js";

const DATA_DIR = fileURLToPath(new URL("../../../data/matrix/en/", import.meta.url));
const cells = loadCells(DATA_DIR);

function plan(profile: LearnerProfile) {
  return mergeProfile(profile, cells);
}

describe("loader", () => {
  it("loads all 12 validated cells", () => {
    expect(cells).toHaveLength(12);
  });
});

describe("mergeProfile", () => {
  it("ja-native plan is structurally different from es-native plan", () => {
    const ja = plan({ native: "ja", known: [], target: "en" });
    const es = plan({ native: "es", known: [], target: "en" });
    const jaIds = ja.actions.map((a) => a.propertyId);
    const esIds = es.actions.map((a) => a.propertyId);
    expect(jaIds).toContain("r-l-contrast");
    expect(jaIds).toContain("gairaigo-bridge");
    expect(esIds).toContain("articles-transfer");
    expect(esIds).toContain("vowel-tense-lax");
    expect(esIds).not.toContain("r-l-contrast");
    expect(jaIds).not.toContain("articles-transfer");
  });

  it("C-graded actions ship as experiment flags, never defaults", () => {
    const ta = plan({ native: "ta", known: [], target: "en" });
    expect(ta.actions.length).toBeGreaterThan(0);
    for (const action of ta.actions) {
      expect(action.shipMode).toBe("experiment-flag");
      expect(ta.experimentFlags).toContainEqual({
        flagId: action.propertyId,
        cell: action.donorGroup,
      });
    }
    const ja = plan({ native: "ja", known: [], target: "en" });
    const decay = ja.actions.find((a) => a.propertyId === "article-gains-decay");
    expect(decay?.shipMode).toBe("default");
  });

  it("the max-weight donor wins a shared property", () => {
    // retroflex-substitution exists in both the IA (B) and DRA (C) cells;
    // the native language must out-weigh a B1 known language.
    const merged = plan({
      native: "hi",
      known: [{ code: "ta", proficiency: "B1", recency: "active" }],
      target: "en",
    });
    const retroflex = merged.actions.find(
      (a) => a.propertyId === "retroflex-substitution",
    );
    expect(retroflex?.donor).toBe("hi");
    expect(retroflex?.donorGroup).toBe("ia");
    expect(retroflex?.shipMode).toBe("default");
  });

  it("a weak known language still contributes above the noise floor via heritage", () => {
    const withoutHeritage = plan({
      native: "xx",
      known: [{ code: "ko", proficiency: "A1", recency: "dormant" }],
      target: "en",
    });
    const withHeritage = plan({
      native: "xx",
      known: [{ code: "ko", proficiency: "A1", recency: "dormant", heritage: true }],
      target: "en",
    });
    const weak = withoutHeritage.actions.find((a) => a.propertyId === "r-l-allophonic-split");
    const boosted = withHeritage.actions.find((a) => a.propertyId === "r-l-allophonic-split");
    expect(weak).toBeUndefined();
    expect(boosted).toBeDefined();
    expect(boosted!.weight).toBe(DEFAULT_MERGE_CONFIG.heritagePhonologyLexiconFloor);
  });

  it("heritage floor applies only to sound/lexicon engines", () => {
    const merged = plan({
      native: "xx",
      known: [{ code: "ko", proficiency: "A1", recency: "dormant", heritage: true }],
      target: "en",
    });
    const grammar = merged.actions.find((a) => a.propertyId === "articles");
    expect(grammar).toBeUndefined();
  });

  it("pins the cells used and the native pace modifier", () => {
    const merged = plan({ native: "de", known: [], target: "en" });
    expect(merged.cellsUsed["ger"]).toBeTruthy();
    expect(merged.paceModifier).toBe(0.7);
  });

  it("is deterministic", () => {
    const profile: LearnerProfile = {
      native: "hi",
      known: [{ code: "en", proficiency: "B1", recency: "active" }],
      target: "en",
    };
    expect(plan(profile)).toEqual(plan(profile));
  });

  it("member-scoped findings never fire for a sibling language", () => {
    const es = plan({ native: "es", known: [], target: "en" });
    const fr = plan({ native: "fr", known: [], target: "en" });
    const esIds = es.actions.map((a) => a.propertyId);
    const frIds = fr.actions.map((a) => a.propertyId);
    // fr-scoped adverb placement must not leak to es, and vice versa.
    expect(esIds).not.toContain("adverb-placement-svao");
    expect(frIds).toContain("adverb-placement-svao");
    expect(frIds).not.toContain("sc-onset-epenthesis");
    expect(esIds).toContain("sc-onset-epenthesis");
    // Group-wide properties still fire for both.
    expect(esIds).toContain("vowel-tense-lax");
    expect(frIds).toContain("vowel-tense-lax");
  });
});

describe("false-friend inventories", () => {
  it("are member-scoped: es gets the es→en set, fr gets nothing", () => {
    const es = plan({ native: "es", known: [], target: "en" });
    const fr = plan({ native: "fr", known: [], target: "en" });
    expect(es.falseFriends.map((s) => s.setId)).toContain("es-en-classic-1");
    expect(fr.falseFriends).toHaveLength(0);
    const set = es.falseFriends.find((s) => s.setId === "es-en-classic-1");
    expect(set?.donor).toBe("es");
    expect(set?.donorGroup).toBe("rom");
    expect(set?.weight).toBe(1);
    expect(set?.items.some((i) => i.includes("embarazada"))).toBe(true);
    expect(set?.refs.length).toBeGreaterThan(0);
  });

  it("follow donor weight and the noise floor", () => {
    const strong = plan({
      native: "ja",
      known: [{ code: "es", proficiency: "B2", recency: "active" }],
      target: "en",
    });
    const faded = plan({
      native: "ja",
      known: [{ code: "es", proficiency: "A1", recency: "dormant" }],
      target: "en",
    });
    const strongSet = strong.falseFriends.find((s) => s.donor === "es");
    expect(strongSet?.weight).toBeCloseTo(
      DEFAULT_MERGE_CONFIG.proficiencyWeight.B2 * DEFAULT_MERGE_CONFIG.recencyWeight.active,
    );
    // 0.2 × 0.4 = 0.08 sits below the 0.15 noise floor.
    expect(faded.falseFriends.find((s) => s.donor === "es")).toBeUndefined();
    // But a heritage language keeps its lexicon weight (E3 floor).
    const heritage = plan({
      native: "ja",
      known: [{ code: "es", proficiency: "A1", recency: "dormant", heritage: true }],
      target: "en",
    });
    expect(heritage.falseFriends.find((s) => s.donor === "es")?.weight).toBe(
      DEFAULT_MERGE_CONFIG.heritagePhonologyLexiconFloor,
    );
  });
});
