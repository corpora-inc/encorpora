import { describe, expect, it } from "vitest";
import { EventLog } from "@corpan-beyond/telemetry";
import type { LearnerProfile, TransferCell } from "@corpan-beyond/schema";
import type { MemoryState } from "@corpan-beyond/engine-fsrs";
import {
  DEFAULT_INTERCOMPREHENSION_POLICY,
  planFastTracks,
} from "@corpan-beyond/engine-intercomprehension";
import { decideFeedback, DEFAULT_FEEDBACK_POLICY } from "@corpan-beyond/engine-feedback";
import { CELLS } from "../src/app/data.js";
import { buildPlan } from "../src/app/plan.js";
import { assembleSession } from "../src/app/session.js";
import { buildVocabBatch, vocabCardId } from "../src/app/vocab.js";
import { auditGeneration, buildReading, coverageKnown } from "../src/app/reading.js";
import { auditPlan, buildRegistry, experimentsFromCells } from "../src/app/experiments.js";
import { scaffoldFor, scaffoldKindFor, unitEvidence } from "../src/app/scaffold.js";
import { makeModel, reviewCard, type CardStore } from "../src/app/cards.js";

const ja: LearnerProfile = { native: "ja", known: [], target: "en" };
const cmn: LearnerProfile = { native: "cmn", known: [], target: "en" };
const NOW = 1_767_000_000_000;

const planOf = (profile: LearnerProfile) => {
  const { plan, problems } = buildPlan(profile);
  expect(problems).toEqual([]);
  return plan;
};

/** A seasoned memory state without replaying reviews: only view.stability
 * is read by the sprint builder. */
const seasoned = (stabilityDays: number): MemoryState => ({
  model: "test",
  card: {},
  view: {
    state: "review" as MemoryState["view"]["state"],
    dueMs: NOW + 86_400_000,
    stability: stabilityDays,
    difficulty: 5,
    reps: 3,
    lapses: 0,
  },
});

describe("E12 vocabulary wiring", () => {
  it("accelerates gairaigo cognates for a Japanese learner and audits why", () => {
    const batch = buildVocabBatch(planOf(ja), {}, NOW).batch;
    const accelerated = batch.filter((p) => p.acceleratedBy === "ja");
    expect(accelerated.length).toBeGreaterThan(0);
    for (const pick of accelerated) {
      expect(pick.effectiveRank).toBeLessThan(pick.lexeme.frequencyRank);
      expect(pick.acceleratedByProperty).toBeTruthy();
    }
  });

  it("keeps introduced vocabulary in the review loop (review-only)", () => {
    // A lexeme with a store card left today's batch, but its due reviews
    // must still serve; the card comes back in review mode, like
    // placement-seeded cards do.
    const cardId = vocabCardId("vx-door");
    const due: CardStore = {
      [cardId]: { ...seasoned(2), view: { ...seasoned(2).view, dueMs: NOW - 1 } },
    };
    const out = assembleSession({
      plan: planOf(ja),
      store: due,
      log: new EventLog(),
      seed: 20261229,
      nowMs: NOW,
      servableFlags: new Set(),
    });
    const served = out.cards.find((c) => c.id === cardId);
    expect(served?.mode).toBe("review-due");
    expect(served?.payload.kind).toBe("vocab");
    expect(
      served?.payload.kind === "vocab" ? served.payload.pick : null,
    ).toBeUndefined();
    expect(out.vocab.batch.some((p) => p.lexeme.id === "vx-door")).toBe(false);
  });

  it("never batches confusable set-mates and excludes known lexemes", () => {
    const store: CardStore = { [vocabCardId("vx-door")]: seasoned(10) };
    const selection = buildVocabBatch(planOf(ja), store, NOW);
    expect(selection.neverBatchViolations).toEqual([]);
    expect(selection.batch.some((p) => p.lexeme.id === "vx-door")).toBe(false);
    const sets = selection.batch.flatMap((p) => p.lexeme.confusableSets ?? []);
    expect(new Set(sets).size).toBe(sets.length);
  });
});

