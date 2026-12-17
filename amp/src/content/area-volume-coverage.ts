import type { FacetMapping } from "./coverage";
export const areaVolumeFacetMappings: readonly FacetMapping[] = [
  ["polygon-show-the-pieces", "triangle-area.core"],
  ["polygon-which-expression", "triangle-area.core"],
  ["count-then-size-then-check", "fractional-prism-volume.core"],
  ["triangle-area-base-height", "triangle-area.base-height-triangles"],
  ["polygon-area-decompose", "triangle-area.polygon-decomposition"],
  ["net-surface-area", "surface-area.prism-pyramid-nets"],
  [
    "unit-fraction-cube-packing",
    "fractional-prism-volume.unit-fraction-packing",
  ],
  ["fraction-edge-volume", "fractional-prism-volume.fraction-edge-formula"],
  ["composite-area", "composite-measurement.composite-polygon-area"],
  [
    "composite-face-prism-volume",
    "composite-measurement.composite-prism-volume",
  ],
  [
    "composite-face-prism-surface-area",
    "composite-measurement.composite-prism-surface-area",
  ],
  ["cylinder-volume", "curved-solid-volume.cylinder-volume"],
  ["cone-sphere-volume", "curved-solid-volume.cone-sphere-volume"],
].map(([templateId, facetId]) => ({
  templateId: templateId!,
  facetId: facetId!,
  extent: "partial",
}));
