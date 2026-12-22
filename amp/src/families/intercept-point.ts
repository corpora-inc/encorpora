import type { ContentFamily } from "./registry/types";
import {
  interceptPointGenerate,
  interceptPointTemplates,
} from "../math/intercept-point-practice";
import {
  interceptPointFacetMappings,
  interceptPointLessons,
  interceptPointMethods,
  interceptPointPrinciples,
} from "../content/intercept-point-lessons";

export const family = {
  id: "intercept-point",
  practice: {
    templates: interceptPointTemplates,
    generate: interceptPointGenerate,
    preserveAlgebra: true,
  },
  lessons: interceptPointLessons,
  methods: interceptPointMethods,
  principles: interceptPointPrinciples,
  facetMappings: interceptPointFacetMappings,
  archetypeLinks: {
    "intercept-point-choice": ["function.intercepts", "line.slope-equation"],
  },
  connections: [
    {
      from: "linear-systems",
      to: "graph-solution-sets",
      kind: "extension",
      explanation:
        "The crossing of two lines is their shared point. An intercept is the shared point of one line and an axis.",
      templateIds: ["intercept-point-choice"],
    },
  ],
  satTaskTemplates: {
    "function.representations": ["intercept-point-choice"],
  },
} satisfies ContentFamily;
