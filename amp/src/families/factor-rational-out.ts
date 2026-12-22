import type { ContentFamily } from "./registry/types";
import {
  factorRationalOutTemplates,
  generateFactorRationalOut,
} from "../math/factor-rational-out-practice";
import {
  factorRationalOutFacetMappings,
  factorRationalOutLessons,
  factorRationalOutMethods,
  factorRationalOutPrinciples,
} from "../content/factor-rational-out-lessons";

/** Factor a fraction or a negative number out of a linear expression. */
export const family = {
  id: "factor-rational-out",
  practice: {
    templates: factorRationalOutTemplates,
    generate: generateFactorRationalOut,
    preserveAlgebra: true,
  },
  lessons: factorRationalOutLessons,
  methods: factorRationalOutMethods,
  principles: factorRationalOutPrinciples,
  facetMappings: factorRationalOutFacetMappings,
  archetypeLinks: { "factor-rational-out": ["expression.polynomial"] },
} satisfies ContentFamily;
