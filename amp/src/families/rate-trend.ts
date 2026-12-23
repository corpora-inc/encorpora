import {
  rateTrendFacetMappings,
  rateTrendLessons,
  rateTrendMethods,
  rateTrendPrinciples,
} from "../content/rate-trend-lessons";
import {
  rateTrendGenerate,
  rateTrendTemplates,
} from "../math/rate-trend-practice";
import type { ContentFamily } from "./registry/types";

/** Direction of a quantity and trend of its signed rate, from a graph or a
 * sinusoidal model: increasing or decreasing, at an increasing or decreasing
 * rate. */
export const family = {
  id: "rate-trend",
  practice: {
    templates: rateTrendTemplates,
    generate: rateTrendGenerate,
    preserveAlgebra: true,
  },
  lessons: rateTrendLessons,
  methods: rateTrendMethods,
  principles: rateTrendPrinciples,
  facetMappings: rateTrendFacetMappings,
  archetypeLinks: {
    "rate-trend-intervals": ["function.concavity", "trig.sinusoid-model"],
  },
} satisfies ContentFamily;
