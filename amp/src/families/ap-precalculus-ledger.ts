import type { ContentFamily } from "./registry/types";
import { apPrecalculusCedSample } from "../curriculum/released-items/ap-precalculus-ced-sample";
import { apPrecalculus2024 } from "../curriculum/released-items/ap-precalculus-2024";
import { apPrecalculus2025 } from "../curriculum/released-items/ap-precalculus-2025";
import { apPrecalculus2026 } from "../curriculum/released-items/ap-precalculus-2026";

/** AP Precalculus: released free-response questions and the course description's sample questions, and the archetypes no earlier source named. */
export const family = {
  id: "ap-precalculus-ledger",
  archetypes: [
    {
      id: "function.end-behavior",
      domain: "advanced-math",
      summary:
        "Describe a function's end behavior, or its behavior near a vertical asymptote, in words or in limit notation",
    },
    {
      id: "function.concavity",
      domain: "advanced-math",
      summary:
        "Tell whether a function's rate of change is increasing or decreasing on an interval, and whether its graph is concave up or down, from a graph, table or rule",
    },
    {
      id: "function.model-assumptions",
      domain: "advanced-math",
      summary:
        "Explain an assumption or limitation of a function model in context, such as why its error grows or where its domain must end",
    },
    {
      id: "logarithm.context",
      domain: "advanced-math",
      summary:
        "Build a logarithmic model such as a + b ln(t + 1) from data, or use one to predict or solve in context",
    },
    {
      id: "trig.expression-rewrite",
      domain: "advanced-math",
      summary:
        "Rewrite a trigonometric expression in an equivalent form with the Pythagorean, reciprocal, quotient, sum or double-angle identities",
    },
    {
      id: "coordinate.polar-graph",
      domain: "advanced-math",
      summary:
        "Match a polar function r = f(θ) with its graph, or name its shape, symmetry or greatest distance from the pole",
    },
    {
      id: "coordinate.polar-rate-of-change",
      domain: "advanced-math",
      summary:
        "Describe how a polar function's distance from the pole changes as θ increases, including where r is negative",
    },
  ],
  archetypeLinks: {
    "exponential-domain-range": ["exponential.features"],
    "one-sided-behavior-choice": ["function.end-behavior"],
    "polar-graph-identify": ["coordinate.polar-graph"],
  },
  releasedLedgers: [
    apPrecalculusCedSample,
    apPrecalculus2024,
    apPrecalculus2025,
    apPrecalculus2026,
  ],
} satisfies ContentFamily;
