import type { ContentFamily } from "./registry/types";
import {
  generateTrendLineEquation,
  trendLineEquationTemplates,
} from "../math/trend-line-equation-practice";
import {
  trendLineEquationFacetMappings,
  trendLineEquationLessons,
  trendLineEquationMethods,
  trendLineEquationPrinciples,
} from "../content/trend-line-equation-lessons";

/** From a drawn trend line to its equation or its slope. */
export const family = {
  id: "trend-line-equation",
  practice: {
    templates: trendLineEquationTemplates,
    generate: generateTrendLineEquation,
    preserveAlgebra: true,
  },
  lessons: trendLineEquationLessons,
  methods: trendLineEquationMethods,
  principles: trendLineEquationPrinciples,
  facetMappings: trendLineEquationFacetMappings,
  archetypeLinks: { "trend-line-equation": ["bivariate.linear-fit"] },
} satisfies ContentFamily;
