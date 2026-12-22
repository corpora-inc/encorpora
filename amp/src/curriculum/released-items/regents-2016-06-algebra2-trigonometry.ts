import { defineLedger } from "./types";

/** Every mathematics item of the June 2016 Algebra 2/Trigonometry Regents
 * Examination, one of the last administrations on New York's 2005 Mathematics
 * Core Curriculum, labeled once. The rating guide's map to the core curriculum
 * states only a content strand per question, recorded as ny2005.<strand>. */
const at = (number: string, page: number) => ({
  number,
  page: `printed p.${page}; PDF p.${page}; standard map rating guide PDF p.12`,
});
const NSO = "ny2005.number-sense-and-operations";
const ALG = "ny2005.algebra";
const MEAS = "ny2005.measurement";
const STAT = "ny2005.statistics-and-probability";
const SHOWN = "The rating guide credits shown work, which AMP does not score.";

export const regentsAlgebra2Trigonometry2016June = defineLedger(
  {
    id: "regents-2016-06-algebra2-trigonometry",
    test: "New York Regents Algebra 2/Trigonometry",
    form: "June 2016 administration",
    url: "https://www.nysedregents.org/a2trig/616/trig62016-exam.pdf",
    edition:
      "June 2016 Regents Examination in Algebra 2/Trigonometry, one of the last administrations of the exam on New York's 2005 Mathematics Core Curriculum",
    retrievedAt: "2026-12-16",
    sha256: "cda6b1ee65affa8e134992e3b451fba7f1a863280f419b15e6b81e6712596bc0",
    supplements: [
      {
        role: "rating guide with map to the core curriculum",
        url: "https://www.nysedregents.org/a2trig/616/trig62016-rg.pdf",
        sha256:
          "e0cd6a356f35db2df2b41e43f01868841187945742139c691ab73ee5a0dec113",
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
      standards: [NSO],
      archetypeIds: ["complex.form", "expression.radical-simplify"],
      demand:
        "Simplify a fraction times the square root of a negative non-square number",
      status: "partial",
      templateIds: ["complex-parts", "simplify-square-root"],
      limitations:
        "complex-parts writes roots of negative perfect squares and simplify-square-root simplifies positive radicands; simplifying the root of a negative non-square and scaling it by a fraction are not practiced together.",
    },
    {
      section: "Part I",
      item: at("2", 2),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["trig.triangle-area"],
      demand:
        "Find a triangle's area from two sides and an obtuse included angle, to the nearest tenth",
      status: "covered",
      templateIds: ["trig-triangle-area", "geo-sas-triangle-area"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("3", 2),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["expression.radical-simplify"],
      demand:
        "Rationalize a denominator that is a whole number minus a square root",
      status: "covered",
      templateIds: ["rationalize-radical-denominator"],
      limitations:
        "rationalize-radical-denominator (binomial denominator) rationalizes a whole number over a whole number plus or minus a square root by its conjugate and chooses the simplified form.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      section: "Part I",
      item: at("4", 3),
      responseFormat: "choice",
      standards: [STAT],
      archetypeIds: ["probability.binomial"],
      demand:
        "Choose the expression for the probability of exactly eight correct guesses in ten four-choice questions",
      status: "missing",
      templateIds: [],
      limitations:
        "No family practices binomial probability: combination-count counts selections and independent-event families multiply probabilities, but nothing combines them for exactly k successes in n trials.",
    },
    {
      section: "Part I",
      item: at("5", 3),
      responseFormat: "choice",
      standards: [NSO],
      archetypeIds: ["sequence.sigma-notation", "circle.unit-trig"],
      demand:
        "Evaluate a constant times a sigma sum whose terms are cosines of special angles",
      status: "partial",
      templateIds: [
        "series-recursion",
        "special-angle-exact-value",
        "sigma-notation-represent",
      ],
      limitations:
        "series-recursion evaluates sigma sums of linear terms and special-angle-exact-value gives single cosines; a sum whose terms are cosines of angles that change with the index is not practiced.",
    },
    {
      section: "Part I",
      item: at("6", 3),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["function.domain-range", "function.piecewise"],
      demand:
        "Find the domain of a step relation from its graph with open and closed endpoints",
      status: "covered",
      templateIds: ["graph-domain-range"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("7", 4),
      responseFormat: "choice",
      standards: [STAT],
      archetypeIds: ["probability.permutations"],
      demand:
        "Count the ways to fill three distinct offices from the members of a club",
      status: "covered",
      templateIds: ["permutation-count"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("8", 4),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["nonlinear.input-output"],
      demand:
        "Decide which polynomial rule takes a stated value at a negative input",
      status: "partial",
      templateIds: ["function-evaluation", "solution-point-choice"],
      limitations:
        "function-evaluation enters the value of one given rule; testing four cubic and quartic rules at a negative input to choose the one with a stated value is not practiced.",
    },
    {
      section: "Part I",
      item: at("9", 4),
      responseFormat: "choice",
      standards: [NSO],
      archetypeIds: ["expression.polynomial"],
      demand: "Multiply a quadratic trinomial by a linear binomial",
      status: "covered",
      templateIds: ["polynomial-multiplication"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("10", 4),
      responseFormat: "choice",
      standards: [STAT],
      archetypeIds: ["study.scope"],
      demand:
        "Choose the group to sample at random so that a school survey represents all students",
      status: "covered",
      templateIds: ["representative-sample-choice"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("11", 5),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["expression.exponent-rules", "logarithm.solve"],
      demand:
        "Solve an exponential equation by rewriting powers of 8 and 16 with base 2",
      status: "covered",
      templateIds: ["common-base-exponential", "same-base-equation"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("12", 5),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["function.identify"],
      demand: "Decide which relation written in set notation is not a function",
      status: "covered",
      templateIds: ["function-relation-test"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("13", 5),
      responseFormat: "choice",
      standards: [STAT],
      archetypeIds: ["bivariate.correlation-coefficient"],
      demand:
        "Interpret a correlation coefficient close to negative one for a linear regression",
      status: "covered",
      templateIds: ["correlation-choice", "correlation-causation-choice"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("14", 5),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["circle.standard-position"],
      demand:
        "Choose the angle that is coterminal with a second-quadrant angle",
      status: "covered",
      templateIds: ["reference-angle-standard-position"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("15", 6),
      responseFormat: "choice",
      standards: [NSO],
      archetypeIds: ["complex.form"],
      demand:
        "Simplify a power of i whose exponent is four times a whole number plus three",
      status: "partial",
      templateIds: ["complex-parts", "powers-of-i-sum"],
      limitations:
        "complex-parts and powers-of-i-sum simplify numeric powers of i; an exponent written with a variable, which needs the cycle of four in general, is not practiced.",
    },
    {
      section: "Part I",
      item: at("16", 6),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["nonlinear.rational-radical", "nonlinear.quadratic"],
      demand:
        "Solve an equation with a constant over x that becomes a quadratic, and choose its solution set",
      status: "partial",
      templateIds: [
        "sat-entry-rational-equation",
        "rational-equation-one-denominator",
      ],
      limitations:
        "The families solve one-denominator equations that become linear and quotients set equal to zero; clearing x to reach a quadratic with two solutions, chosen as a set, is not practiced.",
    },
    {
      section: "Part I",
      item: at("17", 6),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["triangle.uniqueness", "trig.oblique-triangle"],
      demand:
        "Decide from side-side-angle data whether an angle of the triangle can be acute, obtuse or either",
      status: "partial",
      templateIds: ["oblique-triangle-solve"],
      limitations:
        "AMP counts the triangles that fit side-side-angle data and finds angles; deciding whether the angle can be acute, obtuse or either is not asked.",
    },
    {
      section: "Part I",
      item: at("18", 6),
      responseFormat: "choice",
      standards: [MEAS],
      archetypeIds: ["circle.angle-units"],
      demand:
        "Convert an angle in degrees and minutes to radians, to the nearest thousandth",
      status: "partial",
      templateIds: ["sat-entry-radian-conversion", "degree-radian-conversion"],
      limitations:
        "The families convert whole-degree angles to multiples of pi; converting minutes to a decimal degree and giving a decimal radian measure to the nearest thousandth are not practiced.",
    },
    {
      section: "Part I",
      item: at("19", 7),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["function.inverse", "function.composition"],
      demand: "Evaluate a function composed with its own inverse at a number",
      status: "partial",
      templateIds: ["inverse-value", "composition-value", "inverse-expression"],
      limitations:
        "The families find inverse values and evaluate compositions separately; using that a function of its inverse returns the input, among choices that mix expressions with numbers, is not practiced.",
    },
    {
      section: "Part I",
      item: at("20", 7),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["circle.coordinate"],
      demand:
        "Choose the equation of a circle from its center and a point on the circle",
      status: "covered",
      templateIds: ["circle-equation"],
      limitations:
        "circle-equation gives a center and a point on the circle and chooses the full equation; the choices reverse the signs of the center, use the point as the center or add the legs without squaring.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      section: "Part I",
      item: at("21", 7),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["expression.exponent-rules", "expression.rational"],
      demand:
        "Simplify a difference of quotients of powers after substituting negative exponents",
      status: "partial",
      templateIds: ["quotient-of-powers-exponent", "negative-integer-power"],
      limitations:
        "The families divide powers of one base and evaluate negative powers; substituting negative exponents and writing a power minus its reciprocal as one fraction are not practiced.",
    },
    {
      section: "Part I",
      item: at("22", 7),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["expression.binomial-theorem"],
      demand:
        "Find a term named by its position in the expansion of a binomial power with a negative constant",
      status: "partial",
      templateIds: ["binomial-coefficient"],
      limitations:
        "binomial-coefficient finds the coefficient of a named power of x; locating the fourth term by its position and writing it with its power are not practiced.",
    },
    {
      section: "Part I",
      item: at("23", 8),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["nonlinear.root-count"],
      demand:
        "Choose a discriminant value that gives real, irrational and unequal roots",
      status: "partial",
      templateIds: ["quadratic-real-solution-count", "circle-line-system"],
      limitations:
        "The families count real solutions of a quadratic and classify a circle-line system's solutions as rational or irrational; reasoning from the discriminant's value alone, a positive non-square, is not practiced.",
    },
    {
      section: "Part I",
      item: at("24", 8),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["sequence.arithmetic", "sequence.rule-forms"],
      demand:
        "Choose the explicit rule of an arithmetic sequence from its first terms",
      status: "covered",
      templateIds: ["series-recursion", "arithmetic-distant-term"],
      limitations: "",
    },
    {
      section: "Part I",
      item: at("25", 8),
      responseFormat: "choice",
      standards: [STAT],
      archetypeIds: ["univariate.standard-deviation"],
      demand:
        "Find the sample standard deviation of scores given in a frequency table, to the nearest tenth",
      status: "missing",
      templateIds: [],
      limitations:
        "No family computes a standard deviation: standard-deviation-compare only compares spreads by inspection, and nothing takes a sample standard deviation of a frequency table with technology.",
    },
    {
      section: "Part I",
      item: at("26", 9),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["trig.identity"],
      demand:
        "Decide which of four forms of the Pythagorean identities is false",
      status: "partial",
      templateIds: ["trig-identity-value"],
      limitations:
        "trig-identity-value derives cosine squared plus sine squared equals 1 and the tangent-secant form in a multipart proof; judging rearranged forms, including the cotangent-cosecant identity, is not practiced.",
    },
    {
      section: "Part I",
      item: at("27", 9),
      responseFormat: "choice",
      standards: [ALG],
      archetypeIds: ["nonlinear.root-relations"],
      demand:
        "Choose the quadratic equation whose roots have a given negative fractional sum and a fractional product",
      status: "covered",
      templateIds: ["quadratic-root-relations"],
      limitations:
        "quadratic-root-relations states a fractional sum and product of the two solutions and chooses the equation, with the coefficients swapped or a sign reversed in the other choices.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      section: "Part II",
      item: at("28", 10),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["expression.factor"],
      demand:
        "Factor completely a cubic with a common monomial factor and a nonmonic trinomial factor",
      status: "partial",
      templateIds: [
        "nonmonic-quadratic-factorization",
        "greatest-monomial-factor",
        "rg-factor-completely",
      ],
      limitations: `The families choose complete factorizations with a common factor and a nonmonic trinomial; typing the factored form has no protocol. ${SHOWN}`,
    },
    {
      section: "Part II",
      item: at("29", 11),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["exponential.context", "exponential.form"],
      demand:
        "Find the value of a quarterly compounded investment after a number of years, to the nearest cent",
      status: "partial",
      templateIds: ["compound-growth", "exponential-model-value"],
      limitations: `compound-growth chooses a quarterly compounded balance to the nearest dollar and exponential-model-value enters annual compounding to the cent; entering a quarterly balance to the cent is not practiced. ${SHOWN}`,
    },
    {
      section: "Part II",
      item: at("30", 12),
      responseFormat: "constructed",
      standards: [STAT],
      archetypeIds: ["bivariate.regression-compute", "bivariate.nonlinear-fit"],
      demand:
        "Write an exponential regression equation from a table of daily counts, rounded to hundredths",
      status: "partial",
      templateIds: ["nonlinear-data-model"],
      limitations:
        "The family chooses a model type by residuals; computing an exponential regression by calculator and writing the equation have no protocol.",
    },
    {
      section: "Part II",
      item: at("31", 13),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["expression.rational"],
      demand:
        "Simplify a complex fraction whose parts share a binomial denominator",
      status: "partial",
      templateIds: [
        "rational-expression-operation",
        "rational-expression-simplify",
      ],
      limitations: `The families add and simplify rational expressions by choice; simplifying a complex fraction is not practiced. ${SHOWN}`,
    },
    {
      section: "Part II",
      item: at("32", 14),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["circle.arc-sector"],
      demand:
        "Find a circle's radius from an arc length and its central angle in radians",
      status: "partial",
      templateIds: ["radian-arc-ratio", "arc-length-coefficient"],
      limitations: `radian-arc-ratio finds the angle from an arc and a radius and arc-length-coefficient finds an arc from a degree angle; solving arc length equals radius times angle for the radius is not practiced. ${SHOWN}`,
    },
    {
      section: "Part II",
      item: at("33", 15),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["trig.sinusoid-features"],
      demand:
        "State the amplitude and period of a sine curve read from its graph",
      status: "partial",
      templateIds: ["sinusoid-parameters", "sinusoid-compare-rule"],
      limitations:
        "sinusoid-parameters reads amplitude and period from a rule and matches a rule to a graph by choice; stating both values read from a graph with a raised midline has no protocol.",
    },
    {
      section: "Part II",
      item: at("34", 16),
      responseFormat: "constructed",
      standards: [STAT],
      archetypeIds: ["distribution.normal"],
      demand:
        "Estimate how many members of a normally distributed group score between two values",
      status: "partial",
      templateIds: ["normal-probability", "normal-model-rule"],
      limitations: `normal-probability chooses a percent between two values or a count above one value; entering a count between two values is not practiced. ${SHOWN}`,
    },
    {
      section: "Part II",
      item: at("35", 17),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["trig.identity"],
      demand:
        "Find the exact value of sine times cotangent of a second-quadrant angle from its tangent",
      status: "partial",
      templateIds: ["tangent-quadrant-cosine", "trig-identity-value"],
      limitations: `tangent-quadrant-cosine chooses the cosine from a tangent and a quadrant; rewriting sine times cotangent as cosine and entering the exact value are not practiced. ${SHOWN}`,
    },
    {
      section: "Part III",
      item: at("36", 18),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["trig.oblique-triangle"],
      demand:
        "Find the largest angle of a triangle from its three sides, to the nearest tenth of a degree",
      status: "partial",
      templateIds: ["oblique-triangle-solve"],
      limitations: `oblique-triangle-solve finds an angle from three sides by choice to the nearest degree, and its structured variant covers only resultants and surveying; picking the angle opposite the longest side and a tenth-degree answer are not practiced. ${SHOWN}`,
    },
    {
      section: "Part III",
      item: at("37", 19),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["inequality.absolute"],
      demand:
        "Solve algebraically an absolute-value inequality with a fractional coefficient and state the conjunction",
      status: "partial",
      templateIds: ["absolute-compound-inequality"],
      limitations: `absolute-compound-inequality chooses solution sets of absolute-value inequalities; isolating the absolute value first and writing the conjunction have no protocol. ${SHOWN}`,
    },
    {
      section: "Part III",
      item: at("38", 20),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: ["trig.equation"],
      demand:
        "Solve an equation quadratic in cosine for every angle in one turn",
      status: "partial",
      templateIds: ["trig-equation-solutions"],
      limitations: `trig-equation-solutions chooses solutions of equations linear in one trigonometric function; factoring a quadratic in cosine into two equations and giving all four angles have no protocol. ${SHOWN}`,
    },
    {
      section: "Part IV",
      item: at("39", 21),
      responseFormat: "constructed",
      standards: [ALG],
      archetypeIds: [
        "logarithm.solve",
        "logarithm.properties",
        "nonlinear.quadratic",
      ],
      demand:
        "Solve a difference of two logarithms equal to a fraction, through a quadratic with two valid roots",
      status: "partial",
      templateIds: ["log-equation", "solve-justify-quadratic"],
      limitations: `log-equation solves differences of logarithms that become linear; a fractional right side, a quadratic with two valid roots and the algebraic work are not practiced together. ${SHOWN}`,
    },
  ],
);
