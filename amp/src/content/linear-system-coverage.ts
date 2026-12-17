import type { FacetMapping } from "./coverage";

export const linearSystemFacetMappings: readonly FacetMapping[] = [
  {
    templateId: "linear-system-pair",
    facetId: "linear-systems.ordered-pair-solutions",
    extent: "partial",
  },
  {
    templateId: "linear-system-solution-count",
    facetId: "linear-systems.solution-count",
    extent: "partial",
  },
];
