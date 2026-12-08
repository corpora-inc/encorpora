import type { FacetMapping } from "./coverage";
export const factoringFacetMappings: readonly FacetMapping[] = [
  {
    templateId: "greatest-monomial-factor",
    facetId: "factor-quadratics.monomial-gcf",
    extent: "partial",
  },
  {
    templateId: "monic-quadratic-factorization",
    facetId: "factor-quadratics.monic-integer-factors",
    extent: "partial",
  },
  {
    templateId: "nonmonic-quadratic-factorization",
    facetId: "factor-quadratics.nonmonic-integer-factors",
    extent: "partial",
  },
];
