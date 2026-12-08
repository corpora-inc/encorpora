import type { FacetMapping } from "./coverage";
export const powerFacetMappings: readonly FacetMapping[] = [
  "integer-power",
  "power-missing-exponent",
  "power-repeated-product",
  "power-compare",
  "power-order-trap",
  "power-doubling-story",
].map((templateId) => ({
  templateId,
  facetId: "integer-powers.whole-number-powers",
  extent: "partial",
}));
