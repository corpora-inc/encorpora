import type { FacetMapping } from "./coverage";
export const patternFunctionFacetMappings: readonly FacetMapping[] = [
  ["rule-pattern-term", "rule-patterns.number-rule-terms"],
  ["rule-pattern-feature", "rule-patterns.rule-features"],
  ["related-patterns-relationship", "related-patterns.paired-terms"],
  [
    "dependent-variable-equation",
    "dependent-variables.equation-from-table-graph",
  ],
  ["dependent-variable-value", "dependent-variables.use-equation"],
  ["compare-function-rates", "compare-functions.rate-and-initial-value"],
  ["linear-function-choice", "compare-functions.linear-or-nonlinear"],
].map(([templateId, facetId]) => ({
  templateId: templateId!,
  facetId: facetId!,
  extent: "partial",
}));
