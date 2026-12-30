import { describe, expect, it } from "vitest";
import {
  computeStreak,
  DEFAULT_MOTIVATION_POLICY,
  difficultyBand,
  difficultyMessage,
  timersVisible,
  validateMotivationPolicy,
} from "../src/index.js";

describe("motivation policy", () => {
  it("accepts the default and rejects bad dials", () => {
    expect(validateMotivationPolicy(DEFAULT_MOTIVATION_POLICY)).toEqual([]);
    expect(
      validateMotivationPolicy({
        version: "x",
        graceDaysPerMonth: 99,
        timersDefaultVisible: false,
      }),
    ).toHaveLength(2);
  });
});

describe("computeStreak", () => {
  const policy = DEFAULT_MOTIVATION_POLICY;

  it("counts consecutive study days", () => {
    const result = computeStreak(
      ["2026-12-26", "2026-12-27", "2026-12-28"],
      policy,
      "2026-12-28",
    );
    expect(result).toEqual({ length: 3, graceUsed: [] });
  });

  it("names every grace day it absorbs, never silently", () => {
    const result = computeStreak(
      ["2026-12-24", "2026-12-25", "2026-12-27"],
      policy,
      "2026-12-27",
    );
    expect(result.length).toBe(3);
    expect(result.graceUsed).toEqual(["2026-12-26"]);
  });

  it("breaks the streak when the month's grace runs out, naming the day", () => {
    const result = computeStreak(
      ["2026-12-20", "2026-12-24"],
      policy,
      "2026-12-24",
    );
    // 23rd and 22nd consume December's two grace days; the 21st breaks it.
    expect(result.length).toBe(1);
    expect(result.graceUsed).toEqual(["2026-12-22", "2026-12-23"]);
    expect(result.brokeOn).toBe("2026-12-21");
  });

  it("does not charge grace for a today that has not happened yet", () => {
    const result = computeStreak(
      ["2026-12-26", "2026-12-27"],
      policy,
      "2026-12-28",
    );
    expect(result.length).toBe(2);
    expect(result.graceUsed).toEqual([]);
  });

  it("draws each month's allowance separately across a month boundary", () => {
    const result = computeStreak(
      ["2026-11-27", "2026-11-28", "2026-12-02", "2026-12-03"],
      policy,
      "2026-12-03",
    );
    // Dec 1, Nov 30, Nov 29 missed: December lends one, November lends two.
    expect(result.length).toBe(4);
    expect(result.graceUsed).toEqual(["2026-11-29", "2026-11-30", "2026-12-01"]);
  });

  it("returns an honest zero with no study days or grace disabled", () => {
    expect(computeStreak([], DEFAULT_MOTIVATION_POLICY, "2026-12-28")).toEqual({
      length: 0,
      graceUsed: [],
    });
    const noGrace = { ...DEFAULT_MOTIVATION_POLICY, graceDaysPerMonth: 0 };
    const result = computeStreak(["2026-12-26"], noGrace, "2026-12-28");
    expect(result.length).toBe(0);
  });

  it("rejects malformed dates, truncated ones included", () => {
    expect(() => computeStreak(["yesterday"], policy, "2026-12-28")).toThrow(
      "not an ISO date",
    );
    expect(() => computeStreak(["2026-12"], policy, "2026-12-28")).toThrow(
      "not an ISO date",
    );
  });
});

describe("difficulty messaging", () => {
  it("bands by predicted recall with honest copy", () => {
    expect(difficultyBand(0.5)).toBe("stretch");
    expect(difficultyBand(0.7)).toBe("steady");
    expect(difficultyBand(0.9)).toBe("steady");
    expect(difficultyBand(0.95)).toBe("secure");
    expect(difficultyMessage(0.5).copy).toContain("normal");
    expect(() => difficultyBand(1.5)).toThrow("outside");
  });

  it("never says research shows", () => {
    for (const p of [0.5, 0.8, 0.95]) {
      expect(difficultyMessage(p).copy.toLowerCase()).not.toContain("research");
    }
  });
});

describe("timersVisible", () => {
  it("hides timers by default and honors the learner's opt-in", () => {
    expect(timersVisible(DEFAULT_MOTIVATION_POLICY.timersDefaultVisible, undefined)).toBe(false);
    expect(timersVisible(false, true)).toBe(true);
    expect(timersVisible(true, false)).toBe(false);
  });
});
