import type { FacetMapping } from "./coverage";

/** Exact task-domain associations; review and publication require separate artifact evidence. */
export const rightTriangleFacetMappings: readonly FacetMapping[] = [
  {
    templateId: "right-triangle",
    facetId: "pythagorean-theorem.integer-hypotenuse",
    extent: "complete",
  },
  {
    templateId: "right-triangle-missing-leg",
    facetId: "pythagorean-theorem.integer-missing-leg",
    extent: "complete",
  },
  {
    templateId: "pythagorean-converse",
    facetId: "pythagorean-theorem.integer-converse",
    extent: "complete",
  },
];
