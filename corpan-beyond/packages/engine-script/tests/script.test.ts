import { describe, expect, it } from "vitest";
import {
  decideScaffold,
  DEFAULT_SCRIPT_POLICY,
  validateScriptPolicy,
  type ScaffoldDecisionInput,
  type ScriptUnitState,
} from "../src/index.js";

const unit = (overrides: Partial<ScriptUnitState> = {}): ScriptUnitState => ({
  unitId: "kana-ra-row",
  scaffold: "romanization",
  exposures: 0,
  accuracy: 0,
  ...overrides,
});

const input = (
  overrides: Partial<ScaffoldDecisionInput> = {},
): ScaffoldDecisionInput => ({
  policy: DEFAULT_SCRIPT_POLICY,
  unit: unit(),
  packVersions: { "test-pack": "0.1.0" },
  nowMs: 1700000000000,
  sequence: 0,
  ...overrides,
});

describe("script policy", () => {
  it("accepts the default and rejects bad dials", () => {
    expect(validateScriptPolicy(DEFAULT_SCRIPT_POLICY)).toEqual([]);
    expect(
      validateScriptPolicy({
        version: "x",
        partialAfterExposures: 0,
        noneAfterExposures: 0,
        minAccuracyToFade: 0.2,
      }),
    ).toHaveLength(4);
  });
});

describe("decideScaffold", () => {
  it("keeps the full scaffold for new units, stating why", () => {
    const d = decideScaffold(input({ unit: unit({ exposures: 3, accuracy: 1 }) }));
    expect(d.level).toBe("full");
    expect(d.reason).toContain("below 15");
  });

  it("fades only when exposure AND accuracy are earned", () => {
    const exposedButShaky = decideScaffold(
      input({ unit: unit({ exposures: 20, accuracy: 0.6 }) }),
    );
    expect(exposedButShaky.level).toBe("full");
    expect(exposedButShaky.reason).toContain("fading waits for accuracy");

    const partial = decideScaffold(
      input({ unit: unit({ exposures: 20, accuracy: 0.9 }) }),
    );
    expect(partial.level).toBe("partial");

    const none = decideScaffold(
      input({ unit: unit({ exposures: 45, accuracy: 0.9 }) }),
    );
    expect(none.level).toBe("none");
    expect(none.reason).toContain("earned");
  });

  it("lets the learner override in both directions, never punished", () => {
    const forcedBack = decideScaffold(
      input({
        unit: unit({ exposures: 100, accuracy: 1 }),
        learnerOverride: "full",
      }),
    );
    expect(forcedBack.level).toBe("full");
    expect(forcedBack.overridden).toBe(true);
    expect(forcedBack.reason).toContain("learner");

    const forcedOff = decideScaffold(input({ learnerOverride: "none" }));
    expect(forcedOff.level).toBe("none");
    expect(forcedOff.overridden).toBe(true);
  });

  it("is deterministic and traced in E4's id space", () => {
    const one = decideScaffold(input());
    expect(one).toEqual(decideScaffold(input()));
    expect(one.trace.traceId.startsWith("E4:")).toBe(true);
    expect(one.trace.selectionMode).toBe("scaffold:romanization:full");
  });
});
