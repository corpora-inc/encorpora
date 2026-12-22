import type { ContentFamily } from "./registry/types";
import {
  generateTotalEquationMeaning,
  totalEquationMeaningTemplates,
} from "../math/total-equation-meaning-practice";
import {
  totalEquationMeaningContent,
  totalEquationMeaningFacetMappings,
} from "../content/total-equation-meaning-lessons";

/** What each part of a two-letter total equation stands for. */
export const family = {
  id: "total-equation-meaning",
  practice: {
    templates: totalEquationMeaningTemplates,
    generate: generateTotalEquationMeaning,
    preserveAlgebra: true,
  },
  ...totalEquationMeaningContent,
  facetMappings: totalEquationMeaningFacetMappings,
  archetypeLinks: {
    "total-equation-meaning": ["line.constraint", "linear.meaning"],
  },
} satisfies ContentFamily;
