import type { FacetMapping } from "./coverage";

const scope = (templateIds: string[], facetId: string) =>
  templateIds.map((templateId) => ({
    templateId,
    facetId,
    extent: "partial" as const,
  }));
export const attributeFacetMappings: readonly FacetMapping[] = [
  ...scope(
    ["compare-lengths", "compare-weights", "compare-capacity"],
    "compare-attributes.length-weight-capacity-comparison",
  ),
  ...scope(
    ["measure-with-units", "correct-unit-measure", "order-lengths"],
    "measure-equal-units.unit-iteration",
  ),
  ...scope(
    ["read-liquid-volume", "balance-mass", "mass-volume-story"],
    "mass-volume.grams-liters-reading-and-stories",
  ),
];
