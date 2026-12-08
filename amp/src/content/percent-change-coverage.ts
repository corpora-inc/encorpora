import type { FacetMapping } from "./coverage";
export const percentChangeFacetMappings: readonly FacetMapping[] = [
  {
    templateId: "successive-percent-change",
    facetId: "percent-change.successive-changes",
    extent: "partial",
  },
  {
    templateId: "percent-change-rate",
    facetId: "percent-change.relative-change",
    extent: "partial",
  },
  {
    templateId: "percent-change-final",
    facetId: "percent-change.changed-quantity",
    extent: "partial",
  },
  {
    templateId: "percent-change-original",
    facetId: "percent-change.original-quantity",
    extent: "partial",
  },
];
