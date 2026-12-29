/**
 * E9 receptive-first fast-tracks. Eligibility is data, not inference: a
 * track exists only where the ordered pair's transfer cell says
 * fastTrack (pt→es may qualify while es→pt does not), the learner holds a
 * qualifying donor, and the cell's evidence grade decides how the track
 * ships (the evidence law: a C-graded cell's track is an experiment flag,
 * never a silent default). Production is deferred, never skipped: the
 * track front-loads comprehension and brings production in by stages.
 */
import { makeTrace } from "@corpan-beyond/engine-fsrs";
import type { ShipMode } from "@corpan-beyond/personalization";
import {
  CEFR_LEVELS,
  mayShipAsDefault,
  type CefrLevel,
  type DecisionTrace,
  type EvidenceRef,
  type LanguageCode,
  type LearnerProfile,
  type TransferCell,
} from "@corpan-beyond/schema";

export interface IntercomprehensionPolicyConfig {
  version: string;
  /** Lowest donor proficiency that qualifies for a fast-track. */
  minDonorProficiency: CefrLevel;
}

export const DEFAULT_INTERCOMPREHENSION_POLICY: IntercomprehensionPolicyConfig = {
  version: "0.1.0",
  minDonorProficiency: "B2",
};

export function validateIntercomprehensionPolicy(
  config: IntercomprehensionPolicyConfig,
): string[] {
  const errors: string[] = [];
  if (!/^\d+\.\d+\.\d+$/.test(config.version)) {
    errors.push(`policy version "${config.version}" is not MAJOR.MINOR.PATCH`);
  }
  if (!CEFR_LEVELS.includes(config.minDonorProficiency)) {
    errors.push(`minDonorProficiency "${config.minDonorProficiency}" is not a CEFR level`);
  }
  return errors;
}

/** The receptive-first stage sequence: comprehension is front-loaded and
 * production arrives by stages, never skipped. */
export const FAST_TRACK_STAGES = [
  { stage: "comprehension", production: "none" },
  { stage: "bridging", production: "guided" },
  { stage: "full", production: "free" },
] as const;

export interface FastTrack {
  donor: LanguageCode;
  target: LanguageCode;
  donorProficiency: CefrLevel;
  /** From the cell; expectation copy only, never gating. */
  paceModifier: number;
  stages: typeof FAST_TRACK_STAGES;
  grade: TransferCell["evidenceGrade"];
  shipMode: ShipMode;
  refs: EvidenceRef[];
  trace: DecisionTrace;
}

export interface FastTrackInput {
  policy: IntercomprehensionPolicyConfig;
  profile: LearnerProfile;
  cells: readonly TransferCell[];
  packVersions: Record<string, string>;
  nowMs: number;
}

const atLeast = (level: CefrLevel, floor: CefrLevel): boolean =>
  CEFR_LEVELS.indexOf(level) >= CEFR_LEVELS.indexOf(floor);

/** The cell for this donor AND this target; a donor can have cells toward
 * several targets, so the target belongs in the lookup. */
const cellForPair = (
  cells: readonly TransferCell[],
  donor: LanguageCode,
  target: LanguageCode,
): TransferCell | undefined =>
  cells.find(
    (cell) =>
      cell.target === target &&
      (cell.l1 === donor || cell.l1Members?.includes(donor) === true),
  );

export function planFastTracks(input: FastTrackInput): FastTrack[] {
  const { policy, profile } = input;
  // One entry per donor language, at its highest proficiency: the native
  // language is C2, and a duplicate in known never doubles a track.
  const donorLevels = new Map<LanguageCode, CefrLevel>([[profile.native, "C2"]]);
  for (const k of profile.known) {
    if (k.code === profile.target) continue;
    const existing = donorLevels.get(k.code);
    if (!existing || atLeast(k.proficiency, existing)) {
      donorLevels.set(k.code, existing && atLeast(existing, k.proficiency) ? existing : k.proficiency);
    }
  }

  const tracks: FastTrack[] = [];
  for (const [code, proficiency] of donorLevels) {
    const donor = { code, proficiency };
    if (!atLeast(donor.proficiency, policy.minDonorProficiency)) continue;
    const cell = cellForPair(input.cells, donor.code, profile.target);
    if (!cell || !cell.fastTrack) continue;
    const base = makeTrace(
      {
        policyVersion: policy.version,
        packVersions: input.packVersions,
        seed: 0,
        nowMs: input.nowMs,
      },
      `fast-track:${donor.code}->${profile.target}`,
      tracks.length,
    );
    // The grading law (schema cell.ts): a group cell's A grade attaches
    // only to the pairs its memberScope names; siblings inherit at most B.
    // memberScope is prose, so a donor matched through a group cell is
    // capped at B conservatively: this never over-claims evidence.
    const viaGroup = cell.l1 !== donor.code;
    const grade =
      viaGroup && cell.evidenceGrade === "A" ? "B" : cell.evidenceGrade;
    tracks.push({
      donor: donor.code,
      target: profile.target,
      donorProficiency: donor.proficiency,
      paceModifier: cell.paceModifier,
      stages: FAST_TRACK_STAGES,
      grade,
      shipMode: mayShipAsDefault(grade) ? "default" : "experiment-flag",
      refs: cell.evidenceRefs,
      // E9's own id space: traceId is the join key telemetry carries back.
      trace: { ...base, traceId: `E9:${base.traceId}` },
    });
  }
  return tracks.sort((a, b) => a.donor.localeCompare(b.donor));
}
