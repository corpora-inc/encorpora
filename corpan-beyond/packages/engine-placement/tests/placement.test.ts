import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createFsrsModel } from "@corpan-beyond/engine-fsrs";
import {
  loadCells,
  mergeProfile,
  type MergedPlan,
} from "@corpan-beyond/personalization";
import {
  buildPlacementProbes,
  creditPlacedItems,
  DEFAULT_PLACEMENT_POLICY,
  routeOnboarding,
  seedKnownState,
  validatePlacementPolicy,
  walkStaircase,
} from "../src/index.js";

const CELLS = loadCells(
  fileURLToPath(new URL("../../../data/matrix/en/", import.meta.url)),
);

function planFor(native: string): MergedPlan {
  return mergeProfile({ native, known: [], target: "en" }, CELLS);
}

describe("onboarding routes", () => {
  it("childhood exposure routes to heritage: skip aural, literacy first, savings", () => {
    const route = routeOnboarding({ priorStudy: false, childhoodExposure: true, canRead: false });
    expect(route.profile).toBe("heritage");
    expect(route.skipAuralOnRamp).toBe(true);
    expect(route.literacyAndRegisterFirst).toBe(true);
    expect(route.savingsPlacement).toBe(true);
    expect(route.refs.length).toBeGreaterThan(0);
  });

  it("prior study without childhood exposure routes to returning with savings", () => {
    const route = routeOnboarding({ priorStudy: true, childhoodExposure: false, canRead: true });
    expect(route.profile).toBe("returning");
    expect(route.savingsPlacement).toBe(true);
    expect(route.skipAuralOnRamp).toBe(false);
  });

  it("neither routes to true beginner without savings placement", () => {
    const route = routeOnboarding({ priorStudy: false, childhoodExposure: false, canRead: false });
    expect(route.profile).toBe("true-beginner");
    expect(route.savingsPlacement).toBe(false);
  });
});

describe("plan-driven probes", () => {
  it("hi: exposure checks are forced by both IA E8/E5 properties; vocab floor stays A0", () => {
    const probes = buildPlacementProbes(planFor("hi"));
    const exposure = probes.filter((p) => p.kind === "exposure-check");
    expect(exposure.map((p) => p.drivingPropertyId).sort()).toEqual([
      "indian-english-exposure",
      "placement-separates-profiles",
    ]);
    expect(exposure.every((p) => p.mandatory)).toBe(true);
    expect(probes.find((p) => p.kind === "vocabulary")?.startBand).toBe("A0");
  });

  it("es: Latinate head start raises the vocabulary floor; articles pretest present", () => {
    const probes = buildPlacementProbes(planFor("es"));
    const vocab = probes.find((p) => p.kind === "vocabulary");
    expect(vocab?.startBand).toBe("A2");
    expect(vocab?.drivingPropertyId).toBe("latinate-academic-register");
    expect(probes.some((p) => p.kind === "exposure-check")).toBe(false);
    const pretest = probes.find((p) => p.kind === "feature-pretest");
    expect(pretest?.feature).toBe("articles");
    expect(pretest?.drivingPropertyId).toBe("articles-transfer");
  });

  it("ta: the exposure check carries the experiment flag of its C-graded driver", () => {
    const probes = buildPlacementProbes(planFor("ta"));
    const exposure = probes.find((p) => p.drivingPropertyId === "english-medium-exposure");
    expect(exposure?.kind).toBe("exposure-check");
    expect(exposure?.shipMode).toBe("experiment-flag");
  });

  it("member scoping: tl's English-contact head start never fires for id", () => {
    expect(buildPlacementProbes(planFor("tl")).find((p) => p.kind === "vocabulary")?.startBand).toBe("A2");
    expect(buildPlacementProbes(planFor("id")).find((p) => p.kind === "vocabulary")?.startBand).toBe("A0");
  });

  it("is deterministic", () => {
    expect(buildPlacementProbes(planFor("hi"))).toEqual(buildPlacementProbes(planFor("hi")));
  });
});

describe("staircase", () => {
  const policy = DEFAULT_PLACEMENT_POLICY;

  it("converges when the walk oscillates on a boundary and places at its lower edge", () => {
    const result = walkStaircase("A0", [true, true, true, false, true, false], policy);
    expect(result.converged).toBe(true);
    expect(result.band).toBe("A2");
    expect(result.path).toEqual([1, 2, 3, 2, 3, 2]);
  });

  it("does not conclude while the walk is still travelling", () => {
    const up = walkStaircase("A0", [true, true, true, true, true, true], policy);
    expect(up.converged).toBe(false);
    expect(up.band).toBe("C1"); // clamped at the top
    const down = walkStaircase("A1", [false, false, false, false, false, false], policy);
    expect(down.converged).toBe(false);
    expect(down.band).toBe("A0"); // clamped at the floor
  });

  it("needs the policy minimum before concluding", () => {
    const short = walkStaircase("A0", [true, false], policy);
    expect(short.converged).toBe(false);
  });
});

describe("savings credit", () => {
  const model = createFsrsModel({ desiredRetention: 0.9, maximumIntervalDays: 365 });
  const now = 1_700_000_000_000;

  it("a placed item starts as relearned material, not a new card", () => {
    const seeded = seedKnownState(model, DEFAULT_PLACEMENT_POLICY, now);
    expect(seeded.state.view.reps).toBe(1);
    expect(seeded.intervalDays).toBeGreaterThan(0.5);
    const fresh = model.newState(now);
    expect(fresh.view.reps).toBe(0);
  });

  it("credits deterministically across a placed item list", () => {
    const a = creditPlacedItems(model, DEFAULT_PLACEMENT_POLICY, ["w1", "w2"], now);
    const b = creditPlacedItems(model, DEFAULT_PLACEMENT_POLICY, ["w1", "w2"], now);
    expect(a).toEqual(b);
    expect(a.map((c) => c.itemId)).toEqual(["w1", "w2"]);
  });
});

describe("policy", () => {
  it("default validates; a refless savings rule is rejected", () => {
    expect(validatePlacementPolicy(DEFAULT_PLACEMENT_POLICY)).toEqual([]);
    const bad = {
      ...DEFAULT_PLACEMENT_POLICY,
      savingsSeed: { ...DEFAULT_PLACEMENT_POLICY.savingsSeed, refs: [] },
    };
    expect(validatePlacementPolicy(bad).some((e) => e.includes("must carry refs"))).toBe(true);
  });
});
