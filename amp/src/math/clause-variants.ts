import type {
  GeneratedProblem,
  ResponseCapability,
  TemplateMetadata,
} from "./contracts";
import {
  generatePlaceClause,
  placeClauseFamilies,
} from "./clause-place-value-practice";
import {
  generateTransformationClause,
  transformationClauseFamilies,
} from "./clause-transformation-practice";
import {
  chooseAxes,
  defineAxis,
  versionGatedAxes,
  wordingSince,
} from "./variation/axes";
import { random } from "./clause-support";

import { finish, rng } from "./number-geometry-clause-kit";
import { signedClause } from "./clause-signed-variants";
import { realClause } from "./clause-real-variants";
import { geometryClause } from "./clause-geometry-variants";
import { forcingLegacySurfaces } from "./number-domain-axes";
import {
  statisticsClause,
  statisticsClauses,
} from "./statistics-clause-variants";
import {
  vectorMatrixClause,
  vectorMatrixClauses,
} from "./vector-matrix-clause-variants";
import {
  trigonometryClause,
  trigonometryClauses,
} from "./trigonometry-clause-variants";

/** A versioned task axis leaves the existing generator and its random stream
 * untouched for legacy draws and saved versions. Weights are exposure, not
 * difficulty. Each entry lists every additional response protocol it uses. */
type Entry = {
  /** Fixed catalog revision that first introduced these tasks. */
  introducedVersion: number;
  values: string[];
  weights: number[];
  responses: ResponseCapability[];
  group: "signed" | "real" | "geometry";
  description: string;
};
const entry = (
  group: Entry["group"],
  values: string[],
  weights: number[],
  responses: ResponseCapability[],
  description: string,
): Entry => ({
  introducedVersion: 2,
  group,
  values: ["legacy", ...values],
  weights,
  responses,
  description,
});
const sc = "single-choice-v1",
  mp = "multi-part-choice-v1",
  ms = "multi-select-v1",
  fc = "figure-choice-v1",
  sw = "structured-work-v1";
