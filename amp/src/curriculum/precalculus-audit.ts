/**
 * Scope of each learning objective in the Fall 2026 Course and Exam Description.
 * Codes refer to learning objectives, not the finer essential-knowledge statements.
 * A practice link exercises part of the objective. A preparation link exercises a
 * prerequisite only. The check describes work to collect outside numeric grading.
 */
function component(
  id: string,
  templates: string,
  check: string,
  preparation = false,
) {
  return {
    id,
    topic: id.slice(0, -2),
    templateIds: templates.split(" "),
    check,
    level: preparation ? "preparation" : "practice",
  };
}
function prepare(id: string, templates: string, check: string) {
  return component(id, templates, check, true);
}

export const objectives = [
  component(
    "1.1.A",
    "average-rate-display pcx-wave-rates",
    "Describe the direction of each quantity on consecutive intervals and distinguish a falling value from a falling rate.",
  ),
  prepare(
    "1.1.B",
    "compare-representations",
    "Draw two different continuous graphs compatible with the same five measurements. Mark what the measurements leave undetermined.",
  ),
  component(
    "1.2.A",
    "pcx-secant average-rate-formula",
    "Compare two local estimates using intervals of the same short length. Explain how the interval width affects the estimate.",
  ),
  component(
    "1.2.B",
    "pcx-wave-rates pcx-secant",
    "Give an interval where the outputs decrease but the rates increase. Support it with slopes and a sketch.",
  ),
  component(
    "1.3.A",
    "average-rate-steps pcx-secant",
    "Use a difference quotient for a sequence and for a function on unequal intervals. Keep the units.",
  ),
  component(
    "1.3.B",
    "pcx-rate-table",
    "Compare the changes of adjacent slopes on equal input steps for a line, a quadratic and a cubic.",
  ),
  component(
    "1.4.A",
    "cubic-graph-statement pcx-constraint",
    "Mark turns and changes of concavity separately. Explain whether a horizontal tangent always gives an extremum.",
  ),
  component(
    "1.5.A",
    "zero-multiplicity polynomial-root-count complex-quadratic-factors",
    "Recover a real polynomial of least degree from intercept behavior and a nonreal zero. Justify every factor.",
  ),
  component(
    "1.5.B",
    "fl-even-odd-classify",
    "Prove the parity of a polynomial by substitution. Give an example of neither symmetry.",
  ),
  component(
    "1.6.A",
    "polynomial-behavior-description",
    "Use the leading term to justify both limits, including a negative odd-degree example.",
  ),
  component(
    "1.7.A",
    "rational-function-features pcx-quotient-line",
    "Explain why the remainder divided by the denominator vanishes in both directions. Include a polynomial asymptote above degree one.",
  ),
  component(
    "1.8.A",
    "pcx-canceled-zero",
    "List zeros with multiplicity. Explain why the original excluded values stay excluded.",
  ),
  component(
    "1.9.A",
    "pcx-canceled-zero one-sided-behavior-choice",
    "Determine the signs of both one-sided limits at every surviving pole.",
  ),
  component(
    "1.10.A",
    "pcx-hole pcx-canceled-zero",
    "Label both coordinates of each missing point and compare with an example where a denominator factor survives cancellation.",
  ),
  component(
    "1.11.A",
    "polynomial-identity-use pcx-canceled-zero",
    "Show exactly where the original and rewritten expressions agree. State all restrictions.",
  ),
  component(
    "1.11.B",
    "polynomial-quotient pcx-quotient-line",
    "Write the long division and verify it by multiplying back and adding the remainder.",
  ),
  component(
    "1.11.C",
    "binomial-coefficient",
    "Write the entire expansion, including signs and powers, and check it at a convenient input.",
  ),
  component(
    "1.12.A",
    "transform-point transform-equation",
    "Track three points through a horizontal dilation and translation. Compare the effect of reversing the order.",
  ),
  component(
    "1.13.A",
    "nonlinear-data-model",
    "Choose between two plausible families and give one observation that could distinguish them.",
  ),
  component(
    "1.13.B",
    "pcx-model-window pcx-constraint pcx-drift",
    "State an assumption, a physical restriction and a measurable sign that the forecast has stopped working.",
  ),
  component(
    "1.14.A",
    "quadratic-from-data pcx-rate-table",
    "Construct a higher-degree polynomial from data. Explain why fewer constraints can leave several models possible.",
  ),
  prepare(
    "1.14.B",
    "rational-model-features",
    "Build a rational model from a fixed cost shared among people and a per-person cost. Explain the asymptote.",
  ),
  component(
    "1.14.C",
    "pcx-secant pcx-constraint",
    "Use a fitted model to answer a new question and distinguish interpolation from extrapolation.",
  ),

  component(
    "2.1.A",
    "arithmetic-sequence-as-function",
    "Write a recursive rule with its starting index, then explain its equivalence to the explicit rule.",
  ),
  component(
    "2.1.B",
    "geometric-rule-forms geometric-sequence-as-function",
    "Recover a common ratio and supply both forms of the rule. Check the first two indexed terms.",
  ),
  component(
    "2.2.A",
    "linear-or-exponential exponential-decay-table",
    "Extend each of two sequences to a real-input function. Explain why a negative common ratio complicates the exponential extension.",
  ),
  component(
    "2.2.B",
    "exponential-passes-linear",
    "Compare equal input steps and explain why initial growth alone can be misleading.",
  ),
  component(
    "2.3.A",
    "exponential-domain-range graph-exponential-points",
    "Show intercepts, horizontal asymptote and range after a reflection and translation.",
  ),
  component(
    "2.4.A",
    "growth-model-rewrite exponential-time-scale",
    "Express one growth rule with two different time units. Verify that both give the same answer after one year.",
  ),
  component(
    "2.5.A",
    "pcx-exp-fit exponential-model-rule",
    "Fit an exponential from two later readings. Report both parameters and verify the fit.",
  ),
  component(
    "2.5.B",
    "exponential-model-value exponential-target-time",
    "Find the threshold time and decide whether to round up or down in context.",
  ),
  prepare(
    "2.6.A",
    "pcx-exp-fit quadratic-from-data",
    "Use technology to fit linear, quadratic and exponential regressions to the same noisy data. Record the fitted equations.",
  ),
  component(
    "2.6.B",
    "residual-value model-residual-conclusion",
    "Plot signed residuals and use any pattern to critique a fit. Test a held-out observation.",
  ),
  component(
    "2.7.A",
    "pcx-composition composition-value",
    "Show each intermediate input and check whether the outer rule accepts it.",
  ),
  component(
    "2.7.B",
    "composition-expression",
    "Give a formula and a table for a composition. Describe restrictions inherited from both rules.",
  ),
  prepare(
    "2.7.C",
    "composition-order-choice composition-expression",
    "Decompose an unfamiliar rule in two different ways. Recompose to check each.",
  ),
  component(
    "2.8.A",
    "inverse-value pcx-preimages",
    "Reverse a table of pairs and determine whether it defines a function.",
  ),
  component(
    "2.8.B",
    "inverse-expression trig-one-to-one-intervals",
    "Restrict a domain, derive an inverse formula and verify the two compositions on their own domains.",
  ),
  component(
    "2.9.A",
    "logarithm-value log-exponential-form",
    "Evaluate a logarithm with fractional base and explain its sign by exponentiation.",
  ),
  prepare(
    "2.10.A",
    "inverse-exponential-root exponential-log-solution",
    "Reflect exponential points across the diagonal. Label the domain, range and boundary of the inverse.",
  ),
  component(
    "2.11.A",
    "log-base-fraction-graph",
    "Sketch a translated logarithm with a base below one. Write its one-sided limit.",
  ),
  component(
    "2.12.A",
    "log-expand change-of-base",
    "Condense a weighted sum into one logarithm and compare domains before and after rewriting.",
  ),
  component(
    "2.13.A",
    "log-equation pcx-exp-roots",
    "Solve an inequality with a base below one. Explain reversal of order and check all boundary restrictions.",
  ),
  prepare(
    "2.13.B",
    "inverse-expression exponential-log-solution",
    "Derive the inverse of a translated exponential and verify both compositions with domain restrictions.",
  ),
  component(
    "2.14.A",
    "pcx-log-fit pcx-log-scale",
    "Write and solve the parameter equations with full precision. Use a third observation to check the model.",
  ),
  component(
    "2.15.A",
    "pcx-semilog",
    "Compare a curved and a straight semi-log plot. Explain the significance of equal changes in log output.",
  ),
  prepare(
    "2.15.B",
    "pcx-semilog",
    "Transform positive data and fit a line. Convert its slope and intercept to the original exponential model.",
  ),

  prepare(
    "3.1.A",
    "pcx-cycle",
    "Sketch two periods from a verbal description, marking the initial direction, time scale and extreme values.",
  ),
  component(
    "3.1.B",
    "pcx-cycle sinusoid-model",
    "Determine the least period and compare the motion at two equal heights.",
  ),
  component(
    "3.2.A",
    "unit-circle-coordinate special-angle-exact-value",
    "Derive all three ratios from one terminal point. Identify where tangent is undefined.",
  ),
  component(
    "3.3.A",
    "trig-symmetry-value unit-circle-symmetry-derivation",
    "Scale a unit-circle point to a larger circle and explain the signs after reflection.",
  ),
  prepare(
    "3.4.A",
    "unit-circle-coordinate trig-periodicity-explanation",
    "Project coordinates of a moving point onto two graphs with angle on the horizontal axis.",
  ),
  component(
    "3.5.A",
    "sinusoid-parameters pcx-wave-rates",
    "Describe sign, direction and curvature over a complete period. Distinguish extrema from midline crossings.",
  ),
  component(
    "3.6.A",
    "sinusoid-compare-rule pcx-cycle",
    "Find all four transformation parameters. Give a second phase choice that produces the same function.",
  ),
  component(
    "3.7.A",
    "sinusoid-model pcx-cycle tide-cosine-equation",
    "From a rotation rate write an equation and check five successive quarter-cycle points.",
  ),
  prepare(
    "3.8.A",
    "tangent-quadrant-cosine",
    "Graph the slope of a rotating ray against its angle and justify each break.",
  ),
  component(
    "3.8.B",
    "pcx-tangent",
    "Describe the range, period and direction on every branch, with one-sided behavior at the boundaries.",
  ),
  component(
    "3.8.C",
    "pcx-tangent",
    "Find the effect of horizontal scaling, reflection and shifting on the graph and its asymptotes.",
  ),
  component(
    "3.9.A",
    "restricted-trig-inverse trig-restriction-domain-graph",
    "Construct all three inverse graphs from restricted branches and explain the endpoints.",
  ),
  component(
    "3.10.A",
    "pcx-angle-set trig-equation-solutions",
    "Find a complete solution set, then solve a related inequality and justify endpoint inclusion.",
  ),
  component(
    "3.11.A",
    "pcx-tangent pcx-reciprocal",
    "Sketch a quotient or reciprocal from the original sine and cosine, identifying all breaks.",
  ),
  component(
    "3.12.A",
    "pcx-identity trig-identity-value",
    "Show a Pythagorean rewrite step by step and preserve the original restrictions.",
  ),
  component(
    "3.12.B",
    "pcx-identity",
    "Derive a double-angle identity from the sum formula and use it to verify a rewrite.",
  ),
  prepare(
    "3.12.C",
    "pcx-identity pcx-angle-set",
    "Rewrite a mixed sine and cosine equation in a single function, factor and recover all required angles.",
  ),
  component(
    "3.13.A",
    "polar-cartesian-conversion",
    "Give two polar names for one rectangular point using opposite signs for the radius.",
  ),
  component(
    "3.14.A",
    "pcx-polar-circle polar-graph-identify",
    "Sketch a polar graph in angle order, showing where a negative radius places the point.",
  ),
  component(
    "3.15.A",
    "pcx-polar-distance",
    "Compare signed radius, distance from the pole and distance traveled throughout an interval.",
  ),

  component(
    "4.1.A",
    "parametric-linear-motion parametric-rectangular-convert",
    "Make a time table and draw arrows on the path. Include any retraced segment.",
  ),
  component(
    "4.2.A",
    "parametric-linear-motion",
    "Decide whether two particles reaching the same point collide by comparing arrival times.",
  ),
  component(
    "4.3.A",
    "pcx-velocity",
    "Distinguish vertical motion from a stop. Explain when a slope is undefined.",
  ),
  component(
    "4.4.A",
    "parametric-linear-motion pcx-circle",
    "Write rules for a segment and a circle with specified start, speed and direction.",
  ),
  prepare(
    "4.5.A",
    "pcx-circle",
    "Sketch both branches of an implicit curve, marking where each vertical line meets the graph.",
  ),
  component(
    "4.5.B",
    "pcx-circle",
    "Describe how the coordinates vary on each branch and identify a valid domain.",
  ),
  component(
    "4.6.A",
    "conic-standard-form pcx-focus-rule",
    "Derive equations from distance conditions. Include both axis orientations and a focus-directrix example.",
  ),
  component(
    "4.7.A",
    "parametric-rectangular-convert",
    "Supply two parametrizations of one curve and compare their directions and speeds.",
  ),
  prepare(
    "4.7.B",
    "pcx-circle pcx-focus-rule",
    "Parametrize a translated ellipse and a hyperbola. Verify the equations and state the intervals traced.",
  ),
  component(
    "4.8.A",
    "vector-components",
    "Describe direction and magnitude independently of the starting point.",
  ),
  component(
    "4.8.B",
    "vector-resultant fl-vector-dot-product",
    "Use a diagram to distinguish vector addition, scalar multiplication and a dot product.",
  ),
  prepare(
    "4.8.C",
    "vector-components",
    "Normalize a nonzero vector and explain why a zero vector cannot be normalized.",
  ),
  component(
    "4.8.D",
    "fl-vector-angle fl-vector-dot-product",
    "Find the angle between vectors and interpret the sign of their dot product.",
  ),
  component(
    "4.9.A",
    "pcx-velocity parametric-linear-motion",
    "Write position and displacement as vector-valued functions and distinguish their origins.",
  ),
  component(
    "4.10.A",
    "matrix-operations",
    "Predict product dimensions before multiplying. Check a single entry with a row and column.",
  ),
  component(
    "4.11.A",
    "matrix-inverse-determinant",
    "Compute an inverse and verify in both orders.",
  ),
  component(
    "4.11.B",
    "matrix-inverse-determinant",
    "Connect a zero determinant to dependent columns and a collapsed area.",
  ),
  component(
    "4.12.A",
    "matrix-transformation pcx-compose",
    "Trace a triangle under a linear map by computing each image vector.",
  ),
  component(
    "4.13.A",
    "matrix-transformation",
    "Construct a matrix from the images of the coordinate unit vectors.",
  ),
  component(
    "4.13.B",
    "pcx-compose",
    "Demonstrate the order of a composition with an example where reversing the factors matters.",
  ),
  prepare(
    "4.13.C",
    "matrix-inverse-determinant pcx-compose",
    "Undo a composed transformation and justify the order of the inverse factors.",
  ),
  component(
    "4.14.A",
    "pcx-transition",
    "Construct a transition matrix from rates and identify which direction of summation conserves the total.",
  ),
  component(
    "4.14.B",
    "pcx-transition",
    "Predict several steps and reconstruct a past state when the inverse exists. Check feasibility of the reconstructed counts.",
  ),
];

