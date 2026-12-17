import type { FacetMapping } from "./coverage";
export const ratioRateFacetMappings: readonly FacetMapping[] = [
  ["unit-rate", "unit-rates.whole-quantity-unit-rates"],
  ["better-buy", "unit-rates.unit-price-comparison"],
  ["ratio-table-missing", "ratio-tables.missing-table-value"],
  ["double-number-line-missing", "ratio-tables.double-number-line-value"],
  ["fraction-unit-rate", "rational-unit-rates.fraction-quotient-rates"],
  ["story-operation-choice", "multiplicative-stories.operation-model"],
  ["multiplication-division-story", "multiplicative-stories.story-solution"],
].map(([templateId, facetId]) => ({
  templateId: templateId!,
  facetId: facetId!,
  extent: "partial",
}));
