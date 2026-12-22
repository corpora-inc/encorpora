import type { ContentFamily } from "./registry/types";
import {
  generateTriangleSideAngleOrder,
  triangleSideAngleOrderTemplates,
} from "../math/triangle-side-angle-order-practice";
import {
  triangleSideAngleOrderContent,
  triangleSideAngleOrderFacetMappings,
} from "../content/triangle-side-angle-order-lessons";

/** Sides in order from angles, or angles from sides (single-choice-v1). */
export const family = {
  id: "triangle-side-angle-order",
  practice: {
    templates: triangleSideAngleOrderTemplates,
    generate: generateTriangleSideAngleOrder,
    preserveAlgebra: true,
  },
  ...triangleSideAngleOrderContent,
  facetMappings: triangleSideAngleOrderFacetMappings,
  archetypeLinks: {
    "triangle-side-angle-order": ["triangle.side-angle-order"],
  },
} satisfies ContentFamily;
