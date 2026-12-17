import type { ContentFamily } from "./registry/types";
import {
  decimalModelChooseTemplates,
  generateDecimalModelChoose,
} from "../math/decimal-model-choose-practice";
import {
  decimalModelChooseFacetMappings,
  decimalModelChooseLessons,
  decimalModelChooseMethods,
  decimalModelChoosePrinciples,
} from "../content/decimal-model-choose-lessons";

/** Choose the number line or shaded model of a stated decimal. */
export const family = {
  id: "decimal-model-choose",
  practice: {
    templates: decimalModelChooseTemplates,
    generate: generateDecimalModelChoose,
    preserveAlgebra: true,
  },
  lessons: decimalModelChooseLessons,
  methods: decimalModelChooseMethods,
  principles: decimalModelChoosePrinciples,
  facetMappings: decimalModelChooseFacetMappings,
  archetypeLinks: {
    "decimal-model-choose": ["decimal.read-model"],
  },
} satisfies ContentFamily;
