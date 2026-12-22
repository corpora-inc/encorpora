import { defineLedger } from "./types";

/** Every mathematics item of the Virginia SOL Grade 4 mathematics released
 * test (spring 2014, 2009 Mathematics Standards of Learning), labeled once
 * from the released test PDF. The PDF carries each item as a picture and an
 * answer key that states the item type (multiple choice or
 * technology-enhanced), the correct answer and one of four reporting
 * categories; it states no standard. Standards are classified here against the
 * 2009 Grade 4 Standards of Learning, numbered as in VDOE's 2009 to 2016
 * crosswalk. This is the newest complete released form: VDOE publishes no
 * Grade 4 form for the 2016 or 2023 standards. */
export const vasolGrade4 = defineLedger(
  {
    id: "vasol-2014-4",
    test: "Virginia SOL Grade 4 mathematics",
    form: "Spring 2014 released test",
    url: "https://www.doe.virginia.gov/home/showpublisheddocument/20911/638043645513400000",
    edition:
      "Released spring 2014; assesses the 2009 Mathematics Standards of Learning (not the 2016 or 2023 revisions). Retrieved from the Internet Archive capture of the VDOE URL, taken 2026-01-09, because doe.virginia.gov refused automated requests. Reporting categories are those printed in the answer key; standard codes are classified against the 2009 standards, numbered as in the 2016 crosswalk.",
    retrievedAt: "2026-10-27",
    sha256: "3048b5b21e624f4095357305bc7ad4d4d68f12511c5299e8eb8c64e211e84091",
    supplements: [
      {
        role: "2009 to 2016 Grade 4 standards crosswalk (2009 standard numbering and wording)",
        url: "https://www.doe.virginia.gov/home/showpublisheddocument/2968/637982463786470000",
        sha256:
          "0a08827161d6b91ddc9140e2bbb43f33758d86cd54f9d964976d36f3ec1e2e3f",
      },
    ],
    complete: true,
  },
  {
    labeledBy: "agent:vasol-first-pass",
    labeledAt: "2026-10-27",
    section: "Test form",
  },
  [
    {
      item: { number: "1", page: "PDF p.5" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.5b"],
      archetypeIds: ["fractions.add-subtract-unlike"],
      demand: "Add fractions with denominators five and ten",
      status: "covered",
      templateIds: ["add-fractions"],
      limitations:
        "add-fractions adds two fractions with unlike denominators; fraction entry serves the plain-fraction choices.",
    },
    {
      item: { number: "2", page: "PDF p.6" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.5c"],
      archetypeIds: ["decimal.add-subtract"],
      demand:
        "Find how much more one decimal amount is than another, one with thousandths",
      status: "covered",
      templateIds: ["multidigit-decimal-sum"],
      limitations:
        "multidigit-decimal-sum subtracts decimals to thousandths; numeric entry serves the plain-decimal choices.",
    },
    {
      item: { number: "3", page: "PDF p.7" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.5a"],
      archetypeIds: ["number.lcm"],
      demand: "Find the least common multiple of eight and twelve",
      status: "covered",
      templateIds: ["least-common-multiple"],
      limitations:
        "least-common-multiple takes two whole numbers; numeric entry serves the plain-number choices.",
    },
    {
      item: { number: "4", page: "PDF p.8" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.4b"],
      archetypeIds: ["number.multidigit-multiply-context"],
      demand: "Multiply two two-digit whole numbers",
      status: "covered",
      templateIds: ["multiply-multidigit"],
      limitations:
        "multiply-multidigit takes a two- or three-digit number by a two-digit number; the item is a bare product and numeric entry serves the plain-number choices.",
    },
    {
      item: { number: "5", page: "PDF p.9" },
      responseFormat: "numeric",
      standards: ["SOL.2009.4.4d"],
      archetypeIds: ["whole.multiply-one-digit"],
      demand: "Multiply the ounces per glass by a count of nineteen glasses",
      status: "covered",
      templateIds: ["multiply-by-one-digit"],
      limitations:
        "multiply-by-one-digit takes a two-digit by one-digit product; the pouring story is a single multiplication.",
    },
    {
      item: { number: "6", page: "PDF p.10" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.4a"],
      archetypeIds: ["number.estimate"],
      demand:
        "Choose the best estimate of the cost of seventy-two items at twenty-eight dollars each",
      status: "covered",
      templateIds: ["estimate-reasonableness"],
      limitations:
        "estimate-reasonableness chooses the best estimate of a product by rounding the factors.",
    },
    {
      item: { number: "7", page: "PDF p.11" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.4d"],
      archetypeIds: ["whole.multiply-one-digit"],
      demand: "Multiply a three-digit ticket count by a nine-dollar price",
      status: "covered",
      templateIds: ["multiply-by-one-digit"],
      limitations:
        "multiply-by-one-digit takes a three-digit by one-digit product; numeric entry serves the plain-number choices.",
    },
    {
      item: { number: "8", page: "PDF p.12" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.5c"],
      archetypeIds: ["decimal.read-model", "decimal.add-subtract"],
      demand: "Add the decimals shown by two sets of hundredths grids",
      status: "covered",
      templateIds: ["decimal-grid-read"],
      limitations:
        "decimal-grid-read grid-sum reads two sets of hundredths grids, each from 0.01 to 2.99, and adds them, including a regroup of hundredths. Numeric entry serves the plain-number choices.",
    },
    {
      item: { number: "9", page: "PDF p.13" },
      responseFormat: "numeric",
      standards: ["SOL.2009.4.4b"],
      archetypeIds: ["whole.add-subtract-multidigit"],
      demand: "Find the difference between 3,240 and 578",
      status: "covered",
      templateIds: ["subtract-multidigit"],
      limitations:
        "subtract-multidigit takes four-digit subtraction with regrouping across a zero.",
    },
    {
      item: { number: "10", page: "PDF p.14" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.4a"],
      archetypeIds: ["number.estimate"],
      demand: "Estimate the minutes run per day from a seven-day total",
      status: "covered",
      templateIds: ["estimate-reasonableness"],
      limitations:
        "estimate-reasonableness chooses the best estimate of a quotient by rounding.",
    },
    {
      item: { number: "11", page: "PDF p.15" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.5b"],
      archetypeIds: ["fractions.add-subtract-unlike"],
      demand: "Subtract one fourth from five twelfths",
      status: "covered",
      templateIds: ["unlike-fraction-difference"],
      limitations:
        "unlike-fraction-difference subtracts fractions with different denominators; fraction entry serves the plain-fraction choices.",
    },
    {
      item: { number: "12", page: "PDF p.16" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.4d"],
      archetypeIds: ["whole.distributive-parts"],
      demand: "Multiply a daily count by three sets and seven days",
      status: "partial",
      templateIds: ["nested-bag-total"],
      limitations:
        "nested-bag-total multiplies small counts of crates, bags and items; a two-digit count carried through two multiplications is not practiced.",
    },
    {
      item: { number: "13", page: "PDF p.17" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.5a"],
      archetypeIds: ["number.gcf"],
      demand: "Choose the common factor of three numbers",
      status: "covered",
      templateIds: ["greatest-common-factor"],
      limitations:
        "greatest-common-factor chooses a common factor of three whole numbers up to 100. The other choices are factors of only one or two of the numbers.",
    },
    {
      item: { number: "14", page: "PDF p.20" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.3a"],
      archetypeIds: ["place.digit-value"],
      demand:
        "Name the digit in the tenths place of a decimal with thousandths",
      status: "covered",
      templateIds: ["decimal-digit-value"],
      limitations:
        "decimal-digit-value names the digit in a stated decimal place of a number with one or two whole digits, by entry; the choices are single digits.",
    },
    {
      item: { number: "15", page: "PDF p.21" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.2c"],
      archetypeIds: ["number.fraction-as-division"],
      demand: "Choose the division statement for three eighths",
      status: "covered",
      templateIds: ["fraction-division-expression"],
      limitations:
        "fraction-division-expression chooses the division expression named by a fraction.",
    },
    {
      item: { number: "16", page: "PDF p.22" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.2a"],
      archetypeIds: ["fractions.number-line"],
      demand: "Name the fraction at a point on a number line cut in twelfths",
      status: "covered",
      templateIds: ["fraction-line-position"],
      limitations:
        "fraction-line-position reads a point by entry on a line whose wholes are cut into fifths, tenths or twelfths, through two wholes for twelfths and three wholes otherwise. The learner counts the steps; the prompt does not state them.",
    },
    {
      item: { number: "17", page: "PDF p.23" },
      responseFormat: "graph/drag",
      standards: ["SOL.2009.4.1a"],
      archetypeIds: ["place.digit-value"],
      demand:
        "Drag the place name of each digit of a six-digit number into a table",
      status: "covered",
      templateIds: [
        "digit-place-names",
        "place-value-digit",
        "multidigit-digit-value",
      ],
      limitations:
        "digit-place-names names the place of every digit of a five- or six-digit number with all different digits. Each blank or slot takes one choice from its own list, the picker form of placing a value by dragging or choosing from a menu.",
    },
    {
      item: { number: "18", page: "PDF p.24" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.3c"],
      archetypeIds: ["number.decimal-expanded-compare"],
      demand:
        "Choose the true comparison from a table of four race times in hundredths",
      status: "covered",
      templateIds: ["staar-order-decimals"],
      limitations:
        "staar-order-decimals shows four times in a table, including a one-place value and a zero in the tenths place, and asks which comparison is true.",
    },
    {
      item: { number: "19", page: "PDF p.25" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.1b"],
      archetypeIds: ["place.compare-whole"],
      demand:
        "Choose the true comparison among four pairs of numbers of five to seven digits",
      status: "covered",
      templateIds: ["true-comparison-statement"],
      limitations:
        "true-comparison-statement picks the one true comparison among four pairs of numbers of five to nine digits that share leading digits.",
    },
    {
      item: { number: "20", page: "PDF p.26" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.3a"],
      archetypeIds: ["number.number-word-form"],
      demand: "Choose how a decimal in hundredths is written in words",
      status: "covered",
      templateIds: ["staar-number-word-form"],
      limitations:
        "staar-number-word-form chooses the words for a decimal with one or two places against tenths, thousandths and point-left-out readings, including a zero in the tenths place.",
    },
    {
      item: { number: "21", page: "PDF p.27" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.1c"],
      archetypeIds: ["number.round-whole"],
      demand: "Round a seven-digit number to the nearest ten thousand",
      status: "covered",
      templateIds: ["round-large"],
      limitations:
        "round-large rounds a seven-digit number to the nearest ten thousand or hundred thousand. Number entry serves the plain-number choices.",
    },
    {
      item: { number: "22", page: "PDF p.28" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.2b"],
      archetypeIds: ["fractions.equivalent", "fractions.model"],
      demand:
        "Choose the drawn group of arrows that shades a fraction equivalent to a shaded group of triangles",
      status: "covered",
      templateIds: ["fraction-model-choice"],
      limitations:
        "fraction-model-choice shows a shaded group of up to 12 triangles whose fraction reduces, and chooses the arrow group with the same share and a different size.",
    },
    {
      item: { number: "23", page: "PDF p.29" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.3a"],
      archetypeIds: ["decimal.read-model"],
      demand: "Name the decimal shaded in a circle cut into ten equal parts",
      status: "covered",
      templateIds: ["decimal-grid-read"],
      limitations:
        "decimal-grid-read circle-tenths names the shaded part of a circle cut into 10 equal sectors, from 0.1 to 0.9. Numeric entry serves the plain-number choices.",
    },
    {
      item: { number: "24", page: "PDF p.30" },
      responseFormat: "graph/drag",
      standards: ["SOL.2009.4.2a"],
      archetypeIds: ["fractions.compare"],
      demand: "Drag three fractions into order from greatest to least",
      status: "covered",
      templateIds: ["order-fractions-slots", "compare-fractions"],
      limitations:
        "order-fractions-slots orders three fractions with a common numerator, a common denominator or a half benchmark, in either direction. Each blank or slot takes one choice from its own list, the picker form of placing a value by dragging or choosing from a menu.",
    },
    {
      item: { number: "25", page: "PDF p.31" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.3b"],
      archetypeIds: ["number.inverse-rounding"],
      demand: "Choose the decimal that rounds to 7.59 at the hundredths place",
      status: "covered",
      templateIds: ["inverse-round-decimal"],
      limitations:
        "inverse-round-decimal chooses a decimal that rounds to a given hundredth.",
    },
    {
      item: { number: "26", page: "PDF p.32" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.12b"],
      archetypeIds: ["shape.attributes"],
      demand: "Choose the figure that has fewer than four angles",
      status: "partial",
      templateIds: ["polygon-with-angles", "count-sides-corners"],
      limitations:
        "polygon-with-angles chooses the drawn shape with exactly a stated number of angles, from 3 to 8; choosing the figure with fewer than four angles among named quadrilaterals is not practiced.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: { number: "27", page: "PDF p.33" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.7a"],
      archetypeIds: ["measure.ruler"],
      demand: "Measure a drawn hair comb to the nearest eighth of an inch",
      status: "covered",
      templateIds: ["fractional-ruler-length"],
      limitations:
        'fractional-ruler-length (ruler: inch-ruler) measures a pencil or ribbon on a drawn inch ruler marked in halves, quarters or eighths, "to the nearest eighth of an inch" when marked in eighths, by entry; the object ends on a mark, and entering the measure subsumes choosing it. Clients without scenes-v2 see the centimeter strip.',
      labeledBy: "agent:scene-components",
      labeledAt: "2026-10-27",
    },
    {
      item: { number: "28", page: "PDF p.34" },
      responseFormat: "multi-select",
      standards: ["SOL.2009.4.10b"],
      archetypeIds: ["line.terms"],
      demand:
        "Select the two lines that appear parallel among five drawn lines",
      status: "covered",
      templateIds: ["line-relationship", "line-pair-select"],
      limitations:
        "line-pair-select draws five lines and selects the two that appear parallel, or the two that appear perpendicular.",
    },
    {
      item: { number: "29", page: "PDF p.35" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.6b"],
      archetypeIds: ["measure.customary-units"],
      demand: "Rename six pounds as ounces",
      status: "covered",
      templateIds: ["customary-unit-rename"],
      limitations:
        "customary-unit-rename renames a larger customary weight as a smaller unit.",
    },
    {
      item: { number: "30", page: "PDF p.36" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.11a"],
      archetypeIds: ["shape.congruent-figures"],
      demand: "Choose the pair of drawn figures that appear congruent",
      status: "covered",
      templateIds: ["congruent-figure-pair"],
      limitations:
        "congruent-figure-pair picks the congruent pair among four drawn figures: a turned or flipped copy against a larger or smaller copy and a figure with a moved corner.",
    },
    {
      item: { number: "31", page: "PDF p.37" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.8b"],
      archetypeIds: ["measure.customary-units"],
      demand: "Rename three gallons as pints",
      status: "covered",
      templateIds: ["customary-unit-rename"],
      limitations:
        "customary-unit-rename renames a larger customary capacity as a smaller unit.",
    },
    {
      item: { number: "32", page: "PDF p.38" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.9"],
      archetypeIds: ["time.elapsed"],
      demand:
        "Find the elapsed time between two afternoon times in hours and minutes",
      status: "covered",
      templateIds: ["elapsed-time-hm"],
      limitations:
        "elapsed-time-hm's elapsed variant gives two written times in the morning or afternoon and chooses the elapsed hours and minutes, with a no-borrow distractor.",
    },
    {
      item: { number: "33", page: "PDF p.39" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.6a"],
      archetypeIds: ["measure.unit-choice"],
      demand: "Choose the object with a mass closest to one kilogram",
      status: "covered",
      templateIds: ["object-for-measure"],
      limitations:
        "object-for-measure asks which of four objects has a mass (or capacity) closest to a stated metric or customary measure, such as 1 kilogram, with objects at least four times too light or heavy as distractors.",
    },
    {
      item: { number: "34", page: "PDF p.40" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.11b"],
      archetypeIds: ["transformation.image"],
      demand: "Choose the picture that shows a single reflection across a line",
      status: "covered",
      templateIds: ["transformation-image"],
      limitations: "",
    },
    {
      item: { number: "35", page: "PDF p.41" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.12b"],
      archetypeIds: ["shape.attributes"],
      demand: "Choose the set of drawn figures that are all octagons",
      status: "partial",
      templateIds: ["name-polygon", "count-sides-corners"],
      limitations:
        "name-polygon names one polygon; picking the set whose every figure has eight sides is not practiced.",
    },
    {
      item: { number: "36", page: "PDF p.42" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.7b"],
      archetypeIds: ["measure.metric-length"],
      demand: "Rename two meters as millimeters",
      status: "covered",
      templateIds: ["metric-length-rename"],
      limitations:
        "metric-length-rename converts a count of a larger metric unit to a smaller one.",
    },
    {
      item: { number: "37", page: "PDF p.43" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.10a"],
      archetypeIds: ["line.terms"],
      demand: "Choose the drawing that represents ray KL",
      status: "partial",
      templateIds: ["line-ray-segment"],
      limitations:
        "line-ray-segment names one drawn figure; choosing the drawing of a named ray among four labeled drawings is not practiced.",
    },
    {
      item: { number: "38", page: "PDF p.44" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.8a"],
      archetypeIds: ["measure.unit-choice"],
      demand: "Choose the pictured container that holds one pint",
      status: "partial",
      templateIds: ["customary-unit-choice"],
      limitations:
        "customary-unit-choice chooses a customary unit for an object; choosing the drawn container for a capacity is not practiced.",
    },
    {
      item: { number: "39", page: "PDF p.45" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.13a"],
      archetypeIds: ["probability.likelihood-design"],
      demand:
        "Choose the spinner with four equal spaces that gives equally likely outcomes",
      status: "partial",
      templateIds: ["equal-chance-choice"],
      limitations:
        "equal-chance-choice describes each bag or spinner by its counts of colors; choosing among drawn spinners is not practiced.",
    },
    {
      item: { number: "40", page: "PDF p.46" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.16a"],
      archetypeIds: ["equation.truth"],
      demand:
        "Choose the true equation among products equal to sums and differences",
      status: "covered",
      templateIds: [
        "whole-number-equality-choice",
        "fact-equation-truth-select",
      ],
      limitations:
        "whole-number-equality-choice product-equals-sum-or-difference offers four equations with a product on one side and a sum or difference on the other; the truth of every option is computed and exactly one is true.",
    },
    {
      item: { number: "41", page: "PDF p.47" },
      responseFormat: "graph/drag",
      standards: ["SOL.2009.4.14"],
      archetypeIds: ["data.table-to-graph"],
      demand:
        "Click the top of each bar to build a bar graph from a table of milk prices",
      status: "partial",
      templateIds: ["graph-of-paired-values"],
      limitations:
        "graph-of-paired-values chooses among drawn graphs; setting the heights of bars by click has no protocol.",
    },
    {
      item: { number: "42", page: "PDF p.48" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.15"],
      archetypeIds: ["pattern.paired"],
      demand:
        "Continue a table of teams and players in the same way to find a missing count",
      status: "covered",
      templateIds: ["situation-pair-table"],
      limitations:
        "situation-pair-table completes a table of groups and members, with the same number in every group, for a new number of groups, by entry; the choices are plain numbers.",
      labeledBy: "agent:types-to-date-relabel",
      labeledAt: "2026-12-22",
    },
    {
      item: { number: "43", page: "PDF p.49" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.13b"],
      archetypeIds: ["probability.likelihood-scale"],
      demand:
        "Choose the point on a zero to one number line for the chance of tails on one coin flip",
      status: "partial",
      templateIds: ["probability-on-number-line"],
      limitations:
        "probability-on-number-line chooses the lettered point for the chance of an event with 4 to 10 equally likely outcomes; a coin with two outcomes is not used.",
    },
    {
      item: { number: "44", page: "PDF p.50" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.14"],
      archetypeIds: ["data.graph-read"],
      demand:
        "Find the day whose temperature on a line graph is closest to a given temperature",
      status: "covered",
      templateIds: ["line-graph-reader"],
      limitations:
        "line-graph-reader's closest-value variant asks on which day the graphed value is closest to a stated value, with the next-closest days as distractors.",
    },
    {
      item: { number: "45", page: "PDF p.51" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.13a"],
      archetypeIds: ["probability.likelihood-scale"],
      demand:
        "Name the likelihood of drawing a color that is not in a set of folders",
      status: "covered",
      templateIds: ["likelihood-in-words"],
      limitations:
        "likelihood-in-words names certain, likely, as likely as not, unlikely or impossible for an event from a bag, spinner or number cube, including a color that is not in the bag.",
    },
    {
      item: { number: "46", page: "PDF p.52" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.16a"],
      archetypeIds: ["equation.truth"],
      demand: "Choose the true equation comparing products of three factors",
      status: "covered",
      templateIds: [
        "whole-number-equality-choice",
        "fact-equation-truth-select",
      ],
      limitations:
        "whole-number-equality-choice products-of-three-factors offers four equations that compare two products of three whole-number factors; exactly one is true.",
    },
    {
      item: { number: "47", page: "PDF p.53" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.16b"],
      archetypeIds: ["whole.property-identify"],
      demand:
        "Choose the equation that shows the associative property of multiplication",
      status: "covered",
      templateIds: ["operation-property-identify"],
      limitations:
        "operation-property-identify picks the equation that shows a named property, with the associative property of multiplication one of seven properties of addition and multiplication.",
    },
    {
      item: { number: "48", page: "PDF p.54" },
      responseFormat: "graph/drag",
      standards: ["SOL.2009.4.13b"],
      archetypeIds: ["probability.likelihood-scale"],
      demand:
        "Place a point on a number line at the probability of rolling a two on a number cube",
      status: "partial",
      templateIds: ["probability-on-number-line"],
      limitations:
        "probability-on-number-line chooses a lettered point on a zero to one number line; placing a point by dragging is not practiced.",
    },
    {
      item: { number: "49", page: "PDF p.55" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.14"],
      archetypeIds: ["data.graph-error"],
      demand:
        "Choose the two-way table that shows counts of boys and girls in two grades",
      status: "partial",
      templateIds: ["table-fits-description"],
      limitations:
        "table-fits-description chooses among two-way tables written as text lists for two row totals and a column total; drawn two-way tables are not shown.",
    },
    {
      item: { number: "50", page: "PDF p.56" },
      responseFormat: "choice",
      standards: ["SOL.2009.4.15"],
      archetypeIds: ["pattern.rule"],
      demand:
        "Choose the pattern that adds the same amount as 5, 14, 23, 32, 41",
      status: "covered",
      templateIds: ["pattern-rule-choice"],
      limitations:
        "pattern-rule-choice picks the listed pattern that adds the same amount as a given five-term pattern, among patterns with other amounts, other rules and other starts.",
    },
  ],
);