describe("E5 reading and E14 generation wiring", () => {
  it("rejects every text for a learner with no evidence, naming reasons", () => {
    const result = buildReading(coverageKnown({}, undefined), {}, NOW);
    expect(result.selections).toEqual([]);
    expect(result.rejected.length).toBeGreaterThan(0);
    for (const rejection of result.rejected) {
      expect(rejection.reason).toContain("coverage");
    }
  });

  it("passes texts once placement seeding covers their words", () => {
    const known = coverageKnown({}, "B1");
    const result = buildReading(known, {}, NOW);
    expect(result.selections.length).toBeGreaterThan(0);
    for (const selection of result.selections) {
      expect(selection.coverage).toBeGreaterThanOrEqual(0.95);
    }
  });

  it("gates generated candidates by name and refuses clearance", () => {
    const audit = auditGeneration(coverageKnown({}, "B1"));
    const byId = new Map(
      [...audit.gates.accepted, ...audit.gates.rejected].map((d) => [
        d.candidate.id,
        d,
      ]),
    );
    expect(byId.get("gen-1")?.accepted).toBe(true);
    expect(byId.get("gen-3")?.accepted).toBe(false);
    expect(byId.get("gen-3")?.reasons.join(" ")).toContain("new words");
    expect(byId.get("gen-4")?.accepted).toBe(false);
    expect(byId.get("gen-4")?.reasons.join(" ")).toContain("band");
    expect(audit.clearance.cleared).toBe(false);
    expect(audit.clearance.reasons.join(" ")).toContain("below the 200");
  });
});

describe("E6 sprint and E7 feedback wiring", () => {
  const assemble = (store: CardStore) =>
    assembleSession({
      plan: planOf(ja),
      store,
      log: new EventLog(),
      seed: 20261229,
      nowMs: NOW,
      servableFlags: new Set(),
    });

  it("sprints only over items at or above the mastery floor", () => {
    const store: CardStore = {
      [vocabCardId("vx-door")]: seasoned(30),
      [vocabCardId("vx-milk")]: seasoned(2),
    };
    const { sprint } = assemble(store);
    const sprinted = sprint.rounds.flatMap((r) => r.items.map((i) => i.id));
    expect(sprinted).toContain(vocabCardId("vx-door"));
    expect(sprinted).not.toContain(vocabCardId("vx-milk"));
    const excluded = sprint.excluded.find(
      (e) => e.itemId === vocabCardId("vx-milk"),
    );
    expect(excluded?.reason).toContain("mastery floor");
    expect(
      sprint.rounds
        .flatMap((r) => r.items)
        .find((i) => i.id === vocabCardId("vx-door"))?.label,
    ).toBe("door");
  });

  it("sprints only over catalog-covered cards: the gate holds under time pressure", () => {
    // A seasoned store card whose id today's gate-filtered catalog does
    // not cover (for example a withheld flagged drill) must not sprint,
    // and must never surface as a raw internal id.
    const store: CardStore = {
      "prop:xx:some-withheld-flag": seasoned(30),
      [vocabCardId("vx-door")]: seasoned(30),
    };
    const { sprint } = assemble(store);
    const sprinted = sprint.rounds.flatMap((r) => r.items.map((i) => i.id));
    expect(sprinted).not.toContain("prop:xx:some-withheld-flag");
    expect(sprinted).toContain(vocabCardId("vx-door"));
  });

  it("decides the feedback contracts the session screens follow", () => {
    const { sprint, reading } = assemble({});
    expect(sprint.feedback.timing).toBe("session-end");
    expect(sprint.feedback.judgment).toBe("defer-to-learner");
    expect(sprint.recap.show).toBe("session-end");
    expect(reading.feedback.form).toBe("recast");
  });

  it("trusts an automated judge only past the measured gate", () => {
    const base = {
      policy: DEFAULT_FEEDBACK_POLICY,
      activity: "review" as const,
      packVersions: {},
      nowMs: NOW,
      sequence: 0,
    };
    expect(decideFeedback(base).judgment).toBe("defer-to-learner");
    expect(
      decideFeedback({
        ...base,
        judge: { judgeId: "weak", precision: 0.8, sampleSize: 500 },
      }).judgment,
    ).toBe("defer-to-learner");
    expect(
      decideFeedback({
        ...base,
        judge: { judgeId: "strong", precision: 0.99, sampleSize: 500 },
      }).judgment,
    ).toBe("auto");
  });
});

