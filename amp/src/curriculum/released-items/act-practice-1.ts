import { defineLedger } from "./types";

/** Every Mathematics question of ACT Practice Test 1 (form 25MC1), labeled
 * once, including the four field-test questions the scoring key marks "Not
 * Scored" (coded act.not-scored). Standards are the scoring key's reporting
 * categories as printed: N, A, F, G and S (Preparing for Higher Math) and IES
 * (Integrating Essential Skills). The key marks no question as modeling. */
export const actPractice1 = defineLedger(
  {
    id: "act-practice-1",
    test: "ACT",
    form: "Practice Test 1 (25MC1)",
    url: "https://www.act.org/content/dam/act/unsecured/documents/Preparing-for-the-ACT.pdf",
    edition:
      "Preparing for the ACT Test, 2026-2027 edition, practice test form 25MC1 (PDF created 2026-06-03); ACT Online Practice Test 1 scoring key modified 2026-07-20",
    retrievedAt: "2026-12-16",
    sha256: "9e51756967d4177ebfb5bcc027c44a121059f7957d95152313783901c4c81e8f",
    supplements: [
      {
        role: "scoring key with reporting categories",
        url: "https://www.act.org/content/dam/act/unsecured/documents/ACT-National-Online-Practice-Test-1-Scoring-Key-and-Conversion-Tables.pdf",
        sha256:
          "c635ae50c3d9691dc2b2f6ffb6dba994304234b7b243ca060cfdda9f74113cac",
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
      item: { number: "1", page: "PDF p.26; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["univariate.center"],
      demand:
        "Find the one missing value of a five-value data set from the stated mean of all five",
      status: "covered",
      templateIds: ["mean-missing-value"],
      limitations: "",
    },
    {
      item: { number: "2", page: "PDF p.26; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["probability.event-sets"],
      demand:
        "Count the members outside one set by adding the regions of a three-circle Venn diagram",
      status: "covered",
      templateIds: ["event-set-count"],
      limitations:
        "event-set-count (three circles) counts the members outside one named circle by adding regions of a three-set Venn diagram, by entry; the choices are plain numbers.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: { number: "3", page: "PDF p.27; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["probability.prediction", "probability.likelihood-design"],
      demand:
        "Compare observed counts from repeated spins with the equal counts a fair spinner should give and choose how to resize sections",
      status: "partial",
      templateIds: [
        "expected-count-blanks",
        "staar-experiment-probability",
        "equal-chance-choice",
      ],
      limitations:
        "Families find expected counts, read experimental probability from a results table and pick a spinner for a chance; judging which sections run high or low against the intended model and choosing the fix is not practised.",
    },
    {
      item: { number: "4", page: "PDF p.27; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["angle.relationships"],
      demand:
        "Find a base angle of a triangle with two congruent angles from a third angle given to the tenth of a degree",
      status: "partial",
      templateIds: ["triangle-theorem-consequences", "triangle-angle-sum"],
      limitations:
        "triangle-theorem-consequences finds a base angle of a triangle with two equal sides from a whole-number apex angle; an apex angle given to a tenth of a degree is not practised.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: { number: "5", page: "PDF p.27; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["expression.factor"],
      demand: "Choose the factored form of a monic quadratic trinomial",
      status: "covered",
      templateIds: ["monic-quadratic-factorization"],
      limitations: "",
    },
    {
      item: { number: "6", page: "PDF p.27; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["matrix.operations"],
      demand: "Multiply a 2 by 2 matrix by a scalar",
      status: "covered",
      templateIds: ["matrix-operations"],
      limitations: "",
    },
    {
      item: { number: "7", page: "PDF p.28; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.not-scored"],
      archetypeIds: ["number.gcf"],
      demand:
        "Choose a group size that divides two totals evenly, a common factor of two whole numbers",
      status: "covered",
      templateIds: ["greatest-common-factor"],
      limitations: "",
    },
    {
      item: { number: "8", page: "PDF p.28; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["expression.radical-simplify"],
      demand:
        "Evaluate a verbal rule that takes the square root of a product and give the result in simplest radical form",
      status: "covered",
      templateIds: ["multiply-square-roots", "simplify-square-root"],
      limitations: "",
    },
    {
      item: { number: "9", page: "PDF p.28; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["linear.literal"],
      demand:
        "Solve a two-variable linear equation for the variable that has a constant term beside it",
      status: "covered",
      templateIds: ["formula-isolate"],
      limitations: "",
    },
    {
      item: { number: "10", page: "PDF p.28; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["ratio.units"],
      demand:
        "Convert a speed in miles per hour to feet per second with a given feet-per-mile factor",
      status: "covered",
      templateIds: ["compound-unit-conversion"],
      limitations: "",
    },
    {
      item: { number: "11", page: "PDF p.29; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["nonlinear.input-output", "quadratic.context"],
      demand:
        "Evaluate a quadratic height model with a decimal leading coefficient at a stated time",
      status: "covered",
      templateIds: ["function-evaluation"],
      limitations: "",
    },
    {
      item: { number: "12", page: "PDF p.29; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["probability.direct"],
      demand:
        "Find the probability that a whole number drawn at random from a range is prime",
      status: "covered",
      templateIds: ["simple-probability", "event-set-count"],
      limitations: "",
    },
    {
      item: { number: "13", page: "PDF p.29; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["triangle.trig-ratio", "trig.identity"],
      demand:
        "Find the cosine of an acute angle of a right triangle from its given sine and tangent",
      status: "covered",
      templateIds: [
        "tangent-quadrant-cosine",
        "trig-identity-value",
        "trig-ratio",
      ],
      limitations: "",
    },
    {
      item: { number: "14", page: "PDF p.29; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["system.classify"],
      demand:
        "Recognize that a linear system whose equations are scaled left sides with different constants has no solution",
      status: "covered",
      templateIds: ["linear-system-solution-count"],
      limitations: "",
    },
    {
      item: { number: "15", page: "PDF p.30; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["expression.polynomial", "expression.binomial-theorem"],
      demand: "Choose the expanded form of the cube of a binomial",
      status: "partial",
      templateIds: ["binomial-coefficient", "polynomial-multiplication"],
      limitations:
        "binomial-coefficient finds one coefficient of a binomial power and polynomial-multiplication multiplies a binomial by a trinomial once; choosing a full expanded cube against cube-each-term distractors is not practised.",
    },
    {
      item: { number: "16", page: "PDF p.30; scoring key PDF p.6" },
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
      item: { number: "17", page: "PDF p.30; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["expression.polynomial"],
      demand:
        "Subtract two second-degree polynomials in two variables, including a mixed term",
      status: "partial",
      templateIds: ["polynomial-subtraction"],
      limitations:
        "polynomial-subtraction subtracts polynomials in one variable; like terms in two variables, such as a product term and a second squared variable, are not practised.",
    },
    {
      item: { number: "18", page: "PDF p.30; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["complex.form"],
      demand:
        "Add the square root of a perfect square to the square root of a negative number and write it as a+bi",
      status: "covered",
      templateIds: ["complex-parts"],
      limitations: "",
    },
    {
      item: { number: "19", page: "PDF p.30; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["sequence.arithmetic"],
      demand:
        "Find a distant term of an arithmetic sequence from its first five terms",
      status: "covered",
      templateIds: ["arithmetic-distant-term"],
      limitations: "",
    },
    {
      item: { number: "20", page: "PDF p.30; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["triangle.relationships", "ratio.proportion"],
      demand:
        "Find an object's height from its shadow and a second object's height and shadow, with decimal lengths",
      status: "partial",
      templateIds: ["similar-triangle-side", "similar-triangles-side"],
      limitations:
        "similar-triangle-side finds a tree's height from its shadow and a person's height and shadow; its lengths are whole numbers, and decimal lengths are not practised.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: { number: "21", page: "PDF p.31; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["triangle.pythagorean"],
      demand:
        "Use the Pythagorean theorem twice in a rectangle split into three triangles and add segments to find a side",
      status: "partial",
      templateIds: ["right-triangle-missing-leg", "right-triangle"],
      limitations:
        "Families find one missing side of one right triangle; chaining two right triangles inside a rectangle and adding the pieces of a side is not practised.",
    },
    {
      item: { number: "22", page: "PDF p.31; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["ratio.proportion", "ratio.units"],
      demand:
        "Scale a mixing ratio to a given amount stated in gallons and answer in cups through a chain of customary units",
      status: "partial",
      templateIds: ["ratio-missing", "unit-chain-conversion"],
      limitations:
        "ratio-missing scales a ratio within one unit and unit-chain-conversion converts through a chain; a mixture ratio that needs a gallon-to-cup chain first is not practised in one problem.",
    },
    {
      item: { number: "23", page: "PDF p.31; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["nonlinear.input-output", "number.scientific-notation"],
      demand:
        "Evaluate a function with a natural exponential term at a stated input and choose the closest value in scientific notation",
      status: "partial",
      templateIds: ["exponential-model-value", "standard-to-scientific"],
      limitations:
        "exponential-model-value evaluates base-b models numerically; evaluating a large power of e and choosing its nearest scientific-notation estimate is not practised.",
    },
    {
      item: { number: "24", page: "PDF p.31; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["circle.angle-units"],
      demand: "Convert an angle in degrees to radians as a multiple of pi",
      status: "covered",
      templateIds: ["degree-radian-conversion"],
      limitations: "",
    },
    {
      item: { number: "25", page: "PDF p.32; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["nonlinear.transform"],
      demand:
        "Describe the graph change when a constant is subtracted from a quadratic function's output",
      status: "covered",
      templateIds: ["parabola-shift", "function-shift-sentence"],
      limitations: "",
    },
    {
      item: { number: "26", page: "PDF p.32; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["nonlinear.literal"],
      demand:
        "Solve a formula with a scaled product containing a squared variable plus a constant for that variable",
      status: "partial",
      templateIds: ["nonlinear-formula-isolate", "formula-isolate"],
      limitations:
        "nonlinear-formula-isolate takes the root of a product formula with no added term, and formula-isolate removes added terms only in linear formulas; undoing an added constant before the square root is not practised.",
    },
    {
      item: { number: "27", page: "PDF p.32; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["probability.conditional"],
      demand:
        "Find a conditional probability from one row of a two-way frequency table with totals",
      status: "covered",
      templateIds: ["conditional-probability-value", "two-way-share"],
      limitations: "",
    },
    {
      item: { number: "28", page: "PDF p.33; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["circle.parts"],
      demand:
        "Find the perimeter of a regular hexagon inscribed in a circle of given diameter",
      status: "covered",
      templateIds: ["inscribed-polygon-reasoning"],
      limitations: "",
    },
    {
      item: { number: "29", page: "PDF p.33; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.not-scored"],
      archetypeIds: ["sequence.series-sum", "sequence.arithmetic"],
      demand:
        "Total four years of earnings that rise by a constant amount, given the first and fourth year",
      status: "covered",
      templateIds: ["series-recursion"],
      limitations: "",
    },
    {
      item: { number: "30", page: "PDF p.33; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["nonlinear.system", "circle.coordinate"],
      demand:
        "Count the points at one distance from the origin and another distance from the x-axis",
      status: "partial",
      templateIds: ["circle-line-system"],
      limitations:
        "circle-line-system classifies one stated line against a stated circle; turning two distance conditions into a circle and two horizontal lines and counting every intersection is not practised.",
    },
    {
      item: { number: "31", page: "PDF p.33; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["triangle.side-angle-order"],
      demand:
        "Order a triangle's sides from shortest to longest from the order of its angle measures",
      status: "covered",
      templateIds: ["triangle-side-angle-order"],
      limitations:
        "triangle-side-angle-order orders a triangle's sides from two of its angles, or its angles from its sides, by choice.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: { number: "32", page: "PDF p.34; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["fractions.multiply-whole"],
      demand:
        "Find a whole from two unit-fraction shares of it and the counts that make up the rest",
      status: "partial",
      templateIds: ["share-remainder-fractions"],
      limitations:
        "share-remainder-fractions finds the rest from a known whole; recovering the whole from the counted rest is the reverse direction and is not practised.",
    },
    {
      item: { number: "33", page: "PDF p.34; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["angle.relationships", "linear.solve"],
      demand:
        "Solve for x when a quadrilateral's two pairs of opposite angles are given as linear expressions",
      status: "partial",
      templateIds: ["triangle-angle-sum", "angle-equation"],
      limitations:
        "triangle-angle-sum and angle-equation solve for x from 180-degree sums and angles at a point; the 360-degree angle sum of a quadrilateral is not practised.",
    },
    {
      item: { number: "34", page: "PDF p.34; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["sequence.recursive"],
      demand:
        "Extend a recursively defined sequence whose added amount depends on the term's index",
      status: "partial",
      templateIds: ["nonlinear-recursion-term", "recursion-term-steps"],
      limitations:
        "Recursion families build each term from the previous term alone; a rule whose added amount is a function of the index n is not practised.",
    },
    {
      item: { number: "35", page: "PDF p.34; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["rational.order-absolute", "fractions.mixed-improper"],
      demand:
        "Count the integers that lie strictly between a negative and a positive improper fraction",
      status: "partial",
      templateIds: ["improper-whole-part", "number-line-distance"],
      limitations:
        "improper-whole-part finds the whole part of an improper fraction and number-line-distance measures between signed numbers; counting the integers strictly between two fractional bounds is not practised.",
    },
    {
      item: { number: "36", page: "PDF p.35; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["probability.event-sets", "probability.addition-rule"],
      demand:
        "Choose the probability that must be zero when two events are mutually exclusive",
      status: "covered",
      templateIds: ["event-relationship"],
      limitations:
        "event-relationship gives mutually exclusive events, in words or on a drawn chance device, and chooses the value of P(A and B) or the equation that holds, with P(A and B) = 0 among the choices.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: { number: "37", page: "PDF p.35; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: [
        "nonlinear.polynomial-zeros",
        "expression.polynomial-division",
      ],
      demand:
        "Find all zeros of an expanded cubic given one linear factor, where the quotient is a perfect square",
      status: "partial",
      templateIds: [
        "cubic-quotient-factored",
        "rg-polynomial-zeros-forms",
        "zeros-of-factored-product",
      ],
      limitations:
        "cubic-quotient-factored divides by a known factor and factors the quotient, and zero families list zeros of factored products; going from an expanded cubic and one factor to all distinct zeros, with a repeated root, is not one problem.",
    },
    {
      item: { number: "38", page: "PDF p.35; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["univariate.center"],
      demand:
        "Find the median of an even number of values given as a frequency table",
      status: "covered",
      templateIds: ["frequency-table-center"],
      limitations: "",
    },
    {
      item: { number: "39", page: "PDF p.35; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["univariate.center", "inference.estimate"],
      demand:
        "Estimate a population mean as the mean of a random sample given as a frequency table",
      status: "covered",
      templateIds: ["frequency-table-center"],
      limitations: "",
    },
    {
      item: { number: "40", page: "PDF p.36; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.not-scored"],
      archetypeIds: ["function.domain-range"],
      demand:
        "Decide what must be true of the radicand when its fourth root is a real number",
      status: "covered",
      templateIds: ["rule-domain-range"],
      limitations:
        "rule-domain-range (radicand) says a square root or fourth root of an expression is a real number and chooses what must be true of the expression.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: { number: "41", page: "PDF p.36; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["expression.extreme-from-bounds"],
      demand:
        "Find the greatest value of a product of quotients when each of three variables lies in a stated interval",
      status: "missing",
      templateIds: [],
      limitations:
        "No family asks for the greatest or least value of an expression by choosing each variable's interval endpoint.",
    },
    {
      item: { number: "42", page: "PDF p.36; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["univariate.spread"],
      demand:
        "Choose which of four small data sets has the largest standard deviation without computing it",
      status: "partial",
      templateIds: ["standard-deviation-compare"],
      limitations:
        "AMP compares the standard deviations of two data sets; choosing the most spread of four sets is not practiced.",
    },
    {
      item: { number: "43", page: "PDF p.36; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["measure.volume"],
      demand:
        "Find the volume of a solid from the rise of water in a cylinder of given diameter, as a multiple of pi",
      status: "partial",
      templateIds: ["cylinder-volume"],
      limitations:
        "cylinder-volume finds a cylinder's volume from its diameter and height; reading a rise in water level as the displaced volume of an added solid is not practised.",
    },
    {
      item: { number: "44", page: "PDF p.37; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["function.composition"],
      demand:
        "Find the input whose composition of three table-defined functions gives a stated output",
      status: "partial",
      templateIds: ["composition-value"],
      limitations:
        "composition-value evaluates a two-function composition forward from formulas, tables or graphs; three functions worked backward from the output to the input are not practised.",
    },
    {
      item: { number: "45", page: "PDF p.37; scoring key PDF p.6" },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["distribution.expectation"],
      demand:
        "Find the expected payoff of a two-outcome game when one outcome is stated as a multiple of the other's chance",
      status: "partial",
      templateIds: ["expected-value"],
      limitations:
        "expected-value gives the chances as equal spinner sections; deriving two probabilities from a stated ratio of chances before weighting the payoffs is not practised.",
    },
  ],
);
