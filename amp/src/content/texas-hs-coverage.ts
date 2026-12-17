import type { FacetMapping } from "./coverage";

const partial = (templateId: string, skill: string): FacetMapping => ({
  templateId,
  facetId: `${skill}.core`,
  extent: "partial",
});

/** Texas high-school requirement gaps. */
export const texasHsFacetMappings: readonly FacetMapping[] = [
  partial("line-equation-forms", "linear-equation-modeling"),
  partial("line-relationship-equations", "linear-equation-modeling"),
  partial("system-equation-choice", "systems-modeling"),
  partial("graph-estimate-system-solution", "linear-systems"),
  partial("exponential-domain-range", "exponential-models"),
  partial("absolute-value-equation-formulate", "absolute-value-equations"),
  partial("rational-equation-formulate", "rational-equations"),
  partial("rational-exponent-equation", "rational-exponents"),
  partial("transformation-composition-image", "rigid-motions"),
  partial("counterexample-choice", "geometric-proof"),
  partial("spherical-geometry-compare", "geometric-definitions"),
  partial("regular-polygon-area", "geometric-modeling"),
  partial("curved-solid-surface-area", "geometric-modeling"),
  partial("area-probability", "conditional-probability"),
  partial("composition-order-choice", "function-composition"),
  partial("one-sided-behavior-choice", "rational-function-behavior"),
  partial("parametric-rectangular-convert", "parametric-models"),
  partial("angular-velocity-problem", "radians-unit-circle"),
  partial("reference-angle-standard-position", "radians-unit-circle"),
  partial("bearing-trig-problem", "right-triangle-trigonometry"),
  partial("sigma-notation-represent", "sequence-sums"),
  partial("infinite-geometric-sum", "sequence-sums"),
  partial("polynomial-inequality-solve", "polynomial-zeros"),
  partial("rational-inequality-solve", "rational-expressions"),
];
