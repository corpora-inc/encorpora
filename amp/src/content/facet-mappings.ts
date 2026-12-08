import { legacyFacetMappings } from "./legacy-facet-mappings";
import { reconciledFacetMappings } from "./reconciled-facet-mappings";
import { satCompletionFacetMappings } from "./sat-completion-coverage";
import { satGeometryDataFacetMappings } from "./sat-geometry-data-coverage";
import { satGeometryAdvancedFacetMappings } from "./sat-geometry-advanced-coverage";
import { congruenceFacetMappings } from "./congruence-coverage";
import { assessmentGapFacetMappings } from "./assessment-gap-coverage";
import { areaVolumeFacetMappings } from "./area-volume-coverage";
import { transformationFacetMappings } from "./transformation-coverage";
import { completingSquareFacetMappings } from "./completing-square-coverage";
import { algebraRequirementGapFacetMappings } from "./algebra-requirement-gaps-coverage";
import { texasHsFacetMappings } from "./texas-hs-coverage";
import { pointPlotFacetMappings } from "./point-plot-coverage";
import { multiPartChoiceFacetMappings } from "./multi-part-choice-coverage";
import { factoringFacetMappings } from "./factoring-coverage";
import { numberSystemFacetMappings } from "./number-system-coverage";
import { patternFunctionFacetMappings } from "./pattern-function-coverage";
import { linearFunctionFacetMappings } from "./linear-function-coverage";
import { quadraticStructureFacetMappings } from "./quadratic-structure-coverage";
import { functionToolkitFacetMappings } from "./function-toolkit-coverage";
import { twoVariableFacetMappings } from "./two-variable-coverage";
import { equationFacetMappings } from "./equation-coverage";
import { decimalFacetMappings } from "./decimal-coverage";
import { timeMoneyFacetMappings } from "./time-money-coverage";
import { attributeFacetMappings } from "./attribute-coverage";
import { volumeCoordinateFacetMappings } from "./volume-coordinate-coverage";
import { shapeFacetMappings } from "./shape-coverage";
import { angleFacetMappings } from "./angle-coverage";
import { polygonFacetMappings } from "./polygon-coverage";
import { exponentialFacetMappings } from "./exponential-coverage";
import { probabilityRulesFacetMappings } from "./probability-rules-coverage";
import { similarityTrigFacetMappings } from "./similarity-trig-coverage";
import { coordinateCircleFacetMappings } from "./coordinate-circle-coverage";
import { algebraStatisticsFacetMappings } from "./algebra-statistics-coverage";
import { powerFacetMappings } from "./power-coverage";
import { distributionFacetMappings } from "./distribution-coverage";
import { ratioRateFacetMappings } from "./ratio-rate-coverage";
import { inferenceFacetMappings } from "./inference-coverage";
import { bivariateFacetMappings } from "./bivariate-coverage";
import { partWholeFacetMappings } from "./part-whole-coverage";
import { linePlotFacetMappings } from "./line-plot-coverage";
import { earlyDataFacetMappings } from "./early-data-coverage";
import { combinatoricsFacetMappings } from "./combinatorics-coverage";
import { angleTriangleFacetMappings } from "./angle-triangle-coverage";
import { realNumberFacetMappings } from "./real-number-coverage";
import { radicalFacetMappings } from "./radical-coverage";
import { comparisonFacetMappings } from "./comparison-coverage";
import { numberSenseFacetMappings } from "./number-sense-coverage";
import { grade4PlaceValueFacetMappings } from "./grade4-place-value-lessons";
import { multiplyDivideFacetMappings } from "./multiply-divide-coverage";
import { addSubtractFacetMappings } from "./add-subtract-coverage";
import { factsFacetMappings } from "./facts-coverage";
import { factArrayFacetMappings } from "./fact-arrays-coverage";
import { rationalFacetMappings } from "./rational-coverage";
import { circleMeasurementFacetMappings } from "./circle-measurement-coverage";
import { integerExponentFacetMappings } from "./integer-exponent-coverage";
import { descriptiveStatisticsFacetMappings } from "./descriptive-statistics-coverage";
import { percentChangeFacetMappings } from "./percent-change-coverage";
import type { FacetMapping } from "./coverage";
import { inequalityFacetMappings } from "./inequality-coverage";
import { linearSystemFacetMappings } from "./linear-system-coverage";
import { rightTriangleFacetMappings } from "./right-triangle-coverage";
import { absoluteValueFacetMappings } from "./absolute-value-coverage";
import { familyRegistry } from "../families/registry";
import { grade4MeasurementMoneyFacetMappings } from "./grade4-measurement-money-lessons";

