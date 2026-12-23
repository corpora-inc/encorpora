import {
  trigInequalityFacetMappings,
  trigInequalityLessons,
  trigInequalityMethods,
  trigInequalityPrinciples,
} from "../content/trig-inequality-lessons";
import {
  trigInequalityGenerate,
  trigInequalityTemplates,
} from "../math/trig-inequality-practice";
import type { ContentFamily } from "./registry/types";

/** Sine and cosine inequalities on one turn: one condition, two conditions
 * joined by "and", and a periodic model above or below a level. */
export const family = {
  id: "trig-inequality",
  practice: {
    templates: trigInequalityTemplates,
    generate: trigInequalityGenerate,
    preserveAlgebra: true,
  },
  lessons: trigInequalityLessons,
  methods: trigInequalityMethods,
  principles: trigInequalityPrinciples,
  facetMappings: trigInequalityFacetMappings,
  archetypeLinks: {
    "trig-inequality-intervals": ["trig.equation", "circle.unit-trig"],
  },
} satisfies ContentFamily;
