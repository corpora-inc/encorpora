import { describe, expect, it } from "vitest";
import {
  auditFlags,
  ExperimentRegistry,
  validateExperiment,
  validTransition,
  type RegisteredExperiment,
  type RetentionProbeEndpoint,
} from "../src/index.js";

function experiment(over: Partial<RegisteredExperiment> = {}): RegisteredExperiment {
  return {
    experimentId: "exp-dra-articles-001",
    flagId: "articles-absent",
    cell: "dra",
    hypothesis:
      "Article module at full strength improves 14-day retention of article use for Dravidian-L1 learners",
    underTest: {
      grade: "C",
      refs: [{ source: "internal corpus: l1-transfer-matrix.md", locator: "DRA row" }],
    },
    arms: [
      { armId: "control", description: "flag off: current module strength", allocation: 0.5, isControl: true },
      { armId: "full-strength", description: "article module at full strength", allocation: 0.5 },
    ],
    primaryEndpoint: { kind: "delayed-retention-probe", delayDays: 14, measure: "recall-rate" },
    guardrails: ["engagement", "dropout"],
    registeredOn: "2026-12-22",
    status: "draft",
    policyVersion: "0.1.0",
    ...over,
  };
}

describe("validateExperiment", () => {
  it("accepts a well-formed experiment", () => {
    expect(validateExperiment(experiment())).toEqual([]);
  });

  it("refuses an experiment on a grade that already ships as default", () => {
    const errors = validateExperiment(
      experiment({ underTest: { grade: "A", refs: [{ source: "x" }] } }),
    );
    expect(errors.join(" ")).toMatch(/already ships as a default/);
  });

  it("refuses engagement (or anything but delayed retention) as the primary endpoint", () => {
    const bad = experiment();
    (bad as { primaryEndpoint: unknown }).primaryEndpoint = {
      kind: "engagement-lift",
      delayDays: 14,
      measure: "recall-rate",
    };
    expect(validateExperiment(bad).join(" ")).toMatch(/guardrails, never the goal/);
  });

  it("refuses a probe that is not actually delayed", () => {
    const endpoint: RetentionProbeEndpoint = {
      kind: "delayed-retention-probe",
      delayDays: 2,
      measure: "recall-rate",
    };
    expect(validateExperiment(experiment({ primaryEndpoint: endpoint })).join(" ")).toMatch(
      /not delayed/,
    );
  });

  it("requires exactly one control arm", () => {
    const none = experiment({
      arms: [
        { armId: "a", description: "a", allocation: 0.5 },
        { armId: "b", description: "b", allocation: 0.5 },
      ],
    });
    expect(validateExperiment(none).join(" ")).toMatch(/exactly one arm must be the control/);
    const two = experiment({
      arms: [
        { armId: "a", description: "a", allocation: 0.5, isControl: true },
        { armId: "b", description: "b", allocation: 0.5, isControl: true },
      ],
    });
    expect(validateExperiment(two).join(" ")).toMatch(/found 2/);
  });

  it("requires allocations to sum to 1", () => {
    const errors = validateExperiment(
      experiment({
        arms: [
          { armId: "control", description: "c", allocation: 0.5, isControl: true },
          { armId: "t", description: "t", allocation: 0.3 },
        ],
      }),
    );
    expect(errors.join(" ")).toMatch(/sum to 0.800/);
  });

  it("requires at least two arms", () => {
    const errors = validateExperiment(
      experiment({ arms: [{ armId: "control", description: "c", allocation: 1, isControl: true }] }),
    );
    expect(errors.join(" ")).toMatch(/at least two arms/);
  });

  it("requires sources on the value under test", () => {
    const errors = validateExperiment(experiment({ underTest: { grade: "C", refs: [] } }));
    expect(errors.join(" ")).toMatch(/carries its sources/);
  });

  it("refuses non-numeric allocations instead of NaN-ing through the sum check", () => {
    const bad = experiment();
    (bad.arms[0] as unknown as { allocation: unknown }).allocation = "0.6";
    (bad.arms[1] as unknown as { allocation: unknown }).allocation = "0.6";
    const errors = validateExperiment(bad);
    expect(errors.join(" ")).toMatch(/allocation must be a finite number/);
  });

  it("returns errors instead of throwing on non-array arms and guardrails", () => {
    const bad = experiment();
    (bad as unknown as { arms: unknown }).arms = {};
    (bad as unknown as { guardrails: unknown }).guardrails = {};
    const errors = validateExperiment(bad);
    expect(errors.join(" ")).toMatch(/arms must be an array/);
    expect(errors.join(" ")).toMatch(/guardrails must be an array/);
  });

  it("refuses a non-numeric probe delay", () => {
    const bad = experiment();
    (bad.primaryEndpoint as unknown as { delayDays: unknown }).delayDays = "14";
    expect(validateExperiment(bad).join(" ")).toMatch(/delayDays must be a finite number/);
  });
});

