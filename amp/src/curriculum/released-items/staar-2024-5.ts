import { defineLedger } from "./types";

/** Every mathematics item of the Spring 2024 STAAR Grade 5 mathematics form,
 * labeled once from TEA's item rationales and answer key. TEA publishes the
 * 2024 form only as an online practice test; the rationale describes each
 * item and the key states its TEKS code, item type and points. */
export const staar2024Grade5 = defineLedger(
  {
    id: "staar-2024-5",
    test: "STAAR Grade 5 mathematics",
    form: "Spring 2024 released test",
    url: "https://tea.texas.gov/data-reports/staar/released-test-questions/2024-staar-5-math-rationale.pdf",
    edition:
      "Spring 2024 administration; item rationales as published on the TEA STAAR released test questions page. TEKS codes are those printed in the answer key (grade.strand.expectation.letter).",
    retrievedAt: "2026-10-26",
    sha256: "7452d1b1d43e1d6bbe96da7cadf463f13f4581cf92f55d4be5a648c125ab4714",
    supplements: [
      {
        role: "answer key (item type, TEKS, points)",
        url: "https://tea.texas.gov/data-reports/staar/released-test-questions/2024-staar-5-math-answer-key.pdf",
        sha256:
          "5c8e88742e2845e50ecc4273bc99ff83a282eeebe80ccac90bfa5c4a9b90824c",
      },
    ],
    complete: true,
  },
  {
    labeledBy: "agent:staar-2024-first-pass",
    labeledAt: "2026-10-26",
    section: "Test form",
  },
  [
    {
      item: { number: "1", page: "rationale PDF p.1" },
      responseFormat: "choice",
      standards: ["TEKS.5.4.9.C"],
      archetypeIds: ["data.graph-read"],
      demand:
        "Find Wednesday's visitors when they are half of Friday's on a bar graph",
      status: "partial",
      templateIds: ["scaled-bar-graph"],
      limitations:
        "scaled-bar-graph reads bars and compares categories by sums and differences; taking half of one bar to find another is not practiced.",
    },
    {
      item: { number: "2", page: "rationale PDF p.2" },
      responseFormat: "choice",
      standards: ["TEKS.5.2.3.C"],
      archetypeIds: ["number.remainder-interpret"],
      demand:
        "Find the complete rows planted from 1,850 seeds at forty per row",
      status: "covered",
      templateIds: ["division-remainder-story"],
      limitations:
        "division-remainder-story (complete groups) finds how many groups of a two-digit size can be filled from a total of up to four digits, by entry; the choices are plain numbers.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: { number: "3", page: "rationale PDF p.3" },
      responseFormat: "multi-select",
      standards: ["TEKS.5.3.4.H"],
      archetypeIds: ["measure.volume"],
      demand:
        "Select every drawn rectangular prism with a volume of twenty-four cubic centimeters",
      status: "covered",
      templateIds: ["prism-volume-edges", "prism-volume-select"],
      limitations:
        "prism-volume-select draws six rectangular prisms with labeled edges and selects the two or three whose volume is a stated number of cubic centimeters, including 24.",
    },
    {
      item: { number: "4", page: "rationale PDF p.4" },
      responseFormat: "choice",
      standards: ["TEKS.5.1.4.F"],
      archetypeIds: ["expression.order-of-operations"],
      demand:
        "Choose the expression equal to a bracketed decimal expression after its inner product is evaluated",
      status: "covered",
      templateIds: [
        "expression-after-first-step",
        "operation-order",
        "staar-nested-grouping",
      ],
      limitations:
        "expression-after-first-step first-step-result gives a decimal expression in tenths with a bracketed product and offers the expression after only the first step among skipped-step and left-to-right slips.",
    },
    {
      item: { number: "5", page: "rationale PDF p.5" },
      responseFormat: "choice",
      standards: ["TEKS.5.2.4.B"],
      archetypeIds: ["expression.verbal"],
      demand:
        "Choose the equation that finds leftover string after equal pieces are cut from a whole length",
      status: "covered",
      templateIds: ["staar-story-model-choice", "two-step-equation-model"],
      limitations:
        "staar-story-model-choice chooses the equation for a story with a known total, equal parts and an unknown remainder.",
    },
    {
      item: { number: "6", page: "rationale PDF p.6" },
      responseFormat: "choice",
      standards: ["TEKS.5.1.2.B"],
      archetypeIds: ["number.decimal-expanded-compare"],
      demand:
        "Find the third of four decimals when they are listed from least to greatest",
      status: "covered",
      templateIds: ["staar-order-decimals"],
      limitations:
        "staar-order-decimals finds the decimal in a stated position when four decimals with unlike places are ordered.",
    },
    {
      item: { number: "7", page: "rationale PDF p.7" },
      responseFormat: "choice",
      standards: ["TEKS.5.3.5.A"],
      archetypeIds: ["angle.classify"],
      demand:
        "Classify a drawn triangle using a graphic organizer of acute, equiangular, obtuse and right",
      status: "partial",
      templateIds: ["classify-triangle-angles"],
      limitations:
        "classify-triangle-angles classifies a triangle as acute, right or obtuse; equiangular and classification from a marked figure with an organizer are not practiced.",
    },
    {
      item: { number: "8", page: "rationale PDF p.8" },
      responseFormat: "graph/drag",
      standards: ["TEKS.5.2.3.J"],
      archetypeIds: ["fractions.divide-context"],
      demand:
        "Drag values to write the equation for sharing one fifth of a cake between two people",
      status: "covered",
      templateIds: [
        "unit-fraction-division-slots",
        "unit-fraction-share",
        "divide-fractions",
      ],
      limitations:
        "unit-fraction-division-slots completes the division of a unit fraction by a whole number, of a whole number by a unit fraction, or the denominator of a shared unit fraction. Each blank or slot takes one choice from its own list, the picker form of placing a value by dragging or choosing from a menu.",
    },
    {
      item: { number: "9", page: "rationale PDF p.9" },
      responseFormat: "choice",
      standards: ["TEKS.5.3.8.C"],
      archetypeIds: ["pattern.graph-relationship"],
      demand:
        "Choose the graph of cost after a five dollar coupon against cost before it",
      status: "covered",
      templateIds: [
        "coordinate-context-points",
        "first-quadrant-locate",
        "graph-of-paired-values",
      ],
      limitations:
        "graph-of-paired-values (figure-choice-v1), shift-rule format: the graph whose points follow a stated difference (a price after a coupon is a number less than the price before), among graphs with swapped coordinates, the wrong operation, a constant y or a left-out pair.",
    },
    {
      item: { number: "10", page: "rationale PDF p.10" },
      responseFormat: "choice",
      standards: ["TEKS.5.2.3.G"],
      archetypeIds: ["decimal.divide"],
      demand: "Divide a gas total in dollars and cents by thirteen gallons",
      status: "covered",
      templateIds: ["multidigit-decimal-quotient", "staar-decimal-operations"],
      limitations:
        "multidigit-decimal-quotient divides a decimal by a one- or two-digit divisor with a terminating quotient and staar-decimal-operations sets decimal division in a story; the choices are plain numbers.",
    },
    {
      item: { number: "11", page: "rationale PDF p.11" },
      responseFormat: "choice",
      standards: ["TEKS.5.4.9.A"],
      archetypeIds: ["data.stem-leaf-read"],
      demand: "Choose the stem-and-leaf plot that shows a team's listed wins",
      status: "covered",
      templateIds: ["stem-leaf-read", "stem-leaf-construct"],
      limitations:
        "stem-leaf-construct (single-choice-v1) lists 9 to 12 data values and asks which stem-and-leaf plot shows them, with plots that drop or repeat a leaf, leave leaves unordered or use other stems as the wrong choices; stem-leaf-read reads values from a plot.",
      labeledBy: "agent:stale-shown-work-relabel",
      labeledAt: "2026-10-27",
    },
    {
      item: { number: "12", page: "rationale PDF p.12" },
      responseFormat: "numeric",
      standards: ["TEKS.5.2.3.K"],
      archetypeIds: ["fractions.add-subtract-unlike"],
      demand:
        "Add three distances, one written as a decimal, to find total miles ridden",
      status: "covered",
      templateIds: [
        "fraction-term-chain",
        "add-fractions",
        "unlike-fraction-difference",
      ],
      limitations:
        "fraction-term-chain decimal-among-fractions adds three distances, one a decimal and two fractions or mixed numbers with denominators from 2 to 10, answered by numeric entry. The STAAR equation editor is replaced by the same fraction, decimal or whole-number entry.",
    },
    {
      item: { number: "13", page: "rationale PDF p.13" },
      responseFormat: "choice",
      standards: ["TEKS.5.1.4.A"],
      archetypeIds: ["number.prime-composite"],
      demand: "Count the composite numbers in a list of five numbers",
      status: "covered",
      templateIds: ["prime-composite-sort"],
      limitations:
        "prime-composite-sort counts how many of five numbers from 2 to 100 are composite, including a prime square on some draws and a short run of five numbers on others.",
    },
    {
      item: { number: "14", page: "rationale PDF p.14" },
      responseFormat: "choice",
      standards: ["TEKS.5.2.4.C"],
      archetypeIds: ["pattern.graph-relationship"],
      demand:
        "Choose the graph whose marked points all follow y equals x plus four and a half",
      status: "partial",
      templateIds: ["graph-of-paired-values"],
      limitations:
        "graph-of-paired-values chooses the graph whose points all follow a rule in words, y more or less than x by a whole number or y as 0.5 or 1.5 times x; a rule that adds a decimal such as 4.5 is not practiced.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: { number: "15", page: "rationale PDF p.15" },
      responseFormat: "multi-select",
      standards: ["TEKS.5.1.2.C"],
      archetypeIds: ["number.inverse-rounding"],
      demand: "Select the two numbers that round to 124.6 at the nearest tenth",
      status: "covered",
      templateIds: ["inverse-round-decimal", "rounds-to-select"],
      limitations:
        "rounds-to-select selects the two or three of five numbers that round to a stated value at the nearest whole number, tenth or hundredth, including numbers with a hundreds place.",
    },
    {
      item: { number: "16", page: "rationale PDF p.17" },
      responseFormat: "choice",
      standards: ["TEKS.5.2.3.H"],
      archetypeIds: ["fractions.add-subtract-unlike"],
      demand:
        "Evaluate a sum and difference of three fractions with denominators twelve, five and ten",
      status: "covered",
      templateIds: [
        "fraction-term-chain",
        "add-fractions",
        "unlike-fraction-difference",
      ],
      limitations:
        "fraction-term-chain sum-and-difference evaluates a sum and a difference of three proper fractions, including denominators 12, 5 and 10; choices are exact values, so numeric entry practices the same answer.",
    },
    {
      item: { number: "17", page: "rationale PDF p.18" },
      responseFormat: "choice",
      standards: ["TEKS.5.2.3.L"],
      archetypeIds: ["fractions.divide-context"],
      demand: "Count the slices when three whole pies are each cut into sixths",
      status: "covered",
      templateIds: ["whole-unit-groups"],
      limitations:
        "whole-unit-groups counts how many unit-fraction containers a whole number of units fills with numeric entry; the choices are plain numbers.",
    },
    {
      item: { number: "18", page: "rationale PDF p.19" },
      responseFormat: "choice",
      standards: ["TEKS.5.1.4.F"],
      archetypeIds: ["expression.order-of-operations"],
      demand:
        "Evaluate an expression with a bracket holding a product, a quotient and a difference, then a multiplier",
      status: "covered",
      templateIds: ["staar-nested-grouping"],
      limitations:
        "staar-nested-grouping evaluates whole-number expressions with brackets around parenthesized groups; the choices are plain numbers.",
    },
    {
      item: { number: "19", page: "rationale PDF p.20" },
      responseFormat: "graph/drag",
      standards: ["TEKS.5.3.8.A"],
      archetypeIds: ["coordinate.plane-point"],
      demand:
        "Drag terms such as y-axis, x-coordinate and origin to match descriptions on a coordinate plane",
      status: "covered",
      templateIds: ["coordinate-terms-slots", "first-quadrant-coordinates"],
      limitations:
        "STAAR interaction: drag and drop, 2 points. coordinate-terms-slots matches three or four descriptions to terms such as y-axis, x-coordinate and origin, one picker for each description, the picker form of dragging a term into place; no plane is drawn.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: { number: "20", page: "rationale PDF p.21" },
      responseFormat: "choice",
      standards: ["TEKS.5.2.3.F"],
      archetypeIds: ["number.decimal-model-operation"],
      demand:
        "Choose the hundredths model that shows one dollar twenty divided by four",
      status: "covered",
      templateIds: ["decimal-grid-operation-choice"],
      limitations:
        "decimal-grid-operation-choice (figure-choice-v1) chooses the hundredths model of a dividend from 1.10 to 2.00 split into 4 or 5 outlined equal groups, among groups the size of the divisor, a dividend with the whole dropped, and a dividend rounded down to tenths or with its tenths read as hundredths.",
    },
    {
      item: { number: "21", page: "rationale PDF p.22" },
      responseFormat: "other",
      standards: ["TEKS.5.4.10.B"],
      archetypeIds: ["money.budget"],
      demand:
        "Complete a statement that tells how taxes and deductions relate to gross income and take-home pay",
      status: "covered",
      templateIds: ["gross-net-sentence", "gross-net-pay"],
      limitations:
        "gross-net-sentence completes the statement relating gross pay, taxes and deductions, and take-home pay. Each blank or slot takes one choice from its own list, the picker form of placing a value by dragging or choosing from a menu.",
    },
    {
      item: { number: "22", page: "rationale PDF p.23" },
      responseFormat: "choice",
      standards: ["TEKS.5.2.3.A"],
      archetypeIds: ["number.estimate"],
      demand:
        "Estimate how many more milliliters one jar holds than another by rounding decimals",
      status: "covered",
      templateIds: ["estimate-reasonableness"],
      limitations:
        "estimate-reasonableness with operation=decimal-difference rounds two decimal amounts to whole numbers and estimates how many more the first is.",
    },
    {
      item: { number: "23", page: "rationale PDF p.24" },
      responseFormat: "choice",
      standards: ["TEKS.5.2.3.E"],
      archetypeIds: ["decimal.multiply"],
      demand: "Multiply 1.5 by 1.12",
      status: "covered",
      templateIds: ["multidigit-decimal-product"],
      limitations:
        "multidigit-decimal-product multiplies decimals with one or two places each; the choices are plain numbers.",
    },
    {
      item: { number: "24", page: "rationale PDF p.25" },
      responseFormat: "choice",
      standards: ["TEKS.5.3.4.H"],
      archetypeIds: ["measure.area"],
      demand: "Find a tablecloth's length from its perimeter and width",
      status: "covered",
      templateIds: ["rectangle-missing-border-side"],
      limitations:
        "rectangle-missing-border-side recovers a side from perimeter and one perpendicular side; the choices are plain numbers.",
    },
    {
      item: { number: "25", page: "rationale PDF p.26" },
      responseFormat: "graph/drag",
      standards: ["TEKS.5.2.3.L"],
      archetypeIds: ["fractions.divide-context"],
      demand:
        "Drag values to write the division that finds the laps in a three-mile run of quarter-mile laps",
      status: "covered",
      templateIds: [
        "unit-fraction-division-slots",
        "unit-fraction-share",
        "divide-fractions",
      ],
      limitations:
        "unit-fraction-division-slots completes the division of a unit fraction by a whole number, of a whole number by a unit fraction, or the denominator of a shared unit fraction. Each blank or slot takes one choice from its own list, the picker form of placing a value by dragging or choosing from a menu.",
    },
    {
      item: { number: "26", page: "rationale PDF p.27" },
      responseFormat: "choice",
      standards: ["TEKS.5.3.6.A"],
      archetypeIds: ["measure.volume", "measure.unit-cube-volume"],
      demand: "Find the unit cubes that fill a prism two by four by two inches",
      status: "covered",
      templateIds: ["prism-volume-edges", "unit-cube-volume"],
      limitations:
        "prism-volume-edges and unit-cube-volume find a prism's volume from edges or a cube drawing with numeric entry; the choices are plain numbers.",
    },
    {
      item: { number: "27", page: "rationale PDF p.28" },
      responseFormat: "choice",
      standards: ["TEKS.5.4.9.C"],
      archetypeIds: ["univariate.displays", "data.fraction-line-plot"],
      demand:
        "Find the difference between the greatest and least values of a dot plot with mixed numbers",
      status: "covered",
      templateIds: ["dot-plot-arithmetic"],
      limitations:
        "dot-plot-arithmetic's range variant subtracts the least from the greatest value of a dot plot of mixed numbers in halves or fourths.",
    },
    {
      item: { number: "28", page: "rationale PDF p.29" },
      responseFormat: "graph/drag",
      standards: ["TEKS.5.2.3.I"],
      archetypeIds: ["fractions.multiply-whole"],
      demand:
        "Drag numbers to complete the equation that multiplies a fraction by two for a shaded model",
      status: "covered",
      templateIds: ["unit-fraction-multiple-blanks"],
      limitations:
        "unit-fraction-multiple-blanks draws 2 to 6 matching rectangles, each with 4, 5, 6 or 8 equal parts and more than one shaded, and a whole rectangle marked 1. The denominator is printed. Three number cards complete the numerator, the number of rectangles and the product numerator. Dragging a card into a box is that multi-part choice.",
    },
    {
      item: { number: "29", page: "rationale PDF p.30" },
      responseFormat: "choice",
      standards: ["TEKS.5.3.5.A"],
      archetypeIds: ["shape.attribute-classify"],
      demand:
        "Pick the shape that belongs in one circle of a Venn diagram but not the other",
      status: "covered",
      templateIds: ["shape-two-properties"],
      limitations:
        "shape-two-properties chooses the drawn shape that has one property but not another, or both, in words or for a marked part of a two-circle Venn diagram.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: { number: "30", page: "rationale PDF p.31" },
      responseFormat: "choice",
      standards: ["TEKS.5.2.3.G"],
      archetypeIds: ["decimal.divide"],
      demand: "Divide ninety-seven and a half ounces of food over thirty days",
      status: "covered",
      templateIds: ["multidigit-decimal-quotient", "staar-decimal-operations"],
      limitations:
        "multidigit-decimal-quotient divides a decimal by a one- or two-digit divisor with a terminating quotient; the choices are plain numbers.",
    },
    {
      item: { number: "31", page: "rationale PDF p.32" },
      responseFormat: "choice",
      standards: ["TEKS.5.1.2.B"],
      archetypeIds: ["number.decimal-expanded-compare"],
      demand:
        "Choose the true comparison among four decimals with unlike places",
      status: "covered",
      templateIds: ["compare-decimals-thousandths", "staar-order-decimals"],
      limitations:
        "compare-decimals-thousandths and staar-order-decimals compare decimals with up to three places by choice.",
    },
    {
      item: { number: "32", page: "rationale PDF p.33" },
      responseFormat: "graph/drag",
      standards: ["TEKS.5.2.4.C"],
      archetypeIds: ["pattern.rule"],
      demand: "Drag values into a table for y equals six times x",
      status: "covered",
      templateIds: ["rule-table-fill-slots", "rule-pattern-term"],
      limitations:
        "rule-table-fill-slots chooses two missing outputs and two missing inputs of a table for an add, subtract or multiply rule. Each blank or slot takes one choice from its own list, the picker form of placing a value by dragging or choosing from a menu.",
    },
    {
      item: { number: "33", page: "rationale PDF p.34" },
      responseFormat: "choice",
      standards: ["TEKS.5.3.8.C"],
      archetypeIds: ["data.table-to-graph"],
      demand: "Choose the graph that plots the three pairs in a table",
      status: "covered",
      templateIds: [
        "first-quadrant-locate",
        "first-quadrant-coordinates",
        "graph-of-paired-values",
      ],
      limitations:
        "graph-of-paired-values (figure-choice-v1), table format: the graph that plots every pair of a table of three to seven pairs, among graphs with swapped coordinates, mismatched columns, reversed y-values or a left-out pair.",
    },
    {
      item: { number: "34", page: "rationale PDF p.35" },
      responseFormat: "choice",
      standards: ["TEKS.5.2.3.D"],
      archetypeIds: ["number.decimal-model-operation"],
      demand:
        "Choose the hundredths model that shows seven tenths times seven tenths",
      status: "covered",
      templateIds: ["decimal-grid-operation-choice"],
      limitations:
        "decimal-grid-operation-choice (figure-choice-v1) chooses the hundredths overlap of two tenths factors from 1 to 9, among the columns and rows added together, the product read as tenths, and one factor alone.",
    },
  ],
);
