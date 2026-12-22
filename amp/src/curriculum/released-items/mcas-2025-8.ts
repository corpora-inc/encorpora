import { defineLedger } from "./types";

/** Every released mathematics item (20 of the 40 operational items) of the Spring 2025 MCAS Grade 8 paper-based test, labeled once from the form and its released-item table. The Department states each item's standard, item type and, for selected-response and short-answer items, the answer. The earlier purposive sample of items 1, 2, 10, 16 and 19 is folded into this complete record. */
export const mcasGrade8 = defineLedger(
  {
    id: "mcas-2025-8",
    test: "MCAS grade 8 mathematics",
    form: "Spring 2025 released items",
    url: "https://www.doe.mass.edu/mcas/2025/release/g8-math.pdf",
    edition:
      "Spring 2025 paper-based test, released operational items 1-20 of 40; standards, item types and answers as printed in the released-item table (Massachusetts Curriculum Framework for Mathematics, 2017). Calculator permitted in Session 2 only. Replaces the earlier five-item purposive sample of the same form.",
    retrievedAt: "2026-10-26",
    sha256: "7dbfcaac5ce7cc01b69b905c2991d6c64c2f9c3266238ec96849d95075ec1ddf",
    complete: true,
  },
  { labeledBy: "agent:mcas-first-pass", labeledAt: "2026-10-26" },
  [
    {
      section: "Session 1",
      item: { number: "1", page: "printed p.5; PDF p.7" },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["8.EE.C.8"],
      archetypeIds: ["system.solve"],
      demand: "Choose the solution of a system with one equation solved for y",
      status: "covered",
      templateIds: ["linear-system-pair"],
      limitations:
        "linear-system-pair chooses the ordered pair that satisfies two linear equations, with negative coefficients and equations that give one variable directly; an equation already solved for y is a simpler case.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      section: "Session 1",
      item: { number: "2", page: "printed p.6; PDF p.8" },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["8.F.A.1"],
      archetypeIds: ["function.point-removal", "function.identify"],
      demand:
        "Choose the plotted point whose removal makes a relation a function",
      status: "covered",
      templateIds: ["relation-function-choice", "relation-point-removal"],
      limitations:
        "The plotted task selects one choice naming every valid single-point removal. Direct point removal, native multiple selection and constructed justification are unassessed.",
    },
    {
      section: "Session 1",
      item: { number: "3", page: "printed p.6; PDF p.8" },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["8.EE.A.1"],
      archetypeIds: ["expression.exponent-rules"],
      demand: "Choose the power equivalent to a negative power of five",
      status: "covered",
      templateIds: ["negative-integer-power"],
      limitations: "",
    },
    {
      section: "Session 1",
      item: { number: "4", page: "printed p.7; PDF p.9" },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["8.F.B.4"],
      archetypeIds: ["function.rule"],
      demand:
        "Choose the equation for the cost of a shirt with a per-letter charge",
      status: "covered",
      templateIds: ["linear-model-equation"],
      limitations:
        "The family chooses the equation separating a starting amount from a rate.",
    },
    {
      section: "Session 1",
      item: { number: "5", page: "printed p.7; PDF p.9" },
      responseFormat: "multi-select",
      calculator: "not-permitted",
      standards: ["8.NS.A.1"],
      archetypeIds: ["number.rational-irrational"],
      demand: "Select the two rational numbers among five radical expressions",
      status: "covered",
      templateIds: ["classify-real-number", "mcas-rational-irrational-select"],
      limitations:
        "Two rational numbers among five square-root, cube-root and fraction radicals are selected by multiple selection; proofs of irrationality are not assessed.",
    },
    {
      section: "Session 1",
      item: { number: "6", page: "printed pp.8–9; PDF pp.10–11" },
      responseFormat: "constructed",
      calculator: "not-permitted",
      standards: ["8.EE.A.4"],
      archetypeIds: [
        "number.scientific-notation",
        "number.scientific-operations",
      ],
      demand:
        "Write two animal weights in scientific notation, find how many times greater one is and find a total, showing the work",
      status: "covered",
      templateIds: [
        "standard-to-scientific",
        "scientific-operations",
        "scientific-notation-work",
      ],
      limitations:
        'scientific-notation-work (structured-work-v1) enters the four parts as labeled exact steps: a large and a small number written as a coefficient from 1 up to 10 and a power of 10 (graded exactly, so 30 and 4 is not accepted for 3 and 5), how many times greater one number in scientific notation is than another, and the total of a count of items from an average in scientific notation as a coefficient and a power. The "show or explain" parts are credited by these calculations; a written explanation in words is not scored.',
    },
    {
      section: "Session 1",
      item: { number: "7", page: "printed pp.10–11; PDF pp.12–13" },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["8.G.A.2"],
      archetypeIds: ["transformation.invariants"],
      demand:
        "Judge the congruence of a rectangle and its reflection and name the transformation that does not preserve congruence, in two linked parts",
      status: "partial",
      templateIds: ["transformation-invariant-claims"],
      limitations:
        "The family decides which transformations preserve distance and angle; two linked parts scored together are not supported.",
    },
    {
      section: "Session 1",
      item: { number: "8", page: "printed p.12; PDF p.14" },
      responseFormat: "multi-select",
      calculator: "not-permitted",
      standards: ["8.EE.A.3"],
      archetypeIds: ["number.scientific-notation"],
      demand:
        "Select the three true equations that rewrite a power of ten times two as a standard numeral",
      status: "covered",
      templateIds: ["scientific-to-standard", "mcas-sci-notation-select"],
      limitations:
        "Three of six equations writing a digit times a power of ten as a standard numeral are selected by multiple selection, with positive and negative exponents; operations in scientific notation are not assessed.",
    },
    {
      section: "Session 1",
      item: { number: "9", page: "printed p.12; PDF p.14" },
      responseFormat: "multi-select",
      calculator: "not-permitted",
      standards: ["8.NS.A.2"],
      archetypeIds: ["number.approximate-roots"],
      demand:
        "Select the three true approximate values of points marked on a number line",
      status: "covered",
      templateIds: [
        "root-between-integers",
        "root-nearest-tenth",
        "root-approximation-select",
      ],
      limitations:
        "root-approximation-select marks four points at square roots of whole numbers on a number line between two integers and selects the true approximations to the nearest tenth.",
    },
    {
      section: "Session 1",
      item: { number: "10", page: "printed p.13; PDF p.15" },
      responseFormat: "choice",
      calculator: "not-permitted",
      standards: ["8.SP.A.3"],
      archetypeIds: ["linear.meaning"],
      demand: "Interpret a model's intercept as the starting weight",
      status: "covered",
      templateIds: ["recover-linear-intercept", "linear-initial-value-meaning"],
      limitations:
        "Intercept calculation and one-choice interpretation of an explicitly stated linear model are assessed. Fitting a model from data, graph-only inference and constructed explanations remain unassessed.",
    },
    {
      section: "Session 2",
      item: { number: "11", page: "printed p.16; PDF p.18" },
      responseFormat: "choice",
      calculator: "permitted",
      standards: ["8.EE.B.5"],
      archetypeIds: ["pattern.graph-relationship", "function.graph-context"],
      demand:
        "Choose the graph of a constant typing rate of forty words per minute",
      status: "covered",
      templateIds: ["graph-of-proportional-rate", "proportional-graph"],
      limitations:
        "graph-of-proportional-rate with the scaled-axis value: a constant rate such as 40 words per minute read on a vertical axis whose labels count by 40 (gridlines of 20), among lines that ignore the scale, add the rate once or start above zero.",
    },
    {
      section: "Session 2",
      item: { number: "12", page: "printed p.17; PDF p.19" },
      responseFormat: "choice",
      calculator: "permitted",
      standards: ["8.G.C.9"],
      archetypeIds: ["measure.volume"],
      demand:
        "Estimate the water needed to fill a cylindrical pool with pi taken as 3.14",
      status: "covered",
      templateIds: ["cylinder-volume"],
      limitations:
        "cylinder-volume in its approximate mode takes pi as 3.14 and enters the volume as a decimal from a whole radius or diameter; the pool setting is not stated.",
    },
    {
      section: "Session 2",
      item: { number: "13", page: "printed p.18; PDF p.20" },
      responseFormat: "multi-select",
      calculator: "permitted",
      standards: ["8.F.A.2"],
      archetypeIds: ["function.compare-representations"],
      demand:
        "Select the three tables whose y-intercept is less than that of a stated linear function",
      status: "covered",
      templateIds: ["compare-representations", "mcas-table-intercept-select"],
      limitations:
        "Three of six linear tables are selected by comparing their y-intercepts, found with or without x = 0 listed, with a stated function's; the tables are listed as x and y value rows and nonlinear tables are not assessed.",
    },
    {
      section: "Session 2",
      item: { number: "14", page: "printed p.19; PDF p.21" },
      responseFormat: "choice",
      calculator: "permitted",
      standards: ["8.F.A.1"],
      archetypeIds: ["function.identify"],
      demand: "Choose the list of ordered pairs that could be a function",
      status: "covered",
      templateIds: ["relation-function-choice"],
      limitations:
        "The family chooses the list of pairs that represents a function.",
    },
    {
      section: "Session 2",
      item: { number: "15", page: "printed p.19; PDF p.21" },
      responseFormat: "choice",
      calculator: "permitted",
      standards: ["8.F.B.5"],
      archetypeIds: ["function.graph-shape"],
      demand:
        "Choose the statement that describes a graph as linear or nonlinear and increasing",
      status: "partial",
      templateIds: ["story-graph-match"],
      limitations:
        "story-graph-match tells whether a marked piece of a graph is linear or nonlinear, with the reason, and separately whether a graph is increasing, constant or decreasing; one statement that joins both for a whole graph is not practiced.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      section: "Session 2",
      item: { number: "16", page: "printed pp.20–21; PDF pp.22–23" },
      responseFormat: "constructed",
      calculator: "permitted",
      standards: ["8.G.A.1"],
      archetypeIds: [
        "triangle.congruence-transformations",
        "transformation.identify",
      ],
      demand:
        "Name the center of a half-turn, give congruent parts of a quadrilateral and its image and describe transformations back to the original",
      status: "partial",
      templateIds: ["identify-rigid-motion", "transformation-sequence-mapping"],
      limitations:
        "Constructed response in four parts with explanations. Related families identify a single rigid motion and the sequence that maps one figure onto another from listed vertices; finding a rotation's center from a graph, naming congruent parts with reasons and writing the sequence have no protocol.",
    },
    {
      section: "Session 2",
      item: { number: "17", page: "printed p.22; PDF p.24" },
      responseFormat: "choice",
      calculator: "permitted",
      standards: ["8.G.B.6"],
      archetypeIds: ["triangle.pythagorean"],
      demand: "Choose the set of side lengths that could form a right triangle",
      status: "partial",
      templateIds: ["pythagorean-converse"],
      limitations:
        "pythagorean-converse decides whether one triple is a right triangle; selecting the one right triple of four is not practiced.",
    },
    {
      section: "Session 2",
      item: { number: "18", page: "printed p.22; PDF p.24" },
      responseFormat: "choice",
      calculator: "permitted",
      standards: ["8.SP.A.2"],
      archetypeIds: ["bivariate.scatter", "bivariate.linear-fit"],
      demand:
        "Choose the statement that justifies a line of best fit and the association shown",
      status: "covered",
      templateIds: ["trend-line-fit-assess", "scatter-association-choice"],
      limitations:
        "trend-line-fit-assess chooses the statement that says how well a drawn line fits a scatterplot and why, by where the points fall around it; scatter-association-choice names the association.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      section: "Session 2",
      item: { number: "19", page: "printed p.23; PDF p.25" },
      responseFormat: "multi-select",
      calculator: "permitted",
      standards: ["8.EE.B.6"],
      archetypeIds: ["line.slope-triangles"],
      demand: "Relate similar triangles to equal slopes",
      status: "covered",
      templateIds: ["slope-triangle-statements"],
      limitations:
        "Original three-of-six statement selections compare right triangles on one nonvertical line, including matching angles, similarity versus congruence, lengths and equal signed slopes. Constructed proofs, arbitrary orientations and full 8.EE.B.6 coverage are not established. This occurrence does not estimate frequency.",
    },
    {
      section: "Session 2",
      item: { number: "20", page: "printed p.24; PDF p.26" },
      responseFormat: "choice",
      calculator: "permitted",
      standards: ["8.G.B.8"],
      archetypeIds: ["triangle.pythagorean", "coordinate.distance-midpoint"],
      demand:
        "Choose the graph whose three points form a right triangle with hypotenuse ten",
      status: "partial",
      templateIds: ["coordinate-distance"],
      limitations:
        "coordinate-distance finds the distance between two listed points; reading three plotted points and checking for a right angle with a hypotenuse of ten is not practiced.",
    },
  ],
);
