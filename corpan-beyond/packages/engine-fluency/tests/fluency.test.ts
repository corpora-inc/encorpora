import { describe, expect, it } from "vitest";
import {
  buildFluencySession,
  DEFAULT_FLUENCY_POLICY,
  validateFluencyPolicy,
  type FluencyItem,
  type FluencySessionInput,
} from "../src/index.js";

const items = (n: number, stabilityDays = 30): FluencyItem[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `item-${String(i).padStart(2, "0")}`,
    stabilityDays,
  }));

const input = (
  overrides: Partial<FluencySessionInput> = {},
): FluencySessionInput => ({
  policy: DEFAULT_FLUENCY_POLICY,
  seed: 42,
  items: [],
  packVersions: { "test-pack": "0.1.0" },
  nowMs: 1700000000000,
  ...overrides,
});

describe("fluency policy", () => {
  it("accepts the default and rejects bad dials", () => {
    expect(validateFluencyPolicy(DEFAULT_FLUENCY_POLICY)).toEqual([]);
    expect(
      validateFluencyPolicy({
        version: "x",
        itemsPerRound: 0,
        maxRounds: 0,
        secondsPerItem: 0,
        masteryFloorStabilityDays: 0,
      }),
    ).toHaveLength(5);
  });
});

describe("buildFluencySession", () => {
  it("keeps timed pressure on known material only, with the reason stated", () => {
    const session = buildFluencySession(
      input({ items: [...items(5, 30), { id: "fresh", stabilityDays: 2 }] }),
    );
    const sprinted = session.rounds.flatMap((r) => r.itemIds);
    expect(sprinted).not.toContain("fresh");
    expect(session.excluded).toHaveLength(1);
    expect(session.excluded[0]?.reason).toContain("below mastery floor");
  });

  it("fills rounds to the policy sizes and never repeats an item", () => {
    const session = buildFluencySession(input({ items: items(25) }));
    expect(session.rounds).toHaveLength(3);
    expect(session.rounds.map((r) => r.itemIds.length)).toEqual([10, 10, 5]);
    const all = session.rounds.flatMap((r) => r.itemIds);
    expect(new Set(all).size).toBe(all.length);
    expect(session.rounds[0]?.secondsPerItem).toBe(3);
  });

  it("is deterministic per seed and varies across seeds", () => {
    const one = buildFluencySession(input({ items: items(20), seed: 7 }));
    const two = buildFluencySession(input({ items: items(20), seed: 7 }));
    const other = buildFluencySession(input({ items: items(20), seed: 8 }));
    expect(one).toEqual(two);
    expect(one.rounds.flatMap((r) => r.itemIds)).not.toEqual(
      other.rounds.flatMap((r) => r.itemIds),
    );
  });

  it("defers feedback to a session-end recap", () => {
    const session = buildFluencySession(input({ items: items(3) }));
    expect(session.recap).toEqual({
      feedback: "delayed",
      show: "session-end",
      collect: "missed-items",
    });
    expect(session.rounds[0]?.trace.selectionMode).toBe("fluency-sprint");
  });

  it("accounts for every input item: sprinted or excluded with a reason", () => {
    const session = buildFluencySession(input({ items: items(35) }));
    const sprinted = session.rounds.flatMap((r) => r.itemIds);
    expect(sprinted).toHaveLength(30);
    expect(session.excluded).toHaveLength(5);
    expect(session.excluded[0]?.reason).toContain("over session budget");
    expect(sprinted.length + session.excluded.length).toBe(35);
    expect(session.rounds[0]?.trace.traceId.startsWith("E6:")).toBe(true);
  });

  it("produces no rounds when nothing clears the floor", () => {
    const session = buildFluencySession(input({ items: items(4, 1) }));
    expect(session.rounds).toEqual([]);
    expect(session.excluded).toHaveLength(4);
  });
});