export const clauseEntries: Record<string, Entry> = {
  "signed-quantity": entry(
    "signed",
    ["zero-meaning"],
    [2, 1],
    [sc, mp],
    "Interpret zero as the reference in signed contexts.",
  ),
  "opposite-on-line": entry(
    "signed",
    ["zero-opposite"],
    [7, 3],
    [sc],
    "Recognize that zero is its own opposite.",
  ),
  "number-line-distance": entry(
    "signed",
    ["absolute-distance", "rational-distance"],
    [2, 1, 1],
    [ms],
    "Relate absolute value to distance from zero and between rational endpoints.",
  ),
  "signed-context-order": entry(
    "signed",
    ["write-order", "position-inequality"],
    [2, 1, 1],
    [sc],
    "Write inequalities, interpret signed order in context, and read relative positions on a number line.",
  ),
  "signed-story": entry(
    "signed",
    ["mixed-forms", "estimate-check"],
    [2, 1, 1],
    [sc, sw],
    "Combine fractions and decimals in stories and check answers by estimation.",
  ),
  "signed-jumps": entry(
    "signed",
    ["represent-jumps"],
    [1, 1],
    [fc],
    "Choose horizontal or vertical number-line representations of signed operations.",
  ),
  "signed-changes-sum": entry(
    "signed",
    ["make-zero", "pair-first"],
    [2, 1, 1],
    [sc, ms],
    "Identify cancelling changes and regroup signed sums strategically.",
  ),
  "integer-addition": entry(
    "signed",
    ["additive-inverse"],
    [17, 3],
    [sc],
    "Add opposites and find additive inverses.",
  ),
  "signed-fraction-sum": entry(
    "signed",
    ["additive-inverse", "rewrite-subtraction"],
    [12, 3, 5],
    [sc],
    "Add rational opposites and rewrite subtraction as addition of an opposite.",
  ),
  "fl-integer-multiply-divide": entry(
    "signed",
    ["sign-rule", "match-situation", "undefined-divisor"],
    [3, 1, 1, 1],
    [sc, mp],
    "Explain signed multiplication, match signed operations to contexts, and distinguish zero dividends from zero divisors.",
  ),
  "signed-fraction-product": entry(
    "signed",
    ["product-strategy"],
    [1, 1],
    [sc],
    "Distribute and regroup signed rational products.",
  ),
  "solve-square-cube-equation": entry(
    "real",
    ["positive-rational-powers"],
    [1, 2],
    [sc],
    "Solve square and cube equations with positive rational right sides.",
  ),
  "root-between-integers": entry(
    "real",
    ["exact-root"],
    [1, 1],
    [],
    "Evaluate exact square and cube roots, including fractions and decimals.",
  ),
  "classify-real-number": entry(
    "real",
    ["sqrt-two", "decimal-expansion", "decimal-remainder-reason"],
    [2, 2, 1, 1],
    [sc, mp],
    "Recognize the irrationality of the square root of two and classify decimal expansions.",
  ),
  "root-approximation-select": entry(
    "real",
    ["locate-root"],
    [1, 1],
    [fc],
    "Choose the number-line point nearest a square or cube root.",
  ),
  "root-nearest-tenth": entry(
    "real",
    ["narrow-interval"],
    [1, 1],
    [sc, mp],
    "Refine root bounds through whole numbers, tenths and hundredths.",
  ),
  "number-system-closure-classify": entry(
    "real",
    ["explain-closure", "undo-argument"],
    [2, 1, 1],
    [sc],
    "Justify rational closure and the irrationality of sums and nonzero rational multiples.",
  ),
  "turn-degrees": entry(
    "geometry",
    ["one-degree-count"],
    [1, 1],
    [sc],
    "Count one-degree angles and relate them to 360 equal parts of a turn.",
  ),
  "angle-equation": entry(
    "geometry",
    ["complementary-split", "vertical-then-adjacent"],
    [2, 1, 1],
    [],
    "Solve complementary-angle equations, and use neighboring and vertical angles where two lines cross.",
  ),
  "angle-pair-measure": entry(
    "geometry",
    ["complementary-split"],
    [3, 1],
    [],
    "Find a missing part of a right angle.",
  ),
  "adjacent-angle-equation": entry(
    "geometry",
    ["whole-unknown"],
    [1, 1],
    [sc],
    "Choose an addition equation when the whole angle is unknown.",
  ),
  "right-triangle": entry(
    "geometry",
    ["story"],
    [1, 1],
    [sc],
    "Apply the Pythagorean theorem to ladders, screens, parks, ramps and wires, including distance saved.",
  ),
  "right-triangle-missing-leg": entry(
    "geometry",
    ["story"],
    [1, 1],
    [sc],
    "Find a missing real-world leg, exactly or rounded once to the nearest tenth.",
  ),
  "circle-equation": entry(
    "geometry",
    ["derive-from-center-radius"],
    [1, 1],
    [sc, mp],
    "Build a circle equation from coordinate differences and a radius using the Pythagorean theorem.",
  ),
};
/** Families whose own problem, not only its clause tasks, was revised after
 * the clause revision. A lesson's example is drawn from the revised problem,
 * never from the version before the clause. */
export const revisedBases: ReadonlySet<string> = new Set([
  "integer-addition",
  "signed-fraction-sum",
  "angle-equation",
  "angle-pair-measure",
]);
export function withClauseMetadata(meta: TemplateMetadata): TemplateMetadata {
  const e = clauseEntries[meta.id];
  if (!e) return meta;
  return {
    ...meta,
    version: Math.max(meta.version, e.introducedVersion),
    reprintsFrom: Math.min(
      meta.reprintsFrom ?? meta.version,
      e.introducedVersion - 1,
    ),
    description: `${meta.description} ${e.description}`,
    // Figure-choice options are scenes, even when the original format was typed.
    ...(e.responses.includes(fc) && !meta.requiredFigureCapability
      ? { requiredFigureCapability: "scenes-v1" as const }
      : {}),
    requiredResponseCapabilities: [
      ...new Set([
        ...(meta.requiredResponseCapabilities ?? []),
        ...e.responses,
      ]),
    ],
  };
}
export function generateClauseVariant(
  meta: TemplateMetadata | undefined,
  seed: string,
  force?: string,
): GeneratedProblem | undefined {
  if (!meta) return;
  const e = clauseEntries[meta.id];
  if (!e)
    return (
      statisticsClause(meta, seed, force) ??
      vectorMatrixClause(meta, seed, force) ??
      trigonometryClause(meta, seed, force) ??
      undefined
    );
  if (forcingLegacySurfaces()) return;
  const needs = Object.fromEntries(
    e.values
      .filter((v) => v !== "legacy")
      .map((v) => [
        v,
        meta.id === "signed-context-order" && v === "write-order"
          ? ("scenes-v2" as const)
          : ("scenes-v1" as const),
      ]),
  );
  const axis = defineAxis("clause", e.values, {
    legacy: "legacy",
    weights: e.weights,
    silentLegacy: true,
    since: e.introducedVersion,
    needs,
  });
  const variant = force ?? chooseAxes(meta.id, seed, { clause: axis }).clause;
  if (variant === "legacy") return;
  const r = rng(meta.id, seed),
    generator =
      e.group === "signed"
        ? signedClause
        : e.group === "real"
          ? realClause
          : geometryClause;
  // Catalog revisions added by the base family must not change the IDs of
  // tasks issued by this fixed clause revision.
  return finish(
    { ...meta, version: e.introducedVersion },
    seed,
    variant,
    generator(meta.id, variant, r),
  );
}

