import type { FacetMapping } from "./coverage";
export const absoluteValueFacetMappings: readonly FacetMapping[] = [
  {
    templateId: "absolute-value-direct-equation",
    facetId: "absolute-value-equations.direct-solution-set",
    extent: "partial",
  },
  {
    templateId: "absolute-value-affine-equation",
    facetId: "absolute-value-equations.affine-solution-set",
    extent: "partial",
  },
  {
    templateId: "absolute-value-transformed-equation",
    facetId: "absolute-value-equations.transformed-solution-set",
    extent: "partial",
  },
];
