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
    retrievedAt: "2026-12-16",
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
    labeledBy: "agent:ap-precalculus-first-pass",
    labeledAt: "2026-12-16",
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
      status: "partial",
      templateIds: ["composition-value", "inverse-value"],
      limitations:
        "composition-value takes both functions from tables or graphs with integer results, and inverse-value reads an inverse value from a table. A decimal cubic rule evaluated by calculator, and the shown work the guidelines credit, are not practiced.",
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
      status: "partial",
      templateIds: ["polynomial-behavior-description", "cubic-graph-statement"],
      limitations:
        "polynomial-behavior-description states end behavior in words for factored rules and cubic-graph-statement chooses it with arrows from a graph. Approximating the zeros of an unfactorable cubic by calculator, and writing the limit, are not practiced.",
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
      status: "partial",
      templateIds: ["linear-or-exponential", "residual-function-fit"],
      limitations:
        "linear-or-exponential and residual-function-fit choose the model type from a table, with equal differences or ratios named in the choice. The written reason that cites table values has no protocol.",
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
      status: "partial",
      templateIds: ["quadratic-from-data"],
      limitations:
        "quadratic-from-data chooses the equation of a parabola through three points. Writing the three equations and entering the coefficients as decimals are shown work with no protocol.",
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
      status: "partial",
      templateIds: ["average-rate-steps", "average-rate-formula"],
      limitations:
        "average-rate-steps enters a difference, an interval and a rate as structured work, and average-rate-formula gives the rate from values. Estimating a value with the secant line is not practiced, and explaining from concavity why the secant lies below the curve is a written explanation with no protocol.",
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
      status: "missing",
      templateIds: [],
      limitations:
        "No family relates a model's extreme value to where it stops fitting its context; context-domain-range only picks the domain of linear contexts. The answer is a written explanation with no protocol.",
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
      status: "partial",
      templateIds: ["sinusoid-model", "sinusoid-parameters"],
      limitations:
        "sinusoid-model chooses a rule from a maximum, minimum, period and start, and sinusoid-parameters reads features from a rule or graph. Turning a frequency into the times of quarter-period points and writing coordinate pairs is not practiced.",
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
      status: "partial",
      templateIds: [
        "sinusoid-model",
        "tide-cosine-equation",
        "sinusoid-parameters",
      ],
      limitations:
        "Families choose a whole sine or cosine rule from four options with whole-number periods. Converting a frequency to b, and entering a, b, c and d with the phase shift a sine form needs when the motion starts at a maximum, are not practiced.",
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
      status: "partial",
      templateIds: ["trig-one-to-one-intervals"],
      limitations:
        "trig-one-to-one-intervals picks intervals where sine or cosine only rises or falls. No family asks for the sign of the output on an interval, and none practices concavity or whether the rate of change increases, which earns the second point.",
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
      status: "partial",
      templateIds: ["log-equation", "trig-equation-solutions"],
      limitations:
        "log-equation solves logarithmic equations by number entry and trig-equation-solutions solves first-power sine or cosine equations on one turn. A squared cosine with the root sign decided by the interval, and the shown work the guidelines require, are not practiced.",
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
      status: "partial",
      templateIds: ["log-expand"],
      limitations:
        "log-expand chooses an expanded or condensed form; typing the single logarithm is not practiced. No family rewrites a trigonometric expression with the Pythagorean identity and cosecant.",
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
      status: "partial",
      templateIds: ["solve-justify-quadratic", "exponential-log-solution"],
      limitations:
        "solve-justify-quadratic factors a quadratic with reasons and exponential-log-solution solves a one-term exponential equation. Substituting for e^x, rejecting the negative root and finishing with a logarithm in one chain is not practiced.",
    },
  ],
);
