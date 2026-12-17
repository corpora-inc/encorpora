import type { FacetMapping } from "./coverage";
export const twoVariableFacetMappings: readonly FacetMapping[] = [
  ["system-model-value", "systems-modeling.two-unknowns"],
  ["constraint-feasible", "systems-modeling.feasible-combination"],
  ["half-plane-inequality", "inequality-regions.read-region"],
  ["inequality-solution-point", "inequality-regions.test-point"],
  ["literal-equation-solve", "symbolic-linear-constraints.letter-coefficients"],
  ["parameter-solution-count", "symbolic-linear-constraints.exceptional-cases"],
  ["equation-step-property", "equation-reasoning.justify-steps"],
  ["elimination-equivalent", "elimination-proof.sum-keeps-solutions"],
].map(([templateId, facetId]) => ({
  templateId: templateId!,
  facetId: facetId!,
  extent: "partial",
}));