describe("governance wiring", () => {
  it("registers one running experiment per hypothesis-graded property", () => {
    const { registry, problems } = buildRegistry();
    expect(problems).toEqual([]);
    const experiments = experimentsFromCells(CELLS);
    expect(experiments.length).toBeGreaterThan(0);
    for (const exp of experiments) {
      expect(registry.get(exp.experimentId)?.status).toBe("running");
    }
  });

  it("clears every flag a real plan serves, through the audit", () => {
    const plan = planOf(cmn);
    expect(plan.experimentFlags.length).toBeGreaterThan(0);
    const audit = auditPlan(plan, buildRegistry().registry);
    expect(audit.errors).toEqual([]);
    expect(audit.rows.every((r) => r.servable)).toBe(true);
  });

  it("withholds flagged items when no experiment covers them (fail closed)", () => {
    const out = assembleSession({
      plan: planOf(cmn),
      store: {},
      log: new EventLog(),
      seed: 20261229,
      nowMs: NOW,
      // No servableFlags: nothing flagged may serve.
    });
    expect(out.withheld.length).toBeGreaterThan(0);
    expect(
      out.perception.some((p) => p.session.shipMode === "experiment-flag"),
    ).toBe(false);
    expect(
      out.cards.some(
        (c) =>
          c.payload.kind === "drill" &&
          c.payload.drill.shipMode === "experiment-flag",
      ),
    ).toBe(false);
  });
});

describe("E4 scaffold wiring", () => {
  it("scaffolds only where the content can honestly serve one", () => {
    expect(scaffoldKindFor("ja")).toBe("furigana");
    // The lexicon's pronunciations are katakana; until romanization
    // content exists, other scripts get no scaffold rather than a lie.
    expect(scaffoldKindFor("cmn")).toBeUndefined();
    expect(scaffoldKindFor("es")).toBeUndefined();
  });

  it("fades per unit on that unit's own evidence, and the override wins", () => {
    const log = new EventLog();
    const model = makeModel();
    let store: CardStore = {};
    const cardId = vocabCardId("vx-door");
    for (let i = 0; i < 20; i++) {
      const reviewed = reviewCard(model, store, cardId, 3, NOW + i * 60_000);
      store = reviewed.store;
      log.append({
        type: "review",
        learnerId: "t",
        cardId,
        timestampMs: NOW + i * 60_000,
        rating: 3,
        state: reviewed.stateBefore.view.state,
        target: "en",
        modality: "read",
        sessionPosition: i + 1,
        traceId: `t-${i}`,
      });
    }
    const evidence = unitEvidence(log.reviews(), cardId);
    expect(evidence.exposures).toBe(20);
    expect(evidence.accuracy).toBe(1);
    const earned = scaffoldFor(
      cardId, "vx-door", "furigana", log.reviews(), undefined, {}, NOW, 0,
    );
    expect(earned.level).toBe("partial");
    expect(earned.overridden).toBe(false);
    const overridden = scaffoldFor(
      cardId, "vx-door", "furigana", log.reviews(), "full", {}, NOW, 1,
    );
    expect(overridden.level).toBe("full");
    expect(overridden.overridden).toBe(true);
  });
});

describe("E9 intercomprehension wiring", () => {
  it("finds no fast-track toward English in the shipped cells (the data)", () => {
    const profile: LearnerProfile = {
      native: "pt",
      known: [{ code: "es", proficiency: "C1", recency: "active" }],
      target: "en",
    };
    const tracks = planFastTracks({
      policy: DEFAULT_INTERCOMPREHENSION_POLICY,
      profile,
      cells: CELLS,
      packVersions: {},
      nowMs: NOW,
    });
    expect(tracks).toEqual([]);
  });

  it("plans a staged track where a cell says fastTrack, capping group grades", () => {
    const cell: TransferCell = {
      l1: "rom",
      l1Members: ["es", "pt"],
      target: "en",
      memberScope: "test cell",
      paceModifier: 0.8,
      positiveProperties: [],
      negativeProperties: [],
      falseFriendSets: [],
      fastTrack: true,
      evidenceGrade: "A",
      evidenceRefs: [{ source: "test" }],
    };
    const tracks = planFastTracks({
      policy: DEFAULT_INTERCOMPREHENSION_POLICY,
      profile: { native: "ja", known: [{ code: "es", proficiency: "B2", recency: "active" }], target: "en" },
      cells: [cell],
      packVersions: {},
      nowMs: NOW,
    });
    expect(tracks.length).toBe(1);
    expect(tracks[0]?.donor).toBe("es");
    // A group cell's A grade attaches to named pairs only; a sibling
    // matched through the group inherits at most B.
    expect(tracks[0]?.grade).toBe("B");
    expect(tracks[0]?.stages[0]?.production).toBe("none");
  });
});
