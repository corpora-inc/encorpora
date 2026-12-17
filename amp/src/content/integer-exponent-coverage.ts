import type { FacetMapping } from "./coverage";
export const integerExponentFacetMappings: readonly FacetMapping[] = [
  {
    templateId: "negative-integer-power",
    facetId: "exponent-laws.negative-rational-powers",
    extent: "partial",
  },
  {
    templateId: "product-of-powers-exponent",
    facetId: "exponent-laws.same-base-product",
    extent: "partial",
  },
  {
    templateId: "quotient-of-powers-exponent",
    facetId: "exponent-laws.same-base-quotient",
    extent: "partial",
  },
  {
    templateId: "power-of-power-exponent",
    facetId: "exponent-laws.nested-integer-powers",
    extent: "partial",
  },
];
