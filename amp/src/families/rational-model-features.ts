import type { ContentFamily } from "./registry/types";
import {
  rationalModelGenerate,
  rationalModelTemplates,
} from "../math/rational-model-features-practice";
import {
  rationalModelLessons,
  rationalModelMethods,
  rationalModelPrinciples,
} from "../content/rational-model-features-lessons";

export const family = {
  id: "rational-model-features",
  practice: {
    templates: rationalModelTemplates,
    generate: rationalModelGenerate,
    preserveAlgebra: true,
  },
  lessons: rationalModelLessons,
  methods: rationalModelMethods,
  principles: rationalModelPrinciples,
  facetMappings: [
    {
      templateId: "rational-model-features",
      facetId: "rational-function-behavior.HSF.IF.B.4",
      extent: "partial",
    },
  ],
  archetypeLinks: {
    "rational-model-features": [
      "nonlinear.rational-representations",
      "function.end-behavior",
    ],
  },
} satisfies ContentFamily;
