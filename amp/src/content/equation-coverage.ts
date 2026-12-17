import type { FacetMapping } from "./coverage";
export const equationFacetMappings: readonly FacetMapping[] = [
  ["one-step-equation", "one-step-equations.inverse-operation"],
  ["one-step-equation-story", "one-step-equations.story-equation"],
  ["balance-one-step", "one-step-equations.balance-model"],
  ["two-step-equation", "two-step-equations.symbolic-solve"],
  ["two-step-word-problem", "two-step-equations.story-solve"],
  ["two-step-equation-model", "two-step-equations.story-equation"],
  ["balance-two-step", "two-step-equations.balance-model"],
  ["inequality-context-bound", "simple-inequalities.context-inequality"],
  ["inequality-from-number-line", "simple-inequalities.graph-reading"],
  ["inequality-number-line-choice", "simple-inequalities.graph-choice"],
  ["inequality-solution-set", "simple-inequalities.solution-recognition"],
].map(([templateId, facetId]) => ({
  templateId: templateId!,
  facetId: facetId!,
  extent: "partial",
}));
