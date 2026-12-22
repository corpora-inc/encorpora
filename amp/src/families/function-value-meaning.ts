import type { ContentFamily } from "./registry/types";
import {
  generateFunctionValueMeaning,
  functionValueMeaningTemplates,
} from "../math/function-value-meaning-practice";
import {
  functionValueMeaningContent,
  functionValueMeaningFacetMappings,
} from "../content/function-value-meaning-lessons";

/** A statement about one input and its output, said in its story. */
export const family = {
  id: "function-value-meaning",
  practice: {
    templates: functionValueMeaningTemplates,
    generate: generateFunctionValueMeaning,
    preserveAlgebra: true,
  },
  ...functionValueMeaningContent,
  facetMappings: functionValueMeaningFacetMappings,
  archetypeLinks: {
    "function-value-meaning": ["function.value-meaning"],
  },
} satisfies ContentFamily;
