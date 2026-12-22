import type { ContentFamily } from "./registry/types";
import {
  generateGeometricSumDerivation,
  geometricSumDerivationTemplates,
} from "../math/geometric-sum-derivation-practice";
import {
  geometricSumDerivationContent,
  geometricSumDerivationFacetMappings,
} from "../content/geometric-sum-derivation-lessons";

/** A step in deriving the finite geometric sum (single-choice-v1). */
export const family = {
  id: "geometric-sum-derivation",
  practice: {
    templates: geometricSumDerivationTemplates,
    generate: generateGeometricSumDerivation,
    preserveAlgebra: true,
  },
  ...geometricSumDerivationContent,
  facetMappings: geometricSumDerivationFacetMappings,
  archetypeLinks: { "geometric-sum-derivation": ["sequence.series-sum"] },
} satisfies ContentFamily;
