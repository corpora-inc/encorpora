/**
 * Registered experiments: how a flagged value earns its way to a default.
 *
 * The merge emits experiment flags for every action whose grade may not ship
 * as a silent default (the evidence law). This package is the other half of
 * that law: a flag may only be SERVED under a registered experiment, the
 * primary endpoint of every experiment is delayed retention (never
 * engagement), and promotion to default requires new evidence whose grade
 * passes `mayShipAsDefault`.
 */
import type { EvidenceGrade, EvidenceRef } from "@corpan-beyond/schema";

export const EXPERIMENT_STATUSES = [
  "draft",
  "running",
  "stopped",
  "promoted",
  "abandoned",
] as const;
export type ExperimentStatus = (typeof EXPERIMENT_STATUSES)[number];

/** Allowed lifecycle moves. Terminal states move nowhere. */
export const STATUS_TRANSITIONS: Readonly<
  Record<ExperimentStatus, readonly ExperimentStatus[]>
> = {
  draft: ["running", "abandoned"],
  running: ["stopped", "abandoned"],
  stopped: ["promoted", "abandoned"],
  promoted: [],
  abandoned: [],
};

export interface ExperimentArm {
  armId: string;
  description: string;
  /** Share of eligible learners, in (0, 1]. All arms sum to 1. */
  allocation: number;
  /** Exactly one arm is the control: flag off, current behavior. */
  isControl?: boolean;
}

/** The only admissible primary endpoint: what the learner still knows later. */
export interface RetentionProbeEndpoint {
  kind: "delayed-retention-probe";
  /** Days between last exposure and the probe. At least 7. */
  delayDays: number;
  measure: "recall-rate" | "savings" | "transfer-accuracy";
}

/** Metrics that may watch an experiment but never decide it. */
export const GUARDRAIL_METRICS = [
  "engagement",
  "session-length",
  "dropout",
  "self-reported-burden",
] as const;
export type GuardrailMetric = (typeof GUARDRAIL_METRICS)[number];

export interface RegisteredExperiment {
  experimentId: string;
  /** The flag under test: a propertyId from a merged plan's `experimentFlags`. */
  flagId: string;
  /** Cell the flagged property came from (e.g. "dra"), when cell-scoped. */
  cell?: string;
  hypothesis: string;
  /** The graded value under test. Its grade must NOT already ship as default. */
  underTest: {
    grade: EvidenceGrade;
    refs: EvidenceRef[];
  };
  arms: ExperimentArm[];
  primaryEndpoint: RetentionProbeEndpoint;
  guardrails: GuardrailMetric[];
  /** ISO date (YYYY-MM-DD) the experiment was registered. */
  registeredOn: string;
  status: ExperimentStatus;
  /** Policy/pack version context, so results are reproducible. */
  policyVersion: string;
}

/** Evidence offered to close an experiment: the measured result, graded. */
export interface PromotionEvidence {
  grade: EvidenceGrade;
  refs: EvidenceRef[];
  /** One-line result statement, e.g. "retention +9pp at 14d, n=412". */
  summary: string;
}
