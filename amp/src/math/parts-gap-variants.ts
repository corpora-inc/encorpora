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
    // Typed-entry templates keep admission for clients with no optional
    // responses: the task axis and generateProblemFor enforce the added
    // response, and a client without it receives the legacy surface.
    ...(meta.requiredResponseCapability
      ? {
          requiredResponseCapabilities: [
            ...new Set([
              ...(meta.requiredResponseCapabilities ?? []),
              meta.requiredResponseCapability,
              ...(e.capability ? [e.capability] : []),
            ]),
          ],
          // A fallback admits by its response and its figure format
          // (clientCanDraw). A template with no figure is admitted by its
          // required responses alone.
          ...(meta.fallbackCapabilities
            ? { fallbackCapabilities: meta.fallbackCapabilities }
            : meta.requiredFigureCapability
              ? {
                  fallbackCapabilities: {
                    response: meta.requiredResponseCapability,
                    figure: meta.requiredFigureCapability,
                  },
                }
              : {}),
        }
      : { hasNumericVariants: true as const }),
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
