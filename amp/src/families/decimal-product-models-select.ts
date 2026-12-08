import type { ContentFamily } from "./registry/types";
import {
  decimalProductModelsSelectTemplates,
  generateDecimalProductModelsSelect,
} from "../math/decimal-product-models-select-practice";
import {
  decimalProductModelsSelectFacetMappings,
  decimalProductModelsSelectLessons,
  decimalProductModelsSelectMethods,
  decimalProductModelsSelectPrinciples,
} from "../content/decimal-product-models-select-lessons";

/** Select both hundredths models of a product of tenths. */
export const family = {
  id: "decimal-product-models-select",
  practice: {
    templates: decimalProductModelsSelectTemplates,
    generate: generateDecimalProductModelsSelect,
    preserveAlgebra: true,
  },
  lessons: decimalProductModelsSelectLessons,
  methods: decimalProductModelsSelectMethods,
  principles: decimalProductModelsSelectPrinciples,
  facetMappings: decimalProductModelsSelectFacetMappings,
  archetypeLinks: {
    "decimal-product-models-select": ["number.decimal-model-operation"],
  },
} satisfies ContentFamily;
