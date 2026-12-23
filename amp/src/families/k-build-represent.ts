import type { ContentFamily } from "./registry/types";
import {
  generateKBuildRepresent,
  kBuildRepresentTemplates,
} from "../math/k-build-represent-practice";
import {
  kBuildRepresentFacetMappings,
  kBuildRepresentLessons,
  kBuildRepresentMethods,
  kBuildRepresentPrinciples,
} from "../content/k-build-represent-lessons";

/** Kindergarten building and representing: stick-and-ball models and shape
 * drawings (K.G.B.5), and pictures, stories and number sentences of joining
 * and taking away (K.OA.A.1). */
export const family = {
  id: "k-build-represent",
  practice: {
    templates: kBuildRepresentTemplates,
    generate: generateKBuildRepresent,
    preserveAlgebra: true,
  },
  lessons: kBuildRepresentLessons,
  methods: kBuildRepresentMethods,
  principles: kBuildRepresentPrinciples,
  facetMappings: kBuildRepresentFacetMappings,
  archetypeLinks: {
    "sticks-and-balls-needed": ["shape.attributes", "shape.solid-parts"],
    "check-the-drawing": ["shape.attributes"],
    "drawing-mistake": ["shape.attributes"],
    "picture-to-number-sentence": ["early.picture-equation"],
    "number-sentence-to-picture": ["early.picture-equation"],
  },
  connections: [
    {
      from: "build-and-draw-shapes",
      to: "shape-attributes",
      kind: "extension",
      explanation:
        "Building a shape with sticks and clay balls shows the parts that make it that shape: straight sides, corners, and an outline that closes. Shape attributes name those parts and sort shapes by them.",
      templateIds: ["sticks-and-balls-needed"],
    },
  ],
} satisfies ContentFamily;