/**
 * State comparisons use the identifier inventories in florida/hs and texas/hs.
 * Group by mathematical task across jurisdictions, preserving distinct IDs.
 * Each prompt is an additional check. The key gives the teacher a result or
 * observable criterion. Empty practice means the task needs separate instruction.
 */
export const stateSources = {
  florida:
    "https://web02.fldoe.org/rules/Uploads/mathematics2025%206A-1.09412.pdf#page=241",
  texas:
    "https://tea.texas.gov/curriculum-and-instruction/instructional-materials/review-and-adoption-process/breakout-documents/math-precalculus-breakout-p2015.pdf",
} as const;

function state(
  fl: string,
  tx: string,
  templates: string,
  prompt: string,
  key: string,
) {
  const words = (s: string) => (s ? s.split(" ") : []);
  return {
    florida: words(fl).map((code) => "MA.912." + code),
    texas: words(tx).map((code) => "TX.PC." + code),
    templateIds: words(templates),
    prompt,
    key,
  };
}

export const stateChecks = [
  state(
    "",
    "1.A 1.B 1.C 1.D 1.E 1.F 1.G",
    "",
    "A tank holds 10 liters at minute 2 and 26 liters at minute 6. Compare a constant inflow and a linearly increasing inflow starting at zero at minute 2. Estimate the amount at minute 4. Present the reasoning to a classmate who did not see the original data.",
    "The line gives 18 liters. The rising inflow gives 14 because half the time gives a quarter of the total gain. Require units, justified tools, two representations, an assumption, a check against data and a clear conclusion.",
  ),
  state(
    "AR.5.7 AR.5.9",
    "2.N 5.G 5.H 5.I",
    "pcx-exp-fit pcx-log-fit log-expand",
    "A quantity starts at 12 and triples every two hours. When does it reach 60? Write and graph the inverse rule for elapsed time.",
    "P(t) = 12 × 3^(t/2) for t ≥ 0. Its inverse is 2 log₃(P/12) for P ≥ 12. The time is 2 log₃ 5 hours.",
  ),
  state(
    "AR.6.3 AR.6.4 AR.6.6",
    "2.J 5.J",
    "zeros-from-factors complex-quadratic-factors cubic-graph-statement",
    "Construct the least-degree monic real polynomial with a double zero at 1 and a zero at 2i. Sketch its tails.",
    "It is (x − 1)²(x² + 4). The conjugate is required. Both tails rise.",
  ),
  state(
    "AR.7.4",
    "",
    "",
    "A square garden has area A square meters, excluding a surrounding border that is 2 meters wide. Graph the outside side length against A and give its domain.",
    "The length is √A + 4 meters for A ≥ 0 if the zero-area case is allowed. The graph begins at (0, 4).",
  ),
  state(
    "AR.8.3",
    "2.K 2.L 2.M",
    "pcx-canceled-zero pcx-hole pcx-quotient-line",
    "Compare the one-sided behavior of (x² − 4)/((x − 2)(x + 1)) at 2 and −1.",
    "Both limits at 2 are 4/3. At −1 the left limit is negative infinity and the right limit is positive infinity.",
  ),
  state(
    "AR.9.3",
    "",
    "",
    "Find every intersection of y = x² and y = x + 2 algebraically. Check on a graph.",
    "The points are (−1, 1) and (2, 4). Equating outputs gives (x + 1)(x − 2) = 0.",
  ),
  state(
    "AR.9.10",
    "",
    "",
    "Parking for any positive duration up to one hour costs $4. Each extra hour or fraction costs $2. Graph cost against positive duration through three hours.",
    "Use values 4, 6 and 8 on (0, 1], (1, 2] and (2, 3]. Mark the included ends.",
  ),
  state(
    "AR.10.1 AR.10.2 AR.10.5",
    "5.B",
    "arithmetic-sequence-as-function geometric-rule-forms",
    "List two rules starting at 6 and then 12. Write both recursively and explicitly, starting at index 1.",
    "Add 6 for 6n. Multiply by 2 for 6 × 2^(n−1). Both recurrences need a first term.",
  ),
  state(
    "AR.10.3",
    "5.C",
    "arithmetic-sequence-as-function",
    "Rows of seats start with 12 seats and gain 3 per row. Find the total in 20 rows by pairing first and last.",
    "The last has 69 seats. Ten pairs of 81 give 810 seats.",
  ),
  state(
    "AR.10.4",
    "5.A 5.D 5.E",
    "sigma-notation-represent geometric-series-sum infinite-geometric-sum",
    "Write 16 + 8 + 4 + 2 in sigma notation and compare its sum with the infinite continuation.",
    "Sum 16 × (1/2)^k from k = 0 through 3 to obtain 30. The infinite series converges to 32.",
  ),
  state(
    "",
    "5.F",
    "binomial-coefficient",
    "Find the coefficient of x³ in (2x − 1)⁵ and justify the sign.",
    "Ten choices of three factors yield 10 × 8 × 1 = 80.",
  ),
  state(
    "F.1.4 F.1.7",
    "2.I",
    "pcx-secant compare-representations",
    "Simplify the difference quotient of f(x) = x² at x with step h. Compare with the graph between 2 and 5.",
    "For nonzero h the quotient is 2x + h. Substituting x = 2 and h = 3 gives slope 7.",
  ),
  state(
    "F.3.3",
    "",
    "",
    "Let f(x) = √x and g(x) = x − 1. State the domain of f/g and explain each exclusion.",
    "All x ≥ 0 except 1. Negative inputs violate the square root and 1 makes the denominator zero.",
  ),
  state(
    "F.3.4 F.3.5",
    "2.A 2.B 2.C",
    "pcx-composition composition-expression",
    "A store subtracts $5 and gives a 10% discount. Compare both orders on $40. Decompose the rule 0.9(x − 5).",
    "Discount after subtraction gives $31.50. Reverse order gives $31. Subtract 5 first and then multiply by 0.9 for the stated rule.",
  ),
  state(
    "F.3.7 F.3.8 F.3.9",
    "2.E",
    "pcx-preimages inverse-expression",
    "Give two different domain restrictions making f(x) = (x − 3)² invertible. Verify the inverses at 16.",
    "For x ≥ 3 use 3 + √y and for x ≤ 3 use 3 − √y. The preimages are 7 and −1.",
  ),
  state(
    "",
    "2.D 2.F 2.G",
    "fl-even-odd-classify transform-equation",
    "Sketch y = (x − 2)⁴. Does the transformed rule have even symmetry about the vertical axis through the origin?",
    "It is symmetric about x = 2. Its outputs at 1 and −1 differ, so the rule is not even.",
  ),
  state(
    "GR.7.1",
    "3.F",
    "cone-section-name",
    "Describe three plane cuts through a double cone, avoiding its vertex.",
    "A perpendicular cut to the axis gives a circle. A cut parallel to exactly one generator gives a parabola. A cut across both halves gives a hyperbola.",
  ),
  state(
    "GR.7.2 GR.7.3",
    "",
    "pcx-circle",
    "Write the circle with diameter endpoints (−2, 1) and (4, 1). Find both heights at x = 2.",
    "Center (1, 1), radius 3, equation (x − 1)² + (y − 1)² = 9. Heights 1 ± √8.",
  ),
  state(
    "GR.7.4 GR.7.5",
    "3.G",
    "",
    "Derive the locus of points equally distant from (0, 2) and y = −2. Sketch the result.",
    "Equate x² + (y − 2)² to (y + 2)². The result y = x²/8 opens upward.",
  ),
  state(
    "GR.7.6 GR.7.7 GR.7.8 GR.7.9",
    "3.H 3.I",
    "pcx-focus-rule conic-foci",
    "With vertices at (±5, 0) compare foci at (±3, 0) with foci at (±13, 0). Graph both curves.",
    "The ellipse is x²/25 + y²/16 = 1. The hyperbola is x²/25 − y²/144 = 1. Mark the center, vertices and asymptotes where applicable.",
  ),
  state(
    "NSO.2.2 NSO.2.3 NSO.2.4 NSO.2.5 NSO.2.6",
    "",
    "complex-plane-forms complex-plane-operations complex-distance-midpoint",
    "Represent 1 + i and its conjugate in polar form. Find the product, midpoint and distance.",
    "The radii are √2 and angles are ±π/4. The product is 2, the midpoint is 1 and the distance is 2.",
  ),
  state(
    "NSO.3.1 NSO.3.2 NSO.3.3",
    "4.I",
    "vector-components",
    "Write the velocity (−3, 3) in component, unit-vector and speed-direction forms.",
    "It is −3i + 3j in unit-vector notation, speed 3√2 at 135° from the positive horizontal axis.",
  ),
  state(
    "NSO.3.4",
    "",
    "fl-vector-dot-product",
    "Project (3, 4) onto (1, 1). Verify the leftover is perpendicular.",
    "The projection is (7/2, 7/2). The residual (−1/2, 1/2) has dot product zero with (1, 1).",
  ),
  state(
    "NSO.3.6 NSO.3.7 NSO.3.8 NSO.3.9",
    "4.J 4.K",
    "vector-resultant",
    "Draw −2 times the vector (1, 2), then add (5, 0). Give the length and direction of the sum.",
    "The sum is (3, −4) of length 5, about 53.13° below the positive horizontal axis.",
  ),
  state(
    "T.1.3 T.1.4",
    "4.F 4.G 4.H",
    "oblique-triangle-solve trig-triangle-area",
    "Two sides are 6 and 10 with included angle 30°. Find the area and third side. Use the sine rule to check another angle.",
    "The area is 15 and the third side is √(136 − 60√3). The angle opposite 6 has sine 3 divided by the third side and is acute.",
  ),
  state(
    "T.1.5 T.1.6 T.1.7",
    "5.M",
    "pcx-identity trig-identity-value",
    "Derive cos(2x) from the cosine sum rule, then write cos² x in terms of cos(2x).",
    "Use cos² x − sin² x = 2 cos² x − 1. Isolating gives cos² x = (1 + cos(2x))/2.",
  ),
  state(
    "T.1.8",
    "5.N",
    "pcx-angle-set",
    "Solve tan²(2x) = 1 on [0, π). Justify the number of solutions.",
    "The four solutions are π/8, 3π/8, 5π/8 and 7π/8. The interior angle traverses a full turn.",
  ),
  state(
    "T.2.1 T.2.2 T.2.3 T.2.4 T.2.5",
    "4.A 4.B 4.C 4.E 2.P",
    "unit-circle-coordinate special-angle-exact-value",
    "Reduce −570° to one turn. Give the radian angle and all six trigonometric ratios.",
    "150° equals 5π/6. Sine, cosine and tangent are 1/2, −√3/2 and −1/√3. Their reciprocals are 2, −2/√3 and −√3.",
  ),
  state(
    "",
    "2.H",
    "trig-restriction-domain-graph",
    "Sketch inverse sine and inverse cosine on the same axes and mark their endpoints.",
    "Both domains are [−1, 1]. Inverse sine increases from −π/2 to π/2 and inverse cosine decreases from π to 0.",
  ),
  state(
    "T.3.1 T.3.2 T.3.3",
    "2.O 4.D",
    "pcx-cycle pcx-wave-rates sinusoid-model",
    "A wheel radius is 2 meters and its center is 3 meters high. The top is reached at time 1 and again at time 9 after one turn. Model height in seconds.",
    "Use 3 + 2 cos(π(t − 1)/4). The minimum of 1 meter comes at time 5. Check direction at both crossings.",
  ),
  state(
    "T.4.1 T.4.2",
    "3.D",
    "pcx-polar-circle polar-cartesian-conversion",
    "Rewrite r = −6 sin θ as a rectangular equation and identify the center.",
    "It gives x² + (y + 3)² = 9, a circle centered at (0, −3).",
  ),
  state(
    "T.4.3 T.4.4",
    "3.E",
    "polar-graph-identify pcx-polar-distance",
    "Sketch r = 1 + 2 cos θ and mark the angles bounding its inner loop.",
    "The radius is negative from 2π/3 to 4π/3. The inner loop passes through (1, 0) in rectangular coordinates at angle π.",
  ),
  state(
    "T.4.5 T.4.6 T.4.7",
    "3.A 3.B 3.C",
    "parametric-rectangular-convert parametric-linear-motion",
    "Sketch (t², t) from t = −2 through 2 and eliminate t. Track the direction.",
    "The path x = y² starts at (4, −2), turns at the origin and reaches (4, 2). The vertical coordinate increases throughout.",
  ),
  state(
    "",
    "5.K 5.L",
    "pcx-polynomial-signs pcx-rational-signs",
    "Solve (x − 1)(x − 3)²(x − 5) ≤ 0, then divide the expression by (x − 3)² and solve the new inequality.",
    "The first solution is [1, 5]. The second is [1, 3) ∪ (3, 5] because 3 is excluded.",
  ),
];
