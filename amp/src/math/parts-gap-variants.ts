import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { extendProblem, type ClauseExtension } from "./clause-kit";
import { forcingLegacySurfaces } from "./number-domain-axes";
import { fractionRectangleTiles } from "./fraction-rectangle-tiles";
import { fractionLineConstruction } from "./fraction-line-construction";
import { equalIntervalGrowthProof } from "./equal-interval-growth-proof";

/** Fixed introduction versions: later catalog revisions must not move these gates. */
export const partsGapEntries: Record<
  string,
  ClauseExtension & { since: number }
> = {
  // Version 2 is fifths, tenths and twelfths on the line (fraction-practice.ts).
  "fraction-line-position": {
    since: 3,
    variants: ["unit-partition-choice", "repeated-length-choice"],
    axisId: "task",
    capability: "figure-choice-v1",
    build: fractionLineConstruction,
  },
  // Version 2 is the rectangle-area task (fraction-area-rectangle.ts).
  "multiply-fractions": {
    since: 3,
    variants: ["fraction-rectangle-tiles"],
    axisId: "task",
    capability: "structured-work-v1",
    build: fractionRectangleTiles,
  },
  "linear-or-exponential": {
    since: 2,
    variants: ["general-interval-proof", "fixed-interval-proof"],
    axisId: "task",
    capability: "single-choice-v1",
    build: equalIntervalGrowthProof,
  },
};

export function withPartsGapMetadata(meta: TemplateMetadata): TemplateMetadata {
  const e = partsGapEntries[meta.id];
  if (!e) return meta;
  return {
    ...meta,
    version: Math.max(meta.version, e.since),
    reprintsFrom: meta.reprintsFrom ?? meta.version,
    // Every added task's format is required for admission (clientCanDraw).
    requiredResponseCapabilities: [
      ...new Set([
        ...(meta.requiredResponseCapabilities ?? []),
        ...(meta.requiredResponseCapability
          ? [meta.requiredResponseCapability]
          : []),
        ...(e.capability ? [e.capability] : []),
      ]),
    ],
    // A fallback admits by its response and its figure format, so only a
    // template with both declares one; the others are admitted by their
    // required responses alone.
    ...(meta.fallbackCapabilities
      ? { fallbackCapabilities: meta.fallbackCapabilities }
      : meta.requiredResponseCapability && meta.requiredFigureCapability
        ? {
            fallbackCapabilities: {
              response: meta.requiredResponseCapability,
              figure: meta.requiredFigureCapability,
            },
          }
        : {}),
    ...(!meta.requiredResponseCapability
      ? { hasNumericVariants: true as const }
      : {}),
    // Option figures are scenes: a figure-choice task needs a client that
    // draws them.
    ...(e.capability === "figure-choice-v1" && !meta.requiredFigureCapability
      ? { requiredFigureCapability: "scenes-v1" as const }
      : {}),
  };
}

export function partsGapProblem(
  meta: TemplateMetadata,
  seed: string,
  force?: string,
): GeneratedProblem | null {
  const e = partsGapEntries[meta.id];
  if (!e || forcingLegacySurfaces()) return null;
  const problem = extendProblem({ ...meta, version: e.since }, seed, e, force);
  return problem
    ? {
        ...problem,
        variant: {
          id: problem.variant!.id,
          axes: { task: problem.variant!.id },
        },
      }
    : null;
}
