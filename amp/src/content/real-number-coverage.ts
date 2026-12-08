import type { FacetMapping } from "./coverage";
export const realNumberFacetMappings: readonly FacetMapping[] = [
  ["classify-real-number", "irrational-numbers.classify-forms"],
  ["repeating-decimal-to-fraction", "irrational-numbers.repeating-to-fraction"],
  ["root-between-integers", "approximate-roots.integer-bounds"],
  ["root-nearest-tenth", "approximate-roots.nearest-tenth"],
  ["compare-irrational-values", "approximate-roots.compare-forms"],
  ["solve-square-cube-equation", "approximate-roots.root-equations"],
  ["scientific-to-standard", "scientific-notation.standard-form"],
  ["standard-to-scientific", "scientific-notation.standard-form"],
  ["scientific-times-larger", "scientific-notation.compare-magnitude"],
  ["scientific-operations", "scientific-notation.operations"],
  ["choose-unit-size", "scientific-notation.standard-form"],
].map(([templateId, facetId]) => ({
  templateId: templateId!,
  facetId: facetId!,
  extent: "partial",
}));
