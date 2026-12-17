import type { FacetMapping } from "./coverage";

/** Graphing responses: the learner places points on a coordinate grid. */
export const pointPlotFacetMappings: readonly FacetMapping[] = [
  {
    templateId: "plot-points",
    facetId: "coordinate-four-quadrants.core",
    extent: "partial",
  },
  {
    templateId: "graph-linear-equation",
    facetId: "slope.core",
    extent: "partial",
  },
  {
    templateId: "place-transformed-image",
    facetId: "rigid-motions.coordinate-images",
    extent: "partial",
  },
  {
    templateId: "graph-quadratic-points",
    facetId: "quadratic-graphs.HSF.IF.C.7",
    extent: "partial",
  },
  {
    templateId: "graph-absolute-value-points",
    facetId: "piecewise-functions.HSF.IF.C.7",
    extent: "partial",
  },
  {
    templateId: "graph-exponential-points",
    facetId: "exponential-models.core",
    extent: "partial",
  },
  {
    templateId: "graph-sqrt-points",
    facetId: "function-transformations.core",
    extent: "partial",
  },
];
