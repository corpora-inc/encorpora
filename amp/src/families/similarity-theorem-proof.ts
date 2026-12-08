import { similarityTheoremProofContent } from "../content/similarity-theorem-proof-lessons";
import {
  similarityTheoremProofGenerate,
  similarityTheoremProofTemplates,
} from "../math/similarity-theorem-proof-practice";
import type { ContentFamily } from "./registry/types";

export const family = {
  id: "similarity-theorem-proof",
  practice: {
    templates: similarityTheoremProofTemplates,
    generate: similarityTheoremProofGenerate,
    preserveAlgebra: true,
  },
  ...similarityTheoremProofContent,
  facetMappings: [
    {
      templateId: "similarity-theorem-proof",
      facetId: "similarity-theorems.HSG.SRT.B.4",
      extent: "partial",
    },
  ],
  archetypeLinks: {
    "similarity-theorem-proof": [
      "proof.geometry-written",
      "triangle.relationships",
    ],
  },
} satisfies ContentFamily;
