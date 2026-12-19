import index from "../pathways/lesson-index.json";

// AMP teaching suggestions, keyed to the 2015 Great Minds student workbooks.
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
];
// PDF page numbers count the cover. The shared problem set in grade 5,
// module 6 spans lessons 21–23. Some lessons have only a template or homework.
type Module = { title: string; pages: number[]; groups: Group[] };

// prettier-ignore
const fourth: Module[] = [
  {
    title: "Whole numbers and place value",
    pages: [2, 9, 16, 22, 26, 33, 39, 43, 47, 51, 55, 60, 67, 72, 76, 80, 87, 91, 95],
    groups: [
      [1, "times-as-many-comparison", "equal-tray-total", "A strip is 4 cm long. A second is 5 times as long. Draw both to scale.", "The longer strip needs five 4 cm parts, or 20 cm."],
      [2, "digit-value-ratio", "place-value-digit", "In 77,000, how many times as much is the first 7 worth as the second?", "70,000 is 10 times 7,000. The digits are alike but one place apart."],
      [3, "number-name-numeral", "digit-place-names", "Write six hundred two thousand, nine. Where do zeros belong?", "602,009. Write the thousands group first, then 009 for the last three places."],
      [4, "expanded-whole-slots", "multidigit-digit-value", "Build 304,080 using only its nonzero place values.", "300,000 + 4,000 + 80. The missing places need zero digits."],
      [5, "compare-multidigit", "compare-three-digit", "Which is larger, 305,999 or 306,010?", "306,010 has one more thousand. Hundreds, tens and ones cannot reverse that comparison."],
      [6, "place-shift-value", "digit-place-names", "Add 10,000 to 296,030. Which digits change?", "306,030. Ten ten-thousands regroup as one hundred-thousand."],
      [8, "round-large", "number-line-between-hundreds", "Place 16,480 between the nearest thousands. Which end is closer?", "16,000 is 480 away. The distance to 17,000 is 520."],
      [10, "round-large", "round-to-hundred", "Estimate 37,650 visitors to the nearest hundred and thousand. Why do the estimates differ?", "37,700 and 38,000. Each rounding place has its own midpoint."],
      [11, "add-multidigit", "add-three-digit", "A trail is 12,086 m long. A new section adds 4,917 m. What is its new length?", "17,003 m. Carry through the tens, hundreds and thousands."],
      [12, "estimate-reasonableness", "add-multidigit", "A library adds 3,980 and then 2,110 books to its 15,050. Estimate by rounding to thousands, then check the total.", "Expect about 15,000 + 4,000 + 2,000. The exact total is 21,140."],
      [15, "subtract-multidigit", "subtract-three-digit", "Explain how to take 3,078 from 12,000 when three places show zero.", "Regroup one thousand into 9 hundreds, 9 tens and 10 ones. The difference is 8,922."],
      [16, "staar-multistep-stories", "subtract-multidigit", "A tank starts with 12,000 L. It loses 1,975 L, then 2,040 L. About how much is left?", "About 8,000 L. Subtracting both losses gives 7,985 L."],
      [17, "strip-diagram-equation", "subtract-three-digit", "A town has 8,730 trees, 2,170 more than its neighbor. Show the missing part on a bar.", "The shorter bar is 8,730 − 2,170, or 6,560 trees."],
      [19, "strip-diagram-equation", "story-expression-select", "Invent a story for 8,000 − (1,250 + 3,500). Label a bar to match.", "One example starts with 8,000 tickets. Two groups buy 1,250 and 3,500, leaving 3,250."],
    ],
  },
  {
    title: "Metric measurement",
    pages: [2, 5, 9, 13, 17],
    groups: [
      [1, "metric-length-rename", "unit-relative-size", "How far is 3 km plus 85 m in meters?", "3 km gives 3,000 m. Add 85 m for 3,085 m."],
      [2, "mass-volume-story", "balance-mass", "A 2 kg bag loses 350 g. How many grams are left?", "Count from 2,000 g. Subtracting 350 g leaves 1,650 g."],
      [3, "mass-volume-story", "read-liquid-volume", "Combine 1 L 200 mL with 950 mL. How many milliliters is that?", "1,200 mL + 950 mL gives 2,150 mL."],
      [4, "conversion-table-slots", "multiply-by-tens", "Why do 4 km and 4 kg both convert to 4,000 smaller units?", "Each kilometer has 1,000 meters and each kilogram has 1,000 grams."],
      [5, "mixed-length-total", "metric-length-rename", "From 5 m of cord, cut 130 cm and then 85 cm. How much remains?", "Start with 500 cm. The cuts use 215 cm and leave 285 cm."],
    ],
  },
  {
    title: "Products, quotients and remainders",
    pages: [2, 8, 16, 20, 25, 31, 37, 42, 48, 54, 58, 64, 68, 72, 76, 80, 87, 93, 97, 101, 105, 111, 115, 119, 123, 127, 134, 140, 148, 156, 162, 166, 170, 174, 178, 182, 186, 190],
    groups: [
      [1, "rectangle-formula-select", "tile-then-multiply", "A garden is 7 m by 4 m. How much fencing and how much turf?", "Fencing follows the 22 m border. Turf covers 28 m²."],
      [3, "perimeter-area-chain", "rectangle-area", "A rug is 3 m wide and 5 m long. Only the length doubles. Do its area and perimeter both double?", "Area doubles from 15 to 30 m². Perimeter changes from 16 to 26 m."],
      [5, "multiply-by-tens", "multiply-facts", "If 6 × 7 = 42, how many hundreds are in 6 × 700?", "42 hundreds, or 4,200. The groups are hundreds instead of ones."],
      [6, "area-model-product", "multiply-by-tens", "Draw a rectangle 30 by 40. How many 10 by 10 squares fit?", "3 rows of 4 squares make 12 squares. Each covers 100 square units, for 1,200 square units in all."],
      [8, "multiply-by-one-digit", "facts-from-known", "Draw 3 groups of 24 as tens and ones. Which units regroup?", "6 tens and 12 ones make 7 tens and 2 ones, or 72."],
      [10, "multiply-by-one-digit", "tens-contribution", "Break 2,406 × 3 into place values. How does the zero affect the answer?", "6,000 + 1,200 + 0 + 18 gives 7,218. There is no tens product."],
      [11, "partial-products-by-place", "area-model-product", "Split 326 × 4 into rectangles and match each to a partial product.", "The areas are 1,200, 80 and 24. They total 1,304."],
      [13, "staar-multistep-stories", "comparison-amount", "One team collects 27 cans. Another collects 3 times as many. How many in all?", "The second team collects 81. Both teams together collect 108."],
      [14, "seats-needed", "divide-facts", "How many 6-seat tables seat 38 people?", "Six tables seat 36. Two people still need seats, so use seven tables."],
      [16, "division-remainder", "array-division-slots", "Draw 29 dots in groups of 4. Why can’t the remainder be 5?", "Seven groups leave 1. Five dots would make one more group of four."],
      [19, "quotient-remainder-one-digit", "related-division-sentence", "Explain 86 ÷ 4 using tens and ones. How can you check?", "Share 8 tens and then 6 ones. The check is 4 × 21 + 2 = 86."],
      [21, "division-area-model", "rectangle-missing-area-side", "Use 74 tiles to make a rectangle 6 tiles wide. What is the longest whole length?", "A 6 by 12 rectangle uses 72 tiles. Two tiles remain."],
      [22, "list-all-pairs", "factor-partner", "Build all rectangles with 18 square tiles. Is 18 prime?", "1 × 18, 2 × 9 and 3 × 6 show that 18 has more than two factors."],
      [23, "factor-pairs-select", "divide-facts", "Use 42 = 6 × 7 to explain why 3 divides 42.", "Replace 6 with 3 × 2. Then 42 = 3 × 14."],
      [24, "multiples-select", "multiply-facts", "Is 58 a multiple of 7? Give the neighbors that prove it.", "No. Consecutive multiples 56 and 63 surround 58."],
      [25, "prime-composite-sort", "list-all-pairs", "How can you show 49 is composite even though it is odd?", "The pair 7 × 7 shows a factor besides 1 and 49."],
      [26, "divide-by-one-digit", "divide-facts", "Explain 2,400 ÷ 6 using hundreds.", "24 hundreds shared six ways gives 4 hundreds, or 400."],
      [29, "divide-by-one-digit", "division-area-model", "Divide 1,236 into three equal groups. What happens to the thousand?", "Rename it as ten hundreds. Each group gets 4 hundreds, 1 ten and 2 ones."],
      [30, "divide-by-one-digit", "digit-place-names", "Why must there be a zero in the quotient 816 ÷ 4?", "Each share gets 2 hundreds, no full tens and 4 ones. The quotient is 204."],
      [32, "quotient-remainder-one-digit", "share-or-group", "Cut 94 cm of ribbon into 8 cm lengths. How many whole pieces and how much scrap?", "11 pieces use 88 cm, leaving 6 cm."],
      [33, "complete-division-model", "rectangle-missing-area-side", "Split 936 ÷ 3 into an area model and show the quotient.", "Use areas 900, 30 and 6. Add their widths, 300 + 10 + 2 = 312."],
      [35, "tens-contribution", "multiply-by-tens", "How is 30 × 24 related to 3 × 24?", "There are ten times as many groups. 72 becomes 720."],
      [36, "area-model-product", "multiply-by-one-digit", "Use four rectangles to find 23 × 14.", "200 + 80 + 30 + 12 gives 322 square units."],
      [38, "multiply-two-digit", "partial-products-by-place", "In 32 × 26, why is the second row of products 640?", "The 2 is worth 20, so the rows are 192 and 640. Their sum is 832."],
    ],
  },
  {
    title: "Angles and lines",
    pages: [2, 6, 13, 19, 25, 30, 37, 41, 46, 50, 54, 58, 64, 68, 72, 76],
    groups: [
      [1, "line-ray-segment", "angle-recognize", "Draw a ray and a segment with a common endpoint. How many endpoints does each have?", "The ray has one endpoint and extends in one direction. The segment has two endpoints."],
      [2, "angle-classify", "angle-recognize", "How does a 105° angle compare with a square corner?", "It is 15° wider than a right angle, so it is obtuse."],
      [4, "line-relationship", "angle-classify", "On a rectangle, identify a parallel pair and a perpendicular pair.", "Opposite sides are parallel. Neighboring sides meet at right angles."],
      [5, "turn-degrees", "angle-classify", "Why does a quarter turn measure 90°?", "A full turn is 360°. Four equal turns of 90° make 360°."],
      [7, "protractor-reading", "angle-benchmark-estimate", "A ray meets the 40° and 140° marks. The angle is acute. Which mark applies?", "Use 40°. Read from the zero on the starting ray’s side."],
      [8, "turn-degrees", "angle-benchmark-estimate", "A clock’s minute hand turns from 12 to 8 clockwise. Through how many degrees?", "Each of the 12 steps is 30°. Eight steps give 240°."],
      [9, "adjacent-angles", "angle-classify", "Fit a 60° block angle next to a 30° block angle. What do they make?", "The two adjacent angles make a 90° corner."],
      [11, "adjacent-angle-equation", "adjacent-angles", "A straight angle splits into 73° and a missing part. Write an equation.", "73° + x = 180°, so x = 107°."],
      [12, "symmetry-lines-select", "find-quadrilateral", "Which folds split a nonsquare rectangle into mirror halves?", "The folds joining midpoints of opposite sides work. A diagonal fails to match the unequal sides."],
      [14, "triangle-sides-angles-blanks", "classify-triangle-angles", "Can a triangle have two equal sides and one right angle? Draw one.", "Yes. Draw two equal perpendicular legs and connect their free ends."],
      [16, "quadrilateral-attributes", "line-relationship", "Draw a quadrilateral with exactly one pair of parallel sides and two right angles.", "A right trapezoid works. Make one leg perpendicular to the two parallel bases and the other slanted."],
    ],
  },
  {
    title: "Fractions and mixed numbers",
    pages: [2, 7, 11, 15, 21, 25, 31, 36, 40, 46, 52, 58, 63, 68, 76, 82, 87, 93, 97, 101, 105, 109, 113, 117, 121, 125, 129, 133, 137, 141, 147, 151, 155, 159, 163, 167, 171, 175, 179, 183, 187],
    groups: [
      [2, "fraction-decompositions-select", "fraction-unit-count", "Shade 4/7 of a strip and write the amount as a sum of unit fractions.", "The shaded pieces are 1/7 + 1/7 + 1/7 + 1/7 = 4/7. Each part is one seventh of the strip."],
      [3, "unit-fraction-multiple-blanks", "unit-piece-size", "Which multiplication describes five copies of 1/8?", "5 × 1/8 = 5/8. Each new copy adds one eighth."],
      [4, "equivalent-numerator", "fraction-model", "Split each third of a strip in half. How many sixths cover two thirds?", "Each third makes two sixths, so 2/3 = 4/6."],
      [6, "fraction-equivalence-choice", "fraction-model-choice", "Shade 3/4 of a rectangle. Slice every fourth in three. What changed?", "There are 9 shaded parts out of 12. The shaded area is unchanged."],
      [8, "equivalent-numerator", "multiply-facts", "Rewrite 3/5 in twentieths. Why multiply both numbers by 4?", "Each fifth becomes four twentieths. The same three fifths cover 12/20."],
      [10, "equivalent-denominator", "divide-facts", "How can you regroup 8/12 into thirds?", "Group every four twelfths together. Eight shaded twelfths form two thirds."],
      [11, "equivalent-fractions-number-line", "fraction-line-position", "Where do 2/3 and 6/9 land on the same number line?", "Both land at the same point. Each third spans three ninths."],
      [13, "compare-fractions-reason-blanks", "compare-like-denominators", "Which is greater, 4/9 or 5/8? Use one half.", "4/9 is below one half and 5/8 is above."],
      [15, "compare-unlike-fractions", "equivalent-numerator", "Compare 3/4 and 5/6 in twelfths.", "9/12 is less than 10/12, so 3/4 < 5/6."],
      [17, "like-fraction-missing-part", "fraction-whole-as-parts", "A full bar has 7 equal parts. Remove 3. What fraction remains?", "Start with 7/7 and remove 3/7 to leave 4/7."],
      [18, "fraction-decompositions-select", "like-fraction-difference", "Calculate 2/9 + 5/9 − 4/9 using a strip.", "Seven ninths minus four ninths leaves three ninths, or a third."],
      [19, "like-fraction-sum-story", "fraction-unit-count", "Two runs are 2/5 km and 4/5 km. Is their total over a kilometer?", "Yes, 6/5 km is one kilometer and another fifth."],
      [21, "equivalent-numerator", "fraction-model", "Combine 1/2 and 3/8 on a strip split into eighths.", "A half covers four eighths. Add three more to reach 7/8."],
      [22, "fraction-whole-as-parts", "unit-piece-size", "What is 2 − 2/5? Show the whole you split.", "Keep one whole and rename the other as 5/5. That leaves 1 and 3/5."],
      [23, "unit-fraction-multiple-blanks", "fraction-unit-count", "How many whole strips can seven one-fourth strips cover?", "7 × 1/4 covers one whole and another 3/4."],
      [25, "mixed-to-improper-numerator", "improper-whole-part", "Rename 2 and 3/5 in fifths. How do you check?", "Two wholes give ten fifths, so there are 13 fifths. Grouping by five recovers two wholes and three parts."],
      [27, "order-fractions-slots", "improper-whole-part", "Which is closer to 2, 7/4 or 5/3?", "7/4 is 1/4 short. The other is 1/3 short, so 7/4 is closer."],
      [28, "fraction-plot-difference", "fraction-line-plot", "Plot 1/4, 1/2, 1/2 and 3/4 m. How much more is the longest than the shortest?", "3/4 − 1/4 = 2/4, or half a meter."],
      [29, "fraction-benchmark-reasonable", "compare-like-denominators", "Is 7/8 + 5/6 closer to 1 or 2? Explain without adding first.", "Both terms exceed 3/4, so the sum exceeds 1 and 1/2 and is closer to 2."],
      [31, "mixed-fraction-sum", "fraction-whole-as-parts", "Add 2 and 3/5 to 1 and 4/5. Where does another whole come from?", "The fractions make 7/5. Regroup 5/5 as one whole for a total of 4 and 2/5."],
      [34, "mixed-fraction-difference", "like-fraction-difference", "Subtract 1 and 5/6 from 3 and 1/6. Show the regrouping.", "Rename 3 and 1/6 as 2 and 7/6. The difference is 1 and 2/6."],
      [36, "whole-times-fraction", "unit-fraction-multiple-blanks", "Show why four copies of 3/8 equal 12/8.", "Each group contains three eighths. Four groups contain twelve eighths."],
      [38, "whole-times-fraction", "mixed-to-improper-numerator", "Find 3 times 2 and 1/4 by splitting the mixed number.", "Three twos give 6 and three fourths give 3/4. The product is 6 and 3/4."],
      [40, "whole-times-fraction", "times-as-many-comparison", "Each of six seedlings grew 3/4 cm. Find their combined growth.", "Six groups of three fourths make 18/4 cm, or 4 and 1/2 cm."],
      [41, "fraction-decompositions-select", "like-fraction-missing-part", "Pair the fifths between 0 and 1 to find 1/5 + 2/5 + 3/5 + 4/5.", "The outer pair makes 1. The inner pair makes 1. The total is 2."],
    ],
  },
  {
    title: "Tenths and hundredths",
    pages: [2, 6, 11, 16, 21, 26, 32, 37, 42, 48, 53, 57, 62, 66, 70, 74],
    groups: [
      [2, "decimal-mixed-number-blanks", "fraction-whole-as-parts", "A strip measures 13 tenths of a meter. Write its length as a decimal.", "Ten tenths make a whole meter. Three more tenths give 1.3 m."],
      [3, "decimal-line-point", "digit-place-names", "Mark 32.6 on a line between 32 and 33. What does each digit count?", "Three tens and two ones reach 32. Move six tenths farther."],
      [4, "decimal-grid-read", "equal-area-fraction", "Shade 23 squares on a grid of 100. How much of the grid is shaded?", "Each square is one hundredth. The shaded part is 0.23."],
      [5, "tenths-as-hundredths", "equivalent-numerator", "Explain why 0.7 and 0.70 cover the same area.", "Each tenth spans ten hundredths. Seven tenths span seventy hundredths."],
      [6, "decimal-fraction-locate", "decimal-grid-read", "Place 2 and 35/100 on a number line. Which tenths surround it?", "2.35 lies halfway between 2.3 and 2.4."],
      [8, "decimal-place-value-hundredths", "decimal-model-choose", "Write 306.04 as a sum of nonzero place values.", "300 + 6 + 0.04. The tenths and tens places both hold zeros."],
      [10, "compare-decimals-hundredths", "tenths-as-hundredths", "Which length is greater, 0.8 m or 0.76 m?", "Compare 80 cm with 76 cm. The first is longer by 4 cm."],
      [11, "staar-order-decimals", "compare-decimals-hundredths", "Order 3.2, 3 and 9/100, and 3.12 from least to greatest.", "Write hundredths to see 3.09 < 3.12 < 3.20."],
      [13, "decimal-sum-difference", "tenths-as-hundredths", "Why is 0.6 + 0.07 equal to 0.67?", "The addends count 60 hundredths and 7 hundredths."],
      [14, "decimal-sum-difference", "decimal-grid-read", "A path runs 0.82 km and then 0.4 km. Is it longer than a kilometer?", "82 hundredths and 40 hundredths total 122 hundredths, or 1.22 km."],
      [15, "money-model-decimal", "decimal-place-value-hundredths", "Write two dollars and five cents as a decimal amount.", "Five cents is five hundredths of a dollar. Write $2.05."],
      [16, "money-decimal-story", "money-model-decimal", "You spend $3.65 from $5. What change should you get?", "35 cents takes you to $4, then one dollar reaches $5. The change is $1.35."],
    ],
  },
  {
    title: "Conversion and measurement problems",
    pages: [3, 8, 13, 17, 21, 25, 29, 33, 37, 41, 45, 49, 53, 57, 61, 66, 72, 76],
    groups: [
      [2, "conversion-table-slots", "unit-relative-size", "If a yard is 3 feet, build a table for 2, 4 and 6 yards.", "Multiply each yard count by 3 to get 6, 12 and 18 feet."],
      [3, "rename-time-units", "multiply-by-tens", "How many minutes do 3 hours and 15 minutes contain?", "Each hour adds 60 minutes. Add 15 to 180 to get 195."],
      [5, "customary-unit-rename", "times-as-many-comparison", "A board is 4 times as long as a 2 ft board. Show two ways to get inches.", "8 feet gives 96 inches. Equivalently, four groups of 24 inches total 96."],
      [7, "customary-unit-rename", "conversion-table-slots", "How many cups are in 2 quarts and 1 pint?", "Each quart holds 4 cups. Eight cups plus two more makes ten."],
      [8, "customary-unit-rename", "multiply-facts", "How many ounces are in 3 lb 5 oz?", "At 16 oz per pound, three pounds make 48 oz. Add 5 oz for 53 oz."],
      [9, "elapsed-time-intervals", "rename-time-units", "A walk begins at 9:45 a.m. and ends at 11:10 a.m. How many minutes pass?", "15 minutes to 10, then 60 to 11 and another 10. That is 85 minutes."],
      [11, "customary-mixed-units", "conversion-table-slots", "Two ropes measure 3 ft 8 in and 2 ft 7 in. How many inches in all?", "Combine 5 feet and 15 inches. That gives 60 + 15 = 75 inches."],
      [13, "measurement-line-fraction-story", "fraction-of-set", "Express 2 and 1/2 feet in inches.", "Two feet give 24 inches. Half a foot adds 6, for 30 inches."],
      [14, "measurement-line-fraction-story", "customary-unit-rename", "Cut 7 inches off 1 and 1/2 feet. What remains?", "Start with 18 inches. Subtract 7 to leave 11 inches."],
      [16, "composite-rectangle-measure", "rectangle-area", "Cut a 2 by 3 rectangle from a corner of a 6 by 5 rectangle. What area remains?", "Subtract the removed 6 square units from 30 to leave 24 square units."],
      [17, "multiply-two-digit", "multiply-by-tens", "Find 18 × 25 using a nearby multiple of ten.", "20 × 25 gives 500. Remove two groups of 25 to get 450."],
      [18, "quadrilateral-attributes", "line-relationship", "Use the words parallel and perpendicular to describe a rectangle.", "Opposite sides run parallel. Adjacent sides meet perpendicularly."],
    ],
  },
];
// prettier-ignore
const fifth: Module[] = [
  {
    title: "Decimal place value and operations",
    pages: [2, 9, 13, 18, 22, 27, 32, 37, 41, 45, 49, 53, 57, 63, 67, 71],
    groups: [
      [2, "digit-value-blanks", "digit-value-ratio", "Compare the value of the 6 in 0.06 and 0.006.", "Six hundredths is ten times six thousandths. The digit moved one place."],
      [3, "multiply-power-of-ten", "decimal-digit-value", "Explain 0.038 × 10³ in place-value language.", "Each thousandth becomes one whole. The product is 38."],
      [4, "meters-to-kilometers-blanks", "divide-power-of-ten", "How many kilometers make 380 m? Name the power of ten that connects the units.", "1 km = 10³ m. Divide 380 by 1,000 to get 0.38 km."],
      [5, "expanded-decimal-slots", "decimal-digit-value", "Write 8.052 as a sum of place values. Which place is empty?", "8 + 0.05 + 0.002. The tenths place has zero."],
      [6, "compare-decimals-thousandths", "tenths-as-hundredths", "Which is larger, 0.709 or 0.71? Explain in thousandths.", "710 thousandths exceeds 709 thousandths, so 0.71 is larger."],
      [8, "round-decimal", "decimal-line-point", "Find the nearest tenth to 3.746. Which midpoint decides?", "The midpoint of 3.7 and 3.8 is 3.75. The number falls below it, so use 3.7."],
      [9, "decimal-addition", "decimal-place-value-hundredths", "Why is 1.26 + 0.9 greater than 2?", "126 hundredths plus 90 hundredths makes 216 hundredths, or 2.16."],
      [10, "decimal-sum-difference", "tenths-as-hundredths", "Take 0.58 from 1.2. Show the subtraction in hundredths.", "120 hundredths minus 58 hundredths gives 62 hundredths, or 0.62."],
      [12, "decimal-multiplication", "multiply-by-one-digit", "Estimate 6 × 0.48 and then find the product.", "Six halves give about 3. Six groups of 48 hundredths give 2.88."],
      [13, "decimal-area-model", "divide-facts", "Share 2.4 m equally among three people. How long is each part?", "Share 24 tenths to give each person 8 tenths, or 0.8 m."],
      [15, "decimal-model-written-method", "divide-by-one-digit", "Four equal pieces total 1.8 m. Why express the length in hundredths?", "18 tenths leave a remainder when divided by 4. Share 180 hundredths to get 0.45 m each."],
      [16, "budget-category-balance", "decimal-addition", "Three notebooks cost $1.45 each. What remains from $5?", "The notebooks cost $4.35 together. Subtract from $5 to get $0.65."],
    ],
  },
  {
    title: "Multiplying and dividing larger numbers",
    pages: [2, 8, 12, 18, 24, 28, 34, 40, 45, 51, 55, 61, 67, 72, 76, 80, 87, 91, 95, 99, 104, 110, 116, 120, 126, 130, 136, 141, 146],
    groups: [
      [1, "multiply-multidigit", "multiply-by-tens", "Use 312 × 4 to find 312 × 40.", "312 × 4 gives 1,248. Ten times that product is 12,480."],
      [2, "compatible-number-estimate", "round-large", "Estimate 391 × 62 with one multiplication fact.", "400 × 60 gives about 24,000, using 4 × 6."],
      [3, "fl-expression-description-match", "operation-sentence-choice", "Write twice the sum of 7 and 8. How is it different from twice 7 plus 8?", "2 × (7 + 8) gives 30. Without grouping the sum, 2 × 7 + 8 gives 22."],
      [4, "equal-expression-select", "associative-compute", "Rename 25 × 36 to make a hundred first.", "Use 36 = 4 × 9. Then 25 × 4 × 9 gives 900."],
      [7, "standard-algorithm-rows", "area-model-product", "In 234 × 32, connect the two rows of the product to rectangles.", "Split the width into 30 and 2. The areas 7,020 and 468 combine to make 7,488."],
      [8, "multiply-multidigit", "multiply-two-digit", "Estimate and calculate 198 × 35.", "200 × 35 gives 7,000. Remove 2 × 35 for an exact product of 6,930."],
      [9, "staar-multistep-stories", "multiply-multidigit", "A printer fills 24 boxes of 125 cards and ships 450 cards. How many remain?", "24 × 125 makes 3,000 cards. Subtract 450 to get 2,550."],
      [12, "decimal-multiplication", "multiply-power-of-ten", "Use 16 × 125 to find 16 × 1.25. Explain where the decimal goes.", "2,000 hundredths makes 20. The factor 1.25 counts hundredths."],
      [13, "metric-length-rename", "multiply-by-tens", "How many centimeters are in 25 m?", "Multiply the meter count by 100 for 2,500 cm."],
      [14, "meters-to-kilometers-blanks", "decimal-multiplication", "Explain how to express 2.75 km in meters.", "Multiply 2.75 by 1,000. The length is 2,750 m."],
      [15, "mixed-unit-border", "conversion-table-slots", "A rectangle measures 1.5 m by 70 cm. Find its perimeter in centimeters.", "Two sides of 150 cm plus two of 70 cm give 440 cm."],
      [16, "divide-power-of-ten", "digit-place-names", "Write 7,200 ÷ 100 without long division. What changes about the 7?", "Seven thousands become seven tens. The quotient is 72."],
      [18, "first-chunk-choice", "divide-facts", "Estimate 1,782 ÷ 29 using a pair of nearby numbers.", "1,800 ÷ 30 gives 60. The product 29 × 60 is close to 1,782."],
      [21, "chunk-model", "related-division-sentence", "How many groups of 24 fit in 168? Check with multiplication.", "Seven groups fit exactly because 7 × 24 = 168."],
      [23, "divide-by-two-digit", "divide-by-one-digit", "Explain how to split 2,688 ÷ 24 into easier parts.", "Divide 2,400 and 288 by 24. The partial quotients 100 and 12 total 112."],
      [24, "divide-power-of-ten", "decimal-digit-value", "Share 36.4 equally among 20 groups.", "First halve 36.4 to get 18.2. Divide by ten to get 1.82."],
      [27, "divide-by-two-digit", "divide-power-of-ten", "A 42.84 m roll is cut into 21 equal lengths. Find each length.", "Divide 4,284 cm by 21 to get 204 cm. That is 2.04 m."],
      [29, "quotient-remainder-blanks", "share-or-group", "A shipment has 1,050 books. How many full cartons of 24 and how many loose books?", "43 full cartons hold 1,032 books. The other 18 do not fill a carton."],
    ],
  },
  {
    title: "Adding and subtracting fractions",
    pages: [2, 6, 10, 16, 22, 28, 34, 40, 48, 54, 60, 64, 72, 76, 82, 88],
    groups: [
      [1, "equivalent-fractions-number-line", "fraction-line-position", "How can 3/4 and 9/12 mark one point?", "Divide each fourth into three parts. Three fourths span nine twelfths."],
      [2, "fraction-decompositions-select", "fraction-unit-count", "Write 3/4 as a sum of eighths in two ways.", "4/8 + 2/8 and 3/8 + 3/8 both cover 6/8, or 3/4."],
      [3, "add-fractions", "equivalent-numerator", "How much ribbon is 1/3 m plus 1/4 m? Draw one meter in equal parts.", "Twelfths fit both lengths. Four twelfths plus three twelfths makes 7/12 m."],
      [4, "add-fractions", "improper-whole-part", "Show why 5/6 + 3/4 lies between 1 and 2.", "10/12 + 9/12 = 19/12. Remove one whole to leave 7/12."],
      [5, "unlike-fraction-difference", "equivalent-numerator", "Can you take 1/4 from 2/3 using only twelfths?", "Start with eight twelfths and remove three. Five twelfths remain."],
      [6, "unlike-fraction-difference", "mixed-to-improper-numerator", "Take 2/3 from 1 and 1/4. Which unit will work?", "Write the starting amount as 15/12. Removing 8/12 leaves 7/12."],
      [7, "fraction-total-minus-parts", "like-fraction-sum-story", "A full carton holds 1 L. Pour out 1/3 L and then 1/6 L. How much remains?", "The pours total 3/6 L. Half a liter remains."],
      [8, "mixed-fraction-difference", "fraction-whole-as-parts", "From 3 on a number line, step left 3/8. Where do you land?", "Count back from 2 and 8/8. The landing point is 2 and 5/8."],
      [9, "add-fractions", "equivalent-denominator", "Find 3/8 + 5/12 with the smallest shared denominator.", "24 is the first shared multiple. Add 9/24 and 10/24 for 19/24."],
      [10, "add-fractions", "mixed-fraction-sum", "Add 1 and 1/2 to 1 and 2/3. Is the sum over 3?", "The whole parts give 2. The fractions total 7/6, so the sum is 3 and 1/6."],
      [11, "unlike-fraction-difference", "like-fraction-difference", "Find 7/10 − 1/4. How can you check with addition?", "14/20 − 5/20 = 9/20. Adding 5/20 back gives 14/20."],
      [12, "unlike-fraction-difference", "mixed-fraction-difference", "Subtract 1 and 1/2 from 3 and 1/3. Show the regrouping.", "Rename the first amount as 2 and 8/6. Subtract 1 and 3/6 for 1 and 5/6."],
      [13, "benchmark-fraction-estimate", "compare-like-numerators", "Could 9/10 + 7/8 equal 8/9? Estimate before calculating.", "Each addend exceeds one half, so the sum exceeds 1. The proposed sum is below 1."],
      [14, "fraction-term-chain", "add-fractions", "Which two addends would you combine first in 5/8 + 1/6 + 3/8?", "The eighths make a whole. Add the sixth to get 1 and 1/6."],
      [15, "fraction-total-minus-parts", "benchmark-fraction-estimate", "From 2 m of rope cut 7/8 m and 5/6 m. Is more than half a meter left?", "Both cuts exceed 3/4 m. Together they use 41/24 m, leaving just 7/24 m."],
      [16, "like-fraction-missing-part", "fraction-whole-as-parts", "Two parts of a whole are 1/3 and 1/4. What is the third part?", "The known parts make 7/12. Subtract from 12/12 to find 5/12."],
    ],
  },
  {
    title: "Fractions as factors and divisors",
    pages: [2, 5, 10, 14, 20, 25, 29, 34, 38, 42, 48, 52, 58, 62, 66, 70, 74, 79, 83, 87, 91, 95, 99, 104, 110, 116, 122, 129, 133, 137, 143, 147, 152],
    groups: [
      [1, "measure-fraction-plot", "fractional-ruler-length", "Plot lengths of 1/2, 3/4, 1/2 and 7/8 inch. How far apart are the extremes?", "The shortest is 4/8 inch. The longest is 3/8 inch longer."],
      [4, "fraction-division-expression", "share-or-group", "Draw 3 sandwiches shared evenly by 5 people. How does the picture show 3 ÷ 5?", "Each sandwich gives each person one fifth. Each person receives 3/5 of a sandwich."],
      [5, "whole-sharing-fraction", "fraction-division-expression", "How much juice does each of 4 students get from 7 L shared equally?", "Give each 1 L, then share 3 L. Each receives 7/4 L."],
      [6, "fraction-of-set", "divide-facts", "Show why finding 1/3 of 18 and sharing 18 three ways give the same answer.", "Divide the set into three equal parts. Each part contains six items."],
      [8, "fraction-of-quantity", "fraction-of-set", "How can 3/5 of 20 equal 20 copies of 3/5?", "Three groups of 4 give 12. Twenty groups of three fifths give 60/5, also 12."],
      [9, "fraction-of-quantity", "conversion-table-slots", "Find 3/4 of an hour in minutes.", "A fourth of 60 minutes is 15 minutes. Three fourths is 45 minutes."],
      [10, "operation-order", "expression-after-first-step", "Compare 12 ÷ (2 + 4) with 12 ÷ 2 + 4.", "The first divides by 6 to get 2. The second adds 4 after dividing to get 10."],
      [12, "share-remainder-fractions", "add-fractions", "A runner finishes 1/3 of a 12 km route, then half of what is left. How far remains?", "The first stage covers 4 km. Half of the remaining 8 km leaves 4 km."],
      [15, "multiply-fractions", "fraction-model", "Shade 2/3 of 3/4 of a rectangle. How much of the whole is shaded?", "A grid of 12 equal parts has 6 shaded. The product is 1/2."],
      [16, "multiply-fractions", "fraction-of-quantity", "A bottle is 3/5 full. Pour out half of the contents. What fraction of the bottle did you pour?", "Half of three fifths gives 3/10 of the full bottle."],
      [18, "decimal-multiplication", "tenths-as-hundredths", "Explain 0.3 × 0.4 using fractions.", "Three tenths of four tenths is twelve hundredths, or 0.12."],
      [20, "customary-mixed-units", "customary-unit-rename", "How many inches are in 3 yards and 2 feet?", "Three yards and two feet total eleven feet. Multiply by 12 to get 132 inches."],
      [21, "scaling-direction-choice", "equivalent-numerator", "Why do 0.6 × 1 and 0.6 × 5/5 give the same result?", "Both multipliers equal one, so both products equal 0.6."],
      [23, "mcas-product-factor-size", "compare-fractions", "Compare 35 × 9/8 with 35 without multiplying.", "Nine eighths exceeds one. The product must exceed 35."],
      [24, "fraction-of-quantity", "decimal-multiplication", "A $20 book costs 3/4 of its original price. Check using decimals.", "Three fourths of $20 is $15. Multiplying $20 by 0.75 confirms it."],
      [25, "whole-unit-groups", "fraction-whole-as-parts", "How many 1/3 L cups fill a 4 L jug?", "Each liter fills three cups. Four liters fill twelve."],
      [26, "unit-fraction-share", "unit-piece-size", "Divide 1/3 L equally among four cups. How much per cup?", "Split each third into four to make twelfths. Each cup receives 1/12 L."],
      [28, "unit-fraction-division-slots", "fraction-division-expression", "Tell different stories for 2 ÷ 1/4 and 1/4 ÷ 2.", "Two liters fill eight quarter-liter cups. Sharing a quarter liter between two gives each 1/8 L."],
      [29, "fl-decimal-by-tenth-hundredth", "whole-unit-groups", "How many 0.01 m pieces make 3 m?", "There are 100 hundredths in each meter, so 300 pieces."],
      [31, "decimal-area-model", "multiply-power-of-ten", "How many 0.6 m lengths fit in 4.2 m?", "Rename both lengths in tenths. 42 ÷ 6 = 7."],
      [32, "operation-order", "whole-unit-groups", "Compare (3 + 2) ÷ 1/2 with 3 + 2 ÷ 1/2.", "The first counts halves in five, giving 10. The second adds 3 to the four halves in two, giving 7."],
      [33, "unit-fraction-division-slots", "share-or-group", "Invent a story for (6 ÷ 1/3) − 4.", "Six liters fill eighteen third-liter bottles. Give away four and fourteen remain."],
    ],
  },
  {
    title: "Volume, area and shape families",
    pages: [2, 8, 13, 18, 23, 26, 30, 34, 42, 45, 49, 53, 58, 62, 66, 72, 78, 83, 88, 93, 100],
    groups: [
      [2, "unit-cube-volume", "count-square-units", "How many unit cubes pack a box 4 units long, 3 wide and 2 high?", "Each layer holds 12. Two layers hold 24 cubes."],
      [3, "cube-layer-count", "tile-then-multiply", "A block contains 45 cubes in five identical layers. How many cubes per layer?", "Divide 45 by 5. Each layer holds 9 cubes."],
      [5, "pack-equals-product-work", "rectangle-area", "A tank is 6 cm by 5 cm by 3 cm inside. What volume fills it?", "Each 1 cm layer holds 30 cm³. Three layers hold 90 cm³."],
      [6, "composite-prism-volume", "prism-volume-edges", "Join a 3 by 4 by 2 block and a 3 by 2 by 1 block without overlap. What volume results?", "The separate volumes are 24 and 6 cubic units. Add to get 30 cubic units."],
      [7, "prism-missing-edge", "prism-volume-edges", "A 72 cm³ box has a base 6 cm by 3 cm. How high is it?", "Divide 72 by the base area of 18. The height is 4 cm."],
      [9, "prism-volume-select", "cube-layer-count", "Design two boxes with volume 36 cubic units and different base areas.", "3 by 4 by 3 and 2 by 3 by 6 have base areas 12 and 6. Both hold 36 cubes."],
      [10, "whole-times-fraction", "rectangle-area", "Find the area of a rectangle 4 m by 3/4 m. Show the unit strips.", "Each of four strips covers 3/4 m². Together they cover 3 m²."],
      [12, "multiply-fractions", "equal-area-fraction", "Tile a rectangle 2/3 m by 3/4 m with parts of a square meter. What area do you get?", "A 3 by 4 grid splits a square meter into twelfths. Six twelfths give 1/2 m²."],
      [13, "multiply-fractions", "mixed-to-improper-numerator", "Use a rectangle to multiply 1 and 1/2 by 2 and 1/3.", "Split into areas 2, 1/3, 1 and 1/6. Their sum is 3 and 1/2."],
      [15, "multiply-fractions", "rectangle-area", "A mat measures 2 and 1/2 m by 3/5 m. How much floor does it cover?", "5/2 × 3/5 = 15/10. The area is 1 and 1/2 m²."],
      [16, "quadrilateral-attributes", "line-relationship", "Draw a trapezoid with exactly one parallel pair. Which sides could you extend until they meet?", "The two nonparallel sides meet when extended. The parallel bases never meet."],
      [17, "quadrilateral-names", "line-pair-select", "What has to be true of opposite sides for a figure to be a parallelogram?", "In a quadrilateral, both pairs of opposite sides must be parallel."],
      [19, "inherited-property", "quadrilateral-attributes", "Can a rhombus have four right angles? If so, what else is it?", "Yes. Its equal sides and four right angles make it a square and a rectangle."],
      [21, "quadrilateral-hierarchy-multiselect", "quadrilateral-names", "Which names fit every square? Explain using side and angle properties.", "Every square is a rectangle and a rhombus. Both opposite pairs are parallel, so it is also a parallelogram."],
    ],
  },
  {
    title: "Coordinates, patterns and applications",
    pages: [2, 7, 12, 19, 22, 29, 36, 43, 50, 56, 62, 67, 73, 79, 84, 89, 94, 99, 104, 108, 112, 112, 112, 123, 125, 127, 133, 137, 145, 149, 152, 155, 159, 162],
    groups: [
      [1, "fraction-line-position", "unit-piece-size", "Mark 0 and 2 on a line with eight equal intervals between them. Where does 3/4 go?", "Each step is a quarter. Count three steps from 0 toward 2."],
      [2, "coordinate-terms-slots", "line-relationship", "Draw two perpendicular axes and label their intersection. What pair names that point?", "The origin is (0, 0). Neither coordinate measures any distance from it."],
      [4, "first-quadrant-locate", "coordinate-terms-slots", "Plot (2, 5) and (5, 2). How do the moves differ?", "Move right by the first coordinate and up by the second. The first point lies higher and farther left."],
      [6, "coordinate-move", "first-quadrant-coordinates", "Move from (3, 2) to (3, 8). Which coordinate stays fixed?", "The first coordinate stays 3. The move is vertical, six units up."],
      [7, "graph-of-paired-values", "first-quadrant-locate", "Plot (1, 3), (2, 5), (3, 7). Predict the next point using the same steps.", "Each step moves one right and two up. The next point is (4, 9)."],
      [8, "rule-table-fill-slots", "first-quadrant-locate", "For each input add 4. Plot the pairs for inputs 0, 1 and 2.", "The pairs are (0, 4), (1, 5) and (2, 6). Each step rises one unit."],
      [10, "pattern-pair-relationship", "rule-pattern-term", "Start two patterns at 0. Add 2 in one and 6 in the other. Plot matching terms.", "(0, 0), (2, 6), (4, 12). The second coordinate is triple the first."],
      [12, "table-rule-sentence", "pattern-rule-choice", "Find a rule for (1, 5), (2, 8), (3, 11) and predict the value at 5.", "Multiply the first number by three and add two. That rule gives 17 at 5."],
      [14, "coordinate-move", "line-relationship", "Draw a segment from (1, 2) to (6, 2). Shift both ends up 3 units. Why are the segments parallel?", "The new endpoints are (1, 5) and (6, 5). Both segments are horizontal at different heights."],
      [16, "first-quadrant-locate", "line-pair-select", "Make a right angle at (4, 3) using two other grid points.", "For example, connect to (1, 3) and (4, 6). A horizontal segment meets a vertical one."],
      [18, "symmetry-line-check", "first-quadrant-coordinates", "Reflect (2, 5) across the vertical line through x = 4. How far does the point move?", "The image is (6, 5). Two units to the line and two beyond makes four units."],
      [19, "line-graph-reader", "first-quadrant-coordinates", "A graph marks 8 cm at week 2 and 14 cm at week 5. What growth can we conclude?", "The total increase is 6 cm over three weeks. The points alone do not show equal growth each week."],
      [20, "coordinate-context-points", "first-quadrant-locate", "A graph pairs hours with kilometers traveled. Explain (2, 9) in words.", "After two hours the distance traveled is nine kilometers."],
      [23, "fraction-total-minus-parts", "add-fractions", "A team uses 2/5 of a roll, then 1/4 of the original roll. How much remains? Solve two ways.", "The parts total 13/20. Subtracting them in turn from 20/20 also leaves 7/20."],
      [25, "staar-multistep-stories", "story-expression-select", "A trip has 81 students and 7 adults. A van seats 9. Is dividing 81 by 9 enough?", "Count everyone first. Nine vans leave seven people without seats, so take ten."],
      [26, "fl-expression-description-match", "operation-sentence-choice", "Write an expression for four times the difference between 18 and 3.", "4 × (18 − 3) gives 60. The parentheses keep the difference together."],
      [27, "fraction-total-minus-parts", "add-fractions", "What part of an hour remains after 1/3 hour and another 1/4 hour? Give minutes.", "20 minutes plus 15 minutes leaves 25 minutes, or 5/12 of an hour."],
      [28, "equal-expression-select", "operation-order", "Explain why 6 × 19 and 6 × 20 − 6 are equal.", "Remove one group of six from twenty groups. Nineteen groups remain."],
      [30, "hierarchy-statement", "quadrilateral-attributes", "Is every rectangle a square? Give a counterexample if you can.", "A rectangle 3 by 5 has four right angles but unequal adjacent sides."],
      [31, "pattern-term-unknown-rule", "rule-pattern-term", "Starting with 1 and 1, add the last two terms to make each new term. What is the seventh term?", "1, 1, 2, 3, 5, 8, 13. The last step adds 5 and 8."],
      [32, "pattern-pair-relationship", "rule-table-fill-slots", "Two savings accounts start at zero. Add $3 per week to one and $5 to the other. How fast does the gap grow?", "The gap increases by $2 each week, reaching $8 after four weeks."],
      [34, "prism-volume-edges", "rectangle-area", "Design a box to hold 48 unit cubes in three equal layers. What could the dimensions be?", "Each layer needs 16 squares. A 4 by 4 base and a height of 3 works."],
    ],
  },
];

export const books = { 4: fourth, 5: fifth };
export type Grade = keyof typeof books;
export const studentBook = (grade: Grade, unit: number, lesson: number) =>
  `https://greatminds.org/hubfs/knowledge/resources/math/EM_Basic_Curriculum_Files/Student_Workbook/G${grade}_StudentWorkbook/EM_G${grade}_M${unit}_StudentWorkbook.pdf#page=${books[grade][unit - 1].pages[lesson - 1]}`;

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
  const [last, target, review, question, explanation] = book.groups[at];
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
  };
}