/** Authored task-domain associations; evidence controls tested, reviewed and published states. */
export const actualFacetMappings: readonly FacetMapping[] = [
  {
    templateId: "interest-compare-years",
    facetId: "exponential-models.core",
    extent: "partial",
  },
  {
    templateId: "loan-total-cost",
    facetId: "linear-models.core",
    extent: "partial",
  },
  {
    templateId: "loan-compare-options",
    facetId: "linear-models.core",
    extent: "partial",
  },
  {
    templateId: "credit-card-balance",
    facetId: "percent-change.core",
    extent: "partial",
  },
  {
    templateId: "credit-cost-concepts",
    facetId: "percent-change.core",
    extent: "partial",
  },
  {
    templateId: "savings-plan-growth",
    facetId: "linear-models.core",
    extent: "partial",
  },
  {
    templateId: "interest-table-type",
    facetId: "percent-change.core",
    extent: "partial",
  },
  {
    templateId: "gauss-3x3-solve",
    facetId: "linear-systems.core",
    extent: "partial",
  },
  {
    templateId: "quadratic-inequality-interval",
    facetId: "quadratic-equations.core",
    extent: "partial",
  },
  {
    templateId: "conditional-statements",
    facetId: "geometric-proof.core",
    extent: "partial",
  },
  {
    templateId: "cube-root-equation",
    facetId: "radical-equations.core",
    extent: "partial",
  },
  {
    templateId: "polar-graph-identify",
    facetId: "polar-coordinates.core",
    extent: "partial",
  },
  {
    templateId: "cone-section-name",
    facetId: "conic-sections.core",
    extent: "partial",
  },
  {
    templateId: "profit-cost-breakeven",
    facetId: "financial-literacy-elementary.core",
    extent: "partial",
  },
  {
    templateId: "tax-kinds-defined",
    facetId: "financial-literacy-elementary.core",
    extent: "partial",
  },
  {
    templateId: "tax-bracket-owed",
    facetId: "financial-literacy-middle.core",
    extent: "partial",
  },
  {
    templateId: "payroll-property-tax",
    facetId: "financial-literacy-middle.core",
    extent: "partial",
  },
  {
    templateId: "budget-percent-share",
    facetId: "financial-literacy-middle.core",
    extent: "partial",
  },
  {
    templateId: "net-worth-statement",
    facetId: "financial-literacy-middle.core",
    extent: "partial",
  },
  {
    templateId: "incentive-compare",
    facetId: "financial-literacy-middle.core",
    extent: "partial",
  },
  {
    templateId: "coin-name-and-cent-value",
    facetId: "money-values.core",
    extent: "partial",
  },
  {
    templateId: "solid-bottom-face-shape",
    facetId: "polygon-properties.core",
    extent: "partial",
  },
  {
    templateId: "measurable-attribute-choice",
    facetId: "compare-attributes.core",
    extent: "partial",
  },
  {
    templateId: "dot-group-compared-to-number",
    facetId: "compare-small-groups.core",
    extent: "partial",
  },
  {
    templateId: "story-sentence-match-20",
    facetId: "addition-stories.core",
    extent: "partial",
  },
  {
    templateId: "story-sentence-match-1000",
    facetId: "two-step-stories.core",
    extent: "partial",
  },
  {
    templateId: "open-number-line-to-120",
    facetId: "compare-two-digit.core",
    extent: "partial",
  },
  {
    templateId: "open-number-line-to-1000",
    facetId: "hundreds-place-value.core",
    extent: "partial",
  },
  {
    templateId: "eighths-and-parts-beyond-one",
    facetId: "thirds-and-partitions.core",
    extent: "partial",
  },
  {
    templateId: "decompose-flat-shape",
    facetId: "compose-shapes.core",
    extent: "partial",
  },
  {
    templateId: "unit-size-and-count",
    facetId: "measure-equal-units.core",
    extent: "partial",
  },
  {
    templateId: "benchmark-length-estimate",
    facetId: "ruler-measurement.core",
    extent: "partial",
  },
  {
    templateId: "clock-minute-match",
    facetId: "clock-minutes.core",
    extent: "partial",
  },
  {
    templateId: "tally-and-t-chart",
    facetId: "categorical-data.core",
    extent: "partial",
  },
  {
    templateId: "early-money-decisions",
    facetId: "money-values.core",
    extent: "partial",
  },
  {
    templateId: "times-as-many-comparison",
    facetId: "multiplicative-comparison.core",
    extent: "partial",
  },
  {
    templateId: "situation-pair-table",
    facetId: "arithmetic-patterns.core",
    extent: "partial",
  },
  {
    templateId: "story-equation-choice",
    facetId: "addition-stories.core",
    extent: "partial",
  },
  {
    templateId: "strip-diagram-equation",
    facetId: "multistep-whole-stories.core",
    extent: "partial",
  },
  {
    templateId: "division-area-model",
    facetId: "whole-division.core",
    extent: "partial",
  },
  {
    templateId: "fraction-benchmark-reasonable",
    facetId: "like-fraction-addition.core",
    extent: "partial",
  },
  {
    templateId: "unit-relative-size",
    facetId: "unit-conversion.core",
    extent: "partial",
  },
  {
    templateId: "decimal-area-model",
    facetId: "decimal-arithmetic.core",
    extent: "partial",
  },
  {
    templateId: "number-set-venn",
    facetId: "signed-numbers.core",
    extent: "partial",
  },
  {
    templateId: "reciprocal-division-choice",
    facetId: "fraction-division.core",
    extent: "partial",
  },
  {
    templateId: "scaling-direction-choice",
    facetId: "fraction-multiplication.core",
    extent: "partial",
  },
  {
    templateId: "percent-grid-model",
    facetId: "percentages.core",
    extent: "partial",
  },
  {
    templateId: "percent-forms-and-parts",
    facetId: "percentages.core",
    extent: "partial",
  },
  {
    templateId: "independent-dependent-roles",
    facetId: "dependent-variables.core",
    extent: "partial",
  },
  {
    templateId: "expression-or-equation",
    facetId: "variable-expressions.core",
    extent: "partial",
  },
  {
    templateId: "rational-area-volume-equation",
    facetId: "triangle-area.core",
    extent: "partial",
  },
  {
    templateId: "categorical-summary",
    facetId: "categorical-data.core",
    extent: "partial",
  },
  {
    templateId: "check-register-balance",
    facetId: "signed-numbers.core",
    extent: "partial",
  },
  {
    templateId: "lifetime-income-salary",
    facetId: "decimal-algorithms.core",
    extent: "partial",
  },
  {
    templateId: "pi-as-ratio",
    facetId: "circle-measurement.core",
    extent: "partial",
  },
  {
    templateId: "experimental-probability-predict",
    facetId: "probability.core",
    extent: "partial",
  },
  {
    templateId: "cylinder-prism-surface-area",
    facetId: "surface-area.core",
    extent: "partial",
  },
  {
    templateId: "both-sides-situation-equation",
    facetId: "linear-equations.core",
    extent: "partial",
  },
  {
    templateId: "sat-entry-fn-linear-notation",
    facetId: "function-evaluation.core",
    extent: "partial",
  },
  {
    templateId: "sat-fn-line-equation-choice",
    facetId: "linear-models.core",
    extent: "partial",
  },
  {
    templateId: "sat-fn-constraint-choice",
    facetId: "linear-equation-modeling.core",
    extent: "partial",
  },
  {
    templateId: "sat-fn-exponential-choice",
    facetId: "exponential-models.core",
    extent: "partial",
  },
  {
    templateId: "sat-entry-fn-exponential",
    facetId: "exponential-models.core",
    extent: "partial",
  },
  {
    templateId: "sat-entry-fn-related-value",
    facetId: "linear-equations.core",
    extent: "partial",
  },
  {
    templateId: "divisibility-rule-check",
    facetId: "factors-multiples.core",
    extent: "partial",
  },
  {
    templateId: "prime-composite-sort",
    facetId: "factors-multiples.core",
    extent: "partial",
  },
  {
    templateId: "prime-factorization-exponents",
    facetId: "integer-powers.core",
    extent: "partial",
  },
  {
    templateId: "prime-factorization-value",
    facetId: "integer-powers.core",
    extent: "partial",
  },
  {
    templateId: "decimal-money-change",
    facetId: "money-values.core",
    extent: "partial",
  },
  {
    templateId: "fewest-coins-change",
    facetId: "money-values.core",
    extent: "partial",
  },
  {
    templateId: "compare-money-sets",
    facetId: "money-values.core",
    extent: "partial",
  },
  {
    templateId: "customary-unit-rename",
    facetId: "unit-conversion.core",
    extent: "partial",
  },
  {
    templateId: "customary-unit-reverse",
    facetId: "measurement-conversions.core",
    extent: "partial",
  },
  {
    templateId: "customary-mixed-units",
    facetId: "measurement-conversions.core",
    extent: "partial",
  },
  {
    templateId: "customary-unit-choice",
    facetId: "unit-conversion.core",
    extent: "partial",
  },
  {
    templateId: "compatible-number-estimate",
    facetId: "multistep-whole-stories.core",
    extent: "partial",
  },
  {
    templateId: "benchmark-percent-estimate",
    facetId: "percentages.core",
    extent: "partial",
  },
  {
    templateId: "sat-entry-system-solve",
    facetId: "linear-systems.core",
    extent: "partial",
  },
  {
    templateId: "sat-entry-system-expression",
    facetId: "linear-systems.core",
    extent: "partial",
  },
  {
    templateId: "sat-entry-quadratic-solution",
    facetId: "quadratic-equations.core",
    extent: "partial",
  },
  {
    templateId: "sat-entry-root-relations",
    facetId: "quadratic-equations.core",
    extent: "partial",
  },
  {
    templateId: "sat-entry-absolute-equation",
    facetId: "absolute-value-equations.affine-solution-set",
    extent: "partial",
  },
  {
    templateId: "sat-entry-radical-equation",
    facetId: "radical-equations.linear-right-side-check",
    extent: "partial",
  },
  {
    templateId: "sat-entry-rational-equation",
    facetId: "rational-equations.linear-domain-check",
    extent: "partial",
  },
  {
    templateId: "sat-entry-polynomial-zeros",
    facetId: "polynomial-zeros.factors-and-zeros",
    extent: "partial",
  },
  {
    templateId: "sat-entry-quadratic-context",
    facetId: "nonlinear-equation-modeling.HSF.BF.A.1",
    extent: "partial",
  },
  {
    templateId: "sat-entry-rate-numeric",
    facetId: "linear-equation-modeling.core",
    extent: "partial",
  },
  {
    templateId: "sat-entry-radian-conversion",
    facetId: "radians-unit-circle.HSF.TF.A.1",
    extent: "partial",
  },
  {
    templateId: "sat-entry-inequality-integer",
    facetId: "linear-inequalities.affine-solution-set",
    extent: "partial",
  },
  {
    templateId: "series-recursion",
    facetId: "arithmetic-sequences.core",
    extent: "partial",
  },
  {
    templateId: "compound-growth",
    facetId: "exponential-models.core",
    extent: "partial",
  },
  {
    templateId: "polynomial-factoring-patterns",
    facetId: "factor-quadratics.core",
    extent: "partial",
  },
  {
    templateId: "residual-function-fit",
    facetId: "regression-interpretation.core",
    extent: "partial",
  },
  {
    templateId: "function-graph-features",
    facetId: "logarithms.core",
    extent: "partial",
  },
  {
    templateId: "signed-context-order",
    facetId: "absolute-value.core",
    extent: "partial",
  },
  {
    templateId: "equivalent-expressions-check",
    facetId: "expression-properties.core",
    extent: "partial",
  },
  {
    templateId: "area-tiling-distributive",
    facetId: "rectangle-area.core",
    extent: "partial",
  },
  {
    templateId: "estimate-reasonableness",
    facetId: "multistep-whole-stories.core",
    extent: "partial",
  },
  {
    templateId: "unit-chain-conversion",
    facetId: "units-and-precision.core",
    extent: "partial",
  },
  {
    templateId: "unit-chain-conversion",
    facetId: "units-and-precision.HSN.Q.A.1",
    extent: "partial",
  },
  {
    templateId: "fraction-of-set",
    facetId: "fraction-times-whole.core",
    extent: "partial",
  },
  {
    templateId: "quadratic-root-relations",
    facetId: "quadratic-equations.core",
    extent: "partial",
  },
  {
    templateId: "system-expression-value",
    facetId: "linear-systems.core",
    extent: "partial",
  },
  {
    templateId: "variation-constant",
    facetId: "proportional-relationships.core",
    extent: "partial",
  },
  {
    templateId: "rate-combination-model",
    facetId: "linear-equation-modeling.core",
    extent: "partial",
  },
  {
    templateId: "absolute-compound-inequality",
    facetId: "linear-inequalities.core",
    extent: "partial",
  },
  {
    templateId: "quadratic-from-data",
    facetId: "quadratic-graphs.core",
    extent: "partial",
  },
  {
    templateId: "proportional-graph",
    facetId: "proportional-relationships.core",
    extent: "partial",
  },
  {
    templateId: "story-graph-match",
    facetId: "qualitative-graphs.core",
    extent: "partial",
  },
  {
    templateId: "coordinate-context-points",
    facetId: "coordinate-first-quadrant.ordered-pairs",
    extent: "partial",
  },
  {
    templateId: "pattern-pair-relationship",
    facetId: "related-patterns.paired-terms",
    extent: "partial",
  },
  {
    templateId: "triangle-uniqueness",
    facetId: "triangle-construction.determining-conditions",
    extent: "partial",
  },
  {
    templateId: "percent-applications",
    facetId: "percent-change.core",
    extent: "partial",
  },
  {
    templateId: "compound-event-simulation",
    facetId: "compound-probability.core",
    extent: "partial",
  },
  {
    templateId: "triangle-law-reasoning",
    facetId: "triangle-law-proofs.core",
    extent: "partial",
  },
  {
    templateId: "triangle-law-reasoning",
    facetId: "triangle-law-proofs.HSG.SRT.D.10",
    extent: "partial",
  },
  {
    templateId: "model-quantity-roles",
    facetId: "model-quantities.core",
    extent: "partial",
  },
  {
    templateId: "model-quantity-roles",
    facetId: "model-quantities.HSN.Q.A.2",
    extent: "partial",
  },
  {
    templateId: "stem-leaf-read",
    facetId: "mean-median.core",
    extent: "partial",
  },
  {
    templateId: "stem-leaf-construct",
    facetId: "distribution-plots.core",
    extent: "partial",
  },
  {
    templateId: "frequency-table-build",
    facetId: "picture-bar-graphs.core",
    extent: "partial",
  },
  {
    templateId: "circle-graph-read",
    facetId: "percentages.core",
    extent: "partial",
  },
  {
    templateId: "best-display-choice",
    facetId: "distribution-plots.core",
    extent: "partial",
  },
  {
    templateId: "return-claim-check",
    facetId: "percent-change.core",
    extent: "partial",
  },
  {
    templateId: "budget-category-balance",
    facetId: "decimal-arithmetic.core",
    extent: "partial",
  },
  {
    templateId: "gross-net-pay",
    facetId: "decimal-arithmetic.core",
    extent: "partial",
  },
  {
    templateId: "vector-components",
    facetId: "vectors.core",
    extent: "partial",
  },
  {
    templateId: "vector-components",
    facetId: "vectors.HSN.VM.A.1",
    extent: "partial",
  },
  {
    templateId: "vector-components",
    facetId: "vectors.HSN.VM.A.2",
    extent: "partial",
  },
  {
    templateId: "vector-components",
    facetId: "vectors.HSN.VM.B.4",
    extent: "partial",
  },
  {
    templateId: "vector-components",
    facetId: "vectors.HSN.VM.B.5",
    extent: "partial",
  },
  {
    templateId: "vector-resultant",
    facetId: "vector-modeling.core",
    extent: "partial",
  },
  {
    templateId: "vector-resultant",
    facetId: "vector-modeling.HSN.VM.B.4",
    extent: "partial",
  },
  {
    templateId: "vector-resultant",
    facetId: "vector-modeling.HSN.VM.A.3",
    extent: "partial",
  },
  {
    templateId: "matrix-data-reading",
    facetId: "matrix-data.core",
    extent: "partial",
  },
  {
    templateId: "matrix-data-reading",
    facetId: "matrix-data.HSN.VM.C.6",
    extent: "partial",
  },
  {
    templateId: "matrix-operations",
    facetId: "matrices.core",
    extent: "partial",
  },
  {
    templateId: "matrix-operations",
    facetId: "matrices.HSN.VM.C.7",
    extent: "partial",
  },
  {
    templateId: "matrix-operations",
    facetId: "matrices.HSN.VM.C.8",
    extent: "partial",
  },
  {
    templateId: "matrix-laws",
    facetId: "matrix-properties.core",
    extent: "partial",
  },
  {
    templateId: "matrix-laws",
    facetId: "matrix-properties.HSN.VM.C.10",
    extent: "partial",
  },
  {
    templateId: "matrix-laws",
    facetId: "matrix-properties.HSN.VM.C.9",
    extent: "partial",
  },
  {
    templateId: "matrix-inverse-determinant",
    facetId: "matrix-inverses.core",
    extent: "partial",
  },
  {
    templateId: "matrix-inverse-determinant",
    facetId: "matrix-inverses.HSN.VM.C.10",
    extent: "partial",
  },
  {
    templateId: "matrix-transformation",
    facetId: "matrix-transformations.core",
    extent: "partial",
  },
  {
    templateId: "matrix-transformation",
    facetId: "matrix-transformations.HSN.VM.C.11",
    extent: "partial",
  },
  {
    templateId: "matrix-transformation",
    facetId: "matrix-transformations.HSN.VM.C.12",
    extent: "partial",
  },
  {
    templateId: "matrix-linear-system",
    facetId: "matrix-systems.core",
    extent: "partial",
  },
  {
    templateId: "matrix-linear-system",
    facetId: "matrix-systems.HSA.REI.C.8",
    extent: "partial",
  },
  {
    templateId: "matrix-linear-system",
    facetId: "matrix-systems.HSA.REI.C.9",
    extent: "partial",
  },
  {
    templateId: "normal-model-rule",
    facetId: "normal-distributions.core",
    extent: "partial",
  },
  {
    templateId: "normal-model-rule",
    facetId: "normal-distributions.HSS.ID.A.4",
    extent: "partial",
  },
  {
    templateId: "random-variable-distribution",
    facetId: "random-variables.core",
    extent: "partial",
  },
  {
    templateId: "random-variable-distribution",
    facetId: "random-variables.HSS.MD.A.1",
    extent: "partial",
  },
  {
    templateId: "theoretical-distribution-expectation",
    facetId: "theoretical-distributions.core",
    extent: "partial",
  },
  {
    templateId: "theoretical-distribution-expectation",
    facetId: "theoretical-distributions.HSS.MD.A.3",
    extent: "partial",
  },
  {
    templateId: "empirical-distribution-expectation",
    facetId: "empirical-distributions.core",
    extent: "partial",
  },
  {
    templateId: "empirical-distribution-expectation",
    facetId: "empirical-distributions.HSS.MD.A.4",
    extent: "partial",
  },
  {
    templateId: "strategy-expected-value",
    facetId: "decision-strategies.core",
    extent: "partial",
  },
  {
    templateId: "strategy-expected-value",
    facetId: "decision-strategies.HSS.MD.B.7",
    extent: "partial",
  },
  {
    templateId: "fair-selection-procedure",
    facetId: "fair-random-decisions.core",
    extent: "partial",
  },
  {
    templateId: "fair-selection-procedure",
    facetId: "fair-random-decisions.HSS.MD.B.6",
    extent: "partial",
  },
  {
    templateId: "simulation-consistency-check",
    facetId: "simulation-model-checks.core",
    extent: "partial",
  },
  {
    templateId: "simulation-consistency-check",
    facetId: "simulation-model-checks.HSS.IC.A.2",
    extent: "partial",
  },
  {
    templateId: "randomization-test-decision",
    facetId: "randomization-tests.core",
    extent: "partial",
  },
  {
    templateId: "randomization-test-decision",
    facetId: "randomization-tests.HSS.IC.B.5",
    extent: "partial",
  },
  {
    templateId: "report-flaw-critique",
    facetId: "statistical-report-critique.core",
    extent: "partial",
  },
  {
    templateId: "report-flaw-critique",
    facetId: "statistical-report-critique.HSS.IC.B.6",
    extent: "partial",
  },
  {
    templateId: "model-residual-conclusion",
    facetId: "model-validation.core",
    extent: "partial",
  },
  {
    templateId: "complex-plane-forms",
    facetId: "complex-plane.core",
    extent: "partial",
  },
  {
    templateId: "complex-conjugate-division",
    facetId: "complex-conjugates.core",
    extent: "partial",
  },
  {
    templateId: "complex-distance-midpoint",
    facetId: "complex-distance.core",
    extent: "partial",
  },
  {
    templateId: "complex-quadratic-factors",
    facetId: "complex-factorization.core",
    extent: "partial",
  },
  {
    templateId: "polynomial-root-count",
    facetId: "fundamental-theorem-algebra.core",
    extent: "partial",
  },
  {
    templateId: "polar-cartesian-conversion",
    facetId: "polar-coordinates.core",
    extent: "partial",
  },
  {
    templateId: "parametric-linear-motion",
    facetId: "parametric-models.core",
    extent: "partial",
  },
  {
    templateId: "conic-standard-form",
    facetId: "conic-sections.core",
    extent: "partial",
  },
  {
    templateId: "parabola-focus-directrix",
    facetId: "parabola-locus.core",
    extent: "partial",
  },
  {
    templateId: "special-angle-exact-value",
    facetId: "special-angle-values.HSF.TF.A.3",
    extent: "partial",
  },
  {
    templateId: "trig-symmetry-value",
    facetId: "trigonometric-symmetry.HSF.TF.A.4",
    extent: "partial",
  },
  {
    templateId: "sinusoid-parameters",
    facetId: "trigonometric-graphs.HSF.IF.C.7",
    extent: "partial",
  },
  {
    templateId: "inverse-trig-value",
    facetId: "inverse-trigonometry.HSF.TF.B.6",
    extent: "partial",
  },
  {
    templateId: "trig-equation-solutions",
    facetId: "trigonometric-equations.HSF.TF.B.7",
    extent: "partial",
  },
  {
    templateId: "trig-identity-value",
    facetId: "trigonometric-identities.HSF.TF.C.8",
    extent: "partial",
  },
  {
    templateId: "trig-identity-value",
    facetId: "trigonometric-identities.HSF.TF.C.9",
    extent: "partial",
  },
  {
    templateId: "oblique-triangle-solve",
    facetId: "oblique-triangles.HSG.SRT.D.11",
    extent: "partial",
  },
  {
    templateId: "trig-triangle-area",
    facetId: "trigonometric-area.HSG.SRT.D.9",
    extent: "partial",
  },
  {
    templateId: "sinusoid-model",
    facetId: "periodic-modeling.HSF.TF.B.5",
    extent: "partial",
  },
  {
    templateId: "solid-volume-context",
    facetId: "solid-volume-models.core",
    extent: "partial",
  },
  {
    templateId: "solid-volume-context",
    facetId: "solid-volume-models.HSG.GMD.A.3",
    extent: "partial",
  },
  {
    templateId: "density-context",
    facetId: "density-modeling.core",
    extent: "partial",
  },
  {
    templateId: "density-context",
    facetId: "density-modeling.HSG.MG.A.2",
    extent: "partial",
  },
  {
    templateId: "geometric-model-choice",
    facetId: "geometric-modeling.core",
    extent: "partial",
  },
  {
    templateId: "geometric-model-choice",
    facetId: "geometric-modeling.HSG.MG.A.1",
    extent: "partial",
  },
  {
    templateId: "geometric-design-constraint",
    facetId: "geometric-design.core",
    extent: "partial",
  },
  {
    templateId: "geometric-design-constraint",
    facetId: "geometric-design.HSG.MG.A.3",
    extent: "partial",
  },
  {
    templateId: "cavalieri-volume-reasoning",
    facetId: "cavalieri-principle.core",
    extent: "partial",
  },
  {
    templateId: "cavalieri-volume-reasoning",
    facetId: "cavalieri-principle.HSG.GMD.A.2",
    extent: "partial",
  },
  {
    templateId: "section-revolution-solid",
    facetId: "sections-and-revolutions.core",
    extent: "partial",
  },
  {
    templateId: "section-revolution-solid",
    facetId: "sections-and-revolutions.HSG.GMD.B.4",
    extent: "partial",
  },
  {
    templateId: "similarity-theorem-length",
    facetId: "similarity-theorems.core",
    extent: "partial",
  },
  {
    templateId: "similarity-theorem-length",
    facetId: "similarity-theorems.HSG.SRT.B.4",
    extent: "partial",
  },
  {
    templateId: "slope-triangle-statements",
    facetId: "slope.similar-triangle-reasoning",
    extent: "partial",
  },
  {
    templateId: "whole-sharing-fraction",
    facetId: "fraction-as-division.core",
    extent: "partial",
  },
  {
    templateId: "fraction-division-expression",
    facetId: "fraction-as-division.core",
    extent: "partial",
  },
  {
    templateId: "complex-multiplication",
    facetId: "complex-numbers.core",
    extent: "partial",
  },
  {
    templateId: "polynomial-behavior-description",
    facetId: "polynomial-behavior.core",
    extent: "partial",
  },
  {
    templateId: "polynomial-graph-match",
    facetId: "polynomial-behavior.core",
    extent: "partial",
  },
  {
    templateId: "rational-function-features",
    facetId: "rational-function-behavior.core",
    extent: "partial",
  },
  {
    templateId: "graphical-solution-table",
    facetId: "graphical-equation-solving.core",
    extent: "partial",
  },
  {
    templateId: "polynomial-identity-use",
    facetId: "polynomial-identities.core",
    extent: "partial",
  },
  {
    templateId: "binomial-coefficient",
    facetId: "binomial-theorem.core",
    extent: "partial",
  },
  {
    templateId: "number-system-closure-classify",
    facetId: "number-system-closure.core",
    extent: "partial",
  },
  {
    templateId: "quadratic-irrational-solutions",
    facetId: "quadratic-formula.core",
    extent: "partial",
  },
  ...assessmentGapFacetMappings,
  ...legacyFacetMappings,
  ...reconciledFacetMappings,
  ...satCompletionFacetMappings,
  ...satGeometryDataFacetMappings,
  ...satGeometryAdvancedFacetMappings,
  {
    templateId: "radical-equation-isolated",
    facetId: "square-root-equations.isolated-linear-radicand",
    extent: "partial",
  },
  {
    templateId: "radical-equation-shifted",
    facetId: "square-root-equations.outside-constant",
    extent: "partial",
  },
  {
    templateId: "radical-equation-check",
    facetId: "radical-equations.linear-right-side-check",
    extent: "partial",
  },
  {
    templateId: "geometry-proof-step",
    facetId: "geometric-proof.angle-step-reasons",
    extent: "partial",
  },
  {
    templateId: "line-angle-proof-reasons",
    facetId: "line-angle-proofs.core",
    extent: "partial",
  },
  {
    templateId: "triangle-theorem-consequences",
    facetId: "triangle-proofs.core",
    extent: "partial",
  },
  {
    templateId: "parallelogram-property-consequences",
    facetId: "parallelogram-proofs.core",
    extent: "partial",
  },
  {
    templateId: "precise-geometric-definitions",
    facetId: "geometric-definitions.core",
    extent: "partial",
  },
  {
    templateId: "transformation-invariant-claims",
    facetId: "transformation-invariants.core",
    extent: "partial",
  },
  {
    templateId: "polygon-symmetry-counts",
    facetId: "polygon-symmetries.core",
    extent: "partial",
  },
  {
    templateId: "transformation-sequence-mapping",
    facetId: "transformation-constructions.core",
    extent: "partial",
  },
  {
    templateId: "compass-straightedge-reasoning",
    facetId: "geometric-constructions.core",
    extent: "partial",
  },
  {
    templateId: "inscribed-polygon-reasoning",
    facetId: "inscribed-polygons.core",
    extent: "partial",
  },
  {
    templateId: "triangle-circle-centers",
    facetId: "triangle-circles.core",
    extent: "partial",
  },
  {
    templateId: "tangent-circle-computation",
    facetId: "tangent-construction.core",
    extent: "partial",
  },
  {
    templateId: "circle-dilation-scaling",
    facetId: "circle-similarity.core",
    extent: "partial",
  },
  {
    templateId: "coordinate-quadrilateral-claims",
    facetId: "coordinate-proofs.core",
    extent: "partial",
  },
  {
    templateId: "measurement-formula-justifications",
    facetId: "measurement-formula-proofs.core",
    extent: "partial",
  },
  {
    templateId: "rational-equation-one-denominator",
    facetId: "rational-equation-one-denominator.constant-numerator",
    extent: "partial",
  },
  {
    templateId: "rational-equation-check",
    facetId: "rational-equations.linear-domain-check",
    extent: "partial",
  },
  {
    templateId: "rational-expression-domain",
    facetId: "rational-expression-domain.factored-denominator",
    extent: "partial",
  },
  {
    templateId: "rational-expression-simplify",
    facetId: "rational-expressions.cancel-common-linear-factor",
    extent: "partial",
  },
  ...[
    "nonlinear-system-read",
    "nonlinear-system-solve",
    "nonlinear-system-count",
  ].map((templateId): FacetMapping => ({
    templateId,
    facetId:
      templateId === "nonlinear-system-read"
        ? "nonlinear-intersection-reading.core"
        : templateId === "nonlinear-system-count"
          ? "nonlinear-intersection-count.core"
          : "nonlinear-systems.core",
    extent: "partial",
  })),
  ...factoringFacetMappings,
  ...volumeCoordinateFacetMappings,
  ...shapeFacetMappings,
  ...angleFacetMappings,
  ...polygonFacetMappings,
  ...exponentialFacetMappings,
  ...probabilityRulesFacetMappings,
  ...similarityTrigFacetMappings,
  ...congruenceFacetMappings,
  ...coordinateCircleFacetMappings,
  ...algebraStatisticsFacetMappings,
  ...powerFacetMappings,
  ...distributionFacetMappings,
  ...inferenceFacetMappings,
  ...bivariateFacetMappings,
  ...linePlotFacetMappings,
  ...earlyDataFacetMappings,
  ...radicalFacetMappings,
  ...partWholeFacetMappings,
  ...decimalFacetMappings,
  ...timeMoneyFacetMappings,
  ...attributeFacetMappings,
  ...comparisonFacetMappings,
  {
    templateId: "fl-equation-truth-20",
    facetId: "equality.core",
    extent: "partial",
  },
  {
    templateId: "fl-equation-truth-100",
    facetId: "equality.core",
    extent: "partial",
  },
  {
    templateId: "multiplication-division-equation-truth",
    facetId: "multiplication-division-equality.core",
    extent: "partial",
  },
  {
    templateId: "whole-number-equation-truth",
    facetId: "whole-number-equality.core",
    extent: "partial",
  },
  {
    templateId: "fl-equation-truth-grouped",
    facetId: "numerical-expressions.core",
    extent: "partial",
  },
  {
    templateId: "fl-decimal-tenth-hundredth-step",
    facetId: "decimal-fractions.core",
    extent: "partial",
  },
  {
    templateId: "fl-decimal-by-tenth-hundredth",
    facetId: "powers-of-ten.core",
    extent: "partial",
  },
  {
    templateId: "fl-expression-description-match",
    facetId: "numerical-expressions.core",
    extent: "partial",
  },
  {
    templateId: "fl-two-step-story-equation",
    facetId: "multi-operation-stories.core",
    extent: "partial",
  },
  {
    templateId: "fl-metric-customary-conversion",
    facetId: "units-and-precision.core",
    extent: "partial",
  },
  {
    templateId: "fl-integer-multiply-divide",
    facetId: "signed-multiplication.core",
    extent: "partial",
  },
  {
    templateId: "fl-vector-dot-product",
    facetId: "vectors.core",
    extent: "partial",
  },
  {
    templateId: "fl-vector-angle",
    facetId: "vectors.core",
    extent: "partial",
  },
  {
    templateId: "fl-even-odd-classify",
    facetId: "function-transformations.core",
    extent: "partial",
  },
  {
    templateId: "fl-function-arithmetic",
    facetId: "function-composition.core",
    extent: "partial",
  },
  {
    templateId: "fl-trapezoid-consequences",
    facetId: "parallelogram-proofs.core",
    extent: "partial",
  },
  {
    templateId: "rg-exponential-base-rate",
    facetId: "exponential-models.core",
    extent: "partial",
  },
  {
    templateId: "rg-factor-completely",
    facetId: "factor-quadratics.core",
    extent: "partial",
  },
  {
    templateId: "rg-polynomial-zeros-forms",
    facetId: "polynomial-zeros.core",
    extent: "partial",
  },
  {
    templateId: "rg-exponent-monomial-power",
    facetId: "exponent-laws.core",
    extent: "partial",
  },
  {
    templateId: "rg-rational-exponent-forms",
    facetId: "rational-exponents.core",
    extent: "partial",
  },
  {
    templateId: "rg-polynomial-build",
    facetId: "polynomial-arithmetic.core",
    extent: "partial",
  },
  {
    templateId: "rg-solid-density",
    facetId: "solid-volume-models.core",
    extent: "partial",
  },
  {
    templateId: "rg-quadrilateral-choice",
    facetId: "parallelogram-proofs.core",
    extent: "partial",
  },
  {
    templateId: "rg-parallelogram-perpendicular",
    facetId: "parallelogram-proofs.core",
    extent: "partial",
  },
  {
    templateId: "rg-segment-property-choice",
    facetId: "triangle-proofs.core",
    extent: "partial",
  },
  {
    templateId: "rg-isosceles-right-decimal",
    facetId: "special-right-triangles.core",
    extent: "partial",
  },
  {
    templateId: "rg-triangle-area-sas",
    facetId: "trigonometric-area.core",
    extent: "partial",
  },
  {
    templateId: "rg-triangle-third-side-test",
    facetId: "triangle-construction.core",
    extent: "partial",
  },
  {
    templateId: "rg-altitude-segment",
    facetId: "similarity-theorems.core",
    extent: "partial",
  },
  {
    templateId: "staar-nested-grouping",
    facetId: "numerical-expressions.core",
    extent: "partial",
  },
  {
    templateId: "staar-signed-exponent-order",
    facetId: "integer-powers.core",
    extent: "partial",
  },
  {
    templateId: "staar-number-word-form",
    facetId: "decimal-place-value.core",
    extent: "partial",
  },
  {
    templateId: "staar-rename-percent-fraction-decimal",
    facetId: "percentages.core",
    extent: "partial",
  },
  {
    templateId: "staar-ratio-statements",
    facetId: "ratios.core",
    extent: "partial",
  },
  {
    templateId: "staar-story-model-choice",
    facetId: "multi-operation-stories.core",
    extent: "partial",
  },
  {
    templateId: "staar-rate-equation-choice",
    facetId: "dependent-variables.core",
    extent: "partial",
  },
  {
    templateId: "staar-order-decimals",
    facetId: "compare-decimals.core",
    extent: "partial",
  },
  {
    templateId: "staar-order-mixed-forms",
    facetId: "approximate-roots.core",
    extent: "partial",
  },
  {
    templateId: "staar-decimal-operations",
    facetId: "decimal-algorithms.core",
    extent: "partial",
  },
  {
    templateId: "staar-salary-percent",
    facetId: "percentages.core",
    extent: "partial",
  },
  {
    templateId: "staar-measure-chains",
    facetId: "area-perimeter-models.core",
    extent: "partial",
  },
  {
    templateId: "staar-multistep-stories",
    facetId: "multistep-whole-stories.core",
    extent: "partial",
  },
  {
    templateId: "staar-line-from-points",
    facetId: "slope.core",
    extent: "partial",
  },
  {
    templateId: "staar-stem-leaf-combine",
    facetId: "distribution-plots.core",
    extent: "partial",
  },
  {
    templateId: "staar-dot-plot-threshold",
    facetId: "line-plots.core",
    extent: "partial",
  },
  {
    templateId: "staar-money-vocabulary",
    facetId: "money-values.core",
    extent: "partial",
  },
  {
    templateId: "staar-table-rule-choice",
    facetId: "related-patterns.core",
    extent: "partial",
  },
  {
    templateId: "staar-multistep-equations",
    facetId: "linear-equations.core",
    extent: "partial",
  },
  {
    templateId: "staar-experiment-probability",
    facetId: "probability.core",
    extent: "partial",
  },
  {
    templateId: "staar-number-sets",
    facetId: "signed-numbers.core",
    extent: "partial",
  },
  ...numberSenseFacetMappings,
  ...grade4PlaceValueFacetMappings,
  ...multiplyDivideFacetMappings,
  ...addSubtractFacetMappings,
  ...factsFacetMappings,
  ...factArrayFacetMappings,
  ...combinatoricsFacetMappings,
  ...areaVolumeFacetMappings,
  ...transformationFacetMappings,
  ...angleTriangleFacetMappings,
  ...realNumberFacetMappings,
  ...numberSystemFacetMappings,
  {
    templateId: "fact-equation-truth-select",
    facetId: "multiplication-division-equality.core",
    extent: "partial",
  },
  {
    templateId: "mcas-round-hundred-select",
    facetId: "round-whole-numbers.nearest-ten-hundred",
    extent: "partial",
  },
  {
    templateId: "mcas-prime-factor-select",
    facetId: "factors-multiples.core",
    extent: "partial",
  },
  {
    templateId: "mcas-comparison-equations-select",
    facetId: "multiplicative-comparison.core",
    extent: "partial",
  },
  {
    templateId: "mcas-true-product-equations",
    facetId: "whole-multiplication.one-digit-factor",
    extent: "partial",
  },
  {
    templateId: "mcas-prism-range-select",
    facetId: "prism-volume.additive-volume",
    extent: "partial",
  },
  {
    templateId: "mcas-ratio-statements-select",
    facetId: "ratios.core",
    extent: "partial",
  },
  {
    templateId: "mcas-true-quotient-equations",
    facetId: "multidigit-quotients.core",
    extent: "partial",
  },
  {
    templateId: "mcas-cube-prism-statements",
    facetId: "fractional-prism-volume.unit-fraction-packing",
    extent: "partial",
  },
  {
    templateId: "mcas-statistical-question-select",
    facetId: "statistical-questions.recognize-variability",
    extent: "partial",
  },
  {
    templateId: "mcas-fraction-rate-select",
    facetId: "rational-unit-rates.fraction-quotient-rates",
    extent: "partial",
  },
  {
    templateId: "mcas-negative-fraction-forms",
    facetId: "signed-multiplication.signed-fraction-products",
    extent: "partial",
  },
  {
    templateId: "mcas-markup-price-select",
    facetId: "percent-change.changed-quantity",
    extent: "partial",
  },
  {
    templateId: "mcas-rational-irrational-select",
    facetId: "irrational-numbers.classify-forms",
    extent: "partial",
  },
  {
    templateId: "mcas-sci-notation-select",
    facetId: "scientific-notation.standard-form",
    extent: "partial",
  },
  {
    templateId: "mcas-table-intercept-select",
    facetId: "compare-functions.rate-and-initial-value",
    extent: "partial",
  },
  {
    templateId: "mcas-quadratic-zeros-select",
    facetId: "quadratic-equations.core",
    extent: "partial",
  },
  {
    templateId: "mcas-congruence-statement-select",
    facetId: "congruence-criteria.core",
    extent: "partial",
  },
  {
    templateId: "mcas-circle-equation-select",
    facetId: "circle-equations.center-radius",
    extent: "partial",
  },
  {
    templateId: "mcas-cylinder-scaling-select",
    facetId: "curved-solid-volume.cylinder-volume",
    extent: "partial",
  },
  {
    templateId: "mcas-circle-radius-distance",
    facetId: "circle-measurement.core",
    extent: "partial",
  },
  {
    templateId: "mcas-parenthesized-product-statement",
    facetId: "numerical-expressions.core",
    extent: "partial",
  },
  {
    templateId: "mcas-slope-sign-description",
    facetId: "slope.core",
    extent: "partial",
  },
  {
    templateId: "mcas-rotational-symmetry",
    facetId: "polygon-symmetries.core",
    extent: "partial",
  },
  {
    templateId: "mcas-product-factor-size",
    facetId: "fraction-multiplication.core",
    extent: "partial",
  },
  ...ratioRateFacetMappings,
  ...patternFunctionFacetMappings,
  ...linearFunctionFacetMappings,
  ...quadraticStructureFacetMappings,
  ...functionToolkitFacetMappings,
  ...twoVariableFacetMappings,
  ...equationFacetMappings,
  ...rationalFacetMappings,
  ...circleMeasurementFacetMappings,
  ...completingSquareFacetMappings,
  ...pointPlotFacetMappings,
  ...multiPartChoiceFacetMappings,
  ...algebraRequirementGapFacetMappings,
  ...texasHsFacetMappings,
  ...integerExponentFacetMappings,
  ...descriptiveStatisticsFacetMappings,
  ...percentChangeFacetMappings,
  ...rightTriangleFacetMappings,
  ...absoluteValueFacetMappings,
  ...inequalityFacetMappings,
  ...linearSystemFacetMappings,
  {
    templateId: "arc-sector-derivation",
    facetId: "arc-sector-measure.HSG.C.B.5",
    extent: "partial",
  },
  {
    templateId: "complex-plane-operations",
    facetId: "complex-plane.HSN.CN.B.5",
    extent: "partial",
  },
  {
    templateId: "conditional-everyday-reasoning",
    facetId: "conditional-probability.HSS.CP.A.5",
    extent: "partial",
  },
  {
    templateId: "congruence-by-rigid-motion",
    facetId: "congruence-criteria.HSG.CO.B.6",
    extent: "partial",
  },
  {
    templateId: "conic-foci",
    facetId: "conic-sections.HSG.GPE.A.3",
    extent: "partial",
  },
  {
    templateId: "choose-the-plot",
    facetId: "distribution-plots.HSS.ID.A.1",
    extent: "partial",
  },
  {
    templateId: "similarity-by-transformation",
    facetId: "similarity-proofs.HSG.SRT.A.2",
    extent: "partial",
  },
  {
    templateId: "aa-similarity",
    facetId: "similarity-proofs.HSG.SRT.A.3",
    extent: "partial",
  },
  ...grade4MeasurementMoneyFacetMappings,
  {
    templateId: "polygon-show-the-pieces",
    facetId: "triangle-area.polygon-decomposition",
    extent: "partial",
  },
  {
    templateId: "polygon-which-expression",
    facetId: "triangle-area.polygon-decomposition",
    extent: "partial",
  },
  {
    templateId: "count-then-size-then-check",
    facetId: "fractional-prism-volume.unit-fraction-packing",
    extent: "partial",
  },
  {
    templateId: "net-name-the-solid",
    facetId: "surface-area.core",
    extent: "partial",
  },
  // Frozen legacy entries above; families append from src/families/.
  ...familyRegistry.facetMappings,
];
