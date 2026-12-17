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
    retrievedAt: "2026-12-16",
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
      standards: ["ap.2.7.A"],
      archetypeIds: ["function.composition", "nonlinear.input-output"],
      demand:
        "From a graphed function and an exponential rule, evaluate a composition at a point and find every input where the graphed function takes a given value",
      status: "partial",
      templateIds: ["composition-value"],
      limitations:
        "composition-value draws both functions from two graphs or one table with integer results; here the inner value is read from a graph and the outer rule is a decimal exponential needing a calculator. Finding all three inputs with one output on a graph that is not one-to-one is not practiced.",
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
      status: "partial",
      templateIds: ["exponential-target-time", "function-graph-features"],
      limitations:
        "exponential-target-time solves for when a model reaches a target, rounded to hundredths, and function-graph-features chooses exponential end behavior written with arrows. Writing the limit in limit notation as part of a constructed response has no protocol.",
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
      status: "partial",
      templateIds: ["trig-inverse-why-restrict", "inverse-expression"],
      limitations:
        "trig-inverse-why-restrict chooses the reason that inputs sharing an output block an inverse, but only for sine, cosine and tangent, and inverse-expression picks a domain that makes a quadratic one-to-one. A written reason about a general graph citing specific points has no protocol.",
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
      status: "missing",
      templateIds: [],
      limitations:
        "No family builds or uses a logarithmic model. Exponential families find parameters from two points, but none substitutes data into a + b ln(t + 1), and the two written equations are shown work with no protocol.",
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
      status: "partial",
      templateIds: ["average-rate-steps", "average-rate-formula"],
      limitations:
        "average-rate-steps enters a difference, an interval and a rate as structured work, and average-rate-formula gives the rate from a rule. Estimating a value with the secant line is not practiced, and explaining from concavity why the secant lies below the curve is a written explanation with no protocol.",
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
      status: "missing",
      templateIds: [],
      limitations:
        "No family asks why a model fails beyond its data, and the answer is a written explanation scored by a rubric, which has no protocol.",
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
      status: "partial",
      templateIds: ["sinusoid-model", "sinusoid-parameters"],
      limitations:
        "sinusoid-model chooses a rule from a maximum, minimum, period and start, and sinusoid-parameters reads features from a rule or graph. Turning a description into the times and heights of quarter-period points and writing them as coordinate pairs is not practiced.",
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
      status: "partial",
      templateIds: [
        "sinusoid-model",
        "tide-cosine-equation",
        "sinusoid-parameters",
      ],
      limitations:
        "Families choose a whole sine or cosine rule from four options for motion that starts at a maximum, minimum or midline. Entering a, b, c and d, with the phase shift a sine form needs when the motion starts at a minimum, is not practiced.",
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
      status: "partial",
      templateIds: ["trig-one-to-one-intervals"],
      limitations:
        "trig-one-to-one-intervals picks intervals where sine or cosine only rises or falls. No family asks for the sign of the output on an interval, and none practices whether the rate of change increases or decreases (concavity), which earns the second point.",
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
      status: "partial",
      templateIds: ["exponential-log-solution", "inverse-trig-value"],
      limitations:
        "exponential-log-solution chooses an exact logarithmic solution and inverse-trig-value evaluates an inverse sine. Undoing an inverse sine to solve for x, and the shown work the scoring guidelines require, are not practiced.",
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
      status: "partial",
      templateIds: ["log-expand"],
      limitations:
        "log-expand chooses an expanded or condensed form; typing the single logarithm after multiplying coefficients and combining powers is not practiced. No family rewrites a trigonometric expression with the Pythagorean identity, secant and tangent.",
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
      status: "partial",
      templateIds: ["trig-equation-solutions", "inverse-trig-value"],
      limitations:
        "trig-equation-solutions solves or counts solutions on one turn, including a tangent of a double angle. Undoing the inverse cosine first and writing every solution with a period term, with shown work, are not practiced.",
    },
  ],
);
