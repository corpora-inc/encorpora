import { describe, expect, it } from "vitest";
import { EventLog } from "@corpan-beyond/telemetry";
import {
  validateBankManifest,
  type BankManifest,
} from "@corpan-beyond/engine-perception/browser";
import type { LearnerProfile } from "@corpan-beyond/schema";
import { CONTRASTS } from "../src/app/data.js";
import { introduceCard, makeModel } from "../src/app/cards.js";
import { buildPlan, flaggedActions } from "../src/app/plan.js";
import { assembleSession, dailySeed } from "../src/app/session.js";
import { auditPlan, buildRegistry } from "../src/app/experiments.js";

const ja: LearnerProfile = { native: "ja", known: [], target: "en" };
const cmn: LearnerProfile = { native: "cmn", known: [], target: "en" };

const assemble = (profile: LearnerProfile, manifests = {}) => {
  const { plan, problems } = buildPlan(profile);
  expect(problems).toEqual([]);
  const log = new EventLog();
  const audit = auditPlan(plan, buildRegistry().registry);
  expect(audit.errors).toEqual([]);
  return {
    out: assembleSession({
      plan,
      store: {},
      log,
      seed: 20261229,
      nowMs: 1_767_000_000_000,
      manifests,
      servableFlags: audit.servable,
    }),
    log,
    plan,
  };
};

function fixtureManifest(contrastId: string): BankManifest {
  const contrast = CONTRASTS.find((c) => c.id === contrastId);
  if (!contrast) throw new Error("no contrast " + contrastId);
  const manifest: BankManifest = {
    bankId: `test-${contrastId}`,
    contrastId,
    version: "0.2.0",
    generatedBy: "test fixture",
    talkers: [{ talkerId: "t1" }, { talkerId: "t2" }],
    items: contrast.pairs.map((_, pairIndex) => ({
      pairIndex,
      files: (["a", "b"] as const).flatMap((says) =>
        (["t1", "t2"] as const).map((talkerId) => ({
          talkerId,
          says,
          objectKey: `banks/${contrastId}/${pairIndex}-${says}-${talkerId}.wav`,
        })),
      ),
    })),
  };
  expect(validateBankManifest(manifest, contrast)).toEqual([]);
  return manifest;
}

describe("assembleSession", () => {
  it("builds a bounded, deterministic queue with one trace per served item", () => {
    const first = assemble(ja);
    const second = assemble(ja);
    expect(first.out.cards.length).toBeGreaterThan(0);
    expect(first.out.cards.length).toBeLessThanOrEqual(12);
    expect(first.out.problems).toEqual([]);
    expect(first.out.cards.map((c) => c.id)).toEqual(
      second.out.cards.map((c) => c.id),
    );
    // Every served item's trace is in the log (other engines log theirs
    // too: vocabulary picks, feedback contracts, reading selections).
    const traces = first.log.traces();
    const logged = new Set(traces.map((t) => t.traceId));
    for (const card of first.out.cards) {
      expect(logged.has(card.trace.traceId)).toBe(true);
    }
    for (const served of first.out.perception) {
      expect(logged.has(served.trace.traceId)).toBe(true);
    }
    const ids = traces.map((t) => t.traceId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("never introduces two cards from one confusable group", () => {
    const { out } = assemble(ja);
    const groups = out.cards
      .filter((c) => c.mode === "new-intro" && c.payload.kind === "drill")
      .map((c) =>
        c.payload.kind === "drill" ? c.payload.drill.confusableGroup : undefined,
      )
      .filter((g): g is string => g !== undefined);
    expect(new Set(groups).size).toBe(groups.length);
  });

  it("serves bank-pending trials without a manifest, resolved ones with it", () => {
    const pending = assemble(ja);
    const rl = pending.out.perception.find(
      (p) => p.selected.contrast.id === "en-r-l",
    );
    expect(rl).toBeDefined();
    expect(
      rl?.session.trials.every((t) => t.audio.status === "bank-pending"),
    ).toBe(true);

    const resolved = assemble(ja, { "en-r-l": fixtureManifest("en-r-l") });
    const rl2 = resolved.out.perception.find(
      (p) => p.selected.contrast.id === "en-r-l",
    );
    expect(
      rl2?.session.trials.every((t) => t.audio.status === "resolved"),
    ).toBe(true);
  });

  it("ships a C-graded contrast only as a flagged experiment (evidence law)", () => {
    const { out, plan } = assemble(cmn);
    const ths = out.perception.find(
      (p) => p.selected.contrast.id === "en-th-s",
    );
    expect(ths).toBeDefined();
    expect(ths?.session.shipMode).toBe("experiment-flag");
    expect(ths?.trace.experimentFlag).toBe("th-substitution");
    expect(
      flaggedActions(plan).some((a) => a.propertyId === "th-substitution"),
    ).toBe(true);
  });

  it("carries the winning capsule variant's own grade, never a guess", () => {
    const { out } = assemble(ja);
    expect(out.capsules.length).toBeGreaterThan(0);
    expect(out.capsules[0]?.variantGrade).toBe("A");
  });

  it("serves placement-credited cards as reviews, never as introductions", () => {
    const { plan } = buildPlan(ja);
    const fresh = assembleSession({
      plan,
      store: {},
      log: new EventLog(),
      seed: 20261229,
      nowMs: 1_767_000_000_000,
    });
    expect(fresh.cards.every((c) => !c.id.startsWith("place:"))).toBe(true);

    const store = introduceCard(
      makeModel(),
      {},
      "place:a0-water",
      1_766_000_000_000,
    );
    const withDue = assembleSession({
      plan,
      store,
      log: new EventLog(),
      seed: 20261229,
      nowMs: 1_767_000_000_000,
    });
    const served = withDue.cards.find((c) => c.id === "place:a0-water");
    expect(served?.mode).toBe("review-due");
    expect(served?.payload.kind).toBe("placement");
  });

  it("derives one seed per calendar day", () => {
    expect(dailySeed(Date.UTC(2026, 11, 29, 3))).toBe(20261229);
    expect(dailySeed(Date.UTC(2026, 11, 29, 23))).toBe(20261229);
    expect(dailySeed(Date.UTC(2026, 11, 30, 1))).toBe(20261230);
  });
});