export const clauseVariants = {
  ...statisticsClauses,
  ...vectorMatrixClauses,
  ...trigonometryClauses,
};

const clauseResponses: Record<string, ResponseCapability[]> = {
  "representative-sample-choice": [sc],
  "sample-proportion-estimate": [sc],
  "sample-estimates-plot": [sc, sw],
  "scatter-association-choice": [ms, "point-plot-v1", sc],
  "trend-slope-meaning": [sc],
  "two-way-association-choice": [sc],
  "two-way-missing": [sw],
  "study-design-classify": [mp],
  "margin-of-error-interval": [sw],
  "relative-frequency-percent": [sw],
  "nonlinear-data-model": ["point-plot-v1", sc],
  "residual-function-fit": ["point-plot-v1", sc, sw, fc],
  "correlation-choice": [sc],
  "vector-components": ["point-plot-v1", fc, mp, sc],
  "vector-resultant": [mp],
  "matrix-data-reading": [sc],
  "matrix-operations": [sc, sw],
  "matrix-laws": [sc, mp],
  "matrix-linear-system": [mp],
  "special-angle-exact-value": [mp],
  "trig-identity-value": [mp, sc],
  "complementary-trig": [sc],
  "oblique-triangle-solve": [sc, sw],
  "triangle-law-reasoning": [sc, sw],
};

const descriptions: Record<string, string> = {
  "representative-sample-choice":
    "Choose representative sampling methods and judge whether samples support population generalizations.",
  "sample-proportion-estimate":
    "Scale sample counts to population estimates and choose appropriately qualified inferences.",
  "sample-estimates-plot":
    "Use simulated sample counts to estimate a population count and gauge variation among estimates.",
  "scatter-association-choice":
    "Construct scatter plots and describe direction, shape, clusters and outliers.",
  "trend-slope-meaning":
    "Interpret the slope and intercept of a trend line in context, including when zero has no practical meaning.",
  "two-way-association-choice":
    "Compare conditional row or column percentages to judge categorical association.",
  "two-way-missing":
    "Find missing counts and construct two-way tables from paired categorical observations.",
  "study-design-classify":
    "Distinguish surveys, experiments and observational comparisons by purpose and the role of randomization.",
  "margin-of-error-interval":
    "Form interval estimates and develop empirical margins from simulated sample proportions or means.",
  "relative-frequency-percent":
    "Construct two-way frequency tables and calculate conditional percentages.",
  "nonlinear-data-model":
    "Construct scatter plots, describe linear, quadratic and exponential patterns, and choose candidate models fitting observations.",
  "residual-function-fit":
    "Plot and interpret residuals, choose a line of fit, and use its equation to predict values.",
  "correlation-choice":
    "Interpret correlation and recover its signed value from regression output containing the slope and squared correlation.",
  "vector-components":
    "Construct and combine directed vectors, compare magnitudes, and interpret scalar multiplication and reversal.",
  "vector-resultant":
    "Combine perpendicular and non-perpendicular velocities or forces and find resultant magnitudes and directions.",
  "matrix-data-reading":
    "Read and construct contextual data matrices, including directed networks and zero-sum payoffs.",
  "matrix-operations":
    "Add, subtract, scale and multiply matrices, checking dimensions and interpreting contextual scaling.",
  "matrix-laws":
    "Compute both product orders and distinguish general matrix laws, commuting examples, and zero and identity roles.",
  "matrix-linear-system":
    "Write systems as matrix equations and solve two- or three-variable systems using supplied inverses.",
  "special-angle-exact-value":
    "Find exact trigonometric values and derive special-angle ratios by cutting squares and equilateral triangles.",
  "trig-identity-value":
    "Use and justify Pythagorean and angle-sum identities, including exact tangent sums and differences.",
  "complementary-trig":
    "Use and explain complementary sine and cosine ratios by identifying the same sides from different acute angles.",
  "oblique-triangle-solve":
    "Use the laws of sines and cosines in triangles, surveying, forces and navigation.",
  "triangle-law-reasoning":
    "Choose justified steps in deriving the laws of sines and cosines and explain their right-triangle reductions.",
};

