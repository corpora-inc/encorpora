import type { FacetMapping } from "./coverage";
export const satGeometryDataFacetMappings: readonly FacetMapping[] = [
  {
    templateId: "trig-context-triangle",
    facetId: "right-triangle-trigonometry.core",
    extent: "partial",
  },
  {
    templateId: "midpoint-endpoint",
    facetId: "coordinate-distance.core",
    extent: "partial",
  },
  {
    templateId: "space-diagonal",
    facetId: "pythagorean-theorem.core",
    extent: "partial",
  },
  {
    templateId: "circle-segment-lengths",
    facetId: "circle-theorems.core",
    extent: "partial",
  },
  {
    templateId: "frequency-table-center",
    facetId: "mean-median.core",
    extent: "partial",
  },
  {
    templateId: "independence-test",
    facetId: "independent-events.core",
    extent: "partial",
  },
];
