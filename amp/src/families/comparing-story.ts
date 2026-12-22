import type { ContentFamily } from "./registry/types";
import {
  comparingStoryTemplates,
  generateComparingStory,
} from "../math/comparing-story-practice";
import {
  comparingStoryFacetMappings,
  comparingStoryLessons,
  comparingStoryMethods,
  comparingStoryPrinciples,
} from "../content/comparing-story-lessons";

/** Comparing stories: the difference, the larger or the smaller amount. */
export const family = {
  id: "comparing-story",
  practice: {
    templates: comparingStoryTemplates,
    generate: generateComparingStory,
    preserveAlgebra: true,
  },
  lessons: comparingStoryLessons,
  methods: comparingStoryMethods,
  principles: comparingStoryPrinciples,
  facetMappings: comparingStoryFacetMappings,
  archetypeLinks: {
    "comparing-story-20": ["early.compare-story"],
    "comparing-story-100": ["early.compare-story"],
  },
  archetypes: [
    {
      id: "early.compare-story",
      domain: "number",
      summary:
        "Solve a comparing story: find the difference, the larger amount or the smaller amount",
    },
  ],
} satisfies ContentFamily;
