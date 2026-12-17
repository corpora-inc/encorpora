import type { FacetMapping } from "./coverage";

const scope = (templateIds: string[], facetId: string) =>
  templateIds.map((templateId) => ({
    templateId,
    facetId,
    extent: "partial" as const,
  }));
export const partWholeFacetMappings: readonly FacetMapping[] = [
  ...scope(
    ["find-equal-shares", "name-equal-share", "larger-share"],
    "halves-and-quarters.equal-share-recognition",
  ),
  ...scope(
    ["find-equal-thirds", "name-share", "same-share-different-shape"],
    "thirds-and-partitions.equal-share-naming",
  ),
  ...scope(
    ["equal-area-fraction", "equal-area-part-size"],
    "partition-area.equal-area-unit-fraction",
  ),
  ...scope(
    ["compare-like-denominators", "compare-like-numerators"],
    "compare-fractions.same-whole-comparison",
  ),
  ...scope(
    ["compare-unlike-fractions"],
    "fraction-comparison.unlike-fraction-comparison",
  ),
];
