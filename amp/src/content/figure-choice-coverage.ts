import type { FacetMapping } from "./coverage";

/** Figure-choice responses: the learner chooses one of several drawn graphs
 * or number lines. */
export const figureChoiceFacetMappings: readonly FacetMapping[] = [
  {
    templateId: "graph-of-linear-rule",
    facetId: "linear-models.core",
    extent: "partial",
  },
  {
    templateId: "graph-of-proportional-rate",
    facetId: "proportional-relationships.core",
    extent: "partial",
  },
  {
    templateId: "graph-of-inequality-number-line",
    facetId: "linear-inequalities.core",
    extent: "partial",
  },
  {
    templateId: "graph-of-quadratic-or-exponential",
    facetId: "function-transformations.core",
    extent: "partial",
  },
];
