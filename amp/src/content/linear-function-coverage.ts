import type { FacetMapping } from "./coverage";
export const linearFunctionFacetMappings: readonly FacetMapping[] = [
  ["graph-domain-range", "function-domain-range.graph-domain-range"],
  ["context-domain-range", "function-domain-range.contextual-domain"],
  ["function-relation-test", "function-domain-range.function-definition"],
  ["average-rate-formula", "average-rate-change.from-formula"],
  ["average-rate-display", "average-rate-change.from-graph-table"],
  ["linear-model-value", "linear-equation-modeling.solve-model"],
  ["linear-model-equation", "linear-equation-modeling.choose-model"],
  ["linear-initial-value-meaning", "linear-models.initial-value-in-context"],
  ["formula-isolate", "formula-rearrangement.isolate-variable"],
  ["formula-value", "formula-rearrangement.rearrange-and-substitute"],
  ["solution-point-choice", "graph-solution-sets.point-on-graph"],
  ["solution-coordinate", "graph-solution-sets.missing-coordinate"],
].map(([templateId, facetId]) => ({
  templateId: templateId!,
  facetId: facetId!,
  extent: "partial",
}));
