import type { FacetMapping } from "./coverage";
export const quadraticStructureFacetMappings: readonly FacetMapping[] = [
  ["parabola-vertex", "quadratic-graphs.vertex"],
  ["parabola-axis", "quadratic-graphs.axis-of-symmetry"],
  ["parabola-shift", "quadratic-graphs.translations"],
  ["binomial-area-product", "expression-structure.binomial-products"],
  ["structure-meaning", "expression-structure.interpret-parts"],
  ["structure-rewrite", "expression-structure.rewrite-by-structure"],
  ["zeros-from-factors", "polynomial-zeros.factors-and-zeros"],
  ["zero-multiplicity", "polynomial-zeros.multiplicity"],
  ["remainder-theorem", "polynomial-division.remainder-theorem"],
  ["polynomial-quotient", "polynomial-division.divide-by-linear"],
].map(([templateId, facetId]) => ({
  templateId: templateId!,
  facetId: facetId!,
  extent: "partial",
}));
