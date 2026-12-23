import {
  apRotationFacetMappings,
  apRotationLessons,
  apRotationMethods,
  apRotationPrinciples,
} from "../content/ap-rotation-lessons";
import {
  apRotationGenerate,
  apRotationTemplates,
} from "../math/ap-rotation-practice";
import type { ContentFamily } from "./registry/types";

/** A point going round a circle, or up and down on a spring, read as a wave:
 * its behavior between two marked points, the coordinates of five marked
 * points, and the four constants of its sine model. */
export const family = {
  id: "ap-rotation",
  practice: {
    templates: apRotationTemplates,
    generate: apRotationGenerate,
    preserveAlgebra: true,
  },
  lessons: apRotationLessons,
  methods: apRotationMethods,
  principles: apRotationPrinciples,
  facetMappings: apRotationFacetMappings,
  archetypeLinks: {
    "wave-arc-behavior": ["function.concavity", "trig.sinusoid-features"],
    "wave-five-points": ["trig.sinusoid-features", "trig.sinusoid-model"],
    "wave-constants": ["trig.sinusoid-model"],
  },
} satisfies ContentFamily;
