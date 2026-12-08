import type { FacetMapping } from "./coverage";
export const combinatoricsFacetMappings: readonly FacetMapping[] = [
  ["counting-principle", "compound-probability.multiplication-principle"],
  ["permutation-count", "permutations-combinations.ordered-selections"],
  ["combination-count", "permutations-combinations.unordered-selections"],
  [
    "combination-probability",
    "permutations-combinations.selection-probability",
  ],
  ["independent-events-probability", "independent-events.equally-likely-pairs"],
  ["expected-value", "expected-value.equally-likely-payoffs"],
].map(([templateId, facetId]) => ({
  templateId: templateId!,
  facetId: facetId!,
  extent: "partial",
}));
