import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  loadCells,
  mergeProfile,
  type MergedPlan,
} from "@corpan-beyond/personalization";
import { EventLog } from "@corpan-beyond/telemetry";
import {
  buildPerceptionSession,
  DEFAULT_PERCEPTION_POLICY,
  loadContrasts,
  nextTalkerCount,
  selectContrasts,
  trialToReviewEvent,
  validateBankManifest,
  validatePerceptionPolicy,
  type BankManifest,
} from "../src/index.js";

const CELLS = loadCells(
  fileURLToPath(new URL("../../../data/matrix/en/", import.meta.url)),
);
const CONTRASTS = loadContrasts(
  fileURLToPath(new URL("../../../data/perception/en/", import.meta.url)),
);

function planFor(native: string): MergedPlan {
  return mergeProfile({ native, known: [], target: "en" }, CELLS);
}

function selectedFor(native: string) {
  return selectContrasts(planFor(native), CONTRASTS);
}

describe("contrast data and selection", () => {
  it("loads four validated seed contrasts", () => {
    expect(CONTRASTS.map((c) => c.id).sort()).toEqual([
      "en-r-l",
      "en-tense-lax-i",
      "en-th-s",
      "en-v-w",
    ]);
  });

  it("ja and ko both reach r-l through their own property ids", () => {
    const ja = selectedFor("ja").find((s) => s.contrast.id === "en-r-l");
    const ko = selectedFor("ko").find((s) => s.contrast.id === "en-r-l");
    expect(ja?.drivingPropertyId).toBe("r-l-contrast");
    expect(ko?.drivingPropertyId).toBe("r-l-allophonic-split");
    expect(ja?.shipMode).toBe("default");
    expect(ko?.shipMode).toBe("default");
  });

  it("same contrast, different ship mode by driving evidence (es vs ru)", () => {
    const es = selectedFor("es").find((s) => s.contrast.id === "en-tense-lax-i");
    const ru = selectedFor("ru").find((s) => s.contrast.id === "en-tense-lax-i");
    expect(es?.shipMode).toBe("default"); // rom vowel-tense-lax is grade A
    expect(ru?.shipMode).toBe("experiment-flag"); // slb's is grade C
    expect(ru && selectedFor("ru").find((s) => s.contrast.id === "en-th-s")?.shipMode).toBe(
      "experiment-flag",
    );
  });

  it("member scoping holds: hi gets v-w, bn does not", () => {
    expect(selectedFor("hi").some((s) => s.contrast.id === "en-v-w")).toBe(true);
    expect(selectedFor("bn").some((s) => s.contrast.id === "en-v-w")).toBe(false);
  });

  it("selection is additive and weight-ordered", () => {
    const ru = selectedFor("ru");
    expect(ru.length).toBeGreaterThanOrEqual(2); // tense-lax + th
    for (let i = 1; i < ru.length; i++) {
      expect(ru[i - 1]!.weight).toBeGreaterThanOrEqual(ru[i]!.weight);
    }
  });
});

describe("session builder", () => {
  const jaRL = selectedFor("ja").find((s) => s.contrast.id === "en-r-l")!;

  it("builds deterministic identification trials, bank-pending without audio", () => {
    const a = buildPerceptionSession({ selected: jaRL, policy: DEFAULT_PERCEPTION_POLICY, seed: 7 });
    const b = buildPerceptionSession({ selected: jaRL, policy: DEFAULT_PERCEPTION_POLICY, seed: 7 });
    expect(a).toEqual(b);
    expect(a.trials).toHaveLength(DEFAULT_PERCEPTION_POLICY.trialsPerSession);
    expect(a.talkerCount).toBe(DEFAULT_PERCEPTION_POLICY.talkersInitial);
    for (const trial of a.trials) {
      expect(trial.audio.status).toBe("bank-pending");
      expect(trial.choices[trial.correctChoice]).toBe(
        trial.plays === "a"
          ? jaRL.contrast.pairs[trial.pairIndex]!.a
          : jaRL.contrast.pairs[trial.pairIndex]!.b,
      );
      expect(trial.talkerSlot).toBeLessThan(a.talkerCount);
    }
    const c = buildPerceptionSession({ selected: jaRL, policy: DEFAULT_PERCEPTION_POLICY, seed: 8 });
    expect(c.trials.map((t) => t.pairIndex)).not.toEqual(a.trials.map((t) => t.pairIndex));
  });

  it("resolves trials against a valid manifest deterministically", () => {
    const manifest: BankManifest = {
      bankId: "bank-rl-test",
      contrastId: "en-r-l",
      version: "0.1.0",
      generatedBy: "test-fixture",
      talkers: [
        { talkerId: "t1" },
        { talkerId: "t2" },
        { talkerId: "t3" },
      ],
      items: jaRL.contrast.pairs.map((_, pairIndex) => ({
        pairIndex,
        files: ["t1", "t2", "t3"].flatMap((talkerId) =>
          (["a", "b"] as const).map((says) => ({
            talkerId,
            says,
            objectKey: `audio/en-r-l/${pairIndex}/${talkerId}-${says}.mp3`,
          })),
        ),
      })),
    };
    expect(validateBankManifest(manifest, jaRL.contrast)).toEqual([]);

    const session = buildPerceptionSession({
      selected: jaRL,
      policy: DEFAULT_PERCEPTION_POLICY,
      seed: 7,
      manifest,
    });
    for (const trial of session.trials) {
      expect(trial.audio.status).toBe("resolved");
      if (trial.audio.status === "resolved") {
        expect(trial.audio.objectKey).toContain(`/${trial.pairIndex}/`);
        expect(trial.audio.objectKey).toContain(`-${trial.plays}.mp3`);
      }
    }
  });

  it("refuses a manifest for a different contrast", () => {
    const wrong = { bankId: "x", contrastId: "en-v-w", version: "0.1.0", generatedBy: "t", talkers: [], items: [] };
    expect(() =>
      buildPerceptionSession({
        selected: jaRL,
        policy: DEFAULT_PERCEPTION_POLICY,
        seed: 1,
        manifest: wrong as BankManifest,
      }),
    ).toThrow(/not "en-r-l"/);
  });
});

