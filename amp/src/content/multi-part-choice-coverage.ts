import type { FacetMapping } from "./coverage";

/** Multi-part choice responses: one option per blank, row or slot. */
export const multiPartChoiceFacetMappings: readonly FacetMapping[] = [
  {
    templateId: "inline-linear-features",
    facetId: "linear-models.core",
    extent: "partial",
  },
  {
    templateId: "proportional-match-table",
    facetId: "proportional-relationships.core",
    extent: "partial",
  },
  {
    templateId: "label-expression-parts",
    facetId: "variable-expressions.core",
    extent: "partial",
  },
];
