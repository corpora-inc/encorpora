import { describe, expect, it } from "vitest";
import type { LearnerProfile, TransferCell } from "@corpan-beyond/schema";
import {
  DEFAULT_INTERCOMPREHENSION_POLICY,
  FAST_TRACK_STAGES,
  planFastTracks,
  validateIntercomprehensionPolicy,
  type FastTrackInput,
} from "../src/index.js";

const cell = (overrides: Partial<TransferCell> = {}): TransferCell => ({
  l1: "pt",
  target: "es",
  memberScope: "pt: European and Brazilian Portuguese",
  paceModifier: 0.5,
  positiveProperties: [],
  negativeProperties: [],
  falseFriendSets: [],
  fastTrack: true,
  evidenceGrade: "B",
  evidenceRefs: [{ source: "test-fixture" }],
  ...overrides,
});

const profile = (overrides: Partial<LearnerProfile> = {}): LearnerProfile => ({
  native: "pt",
  known: [],
  target: "es",
  ...overrides,
});

const input = (overrides: Partial<FastTrackInput> = {}): FastTrackInput => ({
  policy: DEFAULT_INTERCOMPREHENSION_POLICY,
  profile: profile(),
  cells: [cell()],
  packVersions: { "test-pack": "0.1.0" },
  nowMs: 1700000000000,
  ...overrides,
});

describe("intercomprehension policy", () => {
  it("accepts the default and rejects bad dials", () => {
    expect(
      validateIntercomprehensionPolicy(DEFAULT_INTERCOMPREHENSION_POLICY),
    ).toEqual([]);
    expect(
      validateIntercomprehensionPolicy({
        version: "x",
        minDonorProficiency: "Z9" as never,
      }),
    ).toHaveLength(2);
  });
});

describe("planFastTracks", () => {
  it("plans a receptive-first track where the cell says fastTrack", () => {
    const tracks = planFastTracks(input());
    expect(tracks).toHaveLength(1);
    expect(tracks[0]?.donor).toBe("pt");
    expect(tracks[0]?.stages).toEqual(FAST_TRACK_STAGES);
    expect(tracks[0]?.stages[0]).toEqual({ stage: "comprehension", production: "none" });
    expect(tracks[0]?.shipMode).toBe("default");
    expect(tracks[0]?.trace.traceId.startsWith("E9:")).toBe(true);
  });

  it("respects the asymmetry: no track without the cell's say-so", () => {
    expect(planFastTracks(input({ cells: [cell({ fastTrack: false })] }))).toEqual([]);
    expect(
      planFastTracks(input({ cells: [cell({ target: "fr" })] })),
    ).toEqual([]);
  });

  it("requires a qualifying donor proficiency", () => {
    const weak = profile({
      native: "en",
      known: [{ code: "pt", proficiency: "A2", recency: "active" }],
    });
    expect(planFastTracks(input({ profile: weak }))).toEqual([]);
    const strong = profile({
      native: "en",
      known: [{ code: "pt", proficiency: "B2", recency: "active" }],
    });
    const tracks = planFastTracks(input({ profile: strong }));
    expect(tracks).toHaveLength(1);
    expect(tracks[0]?.donorProficiency).toBe("B2");
  });

  it("ships a C-graded cell's track as an experiment flag (evidence law)", () => {
    const tracks = planFastTracks(
      input({ cells: [cell({ evidenceGrade: "C" })] }),
    );
    expect(tracks[0]?.shipMode).toBe("experiment-flag");
    expect(tracks[0]?.grade).toBe("C");
  });

  it("finds a donor inside a group cell and stays deterministic", () => {
    const group = cell({ l1: "rom", l1Members: ["pt", "it", "ro"] });
    const tracks = planFastTracks(input({ cells: [group] }));
    expect(tracks).toHaveLength(1);
    expect(planFastTracks(input({ cells: [group] }))).toEqual(tracks);
  });

  it("finds the right cell when the donor has cells toward other targets", () => {
    const toFrench = cell({ target: "fr" });
    const toSpanish = cell();
    const tracks = planFastTracks(input({ cells: [toFrench, toSpanish] }));
    expect(tracks).toHaveLength(1);
    expect(tracks[0]?.target).toBe("es");
  });

  it("caps a group-matched sibling at grade B (grading law), scoped pairs keep A", () => {
    const group = cell({
      l1: "rom",
      l1Members: ["pt", "it"],
      evidenceGrade: "A",
    });
    const viaGroup = planFastTracks(input({ cells: [group] }));
    expect(viaGroup[0]?.grade).toBe("B");
    const direct = planFastTracks(input({ cells: [cell({ evidenceGrade: "A" })] }));
    expect(direct[0]?.grade).toBe("A");
  });

  it("emits one track per donor language even when native repeats in known", () => {
    const doubled = profile({
      native: "pt",
      known: [{ code: "pt", proficiency: "B2", recency: "active" }],
    });
    const tracks = planFastTracks(input({ profile: doubled }));
    expect(tracks).toHaveLength(1);
    expect(tracks[0]?.donorProficiency).toBe("C2");
  });
});
