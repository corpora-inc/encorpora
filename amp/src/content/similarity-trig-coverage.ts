import type { FacetMapping } from "./coverage";
export const similarityTrigFacetMappings: readonly FacetMapping[] = [
  ["dilation-measure", "dilation-properties.lengths-centers-invariants"],
  ["similar-triangle-side", "similarity-proofs.missing-side"],
  ["special-right-triangle", "special-right-triangles.side-ratios"],
  ["trig-ratio", "right-triangle-trigonometry.exact-ratios"],
  ["complementary-trig", "complementary-trigonometry.cofunctions"],
].map(([templateId, facetId]) => ({
  templateId: templateId!,
  facetId: facetId!,
  extent: "partial",
}));
