import type { TemplateMetadata } from "./contracts";
import {
  advancedAlgebraGapProblem,
  withAdvancedAlgebraGapMetadata,
} from "./advanced-algebra-gap-variants";
import {
  beforeCircleGapMetadata,
  circleGapProblem,
  withCircleGapMetadata,
} from "./circle-gap-variants";
import { extendProblem } from "./clause-kit";
import { circleClauseExtensions } from "./circle-clauses";
import {
  beforeCongruenceArcMetadata,
  congruenceArcProblem,
  withCongruenceArcMetadata,
} from "./congruence-arc-variants";
import { exponentialPeriodRateExtensions } from "./exponential-period-rate-clauses";
import { fractionalExpressionPairExtensions } from "./fractional-expression-pair-clauses";
import { geometricClauseExtensions } from "./geometric-proof-clauses";
import {
  letteredPartProblem,
  withLetteredPartMetadata,
} from "./lettered-part-variants";
import { patternClauseExtensions } from "./pattern-function-clauses";
import { partsGapProblem, withPartsGapMetadata } from "./parts-gap-variants";
import { rightTriangleTestExtensions } from "./right-triangle-test-clauses";
import { specialTriangleTestExtensions } from "./special-triangle-test-clauses";
import { structureTestExtensions } from "./structure-test-clauses";
import { standardPartsProblem, withStandardPartsMetadata } from "./standard-parts-variants";
import { radianTestExtensions } from "./radian-test-clauses";
import { transformationGapExtensions } from "./transformation-gap-clauses";
import { forcingLegacySurfaces } from "./number-domain-axes";

/** Extensions retain their existing type and skill, hence their selection budget.
 * Their own axis leaves the previous generator and its random stream untouched. */
export const clauseExtensions = {
  ...patternClauseExtensions,
  ...circleClauseExtensions,
  ...exponentialPeriodRateExtensions,
  ...fractionalExpressionPairExtensions,
  ...geometricClauseExtensions,
  ...rightTriangleTestExtensions,
  ...specialTriangleTestExtensions,
  ...structureTestExtensions,
  ...radianTestExtensions,
  ...transformationGapExtensions,
};
export function withClauseMetadata(meta: TemplateMetadata): TemplateMetadata {
  const extension = clauseExtensions[meta.id];
  const extended = extension
    ? {
        ...meta,
        version: meta.version + 1 + (extension.wording ?? 0),
        reprintsFrom: meta.reprintsFrom ?? meta.version,
        // Every added task's format is required for admission: a client
        // without it is never sent the type (clientCanDraw).
        requiredResponseCapabilities: [
          ...new Set([
            ...(meta.requiredResponseCapabilities ?? []),
            ...(meta.requiredResponseCapability
              ? [meta.requiredResponseCapability]
              : []),
            ...(extension.capability ? [extension.capability] : []),
            ...(meta.id === "transformation-image"
              ? ["figure-choice-v1" as const]
              : []),
            ...([
              "times-table-pattern",
              "story-graph-match",
              "fl-even-odd-classify",
            ].includes(meta.id)
              ? ["single-choice-v1" as const]
              : []),
            ...(meta.id === "dependent-variable-value"
              ? ["multi-part-choice-v1" as const]
              : []),
            ...(meta.id === "compass-straightedge-reasoning"
              ? [
                  "single-choice-v1" as const,
                  "multi-select-v1" as const,
                  "point-plot-v1" as const,
                ]
              : []),
          ]),
        ],
        description: `${meta.description} Also practices ${extension.variants.join(", ").replaceAll("-", " ")}.`,
      }
    : meta;
  return withCongruenceArcMetadata(
    withAdvancedAlgebraGapMetadata(
      withPartsGapMetadata(
        withLetteredPartMetadata(
          withStandardPartsMetadata(withCircleGapMetadata(extended)),
        ),
      ),
    ),
  );
}
export function clauseProblem(
  meta: TemplateMetadata,
  seed: string,
  force?: string,
) {
  const congruenceArc = congruenceArcProblem(meta, seed, force);
  if (congruenceArc) return congruenceArc;
  meta = beforeCongruenceArcMetadata(meta);
  const algebraGap = advancedAlgebraGapProblem(meta, seed, force);
  if (algebraGap) return algebraGap;
  const standardPart = standardPartsProblem(meta, seed, force);
  if (standardPart) return standardPart;
  const lettered = letteredPartProblem(meta, seed, force);
  if (lettered) return lettered;
  const partsGap = partsGapProblem(meta, seed, force);
  if (partsGap) return partsGap;
  const circleGap = circleGapProblem(meta, seed, force);
  if (circleGap) return circleGap;
  const extension = clauseExtensions[meta.id];
  if (transformationGapExtensions[meta.id] && forcingLegacySurfaces())
    return null;
  return extension
    ? extendProblem(beforeCircleGapMetadata(meta), seed, extension, force)
    : null;
}
