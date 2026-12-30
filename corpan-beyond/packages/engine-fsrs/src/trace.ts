/**
 * Decision traces: every served item records why it was served. A session
 * must be reproducible from its traces (policy version, seed, pack
 * versions pinned at decision time).
 */
import type { DecisionTrace } from "@corpan-beyond/schema";

export interface TraceContext {
  policyVersion: string;
  packVersions: Record<string, string>;
  seed: number;
  nowMs: number;
  experimentFlag?: string;
  /** The minting engine's id space (e.g. "E5"). Keeps traceIds unique
   * when several engines serve one session in the same millisecond, since
   * traceId is the join key telemetry events carry back. */
  domain?: string;
}

export function makeTrace(
  context: TraceContext,
  selectionMode: string,
  sequence: number,
): DecisionTrace {
  const prefix = context.domain !== undefined ? `${context.domain}:` : "";
  return {
    traceId: `${prefix}${context.policyVersion}:${context.nowMs}:${context.seed}:${sequence}`,
    timestampMs: context.nowMs,
    policyVersion: context.policyVersion,
    packVersions: context.packVersions,
    selectionMode,
    ...(context.experimentFlag !== undefined
      ? { experimentFlag: context.experimentFlag }
      : {}),
  };
}
