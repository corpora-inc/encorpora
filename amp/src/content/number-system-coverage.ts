import type { FacetMapping } from "./coverage";
export const numberSystemFacetMappings: readonly FacetMapping[] = [
  ["greatest-common-factor", "gcf-lcm.greatest-common-factor"],
  ["least-common-multiple", "gcf-lcm.least-common-multiple"],
  ["gcf-factor-sum", "gcf-lcm.distributive-gcf"],
  ["long-division-quotient", "integer-division.standard-algorithm"],
  ["division-remainder-story", "integer-division.remainder-meaning"],
  ["signed-quantity", "signed-numbers.opposite-quantities"],
  ["opposite-on-line", "signed-numbers.opposites-on-line"],
  ["signed-story", "rational-stories.signed-decimal-stories"],
  ["signed-jumps", "rational-stories.signed-decimal-stories"],
].map(([templateId, facetId]) => ({
  templateId: templateId!,
  facetId: facetId!,
  extent: "partial",
}));
