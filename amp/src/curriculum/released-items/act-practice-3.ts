import { defineLedger } from "./types";

/** Every mathematics question of ACT Practice Test 3 (26MC2), labeled once. All 45
 * questions have four choices and a calculator is permitted throughout.
 * Standards are the reporting category printed in the scoring key (act.N,
 * act.A, act.F, act.G, act.S or act.IES); the four questions the key marks
 * Not Scored print no category and carry act.not-scored. */
export const actPractice3 = defineLedger(
  {
    id: "act-practice-3",
    test: "ACT",
    form: "Practice Test 3 (26MC2)",
    url: "https://www.act.org/content/dam/act/secured/documents/ACT-Test-Prep-ACT-Practice-Test-3-Form.pdf",
    edition:
      "ACT Practice Test 3, 2026-2027 practice test booklet, form 26MC2; Mathematics Test, 45 questions",
    retrievedAt: "2026-12-16",
    sha256: "4002b9d0fca02acc8ce9bb8d332566c332dd62613140c6c6ffb2ff66e45aba13",
    supplements: [
      {
        role: "scoring key with reporting categories",
        url: "https://www.act.org/content/dam/act/secured/documents/ACT-Online-Practice-Test-3-Scoring-Key.pdf",
        sha256:
          "72060fd4c872bbe1e89471902505d148d9fed545ae88a033b4dfc21f6c7c007a",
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
      item: {
        number: "1",
        page: "printed p.16; PDF p.16; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["coordinate.distance-midpoint"],
      demand:
        "Find which grid line holds the midpoint between two corners on a square street-grid map with named lines and no coordinates",
      status: "partial",
      templateIds: ["midpoint-endpoint"],
      limitations:
        "AMP finds midpoints from given coordinates; it does not read a midpoint off a street-grid map whose lines are named, not numbered, or answer with a line name.",
    },
    {
      item: {
        number: "2",
        page: "printed p.16; PDF p.16; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["univariate.center"],
      demand:
        "Find the missing fourth value from the mean of four numbers and the other three",
      status: "covered",
      templateIds: ["mean-missing-value"],
      limitations: "",
    },
    {
      item: {
        number: "3",
        page: "printed p.16; PDF p.16; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["function.input-output", "expression.order-of-operations"],
      demand:
        "Evaluate a three-variable expression with products and a squared variable at given signed values",
      status: "partial",
      templateIds: [
        "substitute-linear-expression",
        "staar-signed-exponent-order",
      ],
      limitations:
        "AMP substitutes one value into a linear expression or a positive formula and orders signed numeric operations; it does not evaluate a three-variable expression with signed values, products and a squared variable.",
    },
    {
      item: {
        number: "4",
        page: "printed p.17; PDF p.17; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["transformation.image"],
      demand:
        "Give the image of one rectangle vertex after a horizontal and a vertical translation in the coordinate plane",
      status: "covered",
      templateIds: ["transformation-image"],
      limitations: "",
    },
    {
      item: {
        number: "5",
        page: "printed p.17; PDF p.17; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["whole.multi-step-stories"],
      demand:
        "Find a total from equal rows, remove some rows, then take half of what remains",
      status: "partial",
      templateIds: ["delivery-then-use", "staar-multistep-stories"],
      limitations:
        "AMP's equal-groups stories end after a known amount is removed; no family adds a further step that halves the remainder.",
    },
    {
      item: {
        number: "6",
        page: "printed p.17; PDF p.17; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.not-scored"],
      archetypeIds: ["angle.relationships"],
      demand:
        "Solve for x when a triangle's three angles are given as multiples of x",
      status: "covered",
      templateIds: ["triangle-angle-sum"],
      limitations: "",
    },
    {
      item: {
        number: "7",
        page: "printed p.17; PDF p.17; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["nonlinear.features", "function.piecewise"],
      demand:
        "Read every x-intercept of a graphed absolute value function, avoiding the vertex and the y-intercept",
      status: "partial",
      templateIds: ["piecewise-reading", "intercept-point-choice"],
      limitations:
        "AMP reads one x-intercept of a graphed line and the pieces of a graphed V; it does not ask for every x-intercept of an absolute value graph as a list of points.",
    },
    {
      item: {
        number: "8",
        page: "printed p.17; PDF p.17; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["complex.form"],
      demand:
        "Add a perfect-square root and the square root of a negative number, written as a+bi",
      status: "covered",
      templateIds: ["complex-parts"],
      limitations: "",
    },
    {
      item: {
        number: "9",
        page: "printed p.18; PDF p.18; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["bivariate.linear-fit"],
      demand:
        "Choose the integer k so that y = kx best fits a table of noisy data, then predict y at a new x",
      status: "partial",
      templateIds: ["regression-line-predict", "variation-constant"],
      limitations:
        "AMP predicts from a stated fitted line and finds k from exact direct-variation pairs; it does not choose the best integer k for noisy tabled data before predicting.",
    },
    {
      item: {
        number: "10",
        page: "printed p.18; PDF p.18; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["nonlinear.absolute"],
      demand:
        "Choose a solution of an absolute value equation with a linear expression inside",
      status: "covered",
      templateIds: [
        "absolute-value-affine-equation",
        "sat-entry-absolute-equation",
      ],
      limitations: "",
    },
    {
      item: {
        number: "11",
        page: "printed p.18; PDF p.18; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["inference.simulation", "inference.margin"],
      demand:
        "Pick which reported coin-flip result gives the strongest evidence of an unfair coin, weighing proportion and number of flips",
      status: "partial",
      templateIds: ["simulation-consistency-check", "sample-size-margin"],
      limitations:
        "AMP judges one result against a chart of simulated outcomes and compares margins by sample size; it does not rank several flip results by how far they depart from one half given their sample sizes.",
    },
    {
      item: {
        number: "12",
        page: "printed p.18; PDF p.18; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["expression.polynomial"],
      demand:
        "Combine like terms in a four-term expression of two-variable monomials of degree three",
      status: "partial",
      templateIds: ["polynomial-addition", "polynomial-subtraction"],
      limitations:
        "AMP combines like terms in one-variable polynomials; it does not combine two-variable terms such as x^2y and xy^2, where telling like from unlike terms is the task.",
    },
    {
      item: {
        number: "13",
        page: "printed p.19; PDF p.19; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["probability.conditional", "percent.of"],
      demand:
        "Find the percent of all respondents in one category from a two-way table, rounded to a whole percent",
      status: "covered",
      templateIds: ["two-way-share"],
      limitations: "",
    },
    {
      item: {
        number: "14",
        page: "printed p.19; PDF p.19; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["sequence.arithmetic"],
      demand:
        "Find a distant term of a decreasing arithmetic sequence from its first five terms",
      status: "covered",
      templateIds: ["arithmetic-distant-term"],
      limitations: "",
    },
    {
      item: {
        number: "15",
        page: "printed p.19; PDF p.19; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["probability.inverse", "probability.conditional"],
      demand:
        "Use a stated conditional probability for one column of a two-way table to recover a missing count",
      status: "partial",
      templateIds: ["probability-missing-count", "two-way-missing"],
      limitations:
        "AMP recovers a count from a single-draw probability and completes two-way tables from totals; it does not recover a missing cell from a stated conditional probability within one column.",
    },
    {
      item: {
        number: "16",
        page: "printed p.19; PDF p.19; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["expression.coefficient-match", "expression.polynomial"],
      demand:
        "Find the constant in a squared binomial by matching the middle coefficient of its expansion",
      status: "partial",
      templateIds: ["polynomial-multiplication"],
      limitations:
        "AMP expands squared binomials with known numbers; no family solves for an unknown constant by matching coefficients of equivalent expressions.",
    },
    {
      item: {
        number: "17",
        page: "printed p.20; PDF p.20; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["function.arithmetic"],
      demand:
        "Write the quotient of a linear function and a constant function as an expression",
      status: "covered",
      templateIds: ["fl-function-arithmetic"],
      limitations: "",
    },
    {
      item: {
        number: "18",
        page: "printed p.20; PDF p.20; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.not-scored"],
      archetypeIds: ["probability.event-sets"],
      demand:
        "Decide which value the probability of both of two events can take when one event happens only within part of the other",
      status: "covered",
      templateIds: ["event-relationship"],
      limitations:
        "event-relationship says one event can happen only when the other does, gives one probability and chooses a possible value of P(A and B).",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: {
        number: "19",
        page: "printed p.20; PDF p.20; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["inference.estimate", "ratio.proportion", "aqr.recapture"],
      demand:
        "Estimate a population size by mark and recapture from two random samples",
      status: "covered",
      templateIds: ["aq-recapture"],
      limitations:
        "aq-recapture estimates the whole population, or its untagged part, from the number tagged and the tagged share of a second random catch, by entry; the choices are plain numbers.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: {
        number: "20",
        page: "printed p.20; PDF p.20; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["inequality.solve"],
      demand:
        "Solve a linear inequality with grouped terms on both sides and choose the equivalent simple inequality",
      status: "covered",
      templateIds: ["grouped-linear-inequality"],
      limitations: "",
    },
    {
      item: {
        number: "21",
        page: "printed p.20; PDF p.20; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["angle.additive", "angle.relationships"],
      demand:
        "Use an angle bisector of a given angle to solve for x in a linear angle expression",
      status: "partial",
      templateIds: ["angle-equation", "adjacent-angle-equation"],
      limitations:
        "AMP writes angle equations for adjacent parts and for vertical, right and straight angles; it does not use a bisector's equal halves to set up the equation.",
    },
    {
      item: {
        number: "22",
        page: "printed p.21; PDF p.21; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["trig.identity", "triangle.trig-ratio"],
      demand:
        "Find tangent as sine over cosine from given exact sine and cosine values",
      status: "covered",
      templateIds: ["trig-identity-value"],
      limitations: "",
    },
    {
      item: {
        number: "23",
        page: "printed p.21; PDF p.21; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["conic.standard-form"],
      demand:
        "Find where a hyperbola's asymptotes cross from its standard-form equation",
      status: "partial",
      templateIds: ["conic-standard-form"],
      limitations:
        "AMP names a hyperbola from its equation and reads centers of circles and ellipses; it does not read a hyperbola's center as the crossing point of its asymptotes.",
    },
    {
      item: {
        number: "24",
        page: "printed p.21; PDF p.21; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["expression.radical-simplify"],
      demand: "Square a sum of two square roots and simplify",
      status: "partial",
      templateIds: ["multiply-square-roots", "combine-square-roots"],
      limitations:
        "AMP multiplies and combines radical monomials; it does not expand the square of a sum of two square roots.",
    },
    {
      item: {
        number: "25",
        page: "printed p.21; PDF p.21; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["line.slope-equation", "system.solve"],
      demand:
        "Write a line from its graphed intercepts, then find its exact intersection with a horizontal line beyond the drawn grid",
      status: "partial",
      templateIds: ["graph-equation-choice", "linear-system-pair"],
      limitations:
        "AMP writes a line's rule from its graph and solves systems separately; no family chains them to an exact fractional intersection that lies beyond the drawn grid.",
    },
    {
      item: {
        number: "26",
        page: "printed p.22; PDF p.22; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["probability.conditional"],
      demand:
        "Find a conditional probability from one row of a table of counts",
      status: "covered",
      templateIds: ["conditional-probability-value"],
      limitations: "",
    },
    {
      item: {
        number: "27",
        page: "printed p.22; PDF p.22; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["transformation.identify"],
      demand:
        "Find the rotation that undoes a reflection across one axis followed by a reflection across the other",
      status: "partial",
      templateIds: ["identify-rigid-motion", "geo-motion-chain"],
      limitations:
        "AMP names one motion between listed figures or the motions in a sequence; it does not compose two axis reflections into a half-turn and ask for the clockwise rotation that undoes them.",
    },
    {
      item: {
        number: "28",
        page: "printed p.22; PDF p.22; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["nonlinear.system"],
      demand:
        "Choose an intersection point of a line and a parabola given by function rules",
      status: "partial",
      templateIds: ["nonlinear-system-solve", "circle-line-system"],
      limitations:
        "AMP enters one coordinate of a line-parabola intersection as a number; the item chooses an ordered pair, and the choice family covers circles and lines only.",
    },
    {
      item: {
        number: "29",
        page: "printed p.23; PDF p.23; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.not-scored"],
      archetypeIds: ["ratio.proportion", "ratio.units"],
      demand:
        "Scale a mixing ratio after converting a volume of water from gallons to cups",
      status: "partial",
      templateIds: ["ratio-missing", "conversion-chain-story"],
      limitations:
        "AMP scales a mix ratio in one unit and converts customary capacities separately; no family converts the amount before applying the ratio.",
    },
    {
      item: {
        number: "30",
        page: "printed p.23; PDF p.23; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["circle.parts", "triangle.special"],
      demand:
        "Find a circle's area to the tenth from a chord that subtends a right central angle",
      status: "partial",
      templateIds: ["special-triangle-in-figure", "circle-area-coefficient"],
      limitations:
        "AMP finds legs of a 45-45-90 triangle and a circle's area as a multiple of pi separately; it does not chain a chord across a right central angle to a decimal area.",
    },
    {
      item: {
        number: "31",
        page: "printed p.23; PDF p.23; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["linear.literal"],
      demand:
        "Find how much one factor must grow to make a product formula true, solved for that change",
      status: "partial",
      templateIds: ["formula-isolate"],
      limitations:
        "AMP isolates a named letter in a stated formula; it does not first rewrite the formula with one variable increased by an unknown amount and then isolate that amount.",
    },
    {
      item: {
        number: "32",
        page: "printed p.24; PDF p.24; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["solid.cross-section"],
      demand:
        "Compare areas of four cross sections of a square pyramid to find the largest",
      status: "partial",
      templateIds: ["cross-section-area", "cross-section-shape"],
      limitations:
        "AMP finds one slice's area from stated dimensions; it does not compare diagonal, face and midline sections, which need the base diagonal and a slant height.",
    },
    {
      item: {
        number: "33",
        page: "printed p.24; PDF p.24; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["measure.circle", "measure.area"],
      demand:
        "Find a shaded region's area: a circle minus a smaller inner circle and a right triangle",
      status: "partial",
      templateIds: ["geo-ring-area", "composite-area"],
      limitations:
        "AMP subtracts one circle from another and finds polygon composites; it does not subtract both a circle and a triangle from a circle read off a figure.",
    },
    {
      item: {
        number: "34",
        page: "printed p.24; PDF p.24; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["nonlinear.transform"],
      demand:
        "Describe the graph shift produced by adding a constant to the input of a quadratic",
      status: "covered",
      templateIds: ["transform-equation"],
      limitations: "",
    },
    {
      item: {
        number: "35",
        page: "printed p.25; PDF p.25; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["matrix.operations"],
      demand:
        "Solve for unknown entries in an equation of a scalar times a matrix with a given matrix",
      status: "partial",
      templateIds: ["matrix-operations"],
      limitations:
        "AMP adds, scales and multiplies given matrices; it does not solve for an unknown scalar and entries by equating a scaled matrix with a given one.",
    },
    {
      item: {
        number: "36",
        page: "printed p.25; PDF p.25; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["inequality.absolute"],
      demand:
        "Decide which relation between two positive numbers is ruled out when an absolute value expression is positive",
      status: "partial",
      templateIds: ["absolute-compound-inequality"],
      limitations:
        "AMP solves one-variable absolute value inequalities with a positive bound; it does not reason that an absolute value is positive exactly when its two-variable inside is nonzero.",
    },
    {
      item: {
        number: "37",
        page: "printed p.25; PDF p.25; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["ratio.units"],
      demand:
        "Convert a distance in miles to kilometers with a decimal factor and subtract a distance given in meters",
      status: "partial",
      templateIds: ["approximate-unit-factor", "unit-chain-conversion"],
      limitations:
        "AMP converts one measure with a decimal factor; it does not also rename meters as kilometers and subtract the two converted distances.",
    },
    {
      item: {
        number: "38",
        page: "printed p.25; PDF p.25; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["trig.inverse", "trig.identity"],
      demand:
        "Evaluate the cosine of an arcsine of a non-special ratio with a reference triangle",
      status: "partial",
      templateIds: ["inverse-trig-value", "trig-identity-value"],
      limitations:
        "AMP evaluates trig-of-inverse expressions only at special values and finds cosine from sine with a stated sign; it does not pose cos(arcsin(a/c)) for a non-special ratio.",
    },
    {
      item: {
        number: "39",
        page: "printed p.25; PDF p.25; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["quadratic.context"],
      demand:
        "Find the greatest height of a launched object from its quadratic height model, to the tenth",
      status: "covered",
      templateIds: ["sat-entry-quadratic-context"],
      limitations: "",
    },
    {
      item: {
        number: "40",
        page: "printed p.26; PDF p.26; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.not-scored"],
      archetypeIds: ["function.composition"],
      demand:
        "Work backward through a three-function composition given in a table to find the input",
      status: "partial",
      templateIds: ["composition-value"],
      limitations:
        "AMP evaluates two-function compositions forward from tables and graphs; it does not chain three functions or work backward from an output to the input.",
    },
    {
      item: {
        number: "41",
        page: "printed p.26; PDF p.26; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["logarithm.evaluate", "function.inverse"],
      demand:
        "Solve a base-10 logarithmic relation for x as an exponential expression in y",
      status: "partial",
      templateIds: ["log-exponential-form", "inverse-exponential-root"],
      limitations:
        "AMP rewrites numeric log statements in exponential form and inverts exponentials into logs; it does not solve a two-variable log relation for x as a power of 10.",
    },
    {
      item: {
        number: "42",
        page: "printed p.26; PDF p.26; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["expression.binomial-theorem", "expression.polynomial"],
      demand:
        "Choose the full expansion of a binomial raised to the fourth power",
      status: "partial",
      templateIds: ["binomial-coefficient", "polynomial-multiplication"],
      limitations:
        "AMP finds one coefficient of a binomial expansion and multiplies small polynomials; it does not ask for the complete fourth-power expansion.",
    },
    {
      item: {
        number: "43",
        page: "printed p.26; PDF p.26; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["measure.scale"],
      demand:
        "Find the area of a dilated triangle from the original area and the side scale factor",
      status: "partial",
      templateIds: ["scale-factor-effects-blanks", "scale-drawing"],
      limitations:
        "AMP practices area scaling as sentence blanks and scale drawings with rational numbers; the item chooses an area written with a radical.",
    },
    {
      item: {
        number: "44",
        page: "printed p.27; PDF p.27; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["distribution.expectation"],
      demand:
        "Find the expected value of a random variable from a table of values and decimal probabilities",
      status: "covered",
      templateIds: ["theoretical-distribution-expectation", "expected-value"],
      limitations: "",
    },
    {
      item: {
        number: "45",
        page: "printed p.27; PDF p.27; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["function.average-rate-change", "ratio.units"],
      demand:
        "Find an average rate of change of speed over a time interval with its compound unit",
      status: "partial",
      templateIds: ["average-rate-formula", "rate-unit-chain"],
      limitations:
        "AMP computes average rates with the unit stated and names units after conversion chains; it does not ask for a rate's value together with its compound unit, such as meters per second per second.",
    },
  ],
);
