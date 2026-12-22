import { reviewedPart } from "../precalculus-evidence";
import { defineLedger } from "./types";

/** Every free-response part of the 2024 AP Precalculus Exam, labeled once,
 * one row per lettered part because each part is a separate task. College
 * Board publishes only Section II; the multiple-choice section is not
 * released. The scoring guidelines state no learning objectives, so the
 * standards here are classified against the course framework's learning
 * objectives (Course and Exam Description, units 1 to 3), not stated by the
 * source. Every part is a constructed response: its points are earned by
 * written values, equations, limits or explanations. */
export const apPrecalculus2024 = defineLedger(
  {
    id: "ap-precalculus-2024",
    test: "AP Precalculus",
    form: "2024 free-response questions",
    url: "https://apcentral.collegeboard.org/media/pdf/ap24-frq-precalculus.pdf",
    edition:
      "2024 AP Precalculus Exam, Section II free-response questions 1 to 4 (Part A with a graphing calculator, Part B without); the multiple-choice section of this exam is not published",
    retrievedAt: "2026-12-21",
    sha256: "de0b8f293c31f0b11b84f3c9adacc492aa2dcc81d851fcc117b206981a4cfba5",
    supplements: [
      {
        role: "scoring guidelines",
        url: "https://apcentral.collegeboard.org/media/pdf/ap24-sg-precalculus.pdf",
        sha256:
          "64cc86fc4b09f1f5c39a44172a8eff09b7ab6d7c436d1be8274d268ec3935d03",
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
        page: "printed p.3; PDF p.3; scoring guidelines PDF p.2",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.2.7.A"],
      archetypeIds: ["function.composition", "nonlinear.input-output"],
      demand:
        "From a graphed function and an exponential rule, evaluate a composition at a point and find every input where the graphed function takes a given value",
      ...reviewedPart(2024, "1A"),
    },
    {
      section: "Section II Part A",
      item: {
        number: "1B",
        page: "printed p.3; PDF p.3; scoring guidelines PDF p.3",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.2.13.A", "ap.2.3.A"],
      archetypeIds: ["logarithm.solve", "function.end-behavior"],
      demand:
        "Solve an exponential equation with decimal constants to three decimal places, and state the function's limit as x grows without bound in limit notation",
      ...reviewedPart(2024, "1B"),
    },
    {
      section: "Section II Part A",
      item: {
        number: "1C",
        page: "printed p.3; PDF p.3; scoring guidelines PDF p.4",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.2.8.A"],
      archetypeIds: ["function.inverse"],
      demand:
        "Decide whether a graphed function has an inverse and justify the answer with two inputs that share an output",
      ...reviewedPart(2024, "1C"),
    },
    {
      section: "Section II Part A",
      item: {
        number: "2A",
        page: "printed p.4; PDF p.4; scoring guidelines PDF p.5",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.2.14.A"],
      archetypeIds: ["logarithm.context"],
      demand:
        "Write two equations from two data values for a model of the form a + b ln(t + 1), then solve them for a and b as decimals",
      ...reviewedPart(2024, "2A"),
    },
    {
      section: "Section II Part A",
      item: {
        number: "2B",
        page: "printed p.4; PDF p.4; scoring guidelines PDF pp.6-7",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.1.3.A", "ap.1.14.C", "ap.1.3.B"],
      archetypeIds: ["function.average-rate-change", "function.concavity"],
      demand:
        "Find a model's average rate of change over an interval, use the secant line to estimate a value, and explain from concavity why such estimates fall below the model",
      ...reviewedPart(2024, "2B"),
    },
    {
      section: "Section II Part A",
      item: {
        number: "2C",
        page: "printed p.4; PDF p.4; scoring guidelines PDF p.8",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.1.13.B", "ap.2.11.A"],
      archetypeIds: ["function.model-assumptions"],
      demand:
        "Explain why a model's error keeps growing once the real quantity starts to fall while the model keeps rising",
      ...reviewedPart(2024, "2C"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "3A",
        page: "printed p.7; PDF p.7; scoring guidelines PDF pp.9-10",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.3.7.A", "ap.3.1.B"],
      archetypeIds: ["trig.sinusoid-model"],
      demand:
        "From a description of a rotating point, give coordinates for the maxima, minimum and midline crossings marked on an unscaled sinusoid graph",
      ...reviewedPart(2024, "3A"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "3B",
        page: "printed p.7; PDF p.7; scoring guidelines PDF p.11",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.3.7.A", "ap.3.6.A"],
      archetypeIds: ["trig.sinusoid-model", "trig.sinusoid-features"],
      demand:
        "Find the four constants of a model a sin(b(t + c)) + d, including a phase shift, for motion that starts at its lowest point",
      ...reviewedPart(2024, "3B"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "3C",
        page: "printed p.8; PDF p.8; scoring guidelines PDF p.12",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.1.1.A", "ap.1.1.B"],
      archetypeIds: ["function.concavity", "function.graph-shape"],
      demand:
        "On an interval of a graphed sinusoid, choose the sign and direction of the function, then describe how its rate of change is changing",
      ...reviewedPart(2024, "3C"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "4A",
        page: "printed p.9; PDF p.9; scoring guidelines PDF pp.13-14",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.2.13.A", "ap.3.9.A"],
      archetypeIds: ["logarithm.solve", "trig.inverse"],
      demand:
        "Solve an equation with a shifted power of e exactly, and solve an equation whose unknown sits inside an inverse sine, showing the work",
      ...reviewedPart(2024, "4A"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "4B",
        page: "printed p.9; PDF p.9; scoring guidelines PDF pp.15-16",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.2.12.A", "ap.3.12.A", "ap.3.11.A"],
      archetypeIds: ["logarithm.properties", "trig.expression-rewrite"],
      demand:
        "Condense a sum and difference of base-10 logarithms into one logarithm without negative exponents, and rewrite a Pythagorean expression times a secant as one tangent term",
      ...reviewedPart(2024, "4B"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "4C",
        page: "printed p.9; PDF p.9; scoring guidelines PDF p.17",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.3.10.A", "ap.3.9.A"],
      archetypeIds: ["trig.equation", "trig.inverse"],
      demand:
        "Find every input where an inverse cosine of a tangent of a double angle equals zero, as a general solution",
      ...reviewedPart(2024, "4C"),
    },
  ],
);
