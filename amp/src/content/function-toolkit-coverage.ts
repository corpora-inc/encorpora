import type { FacetMapping } from "./coverage";
export const functionToolkitFacetMappings: readonly FacetMapping[] = [
  ["piecewise-evaluate", "piecewise-functions.evaluate"],
  ["piecewise-reading", "piecewise-functions.read-and-rewrite"],
  ["transform-equation", "function-transformations.equations"],
  ["transform-point", "function-transformations.points-and-symmetry"],
  ["composition-value", "function-composition.evaluate"],
  ["composition-expression", "function-composition.expressions"],
  ["inverse-value", "inverse-functions.values"],
  ["inverse-expression", "inverse-functions.find-and-restrict"],
  ["compare-representations", "cross-representation-comparison.features"],
].map(([templateId, facetId]) => ({
  templateId: templateId!,
  facetId: facetId!,
  extent: "partial",
}));
