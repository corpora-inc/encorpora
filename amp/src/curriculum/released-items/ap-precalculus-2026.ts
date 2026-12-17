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
    retrievedAt: "2026-12-16",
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
    labeledBy: "agent:ap-precalculus-first-pass",
    labeledAt: "2026-12-16",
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
      status: "partial",
      templateIds: ["composition-value", "inverse-value"],
      limitations:
        "composition-value uses two graphs or tables with integer results, and inverse-value reads an input for an output on a one-to-one graph. A graph feeding a decimal logarithmic rule, evaluated by calculator with shown work, is not practiced.",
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
      status: "partial",
      templateIds: [
        "log-equation",
        "function-graph-features",
        "one-sided-behavior-choice",
      ],
      limitations:
        "log-equation solves exact logarithmic equations, function-graph-features names the vertical asymptote of a logarithm, and one-sided-behavior-choice chooses one-sided behavior of rational functions with arrows. A decimal solve and a written one-sided limit of a logarithm are not practiced.",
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
      status: "partial",
      templateIds: ["trig-inverse-why-restrict", "inverse-expression"],
      limitations:
        "trig-inverse-why-restrict chooses the reason a restricted sine, cosine or tangent is one-to-one (it only rises or falls), and inverse-expression restricts a quadratic. A written reason about a general graph that cites its points has no protocol.",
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
      status: "partial",
      templateIds: ["exponential-model-rule", "sat-fn-exponential-choice"],
      limitations:
        "Families choose an exponential rule from a start value and a factor, or from values that include the start. Solving for b from two later values by a root, entering decimals, and the written equations are not practiced.",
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
      status: "partial",
      templateIds: ["average-rate-steps", "average-rate-formula"],
      limitations:
        "average-rate-steps enters a difference, an interval and a rate as structured work, and average-rate-formula gives the rate from values. Estimating a value with the secant line is not practiced, and explaining from concavity why the secant lies above the curve is a written explanation with no protocol.",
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
      status: "partial",
      templateIds: ["context-domain-range", "exponential-target-time"],
      limitations:
        "context-domain-range chooses a domain that ends when a linear quantity runs out, and exponential-target-time finds when a model reaches a value. Explaining in words that the domain ends where the model reaches the threshold has no protocol.",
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
      status: "partial",
      templateIds: ["sinusoid-model", "sinusoid-parameters"],
      limitations:
        "sinusoid-model chooses a rule from a maximum, minimum, period and start, and sinusoid-parameters reads features from a rule or graph. Turning a description into the times and heights of quarter-period points and writing coordinate pairs is not practiced.",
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
      status: "partial",
      templateIds: [
        "sinusoid-model",
        "tide-cosine-equation",
        "sinusoid-parameters",
      ],
      limitations:
        "Families choose a whole sine or cosine rule from four options. Entering a, b, c and d, with the phase shift the sine form needs for this starting position, is not practiced.",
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
      status: "partial",
      templateIds: ["trig-one-to-one-intervals"],
      limitations:
        "trig-one-to-one-intervals picks intervals where sine or cosine only rises or falls. No family asks for the sign of the output on an interval, and none practices concavity or whether the rate of change increases, which earns the second point.",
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
      status: "partial",
      templateIds: ["log-equation", "same-base-equation"],
      limitations:
        "log-equation and same-base-equation practice these solves by number entry, but same-base practice uses whole-number bases rather than e. The shown work the scoring guidelines require is not assessed.",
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
      status: "partial",
      templateIds: ["product-of-powers-exponent"],
      limitations:
        "product-of-powers-exponent finds the exponent of a product of powers of x with integer exponents; linear expressions in the exponent and a typed power are not practiced. No family rewrites with the double-angle identity and secant.",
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
      status: "partial",
      templateIds: ["trig-equation-solutions"],
      limitations:
        "trig-equation-solutions solves or counts solutions of sine, cosine and tangent equations on one turn. Taking both square roots, scaling the interval for a triple angle, and the shown work are not practiced.",
    },
  ],
);
