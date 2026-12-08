import type { FacetMapping } from "./coverage";
export const transformationFacetMappings: readonly FacetMapping[] = [
  ["coordinate-side-length", "coordinate-polygons.aligned-side-lengths"],
  [
    "coordinate-rectangle-measure",
    "coordinate-polygons.rectangle-perimeter-area",
  ],
  ["coordinate-distance", "coordinate-distance.pythagorean-distance"],
  ["coordinate-distance-exact", "coordinate-distance.pythagorean-distance"],
  ["transformation-image", "rigid-motions.coordinate-images"],
  ["identify-rigid-motion", "rigid-motions.identify-motion"],
  ["dilation-image", "dilations-similarity.origin-dilations"],
  ["dilation-scale-factor", "dilations-similarity.origin-dilations"],
  ["similar-triangles-side", "dilations-similarity.similar-triangle-sides"],
  ["scale-drawing", "scale-drawings.lengths-and-areas"],
].map(([templateId, facetId]) => ({
  templateId: templateId!,
  facetId: facetId!,
  extent: "partial",
}));
