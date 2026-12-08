import type { FacetMapping } from "./coverage";
const figureAndChoiceMappings: readonly FacetMapping[] = [
  ["name-polygon", "polygon-properties.polygon-names"],
  ["polygon-with-angles", "polygon-properties.polygon-names"],
  ["solid-parts", "polygon-properties.solid-parts"],
  ["classify-quadrilateral", "quadrilateral-categories.classify"],
  ["find-quadrilateral", "quadrilateral-categories.classify"],
  ["quadrilateral-names", "shape-hierarchy.every-name"],
  ["hierarchy-statement", "shape-hierarchy.inclusion"],
  ["inherited-property", "shape-hierarchy.inclusion"],
].map(([templateId, facetId]) => ({
  templateId: templateId!,
  facetId: facetId!,
  extent: "partial",
}));

export const polygonFacetMappings: readonly FacetMapping[] = [
  ...figureAndChoiceMappings,
  {
    templateId: "quadrilateral-hierarchy-multiselect",
    facetId: "shape-hierarchy.inclusion",
    extent: "partial",
  },
];
