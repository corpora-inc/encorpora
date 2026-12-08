import type { FacetMapping } from "./coverage";
export const angleTriangleFacetMappings: readonly FacetMapping[] = [
  ["angle-pair-measure", "angle-relationships.known-angle-pairs"],
  ["angle-equation", "angle-relationships.angle-equations"],
  ["triangle-angle-sum", "triangle-angle-theorems.triangle-sum"],
  ["triangle-exterior-angle", "triangle-angle-theorems.exterior-angle"],
  ["parallel-lines-angle", "triangle-angle-theorems.parallel-transversal"],
  ["triangle-side-test", "triangle-construction.side-lengths"],
  ["triangle-third-side", "triangle-construction.third-side-range"],
  ["triangle-conditions", "triangle-construction.determining-conditions"],
  ["cross-section-shape", "solid-cross-sections.prism-pyramid-sections"],
  ["cross-section-area", "solid-cross-sections.section-areas"],
].map(([templateId, facetId]) => ({
  templateId: templateId!,
  facetId: facetId!,
  extent: "partial",
}));
