import { reviewedPart } from "../precalculus-evidence";
import { defineLedger } from "./types";

/** Every free-response part of the 2025 AP Precalculus Exam, labeled once,
 * one row per lettered part because each part is a separate task. College
 * Board publishes only Section II; the multiple-choice section is not
 * released. The scoring guidelines state no learning objectives, so the
 * standards here are classified against the course framework's learning
 * objectives (Course and Exam Description, units 1 to 3), not stated by the
 * source. Every part is a constructed response: its points are earned by
 * written values, equations, limits or explanations. */
export const apPrecalculus2025 = defineLedger(
  {
    id: "ap-precalculus-2025",
    test: "AP Precalculus",
    form: "2025 free-response questions",
    url: "https://apcentral.collegeboard.org/media/pdf/ap25-frq-precalculus.pdf",
    edition:
      "2025 AP Precalculus Exam, Section II free-response questions 1 to 4 (Part A with a graphing calculator, Part B without); the multiple-choice section of this exam is not published",
    retrievedAt: "2026-12-21",
    sha256: "d63e7fa61b8fac8144ea1d12add43817601647854e92bcf67e99f6fa00bf02ce",
    supplements: [
      {
        role: "scoring guidelines",
        url: "https://apcentral.collegeboard.org/media/pdf/ap25-sg-precalculus.pdf",
        sha256:
          "70654d46dbb519db517dd83dfb940b9b14af1093fb2c2843a59ce55321113bcb",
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
      standards: ["ap.2.7.A", "ap.2.8.A"],
      archetypeIds: ["function.composition", "function.inverse"],
      demand:
        "Evaluate a composition whose inner function is a table and outer function a decimal cubic, showing work, and read an inverse value from the table",
      ...reviewedPart(2025, "1A"),
    },
    {
      section: "Section II Part A",
      item: {
        number: "1B",
        page: "printed p.3; PDF p.3; scoring guidelines PDF p.3",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.1.5.A", "ap.1.6.A"],
      archetypeIds: ["nonlinear.polynomial-zeros", "function.end-behavior"],
      demand:
        "Find all real zeros of a cubic with decimal coefficients by calculator, and state its end behavior as x grows in limit notation",
      ...reviewedPart(2025, "1B"),
    },
    {
      section: "Section II Part A",
      item: {
        number: "1C",
        page: "printed p.3; PDF p.3; scoring guidelines PDF p.4",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.1.13.A", "ap.2.2.B"],
      archetypeIds: ["bivariate.growth", "bivariate.nonlinear-fit"],
      demand:
        "Choose the function type that best fits a table and justify it with how outputs change over equal input steps",
      ...reviewedPart(2025, "1C"),
    },
    {
      section: "Section II Part A",
      item: {
        number: "2A",
        page: "printed p.4; PDF p.4; scoring guidelines PDF pp.5-6",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.1.14.A"],
      archetypeIds: ["nonlinear.quadratic-from-data"],
      demand:
        "Write three equations from three data points for a quadratic model and solve them for its coefficients",
      ...reviewedPart(2025, "2A"),
    },
    {
      section: "Section II Part A",
      item: {
        number: "2B",
        page: "printed p.4; PDF p.4; scoring guidelines PDF pp.6-8",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.1.3.A", "ap.1.14.C", "ap.1.3.B"],
      archetypeIds: ["function.average-rate-change", "function.concavity"],
      demand:
        "Find the average rate of change from data, estimate a value with the secant line, and explain using the graph why secant estimates fall below the model",
      ...reviewedPart(2025, "2B"),
    },
    {
      section: "Section II Part A",
      item: {
        number: "2C",
        page: "printed p.4; PDF p.4; scoring guidelines PDF p.9",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.1.13.B", "ap.1.14.C"],
      archetypeIds: ["function.model-assumptions", "function.domain-range"],
      demand:
        "Explain how a quadratic model's maximum sets a boundary for its domain when the modeled total can never decrease",
      ...reviewedPart(2025, "2C"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "3A",
        page: "printed p.6; PDF p.6; scoring guidelines PDF pp.10-11",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.3.7.A", "ap.3.1.B"],
      archetypeIds: ["trig.sinusoid-model"],
      demand:
        "From a description of a fast vibration, give coordinates for the maxima, minimum and midline crossings marked on an unscaled sinusoid graph",
      ...reviewedPart(2025, "3A"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "3B",
        page: "printed p.6; PDF p.6; scoring guidelines PDF pp.11-12",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.3.7.A", "ap.3.6.A"],
      archetypeIds: ["trig.sinusoid-model", "trig.sinusoid-features"],
      demand:
        "Find the constants of a model a sin(b(t + c)) + d from a frequency in cycles per second, for motion that starts at its highest point",
      ...reviewedPart(2025, "3B"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "3C",
        page: "printed p.6; PDF p.6; scoring guidelines PDF p.13",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.1.1.A", "ap.1.1.B"],
      archetypeIds: ["function.concavity", "function.graph-shape"],
      demand:
        "On an interval of a graphed sinusoid, choose the sign and direction of the function, then give its concavity and whether its rate of change increases",
      ...reviewedPart(2025, "3C"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "4A",
        page: "printed p.7; PDF p.7; scoring guidelines PDF pp.14-15",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.2.13.A", "ap.3.10.A"],
      archetypeIds: ["logarithm.solve", "trig.equation"],
      demand:
        "Solve a logarithmic equation with a coefficient, and solve a squared-cosine equation on part of a turn, showing the work",
      ...reviewedPart(2025, "4A"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "4B",
        page: "printed p.7; PDF p.7; scoring guidelines PDF pp.16-17",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.2.12.A", "ap.3.12.A", "ap.3.11.A"],
      archetypeIds: ["logarithm.properties", "trig.expression-rewrite"],
      demand:
        "Combine a logarithm and a multiple of a logarithm into one base-2 logarithm, and rewrite a quotient with cosecant and tangent so tangent appears once",
      ...reviewedPart(2025, "4B"),
    },
    {
      section: "Section II Part B",
      item: {
        number: "4C",
        page: "printed p.7; PDF p.7; scoring guidelines PDF p.17",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.2.13.A"],
      archetypeIds: ["logarithm.solve", "nonlinear.quadratic"],
      demand:
        "Find all zeros of an exponential expression that is quadratic in e^x, rejecting the factor that has no solution",
      ...reviewedPart(2025, "4C"),
    },
  ],
);
