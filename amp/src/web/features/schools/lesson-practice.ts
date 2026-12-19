import index from "../pathways/lesson-index.json";

// AMP teaching suggestions. The original lesson numbering is independently
// checkable in Online Math Learning’s grade 4 and 5 Common Core indexes.
// See docs/lesson-practice.md for sources and limits.
// A row covers a consecutive run of lessons that draw on the same component
// skill. The check connects that component to what the class is studying.
// Never infer mastery or change the adaptive curriculum from this guide.
type Practice = keyof typeof index;
type Group = readonly [
  through: number,
  target: Practice,
  review: Practice,
  question: string,
  explanation: string,
  teachingStep?: string,
];
type Module = { title: string; groups: Group[] };

// prettier-ignore
const fourth: Module[] = [
  {
    title: "Whole numbers and place value",
    groups: [
      [1, "times-as-many-comparison", "equal-tray-total", "A strip is 4 cm long. A second is 5 times as long. Draw both to scale.", "The longer strip needs five 4 cm parts, or 20 cm."],
      [2, "digit-value-ratio", "place-value-digit", "In 77,000, how many times as much is the first 7 worth as the second?", "70,000 is 10 times 7,000. The digits are alike but one place apart."],
      [3, "number-name-numeral", "digit-place-names", "Write six hundred two thousand, nine. Where do zeros belong?", "602,009. Write the thousands group first, then 009 for the last three places."],
      [4, "expanded-whole-slots", "multidigit-digit-value", "Build 304,080 using only its nonzero place values.", "300,000 + 4,000 + 80. The missing places need zero digits."],
      [5, "compare-multidigit", "compare-three-digit", "Which is larger, 305,999 or 306,010?", "306,010 has one more thousand. Hundreds, tens and ones cannot reverse that comparison."],
      [6, "place-shift-value", "digit-place-names", "Add 10,000 to 296,030. Which digits change?", "306,030. Ten ten-thousands regroup as one hundred-thousand."],
      [8, "round-large", "number-line-between-hundreds", "Place 16,480 between the nearest thousands. Which end is closer?", "16,000 is 480 away. The distance to 17,000 is 520.", "Draw the rounding interval on a vertical number line."],
      [10, "round-large", "round-to-hundred", "Estimate 37,650 visitors to the nearest hundred and thousand. Why do the estimates differ?", "37,700 and 38,000. Each rounding place has its own midpoint."],
      [11, "add-multidigit", "add-three-digit", "A trail is 12,086 m long. A new section adds 4,917 m. What is its new length?", "17,003 m. Carry through the tens, hundreds and thousands."],
      [12, "estimate-reasonableness", "add-multidigit", "A library adds 3,980 and then 2,110 books to its 15,050. Estimate by rounding to thousands, then check the total.", "Expect about 15,000 + 4,000 + 2,000. The exact total is 21,140.", "Have students choose a rounding place and justify the estimate."],
      [15, "subtract-multidigit", "subtract-three-digit", "Explain how to take 3,078 from 12,000 when three places show zero.", "Regroup one thousand into 9 hundreds, 9 tens and 10 ones. The difference is 8,922.", "Ask for a written regrouping or a second way to check the difference."],
      [16, "staar-multistep-stories", "subtract-multidigit", "A tank starts with 12,000 L. It loses 1,975 L, then 2,040 L. About how much is left?", "About 8,000 L. Subtracting both losses gives 7,985 L.", "Have students draw a tape diagram before solving."],
      [17, "strip-diagram-equation", "subtract-three-digit", "A town has 8,730 trees, 2,170 more than its neighbor. Show the missing part on a bar.", "The shorter bar is 8,730 − 2,170, or 6,560 trees."],
      [19, "strip-diagram-equation", "story-expression-select", "Invent a story for 8,000 − (1,250 + 3,500). Label a bar to match.", "One example starts with 8,000 tickets. Two groups buy 1,250 and 3,500, leaving 3,250.", "Have students write a story of their own after matching an equation."],
    ],
  },
  {
    title: "Metric measurement",
    groups: [
      [1, "metric-length-rename", "unit-relative-size", "How far is 3 km plus 85 m in meters?", "3 km gives 3,000 m. Add 85 m for 3,085 m."],
      [2, "mass-volume-story", "balance-mass", "A 2 kg bag loses 350 g. How many grams are left?", "Count from 2,000 g. Subtracting 350 g leaves 1,650 g.", "Model the change of units with the class before solving the story."],
      [3, "mass-volume-story", "read-liquid-volume", "Combine 1 L 200 mL with 950 mL. How many milliliters is that?", "1,200 mL + 950 mL gives 2,150 mL.", "Use a marked container to show the change of units."],
      [4, "conversion-table-slots", "multiply-by-tens", "Why do 4 km and 4 kg both convert to 4,000 smaller units?", "Each kilometer has 1,000 meters and each kilogram has 1,000 grams."],
      [5, "mixed-length-total", "metric-length-rename", "From 5 m of cord, cut 130 cm and then 85 cm. How much remains?", "Start with 500 cm. The cuts use 215 cm and leave 285 cm.", "Ask students to subtract the lengths used from the original total."],
    ],
  },
  {
    title: "Products, quotients and remainders",
    groups: [
      [1, "rectangle-formula-select", "tile-then-multiply", "A garden is 7 m by 4 m. How much fencing and how much turf?", "Fencing follows the 22 m border. Turf covers 28 m²."],
      [3, "perimeter-area-chain", "rectangle-area", "A rug is 3 m wide and 5 m long. Only the length doubles. Do its area and perimeter both double?", "Area doubles from 15 to 30 m². Perimeter changes from 16 to 26 m.", "Ask how a change to one side affects both area and perimeter."],
      [5, "multiply-by-tens", "multiply-facts", "If 6 × 7 = 42, how many hundreds are in 6 × 700?", "42 hundreds, or 4,200. The groups are hundreds instead of ones.", "Extend the tens pattern to hundreds and thousands."],
      [6, "area-model-product", "multiply-by-tens", "Draw a rectangle 30 by 40. How many 10 by 10 squares fit?", "3 rows of 4 squares make 12 squares. Each covers 100 square units, for 1,200 square units in all."],
      [8, "multiply-by-one-digit", "facts-from-known", "Draw 3 groups of 24 as tens and ones. Which units regroup?", "6 tens and 12 ones make 7 tens and 2 ones, or 72.", "Model regrouping with place-value units."],
      [10, "multiply-by-one-digit", "tens-contribution", "Break 2,406 × 3 into place values. How does the zero affect the answer?", "6,000 + 1,200 + 0 + 18 gives 7,218. There is no tens product.", "Compare the written method with a place-value diagram."],
      [11, "partial-products-by-place", "area-model-product", "Split 326 × 4 into rectangles and match each to a partial product.", "The areas are 1,200, 80 and 24. They total 1,304."],
      [13, "staar-multistep-stories", "comparison-amount", "One team collects 27 cans. Another collects 3 times as many. How many in all?", "The second team collects 81. Both teams together collect 108.", "Use a tape diagram to distinguish the amount compared from the total."],
      [14, "seats-needed", "divide-facts", "How many 6-seat tables seat 38 people?", "Six tables seat 36. Two people still need seats, so use seven tables.", "Discuss whether a remainder needs another table."],
      [16, "division-remainder", "array-division-slots", "Draw 29 dots in groups of 4. Why can’t the remainder be 5?", "Seven groups leave 1. Five dots would make one more group of four."],
      [19, "quotient-remainder-one-digit", "related-division-sentence", "Explain 86 ÷ 4 using tens and ones. How can you check?", "Share 8 tens and then 6 ones. The check is 4 × 21 + 2 = 86.", "Ask students to represent the remainder with ones."],
      [21, "division-area-model", "rectangle-missing-area-side", "Use 74 tiles to make a rectangle 6 tiles wide. What is the longest whole length?", "A 6 by 12 rectangle uses 72 tiles. Two tiles remain."],
      [22, "list-all-pairs", "factor-partner", "Build all rectangles with 18 square tiles. Is 18 prime?", "1 × 18, 2 × 9 and 3 × 6 show that 18 has more than two factors."],
      [23, "factor-pairs-select", "divide-facts", "Use 42 = 6 × 7 to explain why 3 divides 42.", "Replace 6 with 3 × 2. Then 42 = 3 × 14.", "Use a factor pair to prove divisibility by a smaller factor."],
      [24, "multiples-select", "multiply-facts", "Is 58 a multiple of 7? Give the neighbors that prove it.", "No. Consecutive multiples 56 and 63 surround 58."],
      [25, "prime-composite-sort", "list-all-pairs", "How can you show 49 is composite even though it is odd?", "The pair 7 × 7 shows a factor besides 1 and 49."],
      [26, "divide-by-one-digit", "divide-facts", "Explain 2,400 ÷ 6 using hundreds.", "24 hundreds shared six ways gives 4 hundreds, or 400."],
      [29, "divide-by-one-digit", "division-area-model", "Divide 1,236 into three equal groups. What happens to the thousand?", "Rename it as ten hundreds. Each group gets 4 hundreds, 1 ten and 2 ones.", "Ask students to draw the regrouping that explains a quotient digit."],
      [30, "divide-by-one-digit", "digit-place-names", "Why must there be a zero in the quotient 816 ÷ 4?", "Each share gets 2 hundreds, no full tens and 4 ones. The quotient is 204.", "Have students explain why a zero belongs in the quotient."],
      [32, "quotient-remainder-one-digit", "share-or-group", "Cut 94 cm of ribbon into 8 cm lengths. How many whole pieces and how much scrap?", "11 pieces use 88 cm, leaving 6 cm.", "Ask whether the remainder is a leftover piece or another group."],
      [33, "complete-division-model", "rectangle-missing-area-side", "Split 936 ÷ 3 into an area model and show the quotient.", "Use areas 900, 30 and 6. Add their widths, 300 + 10 + 2 = 312."],
      [35, "tens-contribution", "multiply-by-tens", "How is 30 × 24 related to 3 × 24?", "There are ten times as many groups. 72 becomes 720.", "Relate the tens digit to a partial product ten times as large."],
      [36, "area-model-product", "multiply-by-one-digit", "Use four rectangles to find 23 × 14.", "200 + 80 + 30 + 12 gives 322 square units."],
      [38, "multiply-two-digit", "partial-products-by-place", "In 32 × 26, why is the second row of products 640?", "The 2 is worth 20, so the rows are 192 and 640. Their sum is 832.", "Connect both rows of the written method to the rectangle."],
    ],
  },
  {
    title: "Angles and lines",
    groups: [
      [1, "line-ray-segment", "angle-recognize", "Draw a ray and a segment with a common endpoint. How many endpoints does each have?", "The ray has one endpoint and extends in one direction. The segment has two endpoints.", "Ask students to draw each object and label its endpoints."],
      [2, "angle-classify", "angle-recognize", "How does a 105° angle compare with a square corner?", "It is 15° wider than a right angle, so it is obtuse."],
      [4, "line-relationship", "angle-classify", "On a rectangle, identify a parallel pair and a perpendicular pair.", "Opposite sides are parallel. Neighboring sides meet at right angles."],
      [5, "turn-degrees", "angle-classify", "Why does a quarter turn measure 90°?", "A full turn is 360°. Four equal turns of 90° make 360°."],
      [7, "protractor-reading", "angle-benchmark-estimate", "A ray meets the 40° and 140° marks. The angle is acute. Which mark applies?", "Use 40°. Read from the zero on the starting ray’s side.", "After reading an angle, have students construct it."],
      [8, "turn-degrees", "angle-benchmark-estimate", "A clock’s minute hand turns from 12 to 8 clockwise. Through how many degrees?", "Each of the 12 steps is 30°. Eight steps give 240°."],
      [9, "adjacent-angles", "angle-classify", "Fit a 60° block angle next to a 30° block angle. What do they make?", "The two adjacent angles make a 90° corner.", "Use two physical angles to show the sum."],
      [11, "adjacent-angle-equation", "adjacent-angles", "A straight angle splits into 73° and a missing part. Write an equation.", "73° + x = 180°, so x = 107°."],
      [12, "symmetry-lines-select", "find-quadrilateral", "Which folds split a nonsquare rectangle into mirror halves?", "The folds joining midpoints of opposite sides work. A diagonal fails to match the unequal sides.", "Ask students to test each line by folding."],
      [14, "triangle-sides-angles-blanks", "classify-triangle-angles", "Can a triangle have two equal sides and one right angle? Draw one.", "Yes. Draw two equal perpendicular legs and connect their free ends.", "Draw a triangle that meets both a side and an angle condition."],
      [16, "quadrilateral-attributes", "line-relationship", "Draw a quadrilateral with exactly one pair of parallel sides and two right angles.", "A right trapezoid works. Make one leg perpendicular to the two parallel bases and the other slanted.", "Construct a figure from the stated properties."],
    ],
  },
  {
    title: "Fractions and mixed numbers",
    groups: [
      [2, "fraction-decompositions-select", "fraction-unit-count", "Shade 4/7 of a strip and write the amount as a sum of unit fractions.", "The shaded pieces are 1/7 + 1/7 + 1/7 + 1/7 = 4/7. Each part is one seventh of the strip.", "Show the decomposition with a strip or a number line."],
      [3, "unit-fraction-multiple-blanks", "unit-piece-size", "Which multiplication describes five copies of 1/8?", "5 × 1/8 = 5/8. Each new copy adds one eighth."],
      [4, "equivalent-numerator", "fraction-model", "Split each third of a strip in half. How many sixths cover two thirds?", "Each third makes two sixths, so 2/3 = 4/6.", "Use equal strips to explain why the pieces get smaller."],
      [6, "fraction-equivalence-choice", "fraction-model-choice", "Shade 3/4 of a rectangle. Slice every fourth in three. What changed?", "There are 9 shaded parts out of 12. The shaded area is unchanged.", "Ask students to subdivide a rectangle without changing the shaded area."],
      [8, "equivalent-numerator", "multiply-facts", "Rewrite 3/5 in twentieths. Why multiply both numbers by 4?", "Each fifth becomes four twentieths. The same three fifths cover 12/20."],
      [10, "equivalent-denominator", "divide-facts", "How can you regroup 8/12 into thirds?", "Group every four twelfths together. Eight shaded twelfths form two thirds.", "Regroup small pieces on a strip before reducing the fraction."],
      [11, "equivalent-fractions-number-line", "fraction-line-position", "Where do 2/3 and 6/9 land on the same number line?", "Both land at the same point. Each third spans three ninths."],
      [13, "compare-fractions-reason-blanks", "compare-like-denominators", "Which is greater, 4/9 or 5/8? Use one half.", "4/9 is below one half and 5/8 is above."],
      [15, "compare-unlike-fractions", "equivalent-numerator", "Compare 3/4 and 5/6 in twelfths.", "9/12 is less than 10/12, so 3/4 < 5/6."],
      [17, "like-fraction-missing-part", "fraction-whole-as-parts", "A full bar has 7 equal parts. Remove 3. What fraction remains?", "Start with 7/7 and remove 3/7 to leave 4/7."],
      [18, "fraction-decompositions-select", "like-fraction-difference", "Calculate 2/9 + 5/9 − 4/9 using a strip.", "Seven ninths minus four ninths leaves three ninths, or a third.", "Have students subtract from the combined amount as a second step."],
      [19, "like-fraction-sum-story", "fraction-unit-count", "Two runs are 2/5 km and 4/5 km. Is their total over a kilometer?", "Yes, 6/5 km is one kilometer and another fifth."],
      [21, "equivalent-numerator", "fraction-model", "Combine 1/2 and 3/8 on a strip split into eighths.", "A half covers four eighths. Add three more to reach 7/8.", "Renaming gives a common unit. Students then add or subtract."],
      [22, "fraction-whole-as-parts", "unit-piece-size", "What is 2 − 2/5? Show the whole you split.", "Keep one whole and rename the other as 5/5. That leaves 1 and 3/5.", "Students still need to subtract after renaming a whole."],
      [23, "unit-fraction-multiple-blanks", "fraction-unit-count", "How many whole strips can seven one-fourth strips cover?", "7 × 1/4 covers one whole and another 3/4.", "Mark the copies on a number line and identify complete wholes."],
      [25, "mixed-to-improper-numerator", "improper-whole-part", "Rename 2 and 3/5 in fifths. How do you check?", "Two wholes give ten fifths, so there are 13 fifths. Grouping by five recovers two wholes and three parts."],
      [27, "order-fractions-slots", "improper-whole-part", "Which is closer to 2, 7/4 or 5/3?", "7/4 is 1/4 short. The other is 1/3 short, so 7/4 is closer.", "Ask for a second comparison using a common numerator."],
      [28, "fraction-plot-difference", "fraction-line-plot", "Plot 1/4, 1/2, 1/2 and 3/4 m. How much more is the longest than the shortest?", "3/4 − 1/4 = 2/4, or half a meter."],
      [29, "fraction-benchmark-reasonable", "compare-like-denominators", "Is 7/8 + 5/6 closer to 1 or 2? Explain without adding first.", "Both terms exceed 3/4, so the sum exceeds 1 and 1/2 and is closer to 2.", "Explain why the estimate is reasonable before finding an exact answer."],
      [31, "mixed-fraction-sum", "fraction-whole-as-parts", "Add 2 and 3/5 to 1 and 4/5. Where does another whole come from?", "The fractions make 7/5. Regroup 5/5 as one whole for a total of 4 and 2/5."],
      [34, "mixed-fraction-difference", "like-fraction-difference", "Subtract 1 and 5/6 from 3 and 1/6. Show the regrouping.", "Rename 3 and 1/6 as 2 and 7/6. The difference is 1 and 2/6."],
      [36, "whole-times-fraction", "unit-fraction-multiple-blanks", "Show why four copies of 3/8 equal 12/8.", "Each group contains three eighths. Four groups contain twelve eighths."],
      [38, "whole-times-fraction", "mixed-to-improper-numerator", "Find 3 times 2 and 1/4 by splitting the mixed number.", "Three twos give 6 and three fourths give 3/4. The product is 6 and 3/4.", "Split the mixed number into a whole and a fraction first."],
      [40, "whole-times-fraction", "times-as-many-comparison", "Each of six seedlings grew 3/4 cm. Find their combined growth.", "Six groups of three fourths make 18/4 cm, or 4 and 1/2 cm.", "Connect each product to the quantities in the story or line plot."],
      [41, "fraction-decompositions-select", "like-fraction-missing-part", "Pair the fifths between 0 and 1 to find 1/5 + 2/5 + 3/5 + 4/5.", "The outer pair makes 1. The inner pair makes 1. The total is 2.", "Have students discover which pairs of fractions always make one."],
    ],
  },
  {
    title: "Tenths and hundredths",
    groups: [
      [2, "decimal-mixed-number-blanks", "fraction-whole-as-parts", "A strip measures 13 tenths of a meter. Write its length as a decimal.", "Ten tenths make a whole meter. Three more tenths give 1.3 m.", "Use a strip or a meter stick to show the tenths."],
      [3, "decimal-line-point", "digit-place-names", "Mark 32.6 on a line between 32 and 33. What does each digit count?", "Three tens and two ones reach 32. Move six tenths farther."],
      [4, "decimal-grid-read", "equal-area-fraction", "Shade 23 squares on a grid of 100. How much of the grid is shaded?", "Each square is one hundredth. The shaded part is 0.23."],
      [5, "tenths-as-hundredths", "equivalent-numerator", "Explain why 0.7 and 0.70 cover the same area.", "Each tenth spans ten hundredths. Seven tenths span seventy hundredths."],
      [6, "decimal-fraction-locate", "decimal-grid-read", "Place 2 and 35/100 on a number line. Which tenths surround it?", "2.35 lies halfway between 2.3 and 2.4."],
      [8, "decimal-place-value-hundredths", "decimal-model-choose", "Write 306.04 as a sum of nonzero place values.", "300 + 6 + 0.04. The tenths and tens places both hold zeros.", "Combine the place values in an expanded expression."],
      [10, "compare-decimals-hundredths", "tenths-as-hundredths", "Which length is greater, 0.8 m or 0.76 m?", "Compare 80 cm with 76 cm. The first is longer by 4 cm."],
      [11, "staar-order-decimals", "compare-decimals-hundredths", "Order 3.2, 3 and 9/100, and 3.12 from least to greatest.", "Write hundredths to see 3.09 < 3.12 < 3.20."],
      [13, "decimal-sum-difference", "tenths-as-hundredths", "Why is 0.6 + 0.07 equal to 0.67?", "The addends count 60 hundredths and 7 hundredths.", "Show the conversion to hundredths with fractions first."],
      [14, "decimal-sum-difference", "decimal-grid-read", "A path runs 0.82 km and then 0.4 km. Is it longer than a kilometer?", "82 hundredths and 40 hundredths total 122 hundredths, or 1.22 km.", "Ask students to choose an operation for the story."],
      [15, "money-model-decimal", "decimal-place-value-hundredths", "Write two dollars and five cents as a decimal amount.", "Five cents is five hundredths of a dollar. Write $2.05."],
      [16, "money-decimal-story", "money-model-decimal", "You spend $3.65 from $5. What change should you get?", "35 cents takes you to $4, then one dollar reaches $5. The change is $1.35."],
    ],
  },
  {
    title: "Conversion and measurement problems",
    groups: [
      [2, "conversion-table-slots", "unit-relative-size", "If a yard is 3 feet, build a table for 2, 4 and 6 yards.", "Multiply each yard count by 3 to get 6, 12 and 18 feet.", "Build separate tables for length, mass and capacity."],
      [3, "rename-time-units", "multiply-by-tens", "How many minutes do 3 hours and 15 minutes contain?", "Each hour adds 60 minutes. Add 15 to 180 to get 195."],
      [5, "customary-unit-rename", "times-as-many-comparison", "A board is 4 times as long as a 2 ft board. Show two ways to get inches.", "8 feet gives 96 inches. Equivalently, four groups of 24 inches total 96.", "Use a comparison diagram to show how many groups."],
      [7, "customary-unit-rename", "conversion-table-slots", "How many cups are in 2 quarts and 1 pint?", "Each quart holds 4 cups. Eight cups plus two more makes ten.", "Have students draw a diagram for the mixed measurements."],
      [8, "customary-unit-rename", "multiply-facts", "How many ounces are in 3 lb 5 oz?", "At 16 oz per pound, three pounds make 48 oz. Add 5 oz for 53 oz.", "Ask students to combine whole pounds and extra ounces."],
      [9, "elapsed-time-intervals", "rename-time-units", "A walk begins at 9:45 a.m. and ends at 11:10 a.m. How many minutes pass?", "15 minutes to 10, then 60 to 11 and another 10. That is 85 minutes."],
      [11, "customary-mixed-units", "conversion-table-slots", "Two ropes measure 3 ft 8 in and 2 ft 7 in. How many inches in all?", "Combine 5 feet and 15 inches. That gives 60 + 15 = 75 inches.", "Have students choose an operation before converting."],
      [13, "measurement-line-fraction-story", "fraction-of-set", "Express 2 and 1/2 feet in inches.", "Two feet give 24 inches. Half a foot adds 6, for 30 inches.", "Use a fraction of a foot or yard in the class example."],
      [14, "measurement-line-fraction-story", "customary-unit-rename", "Cut 7 inches off 1 and 1/2 feet. What remains?", "Start with 18 inches. Subtract 7 to leave 11 inches.", "Write a story that combines a fractional measure and a conversion."],
      [16, "composite-rectangle-measure", "rectangle-area", "Cut a 2 by 3 rectangle from a corner of a 6 by 5 rectangle. What area remains?", "Subtract the removed 6 square units from 30 to leave 24 square units.", "Use the same decomposition to cut and rearrange paper shapes."],
      [17, "multiply-two-digit", "multiply-by-tens", "Find 18 × 25 using a nearby multiple of ten.", "20 × 25 gives 500. Remove two groups of 25 to get 450.", "Compare two different ways to calculate the product."],
      [18, "quadrilateral-attributes", "line-relationship", "Use the words parallel and perpendicular to describe a rectangle.", "Opposite sides run parallel. Adjacent sides meet perpendicularly.", "Use the vocabulary in a class sorting or drawing activity."],
    ],
  },
];
// prettier-ignore
const fifth: Module[] = [
  {
    title: "Decimal place value and operations",
    groups: [
      [2, "digit-value-blanks", "digit-value-ratio", "Compare the value of the 6 in 0.06 and 0.006.", "Six hundredths is ten times six thousandths. The digit moved one place.", "Give a second example with a shift in the opposite direction."],
      [3, "multiply-power-of-ten", "decimal-digit-value", "Explain 0.038 × 10³ in place-value language.", "Each thousandth becomes one whole. The product is 38.", "Write the factor of ten in exponent form."],
      [4, "meters-to-kilometers-blanks", "divide-power-of-ten", "How many kilometers make 380 m? Name the power of ten that connects the units.", "1 km = 10³ m. Divide 380 by 1,000 to get 0.38 km.", "Repeat the place-value reasoning with a different metric measure."],
      [5, "expanded-decimal-slots", "decimal-digit-value", "Write 8.052 as a sum of place values. Which place is empty?", "8 + 0.05 + 0.002. The tenths place has zero."],
      [6, "compare-decimals-thousandths", "tenths-as-hundredths", "Which is larger, 0.709 or 0.71? Explain in thousandths.", "710 thousandths exceeds 709 thousandths, so 0.71 is larger."],
      [8, "round-decimal", "decimal-line-point", "Find the nearest tenth to 3.746. Which midpoint decides?", "The midpoint of 3.7 and 3.8 is 3.75. The number falls below it, so use 3.7.", "Show the midpoint on a vertical number line."],
      [9, "decimal-addition", "decimal-place-value-hundredths", "Why is 1.26 + 0.9 greater than 2?", "126 hundredths plus 90 hundredths makes 216 hundredths, or 2.16."],
      [10, "decimal-sum-difference", "tenths-as-hundredths", "Take 0.58 from 1.2. Show the subtraction in hundredths.", "120 hundredths minus 58 hundredths gives 62 hundredths, or 0.62."],
      [12, "decimal-multiplication", "multiply-by-one-digit", "Estimate 6 × 0.48 and then find the product.", "Six halves give about 3. Six groups of 48 hundredths give 2.88.", "Have students estimate before multiplying."],
      [13, "decimal-area-model", "divide-facts", "Share 2.4 m equally among three people. How long is each part?", "Share 24 tenths to give each person 8 tenths, or 0.8 m.", "Represent the equal shares in tenths."],
      [15, "decimal-model-written-method", "divide-by-one-digit", "Four equal pieces total 1.8 m. Why express the length in hundredths?", "18 tenths leave a remainder when divided by 4. Share 180 hundredths to get 0.45 m each.", "Have students show how a remainder can be renamed in a smaller unit."],
      [16, "budget-category-balance", "decimal-addition", "Three notebooks cost $1.45 each. What remains from $5?", "The notebooks cost $4.35 together. Subtract from $5 to get $0.65.", "Use the budget as one example of a decimal word problem."],
    ],
  },
  {
    title: "Multiplying and dividing larger numbers",
    groups: [
      [1, "multiply-multidigit", "multiply-by-tens", "Use 312 × 4 to find 312 × 40.", "312 × 4 gives 1,248. Ten times that product is 12,480.", "Ask how a factor of ten changes the product."],
      [2, "compatible-number-estimate", "round-large", "Estimate 391 × 62 with one multiplication fact.", "400 × 60 gives about 24,000, using 4 × 6."],
      [3, "fl-expression-description-match", "operation-sentence-choice", "Write twice the sum of 7 and 8. How is it different from twice 7 plus 8?", "2 × (7 + 8) gives 30. Without grouping the sum, 2 × 7 + 8 gives 22."],
      [4, "equal-expression-select", "associative-compute", "Rename 25 × 36 to make a hundred first.", "Use 36 = 4 × 9. Then 25 × 4 × 9 gives 900."],
      [7, "standard-algorithm-rows", "area-model-product", "In 234 × 32, connect the two rows of the product to rectangles.", "Split the width into 30 and 2. The areas 7,020 and 468 combine to make 7,488.", "Connect each written row to part of an area model."],
      [8, "multiply-multidigit", "multiply-two-digit", "Estimate and calculate 198 × 35.", "200 × 35 gives 7,000. Remove 2 × 35 for an exact product of 6,930.", "Estimate before computing, then compare."],
      [9, "staar-multistep-stories", "multiply-multidigit", "A printer fills 24 boxes of 125 cards and ships 450 cards. How many remain?", "24 × 125 makes 3,000 cards. Subtract 450 to get 2,550.", "Write a sentence that interprets the final quantity."],
      [12, "decimal-multiplication", "multiply-power-of-ten", "Use 16 × 125 to find 16 × 1.25. Explain where the decimal goes.", "2,000 hundredths makes 20. The factor 1.25 counts hundredths.", "Explain where the decimal belongs using place-value units."],
      [13, "metric-length-rename", "multiply-by-tens", "How many centimeters are in 25 m?", "Multiply the meter count by 100 for 2,500 cm.", "Repeat with another metric unit."],
      [14, "meters-to-kilometers-blanks", "decimal-multiplication", "Explain how to express 2.75 km in meters.", "Multiply 2.75 by 1,000. The length is 2,750 m.", "Convert in both directions and explain the factor of 1,000."],
      [15, "mixed-unit-border", "conversion-table-slots", "A rectangle measures 1.5 m by 70 cm. Find its perimeter in centimeters.", "Two sides of 150 cm plus two of 70 cm give 440 cm.", "Choose common units before solving the perimeter problem."],
      [16, "divide-power-of-ten", "digit-place-names", "Write 7,200 ÷ 100 without long division. What changes about the 7?", "Seven thousands become seven tens. The quotient is 72.", "Also try a multiple of a power of ten."],
      [18, "first-chunk-choice", "divide-facts", "Estimate 1,782 ÷ 29 using a pair of nearby numbers.", "1,800 ÷ 30 gives 60. The product 29 × 60 is close to 1,782.", "Estimate with compatible numbers before choosing the first chunk."],
      [21, "chunk-model", "related-division-sentence", "How many groups of 24 fit in 168? Check with multiplication.", "Seven groups fit exactly because 7 × 24 = 168.", "Record the same division using the written algorithm."],
      [23, "divide-by-two-digit", "divide-by-one-digit", "Explain how to split 2,688 ÷ 24 into easier parts.", "Divide 2,400 and 288 by 24. The partial quotients 100 and 12 total 112."],
      [24, "divide-power-of-ten", "decimal-digit-value", "Share 36.4 equally among 20 groups.", "First halve 36.4 to get 18.2. Divide by ten to get 1.82.", "Divide by the single-digit factor as well as by the power of ten."],
      [27, "divide-by-two-digit", "divide-power-of-ten", "A 42.84 m roll is cut into 21 equal lengths. Find each length.", "Divide 4,284 cm by 21 to get 204 cm. That is 2.04 m.", "Use whole-number division first. Students must then place the decimal and check the estimate."],
      [29, "quotient-remainder-blanks", "share-or-group", "A shipment has 1,050 books. How many full cartons of 24 and how many loose books?", "43 full cartons hold 1,032 books. The other 18 do not fill a carton.", "Have students explain what the quotient and remainder mean in the story."],
    ],
  },
  {
    title: "Adding and subtracting fractions",
    groups: [
      [1, "equivalent-fractions-number-line", "fraction-line-position", "How can 3/4 and 9/12 mark one point?", "Divide each fourth into three parts. Three fourths span nine twelfths.", "Use an area model to show why the two labels name the same amount."],
      [2, "fraction-decompositions-select", "fraction-unit-count", "Write 3/4 as a sum of eighths in two ways.", "4/8 + 2/8 and 3/8 + 3/8 both cover 6/8, or 3/4.", "Write the same amount using more than one unit size."],
      [3, "add-fractions", "equivalent-numerator", "How much ribbon is 1/3 m plus 1/4 m? Draw one meter in equal parts.", "Twelfths fit both lengths. Four twelfths plus three twelfths makes 7/12 m."],
      [4, "add-fractions", "improper-whole-part", "Show why 5/6 + 3/4 lies between 1 and 2.", "10/12 + 9/12 = 19/12. Remove one whole to leave 7/12.", "Regroup a sum greater than one into wholes and a fraction."],
      [5, "unlike-fraction-difference", "equivalent-numerator", "Can you take 1/4 from 2/3 using only twelfths?", "Start with eight twelfths and remove three. Five twelfths remain."],
      [6, "unlike-fraction-difference", "mixed-to-improper-numerator", "Take 2/3 from 1 and 1/4. Which unit will work?", "Write the starting amount as 15/12. Removing 8/12 leaves 7/12.", "Rename the mixed number before subtracting."],
      [7, "fraction-total-minus-parts", "like-fraction-sum-story", "A full carton holds 1 L. Pour out 1/3 L and then 1/6 L. How much remains?", "The pours total 3/6 L. Half a liter remains.", "Ask students to draw and label a tape diagram for the unknown."],
      [8, "mixed-fraction-difference", "fraction-whole-as-parts", "From 3 on a number line, step left 3/8. Where do you land?", "Count back from 2 and 8/8. The landing point is 2 and 5/8.", "Step back on the number line and mark the remaining part of a whole."],
      [9, "add-fractions", "equivalent-denominator", "Find 3/8 + 5/12 with the smallest shared denominator.", "24 is the first shared multiple. Add 9/24 and 10/24 for 19/24."],
      [10, "add-fractions", "mixed-fraction-sum", "Add 1 and 1/2 to 1 and 2/3. Is the sum over 3?", "The whole parts give 2. The fractions total 7/6, so the sum is 3 and 1/6.", "Combine whole and fractional parts, then regroup the extra whole."],
      [11, "unlike-fraction-difference", "like-fraction-difference", "Find 7/10 − 1/4. How can you check with addition?", "14/20 − 5/20 = 9/20. Adding 5/20 back gives 14/20."],
      [12, "unlike-fraction-difference", "mixed-fraction-difference", "Subtract 1 and 1/2 from 3 and 1/3. Show the regrouping.", "Rename the first amount as 2 and 8/6. Subtract 1 and 3/6 for 1 and 5/6.", "Have students show a regrouping across a whole before subtracting."],
      [13, "benchmark-fraction-estimate", "compare-like-numerators", "Could 9/10 + 7/8 equal 8/9? Estimate before calculating.", "Each addend exceeds one half, so the sum exceeds 1. The proposed sum is below 1."],
      [14, "fraction-term-chain", "add-fractions", "Which two addends would you combine first in 5/8 + 1/6 + 3/8?", "The eighths make a whole. Add the sixth to get 1 and 1/6."],
      [15, "fraction-total-minus-parts", "benchmark-fraction-estimate", "From 2 m of rope cut 7/8 m and 5/6 m. Is more than half a meter left?", "Both cuts exceed 3/4 m. Together they use 41/24 m, leaving just 7/24 m.", "Estimate the remaining length before computing."],
      [16, "like-fraction-missing-part", "fraction-whole-as-parts", "Two parts of a whole are 1/3 and 1/4. What is the third part?", "The known parts make 7/12. Subtract from 12/12 to find 5/12.", "Students must create a common unit before finding the missing part."],
    ],
  },
  {
    title: "Fractions as factors and divisors",
    groups: [
      [1, "measure-fraction-plot", "fractional-ruler-length", "Plot lengths of 1/2, 3/4, 1/2 and 7/8 inch. How far apart are the extremes?", "The shortest is 4/8 inch. The longest is 3/8 inch longer.", "Collect actual measurements and draw the line plot."],
      [4, "fraction-division-expression", "share-or-group", "Draw 3 sandwiches shared evenly by 5 people. How does the picture show 3 ÷ 5?", "Each sandwich gives each person one fifth. Each person receives 3/5 of a sandwich.", "Draw equal shares and label the amount per person."],
      [5, "whole-sharing-fraction", "fraction-division-expression", "How much juice does each of 4 students get from 7 L shared equally?", "Give each 1 L, then share 3 L. Each receives 7/4 L.", "Ask students to write a story where the quotient represents a share."],
      [6, "fraction-of-set", "divide-facts", "Show why finding 1/3 of 18 and sharing 18 three ways give the same answer.", "Divide the set into three equal parts. Each part contains six items."],
      [8, "fraction-of-quantity", "fraction-of-set", "How can 3/5 of 20 equal 20 copies of 3/5?", "Three groups of 4 give 12. Twenty groups of three fifths give 60/5, also 12.", "Compare taking a fraction of a set with making copies of a fraction."],
      [9, "fraction-of-quantity", "conversion-table-slots", "Find 3/4 of an hour in minutes.", "A fourth of 60 minutes is 15 minutes. Three fourths is 45 minutes.", "Convert the whole measure to smaller units first."],
      [10, "operation-order", "expression-after-first-step", "Compare 12 ÷ (2 + 4) with 12 ÷ 2 + 4.", "The first divides by 6 to get 2. The second adds 4 after dividing to get 10.", "Have students describe each expression in words."],
      [12, "share-remainder-fractions", "add-fractions", "A runner finishes 1/3 of a 12 km route, then half of what is left. How far remains?", "The first stage covers 4 km. Half of the remaining 8 km leaves 4 km.", "Draw a second bar for the amount that remains."],
      [15, "multiply-fractions", "fraction-model", "Shade 2/3 of 3/4 of a rectangle. How much of the whole is shaded?", "A grid of 12 equal parts has 6 shaded. The product is 1/2.", "Use a rectangular area model to show both factors."],
      [16, "multiply-fractions", "fraction-of-quantity", "A bottle is 3/5 full. Pour out half of the contents. What fraction of the bottle did you pour?", "Half of three fifths gives 3/10 of the full bottle.", "Write a story and identify the whole before multiplying."],
      [18, "decimal-multiplication", "tenths-as-hundredths", "Explain 0.3 × 0.4 using fractions.", "Three tenths of four tenths is twelve hundredths, or 0.12.", "Write the factors as fractions and explain the new unit."],
      [20, "customary-mixed-units", "customary-unit-rename", "How many inches are in 3 yards and 2 feet?", "Three yards and two feet total eleven feet. Multiply by 12 to get 132 inches.", "Include fractional units when converting a mixed measure."],
      [21, "scaling-direction-choice", "equivalent-numerator", "Why do 0.6 × 1 and 0.6 × 5/5 give the same result?", "Both multipliers equal one, so both products equal 0.6.", "Show how multiplying by one renames a fraction."],
      [23, "mcas-product-factor-size", "compare-fractions", "Compare 35 × 9/8 with 35 without multiplying.", "Nine eighths exceeds one. The product must exceed 35."],
      [24, "fraction-of-quantity", "decimal-multiplication", "A $20 book costs 3/4 of its original price. Check using decimals.", "Three fourths of $20 is $15. Multiplying $20 by 0.75 confirms it.", "Solve again with decimals and compare the answers."],
      [25, "whole-unit-groups", "fraction-whole-as-parts", "How many 1/3 L cups fill a 4 L jug?", "Each liter fills three cups. Four liters fill twelve."],
      [26, "unit-fraction-share", "unit-piece-size", "Divide 1/3 L equally among four cups. How much per cup?", "Split each third into four to make twelfths. Each cup receives 1/12 L."],
      [28, "unit-fraction-division-slots", "fraction-division-expression", "Tell different stories for 2 ÷ 1/4 and 1/4 ÷ 2.", "Two liters fill eight quarter-liter cups. Sharing a quarter liter between two gives each 1/8 L.", "Write a story to distinguish the two orders of division."],
      [29, "fl-decimal-by-tenth-hundredth", "whole-unit-groups", "How many 0.01 m pieces make 3 m?", "There are 100 hundredths in each meter, so 300 pieces."],
      [31, "decimal-area-model", "multiply-power-of-ten", "How many 0.6 m lengths fit in 4.2 m?", "Rename both lengths in tenths. 42 ÷ 6 = 7.", "Rename both measurements in the same unit before dividing."],
      [32, "operation-order", "whole-unit-groups", "Compare (3 + 2) ÷ 1/2 with 3 + 2 ÷ 1/2.", "The first counts halves in five, giving 10. The second adds 3 to the four halves in two, giving 7.", "Include division by a unit fraction inside an expression."],
      [33, "unit-fraction-division-slots", "share-or-group", "Invent a story for (6 ÷ 1/3) − 4.", "Six liters fill eighteen third-liter bottles. Give away four and fourteen remain.", "Ask students to write the expression that matches their own story."],
    ],
  },
  {
    title: "Volume, area and shape families",
    groups: [
      [2, "unit-cube-volume", "count-square-units", "How many unit cubes pack a box 4 units long, 3 wide and 2 high?", "Each layer holds 12. Two layers hold 24 cubes.", "Build a model and check that the cubes fill the entire space."],
      [3, "cube-layer-count", "tile-then-multiply", "A block contains 45 cubes in five identical layers. How many cubes per layer?", "Divide 45 by 5. Each layer holds 9 cubes.", "Build the layers and explain the number of cubes per layer."],
      [5, "pack-equals-product-work", "rectangle-area", "A tank is 6 cm by 5 cm by 3 cm inside. What volume fills it?", "Each 1 cm layer holds 30 cm³. Three layers hold 90 cm³.", "Compare a model built from cubes with a measured container."],
      [6, "composite-prism-volume", "prism-volume-edges", "Join a 3 by 4 by 2 block and a 3 by 2 by 1 block without overlap. What volume results?", "The separate volumes are 24 and 6 cubic units. Add to get 30 cubic units."],
      [7, "prism-missing-edge", "prism-volume-edges", "A 72 cm³ box has a base 6 cm by 3 cm. How high is it?", "Divide 72 by the base area of 18. The height is 4 cm.", "Use a container to connect volume with liquid capacity."],
      [9, "prism-volume-select", "cube-layer-count", "Design two boxes with volume 36 cubic units and different base areas.", "3 by 4 by 3 and 2 by 3 by 6 have base areas 12 and 6. Both hold 36 cubes.", "Have students design two different boxes with equal volume."],
      [10, "whole-times-fraction", "rectangle-area", "Find the area of a rectangle 4 m by 3/4 m. Show the unit strips.", "Each of four strips covers 3/4 m². Together they cover 3 m².", "Use the product to label the area in square units."],
      [12, "multiply-fractions", "equal-area-fraction", "Tile a rectangle 2/3 m by 3/4 m with parts of a square meter. What area do you get?", "A 3 by 4 grid splits a square meter into twelfths. Six twelfths give 1/2 m².", "Tile a rectangle with fractional units to explain the product."],
      [13, "multiply-fractions", "mixed-to-improper-numerator", "Use a rectangle to multiply 1 and 1/2 by 2 and 1/3.", "Split into areas 2, 1/3, 1 and 1/6. Their sum is 3 and 1/2.", "Partition the mixed-number sides and combine the partial areas."],
      [15, "multiply-fractions", "rectangle-area", "A mat measures 2 and 1/2 m by 3/5 m. How much floor does it cover?", "5/2 × 3/5 = 15/10. The area is 1 and 1/2 m².", "Use a floor plan and label the area in square units."],
      [16, "quadrilateral-attributes", "line-relationship", "Draw a trapezoid with exactly one parallel pair. Which sides could you extend until they meet?", "The two nonparallel sides meet when extended. The parallel bases never meet.", "Construct and label a figure from its defining properties."],
      [17, "quadrilateral-names", "line-pair-select", "What has to be true of opposite sides for a figure to be a parallelogram?", "In a quadrilateral, both pairs of opposite sides must be parallel.", "Draw a parallelogram and verify that both pairs of opposite sides are parallel."],
      [19, "inherited-property", "quadrilateral-attributes", "Can a rhombus have four right angles? If so, what else is it?", "Yes. Its equal sides and four right angles make it a square and a rectangle.", "Draw examples that distinguish kites, rhombuses and squares."],
      [21, "quadrilateral-hierarchy-multiselect", "quadrilateral-names", "Which names fit every square? Explain using side and angle properties.", "Every square is a rectangle and a rhombus. Both opposite pairs are parallel, so it is also a parallelogram.", "Ask students to draw a shape that satisfies a list of properties."],
    ],
  },
  {
    title: "Coordinates, patterns and applications",
    groups: [
      [1, "fraction-line-position", "unit-piece-size", "Mark 0 and 2 on a line with eight equal intervals between them. Where does 3/4 go?", "Each step is a quarter. Count three steps from 0 toward 2.", "Choose a scale and construct the number line before locating points."],
      [2, "coordinate-terms-slots", "line-relationship", "Draw two perpendicular axes and label their intersection. What pair names that point?", "The origin is (0, 0). Neither coordinate measures any distance from it.", "Construct perpendicular axes and label the origin."],
      [4, "first-quadrant-locate", "coordinate-terms-slots", "Plot (2, 5) and (5, 2). How do the moves differ?", "Move right by the first coordinate and up by the second. The first point lies higher and farther left."],
      [6, "coordinate-move", "first-quadrant-coordinates", "Move from (3, 2) to (3, 8). Which coordinate stays fixed?", "The first coordinate stays 3. The move is vertical, six units up.", "Ask which coordinate stays fixed along each line."],
      [7, "graph-of-paired-values", "first-quadrant-locate", "Plot (1, 3), (2, 5), (3, 7). Predict the next point using the same steps.", "Each step moves one right and two up. The next point is (4, 9).", "Draw the line and explain how the plotted pairs change."],
      [8, "rule-table-fill-slots", "first-quadrant-locate", "For each input add 4. Plot the pairs for inputs 0, 1 and 2.", "The pairs are (0, 4), (1, 5) and (2, 6). Each step rises one unit.", "Plot the table values on a grid."],
      [10, "pattern-pair-relationship", "rule-pattern-term", "Start two patterns at 0. Add 2 in one and 6 in the other. Plot matching terms.", "(0, 0), (2, 6), (4, 12). The second coordinate is triple the first.", "Draw both patterns and compare their rates of change."],
      [12, "table-rule-sentence", "pattern-rule-choice", "Find a rule for (1, 5), (2, 8), (3, 11) and predict the value at 5.", "Multiply the first number by three and add two. That rule gives 17 at 5.", "Have students plot the pattern and describe the rule."],
      [14, "coordinate-move", "line-relationship", "Draw a segment from (1, 2) to (6, 2). Shift both ends up 3 units. Why are the segments parallel?", "The new endpoints are (1, 5) and (6, 5). Both segments are horizontal at different heights.", "Join the points to build parallel segments and explain the shift."],
      [16, "first-quadrant-locate", "line-pair-select", "Make a right angle at (4, 3) using two other grid points.", "For example, connect to (1, 3) and (4, 6). A horizontal segment meets a vertical one.", "Draw a perpendicular pair of segments through a chosen point."],
      [18, "symmetry-line-check", "first-quadrant-coordinates", "Reflect (2, 5) across the vertical line through x = 4. How far does the point move?", "The image is (6, 5). Two units to the line and two beyond makes four units.", "Construct the reflection and verify equal distances on both sides."],
      [19, "line-graph-reader", "first-quadrant-coordinates", "A graph marks 8 cm at week 2 and 14 cm at week 5. What growth can we conclude?", "The total increase is 6 cm over three weeks. The points alone do not show equal growth each week.", "Draw a graph before interpreting how the quantity changes."],
      [20, "coordinate-context-points", "first-quadrant-locate", "A graph pairs hours with kilometers traveled. Explain (2, 9) in words.", "After two hours the distance traveled is nine kilometers."],
      [23, "fraction-total-minus-parts", "add-fractions", "A team uses 2/5 of a roll, then 1/4 of the original roll. How much remains? Solve two ways.", "The parts total 13/20. Subtracting them in turn from 20/20 also leaves 7/20.", "Use this as one example. Have students compare and defend two solutions."],
      [25, "staar-multistep-stories", "story-expression-select", "A trip has 81 students and 7 adults. A van seats 9. Is dividing 81 by 9 enough?", "Count everyone first. Nine vans leave seven people without seats, so take ten.", "Ask students to present a second strategy and critique a peer solution."],
      [26, "fl-expression-description-match", "operation-sentence-choice", "Write an expression for four times the difference between 18 and 3.", "4 × (18 − 3) gives 60. The parentheses keep the difference together."],
      [27, "fraction-total-minus-parts", "add-fractions", "What part of an hour remains after 1/3 hour and another 1/4 hour? Give minutes.", "20 minutes plus 15 minutes leaves 25 minutes, or 5/12 of an hour.", "Translate a fractional story into an expression, then reverse the process."],
      [28, "equal-expression-select", "operation-order", "Explain why 6 × 19 and 6 × 20 − 6 are equal.", "Remove one group of six from twenty groups. Nineteen groups remain.", "Use equivalent expressions as one part of a broader fluency review."],
      [30, "hierarchy-statement", "quadrilateral-attributes", "Is every rectangle a square? Give a counterexample if you can.", "A rectangle 3 by 5 has four right angles but unequal adjacent sides.", "Extend the shape hierarchy with a drawing and a vocabulary check."],
      [31, "pattern-term-unknown-rule", "rule-pattern-term", "Starting with 1 and 1, add the last two terms to make each new term. What is the seventh term?", "1, 1, 2, 3, 5, 8, 13. The last step adds 5 and 8.", "Build the sequence by summing each preceding pair."],
      [32, "pattern-pair-relationship", "rule-table-fill-slots", "Two savings accounts start at zero. Add $3 per week to one and $5 to the other. How fast does the gap grow?", "The gap increases by $2 each week, reaching $8 after four weeks.", "Plot the two savings plans and compare the amounts over time."],
      [34, "prism-volume-edges", "rectangle-area", "Design a box to hold 48 unit cubes in three equal layers. What could the dimensions be?", "Each layer needs 16 squares. A 4 by 4 base and a height of 3 works.", "Fold or construct a box and check its dimensions against the materials."],
    ],
  },
];

export const books = { 4: fourth, 5: fifth };
export type Grade = keyof typeof books;
export const lessonCount = (unit: Module) => unit.groups.at(-1)![0];

function activity(id: Practice) {
  const [title, skill] = index[id];
  return { id, title, skill };
}

/** Addresses name a lesson, never a person. A typo must not silently lead
 * teachers to a different mathematical task. */
export function lessonFor(key = "5-3-3") {
  const parts = /^([45])-([1-7])-([1-9]\d?)$/.exec(key);
  if (!parts) return null;
  const grade = Number(parts[1]) as Grade;
  const unit = Number(parts[2]);
  const lesson = Number(parts[3]);
  const book = books[grade][unit - 1];
  if (!book) return null;
  const at = book.groups.findIndex(([last]) => lesson <= last);
  if (at < 0) return null;
  const [last, target, review, question, explanation, teachingStep] =
    book.groups[at];
  return {
    grade,
    unit,
    lesson,
    book,
    first: (book.groups[at - 1]?.[0] ?? 0) + 1,
    last,
    target: activity(target),
    review: activity(review),
    question,
    explanation,
    teachingStep,
  };
}
