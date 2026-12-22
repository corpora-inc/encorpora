import type { ContentFamily } from "./registry/types";
import {
  generateMatchCoefficients,
  matchCoefficientsTemplates,
} from "../math/match-coefficients-practice";
import {
  matchCoefficientsContent,
  matchCoefficientsFacetMappings,
} from "../content/match-coefficients-lessons";

/** An unknown number found by matching two equal expressions. */
export const family = {
  id: "match-coefficients",
  practice: {
    templates: matchCoefficientsTemplates,
    generate: generateMatchCoefficients,
    preserveAlgebra: true,
  },
  ...matchCoefficientsContent,
  facetMappings: matchCoefficientsFacetMappings,
  archetypeLinks: {
    "match-coefficients": ["expression.coefficient-match"],
  },
} satisfies ContentFamily;
