import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  loadCells,
  mergeProfile,
  type MergedPlan,
} from "@corpan-beyond/personalization";
import {
  loadCapsules,
  selectCapsules,
  validateCapsule,
  type GrammarCapsule,
} from "../src/index.js";

const CELLS = loadCells(
  fileURLToPath(new URL("../../../data/matrix/en/", import.meta.url)),
);
const CAPSULES = loadCapsules(
  fileURLToPath(new URL("../../../data/capsules/en/", import.meta.url)),
);

function planFor(native: string): MergedPlan {
  return mergeProfile({ native, known: [], target: "en" }, CELLS);
}

function articleCapsule(native: string) {
  return selectCapsules(planFor(native), CAPSULES).find(
    (c) => c.feature === "articles",
  );
}

describe("capsule data", () => {
  it("loads and validates the articles capsule", () => {
    expect(CAPSULES).toHaveLength(1);
    expect(CAPSULES[0]?.id).toBe("en-articles");
  });

  it("validateCapsule rejects ambiguous activation and ungraded variants", () => {
    const bad: GrammarCapsule = {
      id: "x",
      feature: "f",
      target: "en",
      version: "0.1.0",
      variants: [
        { id: "a", summary: "s", activatesOn: ["p1"], grade: "A", refs: [{ source: "t" }] },
        { id: "b", summary: "s", activatesOn: ["p1"], grade: "A", refs: [] },
      ],
    };
    const errors = validateCapsule(bad);
    expect(errors.some((e) => e.includes('activates both "a" and "b"'))).toBe(true);
    expect(errors.some((e) => e.includes("no evidence refs"))).toBe(true);
  });
});

describe("selectCapsules: articles", () => {
  it("article-less L1 gets the full module (ru, ko, tr)", () => {
    for (const native of ["ru", "ko", "tr"]) {
      const capsule = articleCapsule(native);
      expect(capsule?.variantId).toBe("full");
      expect(capsule?.shipMode).toBe("default");
    }
  });

  it("article-transfer L1 gets the reduced module (es, el)", () => {
    for (const native of ["es", "el"]) {
      const capsule = articleCapsule(native);
      expect(capsule?.variantId).toBe("reduced");
      expect(capsule?.donor).toBe(native);
    }
  });

  it("specificity law: Bulgarian's scoped article concept beats the group row", () => {
    const capsule = articleCapsule("bg");
    expect(capsule?.variantId).toBe("concept-bridge");
    expect(capsule?.drivingPropertyId).toBe("bg-article-concept");
    // Grade C variant: never a silent default.
    expect(capsule?.shipMode).toBe("experiment-flag");
    // The sibling without the scoped property still gets the full module.
    expect(articleCapsule("ru")?.drivingPropertyId).toBe("articles-fluctuation");
  });

  it("ja gets the full module plus the Umeda re-exposure hook into E1", () => {
    const capsule = articleCapsule("ja");
    expect(capsule?.variantId).toBe("full");
    expect(capsule?.reExposure?.policy).toBe("aggressive-spaced-re-exposure");
    expect(capsule?.reExposure?.drivingPropertyId).toBe("article-gains-decay");
  });

  it("C-graded driving evidence flags the capsule (ta)", () => {
    const capsule = articleCapsule("ta");
    expect(capsule?.variantId).toBe("full");
    expect(capsule?.shipMode).toBe("experiment-flag");
  });

  it("a stronger donor outweighs a weaker one (ru native beats es B2)", () => {
    const plan = mergeProfile(
      {
        native: "ru",
        known: [{ code: "es", proficiency: "B2", recency: "active" }],
        target: "en",
      },
      CELLS,
    );
    const capsule = selectCapsules(plan, CAPSULES).find((c) => c.feature === "articles");
    expect(capsule?.variantId).toBe("full");
    expect(capsule?.donor).toBe("ru");
  });

  it("no article signal, no capsule (de)", () => {
    expect(articleCapsule("de")).toBeUndefined();
  });

  it("is deterministic", () => {
    const a = selectCapsules(planFor("bg"), CAPSULES);
    const b = selectCapsules(planFor("bg"), CAPSULES);
    expect(a).toEqual(b);
  });
});
