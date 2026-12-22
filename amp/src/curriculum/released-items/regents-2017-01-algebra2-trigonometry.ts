import { defineLedger } from "./types";

/** Every mathematics item of the January 2017 Algebra 2/Trigonometry Regents
 * Examination, one of the last administrations on New York's 2005 Mathematics
 * Core Curriculum, labeled once. The rating guide's map to the core curriculum
 * states only a content strand per question, recorded as ny2005.<strand>. */
const at = (number: string, page: number) => ({
  number,
  page: `printed p.${page}; PDF p.${page}; standard map rating guide PDF p.13`,
});
const NSO = "ny2005.number-sense-and-operations";
const ALG = "ny2005.algebra";
const MEAS = "ny2005.measurement";
const STAT = "ny2005.statistics-and-probability";
const SHOWN = "The rating guide credits shown work, which AMP does not score.";

export const regentsAlgebra2Trigonometry2017January = defineLedger(
  {
    id: "regents-2017-01-algebra2-trigonometry",
    test: "New York Regents Algebra 2/Trigonometry",
    form: "January 2017 administration",
    url: "https://www.nysedregents.org/a2trig/117/trig12017-exam.pdf",
    edition:
      "January 2017 Regents Examination in Algebra 2/Trigonometry, one of the last administrations of the exam on New York's 2005 Mathematics Core Curriculum",
    retrievedAt: "2026-12-16",
    sha256: "80455ec08f58cb6e6feaca16f0270561d14c04ddf76a546ae5b810de26832cec",
    supplements: [
      {
        role: "rating guide with map to the core curriculum",
        url: "https://www.nysedregents.org/a2trig/117/trig12017-rg.pdf",
        sha256:
          "06f4c232b67389b218f9fcda2e287a6880711699cd86027f662fc6640958b4ca",
      },
    ],
    complete: true,
  },
  {
    labeledBy: "agent:regents-trig-first-pass",
    labeledAt: "2026-12-16",
    calculator: "permitted",
  },
  [
    {
      section: "Part I",
      item: at("1", 2),
      responseFormat: "choice",
      standards: [MEAS],
      archetypeIds: ["circle.angle-units"],
      demand:
        "Convert an angle of more than one full turn from degrees to radians",
      status: "covered",
      templateIds: ["sat-entry-radian-conversion", "degree-radian-conversion"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("2", 2),
      responseFormat: "choice",
      standards: [STAT],
      archetypeIds: ["study.scope"],
      demand:
        "Choose the survey method whose sample gives the least biased conclusion about its population",
      status: "covered",
      templateIds: ["representative-sample-choice", "report-flaw-critique"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("3", 2),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["expression.factor"],
      demand:
        "Factor a quartic trinomial in x squared completely into four linear factors",
      status: "covered",
      templateIds: ["polynomial-factoring-patterns", "structure-rewrite"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("4", 2),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["nonlinear.system", "equation.solution-point"],
      demand:
        "Choose the ordered pair that satisfies both a line and a quadratic relation that subtracts squared terms",
      status: "partial",
      templateIds: ["circle-line-system", "solution-point-choice"],
      limitations:
        "circle-line-system solves a circle with a line and solution-point-choice tests points on one graph; a system whose quadratic is a difference of squared terms, not a circle, is not practiced.",
    },
    {
      section: "Part I",
      item: at("5", 3),
      responseFormat: "choice",
      standards: [STAT],
      archetypeIds: ["probability.combinations"],
      demand:
        "Choose the counting expression for the number of unordered groups of three taken from a mixed team",
      status: "partial",
      templateIds: ["combination-count", "permutation-count"],
      limitations:
        "combination-count enters the number of unordered selections; choosing the nCr expression from permutation and product-of-counts expressions is not practiced.",
    },
    {
      section: "Part I",
      item: at("6", 3),
      responseFormat: "choice",
      standards: [STAT],
      archetypeIds: ["distribution.normal"],
      demand:
        "Choose the interval holding about 68 percent of a normal distribution from its mean and standard deviation",
      status: "covered",
      templateIds: ["normal-model-rule"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("7", 3),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["expression.radical", "expression.exponent-rules"],
      demand:
        "Rewrite a product of two whole numbers raised to half-integer powers as one power",
      status: "partial",
      templateIds: [
        "rational-exponent-product",
        "rg-rational-exponent-forms",
        "common-base-exponential",
      ],
      limitations:
        "The families combine rational powers of one variable base and rewrite 9 and 27 as powers of 3 inside equations; simplifying a product of numeric bases with fractional exponents to one power of 3 is not practiced as such.",
    },
    {
      section: "Part I",
      item: at("8", 3),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["trig.inverse"],
      demand:
        "Find the ratio of an inverse cosine and an inverse tangent at special arguments",
      status: "covered",
      templateIds: ["inverse-trig-value"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("9", 3),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["sequence.sigma-notation"],
      demand:
        "Decide which of four sigma expressions does not produce a listed sum of even numbers",
      status: "covered",
      templateIds: ["sigma-notation-represent", "series-recursion"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("10", 4),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["expression.radical-simplify"],
      demand:
        "Distribute a radical with a fractional coefficient over a binomial of radical terms and simplify",
      status: "partial",
      templateIds: ["multiply-square-roots", "simplify-square-root"],
      limitations:
        "multiply-square-roots multiplies two numeric radical monomials; distributing over a binomial with variable coefficients and simplifying both products is not practiced.",
    },
    {
      section: "Part I",
      item: at("11", 4),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["logarithm.solve", "logarithm.properties"],
      demand:
        "Solve an equation that sets a difference of two base-3 logarithms equal to a whole number",
      status: "covered",
      templateIds: ["log-equation", "log-expand"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("12", 4),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["function.identify"],
      demand:
        "Decide which of four equations does not define y as a function of x",
      status: "covered",
      templateIds: ["function-relation-test"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("13", 4),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["trig.triangle-area", "measure.area"],
      demand:
        "Find a parallelogram's area from two adjacent sides and the angle between them",
      status: "partial",
      templateIds: ["trig-triangle-area", "geo-sas-triangle-area"],
      limitations:
        "The families find a triangle's area from two sides and the included angle; doubling it for a parallelogram, with one side given as a radical, is not practiced.",
    },
    {
      section: "Part I",
      item: at("14", 4),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["nonlinear.transform"],
      demand:
        "Find where a function's maximum point moves when the input is shifted",
      status: "partial",
      templateIds: ["transform-point", "shift-function-notation"],
      limitations:
        "transform-point enters the new x-coordinate of a point under f(x + c); choosing the moved maximum among ordered pairs, some also moved vertically, is not practiced as a choice.",
    },
    {
      section: "Part I",
      item: at("15", 4),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["sequence.rule-forms", "sequence.geometric"],
      demand:
        "Choose the explicit rule of a geometric sequence with a negative ratio from its first terms",
      status: "covered",
      templateIds: ["geometric-rule-forms", "geometric-signed-term"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("16", 5),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["expression.rational"],
      demand: "Add two rational expressions whose denominators are opposites",
      status: "partial",
      templateIds: ["rational-expression-operation"],
      limitations:
        "rational-expression-operation combines fractions over unlike denominators such as x and x + c; denominators that are opposites, so the sum is 0, are not practiced.",
    },
    {
      section: "Part I",
      item: at("17", 5),
      responseFormat: "choice",
      standards: [NSO],
      archetypeIds: ["complex.arithmetic"],
      demand: "Multiply two complex numbers whose real parts are radicals",
      status: "partial",
      templateIds: ["complex-multiplication"],
      limitations:
        "complex-multiplication uses integer parts; real parts that are multiples of a square root, giving an imaginary part with a radical, are not practiced.",
    },
    {
      section: "Part I",
      item: at("18", 5),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["nonlinear.root-relations"],
      demand:
        "Choose the quadratic equation whose roots have a given fractional sum and product",
      status: "covered",
      templateIds: ["quadratic-root-relations"],
      limitations:
        "quadratic-root-relations states a fractional sum and product of the two solutions and chooses the equation, with the coefficients swapped or a sign reversed in the other choices.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      section: "Part I",
      item: at("19", 5),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["function.domain-range"],
      demand:
        "Find the range of a scaled and shifted absolute-value function from its rule",
      status: "covered",
      templateIds: ["rule-domain-range"],
      limitations:
        "rule-domain-range finds the range of a scaled, shifted absolute-value or vertex-form quadratic rule from the rule alone, with no graph.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      section: "Part I",
      item: at("20", 5),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["equation.solution-point", "exponential.graph-features"],
      demand:
        "Decide which point lies on the graph of an exponential function whose base is a parameter",
      status: "partial",
      templateIds: ["solution-point-choice", "function-graph-features"],
      limitations:
        "solution-point-choice tests points on graphs of numeric rules; a rule whose base is a parameter, checked symbolically at x = 1, is not practiced.",
    },
    {
      section: "Part I",
      item: at("21", 5),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["trig.identity", "circle.unit-trig"],
      demand:
        "Find the product of cosecant and cotangent of a second-quadrant angle from its sine",
      status: "partial",
      templateIds: ["trig-identity-value", "tangent-quadrant-cosine"],
      limitations:
        "The families find sine, cosine or tangent from another ratio and a quadrant; the reciprocal functions cosecant and cotangent, and their product, are not practiced.",
    },
    {
      section: "Part I",
      item: at("22", 6),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["circle.arc-sector", "circle.angle-units"],
      demand:
        "Find the central angle and arc length pair, in degrees or radians, that is wrong for a given radius",
      status: "partial",
      templateIds: ["arc-length-coefficient", "radian-arc-ratio"],
      limitations:
        "The families find an arc length from a degree angle and an angle in radians from an arc; checking four angle and arc pairs, two of them in radians, for the wrong one is not practiced.",
    },
    {
      section: "Part I",
      item: at("23", 6),
      responseFormat: "choice",
      standards: [STAT],
      archetypeIds: ["probability.permutations"],
      demand:
        "Count four-letter arrangements of six distinct letters with no letter repeated",
      status: "covered",
      templateIds: ["permutation-count"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("24", 6),
      responseFormat: "choice",
      standards: [STAT],
      archetypeIds: ["univariate.compare-distributions", "univariate.spread"],
      demand:
        "Compare the means and spreads of two four-score data sets to choose the true statement",
      status: "partial",
      templateIds: [
        "compare-distributions-choice",
        "standard-deviation-compare",
        "mean-data",
      ],
      limitations:
        "The families compare medians and interquartile ranges from box plots and standard deviations of evenly spaced sets; computing and comparing means, ranges and population standard deviations of two raw lists is not practiced.",
    },
    {
      section: "Part I",
      item: at("25", 6),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["triangle.trig-ratio"],
      demand:
        "Find an acute angle of a right triangle from its hypotenuse and the opposite leg, to the nearest minute",
      status: "partial",
      templateIds: ["trig-context-triangle", "trig-ratio"],
      limitations:
        "trig-context-triangle finds an angle from two sides to the nearest tenth of a degree; giving the angle in degrees and minutes is not practiced.",
    },
    {
      section: "Part I",
      item: at("26", 7),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["function.composition", "function.inverse"],
      demand: "Compose a linear function with its given inverse",
      status: "covered",
      templateIds: ["composition-expression", "inverse-expression"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("27", 7),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["function.inverse", "logarithm.graph"],
      demand:
        "Choose the graph of the inverse of a drawn decreasing exponential curve",
      status: "partial",
      templateIds: ["log-base-fraction-graph", "inverse-expression"],
      limitations:
        "log-base-fraction-graph chooses the graph of a logarithm with a base below 1 from its rule; reflecting a given graph across y = x to find its inverse's graph is not practiced.",
    },
    {
      section: "Part II",
      item: at("28", 8),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["exponential.context"],
      demand:
        "Evaluate a base-e growth model after a time given in other units, to the nearest integer",
      status: "partial",
      templateIds: ["exponential-model-value", "compound-growth"],
      limitations: `exponential-model-value evaluates models with numeric bases and compound-growth uses base e only for continuous compounding by choice. ${SHOWN}`,
    },
    {
      section: "Part II",
      item: at("29", 9),
      responseFormat: "constructed",
      standards: [NSO],
      archetypeIds: ["expression.radical"],
      demand:
        "Evaluate a fraction raised to a negative two-thirds power exactly",
      status: "partial",
      templateIds: ["rational-power", "rg-rational-exponent-forms"],
      limitations: `rational-power enters and rg-rational-exponent-forms chooses the exact value of a fraction to a negative rational power. ${SHOWN}`,
    },
    {
      section: "Part II",
      item: at("30", 9),
      responseFormat: "constructed",
      standards: [NSO],
      archetypeIds: ["complex.form", "complex.arithmetic"],
      demand:
        "Write the conjugate of a number containing the square root of a negative non-square in a + bi form",
      status: "partial",
      templateIds: ["complex-parts", "complex-conjugate-division"],
      limitations: `complex-parts writes roots of negative perfect squares and complex-conjugate-division names a conjugate; simplifying the root of a negative non-square to i times a simplified radical is not practiced. ${SHOWN}`,
    },
    {
      section: "Part II",
      item: at("31", 10),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["expression.exponent-rules"],
      demand:
        "Simplify a quotient of two-variable monomials with negative exponents using only positive exponents",
      status: "partial",
      templateIds: ["quotient-of-powers-exponent", "negative-integer-power"],
      limitations: `The families divide powers of one base and evaluate negative powers by entry; writing a simplified two-variable quotient with a coefficient has no protocol. ${SHOWN}`,
    },
    {
      section: "Part II",
      item: at("32", 11),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["sequence.series-sum", "sequence.arithmetic"],
      demand:
        "Total the seats in a hall whose rows each hold a fixed number more than the row before",
      status: "partial",
      templateIds: ["series-recursion", "arithmetic-distant-term"],
      limitations: `series-recursion chooses the sum of an arithmetic series, including rows of seats; entering the total has no protocol. ${SHOWN}`,
    },
    {
      section: "Part II",
      item: at("33", 12),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["function.composition"],
      demand:
        "Write a composition of a squaring function and a shift, applied to a shifted input, as a polynomial",
      status: "partial",
      templateIds: ["composition-expression"],
      limitations: `composition-expression chooses the expression for a composition of two functions; composing at a shifted input and typing the polynomial have no protocol. ${SHOWN}`,
    },
    {
      section: "Part II",
      item: at("34", 13),
      responseFormat: "graph/drag",
      standards: [ALG],
      archetypeIds: ["circle.standard-position", "circle.unit-trig"],
      demand:
        "Sketch an angle in standard position and rewrite its cosine using its reference angle",
      status: "partial",
      templateIds: ["reference-angle-standard-position", "trig-symmetry-value"],
      limitations:
        "reference-angle-standard-position names the quadrant and reference angle by choice; sketching the angle and writing the cosine as the negative cosine of a positive acute angle have no protocol.",
    },
    {
      section: "Part II",
      item: at("35", 14),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["nonlinear.polynomial-inequality"],
      demand:
        "Solve a quadratic inequality algebraically and give the solution as a disjunction",
      status: "partial",
      templateIds: ["polynomial-inequality-solve", "solve-justify-quadratic"],
      limitations: `polynomial-inequality-solve chooses interval solutions of mostly factored inequalities; factoring the trinomial, testing the intervals and writing the disjunction have no protocol. ${SHOWN}`,
    },
    {
      section: "Part III",
      item: at("36", 15),
      responseFormat: "constructed",
      standards: [STAT],
      archetypeIds: [
        "bivariate.regression-compute",
        "bivariate.correlation-coefficient",
      ],
      demand:
        "Write a linear regression equation from a table to three decimals and state the correlation's strength and direction",
      status: "covered",
      templateIds: ["regression-fit-compute", "correlation-choice"],
      limitations:
        "regression-fit-compute (structured-work-v1) enters the slope, the intercept and the correlation coefficient of a line fit to a table of five or six pairs, then chooses the strength and direction the coefficient shows. The type supplies the means and distances and takes exact decimals; the item uses eleven pairs, a calculator and three decimals.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      section: "Part III",
      item: at("37", 16),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["nonlinear.system", "nonlinear.rational-radical"],
      demand:
        "Solve algebraically a system of a proportion and a linear equation that has two solutions",
      status: "partial",
      templateIds: ["nonlinear-system-solve", "sat-entry-rational-equation"],
      limitations: `The families solve a line with a parabola or circle and a proportion of two binomial fractions; substituting a line into a proportion, solving the quadratic and pairing both solutions have no protocol. ${SHOWN}`,
    },
    {
      section: "Part III",
      item: at("38", 17),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["quadratic.context", "nonlinear.quadratic"],
      demand:
        "Find algebraically when a quadratic height model reaches a given height",
      status: "partial",
      templateIds: ["sat-entry-quadratic-context", "solve-justify-quadratic"],
      limitations: `The families find a landing or peak time and justify factoring a monic quadratic; setting the height equal to a nonzero value and solving a nonmonic quadratic with a repeated decimal root are not practiced. ${SHOWN}`,
    },
    {
      section: "Part IV",
      item: at("39", 18),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["trig.oblique-triangle", "vector.resultant"],
      demand:
        "Find the resultant of two forces at a given angle and the angle between the resultant and the smaller force",
      status: "partial",
      templateIds: ["oblique-triangle-solve", "triangle-law-reasoning"],
      limitations:
        "oblique-triangle-solve (structured-work-v1) enters the interior angle and the resultant magnitude of two forces as exact steps; the second part, the angle between the resultant and the smaller force by the law of sines, is not practiced in this context.",
    },
  ],
);
