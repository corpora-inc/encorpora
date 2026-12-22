import { reviewedPart } from "../precalculus-evidence";
import { defineLedger } from "./types";

/** Every free-response part of the 2026 AP Precalculus Exam, labeled once,
 * one row per lettered part because each part is a separate task. College
 * Board publishes only Section II; the multiple-choice section is not
 * released. The scoring guidelines state no learning objectives, so the
 * standards here are classified against the course framework's learning
 * objectives (Course and Exam Description, units 1 to 3), not stated by the
 * source. Every part is a constructed response: its points are earned by
 * written values, equations, limits or explanations. */
export const apPrecalculus2026 = defineLedger(
  {
    id: "ap-precalculus-2026",
    test: "AP Precalculus",
    form: "2026 free-response questions",
    url: "https://apcentral.collegeboard.org/media/pdf/ap26-frq-precalculus.pdf",
    edition:
      "2026 AP Precalculus Exam, Section II free-response questions 1 to 4 (Part A with a graphing calculator, Part B without); the multiple-choice section of this exam is not published",
    retrievedAt: "2026-12-21",
    sha256: "4138b82e7cf5914d04f6ed2d33c0de61131b4e875f7df6362e8407196ba2e114",
    supplements: [
      {
        role: "scoring guidelines",
        url: "https://apcentral.collegeboard.org/media/pdf/ap26-sg-precalculus.pdf",
        sha256:
          "a63304ae934e4ed436975d1697d6e148b8fc28aef79f44255b50b3237c0bdd9d",
      },
    ],
    complete: true,
  },
  {
    labeledBy: "agent:ap-precalculus-rubric-review",
    labeledAt: "2026-12-21",
  },
  [
    {
      section: "Section II Part A",
      item: {
        number: "1A",
        page: "printed p.3; PDF p.3; scoring guidelines PDF pp.2-3",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.2.7.A", "ap.2.8.A"],
      archetypeIds: ["function.composition", "function.inverse"],
      demand:
        "Evaluate a composition whose inner function is graphed and outer function is a logarithmic rule, and find the input where the increasing graph takes a given value",
      ...reviewedPart(2026, "1A"),
    },
    {
      section: "Section II Part A",
      item: {
        number: "1B",
        page: "printed p.3; PDF p.3; scoring guidelines PDF p.4",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.2.13.A", "ap.2.11.A"],
      archetypeIds: ["logarithm.solve", "function.end-behavior"],
      demand:
        "Solve a logarithmic equation with decimal constants by calculator, and give the one-sided limit at the edge of its domain in limit notation",
      ...reviewedPart(2026, "1B"),
    },
    {
      section: "Section II Part A",
      item: {
        number: "1C",
        page: "printed p.3; PDF p.3; scoring guidelines PDF p.5",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.2.8.A"],
      archetypeIds: ["function.inverse"],
      demand:
        "Decide whether an increasing graphed function is invertible and justify it with points on its graph",
      ...reviewedPart(2026, "1C"),
    },
    {
      section: "Section II Part A",
      item: {
        number: "2A",
        page: "printed p.4; PDF p.4; scoring guidelines PDF pp.6-7",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.2.5.A"],
      archetypeIds: ["exponential.context"],
      demand:
        "Write two equations from two data values, neither at time zero, for a model a·b^t and solve them for a and b as decimals",
      ...reviewedPart(2026, "2A"),
    },
    {
      section: "Section II Part A",
      item: {
        number: "2B",
        page: "printed p.4; PDF p.4; scoring guidelines PDF pp.7-9",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.1.3.A", "ap.1.14.C", "ap.1.3.B"],
      archetypeIds: ["function.average-rate-change", "function.concavity"],
      demand:
        "Find a decay model's average rate of change from data, estimate a value with the secant line, and explain why secant estimates lie above the model",
      ...reviewedPart(2026, "2B"),
    },
    {
      section: "Section II Part A",
      item: {
        number: "2C",
        page: "printed p.4; PDF p.4; scoring guidelines PDF p.10",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.1.13.B", "ap.2.5.B"],
      archetypeIds: [
        "function.model-assumptions",
        "function.domain-range",
        "exponential.context",
      ],
      demand:
        "Explain how a threshold value in context sets the right endpoint of a decay model's domain",
      ...reviewedPart(2026, "2C"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "3A",
        page: "printed pp.6-7; PDF pp.6-7; scoring guidelines PDF pp.11-12",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.3.7.A", "ap.3.1.B"],
      archetypeIds: ["trig.sinusoid-model"],
      demand:
        "From a description of a rotating point measured from a center line, give coordinates for extrema and midline crossings marked on an unscaled sinusoid graph",
      ...reviewedPart(2026, "3A"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "3B",
        page: "printed p.7; PDF p.7; scoring guidelines PDF pp.13-14",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.3.7.A", "ap.3.6.A"],
      archetypeIds: ["trig.sinusoid-model", "trig.sinusoid-features"],
      demand:
        "Find the constants of a model a sin(b(t + c)) + d with midline zero and a phase shift from a described rotation",
      ...reviewedPart(2026, "3B"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "3C",
        page: "printed p.7; PDF p.7; scoring guidelines PDF p.15",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.1.1.A", "ap.1.1.B"],
      archetypeIds: ["function.concavity", "function.graph-shape"],
      demand:
        "On an interval of a graphed sinusoid, choose the sign and direction of the function, then give its concavity and whether its rate of change increases",
      ...reviewedPart(2026, "3C"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "4A",
        page: "printed p.8; PDF p.8; scoring guidelines PDF pp.16-17",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.2.13.A"],
      archetypeIds: ["logarithm.solve", "expression.exponent-rules"],
      demand:
        "Solve an equation by matching powers of e, and a base-2 logarithmic equation with a fractional answer, showing the work",
      ...reviewedPart(2026, "4A"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "4B",
        page: "printed p.8; PDF p.8; scoring guidelines PDF pp.17-18",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.2.4.A", "ap.3.12.B", "ap.3.11.A"],
      archetypeIds: ["expression.exponent-rules", "trig.expression-rewrite"],
      demand:
        "Write a product of two powers of 7 as one power, and rewrite a double-angle sine times a secant so sine appears once",
      ...reviewedPart(2026, "4B"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "4C",
        page: "printed p.8; PDF p.8; scoring guidelines PDF p.19",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.3.10.A"],
      archetypeIds: ["trig.equation"],
      demand:
        "Find all inputs on a quarter turn where the square of a tangent of a triple angle equals one",
      ...reviewedPart(2026, "4C"),
    },
  ],
);