export const clauseFamilies = {
  ...placeClauseFamilies,
  ...transformationClauseFamilies,
};
const capabilities: Record<string, ResponseCapability[]> = {
  "sample-proportion-estimate": ["single-choice-v1"],
  "sample-estimates-plot": ["single-choice-v1", "structured-work-v1"],
  "scatter-association-choice": ["multi-select-v1", "point-plot-v1"],
  "two-way-missing": ["structured-work-v1"],
  "study-design-classify": ["multi-part-choice-v1"],
  "margin-of-error-interval": ["structured-work-v1"],
  "relative-frequency-percent": ["structured-work-v1"],
  "nonlinear-data-model": ["point-plot-v1"],
  "residual-function-fit": [
    "structured-work-v1",
    "point-plot-v1",
    "figure-choice-v1",
  ],
  "vector-components": [
    "point-plot-v1",
    "figure-choice-v1",
    "multi-part-choice-v1",
  ],
  "vector-resultant": ["multi-part-choice-v1"],
  "matrix-operations": ["structured-work-v1"],
  "matrix-laws": ["multi-part-choice-v1"],
  "matrix-linear-system": ["multi-part-choice-v1"],
  "special-angle-exact-value": ["multi-part-choice-v1"],
  "trig-identity-value": ["multi-part-choice-v1"],
  "complementary-trig": ["single-choice-v1"],
  "oblique-triangle-solve": ["structured-work-v1"],
  "triangle-law-reasoning": ["structured-work-v1"],
  "tens-ones-model": ["multi-part-choice-v1"],
  "two-digit-symbol": ["multi-part-choice-v1"],
  "ten-more-or-less": ["multi-part-choice-v1"],
  "subtract-whole-tens": ["multi-part-choice-v1"],
  "place-value-digit": ["multi-part-choice-v1"],
  "expanded-form-missing": ["multi-part-choice-v1"],
  "three-digit-symbol": ["multi-part-choice-v1"],
  "measurement-line-fraction-story": ["figure-choice-v1"],
  "compare-decimals-symbol-blanks": [
    "multi-part-choice-v1",
    "single-choice-v1",
  ],
  "multiply-power-of-ten": ["multi-part-choice-v1"],
  "compare-decimals-thousandths": ["multi-part-choice-v1"],
  "multidigit-decimal-product": ["structured-work-v1"],
  "multidigit-decimal-quotient": ["structured-work-v1"],
  "multidigit-decimal-sum": ["structured-work-v1"],
  "teen-frame-compose": ["single-choice-v1", "multi-part-choice-v1"],
  "similarity-by-transformation": ["single-choice-v1", "multi-select-v1"],
  "transformation-rule-slots": ["multi-part-choice-v1", "structured-work-v1"],
  "dilation-measure": ["structured-work-v1"],
};

/** Revisions of a family's clause surfaces after the one that introduced
 * them: each adds one to the template version. The clause axis keeps the
 * version it arrived in, so every earlier version draws as it did. */
export const clauseRevisions: Readonly<Record<string, number>> = {
  // 3: the aligned-columns work is written in its columns.
  "multidigit-decimal-sum": 1,
  "complementary-trig": 1,
  // 3: a ship's legs are drawn on their bearings, north up.
  "oblique-triangle-solve": 1,
  // 3: a circle in tenths, and the sum of two grid sets.
  // 4: those tasks agree with a count of 1.
  // 5: a length to convert is drawn less often than a shaded decimal.
  "decimal-grid-read": 3,
  // 4: coordinate labels are typeset. The clause family itself arrived earlier.
  "transformation-image": 1,
  // 3: a number-line choice is described with its fraction.
  "measurement-line-fraction-story": 1,
};

