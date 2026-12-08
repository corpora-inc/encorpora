import type { FacetMapping } from "./coverage";
export const descriptiveStatisticsFacetMappings: readonly FacetMapping[] = [
  {
    templateId: "median-data",
    facetId: "signed-data-summaries.finite-median",
    extent: "partial",
  },
  {
    templateId: "range-data",
    facetId: "signed-data-summaries.finite-range",
    extent: "partial",
  },
  {
    templateId: "interquartile-range-data",
    facetId: "signed-data-summaries.median-halves-iqr",
    extent: "partial",
  },
];
