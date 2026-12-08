import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { extendProblem, type ClauseExtension } from "./clause-kit";
import { forcingLegacySurfaces } from "./number-domain-axes";
import { fractionRectangleTiles } from "./fraction-rectangle-tiles";
import { fractionLineConstruction } from "./fraction-line-construction";

/** Fixed introduction versions: later catalog revisions must not move these gates. */
export const partsGapEntries: Record<
  string,
  ClauseExtension & { since: number }
> = {
  "fraction-line-position": {
    since: 2,
    variants: ["unit-partition-choice", "repeated-length-choice"],
    axisId: "task",
    capability: "figure-choice-v1",
    build: fractionLineConstruction,
  },
  "multiply-fractions": {
    since: 2,
    variants: ["fraction-rectangle-tiles"],
    axisId: "task",
    capability: "structured-work-v1",
    build: fractionRectangleTiles,
  },
};

export function withPartsGapMetadata(meta: TemplateMetadata): TemplateMetadata {
  const e = partsGapEntries[meta.id];
  if (!e) return meta;
  return {
    ...meta,
    version: Math.max(meta.version, e.since),
    reprintsFrom: meta.reprintsFrom ?? meta.version,
    fallbackCapabilities: meta.fallbackCapabilities ?? {
      ...(meta.requiredResponseCapability
        ? { response: meta.requiredResponseCapability }
        : {}),
      ...(meta.requiredFigureCapability
        ? { figure: meta.requiredFigureCapability }
        : {}),
    },
    ...(!meta.requiredResponseCapability
      ? { hasNumericVariants: true as const }
      : {}),
    requiredResponseCapabilities: [
      ...new Set([
        ...(meta.requiredResponseCapabilities ?? []),
        ...(meta.requiredResponseCapability
          ? [meta.requiredResponseCapability]
          : []),
        ...(e.capability ? [e.capability] : []),
      ]),
    ],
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