/** Problem-id version when clauseRevisions must not change a stored clause.
 * The catalog version still includes those revisions. An id absent here
 * stores clauseMetadata's version. */
const clauseIdVersion: Readonly<Record<string, number>> = {
  // Saved transformation-image problems, including the translation-image
  // clause, keep the version-2 id.
  "transformation-image": 2,
  "measurement-line-fraction-story": 2,
};

/** Catalog revision only. Original generator metadata stays untouched so
 * stored versions reproduce their old bytes and random streams. */
export function clauseMetadata(meta: TemplateMetadata): TemplateMetadata {
  const extended = Boolean(clauseVariants[meta.id]);
  if (!extended && !clauseFamilies[meta.id]) return meta;
  const needs = [
    ...new Set([
      ...(meta.requiredResponseCapability
        ? [meta.requiredResponseCapability]
        : []),
      ...(meta.requiredResponseCapabilities ?? []),
      ...(clauseResponses[meta.id] ?? []),
      ...(capabilities[meta.id] ?? []),
    ]),
  ];
  return {
    ...meta,
    version: extended
      ? 2 + (clauseRevisions[meta.id] ?? 0)
      : meta.version + 1 + (clauseRevisions[meta.id] ?? 0),
    ...(!meta.requiredResponseCapability
      ? { hasNumericVariants: true as const }
      : {}),
    reprintsFrom: extended ? 1 : (meta.reprintsFrom ?? meta.version),
    ...(needs.includes("figure-choice-v1") && !meta.requiredFigureCapability
      ? { requiredFigureCapability: "scenes-v1" as const }
      : {}),
    ...(extended
      ? {
          description: descriptions[meta.id]!,
          ...(meta.id === "vector-resultant"
            ? { title: "Resultants of velocities and forces" }
            : {}),
        }
      : {}),
    ...(needs.length
      ? {
          requiredResponseCapability: needs[0],
          requiredResponseCapabilities: needs,
        }
      : {}),
  };
}

export function buildClause(
  meta: TemplateMetadata,
  seed: string,
  family: string,
): GeneratedProblem {
  const c = { meta, seed, family, r: random(`${meta.id}:${family}`, seed) };
  return placeClauseFamilies[meta.id] || family === "model-to-written-method"
    ? generatePlaceClause(c)
    : generateTransformationClause(c);
}

/** Existing entrypoints share the new draw; print-only case functions keep
 * their legacy surfaces. Version-gated axes leave stored problems unchanged. */
export function withClauseVariants(
  templates: readonly TemplateMetadata[],
  legacy: (id: string, seed: string) => GeneratedProblem,
) {
  return (id: string, seed: string): GeneratedProblem => {
    if (typeof seed !== "string" || !seed.length || seed.length > 128)
      throw new Error("Seed must contain 1–128 characters");
    if (forcingLegacySurfaces()) return legacy(id, seed);
    const families = clauseFamilies[id],
      base = templates.find((t) => t.id === id);
    if (!families || !base) return legacy(id, seed);
    const meta = clauseMetadata(base),
      values = ["legacy", ...families.map((s) => s.slice(0, 31))];
    const selected = chooseAxes(id, seed, {
      clause: defineAxis("clause", values, {
        legacy: "legacy",
        weights:
          id === "decimal-grid-read" && wordingSince(5)
            ? [4, 1]
            : [2, ...families.map(() => 3)],
        since: meta.version - (clauseRevisions[id] ?? 0),
        needs: Object.fromEntries(
          values.slice(1).map((v) => [v, "scenes-v1" as const]),
        ),
      }),
    }).clause;
    const gated = versionGatedAxes().some((a) => a.id === "clause");
    if (gated) return legacy(id, seed);
    const hardened =
      id === "continue-count-to-120" || id === "mental-ten-hundred";
    if (selected === "legacy" && !hardened) {
      return legacy(id, seed);
    }
    const pinned = clauseIdVersion[id];
    const stamped = pinned == null ? meta : { ...meta, version: pinned };
    return buildClause(
      stamped,
      seed,
      hardened ? families[0]! : families[values.indexOf(selected) - 1]!,
    );
  };
}
