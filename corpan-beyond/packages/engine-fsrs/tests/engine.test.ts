import { describe, expect, it } from "vitest";
import {
  createFsrsModel,
  DEFAULT_POLICY,
  makeTrace,
  planSession,
  validatePolicy,
  verifyPlan,
  type MemoryState,
  type SessionPlanInput,
} from "../src/index.js";

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 0, 1);

/** Replay a sequence of ratings, each applied exactly when the card is due. */
function replay(
  model: ReturnType<typeof createFsrsModel>,
  ratings: readonly (1 | 2 | 3 | 4)[],
): { state: MemoryState; lastIntervalDays: number } {
  let state = model.newState(T0);
  let lastIntervalDays = 0;
  for (const rating of ratings) {
    const at = Math.max(state.view.dueMs, T0);
    const outcome = model.review(state, rating, at);
    state = outcome.state;
    lastIntervalDays = outcome.intervalDays;
  }
  return { state, lastIntervalDays };
}

describe("FSRS memory model wrapper", () => {
  const model = createFsrsModel({ desiredRetention: 0.9, maximumIntervalDays: 365 });

  it("new state starts as new with zero reps", () => {
    const state = model.newState(T0);
    expect(state.view.state).toBe("new");
    expect(state.view.reps).toBe(0);
  });

  it("repeated Good answers grow stability and intervals", () => {
    const { state, lastIntervalDays } = replay(model, [3, 3, 3, 3, 3]);
    expect(state.view.state).toBe("review");
    expect(state.view.reps).toBe(5);
    expect(state.view.stability).toBeGreaterThan(1);
    expect(lastIntervalDays).toBeGreaterThan(1);
  });

  it("Again after success is a lapse into relearning", () => {
    const good = replay(model, [3, 3, 3]);
    const outcome = model.review(good.state, 1, good.state.view.dueMs);
    expect(outcome.state.view.lapses).toBe(good.state.view.lapses + 1);
    expect(outcome.state.view.state).toBe("relearning");
  });

  it("retrievability decays over elapsed time", () => {
    const { state } = replay(model, [3, 3, 3]);
    const soon = model.retrievability(state, state.view.dueMs);
    const later = model.retrievability(state, state.view.dueMs + 60 * DAY);
    expect(later).toBeLessThan(soon);
    expect(soon).toBeGreaterThan(0.5);
  });

  it("lower desired retention yields longer intervals (the dial works)", () => {
    const lax = createFsrsModel({ desiredRetention: 0.8, maximumIntervalDays: 3650 });
    const strict = createFsrsModel({ desiredRetention: 0.95, maximumIntervalDays: 3650 });
    const laxRun = replay(lax, [3, 3, 3, 3]);
    const strictRun = replay(strict, [3, 3, 3, 3]);
    expect(laxRun.lastIntervalDays).toBeGreaterThan(strictRun.lastIntervalDays);
  });

  it("is deterministic: identical inputs give identical outcomes", () => {
    const a = replay(model, [3, 2, 3, 4, 3]);
    const b = replay(model, [3, 2, 3, 4, 3]);
    expect(a.state).toEqual(b.state);
    expect(a.lastIntervalDays).toBe(b.lastIntervalDays);
  });

  it("round-trips state through JSON (offline store contract)", () => {
    const { state } = replay(model, [3, 3]);
    const revived = JSON.parse(JSON.stringify(state)) as MemoryState;
    const direct = model.review(state, 3, state.view.dueMs);
    const viaJson = model.review(revived, 3, revived.view.dueMs);
    expect(viaJson.state.view).toEqual(direct.state.view);
  });
});

describe("review policy", () => {
  it("validates its config bounds", () => {
    expect(validatePolicy(DEFAULT_POLICY)).toEqual([]);
    const errors = validatePolicy({
      ...DEFAULT_POLICY,
      desiredRetention: 0.5,
      minConfusableGap: 0,
      version: "v1",
    }).join("\n");
    expect(errors).toContain("desiredRetention");
    expect(errors).toContain("minConfusableGap");
    expect(errors).toContain("MAJOR.MINOR.PATCH");
  });

  const sets = new Map<string, readonly string[]>([
    ["colors", ["new-red", "new-blue", "rev-green"]],
    ["week", ["new-monday", "new-tuesday"]],
  ]);
  const input: SessionPlanInput = {
    policy: { ...DEFAULT_POLICY, newPerSession: 4, minConfusableGap: 3 },
    seed: 42,
    dueReviews: ["rev-green", "rev-dog", "rev-cat", "rev-sun", "rev-moon"],
    newCandidates: ["new-red", "new-blue", "new-monday", "new-tuesday", "new-fish"],
    confusableSets: sets,
    maxItems: 10,
  };

  it("introduction batch takes at most one member per confusable set", () => {
    const plan = planSession(input);
    expect(plan.introduced).toContain("new-red");
    expect(plan.introduced).not.toContain("new-blue");
    expect(plan.introduced).toContain("new-monday");
    expect(plan.introduced).not.toContain("new-tuesday");
    expect(plan.introduced).toContain("new-fish");
    expect(verifyPlan(plan, sets)).toEqual([]);
  });

  it("keeps confusable set-mates at least the configured gap apart", () => {
    const plan = planSession(input);
    const positions = new Map(plan.queue.map((item, i) => [item.id, i]));
    const red = positions.get("new-red");
    const green = positions.get("rev-green");
    expect(red).toBeDefined();
    expect(green).toBeDefined();
    expect(Math.abs((red as number) - (green as number))).toBeGreaterThanOrEqual(3);
  });

  it("is deterministic for the same seed", () => {
    expect(planSession(input)).toEqual(planSession(input));
  });

  it("respects the session budget", () => {
    const plan = planSession({ ...input, maxItems: 4 });
    expect(plan.queue.length).toBe(4);
  });
});

describe("decision traces", () => {
  it("builds reproducible trace ids", () => {
    const context = {
      policyVersion: "0.1.0",
      packVersions: { "jpn→en": "0.1.0" },
      seed: 42,
      nowMs: T0,
    };
    const a = makeTrace(context, "review-due", 0);
    const b = makeTrace(context, "review-due", 0);
    expect(a).toEqual(b);
    expect(a.traceId).toContain("0.1.0");
    expect(makeTrace(context, "new-intro", 1).traceId).not.toBe(a.traceId);
  });
});
