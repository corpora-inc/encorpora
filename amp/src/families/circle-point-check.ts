import type { ContentFamily } from "./registry/types";
import {
  circlePointCheckTemplates,
  generateCirclePointCheck,
} from "../math/circle-point-check-practice";
import {
  circlePointCheckContent,
  circlePointCheckFacetMappings,
} from "../content/circle-point-check-lessons";

/** Whether a point is on a circle, from two distances (single-choice-v1). */
export const family = {
  id: "circle-point-check",
  practice: {
    templates: circlePointCheckTemplates,
    generate: generateCirclePointCheck,
    preserveAlgebra: true,
  },
  ...circlePointCheckContent,
  facetMappings: circlePointCheckFacetMappings,
  archetypeLinks: {
    "circle-point-check": ["circle.coordinate", "coordinate.distance-midpoint"],
  },
} satisfies ContentFamily;
