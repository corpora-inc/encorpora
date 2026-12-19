/**
 * The clearance rule: a per-generator, per-language evaluation against
 * versioned thresholds. No language ships generated content until its
 * generator clears them [plan.md Phase 2].
 */
import type { LanguageCode } from "@corpan-beyond/schema";
import type { GateDecision } from "./gates.js";

export interface GenerationPolicy {
  version: string;
  /** Evaluation sample size a generator must show per language. */
  minSamples: number;
  /** Share of samples that must pass every gate. */
  minAcceptRate: number;
}

export const DEFAULT_GENERATION_POLICY: GenerationPolicy = {
  version: "0.1.0",
  minSamples: 200,
  minAcceptRate: 0.85,
};

export function validateGenerationPolicy(policy: GenerationPolicy): string[] {
  const errors: string[] = [];
  if (!/^\d+\.\d+\.\d+$/.test(policy.version)) errors.push("version must be semver");
  if (!Number.isInteger(policy.minSamples) || policy.minSamples < 1) {
    errors.push("minSamples must be a positive integer");
  }
  if (!(policy.minAcceptRate > 0 && policy.minAcceptRate <= 1)) {
    errors.push("minAcceptRate must sit in (0, 1]");
  }
  return errors;
}

export interface EvalReport {
  generator: string;
  generatorVersion: string;
  target: LanguageCode;
  total: number;
  accepted: number;
  acceptRate: number;
  /** First named reason per rejection, counted. */
  reasonHistogram: Record<string, number>;
}

/** Summarize gate decisions for one generator on one language. */
export function evaluateGenerator(
  decisions: readonly GateDecision[],
  generator: string,
  generatorVersion: string,
  target: LanguageCode,
): EvalReport {
  const relevant = decisions.filter(
    (d) =>
      d.candidate.source.generator === generator &&
      d.candidate.source.version === generatorVersion &&
      d.candidate.target === target,
  );
  const accepted = relevant.filter((d) => d.accepted).length;
  const reasonHistogram: Record<string, number> = {};
  for (const decision of relevant) {
    if (decision.accepted) continue;
    const key = decision.reasons[0]?.split(":")[0] ?? "unknown";
    reasonHistogram[key] = (reasonHistogram[key] ?? 0) + 1;
  }
  return {
    generator,
    generatorVersion,
    target,
    total: relevant.length,
    accepted,
    acceptRate: relevant.length === 0 ? 0 : accepted / relevant.length,
    reasonHistogram,
  };
}

export interface ClearanceDecision {
  cleared: boolean;
  reasons: string[];
}

/** A generator ships for a language only when its report clears policy. */
export function generatorCleared(
  report: EvalReport,
  policy: GenerationPolicy,
): ClearanceDecision {
  const reasons: string[] = [];
  if (report.total < policy.minSamples) {
    reasons.push(`samples: ${report.total} below the ${policy.minSamples} minimum`);
  }
  if (report.acceptRate < policy.minAcceptRate) {
    reasons.push(
      `accept-rate: ${report.acceptRate.toFixed(3)} below the ${policy.minAcceptRate} minimum`,
    );
  }
  return { cleared: reasons.length === 0, reasons };
}