describe("lifecycle", () => {
  it("allows only the documented transitions", () => {
    expect(validTransition("draft", "running")).toBe(true);
    expect(validTransition("running", "stopped")).toBe(true);
    expect(validTransition("stopped", "promoted")).toBe(true);
    expect(validTransition("draft", "stopped")).toBe(false);
    expect(validTransition("running", "promoted")).toBe(false);
    expect(validTransition("promoted", "running")).toBe(false);
  });
});

describe("ExperimentRegistry", () => {
  it("registers, transitions, and promotes with defaultable evidence", () => {
    const reg = new ExperimentRegistry();
    expect(reg.register(experiment())).toEqual([]);
    expect(reg.transition("exp-dra-articles-001", "running")).toEqual([]);
    expect(reg.transition("exp-dra-articles-001", "stopped")).toEqual([]);
    const errors = reg.promote("exp-dra-articles-001", {
      grade: "T2",
      refs: [{ source: "exp-dra-articles-001 result", locator: "registry run 1" }],
      summary: "recall +9pp at 14d, n=412",
    });
    expect(errors).toEqual([]);
    expect(reg.get("exp-dra-articles-001")?.status).toBe("promoted");
  });

  it("refuses promotion while the experiment is still running", () => {
    const reg = new ExperimentRegistry();
    reg.register(experiment());
    reg.transition("exp-dra-articles-001", "running");
    const errors = reg.promote("exp-dra-articles-001", {
      grade: "T2",
      refs: [{ source: "r" }],
      summary: "s",
    });
    expect(errors.join(" ")).toMatch(/only a stopped experiment/);
  });

  it("refuses promotion on evidence that may not ship as default", () => {
    const reg = new ExperimentRegistry();
    reg.register(experiment());
    reg.transition("exp-dra-articles-001", "running");
    reg.transition("exp-dra-articles-001", "stopped");
    const errors = reg.promote("exp-dra-articles-001", {
      grade: "T4",
      refs: [{ source: "r" }],
      summary: "observational only",
    });
    expect(errors.join(" ")).toMatch(/may not ship as a default/);
    expect(reg.get("exp-dra-articles-001")?.status).toBe("stopped");
  });

  it("refuses a second active experiment on the same flag", () => {
    const reg = new ExperimentRegistry();
    expect(reg.register(experiment())).toEqual([]);
    const errors = reg.register(experiment({ experimentId: "exp-dra-articles-002" }));
    expect(errors.join(" ")).toMatch(/already has active experiment/);
  });

  it("refuses an invalid experiment outright", () => {
    const reg = new ExperimentRegistry();
    const errors = reg.register(experiment({ hypothesis: " " }));
    expect(errors.length).toBeGreaterThan(0);
    expect(reg.list()).toEqual([]);
  });

  it("refuses registration in any status but draft (no lifecycle bypass)", () => {
    const reg = new ExperimentRegistry();
    const errors = reg.register(experiment({ status: "stopped" }));
    expect(errors.join(" ")).toMatch(/register as draft/);
    expect(reg.list()).toEqual([]);
    const promoted = reg.register(experiment({ status: "promoted" }));
    expect(promoted.join(" ")).toMatch(/register as draft/);
  });
});

describe("auditFlags (the serving gate)", () => {
  it("passes a flag covered by a running experiment and names every other state", () => {
    const reg = new ExperimentRegistry();
    reg.register(experiment());
    expect(auditFlags([{ flagId: "articles-absent", cell: "dra" }], reg).join(" ")).toMatch(
      /is draft/,
    );
    reg.transition("exp-dra-articles-001", "running");
    expect(auditFlags([{ flagId: "articles-absent", cell: "dra" }], reg)).toEqual([]);
    expect(auditFlags([{ flagId: "sov-order", cell: "dra" }], reg).join(" ")).toMatch(
      /no registered experiment/,
    );
  });

  it("a cell-scoped experiment does not cover the bare flag", () => {
    const reg = new ExperimentRegistry();
    reg.register(experiment());
    reg.transition("exp-dra-articles-001", "running");
    expect(auditFlags(["articles-absent"], reg).join(" ")).toMatch(/no registered experiment/);
  });

  it("a cell-less experiment covers the flag in any cell", () => {
    const reg = new ExperimentRegistry();
    const { cell: _cell, ...global } = experiment({
      experimentId: "exp-sov-001",
      flagId: "sov-order",
    });
    expect(reg.register(global as RegisteredExperiment)).toEqual([]);
    reg.transition("exp-sov-001", "running");
    expect(auditFlags([{ flagId: "sov-order", cell: "dra" }], reg)).toEqual([]);
    expect(auditFlags(["sov-order"], reg)).toEqual([]);
  });

  it("audits mixed-cell flags from one merged plan in a single call", () => {
    const reg = new ExperimentRegistry();
    reg.register(experiment());
    reg.transition("exp-dra-articles-001", "running");
    const errors = auditFlags(
      [
        { flagId: "articles-absent", cell: "dra" },
        { flagId: "retroflex-substitution", cell: "dra" },
      ],
      reg,
    );
    expect(errors).toHaveLength(1);
    expect(errors.join(" ")).toMatch(/retroflex-substitution/);
  });
});
