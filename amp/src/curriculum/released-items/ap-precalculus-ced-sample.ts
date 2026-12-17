import { defineLedger } from "./types";

/** Every sample exam question in the AP Precalculus Course and Exam
 * Description (effective fall 2026), labeled once: 24 multiple-choice
 * questions and the 4 free-response questions, one row per lettered part.
 * Multiple-choice standards are the learning objectives stated in the
 * document's answer key and alignment table. The table states learning
 * objectives per free-response question, not per part; the split across
 * parts below is the labeler's, drawn only from each question's stated list. */
const keyPage = "answer key printed p.151, PDF p.158";
export const apPrecalculusCedSample = defineLedger(
  {
    id: "ap-precalculus-ced-sample",
    test: "AP Precalculus",
    form: "Course and exam description sample questions",
    url: "https://apcentral.collegeboard.org/media/pdf/ap-precalculus-course-and-exam-description.pdf",
    edition:
      "AP Precalculus Course and Exam Description, effective fall 2026 (© 2026, 178 pages; PDF dated 2026-05-18, revised 2026-06-26; the cover keeps an older 'Effective Fall 2023' label). Sample questions, answer key with learning-objective alignment, and scoring guidelines for all four free-response questions, printed pp.133-160",
    retrievedAt: "2026-12-16",
    sha256: "5ef13ad6e4b39455330257e94d1b4750a833ef6e05ccf2f4a24141912345f04f",
    complete: true,
  },
  {
    labeledBy: "agent:ap-precalculus-first-pass",
    labeledAt: "2026-12-16",
  },
  [
    {
      section: "Section I Part A",
      item: { number: "1", page: `printed p.133; PDF p.140; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.1.6.A"],
      archetypeIds: ["function.end-behavior", "nonlinear.features"],
      demand:
        "Choose the statement that gives a polynomial's end behavior in limit notation, with the sign and degree of its leading term as the reason",
      status: "partial",
      templateIds: ["polynomial-behavior-description", "cubic-graph-statement"],
      limitations:
        "polynomial-behavior-description describes end behavior from a rule as rises or falls, and cubic-graph-statement chooses arrow statements from a graph. Choosing limit statements from a rule, with the leading term's sign and degree as the reason, is not practiced.",
    },
    {
      section: "Section I Part A",
      item: { number: "2", page: `printed p.134; PDF p.141; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.1.1.B"],
      archetypeIds: ["function.concavity"],
      demand:
        "From a graph, choose every interval on which a modeled quantity increases at a decreasing rate",
      status: "missing",
      templateIds: [],
      limitations:
        "No family asks where a function increases at a decreasing rate (rising while concave down); families read only where a graph rises or falls.",
    },
    {
      section: "Section I Part A",
      item: { number: "3", page: `printed p.134; PDF p.141; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.1.11.A"],
      archetypeIds: ["nonlinear.rational-representations"],
      demand:
        "Choose the rational function, written as a quotient of unfactored quadratics, that has a stated zero, vertical asymptote and hole",
      status: "partial",
      templateIds: ["rational-function-features"],
      limitations:
        "rational-function-features reads one feature at a time from a factored rule. Factoring both quadratics and checking a zero, an asymptote and a hole together across four rules is not practiced.",
    },
    {
      section: "Section I Part A",
      item: { number: "4", page: `printed p.134; PDF p.141; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.1.5.B"],
      archetypeIds: ["function.parity"],
      demand:
        "Use the symmetry of an odd polynomial to find the value and type of the extremum mirrored from a given relative maximum",
      status: "partial",
      templateIds: ["transform-point", "fl-even-odd-classify"],
      limitations:
        "transform-point gives f(-a) for an odd function from f(a), and fl-even-odd-classify names parity. Carrying the symmetry to the kind of extremum, a maximum becoming a minimum, is not practiced.",
    },
    {
      section: "Section I Part A",
      item: { number: "5", page: `printed p.135; PDF p.142; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.1.11.A"],
      archetypeIds: ["expression.rational", "function.domain-range"],
      demand:
        "Find the domain of the quotient of a quadratic over a cubic, both given in expanded form",
      status: "partial",
      templateIds: ["rational-expression-domain", "rational-function-features"],
      limitations:
        "rational-expression-domain and rational-function-features read excluded values from a denominator already in factors. Factoring an expanded cubic denominator first, and ignoring the numerator's zeros, are not practiced.",
    },
    {
      section: "Section I Part A",
      item: { number: "6", page: `printed p.135; PDF p.142; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.1.5.A"],
      archetypeIds: ["nonlinear.polynomial-zeros", "nonlinear.representations"],
      demand:
        "Choose a factored rule for a graphed polynomial from where it crosses and where it touches the x-axis",
      status: "partial",
      templateIds: ["zero-multiplicity", "repeated-zero-rule"],
      limitations:
        "zero-multiplicity and repeated-zero-rule match a cubic's scaled graph with its factored rule. This graph has no scale and is a quartic, so the rule is chosen from the signs and order of the zeros and which one is touched.",
    },
    {
      section: "Section I Part A",
      item: { number: "7", page: `printed p.136; PDF p.143; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.1.12.A"],
      archetypeIds: ["nonlinear.transform"],
      demand:
        "Apply a described horizontal dilation, vertical dilation and vertical shift to a tabled function and evaluate the result at one input",
      status: "partial",
      templateIds: ["transform-point"],
      limitations:
        "transform-point applies one stretch, shift or reflection given as a rule, or g = a·f(x) + c from a graph. Turning a described horizontal dilation into f(bx) and chaining three transformations with a table is not practiced.",
    },
    {
      section: "Section I Part A",
      item: { number: "8", page: `printed p.136; PDF p.143; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.2.12.A"],
      archetypeIds: ["logarithm.properties"],
      demand:
        "Choose the expansion of the common logarithm of a product divided by a squared factor",
      status: "covered",
      templateIds: ["log-expand"],
      limitations: "",
    },
    {
      section: "Section I Part A",
      item: { number: "9", page: `printed p.136; PDF p.143; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.2.1.B"],
      archetypeIds: ["sequence.rule-forms", "sequence.geometric"],
      demand:
        "Choose an explicit rule for a geometric sequence whose terms are graphed, where the correct rule uses a shifted exponent",
      status: "partial",
      templateIds: ["geometric-rule-forms", "geometric-sequence-as-function"],
      limitations:
        "geometric-rule-forms writes explicit rules from stated terms with the exponent n - 1. Reading the terms from a graph and recognizing an equivalent rule with a different exponent shift are not practiced.",
    },
    {
      section: "Section I Part A",
      item: { number: "10", page: `printed p.137; PDF p.144; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.2.7.A"],
      archetypeIds: ["function.composition"],
      demand:
        "Evaluate a composition whose inner function is a table and outer function is the sum of an exponential and a square",
      status: "partial",
      templateIds: ["composition-value"],
      limitations:
        "composition-value draws both functions from one table or two graphs with integer results. An outer rule evaluated at a negative input to give a fraction is not practiced.",
    },
    {
      section: "Section I Part A",
      item: { number: "11", page: `printed p.137; PDF p.144; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.2.6.B"],
      archetypeIds: ["bivariate.nonlinear-fit"],
      demand:
        "Decide from a curved pattern in a residual plot whether a linear regression model is appropriate",
      status: "covered",
      templateIds: ["residual-function-fit", "model-residual-conclusion"],
      limitations: "",
    },
    {
      section: "Section I Part A",
      item: { number: "12", page: `printed p.138; PDF p.145; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.2.5.B"],
      archetypeIds: ["exponential.form", "exponential.context"],
      demand:
        "Choose the exponential model, with time in years, for a quantity that grows by a fixed percent each quarter",
      status: "covered",
      templateIds: ["compound-growth", "exponential-time-scale"],
      limitations: "",
    },
    {
      section: "Section I Part A",
      item: { number: "13", page: `printed p.138; PDF p.145; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.2.5.B"],
      archetypeIds: ["exponential.form", "exponential.context"],
      demand:
        "Rewrite a half-life model written in days as an equivalent model in hours with one factor per hour",
      status: "partial",
      templateIds: [
        "exponential-time-scale",
        "growth-model-rewrite",
        "compound-growth",
      ],
      limitations:
        "exponential-time-scale rewrites an exponent t/k as one factor per unit, and compound-growth changes the time unit. Changing days to hours and then collecting one factor per hour is a chain no single family practices.",
    },
    {
      section: "Section I Part A",
      item: { number: "14", page: `printed p.138; PDF p.145; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.2.13.A"],
      archetypeIds: ["logarithm.solve", "logarithm.properties"],
      demand:
        "Solve an equation in natural logarithms by combining terms, rejecting the candidate outside the domain",
      status: "partial",
      templateIds: ["log-equation", "exponential-log-solution"],
      limitations:
        "log-equation solves base-b equations with whole-number answers by number entry and rejects candidates outside the domain. Combining natural logarithms with the power rule and choosing an answer written with e are not practiced.",
    },
    {
      section: "Section I Part A",
      item: { number: "15", page: `printed p.139; PDF p.146; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.3.10.A"],
      archetypeIds: ["trig.equation"],
      demand:
        "Find where a secant expression equals a constant on one turn by rewriting the equation in cosine",
      status: "partial",
      templateIds: ["trig-equation-solutions"],
      limitations:
        "trig-equation-solutions solves sine, cosine and tangent equations on one turn. Rewriting a secant equation as a cosine equation is not practiced.",
    },
    {
      section: "Section I Part A",
      item: { number: "16", page: `printed p.139; PDF p.146; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.3.6.A"],
      archetypeIds: ["trig.sinusoid-features"],
      demand: "Read the period and amplitude of a sinusoid from its graph",
      status: "covered",
      templateIds: ["sinusoid-parameters", "sinusoid-compare-rule"],
      limitations: "",
    },
    {
      section: "Section I Part A",
      item: {
        number: "17",
        page: `printed pp.141-142; PDF pp.148-149; ${keyPage}`,
      },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.3.14.A"],
      archetypeIds: ["coordinate.polar-graph"],
      demand:
        "Choose the polar graph of a limaçon whose cosine coefficient exceeds its constant term",
      status: "partial",
      templateIds: ["polar-graph-identify"],
      limitations:
        "polar-graph-identify names a polar curve's shape, symmetry or greatest distance from its equation. Choosing among drawn polar graphs, including the size and direction of the inner loop, is not practiced.",
    },
    {
      section: "Section I Part A",
      item: { number: "18", page: `printed p.143; PDF p.150; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.3.10.A"],
      archetypeIds: ["trig.equation"],
      demand:
        "Find the angles in a turn centered on zero where a cosine inequality and a sine inequality both hold",
      status: "partial",
      templateIds: ["trig-equation-solutions"],
      limitations:
        "trig-equation-solutions finds the boundary angles of each inequality on one turn. Solving trigonometric inequalities and intersecting their solution sets is not practiced.",
    },
    {
      section: "Section I Part A",
      item: { number: "19", page: `printed p.143; PDF p.150; ${keyPage}` },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["ap.3.15.A"],
      archetypeIds: ["coordinate.polar-rate-of-change", "coordinate.polar"],
      demand:
        "Describe where points of a polar graph lie and whether they approach the pole as θ increases while r is negative",
      status: "partial",
      templateIds: ["polar-cartesian-conversion"],
      limitations:
        "polar-cartesian-conversion locates and renames points with negative r, which decides half of the answer. No family practices how a polar function's distance from the pole changes as θ increases.",
    },
    {
      section: "Section I Part B",
      item: { number: "20", page: `printed p.144; PDF p.151; ${keyPage}` },
      responseFormat: "choice",
      calculator: "permitted",
      standards: ["ap.1.14.C"],
      archetypeIds: [
        "nonlinear.input-output",
        "nonlinear.rational-representations",
      ],
      demand:
        "Use a calculator to find how long a rational model takes to go from one output to another",
      status: "partial",
      templateIds: ["rational-function-representation"],
      limitations:
        "rational-function-representation finds the input for an output of a simple rational function exactly. Solving a cubic-over-quadratic model by calculator at two outputs and subtracting the times is not practiced.",
    },
    {
      section: "Section I Part B",
      item: { number: "21", page: `printed p.144; PDF p.151; ${keyPage}` },
      responseFormat: "choice",
      calculator: "permitted",
      standards: ["ap.2.5.A"],
      archetypeIds: ["bivariate.regression-compute", "bivariate.nonlinear-fit"],
      demand:
        "Fit an exponential regression to a table by calculator and use it to predict an output",
      status: "partial",
      templateIds: ["nonlinear-data-model", "exponential-model-value"],
      limitations:
        "nonlinear-data-model chooses the better-fitting model and exponential-model-value evaluates a given model. Computing an exponential regression with technology is not practiced.",
    },
    {
      section: "Section I Part B",
      item: { number: "22", page: `printed p.145; PDF p.152; ${keyPage}` },
      responseFormat: "choice",
      calculator: "permitted",
      standards: ["ap.3.5.A"],
      archetypeIds: ["function.concavity", "trig.sinusoid-model"],
      demand:
        "Decide whether a cosine model of a yearly quantity is increasing or decreasing at a given input, and whether at an increasing or decreasing rate",
      status: "missing",
      templateIds: [],
      limitations:
        "No family asks whether a sinusoidal model increases or decreases at an increasing or decreasing rate; sinusoid families read features and values only.",
    },
    {
      section: "Section I Part B",
      item: { number: "23", page: `printed p.145; PDF p.152; ${keyPage}` },
      responseFormat: "choice",
      calculator: "permitted",
      standards: ["ap.3.9.A"],
      archetypeIds: ["trig.inverse", "function.domain-range"],
      demand:
        "Choose a restricted domain that makes a difference of sine and cosine invertible, with the reason it works",
      status: "partial",
      templateIds: ["trig-restriction-domain", "trig-inverse-why-restrict"],
      limitations:
        "trig-restriction-domain restricts sine, cosine or tangent alone, and trig-inverse-why-restrict chooses why a restriction works. Finding where a combination of sine and cosine, a shifted sinusoid, is one-to-one is not practiced.",
    },
    {
      section: "Section I Part B",
      item: { number: "24", page: `printed p.146; PDF p.153; ${keyPage}` },
      responseFormat: "choice",
      calculator: "permitted",
      standards: ["ap.3.7.A"],
      archetypeIds: ["trig.sinusoid-model"],
      demand:
        "Choose a sinusoidal model from a highest point at time zero, a lowest point and the time of one cycle",
      status: "covered",
      templateIds: ["sinusoid-model", "tide-cosine-equation"],
      limitations: "",
    },
    {
      section: "Section II Part A",
      item: {
        number: "1A",
        page: "printed p.147; PDF p.154; scoring guidelines printed p.153, PDF p.160",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.2.7.A", "ap.2.8.A", "ap.2.8.B"],
      archetypeIds: ["function.composition", "function.inverse"],
      demand:
        "Evaluate a composition whose inner function is a table and outer function a rational rule, showing work, and read an inverse value from the table",
      status: "partial",
      templateIds: ["composition-value", "inverse-value"],
      limitations:
        "composition-value takes both functions from tables or graphs with integer results, and inverse-value reads an inverse from a table. A rational outer rule evaluated by calculator to a decimal, with shown work, is not practiced.",
    },
    {
      section: "Section II Part A",
      item: {
        number: "1B",
        page: "printed p.147; PDF p.154; scoring guidelines printed p.153, PDF p.160",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.1.8.A", "ap.1.7.A"],
      archetypeIds: ["nonlinear.input-output", "function.end-behavior"],
      demand:
        "Solve a rational equation by calculator for decimal inputs, and give the function's behavior as x decreases without bound in limit notation",
      status: "partial",
      templateIds: [
        "rational-function-representation",
        "rational-function-features",
      ],
      limitations:
        "rational-function-representation finds an input for an output exactly, and rational-function-features names a horizontal asymptote. A calculator solve of a cubic over a linear rule, and a written limit for unbounded end behavior, are not practiced.",
    },
    {
      section: "Section II Part A",
      item: {
        number: "1C",
        page: "printed p.147; PDF p.154; scoring guidelines printed p.154, PDF p.161",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.1.13.A"],
      archetypeIds: ["bivariate.nonlinear-fit", "bivariate.growth"],
      demand:
        "Choose the function type that fits a table and justify it with how the changes in outputs themselves change over equal input steps",
      status: "partial",
      templateIds: ["residual-function-fit", "linear-or-exponential"],
      limitations:
        "residual-function-fit chooses which model type fits a table exactly, including quadratic. The written reason based on constant second differences has no protocol.",
    },
    {
      section: "Section II Part A",
      item: {
        number: "2A",
        page: "printed p.148; PDF p.155; scoring guidelines printed p.155, PDF p.162",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.2.14.A"],
      archetypeIds: ["logarithm.context"],
      demand:
        "Write and solve two equations for the constants of a logarithmic model a + b ln(t + 1) from its values at two times",
      status: "missing",
      templateIds: [],
      limitations:
        "No family builds or uses a logarithmic model. Exponential families find parameters from two points, but none substitutes data into a + b ln(t + 1), and the two written equations are shown work with no protocol.",
    },
    {
      section: "Section II Part A",
      item: {
        number: "2B",
        page: "printed p.148; PDF p.155; scoring guidelines printed p.155, PDF p.162",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.1.3.A", "ap.1.14.C"],
      archetypeIds: ["function.average-rate-change"],
      demand:
        "Compute a model's average rate of change from two data values and interpret it in context with units",
      status: "partial",
      templateIds: ["average-rate-steps", "average-rate-formula"],
      limitations:
        "average-rate-steps enters the difference, interval and rate as structured work, which matches the first point. The interpretation in context is a written explanation with no protocol.",
    },
    {
      section: "Section II Part A",
      item: {
        number: "2C",
        page: "printed p.148; PDF p.155; scoring guidelines printed p.156, PDF p.163",
      },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["ap.1.14.C", "ap.1.13.B"],
      archetypeIds: [
        "logarithm.context",
        "logarithm.solve",
        "function.model-assumptions",
      ],
      demand:
        "Solve a logarithmic model for the time it reaches a threshold, then explain how that time limits the model's domain",
      status: "partial",
      templateIds: ["log-equation", "context-domain-range"],
      limitations:
        "log-equation solves exact logarithmic equations and context-domain-range picks a domain that ends when a linear quantity runs out. Solving a decimal logarithmic model by calculator and explaining the domain limit in words have no protocol.",
    },
    {
      section: "Section II Part B",
      item: {
        number: "3A",
        page: "printed p.149; PDF p.156; scoring guidelines printed p.157, PDF p.164",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.3.7.A"],
      archetypeIds: ["trig.sinusoid-model"],
      demand:
        "From a description of a rotating point that starts at its highest position, give coordinates for extrema and midline crossings on an unscaled sinusoid graph",
      status: "partial",
      templateIds: ["sinusoid-model", "sinusoid-parameters"],
      limitations:
        "sinusoid-model chooses a rule from a maximum, minimum, period and start, and sinusoid-parameters reads features from a rule or graph. Turning a rotation rate into the times of quarter-period points and writing coordinate pairs is not practiced.",
    },
    {
      section: "Section II Part B",
      item: {
        number: "3B",
        page: "printed p.149; PDF p.156; scoring guidelines printed p.158, PDF p.165",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.3.6.A", "ap.3.7.A"],
      archetypeIds: ["trig.sinusoid-model", "trig.sinusoid-features"],
      demand:
        "Find the constants of a model a sin(b(t + c)) + d for a rotation of several turns per second that starts at its highest point",
      status: "partial",
      templateIds: [
        "sinusoid-model",
        "tide-cosine-equation",
        "sinusoid-parameters",
      ],
      limitations:
        "Families choose a whole sine or cosine rule from four options with whole-number periods. Converting turns per second to b, and entering a, b, c and d with the phase shift a sine form needs when motion starts at a maximum, are not practiced.",
    },
    {
      section: "Section II Part B",
      item: {
        number: "3C",
        page: "printed p.149; PDF p.156; scoring guidelines printed p.158, PDF p.165",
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
        page: "printed p.150; PDF p.157; scoring guidelines printed p.159, PDF p.166",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.2.12.A", "ap.3.12.A"],
      archetypeIds: ["logarithm.properties", "trig.expression-rewrite"],
      demand:
        "Combine a difference of natural-logarithm multiples into one natural logarithm, and rewrite a Pythagorean quotient so cosine appears once",
      status: "partial",
      templateIds: ["log-expand"],
      limitations:
        "log-expand chooses a condensed form; typing one logarithm with a fractional power is not practiced. No family rewrites a trigonometric expression with the Pythagorean identity.",
    },
    {
      section: "Section II Part B",
      item: {
        number: "4B",
        page: "printed p.150; PDF p.157; scoring guidelines printed p.160, PDF p.167",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.3.10.A", "ap.2.13.A"],
      archetypeIds: ["trig.equation", "logarithm.solve"],
      demand:
        "Solve a factorable sine-cosine equation on a quarter turn, and solve an equation with a multiple of e^(3x) exactly",
      status: "partial",
      templateIds: ["trig-equation-solutions", "exponential-log-solution"],
      limitations:
        "trig-equation-solutions solves first-power equations on one turn and exponential-log-solution chooses an exact logarithmic solution. Factoring out cosine, isolating the exponential with constants in e, and the shown work are not practiced.",
    },
    {
      section: "Section II Part B",
      item: {
        number: "4C",
        page: "printed p.150; PDF p.157; scoring guidelines printed p.160, PDF p.167",
      },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["ap.3.10.A"],
      archetypeIds: ["trig.equation"],
      demand:
        "Find every input where a cosine of a double angle plus a constant equals a given value, as a general solution",
      status: "partial",
      templateIds: ["trig-equation-solutions"],
      limitations:
        "trig-equation-solutions solves or counts solutions on one turn. Writing all solutions of a double-angle equation with a period term, with shown work, is not practiced.",
    },
  ],
);
