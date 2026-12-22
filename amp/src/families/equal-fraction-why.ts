import type { ContentFamily } from "./registry/types";
import {
  equalFractionWhyTemplates,
  generateEqualFractionWhy,
} from "../math/equal-fraction-why-practice";
import {
  equalFractionWhyFacetMappings,
  equalFractionWhyLessons,
  equalFractionWhyMethods,
  equalFractionWhyPrinciples,
} from "../content/equal-fraction-why-lessons";

/** Two strips or two number lines: name the equal fraction and why. */
export const family = {
  id: "equal-fraction-why",
  practice: {
    templates: equalFractionWhyTemplates,
    generate: generateEqualFractionWhy,
    preserveAlgebra: true,
  },
  lessons: equalFractionWhyLessons,
  methods: equalFractionWhyMethods,
  principles: equalFractionWhyPrinciples,
  facetMappings: equalFractionWhyFacetMappings,
  archetypeLinks: { "equal-fraction-why": ["fractions.equivalent"] },
} satisfies ContentFamily;
