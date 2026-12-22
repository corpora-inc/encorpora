import type { ContentFamily } from "./registry/types";
import {
  generateShapeTwoProperties,
  shapeTwoPropertiesTemplates,
} from "../math/shape-two-properties-practice";
import {
  shapeTwoPropertiesFacetMappings,
  shapeTwoPropertiesLessons,
  shapeTwoPropertiesMethods,
  shapeTwoPropertiesPrinciples,
} from "../content/shape-two-properties-lessons";

/** The shape with both of two properties, or with only one of them. */
export const family = {
  id: "shape-two-properties",
  practice: {
    templates: shapeTwoPropertiesTemplates,
    generate: generateShapeTwoProperties,
    preserveAlgebra: true,
  },
  lessons: shapeTwoPropertiesLessons,
  methods: shapeTwoPropertiesMethods,
  principles: shapeTwoPropertiesPrinciples,
  facetMappings: shapeTwoPropertiesFacetMappings,
  archetypeLinks: { "shape-two-properties": ["shape.attribute-classify"] },
} satisfies ContentFamily;
