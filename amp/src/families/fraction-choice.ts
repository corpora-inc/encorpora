import type { ContentFamily } from "./registry/types";
import {
  fractionChoiceGenerate,
  fractionChoiceTemplates,
} from "../math/fraction-choice-practice";
import {
  fractionChoiceFacetMappings,
  fractionChoiceLessons,
  fractionChoiceMethods,
  fractionChoicePrinciples,
} from "../content/fraction-choice-lessons";

export const family = {
  id: "fraction-choice",
  practice: {
    templates: fractionChoiceTemplates,
    generate: fractionChoiceGenerate,
    preserveAlgebra: true,
  },
  lessons: fractionChoiceLessons,
  methods: fractionChoiceMethods,
  principles: fractionChoicePrinciples,
  facetMappings: fractionChoiceFacetMappings,
  archetypeLinks: { "fraction-choice-compare": ["fractions.compare"] },
  connections: [],
} satisfies ContentFamily;
