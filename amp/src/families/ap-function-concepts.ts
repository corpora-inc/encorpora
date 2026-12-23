import {
  apFunctionConceptsFacetMappings,
  apFunctionConceptsLessons,
  apFunctionConceptsMethods,
  apFunctionConceptsPrinciples,
} from "../content/ap-function-concepts-lessons";
import {
  apFunctionConceptsGenerate,
  apFunctionConceptsTemplates,
} from "../math/ap-function-concepts-practice";
import type { ContentFamily } from "./registry/types";

/** Function concepts asked as checkable results: whether a graphed function
 * has an inverse, with the evidence named. */
export const family = {
  id: "ap-function-concepts",
  practice: {
    templates: apFunctionConceptsTemplates,
    generate: apFunctionConceptsGenerate,
    preserveAlgebra: true,
  },
  lessons: apFunctionConceptsLessons,
  methods: apFunctionConceptsMethods,
  principles: apFunctionConceptsPrinciples,
  facetMappings: apFunctionConceptsFacetMappings,
  archetypeLinks: {
    "invertible-from-graph": ["function.invertible"],
  },
  archetypes: [
    {
      id: "function.invertible",
      domain: "advanced-math",
      summary:
        "Decide whether a function has an inverse and name the evidence, such as two inputs with one output",
    },
  ],
} satisfies ContentFamily;
