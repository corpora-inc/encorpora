/**
 * E7 decision: who judges, when feedback lands, what form it takes.
 * Deterministic; every decision carries a trace and states its reason, so
 * a session's feedback is reproducible and auditable from its output.
 */
import { makeTrace } from "@corpan-beyond/engine-fsrs";
import type { DecisionTrace } from "@corpan-beyond/schema";
import type { FeedbackPolicyConfig } from "./policy.js";

export type ActivityKind = "review" | "fluency-sprint" | "input-reading";
export type FeedbackTiming = "immediate" | "session-end";
export type FeedbackForm = "explicit-correction" | "recast";
export type JudgmentMode = "auto" | "defer-to-learner";

/** An automated grader with its measured track record for one judgment
 * type (e.g. typed-answer equivalence, speech minimal-pair scoring). */
export interface AutomatedJudge {
  judgeId: string;
  /** Precision measured on a held-out sample for this judgment type. */
  precision: number;
  sampleSize: number;
}

export interface FeedbackDecisionInput {
  policy: FeedbackPolicyConfig;
  activity: ActivityKind;
  /** The automated judge available for this item, if any. */
  judge?: AutomatedJudge;
  packVersions: Record<string, string>;
  nowMs: number;
  /** Position within the session's feedback decisions, for the trace. */
  sequence: number;
}

export interface FeedbackDecision {
  judgment: JudgmentMode;
  judgmentReason: string;
  timing: FeedbackTiming;
  form: FeedbackForm;
  trace: DecisionTrace;
}

export function decideFeedback(input: FeedbackDecisionInput): FeedbackDecision {
  const { policy, activity, judge } = input;

  let judgment: JudgmentMode;
  let judgmentReason: string;
  if (!judge) {
    judgment = "defer-to-learner";
    judgmentReason = "no automated judge for this item";
  } else if (
    !Number.isFinite(judge.precision) ||
    judge.precision < 0 ||
    judge.precision > 1 ||
    !Number.isInteger(judge.sampleSize) ||
    judge.sampleSize < 0
  ) {
    // A corrupt track record (NaN precision from 0/0, a bad import) must
    // fail CLOSED: the gate exists to stop exactly this judge.
    judgment = "defer-to-learner";
    judgmentReason =
      `judge "${judge.judgeId}" has a malformed track record ` +
      `(precision ${judge.precision}, n=${judge.sampleSize})`;
  } else if (judge.sampleSize < policy.minJudgeSample) {
    judgment = "defer-to-learner";
    judgmentReason =
      `judge "${judge.judgeId}" measured on ${judge.sampleSize} < ` +
      `${policy.minJudgeSample} judgments`;
  } else if (judge.precision < policy.precisionGate) {
    judgment = "defer-to-learner";
    judgmentReason =
      `judge "${judge.judgeId}" precision ${judge.precision} below gate ` +
      `${policy.precisionGate}`;
  } else {
    judgment = "auto";
    judgmentReason =
      `judge "${judge.judgeId}" precision ${judge.precision} >= ` +
      `${policy.precisionGate} on n=${judge.sampleSize}`;
  }

  // Timing follows the activity: never interrupt time-pressured retrieval
  // (E6's delayed-feedback recap contract); correct untimed work at once.
  const timing: FeedbackTiming =
    activity === "fluency-sprint" ? "session-end" : "immediate";
  // Untimed review gets explicit correction; reading stays in flow with a
  // recast so input keeps its comprehensible-input character.
  const form: FeedbackForm =
    activity === "input-reading" ? "recast" : "explicit-correction";

  // Prefix the id into E7's own space so decisions never collide with
  // another engine's traces minted in the same millisecond (traceId is the
  // join key telemetry events carry back).
  const base = makeTrace(
    {
      policyVersion: policy.version,
      packVersions: input.packVersions,
      seed: 0,
      nowMs: input.nowMs,
    },
    `feedback:${activity}`,
    input.sequence,
  );
  return {
    judgment,
    judgmentReason,
    timing,
    form,
    trace: { ...base, traceId: `E7:${base.traceId}` },
  };
}
