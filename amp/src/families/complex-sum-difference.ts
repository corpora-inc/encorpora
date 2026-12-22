import type { ContentFamily } from "./registry/types";
import {
  complexSumDifferenceTemplates,
  generateComplexSumDifference,
} from "../math/complex-sum-difference-practice";
import {
  complexSumDifferenceContent,
  complexSumDifferenceFacetMappings,
} from "../content/complex-sum-difference-lessons";

/** Sums, differences and products of complex numbers (single-choice-v1). */
export const family = {
  id: "complex-sum-difference",
  practice: {
    templates: complexSumDifferenceTemplates,
    generate: generateComplexSumDifference,
    preserveAlgebra: true,
  },
  ...complexSumDifferenceContent,
  facetMappings: complexSumDifferenceFacetMappings,
  archetypeLinks: { "complex-sum-difference": ["complex.arithmetic"] },
} satisfies ContentFamily;
