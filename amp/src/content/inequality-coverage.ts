import type { FacetMapping } from "./coverage";

/** Task associations describe assessed response types; publication and review need separate evidence. */
export const inequalityFacetMappings: readonly FacetMapping[] = [
  {
    templateId: "affine-linear-inequality",
    facetId: "linear-inequalities.affine-solution-set",
    extent: "partial",
  },
  {
    templateId: "grouped-linear-inequality",
    facetId: "linear-inequalities.grouped-solution-set",
    extent: "partial",
  },
  {
    templateId: "cancelled-linear-inequality",
    facetId: "linear-inequalities.cancellation-solution-set",
    extent: "partial",
  },
];
