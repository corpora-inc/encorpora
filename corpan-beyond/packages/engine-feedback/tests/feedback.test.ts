import { describe, expect, it } from "vitest";
import {
  decideFeedback,
  DEFAULT_FEEDBACK_POLICY,
  validateFeedbackPolicy,
  type FeedbackDecisionInput,
} from "../src/index.js";

const input = (
  overrides: Partial<FeedbackDecisionInput> = {},
): FeedbackDecisionInput => ({
  policy: DEFAULT_FEEDBACK_POLICY,
  activity: "review",
  packVersions: { "test-pack": "0.1.0" },
  nowMs: 1700000000000,
  sequence: 0,
  ...overrides,
});

describe("feedback policy", () => {
  it("accepts the default and rejects bad dials", () => {
    expect(validateFeedbackPolicy(DEFAULT_FEEDBACK_POLICY)).toEqual([]);
    expect(
      validateFeedbackPolicy({ version: "x", precisionGate: 0.5, minJudgeSample: 0 }),
    ).toHaveLength(3);
  });
});

describe("decideFeedback", () => {
  it("defers with the reason stated when no judge exists", () => {
    const d = decideFeedback(input());
    expect(d.judgment).toBe("defer-to-learner");
    expect(d.judgmentReason).toContain("no automated judge");
  });

  it("gates automation on measured precision and sample size", () => {
    const weak = decideFeedback(
      input({ judge: { judgeId: "g1", precision: 0.9, sampleSize: 500 } }),
    );
    expect(weak.judgment).toBe("defer-to-learner");
    expect(weak.judgmentReason).toContain("below gate");

    const unmeasured = decideFeedback(
      input({ judge: { judgeId: "g2", precision: 0.99, sampleSize: 10 } }),
    );
    expect(unmeasured.judgment).toBe("defer-to-learner");
    expect(unmeasured.judgmentReason).toContain("10 < 50");

    const strong = decideFeedback(
      input({ judge: { judgeId: "g3", precision: 0.97, sampleSize: 200 } }),
    );
    expect(strong.judgment).toBe("auto");
    expect(strong.judgmentReason).toContain("n=200");
  });

  it("fails closed on a corrupt judge record", () => {
    for (const judge of [
      { judgeId: "nan", precision: NaN, sampleSize: 100 },
      { judgeId: "over", precision: 1.2, sampleSize: 100 },
      { judgeId: "frac", precision: 0.99, sampleSize: 10.5 },
    ]) {
      const d = decideFeedback(input({ judge }));
      expect(d.judgment).toBe("defer-to-learner");
      expect(d.judgmentReason).toContain("malformed track record");
    }
  });

  it("times feedback by activity: sprints wait, review is immediate", () => {
    expect(decideFeedback(input({ activity: "fluency-sprint" })).timing).toBe(
      "session-end",
    );
    expect(decideFeedback(input({ activity: "review" })).timing).toBe("immediate");
    expect(decideFeedback(input({ activity: "input-reading" })).timing).toBe(
      "immediate",
    );
  });

  it("forms feedback by activity: review corrects explicitly, reading recasts", () => {
    expect(decideFeedback(input({ activity: "review" })).form).toBe(
      "explicit-correction",
    );
    expect(decideFeedback(input({ activity: "input-reading" })).form).toBe("recast");
  });

  it("is deterministic and traced in E7's id space", () => {
    const one = decideFeedback(input());
    const two = decideFeedback(input());
    expect(one).toEqual(two);
    expect(one.trace.traceId.startsWith("E7:")).toBe(true);
    expect(one.trace.selectionMode).toBe("feedback:review");
  });
});
