import type { FacetMapping } from "./coverage";
export const completingSquareFacetMappings: readonly FacetMapping[] = [
  {
    templateId: "complete-square-term",
    facetId: "complete-square.missing-square-constant",
    extent: "partial",
  },
  {
    templateId: "complete-square-monic",
    facetId: "complete-square.monic-square-rewrite",
    extent: "partial",
  },
  {
    templateId: "complete-square-nonmonic",
    facetId: "complete-square.nonmonic-square-rewrite",
    extent: "partial",
  },
];