describe("bank manifest validation", () => {
  it("rejects single-talker banks and one-sided items", () => {
    const bad: BankManifest = {
      bankId: "bad",
      contrastId: "en-r-l",
      version: "0.1.0",
      generatedBy: "t",
      talkers: [{ talkerId: "t1" }],
      items: [
        { pairIndex: 0, files: [{ talkerId: "t1", says: "a", objectKey: "k" }] },
        { pairIndex: 99, files: [{ talkerId: "ghost", says: "a", objectKey: "" }] },
      ],
    };
    const errors = validateBankManifest(bad, CONTRASTS.find((c) => c.id === "en-r-l"));
    expect(errors.some((e) => e.includes("fewer than two talkers"))).toBe(true);
    expect(errors.some((e) => e.includes("both sides"))).toBe(true);
    expect(errors.some((e) => e.includes("pairIndex 99"))).toBe(true);
    expect(errors.some((e) => e.includes('unknown talker "ghost"'))).toBe(true);
    expect(errors.some((e) => e.includes("empty objectKey"))).toBe(true);
  });
});

describe("variability dial", () => {
  it("default policy validates", () => {
    expect(validatePerceptionPolicy(DEFAULT_PERCEPTION_POLICY)).toEqual([]);
  });

  it("ramps up on high accuracy, down on low, clamped to bounds", () => {
    const p = DEFAULT_PERCEPTION_POLICY;
    expect(nextTalkerCount(p, 3, 0.9)).toBe(4);
    expect(nextTalkerCount(p, 3, 0.7)).toBe(3);
    expect(nextTalkerCount(p, 3, 0.4)).toBe(2);
    expect(nextTalkerCount(p, p.talkersMax, 1)).toBe(p.talkersMax);
    expect(nextTalkerCount(p, p.talkersMin, 0)).toBe(p.talkersMin);
  });

  it("rejects an inverted or out-of-bounds policy", () => {
    const errors = validatePerceptionPolicy({
      ...DEFAULT_PERCEPTION_POLICY,
      talkersInitial: 9,
      rampUpAccuracy: 0.5,
      rampDownAccuracy: 0.6,
    });
    expect(errors.length).toBeGreaterThanOrEqual(2);
  });
});

describe("telemetry glue", () => {
  it("a trial result appends to the shared log as a listen-modality review", () => {
    const jaRL = selectedFor("ja").find((s) => s.contrast.id === "en-r-l")!;
    const session = buildPerceptionSession({ selected: jaRL, policy: DEFAULT_PERCEPTION_POLICY, seed: 7 });
    const log = new EventLog();
    const event = trialToReviewEvent({
      trial: session.trials[0]!,
      correct: false,
      learnerId: "learner-1",
      timestampMs: 1_000,
      target: "en",
      sessionPosition: 1,
    });
    const stored = log.append(event);
    expect(stored.type).toBe("review");
    expect(event.modality).toBe("listen");
    expect(event.rating).toBe(1);
    expect(event.cardId).toBe(`perc:en-r-l:${session.trials[0]!.pairIndex}`);
  });
});
