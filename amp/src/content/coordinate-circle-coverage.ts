import type { FacetMapping } from "./coverage";
export const coordinateCircleFacetMappings: readonly FacetMapping[] = [
  ["circle-equation", "circle-equations.center-radius"],
  ["coordinate-polygon", "coordinate-measurement.perimeter-area"],
  ["segment-partition", "segment-division.internal-ratio"],
  ["perpendicular-slopes", "slope-proofs.parallel-perpendicular"],
  ["circle-angles", "circle-theorems.inscribed-tangent"],
].map(([templateId, facetId]) => ({
  templateId: templateId!,
  facetId: facetId!,
  extent: "partial",
}));
