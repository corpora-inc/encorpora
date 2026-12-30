import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEFAULT_POLICY, planSession } from "@corpan-beyond/engine-fsrs";
import {
  loadCells,
  mergeProfile,
  type MergedPlan,
} from "@corpan-beyond/personalization";
import { buildContrastDrills, contrastConfusableSets } from "../src/index.js";

const DATA_DIR = fileURLToPath(new URL("../../../data/matrix/en/", import.meta.url));
const cells = loadCells(DATA_DIR);

function planFor(native: string): MergedPlan {
  return mergeProfile({ native, known: [], target: "en" }, cells);
}

describe("buildContrastDrills", () => {
  it("builds paired-contrast drills from the ja gairaigo inventory", () => {
    const drills = buildContrastDrills(planFor("ja"));
    const ff = drills.filter((d) => d.kind === "false-friend-contrast");
    expect(ff).toHaveLength(8);
    expect(ff.every((d) => d.confusableGroup === "ff:ja:ja-en-gairaigo-shift-1")).toBe(true);
    expect(ff.some((d) => d.prompt.includes("マンション"))).toBe(true);
    // Trap and correction in the same item: the prompt names both readings.
    expect(ff.every((d) => d.prompt.includes("≠"))).toBe(true);
    // The exploit action tagged E3 becomes a bridge drill.
    expect(drills.some((d) => d.id === "prop:ja:gairaigo-bridge" && d.kind === "bridge")).toBe(true);
  });

  it("keeps sibling scoping: fr drills contain no es inventory", () => {
    const fr = buildContrastDrills(planFor("fr"));
    expect(fr.filter((d) => d.kind === "false-friend-contrast")).toHaveLength(0);
    const es = buildContrastDrills(planFor("es"));
    expect(es.some((d) => d.prompt.includes("embarazada"))).toBe(true);
  });

  it("carries ship mode through from the evidence law", () => {
    const synthetic: MergedPlan = {
      target: "en",
      mergeVersion: "0.1.0",
      cellsUsed: { xx: "test" },
      actions: [
        {
          kind: "contrast",
          propertyId: "inferred-contrast",
          statement: "an inferred E3 contrast",
          engines: ["E3"],
          donor: "tl",
          donorGroup: "aus",
          memberScoped: true,
          weight: 0.9,
          grade: "C",
          shipMode: "experiment-flag",
          refs: [{ source: "test-fixture" }],
        },
        {
          kind: "contrast",
          propertyId: "not-e3",
          statement: "an E2-only property produces no contrast drill",
          engines: ["E2"],
          donor: "tl",
          donorGroup: "aus",
          memberScoped: false,
          weight: 0.8,
          grade: "B",
          shipMode: "default",
          refs: [{ source: "test-fixture" }],
        },
      ],
      falseFriends: [],
      experimentFlags: [{ flagId: "inferred-contrast", cell: "aus" }],
      paceModifier: 1,
    };
    const drills = buildContrastDrills(synthetic);
    expect(drills).toHaveLength(1);
    expect(drills[0]?.kind).toBe("property-contrast");
    expect(drills[0]?.shipMode).toBe("experiment-flag");
  });

  it("is deterministic and weight-ordered", () => {
    const a = buildContrastDrills(planFor("ja"));
    const b = buildContrastDrills(planFor("ja"));
    expect(a).toEqual(b);
    for (let i = 1; i < a.length; i++) {
      expect(a[i - 1]!.weight).toBeGreaterThanOrEqual(a[i]!.weight);
    }
  });
});

describe("never-batch integration with the E1 planner", () => {
  it("introduces at most one member of a false-friend set per session", () => {
    const drills = buildContrastDrills(planFor("ja"));
    const confusableSets = contrastConfusableSets(drills);
    expect(confusableSets.size).toBe(1);
    expect(confusableSets.get("ff:ja:ja-en-gairaigo-shift-1")).toHaveLength(8);

    const session = planSession({
      policy: DEFAULT_POLICY,
      seed: 7,
      dueReviews: [],
      newCandidates: drills.map((d) => d.id),
      confusableSets,
      maxItems: DEFAULT_POLICY.newPerSession,
    });
    expect(session.batchViolations).toHaveLength(0);
    const ffIntroduced = session.introduced.filter((id) => id.startsWith("ff:"));
    expect(ffIntroduced).toHaveLength(1);
    // The bridge drill is unconstrained and still gets introduced.
    expect(session.introduced).toContain("prop:ja:gairaigo-bridge");
  });

  it("emits no constraint for groups of one", () => {
    const sets = contrastConfusableSets([
      {
        id: "ff:x:solo:1",
        kind: "false-friend-contrast",
        prompt: "a ≠ b",
        donor: "ja",
        donorGroup: "jpn",
        weight: 1,
        shipMode: "default",
        confusableGroup: "ff:x:solo",
        refs: [],
      },
    ]);
    expect(sets.size).toBe(0);
  });
});
