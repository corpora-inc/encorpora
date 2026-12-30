import type { ContentFamily } from "./registry/types";
import {
  shareRemainderGenerate,
  shareRemainderTemplates,
} from "../math/share-remainder-practice";
import {
  shareRemainderFacetMappings,
  shareRemainderLessons,
  shareRemainderMethods,
  shareRemainderPrinciples,
} from "../content/share-remainder-lessons";

export const family = {
  id: "share-remainder",
  practice: {
    templates: shareRemainderTemplates,
    generate: shareRemainderGenerate,
    preserveAlgebra: true,
  },
  lessons: shareRemainderLessons,
  methods: shareRemainderMethods,
  principles: shareRemainderPrinciples,
  facetMappings: shareRemainderFacetMappings,
  archetypeLinks: {
    "share-remainder-fractions": [
      "fractions.multiply-whole",
      "ratio.proportion",
    ],
    "share-remainder-percent": ["percent.of"],
  },
} satisfies ContentFamily;
