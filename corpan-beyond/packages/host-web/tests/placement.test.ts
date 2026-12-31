import { describe, expect, it } from "vitest";
import { PLACEMENT_BANDS } from "@corpan-beyond/engine-placement";
import type { LearnerProfile } from "@corpan-beyond/schema";
import { PLACEMENT_ITEMS } from "../src/app/content.js";
import { makeModel } from "../src/app/cards.js";
import { buildPlan } from "../src/app/plan.js";
import {
  answerItem,
  currentBand,
  finishPlacement,
  nextItem,
  startPlacement,
} from "../src/app/placement.js";

const plan = () => buildPlan({ native: "ja", known: [], target: "en" } satisfies LearnerProfile).plan;

describe("placement content", () => {
  it("covers every band with at least three items", () => {
    for (const band of PLACEMENT_BANDS) {
      expect(
        PLACEMENT_ITEMS.filter((i) => i.band === band).length,
      ).toBeGreaterThanOrEqual(3);
    }
    expect(new Set(PLACEMENT_ITEMS.map((i) => i.id)).size).toBe(
      PLACEMENT_ITEMS.length,
    );
  });
});

describe("placement flow", () => {
  it("walks the staircase to a band and credits only proven items", () => {
    let state = startPlacement(plan());
    expect(PLACEMENT_BANDS).toContain(currentBand(state));
    // Knows everything through B1, misses above: a plausible learner.
    const knows = new Set(["A0", "A1", "A2", "B1"]);
    while (!state.done) {
      const item = nextItem(state);
      if (!item) break;
      state = answerItem(state, item, knows.has(item.band));
    }
    expect(state.answers.length).toBeGreaterThanOrEqual(6);
    const outcome = finishPlacement(state, makeModel(), {}, 1_767_000_000_000);
    expect(PLACEMENT_BANDS).toContain(outcome.band);
    expect(outcome.creditedIds.length).toBe(state.correctIds.length);
    for (const id of outcome.creditedIds) {
      expect(id.startsWith("place:")).toBe(true);
      expect(outcome.store[id]).toBeDefined();
    }
    expect(outcome.seedGrade).toBe("T2");
  });

  it("never serves the same item twice", () => {
    let state = startPlacement(plan());
    const seen = new Set<string>();
    for (let i = 0; i < 18 && !state.done; i++) {
      const item = nextItem(state);
      if (!item) break;
      expect(seen.has(item.id)).toBe(false);
      seen.add(item.id);
      state = answerItem(state, item, i % 2 === 0);
    }
  });
});
