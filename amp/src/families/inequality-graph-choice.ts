import type { ContentFamily } from "./registry/types";
import {
  generateInequalityGraphChoice,
  inequalityGraphChoiceTemplates,
} from "../math/inequality-graph-choice-practice";
import {
  inequalityGraphChoiceContent,
  inequalityGraphChoiceFacetMappings,
} from "../content/inequality-graph-choice-lessons";

/** From an inequality or a system to its shaded graph (figure-choice-v1). */
export const family = {
  id: "inequality-graph-choice",
  practice: {
    templates: inequalityGraphChoiceTemplates,
    generate: generateInequalityGraphChoice,
    preserveAlgebra: true,
  },
  ...inequalityGraphChoiceContent,
  facetMappings: inequalityGraphChoiceFacetMappings,
  archetypeLinks: {
    "inequality-graph-choice": ["inequality.graph", "inequality.graph-region"],
  },
} satisfies ContentFamily;
