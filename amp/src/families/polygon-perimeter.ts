import type { ContentFamily } from "./registry/types";
import {
  generatePolygonPerimeter,
  polygonPerimeterTemplates,
} from "../math/polygon-perimeter-practice";
import {
  polygonPerimeterFacetMappings,
  polygonPerimeterLessons,
  polygonPerimeterMethods,
  polygonPerimeterPrinciples,
} from "../content/polygon-perimeter-lessons";

/** Add around any polygon, or find the one side that is missing. */
export const family = {
  id: "polygon-perimeter",
  practice: {
    templates: polygonPerimeterTemplates,
    generate: generatePolygonPerimeter,
    preserveAlgebra: true,
  },
  lessons: polygonPerimeterLessons,
  methods: polygonPerimeterMethods,
  principles: polygonPerimeterPrinciples,
  facetMappings: polygonPerimeterFacetMappings,
  archetypeLinks: { "polygon-perimeter": ["measure.area"] },
} satisfies ContentFamily;
