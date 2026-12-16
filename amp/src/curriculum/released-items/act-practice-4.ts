import { defineLedger } from "./types";

/** Every mathematics question of ACT Practice Test 4 (26MC3), labeled once. All 45
 * questions have four choices and a calculator is permitted throughout.
 * Standards are the reporting category printed in the scoring key (act.N,
 * act.A, act.F, act.G, act.S or act.IES); the four questions the key marks
 * Not Scored print no category and carry act.not-scored. */
export const actPractice4 = defineLedger(
  {
    id: "act-practice-4",
    test: "ACT",
    form: "Practice Test 4 (26MC3)",
    url: "https://www.act.org/content/dam/act/secured/documents/ACT-Test-Prep-ACT-Practice-Test-4-Form.pdf",
    edition:
      "ACT Practice Test 4, 2026-2027 practice test booklet, form 26MC3; Mathematics Test, 45 questions",
    retrievedAt: "2026-12-16",
    sha256: "141c8073889bc0fe21539e485ee09d78b961eb4b10981bc0a3f62ad313d09fe2",
    supplements: [
      {
        role: "scoring key with reporting categories",
        url: "https://www.act.org/content/dam/act/secured/documents/ACT-Online-Practice-Test-4-Scoring-Key.pdf",
        sha256:
          "1dc52524ab67c2eb0e6201d813c0ca725298a428749ff1beedff988aaf9e246a",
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
      archetypeIds: ["circle.parts", "measure.area"],
      demand:
        "Find a rectangle's length from two equal tangent circles that fit side by side inside it",
      status: "partial",
      templateIds: ["mcas-circle-radius-distance"],
      limitations:
        "AMP relates a circle's radius, diameter and circumference; it does not read a length spanned by tangent circles inscribed in a rectangle.",
    },
    {
      item: {
        number: "2",
        page: "printed p.16; PDF p.16; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["univariate.center"],
      demand: "Find the mean of ten listed values",
      status: "covered",
      templateIds: ["mean-data"],
      limitations: "",
    },
    {
      item: {
        number: "3",
        page: "printed p.16; PDF p.16; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["ratio.proportion"],
      demand:
        "Scale a per-group rate up to a larger group, then subtract the amount on hand",
      status: "partial",
      templateIds: ["ratio-missing", "ratio-table-missing"],
      limitations:
        "AMP scales a ratio to a new amount; it does not add the further step of subtracting a supply already on hand.",
    },
    {
      item: {
        number: "4",
        page: "printed p.17; PDF p.17; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["nonlinear.input-output"],
      demand: "Evaluate a cubic profit model at a given input",
      status: "covered",
      templateIds: ["function-evaluation"],
      limitations: "",
    },
    {
      item: {
        number: "5",
        page: "printed p.17; PDF p.17; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["nonlinear.polynomial-zeros"],
      demand:
        "Choose the factored equation whose solution set is two given numbers",
      status: "covered",
      templateIds: ["zeros-from-factors"],
      limitations: "",
    },
    {
      item: {
        number: "6",
        page: "printed p.17; PDF p.17; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["measure.scale", "ratio.proportion"],
      demand:
        "Find an actual length from a scale drawing whose scale and measured length are mixed numbers",
      status: "partial",
      templateIds: ["scale-drawing"],
      limitations:
        "AMP's scale drawings use whole-number scales with decimal lengths; it does not use a mixed-number scale or a mixed-number measured length.",
    },
    {
      item: {
        number: "7",
        page: "printed p.17; PDF p.17; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["matrix.operations"],
      demand: "Add two 2x2 matrices",
      status: "covered",
      templateIds: ["matrix-operations"],
      limitations: "",
    },
    {
      item: {
        number: "8",
        page: "printed p.18; PDF p.18; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.not-scored"],
      archetypeIds: ["number.lcm"],
      demand:
        "Count how many of the first several hundred arrivals are multiples of two given numbers at once",
      status: "partial",
      templateIds: ["least-common-multiple"],
      limitations:
        "AMP finds the least common multiple of two numbers; it does not count the common multiples below a limit.",
    },
    {
      item: {
        number: "9",
        page: "printed p.18; PDF p.18; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["shape.solid-properties"],
      demand:
        "Decide which statement about coplanar points, collinear points, parallel planes or parallel edges of a rectangular prism is true",
      status: "missing",
      templateIds: [],
      limitations:
        "No family reasons about points, lines and planes in a drawn prism; the solid-property families count or compare faces and edges of whole solids.",
    },
    {
      item: {
        number: "10",
        page: "printed p.18; PDF p.18; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["nonlinear.transform"],
      demand:
        "Describe the graph shift produced by adding a constant to a quadratic's output",
      status: "covered",
      templateIds: ["transform-equation"],
      limitations: "",
    },
    {
      item: {
        number: "11",
        page: "printed p.18; PDF p.18; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["bivariate.linear-fit"],
      demand:
        "Find the k in y = kx that best fits a table of noisy data, then predict y at a new x",
      status: "partial",
      templateIds: ["regression-line-predict", "variation-constant"],
      limitations:
        "AMP predicts from a stated fitted line and finds k from exact direct-variation pairs; it does not choose the best integer k for noisy tabled data before predicting.",
    },
    {
      item: {
        number: "12",
        page: "printed p.19; PDF p.19; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["triangle.relationships"],
      demand:
        "Solve for x when corresponding sides of two similar triangles are linear expressions",
      status: "partial",
      templateIds: ["similar-triangles-side", "similar-triangle-side"],
      limitations:
        "AMP finds a missing side of similar triangles from numeric sides; it does not solve for x when corresponding sides are algebraic expressions.",
    },
    {
      item: {
        number: "13",
        page: "printed p.19; PDF p.19; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["percent.of"],
      demand:
        "Keep a savings rate as the same percent of pay after a raise and total the savings over two periods of weeks",
      status: "partial",
      templateIds: ["percent-of", "staar-salary-percent"],
      limitations:
        "AMP finds a percent of an amount and a raise; it does not carry a rate found from one pay to a new pay and total weekly amounts over two periods.",
    },
    {
      item: {
        number: "14",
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
        number: "15",
        page: "printed p.19; PDF p.19; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["expression.rational", "function.domain-range"],
      demand: "Find the input where a rational function is undefined",
      status: "covered",
      templateIds: ["rational-expression-domain"],
      limitations: "",
    },
    {
      item: {
        number: "16",
        page: "printed p.19; PDF p.19; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.not-scored"],
      archetypeIds: ["nonlinear.system", "circle.coordinate"],
      demand:
        "Count the points at a given distance from the origin and a given distance from the x-axis",
      status: "partial",
      templateIds: ["circle-line-system", "circle-equation"],
      limitations:
        "AMP classifies the intersections of one circle and one line given by equations; it does not translate two distance conditions into a circle and two lines and count the points.",
    },
    {
      item: {
        number: "17",
        page: "printed p.20; PDF p.20; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["fractions.complex"],
      demand: "Evaluate a nested fraction expression at a given value of x",
      status: "covered",
      templateIds: ["complex-fraction"],
      limitations: "",
    },
    {
      item: {
        number: "18",
        page: "printed p.20; PDF p.20; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["expression.factor"],
      demand: "Factor a quadratic trinomial with leading coefficient 9",
      status: "covered",
      templateIds: ["nonmonic-quadratic-factorization"],
      limitations: "",
    },
    {
      item: {
        number: "19",
        page: "printed p.20; PDF p.20; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["inference.estimate"],
      demand:
        "Estimate how many of a population fall in one category from a random sample's table of counts",
      status: "covered",
      templateIds: ["sample-proportion-estimate"],
      limitations: "",
    },
    {
      item: {
        number: "20",
        page: "printed p.20; PDF p.20; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["expression.polynomial", "expression.factor"],
      demand:
        "Divide a binomial by a constant and choose the simplified expression",
      status: "partial",
      templateIds: ["factor-out-choice", "greatest-monomial-factor"],
      limitations:
        "AMP factors a number out of a polynomial; it does not pose dividing a polynomial by a constant as a fraction to simplify.",
    },
    {
      item: {
        number: "21",
        page: "printed p.21; PDF p.21; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["triangle.relationships"],
      demand:
        "Choose the angle congruence that completes an ASA proof for two triangles meeting at a point",
      status: "covered",
      templateIds: ["triangle-congruence-criteria"],
      limitations: "",
    },
    {
      item: {
        number: "22",
        page: "printed p.21; PDF p.21; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["percent.successive"],
      demand:
        "Recover an original price from the final price after two successive discounts",
      status: "covered",
      templateIds: ["percent-chain"],
      limitations: "",
    },
    {
      item: {
        number: "23",
        page: "printed p.21; PDF p.21; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["sequence.geometric", "complex.arithmetic"],
      demand:
        "Find the next term of a geometric sequence whose common ratio is imaginary",
      status: "partial",
      templateIds: ["geometric-signed-term", "complex-multiplication"],
      limitations:
        "AMP finds geometric terms with real signed ratios and multiplies complex numbers separately; it does not use an imaginary common ratio.",
    },
    {
      item: {
        number: "24",
        page: "printed p.21; PDF p.21; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["trig.sinusoid-features"],
      demand:
        "Read the amplitude and period of a cosine function from its rule and graph",
      status: "covered",
      templateIds: ["sinusoid-parameters"],
      limitations: "",
    },
    {
      item: {
        number: "25",
        page: "printed p.22; PDF p.22; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["inference.simulation", "inference.margin"],
      demand:
        "Pick which reported coin-flip result gives the strongest evidence of an unfair coin, comparing small and very large numbers of flips",
      status: "partial",
      templateIds: ["simulation-consistency-check", "sample-size-margin"],
      limitations:
        "AMP judges one result against a chart of simulated outcomes and compares margins by sample size; it does not rank several flip results by how far they depart from one half given their sample sizes.",
    },
    {
      item: {
        number: "26",
        page: "printed p.22; PDF p.22; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["percent.of", "time.rename-units"],
      demand:
        "Find how many equal-length breaks fill a percent of a half-hour interval, converting minutes to seconds",
      status: "partial",
      templateIds: ["percent-of", "rename-time-units"],
      limitations:
        "AMP finds a percent of an amount and renames time units separately; it does not chain them with a division into equal parts.",
    },
    {
      item: {
        number: "27",
        page: "printed p.22; PDF p.22; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["bivariate.linear-fit"],
      demand:
        "Find the residual for the smallest input in a data table using a given linear model",
      status: "covered",
      templateIds: ["residual-value"],
      limitations: "",
    },
    {
      item: {
        number: "28",
        page: "printed p.23; PDF p.23; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.not-scored"],
      archetypeIds: ["linear.structure"],
      demand:
        "Find the ratio x/y from an equation setting a ratio of two linear expressions equal to a fraction",
      status: "partial",
      templateIds: ["sat-entry-fn-related-value"],
      limitations:
        "AMP finds a related expression from a linear equation and inverts a given ratio; it does not cross-multiply a rational equation in x and y to find x/y.",
    },
    {
      item: {
        number: "29",
        page: "printed p.23; PDF p.23; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["number.rational-irrational"],
      demand:
        "Choose the true statement about sums and products of rational and irrational numbers",
      status: "covered",
      templateIds: ["number-system-closure-classify"],
      limitations: "",
    },
    {
      item: {
        number: "30",
        page: "printed p.23; PDF p.23; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["nonlinear.rational-radical"],
      demand:
        "Count the solutions of an equation setting the reciprocal of a square root equal to zero",
      status: "partial",
      templateIds: ["rational-extraneous-single", "radical-equation-check"],
      limitations:
        "AMP solves rational and radical equations and rejects extraneous candidates; it does not ask why a fraction with a constant nonzero numerator can never equal zero.",
    },
    {
      item: {
        number: "31",
        page: "printed p.23; PDF p.23; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["coordinate.polygon-measure"],
      demand:
        "Find the area of a right triangle with legs parallel to the axes from two of its vertices",
      status: "partial",
      templateIds: ["coordinate-polygon"],
      limitations:
        "AMP finds area from all listed vertices; it does not infer the right-angle vertex from sides parallel to the axes.",
    },
    {
      item: {
        number: "32",
        page: "printed p.23; PDF p.23; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["complex.quadratic"],
      demand:
        "Choose a nonreal solution of a quadratic with leading coefficient 2",
      status: "covered",
      templateIds: ["nonmonic-complex-quadratic"],
      limitations: "",
    },
    {
      item: {
        number: "33",
        page: "printed p.24; PDF p.24; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["number.approximate-roots"],
      demand:
        "Locate a square root between labeled points that split a number line into ten equal parts",
      status: "partial",
      templateIds: ["root-nearest-tenth", "root-between-integers"],
      limitations:
        "AMP approximates a root to tenths and between whole numbers; it does not place a root among labeled points spaced at a non-unit interval.",
    },
    {
      item: {
        number: "34",
        page: "printed p.24; PDF p.24; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["probability.direct"],
      demand:
        "Find the probability that a random pairing of teams avoids two named teams",
      status: "partial",
      templateIds: ["simple-probability"],
      limitations:
        "AMP finds one-draw probabilities from stated equally likely outcomes; it does not ask the learner to see that a random pairing makes each other team an equally likely opponent.",
    },
    {
      item: {
        number: "35",
        page: "printed p.24; PDF p.24; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["bivariate.growth", "exponential.context"],
      demand:
        "Choose the exponential growth rule among root, power and other rules in time",
      status: "partial",
      templateIds: ["linear-or-exponential", "exponential-model-rule"],
      limitations:
        "AMP tells linear from exponential growth in contexts and tables and chooses an exponential rule for a story; it does not pick the exponential rule out of power and root rules.",
    },
    {
      item: {
        number: "36",
        page: "printed p.24; PDF p.24; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.IES"],
      archetypeIds: ["measure.volume", "measure.surface"],
      demand: "Find a cube's volume from the perimeter of its cross-shaped net",
      status: "partial",
      templateIds: ["net-surface-area"],
      limitations:
        "AMP finds surface area from a net; it does not count the edges on a net's perimeter to find the cube's edge and then its volume.",
    },
    {
      item: {
        number: "37",
        page: "printed p.25; PDF p.25; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: [
        "triangle.congruence-correspondence",
        "triangle.relationships",
      ],
      demand:
        "Use a congruence and a similarity statement to name the side equal to a product and quotient of other sides",
      status: "partial",
      templateIds: ["corresponding-angle-transfer", "similar-triangles-side"],
      limitations:
        "AMP reads corresponding angles from one congruence or similarity statement; it does not chain a similarity proportion with a congruence to name an equal side.",
    },
    {
      item: {
        number: "38",
        page: "printed p.25; PDF p.25; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["transformation.image", "transform.rule"],
      demand:
        "Give the image of a symbolic point after a reflection across the x-axis and a vertical translation",
      status: "partial",
      templateIds: ["transformation-image", "transformation-rule-slots"],
      limitations:
        "AMP applies motions to numeric points and matches single motions with rules; it does not compose a reflection and a translation on a point written with letters.",
    },
    {
      item: {
        number: "39",
        page: "printed p.25; PDF p.25; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.not-scored"],
      archetypeIds: ["conic.standard-form"],
      demand:
        "Choose the ellipse that passes through the vertices of two hyperbolas given in standard form",
      status: "partial",
      templateIds: ["conic-standard-form"],
      limitations:
        "AMP reads ellipse centers and axis ends and names a hyperbola; it does not read hyperbola vertices or build the ellipse through four given vertices.",
    },
    {
      item: {
        number: "40",
        page: "printed p.26; PDF p.26; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.G"],
      archetypeIds: ["trig.oblique-triangle"],
      demand:
        "Choose the law of cosines equation that gives the smallest angle of a triangle with three known sides",
      status: "partial",
      templateIds: ["oblique-triangle-solve", "triangle-law-reasoning"],
      limitations:
        "AMP solves for an angle with the law of cosines and chooses which law starts a solution; it does not ask which law-of-cosines equation isolates the angle opposite the shortest side.",
    },
    {
      item: {
        number: "41",
        page: "printed p.26; PDF p.26; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.A"],
      archetypeIds: ["expression.verbal", "linear.context"],
      demand:
        "Write two workers' combined pay from an hourly wage, a difference in hours and a commission on their total sales",
      status: "partial",
      templateIds: ["two-step-equation-model", "total-and-cost-equation"],
      limitations:
        "AMP chooses one-variable models for a rate plus a fee and one equation for two quantities; it does not combine two hourly wages with an hours offset and a shared commission.",
    },
    {
      item: {
        number: "42",
        page: "printed p.26; PDF p.26; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["nonlinear.polynomial-zeros", "complex.root-count"],
      demand:
        "Choose the graph of a polynomial from its real zeros and one nonreal zero",
      status: "partial",
      templateIds: ["zero-multiplicity", "polynomial-root-count"],
      limitations:
        "AMP links factors to crossings and counts complex roots; it does not choose a graph from zeros that include a nonreal number, using the conjugate to fix the degree.",
    },
    {
      item: {
        number: "43",
        page: "printed p.26; PDF p.26; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.F"],
      archetypeIds: ["sequence.infinite-geometric-sum"],
      demand:
        "Find the sum of an infinite geometric series with a negative ratio",
      status: "covered",
      templateIds: ["infinite-geometric-sum"],
      limitations: "",
    },
    {
      item: {
        number: "44",
        page: "printed p.27; PDF p.27; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.N"],
      archetypeIds: ["ratio.units", "measure.area"],
      demand:
        "Find a rectangle's area in square inches from sides given in feet",
      status: "partial",
      templateIds: ["compound-unit-conversion"],
      limitations:
        "AMP converts a stated area or volume between units with the factor given; it does not find the area from two lengths in feet and convert it without a stated factor.",
    },
    {
      item: {
        number: "45",
        page: "printed p.27; PDF p.27; scoring key PDF p.6",
      },
      responseFormat: "choice",
      standards: ["act.S"],
      archetypeIds: ["probability.counting-principle"],
      demand:
        "Count the integers in a range with at least one given digit by subtracting those with none, written as powers",
      status: "partial",
      templateIds: ["counting-principle"],
      limitations:
        "AMP multiplies the choices at each stage; it does not count an at-least-one event by the complement or answer with a difference of powers.",
    },
  ],
);
