import { defineLedger } from "./types";

/** Every Mathematics question of ACT Practice Test 2 (form 25MC5), labeled
 * once, including the four field-test questions the scoring key marks "Not
 * Scored" (coded act.not-scored). Standards are the scoring key's reporting
 * categories as printed: N, A, F, G and S (Preparing for Higher Math) and IES
 * (Integrating Essential Skills). The key marks no question as modeling. */
export const actPractice2 = defineLedger(
  {
    id: "act-practice-2",
    test: "ACT",
    form: "Practice Test 2 (25MC5)",
    url: "https://www.act.org/content/dam/act/unsecured/documents/ACT-Test-Prep-ACT-Practice-Test-2-Form.pdf",
    edition:
      "ACT Practice Test 2, 2025-2026 edition, form 25MC5 (PDF modified 2026-02-06); ACT Online Practice Test 2 scoring key modified 2026-02-06",
    retrievedAt: "2026-12-16",
    sha256: "1257bc0f402744175beace9cc41e418c7c4895c047eace0e001e0e3bf817a0c0",
    supplements: [
      {
        role: "scoring key with reporting categories",
        url: "https://www.act.org/content/dam/act/unsecured/documents/ACT-Nat-Online-Practice-Test-2-Scoring-Key.pdf",
        sha256:
          "679754e0978d40106024abd4ecf29988b9915252fd5ea6c35935a601c4c87ece",
      },
    ],
    complete: true,
  },
  {
    labeledBy: "agent:act-first-pass",
    labeledAt: "2026-12-16",
    calculator: "permitted",
    section: "Mathematics",
  },
  [
    {
      item: { number: "1", page: "PDF p.16; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["probability.event-sets"],
      demand:
        "Read the count in two of three sets but not the third from a three-circle Venn diagram",
      status: "covered",
      templateIds: ["event-set-count"],
      limitations:
        "event-set-count (three circles) reads the count in two named circles but not the third from a three-set Venn diagram, by entry; the choices are plain numbers.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: { number: "2", page: "PDF p.16; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["nonlinear.input-output"],
      demand:
        "Evaluate a quadratic function at an input and add a constant to the output",
      status: "covered",
      templateIds: ["function-evaluation"],
      limitations: "",
    },
    {
      item: { number: "3", page: "PDF p.16; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["rational.signed-add", "rational.signed-multiply"],
      demand:
        "Add two given signed values and find the number that a stated negative factor multiplies to give the sum",
      status: "partial",
      templateIds: ["integer-addition", "fl-integer-multiply-divide"],
      limitations:
        "integer-addition and fl-integer-multiply-divide practise each step alone; substituting given values and then finding a missing signed factor is not practised as one problem.",
    },
    {
      item: { number: "4", page: "PDF p.17; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["time.rename-units", "ratio.write-simplify"],
      demand:
        "Write a number of minutes as a simplified fraction of a whole day",
      status: "partial",
      templateIds: ["rename-time-units", "staar-ratio-statements"],
      limitations:
        "rename-time-units renames hours and days as minutes, and staar-ratio-statements simplifies a ratio of two counts; writing one duration as a fraction of a day in other units is not practised.",
    },
    {
      item: { number: "5", page: "PDF p.17; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["angle.relationships"],
      demand:
        "Solve for x when a triangle's three angles are given as multiples of x",
      status: "covered",
      templateIds: ["triangle-angle-sum"],
      limitations: "",
    },
    {
      item: { number: "6", page: "PDF p.17; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["matrix.operations"],
      demand: "Multiply a 2 by 2 matrix by a scalar",
      status: "covered",
      templateIds: ["matrix-operations"],
      limitations: "",
    },
    {
      item: { number: "7", page: "PDF p.17; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["circle.arc-sector"],
      demand:
        "Find the percent of a circle's area in a sector whose arc is located by diameter ends and repeated arc midpoints",
      status: "partial",
      templateIds: ["sector-area-coefficient"],
      limitations:
        "sector-area-coefficient finds a sector's area from a stated central angle; deducing the angle from a diameter and halved arcs and giving the sector as a percent of the circle is not practised.",
    },
    {
      item: { number: "8", page: "PDF p.18; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.not-scored"],
      archetypeIds: ["nonlinear.input-output", "quadratic.context"],
      demand:
        "Evaluate a quadratic height model with a decimal leading coefficient at a stated time",
      status: "covered",
      templateIds: ["function-evaluation"],
      limitations: "",
    },
    {
      item: { number: "9", page: "PDF p.18; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["expression.factor"],
      demand:
        "Choose the product of two binomials equal to a quadratic with leading coefficient 4, with the common factor left inside a binomial",
      status: "partial",
      templateIds: [
        "nonmonic-quadratic-factorization",
        "equivalent-trinomial-select",
      ],
      limitations:
        "nonmonic-quadratic-factorization chooses only complete factorizations with the common factor in front; equivalent-trinomial-select accepts such split products but as a multi-select, not a single choice.",
    },
    {
      item: { number: "10", page: "PDF p.18; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["expression.polynomial"],
      demand: "Subtract two linear expressions in two variables",
      status: "partial",
      templateIds: ["polynomial-subtraction"],
      limitations:
        "polynomial-subtraction subtracts polynomials in one variable; collecting like terms in two variables is not practised.",
    },
    {
      item: { number: "11", page: "PDF p.18; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["system.context"],
      demand:
        "Find how many items of one kind there are from a total count and a total charge at two unit prices",
      status: "covered",
      templateIds: ["system-model-value"],
      limitations: "",
    },
    {
      item: { number: "12", page: "PDF p.19; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["probability.conditional"],
      demand:
        "Find a marginal percent from a two-way table of survey responses, rounded to the nearest percent",
      status: "covered",
      templateIds: ["relative-frequency-percent", "two-way-share"],
      limitations: "",
    },
    {
      item: { number: "13", page: "PDF p.19; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["nonlinear.root-relations"],
      demand:
        "Find the constant term of a monic quadratic from its two given solutions",
      status: "covered",
      templateIds: ["quadratic-root-relations"],
      limitations: "",
    },
    {
      item: { number: "14", page: "PDF p.19; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["triangle.relationships", "measure.scale"],
      demand:
        "Find a side of the larger of two similar triangles from their side ratio and the smaller side",
      status: "covered",
      templateIds: ["similar-triangles-side", "similar-triangle-side"],
      limitations: "",
    },
    {
      item: { number: "15", page: "PDF p.20; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["trig.sinusoid-features"],
      demand:
        "Read the amplitude of a cosine function with a fractional coefficient and a phase shift",
      status: "covered",
      templateIds: ["sinusoid-parameters"],
      limitations: "",
    },
    {
      item: { number: "16", page: "PDF p.20; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["circle.coordinate"],
      demand:
        "Choose the equation of a circle from its center and one point on it",
      status: "covered",
      templateIds: ["circle-equation"],
      limitations: "",
    },
    {
      item: { number: "17", page: "PDF p.20; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["expression.radical-simplify"],
      demand:
        "Add three square roots that simplify to multiples of the same radical",
      status: "covered",
      templateIds: ["combine-square-roots", "combine-unlike-radicals"],
      limitations: "",
    },
    {
      item: { number: "18", page: "PDF p.20; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.not-scored"],
      archetypeIds: ["ratio.part-whole"],
      demand:
        "Split a total among three whole numbers in a three-term ratio and give the smallest",
      status: "partial",
      templateIds: ["staar-ratio-statements"],
      limitations:
        "AMP splits a total in a two-part ratio; a ratio of three quantities is not practiced.",
    },
    {
      item: { number: "19", page: "PDF p.21; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["probability.multiplication-rule"],
      demand:
        "Find the probability that two items drawn without replacement from several matched pairs form a pair",
      status: "partial",
      templateIds: ["multiplication-rule-probability"],
      limitations:
        "multiplication-rule-probability multiplies two without-replacement draws from two colors or a deck; a match among several pairs, where only the second draw's chance matters, is not practised.",
    },
    {
      item: { number: "20", page: "PDF p.21; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["number.lcm"],
      demand:
        "Count the positions up to a stated limit that are multiples of both of two cycle lengths",
      status: "partial",
      templateIds: ["least-common-multiple"],
      limitations:
        "least-common-multiple finds when two cycles next coincide; counting every coincidence up to a stated limit is not practised.",
    },
    {
      item: { number: "21", page: "PDF p.21; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["distribution.expectation"],
      demand:
        "Find the expected value of a randomly chosen item's rating from counts of items at each rating",
      status: "covered",
      templateIds: ["expected-value"],
      limitations: "",
    },
    {
      item: { number: "22", page: "PDF p.21; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["sequence.recursive", "discrete.fib-growth"],
      demand:
        "Find a later term of a sequence in which each term is the sum of the two before it, starting from a negative term",
      status: "covered",
      templateIds: ["fd-fib-growth"],
      limitations:
        "fd-fib-growth builds each term as the sum of the two before it and enters a later or an earlier term; the starting terms are positive, and the choices are plain numbers.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: { number: "23", page: "PDF p.22; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["system.solve"],
      demand:
        "Find the y-value of the solution of a system of two linear equations written in mixed forms",
      status: "covered",
      templateIds: ["sat-entry-system-solve", "linear-system-pair"],
      limitations: "",
    },
    {
      item: { number: "24", page: "PDF p.22; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["nonlinear.representations"],
      demand:
        "Choose the rule, linear or quadratic, that fits every pair in a table of values",
      status: "covered",
      templateIds: ["quadratic-from-data"],
      limitations: "",
    },
    {
      item: { number: "25", page: "PDF p.22; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["angle.relationships"],
      demand:
        "Find a base angle of an isosceles triangle from its vertex angle",
      status: "covered",
      templateIds: ["circle-radii-triangle", "triangle-angle-sum"],
      limitations: "",
    },
    {
      item: { number: "26", page: "PDF p.22; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["circle.parts"],
      demand:
        "Find the measure of the minor arc between two vertices of an equilateral triangle inscribed in a circle",
      status: "covered",
      templateIds: ["inscribed-polygon-reasoning", "circle-angles"],
      limitations: "",
    },
    {
      item: { number: "27", page: "PDF p.23; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["coordinate.polygon-measure"],
      demand:
        "Find the area of a rectangle from its four vertex coordinates on a one-unit-per-mile map",
      status: "covered",
      templateIds: ["coordinate-rectangle-measure"],
      limitations: "",
    },
    {
      item: { number: "28", page: "PDF p.23; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.not-scored"],
      archetypeIds: ["nonlinear.transform"],
      demand:
        "Describe the graph change when a constant is subtracted from a quadratic function's output",
      status: "covered",
      templateIds: ["parabola-shift", "function-shift-sentence"],
      limitations: "",
    },
    {
      item: { number: "29", page: "PDF p.23; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["triangle.trig-ratio"],
      demand:
        "Choose the trigonometric expression for the side opposite an angle of a right triangle from the adjacent side",
      status: "partial",
      templateIds: ["trig-context-triangle"],
      limitations:
        "trig-context-triangle computes the side as a rounded number; choosing the unevaluated expression, a multiple of tangent, among sine, cosine and quotient forms is not practised.",
    },
    {
      item: { number: "30", page: "PDF p.23; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["number.approximate-roots"],
      demand:
        "Locate a square root on a number line divided into equal non-integer parts",
      status: "partial",
      templateIds: ["root-approximation-select", "compare-irrational-values"],
      limitations:
        "root-approximation-select places square roots on a number line between consecutive integers; ticks spaced at a fraction of a unit, so the root falls between two marked points, are not practised.",
    },
    {
      item: { number: "31", page: "PDF p.24; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["probability.event-sets", "probability.likelihood-scale"],
      demand:
        "Choose a possible value of P(A and B) when event B can occur only with A and neither event is certain",
      status: "covered",
      templateIds: ["event-relationship"],
      limitations:
        "event-relationship says one event can happen only when the other does, gives one probability and chooses a possible value of P(A and B).",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: { number: "32", page: "PDF p.24; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["expression.rational"],
      demand:
        "Simplify a quotient of two cubic polynomials by factoring out a monomial and a difference of squares",
      status: "partial",
      templateIds: ["rational-expression-simplify"],
      limitations:
        "rational-expression-simplify simplifies a quadratic over a quadratic; cubic numerator and denominator with a monomial factor and a sign rewrite of the result are not practised.",
    },
    {
      item: { number: "33", page: "PDF p.24; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["nonlinear.polynomial-zeros"],
      demand:
        "Choose the factored polynomial equation whose roots are three given values, one of them zero",
      status: "covered",
      templateIds: ["zeros-from-factors"],
      limitations: "",
    },
    {
      item: { number: "34", page: "PDF p.24; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["linear.structure"],
      demand:
        "Find the ratio x/y from an equation that sets a quotient of two linear expressions equal to a fraction",
      status: "partial",
      templateIds: ["sat-entry-fn-related-value"],
      limitations:
        "sat-entry-fn-related-value finds related expressions and inverts a given ratio; clearing a two-variable rational equation and collecting terms to find x/y is not practised.",
    },
    {
      item: { number: "35", page: "PDF p.25; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["line.slope-equation", "line.parallel-perpendicular"],
      demand: "Compare the slopes of two lines given in standard form",
      status: "covered",
      templateIds: ["staar-line-from-points", "geo-line-pair-relationship"],
      limitations: "",
    },
    {
      item: { number: "36", page: "PDF p.25; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["function.composition", "function.piecewise"],
      demand:
        "Evaluate a composition of two piecewise functions, one piece with an absolute value, at a boundary input",
      status: "partial",
      templateIds: ["composition-value", "piecewise-evaluate"],
      limitations:
        "composition-value composes single-rule functions and piecewise-evaluate evaluates one piecewise function; composing piecewise functions and choosing the piece at a boundary is not practised.",
    },
    {
      item: { number: "37", page: "PDF p.25; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["nonlinear.system"],
      demand:
        "Choose an intersection point of a line and a parabola given by rules, one with a fractional x-coordinate",
      status: "partial",
      templateIds: ["nonlinear-system-solve"],
      limitations:
        "nonlinear-system-solve enters one coordinate of a graphed line-parabola intersection with integer solutions; solving from the rules alone with a fractional root and choosing the ordered pair is not practised.",
    },
    {
      item: { number: "38", page: "PDF p.25; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.not-scored"],
      archetypeIds: ["univariate.center", "inference.estimate"],
      demand:
        "Estimate a population mean as the mean of a random sample given as a frequency table",
      status: "covered",
      templateIds: ["frequency-table-center"],
      limitations: "",
    },
    {
      item: { number: "39", page: "PDF p.26; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["complex.arithmetic"],
      demand: "Square a complex number in a+bi form",
      status: "covered",
      templateIds: ["complex-multiplication"],
      limitations: "",
    },
    {
      item: { number: "40", page: "PDF p.26; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["number.rational-irrational", "complex.form"],
      demand:
        "Decide which statement about two complex factors cannot hold when their product is an irrational real number",
      status: "partial",
      templateIds: ["number-system-closure-classify", "complex-parts"],
      limitations:
        "number-system-closure-classify reasons about rational and irrational sums and products of real numbers; closure claims about complex and imaginary factors are not practised.",
    },
    {
      item: { number: "41", page: "PDF p.26; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["logarithm.solve"],
      demand:
        "Choose the exact solution of an equation setting a multiple of e to the x equal to a constant",
      status: "covered",
      templateIds: ["exponential-log-solution"],
      limitations: "",
    },
    {
      item: { number: "42", page: "PDF p.26; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["circle.arc-sector", "circle.parts"],
      demand:
        "Find the length of the arc cut off by a leg of a right isosceles triangle inscribed in a circle of given radius",
      status: "partial",
      templateIds: ["arc-length-coefficient"],
      limitations:
        "arc-length-coefficient states the central angle; deducing a 90-degree arc because the hypotenuse is a diameter is not practised.",
    },
    {
      item: { number: "43", page: "PDF p.26; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["ratio.proportion", "ratio.rates"],
      demand:
        "Relate the times for one distance traveled at a speed and at twice that speed",
      status: "covered",
      templateIds: ["variation-constant"],
      limitations: "",
    },
    {
      item: { number: "44", page: "PDF p.27; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["conic.standard-form"],
      demand:
        "Choose the centered ellipse that passes through the vertices of two given hyperbolas, one opening sideways and one vertically",
      status: "partial",
      templateIds: ["conic-standard-form"],
      limitations:
        "conic-standard-form names conics and reads centers and ellipse axis ends; reading hyperbola vertices and writing an ellipse through them is not practised.",
    },
    {
      item: { number: "45", page: "PDF p.27; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["function.inverse"],
      demand:
        "Choose the inverse of a cube-root function of a linear expression",
      status: "covered",
      templateIds: ["inverse-exponential-root"],
      limitations: "",
    },
  ],
);
