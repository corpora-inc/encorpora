import type { ContentFamily } from "./registry/types";
import {
  generateCurvePointMeaning,
  curvePointMeaningTemplates,
} from "../math/curve-point-meaning-practice";
import {
  curvePointMeaningContent,
  curvePointMeaningFacetMappings,
} from "../content/curve-point-meaning-lessons";

/** What a point or a crossing on a curved graph means in its story. */
export const family = {
  id: "curve-point-meaning",
  practice: {
    templates: curvePointMeaningTemplates,
    generate: generateCurvePointMeaning,
    preserveAlgebra: true,
  },
  ...curvePointMeaningContent,
  facetMappings: curvePointMeaningFacetMappings,
  archetypeLinks: {
    "curve-point-meaning": ["function.graph-context"],
  },
} satisfies ContentFamily;
