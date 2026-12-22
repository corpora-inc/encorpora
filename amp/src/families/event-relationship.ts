import type { ContentFamily } from "./registry/types";
import {
  eventRelationshipTemplates,
  generateEventRelationship,
} from "../math/event-relationship-practice";
import {
  eventRelationshipContent,
  eventRelationshipFacetMappings,
} from "../content/event-relationship-lessons";

/** Independent, mutually exclusive or nested events (single-choice-v1). */
export const family = {
  id: "event-relationship",
  practice: {
    templates: eventRelationshipTemplates,
    generate: generateEventRelationship,
    preserveAlgebra: true,
  },
  ...eventRelationshipContent,
  facetMappings: eventRelationshipFacetMappings,
  archetypeLinks: {
    "event-relationship": ["probability.independent", "probability.event-sets"],
  },
} satisfies ContentFamily;
