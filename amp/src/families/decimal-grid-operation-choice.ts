import type { ContentFamily } from "./registry/types";
import {
  decimalGridOperationChoiceTemplates,
  generateDecimalGridOperationChoice,
} from "../math/decimal-grid-operation-choice-practice";
import {
  decimalGridOperationChoiceFacetMappings,
  decimalGridOperationChoiceLessons,
  decimalGridOperationChoiceMethods,
  decimalGridOperationChoicePrinciples,
} from "../content/decimal-grid-operation-choice-lessons";

/** Choose the hundredths model of a tenths product or a decimal quotient. */
export const family = {
  id: "decimal-grid-operation-choice",
  practice: {
    templates: decimalGridOperationChoiceTemplates,
    generate: generateDecimalGridOperationChoice,
    preserveAlgebra: true,
  },
  lessons: decimalGridOperationChoiceLessons,
  methods: decimalGridOperationChoiceMethods,
  principles: decimalGridOperationChoicePrinciples,
  facetMappings: decimalGridOperationChoiceFacetMappings,
  archetypeLinks: {
    "decimal-grid-operation-choice": ["number.decimal-model-operation"],
  },
} satisfies ContentFamily;
