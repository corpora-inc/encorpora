import type { FacetMapping } from "./coverage";

/** Existing templates mapped to the facets they assess. */
export const legacyFacetMappings: readonly FacetMapping[] = [
  {
    templateId: "add-fractions",
    facetId: "fraction-addition.core",
    extent: "partial",
  },
  {
    templateId: "add-ones-regroup",
    facetId: "add-two-digit.core",
    extent: "partial",
  },
  {
    templateId: "add-several-two-digit",
    facetId: "multiple-addends.core",
    extent: "partial",
  },
  {
    templateId: "add-with-regrouping",
    facetId: "regroup-hundreds.core",
    extent: "partial",
  },
  {
    templateId: "add-within-20",
    facetId: "addition-within-20.core",
    extent: "partial",
  },
  {
    templateId: "arithmetic-term",
    facetId: "arithmetic-sequences.core",
    extent: "partial",
  },
  {
    templateId: "balanced-addition",
    facetId: "equality.core",
    extent: "partial",
  },
  {
    templateId: "bar-chart-difference",
    facetId: "picture-bar-graphs.core",
    extent: "partial",
  },
  {
    templateId: "bar-chart-total",
    facetId: "picture-bar-graphs.core",
    extent: "partial",
  },
  {
    templateId: "border-or-cover-unit",
    facetId: "area-perimeter-models.core",
    extent: "partial",
  },
  {
    templateId: "both-sides-linear-equation",
    facetId: "linear-equations.core",
    extent: "partial",
  },
  {
    templateId: "check-equation-candidate",
    facetId: "linear-equations.core",
    extent: "partial",
  },
  {
    templateId: "clock-elapsed-minutes",
    facetId: "elapsed-time.core",
    extent: "partial",
  },
  {
    templateId: "combine-like-coefficient",
    facetId: "linear-expressions.core",
    extent: "partial",
  },
  {
    templateId: "compare-fractions",
    facetId: "fraction-comparison.core",
    extent: "partial",
  },
  {
    templateId: "comparison-amount",
    facetId: "multiplicative-comparison.core",
    extent: "partial",
  },
  {
    templateId: "comparison-factor",
    facetId: "multiplicative-comparison.core",
    extent: "partial",
  },
  {
    templateId: "continue-count-to-120",
    facetId: "tens-and-ones.core",
    extent: "partial",
  },
  {
    templateId: "coordinate-point-reading",
    facetId: "coordinate-four-quadrants.core",
    extent: "partial",
  },
  {
    templateId: "count-objects",
    facetId: "count-to-20.core",
    extent: "partial",
  },
  {
    templateId: "decimal-addition",
    facetId: "decimal-arithmetic.core",
    extent: "partial",
  },
  {
    templateId: "decimal-multiplication",
    facetId: "decimal-arithmetic.core",
    extent: "partial",
  },
  {
    templateId: "delivery-then-use",
    facetId: "multi-operation-stories.core",
    extent: "partial",
  },
  {
    templateId: "distance-graph-meaning",
    facetId: "qualitative-graphs.core",
    extent: "partial",
  },
  {
    templateId: "distributive-expression-choice",
    facetId: "expression-properties.core",
    extent: "partial",
  },
  {
    templateId: "divide-fractions",
    facetId: "fraction-division.core",
    extent: "partial",
  },
  {
    templateId: "equal-tray-total",
    facetId: "multiplication-meaning.core",
    extent: "partial",
  },
  {
    templateId: "equation-solution-count",
    facetId: "linear-equations.core",
    extent: "partial",
  },
  {
    templateId: "equivalent-denominator",
    facetId: "fraction-equivalence.core",
    extent: "partial",
  },
  {
    templateId: "equivalent-numerator",
    facetId: "fraction-equivalence.core",
    extent: "partial",
  },
  {
    templateId: "exchange-base-ten",
    facetId: "hundreds-place-value.core",
    extent: "partial",
  },
  {
    templateId: "expanded-form-missing",
    facetId: "hundreds-place-value.core",
    extent: "partial",
  },
  {
    templateId: "factor-partner",
    facetId: "factors-multiples.core",
    extent: "partial",
  },
  {
    templateId: "first-cheaper-whole-input",
    facetId: "linear-models.core",
    extent: "partial",
  },
  {
    templateId: "fraction-distance-gap",
    facetId: "fraction-addition.core",
    extent: "partial",
  },
  {
    templateId: "fraction-equivalence-choice",
    facetId: "fraction-equivalence.core",
    extent: "partial",
  },
  {
    templateId: "fraction-group-count",
    facetId: "fraction-division.core",
    extent: "partial",
  },
  {
    templateId: "fraction-line-position",
    facetId: "fractions-number-line.core",
    extent: "partial",
  },
  {
    templateId: "fraction-model",
    facetId: "fraction-model.core",
    extent: "partial",
  },
  {
    templateId: "fraction-of-quantity",
    facetId: "fraction-multiplication.core",
    extent: "partial",
  },
  {
    templateId: "fraction-share-amount",
    facetId: "fraction-division.core",
    extent: "partial",
  },
  {
    templateId: "fraction-unit-count",
    facetId: "unit-fractions.core",
    extent: "partial",
  },
  {
    templateId: "fraction-whole-as-parts",
    facetId: "equivalent-fractions.core",
    extent: "partial",
  },
  {
    templateId: "fractional-ruler-length",
    facetId: "ruler-measurement.core",
    extent: "partial",
  },
  {
    templateId: "full-kits",
    facetId: "multistep-whole-stories.core",
    extent: "partial",
  },
  {
    templateId: "function-evaluation",
    facetId: "function-evaluation.core",
    extent: "partial",
  },
  {
    templateId: "geometric-sequence",
    facetId: "geometric-sequences.core",
    extent: "partial",
  },
  {
    templateId: "graph-equation-choice",
    facetId: "linear-models.core",
    extent: "partial",
  },
  {
    templateId: "graphed-line-slope",
    facetId: "slope.core",
    extent: "partial",
  },
  {
    templateId: "grouped-linear-equation",
    facetId: "linear-equations.core",
    extent: "partial",
  },
  {
    templateId: "hundreds-model",
    facetId: "hundreds-place-value.core",
    extent: "partial",
  },
  {
    templateId: "improper-fractional-part",
    facetId: "mixed-numbers.core",
    extent: "partial",
  },
  {
    templateId: "improper-whole-part",
    facetId: "mixed-numbers.core",
    extent: "partial",
  },
  {
    templateId: "integer-addition",
    facetId: "signed-addition.core",
    extent: "partial",
  },
  {
    templateId: "join-within-10",
    facetId: "addition-within-10.core",
    extent: "partial",
  },
  {
    templateId: "kit-leftovers",
    facetId: "multistep-whole-stories.core",
    extent: "partial",
  },
  {
    templateId: "like-fraction-difference",
    facetId: "like-fraction-addition.core",
    extent: "partial",
  },
  {
    templateId: "like-fraction-missing-part",
    facetId: "like-fraction-addition.core",
    extent: "partial",
  },
  {
    templateId: "line-slope",
    facetId: "slope.core",
    extent: "partial",
  },
  {
    templateId: "linear-equation",
    facetId: "linear-equations.core",
    extent: "partial",
  },
  {
    templateId: "linear-system-x",
    facetId: "linear-systems.core",
    extent: "partial",
  },
  {
    templateId: "linear-system-x",
    facetId: "linear-systems.HSA.REI.C.6",
    extent: "partial",
  },
  {
    templateId: "logarithm-integer",
    facetId: "logarithms.core",
    extent: "partial",
  },
  {
    templateId: "make-ten-remainder",
    facetId: "addition-within-20.core",
    extent: "partial",
  },
  {
    templateId: "mean-data",
    facetId: "statistics-mean.core",
    extent: "partial",
  },
  {
    templateId: "measure-whole-pieces",
    facetId: "division-meaning.core",
    extent: "partial",
  },
  {
    templateId: "metric-length-rename",
    facetId: "unit-conversion.core",
    extent: "partial",
  },
  {
    templateId: "metric-length-reverse",
    facetId: "measurement-conversions.core",
    extent: "partial",
  },
  {
    templateId: "missing-start-story",
    facetId: "addition-stories.core",
    extent: "partial",
  },
  {
    templateId: "mixed-fraction-difference",
    facetId: "mixed-numbers.core",
    extent: "partial",
  },
  {
    templateId: "mixed-length-total",
    facetId: "measurement-conversions.core",
    extent: "partial",
  },
  {
    templateId: "mixed-to-improper-numerator",
    facetId: "mixed-numbers.core",
    extent: "partial",
  },
  {
    templateId: "mixed-unit-border",
    facetId: "measurement-conversions.core",
    extent: "partial",
  },
  {
    templateId: "multiply-fractions",
    facetId: "fraction-multiplication.core",
    extent: "partial",
  },
  {
    templateId: "negative-coefficient-equation",
    facetId: "linear-equations.core",
    extent: "partial",
  },
  {
    templateId: "neighbor-product-change",
    facetId: "arithmetic-patterns.core",
    extent: "partial",
  },
  {
    templateId: "nested-bag-total",
    facetId: "operation-properties.core",
    extent: "partial",
  },
  {
    templateId: "number-bond-missing",
    facetId: "number-bonds.core",
    extent: "partial",
  },
  {
    templateId: "number-line-distance",
    facetId: "absolute-value.core",
    extent: "partial",
  },
  {
    templateId: "operation-order",
    facetId: "numerical-expressions.core",
    extent: "partial",
  },
  {
    templateId: "pairing-leftover",
    facetId: "odd-and-even.core",
    extent: "partial",
  },
  {
    templateId: "percent-of",
    facetId: "percentages.core",
    extent: "partial",
  },
  {
    templateId: "place-value-digit",
    facetId: "hundreds-place-value.core",
    extent: "partial",
  },
  {
    templateId: "polynomial-addition",
    facetId: "polynomial-arithmetic.core",
    extent: "partial",
  },
  {
    templateId: "polynomial-addition",
    facetId: "polynomial-arithmetic.HSA.APR.A.1",
    extent: "partial",
  },
  {
    templateId: "polynomial-multiplication",
    facetId: "polynomial-arithmetic.core",
    extent: "partial",
  },
  {
    templateId: "polynomial-multiplication",
    facetId: "polynomial-arithmetic.HSA.APR.A.1",
    extent: "partial",
  },
  {
    templateId: "polynomial-subtraction",
    facetId: "polynomial-arithmetic.core",
    extent: "partial",
  },
  {
    templateId: "polynomial-subtraction",
    facetId: "polynomial-arithmetic.HSA.APR.A.1",
    extent: "partial",
  },
  {
    templateId: "predict-linear-output",
    facetId: "linear-models.core",
    extent: "partial",
  },
  {
    templateId: "proportional-rule-choice",
    facetId: "proportional-relationships.core",
    extent: "partial",
  },
  {
    templateId: "purchase-change",
    facetId: "multi-operation-stories.core",
    extent: "partial",
  },
  {
    templateId: "quadratic-expanded-solutions",
    facetId: "quadratic-equations.core",
    extent: "partial",
  },
  {
    templateId: "quadratic-expanded-solutions",
    facetId: "quadratic-equations.HSA.REI.B.4",
    extent: "partial",
  },
  {
    templateId: "quadratic-factored-solutions",
    facetId: "quadratic-equations.core",
    extent: "partial",
  },
  {
    templateId: "quadratic-factored-solutions",
    facetId: "quadratic-equations.HSA.REI.B.4",
    extent: "partial",
  },
  {
    templateId: "quadratic-real-solution-count",
    facetId: "quadratic-formula.core",
    extent: "partial",
  },
  {
    templateId: "quadratic-real-solution-count",
    facetId: "quadratic-formula.HSA.REI.B.4",
    extent: "partial",
  },
  {
    templateId: "quadratic-vertex",
    facetId: "quadratic-minimum.core",
    extent: "partial",
  },
  {
    templateId: "quadratic-vertex",
    facetId: "quadratic-minimum.HSA.SSE.B.3",
    extent: "partial",
  },
  {
    templateId: "ratio-missing",
    facetId: "ratios.core",
    extent: "partial",
  },
  {
    templateId: "rational-coefficient-equation",
    facetId: "linear-equations.core",
    extent: "partial",
  },
  {
    templateId: "recover-linear-intercept",
    facetId: "linear-models.core",
    extent: "partial",
  },
  {
    templateId: "rectangle-area",
    facetId: "rectangle-area.core",
    extent: "partial",
  },
  {
    templateId: "rectangle-border-length",
    facetId: "perimeter.core",
    extent: "partial",
  },
  {
    templateId: "rectangle-existence-choice",
    facetId: "area-perimeter-models.core",
    extent: "partial",
  },
  {
    templateId: "rectangle-missing-area-side",
    facetId: "area-perimeter-models.core",
    extent: "partial",
  },
  {
    templateId: "rectangle-missing-border-side",
    facetId: "perimeter.core",
    extent: "partial",
  },
  {
    templateId: "rectangle-two-constraints-choice",
    facetId: "area-perimeter-models.core",
    extent: "partial",
  },
  {
    templateId: "relation-function-choice",
    facetId: "function-notation.core",
    extent: "partial",
  },
  {
    templateId: "relation-point-removal",
    facetId: "function-notation.core",
    extent: "partial",
  },
  {
    templateId: "same-area-border-choice",
    facetId: "area-perimeter-models.core",
    extent: "partial",
  },
  {
    templateId: "same-border-area-choice",
    facetId: "area-perimeter-models.core",
    extent: "partial",
  },
  {
    templateId: "seats-needed",
    facetId: "multistep-whole-stories.core",
    extent: "partial",
  },
  {
    templateId: "share-whole-items",
    facetId: "division-meaning.core",
    extent: "partial",
  },
  {
    templateId: "shared-plan-input",
    facetId: "linear-systems.core",
    extent: "partial",
  },
  {
    templateId: "shifted-ruler-length",
    facetId: "ruler-measurement.core",
    extent: "partial",
  },
  {
    templateId: "simple-probability",
    facetId: "probability.core",
    extent: "partial",
  },
  {
    templateId: "skip-count-missing",
    facetId: "skip-counting.core",
    extent: "partial",
  },
  {
    templateId: "small-array-total",
    facetId: "arrays.core",
    extent: "partial",
  },
  {
    templateId: "split-array-part",
    facetId: "operation-properties.core",
    extent: "partial",
  },
  {
    templateId: "substitute-linear-expression",
    facetId: "variable-expressions.core",
    extent: "partial",
  },
  {
    templateId: "subtract-through-ten",
    facetId: "subtraction-within-20.core",
    extent: "partial",
  },
  {
    templateId: "subtract-whole-tens",
    facetId: "ten-more-less.core",
    extent: "partial",
  },
  {
    templateId: "subtract-with-regrouping",
    facetId: "regroup-hundreds.core",
    extent: "partial",
  },
  {
    templateId: "subtract-within-20",
    facetId: "subtraction-within-20.core",
    extent: "partial",
  },
  {
    templateId: "take-away-within-10",
    facetId: "subtraction-within-10.core",
    extent: "partial",
  },
  {
    templateId: "teen-frame-compose",
    facetId: "teen-place-value.core",
    extent: "partial",
  },
  {
    templateId: "ten-frame-complement",
    facetId: "make-ten.core",
    extent: "partial",
  },
  {
    templateId: "ten-more-or-less",
    facetId: "ten-more-less.core",
    extent: "partial",
  },
  {
    templateId: "tens-contribution",
    facetId: "whole-multiplication.core",
    extent: "partial",
  },
  {
    templateId: "tens-ones-model",
    facetId: "tens-and-ones.core",
    extent: "partial",
  },
  {
    templateId: "three-addend-story",
    facetId: "three-addends.core",
    extent: "partial",
  },
  {
    templateId: "two-step-change",
    facetId: "two-step-stories.core",
    extent: "partial",
  },
  {
    templateId: "unequal-step-rate",
    facetId: "slope.core",
    extent: "partial",
  },
  {
    templateId: "unit-fraction-share",
    facetId: "unit-fraction-division.core",
    extent: "partial",
  },
  {
    templateId: "unit-piece-size",
    facetId: "unit-fractions.core",
    extent: "partial",
  },
  {
    templateId: "unit-price",
    facetId: "proportional-relationships.core",
    extent: "partial",
  },
  {
    templateId: "unknown-addend-story",
    facetId: "missing-addend.core",
    extent: "partial",
  },
  {
    templateId: "unknown-dividend",
    facetId: "missing-factor.core",
    extent: "partial",
  },
  {
    templateId: "unknown-group-size",
    facetId: "missing-factor.core",
    extent: "partial",
  },
  {
    templateId: "unlike-fraction-difference",
    facetId: "fraction-addition.core",
    extent: "partial",
  },
  {
    templateId: "whole-pack-ribbon-choice",
    facetId: "multistep-whole-stories.core",
    extent: "partial",
  },
  {
    templateId: "whole-times-fraction",
    facetId: "fraction-times-whole.core",
    extent: "partial",
  },
  {
    templateId: "whole-unit-groups",
    facetId: "unit-fraction-division.core",
    extent: "partial",
  },
  {
    templateId: "zero-one-groups",
    facetId: "multiplication-meaning.core",
    extent: "partial",
  },
];
