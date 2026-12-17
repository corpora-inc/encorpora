import type { ContentFamily } from "./registry/types";
import {
  fractionModelChoiceTemplates,
  generateFractionModelChoice,
} from "../math/fraction-model-choice-practice";
import {
  fractionModelChoiceFacetMappings,
  fractionModelChoiceLessons,
  fractionModelChoiceMethods,
  fractionModelChoicePrinciples,
} from "../content/fraction-model-choice-lessons";

/** Choose the drawing that shows a fraction or an equivalent fraction. */
export const family = {
  id: "fraction-model-choice",
  practice: {
    templates: fractionModelChoiceTemplates,
    generate: generateFractionModelChoice,
    preserveAlgebra: true,
  },
  lessons: fractionModelChoiceLessons,
  methods: fractionModelChoiceMethods,
  principles: fractionModelChoicePrinciples,
  facetMappings: fractionModelChoiceFacetMappings,
  archetypeLinks: {
    "fraction-model-choice": [
      "fractions.choose-model",
      "fractions.model",
      "fractions.equivalent",
    ],
  },
} satisfies ContentFamily;
