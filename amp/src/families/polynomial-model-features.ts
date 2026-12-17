import type { ContentFamily } from "./registry/types";
import {
  polynomialModelGenerate,
  polynomialModelTemplates,
} from "../math/polynomial-model-features-practice";
import {
  polynomialModelLessons,
  polynomialModelMethods,
  polynomialModelPrinciples,
} from "../content/polynomial-model-features-lessons";

export const family = {
  id: "polynomial-model-features",
  practice: {
    templates: polynomialModelTemplates,
    generate: polynomialModelGenerate,
    preserveAlgebra: true,
  },
  lessons: polynomialModelLessons,
  methods: polynomialModelMethods,
  principles: polynomialModelPrinciples,
  facetMappings: [
    {
      templateId: "polynomial-model-features",
      facetId: "polynomial-behavior.HSF.IF.B.4",
      extent: "partial",
    },
  ],
  archetypeLinks: { "polynomial-model-features": ["nonlinear.features"] },
} satisfies ContentFamily;
