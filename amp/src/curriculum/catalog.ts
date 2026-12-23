import { newSkills as quantitative } from "./aqr";
import { newSkills as financial } from "./financial-algebra";
import { newSkills as precalculus } from "./precalculus-extension";
import type { GradeBand, Skill, Standard } from "./types.js";
import { connectionsFor } from "./connections.js";
import { areaOf } from "./areas.js";

// Original K–8 summaries from the Corpora catalog; identifiers reviewed 2026-09-27.
const rows: [string, string, string][] = [
  [
    "K/CC",
    "AAABBCC",
    "Count by ones and tens|Continue counting from a given number|Connect written numerals and quantities|Connect counting order to group size|Count arranged and scattered collections|Compare group sizes by matching|Order written numbers through ten",
  ],
  [
    "K/OA",
    "AAAAA",
    "Represent joining and separating|Solve small addition and subtraction situations|Split small quantities in several ways|Find a partner to make ten|Recall addition and subtraction through five",
  ],
  ["K/NBT", "A", "Build teen numbers from ten and extras"],
  [
    "K/MD",
    "AAB",
    "Describe measurable object properties|Compare objects by shared attributes|Sort objects and count categories",
  ],
  [
    "K/G",
    "AAABBB",
    "Name shapes and describe their positions|Recognize shapes across sizes and orientations|Distinguish flat shapes from solids|Compare shape parts and properties|Construct shapes using everyday materials|Join simple shapes into larger shapes",
  ],
  [
    "1/OA",
    "AABBCCDD",
    "Model addition and subtraction stories|Combine three small quantities|Use operation structure to simplify calculations|Connect subtraction with a missing addend|Connect counting steps with arithmetic|Develop strategies for small-number arithmetic|Interpret equality in varied equations|Find missing entries in arithmetic equations",
  ],
  [
    "1/NBT",
    "ABBCCC",
    "Read and count numbers through 120|Compose tens and remaining ones|Compare two-digit quantities|Add using tens and ones|Find ten more or ten less|Subtract quantities of whole tens",
  ],
  [
    "1/MD",
    "AABC",
    "Order and indirectly compare lengths|Measure by repeating an equal unit|Read hour and half-hour times|Organize and question small categorical datasets",
  ],
  [
    "1/G",
    "AAA",
    "Separate defining from incidental shape attributes|Compose shapes and solids from pieces|Partition wholes into halves and quarters",
  ],
  [
    "2/OA",
    "ABCC",
    "Solve one-step and two-step quantity stories|Recall small addition and subtraction facts|Recognize odd and even group sizes|Count equal rows using repeated addition",
  ],
  [
    "2/NBT",
    "AAAABBBBB",
    "Compose hundreds tens and ones|Skip-count within one thousand|Read expanded and written three-digit numbers|Compare three-digit quantities|Calculate sums and differences through 100|Combine several two-digit addends|Regroup sums and differences through 1000|Mentally change hundreds and tens|Explain arithmetic through place-value structure",
  ],
  [
    "2/MD",
    "AAAABBCCDD",
    "Choose tools for measuring length|Connect unit size with measurement count|Estimate lengths in familiar units|Find differences between measured lengths|Model length problems with arithmetic|Represent arithmetic on a number line|Read five-minute clock intervals|Calculate values using bills and coins|Display measured lengths in dot plots|Build and interpret categorical graphs",
  ],
  [
    "2/G",
    "AAA",
    "Identify figures by sides angles and faces|Tile rectangles with equal square rows|Partition wholes into halves thirds quarters",
  ],
  [
    "3/OA",
    "AAAABBCDD",
    "Interpret multiplication as equal groups|Interpret division as grouping or sharing|Model equal-group stories with operations|Find missing factors and quotients|Use multiplication structure to calculate|Connect division with missing factors|Recall multiplication and division facts|Model two-step stories and check plausibility|Explain regularities in arithmetic patterns",
  ],
  [
    "3/NBT",
    "AAA",
    "Round quantities to tens and hundreds|Calculate sums and differences through 1000|Multiply small numbers by whole tens",
  ],
  [
    "3/NF",
    "AAA",
    "Interpret numerator and denominator through parts|Locate fractions along a number line|Explain equivalence and compare fractional quantities",
  ],
  [
    "3/MD",
    "AABBCCCD",
    "Calculate elapsed time in minutes|Measure and calculate mass and capacity|Interpret scaled categorical graphs|Plot fractional length measurements|Interpret area through unit-square coverage|Count square units to measure area|Connect rectangular area with multiplication|Find perimeters and compare rectangle dimensions",
  ],
  [
    "3/G",
    "AA",
    "Organize quadrilaterals by shared properties|Describe equal-area pieces with fractions",
  ],
  [
    "4/OA",
    "AAABC",
    "Interpret multiplicative comparisons|Model multiplicative comparison stories|Solve multistep stories with remainder meaning|Investigate divisors multiples and primality|Extend rules and explain emerging patterns",
  ],
  [
    "4/NBT",
    "AAABBB",
    "Connect neighboring place-value positions|Represent and compare large whole numbers|Round large quantities to chosen places|Use algorithms for whole-number sums differences|Multiply larger whole numbers with representations|Divide larger whole numbers with remainders",
  ],
  [
    "4/NF",
    "AABBCCC",
    "Explain equivalent fractional representations|Compare fractions with differing denominators|Compose and decompose like-denominator fractions|Multiply fractions by whole quantities|Connect tenths and hundredths additively|Connect decimal and fractional representations|Compare decimal quantities through hundredths",
  ],
  [
    "4/MD",
    "AAABCCC",
    "Convert between related measurement units|Solve measurement stories with conversions|Use rectangle area and perimeter relationships|Interpret plots of fractional measurements|Interpret angles through rotations and degrees|Measure and sketch specified angles|Combine and subtract adjacent angle measures",
  ],
  [
    "4/G",
    "AAA",
    "Identify lines rays and angle relationships|Classify figures through line and angle properties|Identify and draw reflection symmetry",
  ],
  [
    "5/OA",
    "AAB",
    "Evaluate expressions with grouping symbols|Translate calculation descriptions into expressions|Connect paired patterns with coordinate graphs",
  ],
  [
    "5/NBT",
    "AAAABBB",
    "Explain tenfold and tenth place-value changes|Connect decimal shifts with powers of ten|Represent and compare thousandth-place decimals|Round decimal quantities to chosen places|Multiply whole numbers using algorithms|Divide whole numbers by two-digit divisors|Calculate decimal sums differences products quotients",
  ],
  [
    "5/NF",
    "AABBBBB",
    "Calculate sums and differences across denominators|Solve fractional addition and subtraction stories|Interpret a fraction as division|Multiply fractions using quantity and area models|Interpret multiplication as scaling|Solve fractional multiplication situations|Divide unit fractions and whole quantities",
  ],
  [
    "5/MD",
    "ABCCC",
    "Convert measurements within a unit system|Plot fractional measurements and solve problems|Interpret volume through cubic-unit filling|Count cubes in rectangular prisms|Connect prism volume with multiplication and addition",
  ],
  [
    "5/G",
    "AABB",
    "Locate points using coordinate axes|Interpret first-quadrant coordinates in situations|Connect inherited properties of shape classes|Organize shapes into classification hierarchies",
  ],
  [
    "6/RP",
    "AAA",
    "Describe relative quantities using ratios|Interpret rates per single unit|Use ratios for tables percentages conversions",
  ],
  [
    "6/NS",
    "ABBBCCCC",
    "Divide fractions and model their quotients|Divide whole numbers using algorithms|Calculate with decimals using algorithms|Find common divisors and common multiples|Interpret signed quantities in context|Locate signed numbers and coordinate points|Compare signed values and interpret absolute value|Solve coordinate problems including aligned distances",
  ],
  [
    "6/EE",
    "AAAABBBBC",
    "Evaluate whole-number powers|Build interpret and evaluate variable expressions|Transform expressions using operation properties|Recognize equivalent expressions|Interpret solutions as values making statements true|Use variables to represent unknown quantities|Solve single-operation equations|Represent inequalities and their solution sets|Connect dependent quantities across representations",
  ],
  [
    "6/G",
    "AAAA",
    "Find polygon areas by decomposition|Compute prism volume with fractional edges|Use coordinates to determine polygon lengths|Use nets to calculate surface area",
  ],
  [
    "6/SP",
    "AAABB",
    "Distinguish questions that anticipate variation|Describe dataset center spread and shape|Distinguish center from measures of variability|Represent numerical distributions in varied plots|Summarize data with context and numerical measures",
  ],
  [
    "7/RP",
    "AAA",
    "Calculate unit rates involving fractions|Represent and recognize proportional relationships|Solve percentage and ratio applications",
  ],
  [
    "7/NS",
    "AAA",
    "Add and subtract signed rational quantities|Multiply divide and convert signed rationals|Solve contextual rational-number calculations",
  ],
  [
    "7/EE",
    "AABB",
    "Rewrite linear expressions using algebraic structure|Interpret equivalent forms in context|Solve multistep rational-number situations|Construct and solve equations and inequalities",
  ],
  [
    "7/G",
    "AAABBB",
    "Calculate measurements from scale drawings|Construct figures and investigate triangle uniqueness|Describe cross-sections of solids|Relate circle radius circumference and area|Use angle relationships to solve unknowns|Measure compound figures and right prisms",
  ],
  [
    "7/SP",
    "AABBCCCC",
    "Use representative samples for population questions|Estimate population quantities and sampling variation|Compare distributions relative to their variability|Draw population comparisons from sample summaries|Interpret probability on a zero-to-one scale|Compare experimental frequencies with probability predictions|Build and assess event probability models|Organize and simulate compound event outcomes",
  ],
  [
    "8/NS",
    "AA",
    "Distinguish rational and irrational expansions|Locate irrational values using rational approximations",
  ],
  [
    "8/EE",
    "AAAABBCC",
    "Use integer exponent relationships|Evaluate roots and interpret root equations|Estimate quantities using powers of ten|Calculate and interpret scientific notation|Connect proportional rates with graph slope|Derive linear equations through slope relationships|Solve and classify single-variable linear equations|Solve simultaneous linear systems",
  ],
  [
    "8/F",
    "AAABB",
    "Interpret functions as unique output assignments|Compare functions across representations|Distinguish linear from nonlinear functions|Model linear change and interpret parameters|Describe change from graphs and situations",
  ],
  [
    "8/G",
    "AAAAABBBC",
    "Investigate properties preserved by rigid motions|Describe congruence through sequences of motions|Track coordinates through geometric transformations|Describe similarity through motions and dilation|Reason about triangle angles and parallel lines|Explain the right-triangle square relationship|Apply the right-triangle relationship to lengths|Calculate distances between coordinate points|Compute volumes of cones cylinders spheres",
  ],
  [
    "8/SP",
    "AAAA",
    "Interpret associations in paired numerical data|Fit informal lines to scatter plots|Interpret linear-model slopes and intercepts|Investigate association with two-way frequency tables",
  ],
];

export const standards: Standard[] = rows.flatMap(([path, clusters, text]) => {
  const [grade, domain] = path.split("/");
  const descriptions = text.split("|");
  if (descriptions.length !== clusters.length)
    throw new Error(`Invalid standards row: ${path}`);
  return descriptions.map((description, i) => ({
    id: `${grade}.${domain}.${clusters[i]}.${i + 1}`,
    framework: "CCSS" as const,
    description,
    scope: "standard" as const,
    sourceReviewedAt: "2026-09-27",
    sourceUrl: `https://www.thecorestandards.org/Math/Content/${path}/`,
  }));
});

// High-school category and SAT domain references are deliberately broad, not numbered-standard certification.
const domains: [string, string, string][] = [
  [
    "HSN",
    "Number systems, quantities, complex numbers, vectors and matrices",
    "https://www.thecorestandards.org/Math/Content/HSN/",
  ],
  [
    "HSA",
    "Expressions, equations, inequalities and polynomial structure",
    "https://www.thecorestandards.org/Math/Content/HSA/",
  ],
  [
    "HSF",
    "Function representations, transformations, models and trigonometry",
    "https://www.thecorestandards.org/Math/Content/HSF/",
  ],
  [
    "HSG",
    "Geometric reasoning, transformations, measurement and coordinates",
    "https://www.thecorestandards.org/Math/Content/HSG/",
  ],
  [
    "HSS",
    "Data, inference, probability and statistical decisions",
    "https://www.thecorestandards.org/Math/Content/HSS/",
  ],
  [
    "HSM",
    "Formulate, analyze, validate and communicate mathematical models",
    "https://www.thecorestandards.org/Math/Content/HSM/",
  ],
  [
    "SAT.algebra",
    "Linear equations, functions, systems and inequalities",
    "https://satsuite.collegeboard.org/k12-educators/about/alignment/math",
  ],
  [
    "SAT.advanced-math",
    "Equivalent expressions and nonlinear equations and functions",
    "https://satsuite.collegeboard.org/k12-educators/about/alignment/math",
  ],
  [
    "SAT.data",
    "Ratios, data, probability, samples and study design",
    "https://satsuite.collegeboard.org/k12-educators/about/alignment/math",
  ],
  [
    "SAT.geometry",
    "Measurement, angles, triangles, circles and trigonometry",
    "https://satsuite.collegeboard.org/k12-educators/about/alignment/math",
  ],
];
standards.push(
  ...domains.map(([id, description, sourceUrl]) => ({
    id,
    description,
    sourceUrl,
    framework: id.startsWith("SAT.") ? ("SAT" as const) : ("CCSS" as const),
    sourceReviewedAt: "2026-10-16",
    scope: "domain" as const,
  })),
);

// id | grade band | strand | learning objective | prerequisites | source references
// Each objective is a planned assessable facet; decomposition and crosswalk review continue before publication.
const additionalSkills = [...quantitative, ...financial, ...precalculus];
const outline = `
count-to-20|K|number|Count objects with one count per object and state the total||K.CC.B.4,K.CC.B.5
count-to-100|K|number|Continue the counting sequence by ones and tens|count-to-20|K.CC.A.1,K.CC.A.2
write-numerals|K|number|Match numerals from zero through twenty to quantities|count-to-20|K.CC.A.3,K.CC.B.5
compare-small-groups|K|number|Compare two groups by pairing their objects|count-to-20|K.CC.C.6
compare-numerals|K|number|Order two written numbers through ten|write-numerals,compare-small-groups|K.CC.C.7
addition-within-10|K|operations|Represent joining and solve sums within ten|count-to-20|K.OA.A.1,K.OA.A.2
subtraction-within-10|K|operations|Represent separating and solve differences within ten|addition-within-10|K.OA.A.1,K.OA.A.2
number-bonds|K|operations|Decompose quantities through ten in multiple ways|addition-within-10|K.OA.A.3,1.OA.D.8,K.OA.A.2
make-ten|K|operations|Find the missing part that completes ten|number-bonds|K.OA.A.4
facts-within-5|K|operations|Recall addition and subtraction facts through five|subtraction-within-10,represent-join-separate|K.OA.A.5
teen-place-value|K|number|Compose teen numbers from a ten and extra ones|make-ten,write-numerals|K.NBT.A.1,1.NBT.B.2
compare-attributes|K|measurement|Compare objects by length, weight, or capacity||K.MD.A.1,K.MD.A.2
sort-and-count|K|data|Sort objects by an attribute and count each category|count-to-20,name-shapes,compare-small-groups|K.MD.B.3
name-shapes|K|geometry|Identify flat and solid shapes across orientations||K.G.A.1,K.G.A.2,K.G.A.3
compose-shapes|K|geometry|Build and describe shapes using smaller shapes|name-shapes|K.G.B.6,K.G.A.2
addition-within-20|1|operations|Add through twenty using decomposition and making ten|make-ten,facts-within-5,teen-place-value|1.OA.C.6
subtraction-within-20|1|operations|Subtract through twenty using related addition facts|addition-within-20,subtraction-within-10|1.OA.C.6
addition-stories|1|modeling|Choose an equation for joining, comparing, or part-whole stories|addition-within-20,subtraction-within-20,represent-join-separate,missing-addend|1.OA.A.1,3.OA.D.8
three-addends|1|operations|Combine three quantities using useful grouping|addition-within-20|1.OA.A.2,1.OA.B.3
equality|1|algebra|Decide whether both sides of an equation have equal value|addition-within-20,subtraction-within-20|1.OA.D.7,1.OA.D.8,2.NBT.B.5
missing-addend|1|algebra|Find an unknown in an addition or subtraction equation|equality,subtraction-within-20|1.OA.D.8,1.OA.A.1
tens-and-ones|1|number|Read, write, and decompose two-digit quantities|teen-place-value,count-to-100|1.NBT.A.1,1.NBT.B.2,K.CC.A.2
compare-two-digit|1|number|Compare two-digit values using tens and ones|tens-and-ones,compare-numerals|1.NBT.B.3,2.MD.B.6
add-two-digit|1|operations|Add ones or tens to a two-digit number using place value|tens-and-ones,addition-within-20|1.NBT.C.4
ten-more-less|1|operations|Find ten more or less without recounting|tens-and-ones|1.NBT.C.5,1.NBT.C.6
measure-equal-units|1|measurement|Measure length with repeated equal units without gaps|compare-attributes|1.MD.A.1,1.MD.A.2,2.MD.A.2
clock-half-hours|1|measurement|Read clocks to the hour and half hour|count-to-100|1.MD.B.3
categorical-data|1|data|Compare category counts and answer questions about a display|sort-and-count,compare-small-groups,three-addends|1.MD.C.4,6.RP.A.3,8.SP.A.4
halves-and-quarters|1|fractions|Partition a whole into equal halves and quarters|compose-shapes|1.G.A.3
shape-attributes|1|geometry|Classify shapes by defining attributes|name-shapes|1.G.A.1,K.G.B.4
hundreds-place-value|2|number|Compose and read hundreds, tens, and ones|tens-and-ones|2.NBT.A.1,2.NBT.A.3,1.NBT.B.2,2.MD.B.6
skip-counting|2|number|Count by fives, tens, and hundreds|count-to-100,ten-more-less,hundreds-place-value|2.NBT.A.2
compare-three-digit|2|number|Compare three-digit numbers using place value|hundreds-place-value,compare-two-digit|2.NBT.A.4
addition-within-100|2|operations|Add within one hundred with regrouping|add-two-digit|2.NBT.B.5,1.OA.D.8
subtraction-within-100|2|operations|Subtract within one hundred with regrouping|addition-within-100,subtraction-within-20|2.NBT.B.5
regroup-hundreds|2|operations|Add and subtract through one thousand using place value|hundreds-place-value,subtraction-within-100|2.NBT.B.7
multiple-addends|2|operations|Combine several two-digit addends|addition-within-100,three-addends,hundreds-place-value|2.NBT.B.6
two-step-stories|2|modeling|Represent and solve one- and two-step addition and subtraction stories|addition-stories,subtraction-within-100|2.OA.A.1,3.MD.A.1,3.OA.D.8
addition-facts|2|operations|Recall addition and subtraction facts within twenty|subtraction-within-20,turn-around-facts|2.OA.B.2,1.OA.B.4,1.OA.C.6
odd-and-even|2|number|Determine parity by pairing or grouping|count-to-20,skip-counting,addition-facts|2.OA.C.3
arrays|2|operations|Count rectangular arrays using equal rows|three-addends|2.OA.C.4,2.G.A.2
ruler-measurement|2|measurement|Measure and estimate lengths with appropriate units and tools|measure-equal-units,subtraction-within-20|2.MD.A.1,2.MD.A.3,2.MD.A.4,3.MD.B.4,3.OA.A.3
number-line-arithmetic|2|number|Represent sums and differences as number-line moves|subtraction-within-100,counting-arithmetic,ten-more-less|2.MD.B.6,2.NBT.B.5,2.OA.A.1
clock-five-minutes|2|measurement|Read analog and digital clocks in five-minute intervals|clock-half-hours,skip-counting|2.MD.C.7
clock-minutes|3|measurement|Read analog and digital clocks to the minute|clock-five-minutes|3.MD.A.1
money-values|2|measurement|Calculate amounts with common coins and bills|addition-within-100,skip-counting,subtraction-within-100|2.MD.C.8,2.OA.A.1,3.OA.D.8,4.MD.A.2,5.NBT.B.7
line-plots|2|data|Display measured lengths on a line plot|ruler-measurement,categorical-data|2.MD.D.9,2.MD.B.5
picture-bar-graphs|2|data|Build and interpret picture and bar graphs|categorical-data,subtraction-within-20|2.MD.D.10
thirds-and-partitions|2|fractions|Recognize equal halves, thirds, and quarters in varied wholes|halves-and-quarters|2.G.A.3,1.G.A.3
polygon-properties|2|geometry|Identify polygons and solids by sides, angles, and faces|shape-attributes|2.G.A.1,K.G.A.2,K.G.B.4
multiplication-meaning|3|operations|Represent equal groups with multiplication|arrays|3.OA.A.1,3.OA.A.3
multiplication-facts|3|operations|Recall products of one-digit factors|multiplication-meaning|3.OA.C.7,3.OA.A.1,3.OA.A.3
division-meaning|3|operations|Interpret division as equal sharing and grouping|multiplication-meaning|3.OA.A.2,3.OA.A.3
division-facts|3|operations|Use related multiplication facts to find quotients|division-meaning,multiplication-facts|3.OA.B.6,3.OA.C.7,3.OA.A.2,3.OA.A.3
missing-factor|3|algebra|Find missing factors and quotients|division-facts|3.OA.A.4,3.OA.A.2,3.OA.A.3,3.OA.B.6,3.OA.C.7
multiplication-division-equality|3|algebra|Decide whether multiplication and division equations have equal values on both sides|equality,multiplication-facts,division-facts|3.NBT.A.3,3.OA.C.7,4.NBT.B.5,4.NBT.B.6
whole-number-equality|4|algebra|Decide whether whole-number equations with the four operations have equal values on both sides|multiplication-division-equality,add-subtract-thousands|3.NBT.A.2,3.OA.C.7,4.NBT.B.5,4.NBT.B.6
operation-properties|3|operations|Use associative, commutative, and distributive structure|multiplication-meaning,multiplication-facts|3.OA.B.5,3.OA.A.3,3.OA.D.8
multiplicative-stories|3|modeling|Select multiplication or division to model a story|division-meaning,division-facts|3.OA.A.3,3.MD.A.2,3.OA.A.1,3.OA.A.2,3.OA.D.8
multi-operation-stories|3|modeling|Solve two-step stories and assess reasonableness|multiplicative-stories,two-step-stories|3.OA.D.8,1.OA.A.1,3.OA.A.3,3.OA.B.6,4.MD.A.2,4.OA.A.3
arithmetic-patterns|3|algebra|Explain patterns in arithmetic tables|multiplication-facts,operation-properties|3.OA.D.9,2.OA.A.1,3.OA.A.3,4.OA.C.5
round-whole-numbers|3|number|Round whole numbers to nearby tens and hundreds|hundreds-place-value,compare-three-digit|3.NBT.A.1,4.NBT.A.3
add-subtract-thousands|3|operations|Add and subtract through one thousand efficiently|regroup-hundreds|3.NBT.A.2,3.OA.D.8
multiply-tens|3|operations|Multiply a one-digit factor by a multiple of ten|multiplication-facts,tens-and-ones,hundreds-place-value|3.NBT.A.3
unit-fractions|3|fractions|Interpret a unit fraction as one equal part of a whole|thirds-and-partitions|3.NF.A.1,2.G.A.3,3.G.A.2
fraction-model|3|fractions|Identify the fraction represented by equal shaded parts|unit-fractions|3.NF.A.1
fractions-number-line|3|fractions|Locate fractions on a number line|unit-fractions,number-line-arithmetic,fraction-model|3.NF.A.2,3.NF.A.3
equivalent-fractions|3|fractions|Recognize and justify equivalent fractions|fractions-number-line,fraction-model|3.NF.A.3
compare-fractions|3|fractions|Compare fractions with a common numerator or denominator|fraction-model|3.NF.A.3
elapsed-time|3|measurement|Solve elapsed-time problems to the nearest minute|clock-five-minutes,clock-minutes,number-line-arithmetic|3.MD.A.1,4.MD.A.2
mass-volume|3|measurement|Solve measurement problems involving mass and liquid volume|multiplicative-stories,scaled-graphs|3.MD.A.2
scaled-graphs|3|data|Read scaled picture and bar graphs|picture-bar-graphs,multiplication-facts|3.MD.B.3
fraction-line-plots|3|data|Display and interpret fractional length measurements|line-plots,unit-fractions,fractions-number-line|3.MD.B.4
rectangle-area|3|geometry|Find rectangular area by counting unit squares or multiplying sides|arrays,multiplication-facts,area-by-counting-squares|3.MD.C.5,3.MD.C.6,3.MD.C.7,3.OA.B.5
perimeter|3|geometry|Find perimeter and missing side lengths|addition-within-100|3.MD.D.8
quadrilateral-categories|3|geometry|Classify quadrilaterals by shared attributes|polygon-properties|3.G.A.1
partition-area|3|fractions|Relate equal-area partitions to fractions of a whole|rectangle-area,unit-fractions|3.G.A.2,3.NF.A.1,3.OA.A.3
multiplicative-comparison|4|modeling|Distinguish additive and multiplicative comparisons|multiplicative-stories|4.OA.A.1,4.OA.A.2,2.OA.A.1,4.NBT.B.6
multistep-whole-stories|4|modeling|Solve multistep stories with remainders and estimates|multi-operation-stories,round-whole-numbers,whole-division,whole-multiplication|4.OA.A.3,3.NBT.A.1,3.OA.D.8,4.MD.A.1,4.MD.A.2,4.NBT.B.6,5.MD.A.1,5.NBT.B.7
factors-multiples|4|number|Identify factor pairs, multiples, primes, and composites|division-facts,whole-division|4.OA.B.4
rule-patterns|4|algebra|Generate and describe number or shape patterns from a rule|arithmetic-patterns|4.OA.C.5,3.OA.D.9,6.EE.A.2
large-place-value|4|number|Read, compare, and round multidigit whole numbers|round-whole-numbers|4.NBT.A.1,4.NBT.A.2,4.NBT.A.3,5.NBT.A.1
whole-add-subtract|4|operations|Use place-value algorithms to add and subtract multidigit numbers|add-subtract-thousands,large-place-value|4.NBT.B.4
whole-multiplication|4|operations|Multiply multidigit values using partial products|multiply-tens,operation-properties|4.NBT.B.5,3.NBT.A.3,3.OA.A.3,3.OA.C.7
whole-division|4|operations|Divide multidigit values by a one-digit divisor|division-facts,large-place-value,whole-multiplication|4.NBT.B.6,4.MD.A.3,5.NF.B.3
fraction-equivalence|4|fractions|Generate equivalent fractions by scaling numerator and denominator|equivalent-fractions,multiplication-facts,missing-factor|4.NF.A.1,3.NF.A.3
fraction-comparison|4|fractions|Compare fractions using benchmarks or common units|fraction-equivalence,compare-fractions|4.NF.A.2,3.NF.A.3
like-fraction-addition|4|fractions|Add and subtract fractions with a shared denominator|unit-fractions,fraction-model|4.NF.B.3,4.MD.A.2,5.NF.A.2
mixed-numbers|4|fractions|Compose, decompose, and operate on mixed numbers with like denominators|like-fraction-addition,equivalent-fractions|4.NF.B.3,4.MD.A.2
fraction-times-whole|4|fractions|Multiply a fraction by a whole number|multiplication-meaning,unit-fractions,division-facts,like-fraction-addition|4.NF.B.4,5.NF.B.4
decimal-fractions|4|decimals|Connect tenths, hundredths, fractions, and decimal notation|fraction-equivalence,fractions-number-line|4.NF.C.5,4.NF.C.6,5.NBT.B.7
compare-decimals|4|decimals|Compare decimals through hundredths|decimal-fractions|4.NF.C.7
decimal-money-operations|4|decimals|Add, subtract, multiply, and divide decimal money and make change|decimal-fractions,whole-add-subtract,money-values|4.MD.A.2,2.MD.C.8,4.NF.C.6,5.NBT.B.7
unit-conversion|4|measurement|Convert larger measurement units to smaller units|whole-multiplication,whole-division,elapsed-time,mass-volume|4.MD.A.1,4.MD.A.2,2.MD.A.3,3.MD.A.1,3.MD.A.2,5.MD.A.1,5.NF.B.6
area-perimeter-models|4|geometry|Use rectangle area and perimeter formulas in context|rectangle-area,perimeter,missing-factor,whole-division|4.MD.A.3,3.MD.C.7,3.MD.D.8,5.NBT.B.7
angle-measure|4|geometry|Measure angles and find sums of adjacent angles|lines-symmetry,fraction-times-whole|4.MD.C.5,4.MD.C.6,4.MD.C.7
lines-symmetry|4|geometry|Identify parallel, perpendicular, and symmetric features|quadrilateral-categories|4.G.A.1,4.G.A.2,4.G.A.3,5.G.B.4
powers-of-ten|5|number|Explain place-value shifts when multiplying by powers of ten|large-place-value,decimal-fractions|5.NBT.A.1,5.NBT.A.2,5.NBT.B.7
decimal-place-value|5|decimals|Read, compare, and round decimals through thousandths|compare-decimals,round-whole-numbers,large-place-value|5.NBT.A.3,5.NBT.A.4,4.NBT.A.2
multidigit-products|5|operations|Multiply multidigit whole numbers using a standard algorithm|whole-multiplication|5.NBT.B.5
multidigit-quotients|5|operations|Divide whole numbers with two-digit divisors|whole-division,multidigit-products|5.NBT.B.6,6.NS.B.2
decimal-arithmetic|5|decimals|Add, subtract, multiply, and divide decimals through hundredths|decimal-place-value,multidigit-quotients,powers-of-ten,decimal-money-operations|5.NBT.B.7,3.OA.D.8,4.MD.A.2,4.MD.A.3
fraction-addition|5|fractions|Add and subtract unlike-denominator fractions|fraction-equivalence,like-fraction-addition,mixed-numbers,fraction-comparison|5.NF.A.1,5.NF.A.2,4.MD.A.2,5.NBT.B.7
fraction-as-division|5|fractions|Interpret a fraction as the quotient of two whole numbers|division-meaning,unit-fractions,whole-division,mixed-numbers|5.NF.B.3
fraction-multiplication|5|fractions|Multiply fractions and interpret scaling|fraction-times-whole,fraction-equivalence,mixed-numbers,multiplicative-comparison|5.NF.B.4,5.NF.B.5,5.NF.B.6
unit-fraction-division|5|fractions|Divide unit fractions by whole numbers and whole numbers by unit fractions|fraction-as-division,fraction-equivalence|5.NF.B.7
numerical-expressions|5|algebra|Interpret and evaluate grouped numerical expressions|operation-properties,whole-number-equality,multistep-whole-stories|5.OA.A.1,5.OA.A.2,5.NBT.B.7
coordinate-first-quadrant|5|geometry|Plot ordered pairs and interpret first-quadrant graphs|number-line-arithmetic,scaled-graphs,frequency-bar-graphs|5.G.A.1,5.G.A.2
related-patterns|5|algebra|Compare two numerical patterns using tables and coordinate pairs|rule-patterns,coordinate-first-quadrant,multiplicative-comparison|5.OA.B.3,6.EE.A.2
volume-cubes|5|geometry|Interpret volume as a count of unit cubes|rectangle-area|5.MD.C.3,5.MD.C.4
prism-volume|5|geometry|Calculate volume of rectangular prisms and composite solids|volume-cubes,multidigit-products|5.MD.C.5,5.MD.C.4
shape-hierarchy|5|geometry|Organize shapes into categories and subcategories|quadrilateral-categories,lines-symmetry|5.G.B.3,5.G.B.4,2.G.A.1
ratios|6|ratio|Represent a ratio and explain the quantities being compared|fraction-as-division,fraction-equivalence|6.RP.A.1,6.RP.A.2,6.RP.A.3
unit-rates|6|ratio|Compute and interpret a unit rate|ratios,decimal-arithmetic|6.RP.A.2,6.RP.A.3
ratio-tables|6|ratio|Solve equivalent-ratio problems using tables and double number lines|unit-rates|6.RP.A.3
percentages|6|ratio|Find a percentage of a quantity and recover a missing part or whole|ratio-tables,decimal-algorithms,fraction-multiplication|6.RP.A.3,4.NF.C.6,4.OA.A.3,5.NF.B.6,7.EE.B.3,7.NS.A.2,7.RP.A.3
fraction-division|6|fractions|Divide fractions and interpret quotients in context|fraction-multiplication,unit-fraction-division|6.NS.A.1,5.NF.B.7
integer-division|6|operations|Divide multidigit whole numbers efficiently|multidigit-quotients|6.NS.B.2,4.OA.A.3,5.NBT.B.6
decimal-algorithms|6|decimals|Compute accurately with multidigit decimal operations|decimal-arithmetic,integer-division|6.NS.B.3,4.MD.A.2,4.OA.A.3,5.NBT.B.5,7.EE.B.3,7.NS.A.2,7.NS.A.3
gcf-lcm|6|number|Find greatest common factors and least common multiples|factors-multiples|6.NS.B.4
signed-numbers|6|number|Use signed numbers to represent opposite quantities|number-line-arithmetic,fraction-as-division,decimal-arithmetic|6.NS.C.5,6.NS.C.6,6.NS.B.3
absolute-value|6|number|Order signed values and interpret absolute value|signed-numbers|6.NS.C.7,6.EE.B.5
coordinate-four-quadrants|6|geometry|Plot and read points with positive and negative coordinates|signed-numbers,coordinate-first-quadrant|6.NS.C.6
integer-powers|6|algebra|Evaluate whole-number powers|powers-of-ten,factors-multiples|6.EE.A.1,7.NS.A.3
variable-expressions|6|algebra|Translate and evaluate expressions with variables|numerical-expressions,integer-powers|6.EE.A.2,6.EE.B.6,7.EE.B.4
expression-properties|6|algebra|Generate equivalent expressions using algebraic properties|variable-expressions,operation-properties|6.EE.A.3,6.EE.A.4,7.EE.A.1
one-step-equations|6|algebra|Solve one-operation equations and check the solution|missing-addend,variable-expressions,missing-factor|6.EE.B.6,6.EE.B.7
simple-inequalities|6|algebra|Represent inequality solutions on a number line|signed-numbers,one-step-equations,absolute-value|6.EE.B.8,6.EE.B.5,7.EE.B.4
dependent-variables|6|algebra|Connect two related quantities in equations, tables, and graphs|coordinate-first-quadrant,variable-expressions,related-patterns|6.EE.C.9,6.EE.A.2,6.EE.B.7,7.RP.A.2
triangle-area|6|geometry|Find triangle and polygon areas by decomposition|rectangle-area,fraction-multiplication|6.G.A.1,4.MD.A.3,6.EE.B.7,6.G.A.2
fractional-prism-volume|6|geometry|Calculate prism volume with fractional side lengths|prism-volume,fraction-multiplication,fraction-division|6.G.A.2
coordinate-polygons|6|geometry|Find polygon side lengths from coordinates|coordinate-four-quadrants,absolute-value|6.G.A.3,6.NS.C.8
surface-area|6|geometry|Use nets to calculate surface area of prisms and pyramids|triangle-area|6.G.A.4,7.G.B.6
statistical-questions|6|data|Identify statistical questions and sources of variation|frequency-bar-graphs|6.SP.A.1
statistics-mean|6|data|Calculate the arithmetic mean of a finite dataset|decimal-arithmetic|6.SP.B.5
mean-median|6|data|Calculate and interpret mean, median, and range|decimal-arithmetic,statistics-mean|6.SP.A.3,6.SP.B.5
distribution-plots|6|data|Interpret dot plots, histograms, and box plots|line-plots,mean-median,frequency-bar-graphs|6.SP.B.4,6.SP.B.5
variability|6|data|Describe spread, shape, outliers, and appropriate summaries|distribution-plots,absolute-value,mean-median|6.SP.B.5
rational-unit-rates|7|ratio|Calculate unit rates involving fractional quantities|unit-rates,fraction-division|7.RP.A.1
proportional-relationships|7|ratio|Identify and represent proportional relationships|ratio-tables,dependent-variables,rational-unit-rates|7.RP.A.2,6.RP.A.3,7.RP.A.1
percent-change|7|ratio|Solve percent increase, decrease, markup, and interest problems|percentages,fraction-division,decimal-arithmetic|7.RP.A.3,6.RP.A.3
financial-literacy-elementary|5|modeling|Work out profit, cost and break-even from fixed and variable costs and tell the kinds of taxes apart|decimal-arithmetic,multistep-whole-stories|4.MD.A.2,4.OA.A.3
financial-literacy-middle|7|modeling|Compute bracket income tax, payroll and property tax, budget percents, net worth and the lowest final cost among discounts|percent-change,financial-literacy-elementary,signed-addition|7.RP.A.3,7.NS.A.3,6.RP.A.3,7.NS.A.1
signed-addition|7|number|Add and subtract signed rational numbers|signed-numbers,fraction-addition,absolute-value|7.NS.A.1,7.NS.A.3
signed-multiplication|7|number|Multiply and divide signed rational numbers|signed-addition,fraction-division|7.NS.A.2,6.NS.A.1
rational-stories|7|modeling|Solve contextual problems using signed rational arithmetic|signed-multiplication|7.NS.A.3,7.EE.B.3,7.NS.A.1
complex-fractions|7|fractions|Simplify complex fractions by dividing a simplified numerator by a simplified denominator|fraction-division,signed-multiplication|7.NS.A.3,6.NS.A.1
linear-expressions|7|algebra|Expand and factor linear expressions with rational coefficients|expression-properties,percentages,signed-addition|7.EE.A.1,7.EE.A.2,6.EE.A.2
two-step-equations|7|algebra|Construct and solve two-step equations|one-step-equations,signed-addition,signed-multiplication|7.EE.B.4
absolute-value-equations|algebra-1|algebra|Solve absolute-value equations and interpret complete real solution sets|absolute-value,two-step-equations,signed-multiplication,linear-equations,function-evaluation|SAT.advanced-math
linear-inequalities|7|algebra|Solve inequalities and interpret direction changes|simple-inequalities,signed-multiplication,linear-expressions,two-step-equations|7.EE.B.4
scale-drawings|7|geometry|Use scale factors to recover lengths and areas|proportional-relationships,area-perimeter-models|7.G.A.1
triangle-construction|7|geometry|Determine whether side and angle conditions define a triangle|angle-measure,simple-inequalities|7.G.A.2
solid-cross-sections|7|geometry|Identify plane cross-sections of solids|surface-area|7.G.A.3
circle-measurement|7|geometry|Calculate circle area and circumference|decimal-arithmetic,integer-powers,fraction-multiplication|7.G.B.4
angle-relationships|7|geometry|Solve unknown angles using supplementary, vertical, and adjacent relationships|angle-measure,two-step-equations|7.G.B.5,4.MD.C.7,7.EE.A.1,8.EE.C.7
composite-measurement|7|geometry|Find area, surface area, and volume of compound figures|surface-area,fractional-prism-volume,circle-measurement|7.G.B.6,6.G.A.1,7.G.B.4
signed-data-summaries|7|data|Calculate exact median, range, and interquartile range of signed numerical data|mean-median,decimal-arithmetic,signed-addition,absolute-value|6.SP.B.5,SAT.data,7.NS.A.1
sampling|7|data|Explain why sample selection affects population conclusions|statistical-questions,ratio-tables|7.SP.A.1,7.SP.A.2
compare-distributions|7|data|Compare centers and spread of two distributions|variability|7.SP.B.3,7.SP.B.4
probability|7|probability|Calculate simple event probabilities and compare observed frequencies|ratios|7.SP.C.5,7.SP.C.6,7.SP.C.7,7.SP.C.8
compound-probability|7|probability|Enumerate compound outcomes with tables, trees, and simulations|probability|7.SP.C.8,7.SP.C.7
irrational-numbers|8|number|Distinguish rational numbers from irrational numbers|fraction-as-division,decimal-algorithms,integer-powers,approximate-roots|8.NS.A.1,8.EE.A.2
approximate-roots|8|number|Approximate roots and compare irrational values|integer-powers,decimal-algorithms|8.NS.A.2,8.EE.A.2,6.NS.C.7
exponent-laws|8|algebra|Simplify expressions with integer exponents|integer-powers,signed-multiplication,signed-addition,fraction-division|8.EE.A.1
scientific-notation|8|number|Represent, compare, and calculate very large or small quantities|exponent-laws,powers-of-ten|8.EE.A.3,8.EE.A.4
slope|8|algebra|Find and interpret slope from points, tables, and graphs|proportional-relationships,coordinate-four-quadrants,signed-multiplication|8.EE.B.5,8.EE.B.6,8.F.B.4
linear-equations|8|algebra|Solve linear equations with variables on both sides|two-step-equations,linear-expressions|8.EE.C.7,6.EE.B.5,7.EE.B.4
linear-systems|8|algebra|Solve a pair of linear equations and interpret intersections|linear-equations,slope|8.EE.C.8,8.EE.C.7
function-notation|8|functions|Determine whether a relation assigns one output per input|dependent-variables|8.F.A.1
compare-functions|8|functions|Compare function behavior across tables, graphs, and equations|function-notation,slope|8.F.A.2,8.F.A.3,8.F.B.4
linear-models|8|modeling|Construct a linear function and interpret its rate and initial value|slope,compare-functions,linear-equations|8.F.B.4,4.OA.A.3,7.EE.B.4,8.EE.C.7,8.EE.C.8,8.F.A.3
qualitative-graphs|8|functions|Describe increase, decrease, and linearity in graphs|coordinate-first-quadrant|8.F.B.5
rigid-motions|8|geometry|Describe translations, rotations, and reflections on coordinates|coordinate-four-quadrants,signed-addition|8.G.A.1,8.G.A.2,8.G.A.3
dilations-similarity|8|geometry|Use dilations and rigid motions to establish similarity|rigid-motions,scale-drawings|8.G.A.4,8.G.A.3
triangle-angle-theorems|8|geometry|Reason about triangle sums, exterior angles, and parallel lines|angle-relationships,linear-equations|8.G.A.5,7.G.B.5,8.EE.C.7
pythagorean-theorem|8|geometry|Explain and apply the Pythagorean relationship|approximate-roots,triangle-area|8.G.B.6,8.G.B.7
coordinate-distance|8|geometry|Find distance between two coordinate points|pythagorean-theorem,coordinate-polygons|8.G.B.8
curved-solid-volume|8|geometry|Find volumes of cylinders, cones, and spheres|circle-measurement,prism-volume,approximate-roots|8.G.C.9
scatterplots|8|data|Interpret associations and fit an informal trend line|coordinate-four-quadrants,linear-models|8.SP.A.1,8.SP.A.2,8.SP.A.3,8.F.B.4
two-way-tables|8|data|Use relative frequencies to investigate association|probability,percentages|8.SP.A.4
units-and-precision|algebra-1|modeling|Choose units and justify precision in quantitative models|measurement-conversions,rational-unit-rates,percentages,decimal-place-value|HSN,HSM,SAT.data,6.RP.A.3,7.RP.A.3
expression-structure|algebra-1|algebra|Interpret terms, factors, and equivalent forms in context|linear-expressions,factor-quadratics|HSA,SAT.advanced-math,8.F.B.4
formula-rearrangement|algebra-1|algebra|Rearrange formulas to isolate a chosen variable|linear-equations|HSA,SAT.algebra,7.EE.B.4,8.EE.C.7
linear-equation-modeling|algebra-1|modeling|Construct linear equations from constraints and explain solutions|linear-models,linear-equations|HSA,HSM,SAT.algebra,6.RP.A.3,7.EE.B.3,7.EE.B.4,8.F.B.4
systems-modeling|algebra-1|modeling|Model simultaneous constraints with equations and inequalities|linear-systems,linear-inequalities,linear-equation-modeling,inequality-regions|HSA,SAT.algebra,8.EE.C.8
function-domain-range|algebra-1|functions|Identify valid inputs and outputs including contextual restrictions|function-notation,simple-inequalities|HSF,8.F.A.1
function-evaluation|algebra-1|functions|Evaluate and interpret function notation|variable-expressions,function-notation|HSF,SAT.algebra
piecewise-functions|algebra-1|functions|Interpret piecewise and absolute-value functions|function-domain-range,function-evaluation|HSF,SAT.advanced-math
arithmetic-sequences|algebra-1|functions|Translate arithmetic sequences between recursive and explicit rules|linear-models,function-evaluation|HSF
geometric-sequences|algebra-1|functions|Translate geometric sequences between recursive and explicit rules|exponent-laws,percent-change,arithmetic-sequences|HSF
polynomial-arithmetic|algebra-1|algebra|Add, subtract, and multiply polynomials|expression-properties,exponent-laws|HSA,SAT.advanced-math,6.EE.A.2
factor-quadratics|algebra-1|algebra|Factor quadratic expressions using structure and products|polynomial-arithmetic,gcf-lcm|HSA,SAT.advanced-math
quadratic-equations|algebra-1|algebra|Solve quadratic equations and check their real solutions|factor-quadratics,approximate-roots,two-step-equations|HSA,SAT.advanced-math
complete-square|algebra-1|algebra|Rewrite quadratics by completing the square|quadratic-equations,polynomial-arithmetic|HSA,SAT.advanced-math
quadratic-formula|algebra-1|algebra|Use the quadratic formula and interpret the discriminant|complete-square|HSA,SAT.advanced-math
quadratic-graphs|algebra-1|functions|Relate zeros, vertex, symmetry, and intercepts to quadratic forms|quadratic-equations,function-domain-range,function-evaluation|HSF,SAT.advanced-math
quadratic-minimum|algebra-1|functions|Find the minimum value of an upward-opening quadratic|quadratic-graphs|HSF,SAT.advanced-math
exponential-models|algebra-1|functions|Build exponential models and compare them with linear models|geometric-sequences,percent-change,function-evaluation,function-domain-range|HSF,SAT.advanced-math
residuals-correlation|algebra-1|data|Interpret residuals, association, and limits of correlation|scatterplots|HSS,SAT.data
geometric-definitions|geometry|geometry|Use precise definitions of geometric objects and relations|angle-relationships,triangle-angle-theorems|HSG
geometric-proof|geometry|reasoning|Form and judge conditional statements and choose the reason for a step|geometric-definitions,triangle-angle-theorems|HSG
congruence-criteria|geometry|geometry|Justify triangle congruence with transformations and criteria|rigid-motions,geometric-proof,transformation-invariants|HSG
similarity-proofs|geometry|geometry|Justify triangle similarity and proportional side relationships|dilations-similarity,geometric-proof,congruence-criteria|HSG,SAT.geometry,8.G.A.4
geometric-constructions|geometry|geometry|Construct bisectors, perpendiculars, and parallel lines with justified steps|geometric-definitions|HSG
right-triangle-trigonometry|geometry|trigonometry|Use sine, cosine, and tangent ratios to solve right triangles|similarity-proofs,pythagorean-theorem|HSG,SAT.geometry
special-right-triangles|geometry|trigonometry|Derive and use special right-triangle side ratios|pythagorean-theorem,similarity-proofs|HSG,SAT.geometry,8.G.B.7
circle-theorems|geometry|geometry|Relate chords, tangents, arcs, and inscribed angles|geometric-proof,similarity-proofs,slope-proofs,pythagorean-theorem,triangle-angle-theorems|HSG,SAT.geometry,8.G.B.7
arc-sector-measure|geometry|geometry|Calculate arc length and sector area|circle-measurement,circle-similarity,circle-theorems|HSG,SAT.geometry,7.G.B.4
circle-equations|geometry|geometry|Interpret and construct coordinate equations of circles|coordinate-distance,complete-square|HSG,SAT.geometry
coordinate-proofs|geometry|geometry|Use slopes, distances, and midpoints to prove geometric claims|slope,coordinate-distance,geometric-proof,slope-proofs,parallelogram-proofs|HSG
geometric-modeling|geometry|modeling|Choose geometric models for design, density, and measurement problems|composite-measurement,curved-solid-volume,special-right-triangles,pythagorean-theorem|HSG,HSM,7.G.B.6,8.G.B.7
conditional-probability|geometry|probability|Calculate conditional probabilities from tables and sample spaces|compound-probability,two-way-tables,event-sets|HSS,SAT.data
independent-events|geometry|probability|Decide whether two events are independent and find probabilities of independent events|conditional-probability,probability-addition|HSS,SAT.data
rational-exponents|algebra-2|algebra|Connect rational exponents and radicals|exponent-laws,approximate-roots,factors-multiples|HSN,SAT.advanced-math
square-root-equations|algebra-2|algebra|Isolate a square root and solve an equation with a constant right side|rational-exponents,linear-equations|HSA,SAT.advanced-math
radical-equations|algebra-2|algebra|Solve radical equations and reject extraneous candidates|square-root-equations,quadratic-equations,polynomial-arithmetic|HSA,SAT.advanced-math
complex-numbers|algebra-2|number|Calculate with complex numbers and solve quadratics over them|quadratic-formula,polynomial-arithmetic|HSN
polynomial-division|algebra-2|algebra|Divide polynomials and interpret quotient and remainder|polynomial-arithmetic,function-evaluation|HSA
polynomial-zeros|algebra-2|algebra|Connect factors, zeros, and polynomial graphs|polynomial-division,quadratic-equations,quadratic-graphs|HSA,HSF,SAT.advanced-math
rational-expression-domain|algebra-1|algebra|Find inputs excluded by a rational expression’s denominator|linear-equations,function-domain-range,quadratic-equations|HSA
rational-expressions|algebra-2|algebra|Operate on rational expressions while retaining domain restrictions|rational-expression-domain,factor-quadratics,polynomial-division|HSA,SAT.advanced-math
rational-equation-one-denominator|algebra-2|algebra|Solve a rational equation with one variable denominator|rational-expression-domain,linear-equations|HSA,SAT.advanced-math
rational-equations|algebra-2|algebra|Solve rational equations and check excluded values|rational-expressions,rational-equation-one-denominator,quadratic-equations|HSA,SAT.advanced-math
nonlinear-intersection-reading|algebra-2|algebra|Read shared points of a line and parabola as simultaneous solutions|graph-solution-sets,quadratic-graphs,linear-systems|HSA
nonlinear-systems|algebra-2|algebra|Solve systems involving linear and nonlinear relations|nonlinear-intersection-reading,linear-systems,quadratic-equations,circle-equations|HSA,SAT.advanced-math
nonlinear-intersection-count|algebra-2|algebra|Count distinct real intersections by reducing a system to a quadratic|nonlinear-systems,quadratic-formula|HSA
function-transformations|algebra-2|functions|Describe shifts, scales, reflections, and symmetry of functions|quadratic-graphs,piecewise-functions|HSF,SAT.advanced-math
function-composition|algebra-2|functions|Compose functions and determine valid inputs|function-domain-range,function-evaluation,polynomial-arithmetic|HSF
inverse-functions|algebra-2|functions|Find inverses and restrict domains where needed|function-composition,formula-rearrangement|HSF
logarithms|algebra-2|functions|Use logarithms as inverses of exponential functions|exponential-models,inverse-functions,rational-exponents,function-transformations|HSF
logarithm-properties|algebra-2|functions|Rewrite and evaluate logarithms with the product, quotient, and power rules and change of base|logarithms,exponent-laws|
exponential-equations|algebra-2|algebra|Solve exponential and logarithmic equations with domain checks|logarithms,logarithm-properties,exponent-laws|HSF
sequence-sums|algebra-2|functions|Write a sum in sigma notation and find finite and infinite geometric sums|geometric-sequences,arithmetic-sequences|HSA
radians-unit-circle|algebra-2|trigonometry|Connect radians, arc length, and unit-circle coordinates|arc-sector-measure,special-right-triangles,right-triangle-trigonometry|HSF,SAT.geometry
trigonometric-graphs|algebra-2|trigonometry|Interpret period, amplitude, phase, and midline|radians-unit-circle,function-transformations|HSF
normal-distributions|algebra-2|data|Use mean and standard deviation to interpret normal models|statistical-summary-comparison|HSS
study-design|algebra-2|data|Distinguish observational studies, experiments, and sampling designs|causal-claims|HSS,SAT.data
statistical-inference|algebra-2|data|Interpret sampling variability, margin of error, and supported claims|study-design,sampling,simulation-model-checks|HSS,SAT.data,7.SP.A.2
expected-value|algebra-2|probability|Weight each outcome by its probability to find a long-run average or an expected net gain|statistics-mean,probability|HSS
polynomial-behavior|precalculus|functions|Analyze polynomial end behavior, multiplicities, and turning behavior|polynomial-zeros,qualitative-graphs|HSF
rational-function-behavior|precalculus|functions|Analyze holes, asymptotes, intercepts, and domain of rational functions|rational-expressions,function-domain-range|HSF
inverse-trigonometry|precalculus|trigonometry|Interpret inverse trigonometric functions with restricted domains|inverse-functions,trigonometric-graphs,special-angle-values|HSF
trigonometric-identities|precalculus|trigonometry|Establish and use Pythagorean and angle-sum identities|radians-unit-circle,special-angle-values,pythagorean-theorem|HSF
trigonometric-equations|precalculus|trigonometry|Solve trigonometric equations on specified intervals|inverse-trigonometry,trigonometric-symmetry,periodic-modeling|HSF
oblique-triangles|precalculus|trigonometry|Use the laws of sines and cosines with ambiguity checks|right-triangle-trigonometry,triangle-law-proofs|HSG
vectors|precalculus|number|Represent, add, and scale vectors and interpret components|coordinate-distance,right-triangle-trigonometry|HSN
matrices|precalculus|number|Perform matrix operations and represent linear transformations|matrix-data|HSN
complex-plane|precalculus|number|Represent complex values geometrically and interpret operations|complex-numbers,radians-unit-circle|HSN
conic-sections|precalculus|geometry|Connect conic equations to geometric definitions|circle-equations,complete-square|HSG
parametric-models|precalculus|modeling|Describe motion using paired functions of a parameter|function-composition,vectors,formula-rearrangement|HSM
polar-coordinates|precalculus|trigonometry|Translate between polar and Cartesian coordinates|radians-unit-circle,coordinate-distance,circle-equations,special-angle-values|
model-validation|precalculus|modeling|Compare model predictions to evidence and communicate limitations|regression-interpretation,linear-models|HSM
counting-arithmetic|1|operations|Connect counting forward and backward to addition and subtraction|count-to-100,addition-within-10|1.OA.C.5,1.OA.C.6
mental-tens-hundreds|2|operations|Mentally add or subtract ten or one hundred within one thousand|hundreds-place-value,ten-more-less|2.NBT.B.8
fraction-plot-arithmetic|4|data|Make line plots of fractional measurements and add or subtract the lengths they show|fraction-line-plots,like-fraction-addition|4.MD.B.4,3.MD.B.4,4.NF.B.3,5.MD.B.2,6.SP.B.5
frequency-bar-graphs|4|data|Build frequency tables and answer multi-step questions from frequency tables and scaled bar graphs|picture-bar-graphs,scaled-graphs|3.MD.B.3
measurement-conversions|5|measurement|Convert measurements within one system in multistep problems|unit-conversion,decimal-arithmetic,powers-of-ten|5.MD.A.1,4.MD.A.1,4.MD.A.2,4.MD.A.3,5.NBT.B.7,6.RP.A.3
fraction-plot-computation|5|data|Use fraction operations to solve problems from measurement line plots|fraction-plot-arithmetic,fraction-addition,unit-fraction-division|5.MD.B.2
complex-conjugates|precalculus|number|Use conjugates to compute complex quotients and moduli|complex-numbers|
complex-distance|precalculus|number|Find complex-plane distances and midpoints using differences and averages|complex-plane|
complex-factorization|precalculus|algebra|Extend factorization identities to complex coefficients|complex-numbers,polynomial-arithmetic|
fundamental-theorem-algebra|precalculus|algebra|Explain polynomial root existence and verify the quadratic case|complex-factorization,polynomial-zeros|
model-quantities|algebra-1|modeling|Define measurable quantities and their roles before constructing a model|units-and-precision,dependent-variables|
number-system-closure|algebra-1|reasoning|Justify rational and irrational sums and products including nonzero restrictions|irrational-numbers|
vector-modeling|precalculus|modeling|Resolve and combine velocity or force quantities with vectors|vectors|8.G.B.7
matrix-data|algebra-2|number|Organize quantities in matrices and interpret rows, columns, and entries|two-way-tables|
matrix-properties|precalculus|reasoning|Demonstrate matrix noncommutativity and justify associative and distributive operations|matrices|
matrix-inverses|precalculus|algebra|Use identity matrices and determinants to determine and compute inverses|matrices|
matrix-transformations|precalculus|geometry|Apply matrices to vectors and connect determinants with area changes|matrices,vectors,rigid-motions|
polynomial-identities|algebra-2|reasoning|Prove polynomial identities and use them to establish numerical relationships|polynomial-arithmetic|
binomial-theorem|precalculus|algebra|Expand integer powers of binomials using combinatorial coefficients|polynomial-arithmetic,permutations-combinations|
nonlinear-equation-modeling|algebra-2|modeling|Construct quadratic and exponential models with valid contextual domains|quadratic-equations,exponential-models,quadratic-graphs|
equation-reasoning|algebra-1|reasoning|Justify each equation transformation by equality-preserving operations|linear-equations|8.EE.C.7
symbolic-linear-constraints|algebra-1|algebra|Solve linear equations and inequalities with literal coefficients and state exceptional cases|linear-equations,linear-inequalities,linear-systems,formula-rearrangement|8.EE.C.7
elimination-proof|algebra-1|reasoning|Prove that elimination preserves a linear system's solution set|linear-systems,equation-reasoning|
matrix-systems|precalculus|algebra|Represent systems as matrix equations and solve using inverses where possible|matrix-inverses,linear-systems|
graph-solution-sets|algebra-1|algebra|Interpret equation graphs as all ordered pairs satisfying the equation|coordinate-four-quadrants,linear-equations|
graphical-equation-solving|algebra-2|algebra|Approximate intersections using graphs, tables, and successive refinement|graph-solution-sets,quadratic-graphs,piecewise-functions,rational-expression-domain,logarithms,nonlinear-intersection-reading|
inequality-regions|algebra-1|algebra|Graph intersecting half-planes with correct boundary inclusion|linear-inequalities,slope,graph-solution-sets|
average-rate-change|algebra-1|functions|Calculate and interpret interval-average rates from graphs, tables, and formulas|slope,function-evaluation|
cross-representation-comparison|algebra-2|functions|Compare nonlinear functions given by different representations|compare-functions,quadratic-graphs,average-rate-change,exponential-models,rational-expression-domain|
growth-comparison|algebra-1|functions|Justify linear versus exponential growth and compare eventual polynomial growth|exponential-models,linear-models|
special-angle-values|precalculus|trigonometry|Derive exact special-angle values and related quadrant values geometrically|special-right-triangles,radians-unit-circle|
trigonometric-symmetry|precalculus|trigonometry|Explain odd, even, and periodic trigonometric relationships using the unit circle|radians-unit-circle|
periodic-modeling|algebra-2|modeling|Choose trigonometric models with appropriate amplitude, frequency, and midline|trigonometric-graphs|
circle-similarity|geometry|reasoning|Prove circle similarity using translations and dilation|similarity-proofs,dilation-properties|8.G.A.3,8.G.A.4
triangle-circles|geometry|geometry|Construct triangle incircles and circumcircles and prove cyclic angle properties|geometric-constructions,circle-theorems,triangle-proofs|8.G.B.7
tangent-construction|geometry|geometry|Construct tangents from an exterior point and justify perpendicular radii|geometric-constructions,circle-theorems,pythagorean-theorem|8.G.B.7
transformation-invariants|geometry|geometry|Define plane motions and compare distance and angle preservation|rigid-motions,geometric-definitions,rigid-motion-properties|8.G.A.3
polygon-symmetries|geometry|geometry|Describe rotations and reflections preserving a polygon|rigid-motions|
transformation-constructions|geometry|geometry|Construct transformed figures and describe compositions carrying one figure to another|transformation-invariants|8.G.A.2,8.G.A.3
line-angle-proofs|geometry|reasoning|Prove vertical-angle, parallel-line, and perpendicular-bisector relationships|geometric-proof|
triangle-proofs|geometry|reasoning|Prove triangle-angle, base-angle, midsegment, and median relationships|geometric-proof,congruence-criteria,line-angle-proofs,parallelogram-proofs|
parallelogram-proofs|geometry|reasoning|Prove and use side, angle, and diagonal properties of parallelograms, rectangles, and trapezoids|geometric-proof,congruence-criteria,line-angle-proofs|7.G.B.5
inscribed-polygons|geometry|geometry|Construct equilateral triangles, squares, and regular hexagons in circles|geometric-constructions,circle-theorems|
measurement-formula-proofs|geometry|reasoning|Justify circle, cylinder, cone, and pyramid formulas using dissection and comparison|geometric-proof,circle-measurement,curved-solid-volume|7.G.B.4
cavalieri-principle|geometry|reasoning|Use equal cross-sectional areas to justify solid volumes including spheres|measurement-formula-proofs,pythagorean-theorem|
solid-volume-models|geometry|modeling|Solve contextual cylinder, pyramid, cone, and sphere volume problems|curved-solid-volume,units-and-precision,density-modeling|7.G.B.6,8.G.C.9
sections-and-revolutions|geometry|geometry|Relate plane slices and rotations of plane figures to three-dimensional solids|solid-cross-sections,curved-solid-volume|8.G.C.9
parabola-locus|geometry|geometry|Derive a parabola equation from equal focus and directrix distances|coordinate-distance,quadratic-graphs|
slope-proofs|geometry|reasoning|Prove parallel and perpendicular slope criteria and construct corresponding lines|linear-equation-modeling,congruence-criteria,slope|
segment-division|geometry|geometry|Find a directed segment's internal or external proportional division point|ratios,slope,signed-multiplication|
coordinate-measurement|geometry|geometry|Use coordinates to compute polygon perimeters and areas|coordinate-distance,triangle-area|
density-modeling|geometry|modeling|Model density using area or volume with consistent units|units-and-precision,geometric-modeling|
geometric-design|geometry|modeling|Construct and compare geometric designs under stated constraints|geometric-modeling,area-perimeter-models|7.G.B.6
dilation-properties|geometry|geometry|Investigate how dilation changes lengths, lines, and parallelism|dilations-similarity,linear-models|8.G.A.3
similarity-theorems|geometry|reasoning|Prove proportional-side and Pythagorean results using triangle similarity|similarity-proofs|
complementary-trigonometry|geometry|trigonometry|Explain and use sine cosine relationships for complementary angles|right-triangle-trigonometry,triangle-angle-theorems|
trigonometric-area|precalculus|trigonometry|Derive and apply the two-sides-and-included-angle triangle area formula|right-triangle-trigonometry,triangle-area|
triangle-law-proofs|precalculus|reasoning|Derive sine and cosine laws and justify their applicability|trigonometric-area,pythagorean-theorem|
event-sets|geometry|probability|Represent unions, intersections, and complements within a sample space|compound-probability,two-way-tables,set-operations|
probability-addition|geometry|probability|Calculate unions using addition with an overlap correction|event-sets|
probability-multiplication|precalculus|probability|Apply conditional product rules and interpret joint-event probabilities|conditional-probability,fraction-multiplication|
permutations-combinations|precalculus|probability|Count ordered and unordered selections to compute compound probabilities|compound-probability,discrete-counting|
simulation-model-checks|algebra-2|data|Simulate a proposed random process and assess consistency with observations|probability,sampling,distribution-plots|
sampling-margin-error|algebra-2|data|Estimate population means or proportions and simulate sampling margins of error|statistical-inference,simulation-model-checks|
randomization-tests|algebra-2|data|Use randomization simulations to compare treatments and assess observed differences|study-design,simulation-model-checks|
statistical-report-critique|algebra-2|reasoning|Evaluate reports for sampling bias, uncertainty, and unsupported causal claims|statistical-inference,study-design|
statistical-summary-comparison|algebra-1|data|Compare distribution shapes, center, IQR, and standard deviation with outlier context|compare-distributions|
categorical-association|algebra-1|data|Interpret joint, marginal, and conditional relative frequencies in two-way tables|two-way-tables|
regression-interpretation|algebra-1|data|Interpret fitted slopes and intercepts using quantities and units in context|linear-models,scatterplots,residuals-correlation|
causal-claims|algebra-1|reasoning|Distinguish association from evidence that supports a causal explanation|sampling,scatterplots|
random-variables|precalculus|probability|Define a numerical random variable and graph its probability distribution|compound-probability,distribution-plots,probability-addition|
theoretical-distributions|precalculus|probability|Construct theoretical discrete distributions and compute their expectations|random-variables,expected-value,probability-multiplication|
empirical-distributions|precalculus|probability|Estimate distributions from observed frequencies and compute expectations|random-variables,expected-value|
fair-random-decisions|precalculus|probability|Design random selection procedures and justify fairness|probability,compound-probability|7.SP.C.7
decision-strategies|precalculus|modeling|Compare uncertain strategies using probabilities, payoffs, and model assumptions|expected-value|
build-and-draw-shapes|K|geometry|Build shapes from sticks for sides and balls for corners and judge whether a drawing is a closed straight-sided shape|name-shapes|K.G.B.5
represent-join-separate|K|operations|Show joining and taking away with pictures, expressions and equations, and read a picture or story as a number sentence|addition-within-10,subtraction-within-10|K.OA.A.1
composite-shapes|1|geometry|Put flat and solid shapes together and name the composite shape they make|compose-shapes,shape-attributes|1.G.A.2
turn-around-facts|1|operations|Use a known addition fact to know its turnaround and see that subtraction does not turn around|addition-within-20,number-bonds|1.OA.B.3
explain-strategies|2|operations|Explain why addition and subtraction strategies work using place value and properties of operations|regroup-hundreds,mental-tens-hundreds|2.NBT.B.9
area-by-counting-squares|3|geometry|Measure area by counting unit squares in standard and improvised units|arrays,measure-equal-units|3.MD.C.5,3.MD.C.6
describe-distributions|6|data|Describe a data distribution by its measured attribute, collection procedure, units, center, spread and overall shape|statistical-questions,line-plots,mean-median|6.SP.A.2,6.SP.B.5
rigid-motion-properties|8|geometry|Verify by measuring that slides, flips and turns keep lengths, angles and parallel lines|rigid-motions,slope,coordinate-distance|8.G.A.1
paired-records|4|data|Count direct neighbors from a list of paired names|categorical-data|
graph-links|7|geometry|Identify the endpoints and direction of an edge|paired-records|
graph-components|8|geometry|Trace links in either direction and distinguish reachable vertices from separate components|graph-links|
graph-cycles|algebra-1|geometry|Test whether the next link closes a cycle or connects separate components|graph-components|
graph-traversal|geometry|geometry|Distinguish a tour of vertices from a tour of edges|graph-components,discrete-counting|
graph-coloring|geometry|geometry|Assign colors or times under pairwise conflicts and justify a minimum|graph-components,odd-and-even|
tree-counting|algebra-2|geometry|Count the sets of links that preserve connectivity without cycles|graph-cycles,discrete-counting|
rooted-trees|algebra-2|geometry|Count decision points and outcomes in rooted trees|integer-powers,discrete-counting|
route-length|algebra-1|geometry|Calculate total length along a path and compare alternatives|graph-links,addition-within-100,multiple-addends|
tour-algorithms|algebra-2|geometry|Compare a nearest-neighbor tour with the least-cost circuit through all vertices|route-length,graph-traversal|
graph-matrix|algebra-2|geometry|Use rows and columns of directed link counts to calculate degrees|graph-links,two-way-tables,matrix-data|
discrete-sorting|algebra-1|algebra|Track comparisons and swaps as adjacent entries are sorted|discrete-iteration,compare-two-digit|
discrete-packing|algebra-1|algebra|Assign whole items to containers in order and check capacity bounds|discrete-iteration,multistep-whole-stories|
spanning-trees|algebra-2|geometry|Connect all vertices at minimum total cost while avoiding cycles|graph-cycles,route-length|
project-timing|algebra-1|algebra|Compute earliest times for dependent tasks with parallel branches|graph-links,elapsed-time|
critical-paths|algebra-2|algebra|Find the critical path and allowable delays in parallel work|project-timing|
logic-statements|8|algebra|Translate propositions, evaluate logical operations and negate quantified claims|finite-sets,two-way-tables|
logic-equivalence|algebra-1|algebra|Use truth assignments to compare implications and other statements|logic-statements|
logic-inference|geometry|algebra|Distinguish valid conclusions from fallacies|logic-equivalence|
logic-proof|precalculus|algebra|Construct and check a chain of justifications|logic-inference|
logic-induction|precalculus|algebra|Connect an initial case to a general inductive step|logic-proof,discrete-sequences,polynomial-arithmetic|
finite-sets|7|data|Check containment, compare finite sets and count subsets|compound-probability|
set-operations|algebra-1|data|Combine sets, interpret events and reason from overlaps|finite-sets|
set-relations|algebra-2|algebra|Analyze finite mappings, uniqueness and inverse images|finite-sets,function-notation,function-domain-range|
set-equivalence|geometry|algebra|Partition a set into nonempty disjoint classes|finite-sets,integer-division|
set-identities|precalculus|algebra|Use membership reasoning to verify identities and properties of relations|set-operations,logic-inference,set-equivalence|
discrete-counting|algebra-1|probability|Count disjoint cases, successive choices and restricted arrangements|compound-probability|
discrete-feasibility|algebra-2|algebra|Model limits and test whole-number solutions against all constraints|linear-inequalities,systems-modeling|
discrete-optimization|precalculus|algebra|Compare objective values on a two-variable feasible region|discrete-feasibility,inequality-regions,systems-modeling|
discrete-sequences|algebra-2|functions|Build arithmetic and geometric models and determine their allowed indices|arithmetic-sequences,geometric-sequences|
discrete-recursion|precalculus|functions|Use initial conditions, recursive rules and finite differences|discrete-sequences|
discrete-iteration|algebra-1|algebra|Track successive states and identify a stopping point|numerical-expressions,gcf-lcm,integer-division|
discrete-symmetry|geometry|geometry|Analyze the effects of rotations, reflections and translations|rigid-motions,polygon-symmetries|
election-tallies|algebra-1|data|Read preferences, approval totals and majority thresholds|frequency-bar-graphs|
election-fairness|precalculus|data|Compare outcomes under different rules and analyze majority cycles|voting-methods|
voting-power|algebra-2|data|Find pivotal voters, winning coalitions and dummy voters|election-tallies,finite-sets|
allocation-bounds|algebra-2|number|Balance compensation for indivisible goods and test caps on shares|discrete-feasibility,fa-budget,statistics-mean|
graph-structure|precalculus|reasoning|Read edges, compare degrees, analyze regions and partition edges into trails|graph-components,graph-cycles,graph-traversal|
network-optimization|precalculus|modeling|Minimize total travel between two stops|route-length|
finite-algorithms|precalculus|reasoning|Count recursive possibilities, bound binary search and test greedy strategies|discrete-iteration,discrete-recursion|
logical-arguments|precalculus|reasoning|Evaluate compound statements and test implications and universal claims|logic-statements,logic-equivalence|
voting-methods|precalculus|data|Interpret ranked votes under point scoring, elimination and pairwise comparison|election-tallies|
seat-allocation|precalculus|number|Compare quotas, largest remainders and divisor methods|proportional-relationships,allocation-bounds|
fair-division|precalculus|modeling|Test fairness and calculate equal-value cuts and cash settlements|unit-rates,allocation-bounds|
`;

/** Words the humanized id keeps capitalised. Titles below are the
 * display names; this list is only the fallback for an id with no title. */
const titleWords: Record<string, string> = {
  cavalieri: "Cavalieri",
  pythagorean: "Pythagorean",
  gcf: "GCF",
  lcm: "LCM",
};
/** Display titles. Every skill has one. A title is editorial prose, never
 * the id with the hyphens turned into spaces. */
const skillTitles: Record<string, string> = {
  ...Object.fromEntries(
    additionalSkills.map((skill) => [skill.id, skill.title]),
  ),
  "paired-records": "Reading pairs in a list",
  "graph-links": "Reading directed links",
  "graph-components": "Connected groups",
  "graph-cycles": "Recognizing cycles",
  "graph-traversal": "Visits and trail use",
  "graph-coloring": "Coloring conflict graphs",
  "tree-counting": "Counting spanning trees",
  "rooted-trees": "Rooted and binary trees",
  "route-length": "Comparing paths",
  "tour-algorithms": "Comparing tours",
  "graph-matrix": "Tables of directed links",
  "discrete-sorting": "Comparisons and swaps",
  "discrete-packing": "Packing under a limit",
  "spanning-trees": "Minimum spanning trees",
  "project-timing": "Project start and finish times",
  "critical-paths": "Critical paths and slack",
  "logic-statements": "Statements and truth values",
  "logic-equivalence": "Logical equivalence",
  "logic-inference": "Valid inference",
  "logic-proof": "Proof and contradiction",
  "logic-induction": "Inductive steps",
  "finite-sets": "Finite sets and subsets",
  "set-operations": "Combining sets",
  "set-relations": "Relations and inverses",
  "set-equivalence": "Equivalence classes",
  "set-identities": "Proofs about sets and relations",
  "discrete-counting": "Counting by cases and stages",
  "discrete-feasibility": "Feasible plans",
  "discrete-optimization": "Linear optimization",
  "discrete-sequences": "Sequences in context",
  "discrete-recursion": "Recursive processes",
  "discrete-iteration": "Repeating a procedure",
  "discrete-symmetry": "Symmetries and repeating patterns",
  "election-tallies": "Counting votes",
  "election-fairness": "Fairness in elections",
  "voting-power": "Measuring voting power",
  "allocation-bounds": "Allocations with limits",
  "graph-structure": "Graphs, degrees and trails",
  "network-optimization": "Shortest routes",
  "finite-algorithms": "Recurrences, search and greedy choices",
  "logical-arguments": "Truth tables and counterexamples",
  "voting-methods": "Comparing voting rules",
  "seat-allocation": "Apportioning whole seats",
  "fair-division": "Dividing by subjective value",
  "count-to-20": "Counting objects to 20",
  "count-to-100": "Counting by ones and by tens",
  "write-numerals": "Numerals through 20",
  "compare-small-groups": "Comparing two groups by matching",
  "compare-numerals": "Ordering numbers through 10",
  "addition-within-10": "Adding within 10",
  "subtraction-within-10": "Subtracting within 10",
  "number-bonds": "Number bonds to 10",
  "make-ten": "Making 10",
  "facts-within-5": "Addition and subtraction facts within 5",
  "teen-place-value": "Teen numbers as a ten and ones",
  "compare-attributes": "Comparing length, weight, and capacity",
  "sort-and-count": "Sorting and counting",
  "name-shapes": "Naming shapes",
  "compose-shapes": "Composing shapes",
  "addition-within-20": "Adding within 20",
  "subtraction-within-20": "Subtracting within 20",
  "addition-stories": "Equations for addition and subtraction stories",
  "three-addends": "Adding three numbers",
  equality: "The meaning of the equal sign",
  "missing-addend": "Finding a missing number",
  "tens-and-ones": "Reading and writing tens and ones",
  "compare-two-digit": "Compare two-digit numbers",
  "add-two-digit": "Add ones or tens to a two-digit number",
  "ten-more-less": "Ten more and ten less",
  "measure-equal-units": "Measuring length with equal units",
  "clock-half-hours": "Telling time to the half-hour",
  "categorical-data": "Reading a categorical graph",
  "halves-and-quarters": "Halves and quarters of a whole",
  "shape-attributes": "Defining attributes of shapes",
  "hundreds-place-value": "Hundreds, tens, and ones",
  "skip-counting": "Skip-counting",
  "compare-three-digit": "Comparing three-digit numbers",
  "addition-within-100": "Adding within 100",
  "subtraction-within-100": "Subtracting within 100",
  "regroup-hundreds": "Regrouping within 1,000",
  "multiple-addends": "Adding several two-digit numbers",
  "two-step-stories": "One- and two-step word problems",
  "addition-facts": "Addition and subtraction facts",
  "odd-and-even": "Odd and even numbers",
  arrays: "Rectangular arrays",
  "ruler-measurement": "Measuring length with a ruler",
  "number-line-arithmetic": "Sums and differences on a number line",
  "clock-five-minutes": "Telling time to five minutes",
  "clock-minutes": "Telling time to the minute",
  "money-values": "Coins and bills",
  "line-plots": "Line plots of lengths",
  "picture-bar-graphs": "Picture graphs and bar graphs",
  "thirds-and-partitions": "Halves, thirds, and quarters",
  "polygon-properties": "Sides, angles, and faces",
  "multiplication-meaning": "Multiplication as equal groups",
  "multiplication-facts": "One-digit multiplication facts",
  "division-meaning": "Division as sharing and grouping",
  "division-facts": "Quotients from related facts",
  "missing-factor": "Missing factors and quotients",
  "multiplication-division-equality":
    "Equal multiplication and division equations",
  "whole-number-equality": "Equal equations with the four operations",
  "operation-properties": "Properties of addition and multiplication",
  "multiplicative-stories": "Multiplication and division word problems",
  "multi-operation-stories": "Multi-operation word problems",
  "arithmetic-patterns": "Patterns in the operations",
  "round-whole-numbers": "Rounding whole numbers",
  "add-subtract-thousands": "Adding and subtracting within 1,000",
  "multiply-tens": "Multiplying by a multiple of 10",
  "unit-fractions": "Unit fractions of a whole",
  "fraction-model": "Fractions shown by a model",
  "fractions-number-line": "Fractions on a number line",
  "equivalent-fractions": "Recognizing equivalent fractions",
  "compare-fractions": "Comparing fractions",
  "elapsed-time": "Finding elapsed time",
  "mass-volume": "Mass and liquid volume",
  "scaled-graphs": "Reading scaled picture and bar graphs",
  "fraction-line-plots": "Line plots with fractional lengths",
  "rectangle-area": "Area of a rectangle",
  perimeter: "Perimeter of a polygon",
  "quadrilateral-categories": "Classifying quadrilaterals",
  "partition-area": "Fractions of an area",
  "multiplicative-comparison": "Additive and multiplicative comparison",
  "multistep-whole-stories": "Multi-step word problems",
  "factors-multiples": "Factors, multiples, primes, and composites",
  "rule-patterns": "Patterns that follow a rule",
  "large-place-value": "Place value of large whole numbers",
  "whole-add-subtract": "Adding and subtracting whole numbers",
  "whole-multiplication": "Multiplying with partial products",
  "whole-division": "Dividing by a one-digit number",
  "fraction-equivalence": "Generating equivalent fractions",
  "fraction-comparison": "Comparing fractions with benchmarks",
  "like-fraction-addition": "Adding and subtracting like fractions",
  "mixed-numbers": "Adding and subtracting mixed numbers",
  "fraction-times-whole": "A fraction times a whole number",
  "decimal-fractions": "Tenths and hundredths as decimals",
  "compare-decimals": "Comparing decimals to hundredths",
  "decimal-money-operations": "Adding and subtracting decimals and money",
  "unit-conversion": "Converting to a smaller unit",
  "area-perimeter-models": "Area and perimeter problems",
  "angle-measure": "Measuring angles",
  "lines-symmetry": "Parallel lines, perpendicular lines, and symmetry",
  "powers-of-ten": "Powers of 10 and place value",
  "decimal-place-value": "Decimal place value through thousandths",
  "multidigit-products": "The standard multiplication algorithm",
  "multidigit-quotients": "Dividing by a two-digit number",
  "decimal-arithmetic": "The four operations with decimals",
  "fraction-addition": "Adding and subtracting unlike fractions",
  "fraction-as-division": "A fraction as division",
  "fraction-multiplication": "Multiplying fractions",
  "unit-fraction-division": "Dividing with unit fractions",
  "numerical-expressions": "Reading a numerical expression",
  "coordinate-first-quadrant": "Graphing in the first quadrant",
  "related-patterns": "Two patterns on one graph",
  "volume-cubes": "Volume in unit cubes",
  "prism-volume": "Volume of a rectangular prism",
  "shape-hierarchy": "Categories and subcategories of shapes",
  ratios: "Understanding ratios",
  "unit-rates": "Finding a unit rate",
  "ratio-tables": "Equivalent ratios",
  percentages: "Percent of a number",
  "fraction-division": "Dividing fractions",
  "integer-division": "Fluent whole-number division",
  "decimal-algorithms": "Fluent decimal arithmetic",
  "gcf-lcm": "Greatest common factor and least common multiple",
  "signed-numbers": "Positive and negative numbers",
  "absolute-value": "Ordering numbers and absolute value",
  "coordinate-four-quadrants": "Coordinates in four quadrants",
  "integer-powers": "Whole-number powers",
  "variable-expressions": "Expressions with variables",
  "expression-properties": "Equivalent expressions",
  "one-step-equations": "Solving one-step equations",
  "simple-inequalities": "Inequalities on a number line",
  "dependent-variables": "Dependent and independent variables",
  "triangle-area": "Area of triangles and other polygons",
  "fractional-prism-volume": "Volume with fractional edge lengths",
  "coordinate-polygons": "Side lengths from coordinates",
  "surface-area": "Surface area of prisms and pyramids",
  "statistical-questions": "Asking a statistical question",
  "statistics-mean": "Mean of a data set",
  "mean-median": "Mean and median",
  "distribution-plots": "Dot plots, histograms, and box plots",
  variability: "Describing spread and outliers",
  "rational-unit-rates": "Unit rates with fractions",
  "proportional-relationships": "Representing a proportional relationship",
  "percent-change": "Percent increase and decrease",
  "financial-literacy-elementary": "Profit, cost, and taxes",
  "financial-literacy-middle": "Income tax, budgets, and net worth",
  "signed-addition": "Adding and subtracting signed numbers",
  "signed-multiplication": "Multiplying and dividing signed numbers",
  "rational-stories": "Word problems with signed numbers",
  "complex-fractions": "Simplifying complex fractions",
  "linear-expressions": "Expanding and factoring linear expressions",
  "two-step-equations": "Solving two-step equations",
  "absolute-value-equations": "Solving absolute-value equations",
  "linear-inequalities": "Solving inequalities",
  "scale-drawings": "Scale drawings of lengths and areas",
  "triangle-construction": "When given measures make a triangle",
  "solid-cross-sections": "Cross-sections of solids",
  "circle-measurement": "Circumference and area of a circle",
  "angle-relationships": "Supplementary, vertical, and adjacent angles",
  "composite-measurement": "Area and volume of composite figures",
  "signed-data-summaries": "Median and spread of signed data",
  sampling: "Samples and the populations they represent",
  "compare-distributions": "Comparing two data distributions",
  probability: "Probability of one event",
  "compound-probability": "Probability of compound events",
  "irrational-numbers": "Telling rationals from irrationals",
  "approximate-roots": "Approximating roots",
  "exponent-laws": "Laws of exponents",
  "scientific-notation": "Working in scientific notation",
  slope: "Slope of a line",
  "linear-equations": "Linear equations with variables on both sides",
  "linear-systems": "Systems of linear equations",
  "function-notation": "What makes a relation a function",
  "compare-functions": "Comparing functions",
  "linear-models": "Linear models of a situation",
  "qualitative-graphs": "Reading increase and decrease from a graph",
  "rigid-motions": "Translations, reflections, and rotations",
  "dilations-similarity": "Dilations and similarity",
  "triangle-angle-theorems": "Angle sums and exterior angles",
  "pythagorean-theorem": "The Pythagorean theorem",
  "coordinate-distance": "Distance in the coordinate plane",
  "curved-solid-volume": "Volume of cylinders, cones, and spheres",
  scatterplots: "Scatter plots and trend lines",
  "two-way-tables": "Two-way tables",
  "units-and-precision": "Choosing units and a sensible precision",
  "expression-structure": "Structure of an expression",
  "formula-rearrangement": "Rearranging a formula",
  "linear-equation-modeling": "Linear equations from constraints",
  "systems-modeling": "Systems that model two constraints",
  "function-domain-range": "Domain and range",
  "function-evaluation": "Evaluating a function",
  "piecewise-functions": "Piecewise and absolute-value functions",
  "arithmetic-sequences": "Rules for an arithmetic sequence",
  "geometric-sequences": "Rules for a geometric sequence",
  "polynomial-arithmetic": "Adding, subtracting, and multiplying polynomials",
  "factor-quadratics": "Factoring quadratic expressions",
  "quadratic-equations": "Solving quadratic equations",
  "complete-square": "Completing the square",
  "quadratic-formula": "The quadratic formula",
  "quadratic-graphs": "Graphs of quadratic functions",
  "quadratic-minimum": "The minimum of an upward-opening quadratic",
  "exponential-models": "Building an exponential model",
  "residuals-correlation": "Residuals and correlation",
  "geometric-definitions": "Precise definitions in geometry",
  "geometric-proof": "Conditionals, converses, and counterexamples",
  "congruence-criteria": "Congruence criteria for triangles",
  "similarity-proofs": "Proving triangles similar",
  "geometric-constructions": "Constructions with compass and straightedge",
  "right-triangle-trigonometry": "Sine, cosine, and tangent",
  "special-right-triangles": "Side ratios of special right triangles",
  "circle-theorems": "Theorems about circles",
  "arc-sector-measure": "Arc length and sector area",
  "circle-equations": "Equations of circles",
  "coordinate-proofs": "Proofs that use coordinates",
  "geometric-modeling": "Modeling with geometry",
  "conditional-probability": "Finding a conditional probability",
  "independent-events": "Independence of two events",
  "rational-exponents": "Rational exponents and radicals",
  "square-root-equations": "Equations with one square root",
  "radical-equations": "Solving radical equations",
  "complex-numbers": "Calculating with complex numbers",
  "polynomial-division": "Dividing polynomials",
  "polynomial-zeros": "Zeros and factors of a polynomial",
  "rational-expression-domain": "Values a rational expression excludes",
  "rational-expressions": "Operations on rational expressions",
  "rational-equation-one-denominator":
    "Rational equations with one denominator",
  "rational-equations": "Solving rational equations",
  "nonlinear-intersection-reading": "Where a line meets a parabola",
  "nonlinear-systems": "Solving a linear and a nonlinear equation together",
  "nonlinear-intersection-count": "How many times a line meets a curve",
  "function-transformations": "Shifts, stretches, and reflections of graphs",
  "function-composition": "Composition of functions",
  "inverse-functions": "Finding an inverse function",
  logarithms: "Logarithms as inverses of exponentials",
  "logarithm-properties": "Properties of logarithms",
  "exponential-equations": "Solving exponential and logarithmic equations",
  "sequence-sums": "Sums of sequences",
  "radians-unit-circle": "Radians and the unit circle",
  "trigonometric-graphs": "Period, amplitude, and midline",
  "normal-distributions": "The normal distribution",
  "study-design": "Studies, experiments, and samples",
  "statistical-inference": "Margin of error and what a sample supports",
  "expected-value": "Expected value of a game",
  "polynomial-behavior": "End behavior of a polynomial",
  "rational-function-behavior": "Asymptotes, holes, and intercepts",
  "inverse-trigonometry": "Inverse trigonometric functions",
  "trigonometric-identities": "Pythagorean and angle-sum identities",
  "trigonometric-equations": "Solving trigonometric equations",
  "oblique-triangles": "The laws of sines and cosines",
  vectors: "Vectors and their components",
  matrices: "Operations on matrices",
  "complex-plane": "The complex plane",
  "conic-sections": "Conic sections and their equations",
  "parametric-models": "Motion described by a parameter",
  "polar-coordinates": "Polar and Cartesian coordinates",
  "model-validation": "Checking a model against evidence",
  "counting-arithmetic": "Counting on and counting back",
  "mental-tens-hundreds": "Adding or subtracting 10 or 100 mentally",
  "fraction-plot-arithmetic": "Line plots with fourths and eighths",
  "frequency-bar-graphs": "Frequency tables and scaled bar graphs",
  "measurement-conversions": "Converting within one measurement system",
  "fraction-plot-computation": "Fraction operations on a line plot",
  "complex-conjugates": "The conjugate of a complex number",
  "complex-distance": "Distance and midpoints in the complex plane",
  "complex-factorization": "Factoring over the complex numbers",
  "fundamental-theorem-algebra": "Fundamental theorem of algebra",
  "model-quantities": "Naming the quantities in a model",
  "number-system-closure": "Which number systems stay closed",
  "vector-modeling": "Velocity and force as vectors",
  "matrix-data": "Data arranged in a matrix",
  "matrix-properties": "Which matrix rules hold",
  "matrix-inverses": "Inverse of a matrix",
  "matrix-transformations": "Matrices as transformations of the plane",
  "polynomial-identities": "Proving a polynomial identity",
  "binomial-theorem": "The binomial theorem",
  "nonlinear-equation-modeling": "Quadratic and exponential models in context",
  "equation-reasoning": "Why each equation step is valid",
  "symbolic-linear-constraints": "Linear equations with letter coefficients",
  "elimination-proof": "Why elimination keeps the same solutions",
  "matrix-systems": "A system written as a matrix equation",
  "graph-solution-sets": "A graph as the solution set",
  "graphical-equation-solving": "Approximating a solution from a graph",
  "inequality-regions": "Regions defined by inequalities",
  "average-rate-change": "Average rate of change",
  "cross-representation-comparison":
    "Comparing functions given in different forms",
  "growth-comparison": "Linear growth against exponential growth",
  "special-angle-values": "Exact values at special angles",
  "trigonometric-symmetry": "Odd, even, and periodic trig functions",
  "periodic-modeling": "Choosing a periodic model",
  "circle-similarity": "Why every circle is similar to every other",
  "triangle-circles": "The incircle and the circumcircle",
  "tangent-construction": "A tangent from a point outside a circle",
  "transformation-invariants": "What a transformation keeps",
  "polygon-symmetries": "Symmetries of a polygon",
  "transformation-constructions": "Moves that carry one figure onto another",
  "line-angle-proofs": "Proofs about lines and angles",
  "triangle-proofs": "Proofs about triangles",
  "parallelogram-proofs": "Properties of parallelograms and trapezoids",
  "inscribed-polygons": "Regular polygons inscribed in a circle",
  "measurement-formula-proofs": "Why the circle and solid formulas hold",
  "cavalieri-principle": "Cavalieri's principle",
  "solid-volume-models": "Volumes of cylinders, cones, pyramids, spheres",
  "sections-and-revolutions": "Cross-sections and solids of revolution",
  "parabola-locus": "A parabola as points equally far from a focus and a line",
  "slope-proofs": "Slopes of parallel and perpendicular lines",
  "segment-division": "Dividing a segment in a given ratio",
  "coordinate-measurement": "Perimeter and area from coordinates",
  "density-modeling": "Modeling density",
  "geometric-design": "Designs that meet geometric constraints",
  "dilation-properties": "How a dilation changes a figure",
  "similarity-theorems": "Theorems about similar triangles",
  "complementary-trigonometry": "Sine and cosine of complementary angles",
  "trigonometric-area": "Area from two sides and the included angle",
  "triangle-law-proofs": "Deriving the laws of sines and cosines",
  "event-sets": "Unions, intersections, and complements",
  "probability-addition": "The addition rule for probability",
  "probability-multiplication": "The multiplication rule for probability",
  "permutations-combinations": "Permutations and combinations",
  "simulation-model-checks": "Checking a chance model by simulation",
  "sampling-margin-error": "A margin of error from simulated samples",
  "randomization-tests": "Testing a difference by randomization",
  "statistical-report-critique": "Reading a statistical report critically",
  "statistical-summary-comparison": "Comparing center, spread, and shape",
  "categorical-association": "Association in a two-way table",
  "regression-interpretation": "Reading slope and intercept in context",
  "causal-claims": "Association is not causation",
  "random-variables": "Defining a random variable",
  "theoretical-distributions": "A distribution from a sample space",
  "empirical-distributions": "A distribution built from frequencies",
  "fair-random-decisions": "A procedure that gives each outcome a fair chance",
  "decision-strategies": "Comparing uncertain strategies",
  "build-and-draw-shapes": "Building and drawing closed shapes",
  "represent-join-separate": "Join and separate: pictures, equations",
  "composite-shapes": "Shapes made by putting shapes together",
  "turn-around-facts": "Turnaround addition facts",
  "explain-strategies": "Explaining why a strategy works",
  "area-by-counting-squares": "Measuring area by counting squares",
  "describe-distributions": "Center, spread, and shape of a distribution",
  "rigid-motion-properties": "What slides, flips, and turns keep the same",
};
/** The id with hyphens replaced by spaces and the first word capitalised.
 * A catalog title must not equal this. */
export function humanizedSkillId(id: string): string {
  const words = id.split("-").map((word) => titleWords[word] ?? word);
  words[0] = words[0]![0]!.toUpperCase() + words[0]!.slice(1);
  return words.join(" ");
}
/** A skill's display title, in sentence case. The one source for every
 * screen: none re-cases it. An id with no editorial title falls back to
 * the humanized id so a dangling prerequisite still reads as words. */
export function skillTitle(id: string): string {
  return skillTitles[id] ?? humanizedSkillId(id);
}

export const skills: Skill[] = outline
  .trim()
  .split("\n")
  .map((line) => {
    const parts = line.split("|");
    if (parts.length !== 6) throw new Error(`Invalid skill row: ${line}`);
    const [id, gradeBand, strand, description, dependencies, references] =
      parts as [string, GradeBand, string, string, string, string];
    return {
      id,
      title: skillTitle(id),
      description,
      gradeBand,
      strand,
      prerequisites: dependencies ? dependencies.split(",") : [],
      prerequisiteBasis: "editorial",
      connections: connectionsFor(id),
      status: "planned",
      lessonId: `lesson.${id}`,
      alignments: references
        ? references.split(",").map((standardId) => ({
            standardId,
            facet: description,
            basis: "editorial" as const,
          }))
        : [],
      facets: [{ id: `${id}.core`, description, status: "planned" }],
    };
  });

for (const skill of additionalSkills) {
  skills.push({
    ...skill,
    status: "planned",
    prerequisiteBasis: "editorial",
    connections: connectionsFor(skill.id),
    lessonId: `lesson.${skill.id}`,
    alignments: [],
    facets: [
      {
        id: `${skill.id}.core`,
        description: skill.description,
        status: "planned",
      },
    ],
  });
}

// Every skill belongs to one of the five content areas (curriculum/areas.ts):
// a modeling or reasoning skill without a reviewed area stops the catalog.
for (const skill of skills) areaOf(skill);

// A state extra with no CCSS code keeps the standards column empty, the same
// convention as whole-number-equality and multiplication-division-equality.
// frequency-bar-graphs is grade-4 frequency tables and scaled bar graphs
// (Arkansas 4.DA.1 and the Florida and Texas data rows). CCSS 4.MD.B.4 is
// line plots, and it stays on fraction-plot-arithmetic.
// These narrow assessments do not complete the broad Pythagorean skill.
const pythagoreanSkill = skills.find(
  (skill) => skill.id === "pythagorean-theorem",
)!;
pythagoreanSkill.facets.push(
  {
    id: "pythagorean-theorem.integer-hypotenuse",
    description:
      "Find the hypotenuse from both legs in scaled 3–4–5 or 5–12–13 right triangles with integer scale factors 1 through 6, all lengths in centimeters; template right-triangle.",
    status: "implemented",
  },
  {
    id: "pythagorean-theorem.integer-missing-leg",
    description:
      "Find either leg from the hypotenuse and other leg in positive integer right triangles with hypotenuse at most 50, with all lengths in centimeters; template right-triangle-missing-leg.",
    status: "implemented",
  },
  {
    id: "pythagorean-theorem.integer-converse",
    description:
      "Classify an existing triangle as right or not right from positive integer centimeter side lengths at most 30, including both directions of unequal square comparisons; template pythagorean-converse.",
    status: "implemented",
  },
);

/** Numbered high-school inventory, checked against each official category page on 2026-10-16.
 * Short labels describe planned facets; the linked source owns all qualifications and components.
 */
const highSchoolRows: [string, string, string, boolean][] = [
  ["HSN.CN.A.1", "Complex number representation", "complex-numbers", false],
  ["HSN.CN.A.2", "Complex arithmetic", "complex-numbers", false],
  ["HSN.CN.A.3", "Conjugates moduli and quotients", "complex-conjugates", true],
  ["HSN.CN.B.4", "Rectangular and polar forms", "complex-plane", true],
  ["HSN.CN.B.5", "Geometric complex arithmetic", "complex-plane", true],
  ["HSN.CN.B.6", "Complex distance and midpoint", "complex-distance", true],
  [
    "HSN.CN.C.7",
    "Nonreal quadratic roots",
    "complex-numbers,complex-factorization",
    false,
  ],
  [
    "HSN.CN.C.8",
    "Complex polynomial identities",
    "complex-factorization",
    true,
  ],
  [
    "HSN.CN.C.9",
    "Polynomial root existence",
    "fundamental-theorem-algebra",
    true,
  ],
  [
    "HSN.Q.A.1",
    "Units scales and origins",
    "units-and-precision,model-quantities,radians-unit-circle,solid-volume-models,statistical-report-critique",
    false,
  ],
  ["HSN.Q.A.2", "Choose modeling quantities", "model-quantities", false],
  ["HSN.Q.A.3", "Measurement precision", "units-and-precision", false],
  ["HSN.RN.A.1", "Justify rational powers", "rational-exponents", false],
  [
    "HSN.RN.A.2",
    "Rewrite radicals and powers",
    "rational-exponents,coordinate-distance,pythagorean-theorem",
    false,
  ],
  ["HSN.RN.B.3", "Rational irrational closure", "number-system-closure", false],
  ["HSN.VM.A.1", "Vector magnitude and direction", "vectors", true],
  ["HSN.VM.A.2", "Coordinate vector components", "vectors", true],
  [
    "HSN.VM.A.3",
    "Vector quantity models",
    "vector-modeling,parametric-models",
    true,
  ],
  [
    "HSN.VM.B.4",
    "Vector sums and differences",
    "vectors,vector-modeling",
    true,
  ],
  ["HSN.VM.B.5", "Scalar vector products", "vectors", true],
  ["HSN.VM.C.6", "Matrix data representations", "matrix-data", true],
  ["HSN.VM.C.7", "Scalar matrix products", "matrices", true],
  [
    "HSN.VM.C.8",
    "Matrix sums and products",
    "matrices,matrix-properties",
    true,
  ],
  ["HSN.VM.C.9", "Matrix operation laws", "matrix-properties", true],
  [
    "HSN.VM.C.10",
    "Identities inverses and determinants",
    "matrix-inverses,matrix-properties,matrix-systems",
    true,
  ],
  [
    "HSN.VM.C.11",
    "Matrix vector transformations",
    "matrix-transformations,matrix-systems",
    true,
  ],
  [
    "HSN.VM.C.12",
    "Determinants and transformed area",
    "matrix-transformations",
    true,
  ],
  [
    "HSA.APR.A.1",
    "Polynomial operations and closure",
    "polynomial-arithmetic,expression-structure,factor-quadratics,function-composition",
    false,
  ],
  [
    "HSA.APR.B.2",
    "Remainders and factor theorem",
    "polynomial-division",
    false,
  ],
  [
    "HSA.APR.B.3",
    "Zeros and graph sketches",
    "polynomial-zeros,polynomial-behavior",
    false,
  ],
  [
    "HSA.APR.C.4",
    "Prove polynomial identities",
    "polynomial-identities",
    false,
  ],
  ["HSA.APR.C.5", "Binomial expansion", "binomial-theorem", true],
  [
    "HSA.APR.D.6",
    "Polynomial quotient remainder forms",
    "polynomial-division,rational-expressions",
    false,
  ],
  [
    "HSA.APR.D.7",
    "Rational expression arithmetic",
    "rational-expressions",
    true,
  ],
  [
    "HSA.CED.A.1",
    "Model single-variable constraints",
    "linear-equation-modeling,nonlinear-equation-modeling,absolute-value-equations,exponential-models,linear-equations,linear-inequalities,rational-equations,systems-modeling",
    false,
  ],
  [
    "HSA.CED.A.2",
    "Model related quantities graphically",
    "linear-equation-modeling,nonlinear-equation-modeling,exponential-models,systems-modeling",
    false,
  ],
  [
    "HSA.CED.A.3",
    "Interpret feasible constraints",
    "systems-modeling,linear-equation-modeling,nonlinear-equation-modeling",
    false,
  ],
  ["HSA.CED.A.4", "Isolate formula variables", "formula-rearrangement", false],
  [
    "HSA.REI.A.1",
    "Justify equation transformations",
    "equation-reasoning,formula-rearrangement,quadratic-equations",
    false,
  ],
  [
    "HSA.REI.A.2",
    "Detect extraneous solutions",
    "square-root-equations,radical-equations,rational-equation-one-denominator,rational-equations,rational-exponents",
    false,
  ],
  [
    "HSA.REI.B.3",
    "Solve symbolic linear constraints",
    "symbolic-linear-constraints,equation-reasoning,formula-rearrangement,function-evaluation,linear-equation-modeling,linear-inequalities,systems-modeling",
    false,
  ],
  [
    "HSA.REI.B.4",
    "Solve and justify quadratics",
    "quadratic-equations,complete-square,quadratic-formula,complex-numbers,complex-factorization,nonlinear-equation-modeling",
    false,
  ],
  [
    "HSA.REI.C.5",
    "Justify elimination equivalence",
    "elimination-proof",
    false,
  ],
  [
    "HSA.REI.C.6",
    "Exact approximate linear systems",
    "linear-systems,matrix-systems,systems-modeling",
    false,
  ],
  [
    "HSA.REI.C.7",
    "Linear quadratic intersections",
    "nonlinear-intersection-reading,nonlinear-systems,nonlinear-intersection-count",
    false,
  ],
  ["HSA.REI.C.8", "Matrix system representation", "matrix-systems", true],
  [
    "HSA.REI.C.9",
    "Inverse matrix solutions",
    "matrix-systems,matrix-inverses",
    true,
  ],
  ["HSA.REI.D.10", "Graphs as solution sets", "graph-solution-sets", false],
  [
    "HSA.REI.D.11",
    "Approximate graph intersections",
    "graphical-equation-solving",
    false,
  ],
  ["HSA.REI.D.12", "Half-plane solution regions", "inequality-regions", false],
  [
    "HSA.SSE.A.1",
    "Interpret expression parts",
    "expression-structure,linear-equation-modeling",
    false,
  ],
  [
    "HSA.SSE.A.2",
    "Rewrite through structural recognition",
    "expression-structure,factor-quadratics,complete-square,logarithm-properties,piecewise-functions,polynomial-identities,polynomial-zeros,rational-expressions",
    false,
  ],
  [
    "HSA.SSE.B.3",
    "Reveal properties through equivalence",
    "factor-quadratics,complete-square,quadratic-minimum,exponential-models,quadratic-equations,quadratic-graphs",
    false,
  ],
  ["HSA.SSE.B.4", "Derive geometric series sums", "sequence-sums", false],
  [
    "HSF.BF.A.1",
    "Build and combine functions",
    "function-composition,nonlinear-equation-modeling,exponential-models,geometric-sequences,linear-equation-modeling,periodic-modeling",
    false,
  ],
  [
    "HSF.BF.A.2",
    "Recursive explicit sequence models",
    "arithmetic-sequences,geometric-sequences",
    false,
  ],
  [
    "HSF.BF.B.3",
    "Function changes and symmetry",
    "function-transformations,quadratic-graphs,trigonometric-graphs",
    false,
  ],
  ["HSF.BF.B.4", "Verify and restrict inverses", "inverse-functions", false],
  [
    "HSF.BF.B.5",
    "Exponential logarithmic inverses",
    "logarithms,exponential-equations,exponential-models,inverse-functions,logarithm-properties",
    true,
  ],
  ["HSF.IF.A.1", "Unique outputs and domains", "function-domain-range", false],
  [
    "HSF.IF.A.2",
    "Evaluate contextual function notation",
    "function-evaluation,arithmetic-sequences,exponential-models,function-composition,function-transformations,geometric-sequences,nonlinear-equation-modeling,parametric-models,periodic-modeling,piecewise-functions",
    false,
  ],
  [
    "HSF.IF.A.3",
    "Sequences as discrete functions",
    "arithmetic-sequences,geometric-sequences",
    false,
  ],
  [
    "HSF.IF.B.4",
    "Interpret contextual graph features",
    "quadratic-graphs,rational-function-behavior,polynomial-behavior,trigonometric-graphs",
    false,
  ],
  [
    "HSF.IF.B.5",
    "Contextual domain restrictions",
    "function-domain-range,arithmetic-sequences,exponential-models,geometric-sequences,logarithms",
    false,
  ],
  ["HSF.IF.B.6", "Average rates of change", "average-rate-change", false],
  [
    "HSF.IF.C.7",
    "Graph diverse function families",
    "piecewise-functions,quadratic-graphs,rational-function-behavior,polynomial-behavior,trigonometric-graphs,logarithms,exponential-models,function-transformations",
    false,
  ],
  [
    "HSF.IF.C.8",
    "Equivalent function representations",
    "quadratic-graphs,exponential-models",
    false,
  ],
  [
    "HSF.IF.C.9",
    "Compare varied function representations",
    "cross-representation-comparison,trigonometric-graphs",
    false,
  ],
  [
    "HSF.LE.A.1",
    "Distinguish growth mechanisms",
    "growth-comparison,exponential-models,percent-change",
    false,
  ],
  [
    "HSF.LE.A.2",
    "Construct growth models",
    "exponential-models,arithmetic-sequences,geometric-sequences,linear-equation-modeling,piecewise-functions,systems-modeling",
    false,
  ],
  ["HSF.LE.A.3", "Compare eventual growth", "growth-comparison", false],
  [
    "HSF.LE.A.4",
    "Logarithmic exponential solutions",
    "exponential-equations,exponential-models",
    false,
  ],
  [
    "HSF.LE.B.5",
    "Interpret model parameters",
    "exponential-models,linear-equation-modeling,expression-structure,regression-interpretation",
    false,
  ],
  ["HSF.TF.A.1", "Radians from unit arcs", "radians-unit-circle", false],
  [
    "HSF.TF.A.2",
    "Extend circle-based trigonometry",
    "radians-unit-circle",
    false,
  ],
  [
    "HSF.TF.A.3",
    "Special-angle circle values",
    "special-angle-values,radians-unit-circle,trigonometric-symmetry",
    true,
  ],
  [
    "HSF.TF.A.4",
    "Trigonometric parity and periodicity",
    "trigonometric-symmetry",
    true,
  ],
  ["HSF.TF.B.5", "Periodic function models", "periodic-modeling", false],
  [
    "HSF.TF.B.6",
    "Restricted trigonometric inverses",
    "inverse-trigonometry",
    true,
  ],
  [
    "HSF.TF.B.7",
    "Contextual inverse trigonometry",
    "trigonometric-equations",
    true,
  ],
  [
    "HSF.TF.C.8",
    "Prove Pythagorean identity",
    "trigonometric-identities,trigonometric-symmetry",
    false,
  ],
  [
    "HSF.TF.C.9",
    "Derive angle-sum identities",
    "trigonometric-identities",
    true,
  ],
  ["HSG.C.A.1", "Circle similarity proof", "circle-similarity", false],
  [
    "HSG.C.A.2",
    "Chord tangent arc relationships",
    "circle-theorems,inscribed-polygons,tangent-construction",
    false,
  ],
  [
    "HSG.C.A.3",
    "Circle constructions cyclic quadrilaterals",
    "triangle-circles",
    false,
  ],
  ["HSG.C.A.4", "External tangent construction", "tangent-construction", true],
  ["HSG.C.B.5", "Derive arc sector formulas", "arc-sector-measure", false],
  [
    "HSG.CO.A.1",
    "Foundational geometric definitions",
    "geometric-definitions",
    false,
  ],
  [
    "HSG.CO.A.2",
    "Compare transformation invariants",
    "transformation-invariants,matrix-transformations",
    false,
  ],
  ["HSG.CO.A.3", "Polygon symmetries", "polygon-symmetries", false],
  ["HSG.CO.A.4", "Define plane motions", "transformation-invariants", false],
  [
    "HSG.CO.A.5",
    "Construct composed motions",
    "transformation-constructions,congruence-criteria",
    false,
  ],
  [
    "HSG.CO.B.6",
    "Congruence through rigid motions",
    "congruence-criteria,transformation-constructions,transformation-invariants",
    false,
  ],
  [
    "HSG.CO.B.7",
    "Triangle congruence correspondence",
    "congruence-criteria",
    false,
  ],
  [
    "HSG.CO.B.8",
    "Derive triangle congruence criteria",
    "congruence-criteria",
    false,
  ],
  ["HSG.CO.C.9", "Prove line angle theorems", "line-angle-proofs", false],
  ["HSG.CO.C.10", "Prove triangle theorems", "triangle-proofs", false],
  [
    "HSG.CO.C.11",
    "Prove parallelogram theorems",
    "parallelogram-proofs",
    false,
  ],
  [
    "HSG.CO.D.12",
    "Justified geometric constructions",
    "geometric-constructions",
    false,
  ],
  [
    "HSG.CO.D.13",
    "Construct inscribed regular polygons",
    "inscribed-polygons",
    false,
  ],
  [
    "HSG.GMD.A.1",
    "Justify measurement formulas",
    "measurement-formula-proofs",
    false,
  ],
  ["HSG.GMD.A.2", "Cavalieri volume reasoning", "cavalieri-principle", true],
  [
    "HSG.GMD.A.3",
    "Apply solid volume formulas",
    "solid-volume-models,cavalieri-principle,density-modeling,measurement-formula-proofs,sections-and-revolutions",
    false,
  ],
  [
    "HSG.GMD.B.4",
    "Sections and rotational solids",
    "sections-and-revolutions,conic-sections,solid-cross-sections",
    false,
  ],
  [
    "HSG.GPE.A.1",
    "Derive coordinate circles",
    "circle-equations,conic-sections",
    false,
  ],
  ["HSG.GPE.A.2", "Focus directrix parabolas", "parabola-locus", false],
  [
    "HSG.GPE.A.3",
    "Ellipse hyperbola focal definitions",
    "conic-sections",
    true,
  ],
  ["HSG.GPE.B.4", "Algebraic geometric proofs", "coordinate-proofs", false],
  [
    "HSG.GPE.B.5",
    "Prove perpendicular parallel slopes",
    "slope-proofs,circle-theorems,coordinate-proofs,linear-equation-modeling",
    false,
  ],
  ["HSG.GPE.B.6", "Directed segment partitions", "segment-division", false],
  [
    "HSG.GPE.B.7",
    "Coordinate perimeter and area",
    "coordinate-measurement",
    false,
  ],
  ["HSG.MG.A.1", "Choose geometric object models", "geometric-modeling", false],
  [
    "HSG.MG.A.2",
    "Area volume density models",
    "density-modeling,solid-volume-models,units-and-precision",
    false,
  ],
  ["HSG.MG.A.3", "Constrained geometric design", "geometric-design", false],
  [
    "HSG.SRT.A.1",
    "Investigate dilation properties",
    "dilation-properties",
    false,
  ],
  [
    "HSG.SRT.A.2",
    "Similarity through transformations",
    "similarity-proofs",
    false,
  ],
  ["HSG.SRT.A.3", "Derive angle-angle similarity", "similarity-proofs", false],
  [
    "HSG.SRT.B.4",
    "Prove proportional triangle theorems",
    "similarity-theorems,similarity-proofs",
    false,
  ],
  [
    "HSG.SRT.B.5",
    "Apply similarity and congruence",
    "similarity-proofs,congruence-criteria,similarity-theorems",
    false,
  ],
  [
    "HSG.SRT.C.6",
    "Define ratios through similarity",
    "right-triangle-trigonometry",
    false,
  ],
  [
    "HSG.SRT.C.7",
    "Complementary trigonometric relationships",
    "complementary-trigonometry,trigonometric-symmetry",
    false,
  ],
  [
    "HSG.SRT.C.8",
    "Applied right-triangle solutions",
    "right-triangle-trigonometry,special-right-triangles,vector-modeling",
    false,
  ],
  ["HSG.SRT.D.9", "Derive trigonometric area", "trigonometric-area", true],
  ["HSG.SRT.D.10", "Prove sine cosine laws", "triangle-law-proofs", true],
  ["HSG.SRT.D.11", "Apply oblique triangle laws", "oblique-triangles", true],
  ["HSS.CP.A.1", "Event set operations", "event-sets", false],
  [
    "HSS.CP.A.2",
    "Independence product criterion",
    "independent-events,conditional-probability",
    false,
  ],
  [
    "HSS.CP.A.3",
    "Conditioning and independence",
    "conditional-probability,independent-events",
    false,
  ],
  [
    "HSS.CP.A.4",
    "Table-based conditional probabilities",
    "conditional-probability,independent-events",
    false,
  ],
  [
    "HSS.CP.A.5",
    "Explain everyday conditioning",
    "conditional-probability,independent-events",
    false,
  ],
  [
    "HSS.CP.B.6",
    "Conditional event fractions",
    "conditional-probability",
    false,
  ],
  [
    "HSS.CP.B.7",
    "Overlapping event addition",
    "probability-addition,independent-events",
    false,
  ],
  [
    "HSS.CP.B.8",
    "Conditional product rule",
    "probability-multiplication",
    true,
  ],
  [
    "HSS.CP.B.9",
    "Counting-based compound probability",
    "permutations-combinations",
    true,
  ],
  [
    "HSS.IC.A.1",
    "Random-sample population inference",
    "statistical-inference,statistical-report-critique,study-design",
    false,
  ],
  [
    "HSS.IC.A.2",
    "Simulate model consistency",
    "simulation-model-checks",
    false,
  ],
  [
    "HSS.IC.B.3",
    "Randomization and study types",
    "study-design,causal-claims",
    false,
  ],
  [
    "HSS.IC.B.4",
    "Simulated sampling error",
    "sampling-margin-error,statistical-inference",
    false,
  ],
  [
    "HSS.IC.B.5",
    "Randomized treatment comparisons",
    "randomization-tests",
    false,
  ],
  [
    "HSS.IC.B.6",
    "Critique statistical reports",
    "statistical-report-critique",
    false,
  ],
  ["HSS.ID.A.1", "Plot numerical distributions", "distribution-plots", false],
  [
    "HSS.ID.A.2",
    "Compare appropriate summary statistics",
    "statistical-summary-comparison",
    false,
  ],
  [
    "HSS.ID.A.3",
    "Interpret distributions and outliers",
    "statistical-summary-comparison",
    false,
  ],
  ["HSS.ID.A.4", "Assess normal-model fit", "normal-distributions", false],
  [
    "HSS.ID.B.5",
    "Interpret joint marginal frequencies",
    "categorical-association",
    false,
  ],
  [
    "HSS.ID.B.6",
    "Bivariate models and residuals",
    "residuals-correlation,model-validation,regression-interpretation",
    false,
  ],
  [
    "HSS.ID.C.7",
    "Contextual regression coefficients",
    "regression-interpretation",
    false,
  ],
  [
    "HSS.ID.C.8",
    "Compute interpret correlation",
    "residuals-correlation",
    false,
  ],
  ["HSS.ID.C.9", "Association versus causation", "causal-claims", false],
  [
    "HSS.MD.A.1",
    "Random variables and distributions",
    "random-variables",
    true,
  ],
  [
    "HSS.MD.A.2",
    "Expected distribution values",
    "expected-value,decision-strategies,empirical-distributions,theoretical-distributions",
    true,
  ],
  [
    "HSS.MD.A.3",
    "Theoretical probability distributions",
    "theoretical-distributions,random-variables",
    true,
  ],
  [
    "HSS.MD.A.4",
    "Empirical probability distributions",
    "empirical-distributions",
    true,
  ],
  [
    "HSS.MD.B.5",
    "Expected payoff decisions",
    "expected-value,decision-strategies,theoretical-distributions",
    true,
  ],
  ["HSS.MD.B.6", "Randomized fair decisions", "fair-random-decisions", true],
  [
    "HSS.MD.B.7",
    "Analyze probabilistic strategies",
    "decision-strategies",
    true,
  ],
];

const editorialDomains = new Set(["HSN", "HSA", "HSF", "HSG", "HSS"]);
for (const skill of skills)
  skill.alignments = skill.alignments.filter(
    (a) => !editorialDomains.has(a.standardId),
  );
for (const [id, description, skillIds, advanced] of highSchoolRows) {
  standards.push({
    id,
    description,
    framework: "CCSS",
    scope: "standard",
    sourceUrl: `https://www.thecorestandards.org/Math/Content/${id.replaceAll(".", "/")}/`,
    sourceReviewedAt: "2026-10-16",
    advanced,
  });
  for (const skillId of skillIds.split(",").filter(Boolean)) {
    const skill = skills.find((s) => s.id === skillId);
    if (!skill) throw new Error(`Missing crosswalk skill ${skillId}`);
    skill.alignments.push({
      standardId: id,
      facet: description,
      basis: "editorial",
    });
    skill.facets.push({
      id: `${skillId}.${id}`,
      description,
      status: "planned",
    });
  }
}

/** Independent numbered cluster ranges catch accidental omissions, additions and wrong cluster letters. */
export const highSchoolInventory = {
  HSN: "CN.A:1-3 CN.B:4-6 CN.C:7-9 Q.A:1-3 RN.A:1-2 RN.B:3 VM.A:1-3 VM.B:4-5 VM.C:6-12",
  HSA: "APR.A:1 APR.B:2-3 APR.C:4-5 APR.D:6-7 CED.A:1-4 REI.A:1-2 REI.B:3-4 REI.C:5-9 REI.D:10-12 SSE.A:1-2 SSE.B:3-4",
  HSF: "BF.A:1-2 BF.B:3-5 IF.A:1-3 IF.B:4-6 IF.C:7-9 LE.A:1-4 LE.B:5 TF.A:1-4 TF.B:5-7 TF.C:8-9",
  HSG: "C.A:1-4 C.B:5 CO.A:1-5 CO.B:6-8 CO.C:9-11 CO.D:12-13 GMD.A:1-3 GMD.B:4 GPE.A:1-3 GPE.B:4-7 MG.A:1-3 SRT.A:1-3 SRT.B:4-5 SRT.C:6-8 SRT.D:9-11",
  HSS: "CP.A:1-5 CP.B:6-9 IC.A:1-2 IC.B:3-6 ID.A:1-4 ID.B:5-6 ID.C:7-9 MD.A:1-4 MD.B:5-7",
} as const;
export const expectedHighSchoolStandardIds = Object.entries(
  highSchoolInventory,
).flatMap(([category, clusters]) =>
  clusters.split(" ").flatMap((cluster) => {
    const [prefix, range] = cluster.split(":") as [string, string];
    const [first, last = first] = range.split("-").map(Number) as [
      number,
      number?,
    ];
    return Array.from(
      { length: last - first + 1 },
      (_, i) => `${category}.${prefix}.${first + i}`,
    );
  }),
);

// Narrow implemented tasks do not certify the broader planned inequality skill.
const absoluteValueSkill = skills.find(
  (s) => s.id === "absolute-value-equations",
)!;
for (const [id, description] of [
  [
    "direct-solution-set",
    "Select complete real solution sets for absolute-value equations with bounded rational distances.",
  ],
  [
    "affine-solution-set",
    "Solve a single absolute value of an affine expression with bounded integer coefficients and rational targets.",
  ],
  [
    "transformed-solution-set",
    "Isolate a scaled, shifted absolute value and classify bounded exact solution sets, including true and false constant equations.",
  ],
])
  absoluteValueSkill.facets.push({
    id: `absolute-value-equations.${id}`,
    description,
    status: "implemented",
  });

const inequalitySkill = skills.find((s) => s.id === "linear-inequalities")!;
inequalitySkill.alignments.push({
  standardId: "SAT.algebra",
  facet:
    "Solve one-variable linear inequalities with numerical rational coefficients; two-variable inequalities and systems require separate assessment.",
  basis: "editorial",
});
for (const [id, description] of [
  [
    "affine-solution-set",
    "Solve one-variable affine inequalities with signed rational coefficients and exact half-line boundaries.",
  ],
  [
    "grouped-solution-set",
    "Distribute and collect terms on both sides of a linear inequality before solving exactly.",
  ],
  [
    "cancellation-solution-set",
    "Classify a linear inequality with cancelling variable terms as all real numbers or no real numbers.",
  ],
])
  inequalitySkill.facets.push({
    id: `linear-inequalities.${id}`,
    description,
    status: "implemented",
  });

// These numeric tasks cover selected applications, not all percent reasoning.
const percentChangeSkill = skills.find((s) => s.id === "percent-change")!;
percentChangeSkill.alignments.push({
  standardId: "SAT.data",
  facet:
    "Calculate relative percentage changes, changed quantities and original quantities using change multipliers.",
  basis: "editorial",
});
for (const [suffix, description] of [
  [
    "relative-change",
    "Calculate an exact increase or decrease relative to a positive original quantity, including percentage-valued shares.",
  ],
  [
    "changed-quantity",
    "Calculate the quantity resulting from one percentage increase or decrease.",
  ],
  [
    "original-quantity",
    "Recover an original quantity from a final quantity and a nonzero percentage-change multiplier.",
  ],
])
  percentChangeSkill.facets.push({
    id: `percent-change.${suffix}`,
    description: description!,
    status: "planned",
  });

percentChangeSkill.facets.push({
  id: "percent-change.successive-changes",
  description:
    "Apply two successive percentage changes using the changed quantity as the second base, with final monetary rounding when specified.",
  status: "implemented",
});

const linearSystemSkill = skills.find((s) => s.id === "linear-systems")!;
linearSystemSkill.alignments.push({
  standardId: "SAT.algebra",
  facet:
    "Solve two-variable linear systems with numerical coefficients and distinguish zero, one, and infinitely many shared ordered pairs; modeling and symbolic parameter conditions require separate assessment.",
  basis: "editorial",
});
for (const [id, description] of [
  [
    "ordered-pair-solutions",
    "Find the exact ordered pair satisfying two linear equations and check both original equations.",
  ],
  [
    "solution-count",
    "Distinguish zero, one, and infinitely many shared ordered pairs of two linear equations.",
  ],
])
  linearSystemSkill.facets.push({
    id: `linear-systems.${id}`,
    description,
    status: "implemented",
  });

// Whole-number powers (6.EE.A.1), with exponents in the order of operations.
skills
  .find((s) => s.id === "integer-powers")!
  .facets.push({
    id: "integer-powers.whole-number-powers",
    description:
      "Evaluate mental-math-sized whole-number powers, find a missing exponent, move between repeated products and powers, compare powers, evaluate products and sums containing a power, and read doubling or tripling as a power.",
    status: "implemented",
  });

// Interpret an initial amount in a stated linear context (8.F.B.4).
skills
  .find((s) => s.id === "linear-models")!
  .facets.push({
    id: "linear-models.initial-value-in-context",
    description:
      "Choose the meaning and output units of the amount at a meaningful zero input in a stated contextual linear equation.",
    status: "implemented",
  });

// Algebra 1 statistics (S-ID): summaries, two-way tables, regression,
// residuals and correlation, association versus causation.
for (const [skillId, suffix, description] of [
  [
    "statistical-summary-comparison",
    "outliers-and-shape",
    "Predict how an outlier moves the mean and the median, describe box-plot shapes, choose medians and IQRs for skewed data, and tell the range from the IQR.",
  ],
  [
    "categorical-association",
    "relative-frequencies",
    "Find joint, marginal and conditional relative frequencies in two-way tables, tell a conditional percent from its reverse, and judge association by conditional percents.",
  ],
  [
    "regression-interpretation",
    "slope-intercept",
    "Interpret least-squares slopes with units and intercepts in context, recognize an intercept outside the data, and predict from the line.",
  ],
  [
    "residuals-correlation",
    "residuals-and-r",
    "Find residuals and observed values, read residual plots, estimate and compare correlation coefficients, and recognize curves that r misses.",
  ],
  [
    "causal-claims",
    "association-causation",
    "Explain associations by lurking variables or reverse causation, choose randomized experiments to test causes, and state what a study design supports.",
  ],
] as const)
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

skills
  .find((skill) => skill.id === "slope")!
  .facets.push({
    id: "slope.similar-triangle-reasoning",
    description:
      "Relate matching angles and proportional side lengths of right triangles on one line to equal slopes, distinguishing similarity from congruence.",
    status: "implemented",
  });

// High-school coordinate geometry and circles (G-GPE, G-C).
for (const [skillId, suffix, description] of [
  [
    "circle-equations",
    "center-radius",
    "Read the center and radius of a circle from its standard or general equation, and find r² from a center and a point or a graph.",
  ],
  [
    "coordinate-measurement",
    "perimeter-area",
    "Find perimeters with the distance formula and areas of triangles and quadrilaterals from vertex coordinates.",
  ],
  [
    "segment-division",
    "internal-ratio",
    "Find the point that divides a directed segment internally in a ratio or at a fraction of the way.",
  ],
  [
    "slope-proofs",
    "parallel-perpendicular",
    "Use equal and negative reciprocal slopes for parallel and perpendicular lines, lines through a point and missing coordinates.",
  ],
  [
    "circle-theorems",
    "inscribed-tangent",
    "Use inscribed and central angles on one arc, the right angle in a semicircle, and tangents perpendicular to radii.",
  ],
] as const)
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// High-school similarity and right-triangle trigonometry (G-SRT).
for (const [skillId, suffix, description] of [
  [
    "dilation-properties",
    "lengths-centers-invariants",
    "Find image lengths, scale factors and image points of dilations, including centers other than the origin, and use that dilations keep angles and slopes.",
  ],
  [
    "similarity-proofs",
    "missing-side",
    "Find missing sides of similar triangles from matching sides, a segment parallel to a side and shadows, and scale perimeters and areas.",
  ],
  [
    "special-right-triangles",
    "side-ratios",
    "Find any side of a 45°-45°-90° or 30°-60°-90° triangle from another, in exact radical form.",
  ],
  [
    "right-triangle-trigonometry",
    "exact-ratios",
    "Write sine, cosine and tangent of an acute angle as exact side ratios, and find a side from a given ratio.",
  ],
  [
    "complementary-trigonometry",
    "cofunctions",
    "Use sin A = cos(90° − A) to find angles, solve for a variable and convert between the ratios of the two acute angles.",
  ],
] as const)
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// High-school probability rules (S-CP): sets, addition, conditioning, products.
for (const [skillId, suffix, description] of [
  [
    "event-sets",
    "set-operations",
    "Count or find the probability of a union, intersection or complement of two events from a Venn diagram, given totals or a list of whole-number outcomes.",
  ],
  [
    "probability-addition",
    "overlap-correction",
    "Find P(A or B) from counts, probabilities or a standard deck by subtracting the overlap once, and solve the rule for P(A and B).",
  ],
  [
    "conditional-probability",
    "restricted-sample-space",
    "Find P(A | B) from a two-way table, a Venn diagram, a list of outcomes or P(A and B) and P(B).",
  ],
  [
    "probability-multiplication",
    "sequential-products",
    "Find joint probabilities of two-stage events, including draws without replacement, and add the paths of a probability tree.",
  ],
] as const)
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// Grades 2–5 polygons, solids' parts and the quadrilateral hierarchy.
for (const [skillId, facets] of [
  [
    "polygon-properties",
    [
      [
        "polygon-names",
        "Name polygons with 3 to 8 sides, and find one with a given number of angles.",
      ],
      [
        "solid-parts",
        "Count the faces, edges and vertices of prisms and pyramids, hidden ones included.",
      ],
    ],
  ],
  [
    "quadrilateral-categories",
    [
      [
        "classify",
        "Name squares, rectangles and rhombuses from marked angles and sides, and recognize quadrilaterals in none of them.",
      ],
    ],
  ],
  [
    "shape-hierarchy",
    [
      ["every-name", "List every category a quadrilateral belongs to."],
      [
        "inclusion",
        "Judge category statements and use that subcategories inherit properties.",
      ],
    ],
  ],
] as const) {
  const skill = skills.find((s) => s.id === skillId)!;
  for (const [suffix, description] of facets)
    skill.facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });
}

// Grade 4 angle measure, lines and symmetry, read from exact figures.
for (const [skillId, facets] of [
  [
    "angle-measure",
    [
      ["turns", "Find an angle as a fraction of the 360° in a full turn."],
      [
        "protractor",
        "Read whole-degree angles on a protractor, choosing the scale that starts at 0.",
      ],
      [
        "additive",
        "Find a whole angle or a missing part of angles that do not overlap.",
      ],
    ],
  ],
  [
    "lines-symmetry",
    [
      [
        "lines-angles",
        "Name lines, rays and segments; classify angles and triangles by angle; tell parallel from perpendicular lines.",
      ],
      ["symmetry", "Identify and count lines of symmetry of polygons."],
    ],
  ],
] as const) {
  const skill = skills.find((s) => s.id === skillId)!;
  for (const [suffix, description] of facets)
    skill.facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });
}

// Grade 4 angle benchmarks and composite rectangle formulas.
for (const [skillId, facets] of [
  [
    "angle-measure",
    [
      [
        "benchmarks",
        "Estimate an angle by the benchmark it is nearest: 30°, 45°, 60°, 90° or 180°.",
      ],
    ],
  ],
  [
    "area-perimeter-models",
    [
      [
        "composite-formulas",
        "Find the area or perimeter of a rectangle or a figure made of rectangles, and choose the formulas that match.",
      ],
    ],
  ],
] as const) {
  const skill = skills.find((s) => s.id === skillId)!;
  for (const [suffix, description] of facets)
    skill.facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });
}

// Exponential growth, geometric sequences and series, and logarithms.
for (const [skillId, facets] of [
  [
    "exponential-models",
    [
      [
        "evaluate",
        "Evaluate an exponential model at a later time from a table, a percent growth rate, a half-life or a formula with a whole or fractional base.",
      ],
      [
        "construct",
        "Choose y = a·bˣ from a table, a graph through marked points, or a growth or percent-decay story.",
      ],
    ],
  ],
  [
    "growth-comparison",
    [
      [
        "classify",
        "Classify a table with equal input steps, or a story, as linear, exponential or neither.",
      ],
      [
        "eventual",
        "Find the first whole input at which 2ˣ or 3ˣ exceeds a given linear function, from a graph, a table or a story.",
      ],
    ],
  ],
  [
    "exponential-equations",
    [
      [
        "common-base",
        "Solve exponential equations whose sides are powers of 2, 3 or 5, including reciprocals and powers on both sides.",
      ],
      [
        "log-solution",
        "Choose the exact logarithmic solution of a·bˣ = c, b^(x + h) = k, e^(rt) = k or a doubling-time equation.",
      ],
      [
        "log-domain",
        "Solve log equations of one logarithm, or of a sum or difference of two, rejecting candidates outside the domain.",
      ],
    ],
  ],
  [
    "sequence-sums",
    [
      [
        "finite-geometric",
        "Sum finitely many terms of a geometric sequence given as a list, by first term and ratio, in sigma notation or in a story.",
      ],
    ],
  ],
  [
    "logarithm-properties",
    [
      [
        "rules",
        "Evaluate and rewrite logarithms with the product, quotient and power rules.",
      ],
      [
        "change-of-base",
        "Evaluate logarithms by changing base, including quotients and products of logarithms.",
      ],
    ],
  ],
  [
    "logarithms",
    [
      [
        "exact-values",
        "Evaluate logarithms of reciprocals, roots and powers of 10, and read a logarithm from its graph.",
      ],
      [
        "forms",
        "Translate between logarithmic and exponential form, and place a logarithm between consecutive whole numbers.",
      ],
    ],
  ],
  [
    "geometric-sequences",
    [
      [
        "ratio-terms",
        "Find a common ratio, including negative and fractional ratios, a missing middle term, or a term from a recursive rule or two given terms.",
      ],
    ],
  ],
] as const) {
  const skill = skills.find((s) => s.id === skillId)!;
  for (const [suffix, description] of facets)
    skill.facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });
}

// K–1 shapes: named from exact drawn figures in any orientation and size.
for (const [skillId, facets] of [
  [
    "name-shapes",
    [
      [
        "flat-names",
        "Name circles, triangles, squares, rectangles and hexagons in any orientation or size, and pick one out among near misses.",
      ],
      [
        "solid-names",
        "Name cubes, cones, cylinders and spheres, and tell them from flat shapes.",
      ],
    ],
  ],
  [
    "compose-shapes",
    [
      [
        "compose-outline",
        "Name the larger shape made by smaller shapes fitted edge to edge.",
      ],
      [
        "fill-gap",
        "Choose the piece, possibly turned, that completes a larger shape.",
      ],
    ],
  ],
  [
    "shape-attributes",
    [
      [
        "sides-corners",
        "Count the sides or corners of a closed straight-sided shape.",
      ],
      [
        "defining",
        "Tell defining attributes from size, orientation and proportion.",
      ],
    ],
  ],
] as const) {
  const skill = skills.find((s) => s.id === skillId)!;
  for (const [suffix, description] of facets)
    skill.facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });
}

// Figure-based K–5 geometry: each facet names exactly what its items assess.
for (const [skillId, facets] of [
  [
    "volume-cubes",
    [
      [
        "cube-prism-volume",
        "Find the volume of a prism built from unit cubes by counting layers, including hidden cubes.",
      ],
    ],
  ],
  [
    "prism-volume",
    [
      [
        "edge-product",
        "Calculate rectangular prism volume from three whole-centimeter edges.",
      ],
      [
        "missing-edge",
        "Find a missing whole-centimeter edge from a prism's volume and two edges.",
      ],
      [
        "additive-volume",
        "Add the volumes of two non-overlapping rectangular prisms of equal depth.",
      ],
    ],
  ],
  [
    "coordinate-first-quadrant",
    [
      [
        "ordered-pairs",
        "Locate and name whole-number points in the first quadrant.",
      ],
      ["grid-moves", "Find the coordinates reached by moves right and up."],
    ],
  ],
] as const) {
  const skill = skills.find((s) => s.id === skillId)!;
  for (const [suffix, description] of facets)
    skill.facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });
}
// Exact forward formulas are bounded facets of broader circle measurement.
for (const [skillId, facets] of [
  [
    "circle-measurement",
    [
      [
        "exact-circumference",
        "Calculate exact circle circumference from a positive radius or diameter.",
      ],
      [
        "exact-area",
        "Calculate exact circle area from a positive radius or diameter.",
      ],
    ],
  ],
  [
    "arc-sector-measure",
    [
      [
        "degree-arc-length",
        "Calculate exact arc length using a stated central angle in degrees.",
      ],
      [
        "degree-sector-area",
        "Calculate exact sector area using a stated central angle in degrees.",
      ],
    ],
  ],
] as const) {
  const skill = skills.find((s) => s.id === skillId)!;
  for (const [suffix, description] of facets)
    skill.facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });
  if (!skill.alignments.some((a) => a.standardId === "SAT.geometry"))
    skill.alignments.push({
      standardId: "SAT.geometry",
      basis: "editorial",
      facet:
        skillId === "circle-measurement"
          ? "Calculate exact circle circumference and area from a radius or diameter; broader modeling and inverse measurements require separate assessment."
          : "Calculate exact arc length and sector area from a stated central angle in degrees; radians, inverse measurements and contextual models require separate assessment.",
    });
}
const integerExponentSkill = skills.find((s) => s.id === "exponent-laws")!;
integerExponentSkill.facets.push({
  id: "exponent-laws.negative-rational-powers",
  description:
    "Evaluate negative integer powers of bounded nonzero rational bases.",
  status: "implemented",
});
integerExponentSkill.facets.push({
  id: "exponent-laws.same-base-product",
  description:
    "Find the combined integer exponent of two powers with the same nonzero base.",
  status: "implemented",
});
integerExponentSkill.facets.push({
  id: "exponent-laws.same-base-quotient",
  description:
    "Find the combined integer exponent of a quotient with the same nonzero base.",
  status: "implemented",
});
integerExponentSkill.facets.push({
  id: "exponent-laws.nested-integer-powers",
  description:
    "Find the combined integer exponent of a power raised to an integer power.",
  status: "implemented",
});
// Narrow computational facets do not certify the full statistics domain.
const signedDataSkill = skills.find((s) => s.id === "signed-data-summaries")!;
for (const [id, description] of [
  [
    "finite-median",
    "Calculate the exact median of five to nine listed signed whole or decimal values, retaining repetitions.",
  ],
  [
    "finite-range",
    "Calculate the exact range of five to nine listed signed whole or decimal values.",
  ],
  [
    "median-halves-iqr",
    "Calculate exact interquartile range for five to nine listed values under the stated median-of-halves convention.",
  ],
])
  signedDataSkill.facets.push({
    id: `signed-data-summaries.${id}`,
    description,
    status: "implemented",
  });

const completingSquareSkill = skills.find((s) => s.id === "complete-square")!;
for (const [id, description] of [
  [
    "missing-square-constant",
    "Find the exact constant completing a monic quadratic with a bounded integer linear coefficient to a square.",
  ],
  [
    "monic-square-rewrite",
    "Recognize an exact completed-square identity for a monic quadratic with bounded integer coefficients.",
  ],
  [
    "nonmonic-square-rewrite",
    "Recognize an exact completed-square identity for a quadratic with bounded signed integer coefficients and leading coefficient other than one.",
  ],
])
  completingSquareSkill.facets.push({
    id: `complete-square.${id}`,
    description,
    status: "implemented",
  });
// Narrow integer-factor tasks do not assess every polynomial factorization method.
const factoringSkill = skills.find((s) => s.id === "factor-quadratics")!;
for (const [id, description] of [
  [
    "monomial-gcf",
    "Extract the positive greatest common monomial factor from a bounded integer polynomial of degree one through three.",
  ],
  [
    "monic-integer-factors",
    "Factor bounded monic quadratics with nonzero constant terms into integer linear factors.",
  ],
  [
    "nonmonic-integer-factors",
    "Factor bounded nonmonic quadratics into primitive integer linear factors while retaining signed numerical content.",
  ],
])
  factoringSkill.facets.push({
    id: `factor-quadratics.${id}`,
    description,
    status: "implemented",
  });

// Numeric square-root tasks cover bounded parts of rational-exponent work.
const radicalSkill = skills.find((s) => s.id === "rational-exponents")!;
for (const [suffix, description] of [
  [
    "numeric-square-root-simplification",
    "Extract square factors from nonnegative integer radicands.",
  ],
  [
    "numeric-radical-sums",
    "Simplify and combine two signed numeric square-root terms, retaining unlike roots.",
  ],
  [
    "numeric-radical-products",
    "Multiply and simplify two signed numeric square-root terms.",
  ],
  [
    "single-radical-denominator",
    "Rationalize a nonzero numeric fraction with one square-root term in its denominator.",
  ],
])
  radicalSkill.facets.push({
    id: `rational-exponents.${suffix}`,
    description,
    status: "implemented",
  });

// Grade 8 real-number tasks.
for (const [skillId, suffix, description] of [
  [
    "irrational-numbers",
    "classify-forms",
    "Identify the rational or irrational number among roots, integers, fractions, terminating and repeating decimals, multiples of π and a non-repeating patterned decimal.",
  ],
  [
    "irrational-numbers",
    "repeating-to-fraction",
    "Write a repeating decimal as a fraction in simplest form.",
  ],
  [
    "approximate-roots",
    "integer-bounds",
    "Locate a square or cube root of a whole number between consecutive whole numbers.",
  ],
  [
    "approximate-roots",
    "nearest-tenth",
    "Approximate the square root of a whole number to the nearest tenth using squares of tenths and the halfway point.",
  ],
  [
    "approximate-roots",
    "compare-forms",
    "Order square roots, cube roots, fractions and decimals by placing each between consecutive tenths.",
  ],
  [
    "approximate-roots",
    "root-equations",
    "Find all real solutions of x² = p for positive rational p and x³ = p for integer p, with root symbols for irrational solutions.",
  ],
  [
    "scientific-notation",
    "standard-form",
    "Convert positive numbers between scientific notation and standard form.",
  ],
  [
    "scientific-notation",
    "compare-magnitude",
    "Find how many times as large one number in scientific notation is as another.",
  ],
  [
    "scientific-notation",
    "operations",
    "Multiply, divide, add and subtract numbers in scientific notation, giving the result in scientific notation.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// Bounded counting and discrete-probability tasks; each facet names its limits.
// Area, surface area and volume facets (grades 6–8) name their limits too.
for (const [skillId, suffix, description] of [
  [
    "triangle-area",
    "base-height-triangles",
    "Find triangle areas from a base and its perpendicular height, including right and obtuse triangles and figures that also label slanted sides.",
  ],
  [
    "triangle-area",
    "polygon-decomposition",
    "Find areas of parallelograms, trapezoids and pentagons by rearranging or splitting them into rectangles and triangles.",
  ],
  [
    "surface-area",
    "prism-pyramid-nets",
    "Find surface area by adding the face areas shown in nets of rectangular prisms, triangular prisms and square pyramids.",
  ],
  [
    "fractional-prism-volume",
    "unit-fraction-packing",
    "Count the cubes with edges of 1/2, 1/3 or 1/4 that fill a rectangular prism and find its volume as count times cube volume.",
  ],
  [
    "fractional-prism-volume",
    "fraction-edge-formula",
    "Find a rectangular prism's volume, or a missing edge, with fractional edge lengths using V = lwh.",
  ],
  [
    "composite-measurement",
    "composite-polygon-area",
    "Find areas of L-, T- and U-shaped figures and of rectangles with a corner cut off, recovering unlabeled sides.",
  ],
  [
    "composite-measurement",
    "composite-prism-volume",
    "Find the volume of right prisms with L- or T-shaped faces as face area times depth.",
  ],
  [
    "composite-measurement",
    "composite-prism-surface-area",
    "Find the surface area of right prisms with L- or T-shaped faces as twice the face area plus perimeter times depth.",
  ],
  [
    "curved-solid-volume",
    "cylinder-volume",
    "Find a cylinder's volume exactly as a multiple of pi or with 3.14, and its height from its volume.",
  ],
  [
    "curved-solid-volume",
    "cone-sphere-volume",
    "Find the volume of cones, spheres and hemispheres exactly as a multiple of pi or with 3.14.",
  ],

  [
    "systems-modeling",
    "two-unknowns",
    "Write and solve a count equation and a value equation for two unknown amounts.",
  ],
  [
    "systems-modeling",
    "feasible-combination",
    "Choose the combination that meets every constraint of a situation, with the feasible region shaded.",
  ],
  [
    "inequality-regions",
    "read-region",
    "Read the inequality or system shown by a shaded half-plane or overlap, with solid or dashed boundaries.",
  ],
  [
    "inequality-regions",
    "test-point",
    "Decide which point solves a two-variable inequality, including points on the boundary.",
  ],
  [
    "symbolic-linear-constraints",
    "letter-coefficients",
    "Solve linear equations and inequalities with a letter coefficient under its stated condition.",
  ],
  [
    "symbolic-linear-constraints",
    "exceptional-cases",
    "Find the parameter value that gives a linear equation or system no solution or infinitely many.",
  ],
  [
    "equation-reasoning",
    "justify-steps",
    "Name the property that justifies each step of solving a linear equation, and find a broken step.",
  ],
  [
    "elimination-proof",
    "sum-keeps-solutions",
    "Add equations of a system and recognize the equivalent system and why it keeps every solution.",
  ],
  [
    "coordinate-polygons",
    "aligned-side-lengths",
    "Find the length of a horizontal or vertical side of a polygon from the coordinates of its endpoints, including sides that cross an axis.",
  ],
  [
    "coordinate-polygons",
    "rectangle-perimeter-area",
    "Find the perimeter or area of a rectangle with horizontal and vertical sides from the coordinates of its vertices.",
  ],
  [
    "coordinate-distance",
    "pythagorean-distance",
    "Find the distance between two points as a whole number or a simplified square root using the Pythagorean theorem.",
  ],
  [
    "rigid-motions",
    "coordinate-images",
    "Find image coordinates under a translation, a reflection over an axis or a rotation of 90° or 180° about the origin.",
  ],
  [
    "rigid-motions",
    "identify-motion",
    "Identify the single translation, axis reflection or rotation about the origin that maps one triangle onto another.",
  ],
  [
    "dilations-similarity",
    "origin-dilations",
    "Find image coordinates and scale factors of dilations centered at the origin.",
  ],
  [
    "dilations-similarity",
    "similar-triangle-sides",
    "Find a missing side of similar triangles from corresponding sides and the scale factor.",
  ],
  [
    "scale-drawings",
    "lengths-and-areas",
    "Find actual lengths, drawing lengths and actual areas from a scale drawing, with areas scaled by the square of the scale.",
  ],
  [
    "function-domain-range",
    "graph-domain-range",
    "Read a function's domain or range from its graph on an integer grid, using filled and open endpoints and turning points.",
  ],
  [
    "function-domain-range",
    "contextual-domain",
    "Choose the domain or range that a situation allows: whole-number counts with a maximum, or continuous time until a quantity runs out.",
  ],
  [
    "function-domain-range",
    "function-definition",
    "Decide whether a relation given by ordered pairs or an equation assigns exactly one output to each input.",
  ],
  [
    "average-rate-change",
    "from-formula",
    "Compute an exact average rate of change over an interval from a quadratic, exponential or height formula, or from two function values.",
  ],
  [
    "average-rate-change",
    "from-graph-table",
    "Compute an average rate of change as the slope of a secant on a graph, or between two columns of a table, with units in context.",
  ],
  [
    "linear-equation-modeling",
    "solve-model",
    "Write and solve a linear equation or inequality for a fee and a rate, two equal plans, a perimeter or a budget.",
  ],
  [
    "linear-equation-modeling",
    "choose-model",
    "Choose the linear equation for a situation given in words, a graph or a table, telling the starting amount from the rate.",
  ],
  [
    "formula-rearrangement",
    "isolate-variable",
    "Solve a geometry, science, finance or line formula for a named variable.",
  ],
  [
    "formula-rearrangement",
    "rearrange-and-substitute",
    "Find one variable of a formula from the others by isolating it and substituting.",
  ],
  [
    "graph-solution-sets",
    "point-on-graph",
    "Decide which point lies on the graph of a linear, quadratic or absolute-value equation by substitution.",
  ],
  [
    "graph-solution-sets",
    "missing-coordinate",
    "Find the exact missing coordinate of a point on the graph of a line or parabola.",
  ],
  [
    "angle-relationships",
    "known-angle-pairs",
    "Find an unknown angle from supplementary, complementary, vertical, adjacent or full-turn relationships shown in an exact figure.",
  ],
  [
    "angle-relationships",
    "angle-equations",
    "Write and solve a linear equation for an unknown angle from supplementary, complementary, adjacent or vertical angles.",
  ],
  [
    "triangle-angle-theorems",
    "triangle-sum",
    "Find unknown triangle angles, or x, from the 180° angle sum.",
  ],
  [
    "triangle-angle-theorems",
    "exterior-angle",
    "Use an exterior angle as the sum of the two remote interior angles.",
  ],
  [
    "triangle-angle-theorems",
    "parallel-transversal",
    "Find angles where a transversal crosses parallel lines using equal and supplementary pairs.",
  ],
  [
    "triangle-construction",
    "side-lengths",
    "Decide which side-length triples form a triangle by the triangle inequality.",
  ],
  [
    "triangle-construction",
    "third-side-range",
    "Find the possible whole-number lengths of a triangle's third side.",
  ],
  [
    "triangle-construction",
    "determining-conditions",
    "Decide whether given side and angle conditions determine exactly one triangle, more than one, or none.",
  ],
  [
    "solid-cross-sections",
    "prism-pyramid-sections",
    "Name the plane sections of right rectangular prisms and pyramids.",
  ],
  [
    "solid-cross-sections",
    "section-areas",
    "Find the areas of plane sections of right rectangular prisms and pyramids.",
  ],
  [
    "gcf-lcm",
    "greatest-common-factor",
    "Find the greatest common factor of two whole numbers up to 100, including equal-sets and square-tile contexts.",
  ],
  [
    "gcf-lcm",
    "least-common-multiple",
    "Find the least common multiple of two whole numbers from 2 to 12, including package and repeating-time contexts.",
  ],
  [
    "gcf-lcm",
    "distributive-gcf",
    "Express a sum of two whole numbers up to 100 as their greatest common factor times a sum with no common factor.",
  ],
  [
    "integer-division",
    "standard-algorithm",
    "Divide multidigit whole numbers by two-digit divisors with the standard algorithm.",
  ],
  [
    "integer-division",
    "remainder-meaning",
    "Interpret a whole-number remainder in context as one more group, a dropped part or the amount left over.",
  ],
  [
    "signed-numbers",
    "opposite-quantities",
    "Represent quantities in opposite directions from a reference 0 with positive and negative numbers.",
  ],
  [
    "signed-numbers",
    "opposites-on-line",
    "Read integers on a number line and find opposites, including the opposite of an opposite.",
  ],
  [
    "rational-stories",
    "signed-decimal-stories",
    "Solve multistep temperature, elevation and account-balance problems with signed decimals exactly.",
  ],
  [
    "unit-rates",
    "whole-quantity-unit-rates",
    "Find a unit rate from two whole-number or money quantities in the direction the question asks, with whole, decimal or fraction results.",
  ],
  [
    "unit-rates",
    "unit-price-comparison",
    "Compare two package prices by their unit prices and choose the better buy or recognize equal unit prices.",
  ],
  [
    "ratio-tables",
    "missing-table-value",
    "Find a missing whole-number value in a table of equivalent ratios by scaling the simplest ratio.",
  ],
  [
    "ratio-tables",
    "double-number-line-value",
    "Find a missing whole-number value on a double number line through the unit rate.",
  ],
  [
    "rational-unit-rates",
    "fraction-quotient-rates",
    "Find a unit rate from a fractional amount per fractional or whole quantity by dividing fractions.",
  ],
  [
    "multiplicative-stories",
    "operation-model",
    "Choose the multiplication or division equation that models an equal-groups, array or measurement story with an unknown product, group size or number of groups.",
  ],
  [
    "multiplicative-stories",
    "story-solution",
    "Solve an equal-groups, array or measurement story within 100 by multiplication or division.",
  ],
  [
    "rule-patterns",
    "number-rule-terms",
    "Generate later terms of a whole-number pattern from its start and an add, subtract or multiply-by rule.",
  ],
  [
    "rule-patterns",
    "rule-features",
    "Identify features every term of an add-rule pattern shares, such as parity, a common factor or a fixed ones digit.",
  ],
  [
    "related-patterns",
    "paired-terms",
    "Relate matching terms of two patterns that start at 0 through a table of ordered pairs and their first-quadrant graph.",
  ],
  [
    "dependent-variables",
    "equation-from-table-graph",
    "Choose the equation giving the dependent variable from a context table and graph.",
  ],
  [
    "dependent-variables",
    "use-equation",
    "Use an equation between an independent and a dependent variable to find either value.",
  ],
  [
    "compare-functions",
    "rate-and-initial-value",
    "Compare rates of change and initial values of two linear functions given in different representations.",
  ],
  [
    "compare-functions",
    "linear-or-nonlinear",
    "Recognize linear functions written in several forms and distinguish them from nonlinear rules.",
  ],
  [
    "one-step-equations",
    "inverse-operation",
    "Solve a one-operation equation with whole numbers, decimals or fractions by applying the inverse operation to both sides.",
  ],
  [
    "one-step-equations",
    "story-equation",
    "Choose the one-step equation that represents a story together with its solution.",
  ],
  [
    "one-step-equations",
    "balance-model",
    "Find an unknown weight on a level balance by removing equal weights or splitting both pans equally.",
  ],
  [
    "two-step-equations",
    "symbolic-solve",
    "Solve px + q = r and p(x + q) = r with signed integers or decimals by undoing operations in reverse order.",
  ],
  [
    "two-step-equations",
    "story-solve",
    "Write and solve px + q = r or p(x + q) = r for a story.",
  ],
  [
    "two-step-equations",
    "story-equation",
    "Choose the two-step equation that represents a story, distinguishing repeated from one-time amounts and px + q from p(x + q).",
  ],
  [
    "two-step-equations",
    "balance-model",
    "Find an unknown weight on a level balance showing px + q = r or p(x + q) = r.",
  ],
  [
    "simple-inequalities",
    "context-inequality",
    "Write x > c, x < c, x ≥ c or x ≤ c for a condition stated in words.",
  ],
  [
    "simple-inequalities",
    "graph-reading",
    "Read the inequality shown by a graphed half-line on a number line.",
  ],
  [
    "simple-inequalities",
    "graph-choice",
    "Choose the number line that shows the solutions of a simple inequality.",
  ],
  [
    "simple-inequalities",
    "solution-recognition",
    "Recognize which numbers solve a simple inequality and that it has infinitely many solutions.",
  ],
  [
    "compound-probability",
    "multiplication-principle",
    "Count outcomes of two to four independent choice stages, including codes with repeated symbols, by the multiplication principle.",
  ],
  [
    "permutations-combinations",
    "ordered-selections",
    "Count arrangements without repetition, including factorials, as products of decreasing factors.",
  ],
  [
    "permutations-combinations",
    "unordered-selections",
    "Count groups when order does not matter by dividing arrangements by the orders of one group.",
  ],
  [
    "permutations-combinations",
    "selection-probability",
    "Find exact probabilities for random groups drawn from two kinds by counting favorable and total groups.",
  ],
  [
    "independent-events",
    "equally-likely-pairs",
    "Find both, neither and at-least-one probabilities for two independent equally likely devices using products and complements.",
  ],
  [
    "expected-value",
    "equally-likely-payoffs",
    "Find exact expected payouts and net gains after a fixed cost for equally likely spinner sections.",
  ],
  [
    "signed-addition",
    "signed-fraction-sums",
    "Add or subtract two signed fractions with different denominators and reduce the result.",
  ],
  [
    "signed-multiplication",
    "signed-fraction-products",
    "Multiply or divide two signed fractions and reduce the result.",
  ],
  [
    "complex-fractions",
    "numeric-complex-fractions",
    "Simplify a complex fraction whose numerator and denominator are a fraction or a sum or difference of a fraction and a fraction or whole number, where a single numerator fraction or any sum or difference may be negative.",
  ],
  [
    "rational-exponents",
    "rational-base-fractional-powers",
    "Evaluate a positive rational base that is an exact nth power raised to a fractional exponent m/n, including negative exponents.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// The function toolkit: bounded tasks, each naming its limits.
for (const [skillId, suffix, description] of [
  [
    "piecewise-functions",
    "evaluate",
    "Evaluate a piecewise-linear function from its rule or graph, at boundaries and in pricing stories.",
  ],
  [
    "piecewise-functions",
    "read-and-rewrite",
    "Rewrite an absolute value as two linear pieces, read a piece's rule from a graph, and count solutions on a piecewise graph.",
  ],
  [
    "function-transformations",
    "equations",
    "Match shifts, vertical stretches and reflections of parent graphs with their equations, and describe changes to a rule.",
  ],
  [
    "function-transformations",
    "points-and-symmetry",
    "Follow a point through a transformation and use even and odd symmetry.",
  ],
  [
    "function-composition",
    "evaluate",
    "Evaluate compositions from formulas, tables and graphs, and find inputs excluded from a composition's domain.",
  ],
  [
    "function-composition",
    "expressions",
    "Write compositions as expressions in either order, and decompose a function into outer and inner parts.",
  ],
  [
    "inverse-functions",
    "values",
    "Find values of an inverse function from a formula, a table or a graph.",
  ],
  [
    "inverse-functions",
    "find-and-restrict",
    "Find inverses of linear functions and of quadratics restricted to one side of the vertex, and choose a one-to-one domain.",
  ],
  [
    "cross-representation-comparison",
    "features",
    "Compare maxima, minima, intercepts and average rates of change of functions given by formulas, graphs and tables.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// Quadratic and polynomial structure: bounded tasks, each naming its limits.
for (const [skillId, suffix, description] of [
  [
    "quadratic-graphs",
    "vertex",
    "Find a parabola's vertex from vertex form, standard form or its graph on an integer grid.",
  ],
  [
    "quadratic-graphs",
    "axis-of-symmetry",
    "Find a parabola's axis of symmetry from its zeros, two points at the same height, or x = −b/(2a).",
  ],
  [
    "quadratic-graphs",
    "translations",
    "Connect translations of y = x² by whole units with y = (x − h)² + k.",
  ],
  [
    "expression-structure",
    "binomial-products",
    "Expand a product of two binomials as the regions of an area model.",
  ],
  [
    "expression-structure",
    "interpret-parts",
    "Interpret a constant, coefficient or growth factor of a formula in context.",
  ],
  [
    "expression-structure",
    "rewrite-by-structure",
    "Rewrite an expression as a product by seeing a difference of squares or a perfect square in it.",
  ],
  [
    "polynomial-zeros",
    "factors-and-zeros",
    "Connect the linear factors of a cubic with its zeros, x-intercepts and end behavior.",
  ],
  [
    "polynomial-zeros",
    "multiplicity",
    "Tell from a squared or single factor whether a graph touches or crosses the x-axis.",
  ],
  [
    "polynomial-division",
    "remainder-theorem",
    "Find the remainder of p(x) ÷ (x − a) as p(a), or a coefficient that makes x − a a factor.",
  ],
  [
    "polynomial-division",
    "divide-by-linear",
    "Divide a cubic by x − a into a quotient and remainder with synthetic division.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// Attribute tasks compare and measure from drawn strips, balances, jars and
// scales; hands-on measuring and estimation remain planned.
for (const [skillId, suffix, description] of [
  [
    "compare-attributes",
    "length-weight-capacity-comparison",
    "Compare two lengths aligned or not, read a balance for heavier, lighter or the same, and compare capacity by pouring.",
  ],
  [
    "measure-equal-units",
    "unit-iteration",
    "Measure a length by counting equal units end to end, recognize gaps, overlaps and shifted starts, and order three lengths by transitivity.",
  ],
  [
    "mass-volume",
    "grams-liters-reading-and-stories",
    "Find a mass in grams from balancing standard masses, read liters on scales with ticks of 1, 2 or 5, and solve one-step stories in grams, kilograms and liters.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// Clock and money tasks read given analog clocks and generic coins and bills;
// digital clocks and learner-set hands remain planned.
for (const [skillId, suffix, description] of [
  [
    "clock-half-hours",
    "hour-half-hour-reading",
    "Read and match analog clocks on the hour and half hour, and name the hour when the hour hand is between numerals.",
  ],
  [
    "clock-five-minutes",
    "five-minute-reading",
    "Read and match analog clocks in five-minute steps, count minutes by fives, and choose a.m. or p.m. from a daily activity.",
  ],
  [
    "money-values",
    "coin-bill-totals",
    "Count quarters, dimes, nickels, pennies and one- and five-dollar bills, make a dollar, pay an exact price and find money left.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// Decimal tasks assess reading, renaming, comparing, rounding and computing
// with given decimals; written justification and models drawn by the learner
// remain planned.
for (const [skillId, suffix, description] of [
  [
    "decimal-fractions",
    "tenths-hundredths-notation",
    "Name shaded tenths and hundredths of one whole as decimals, rename tenths as hundredths, and read tenths and hundredths on a number line.",
  ],
  [
    "compare-decimals",
    "hundredths-comparison",
    "Choose the greater or lesser of two decimals with one or two places, including pairs where the shorter decimal is greater.",
  ],
  [
    "decimal-place-value",
    "thousandths-read-compare-round",
    "Name the value of a decimal digit, write a decimal from expanded form, compare decimals to thousandths and round to the nearest whole, tenth or hundredth.",
  ],
  [
    "decimal-algorithms",
    "multidigit-decimal-operations",
    "Add, subtract, multiply and divide multidigit decimals with terminating results.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// Grade-4 measurement intervals and decimal money. Only the new templates
// map here. Older unit-conversion types stay on unit-conversion.core.
for (const [skillId, suffix, description] of [
  [
    "unit-conversion",
    "tables-intervals",
    "Complete conversion tables, rename a smaller unit as a larger unit, find elapsed time that crosses an hour, read a fraction on a measurement scale, and choose a measuring tool.",
  ],
  [
    "decimal-money-operations",
    "operations",
    "Add and subtract decimals through hundredths, solve decimal money stories including change and the fewest coins, and write a bill and coins as a decimal.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// Early fraction tasks assess recognition, naming and comparison from given
// models; learner-drawn partitions and written justification remain planned.
for (const [skillId, suffix, description] of [
  [
    "halves-and-quarters",
    "equal-share-recognition",
    "Recognize halves and quarters of circles and rectangles, name shaded shares, and compare one half with one quarter of the same whole.",
  ],
  [
    "thirds-and-partitions",
    "equal-share-naming",
    "Recognize and name halves, thirds and quarters, including a whole as all of its parts and equal shares with different shapes.",
  ],
  [
    "partition-area",
    "equal-area-unit-fraction",
    "Name one of several equal-area grid regions as a unit fraction of a rectangle's area and find that part's area.",
  ],
  [
    "compare-fractions",
    "same-whole-comparison",
    "Choose the greater or lesser of two fractions of one whole with a common numerator or a common denominator.",
  ],
  [
    "fraction-comparison",
    "unlike-fraction-comparison",
    "Choose the greater or lesser of two proper fractions with different numerators and denominators.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// Comparison and place-value tasks cover bounded parts of their number skills.
for (const [skillId, suffix, description] of [
  [
    "compare-small-groups",
    "paired-rows",
    "Decide whether a row of up to ten circles or squares has more, fewer or the same number, including rows whose spacing misleads.",
  ],
  [
    "compare-numerals",
    "numerals-to-ten",
    "Choose the greater or lesser of two different numerals from 0 to 10.",
  ],
  [
    "compare-two-digit",
    "tens-then-ones",
    "Compare two two-digit numbers by tens and then ones, and select the true <, = or > statement.",
  ],
  [
    "compare-three-digit",
    "highest-differing-place",
    "Compare two three-digit numbers at the highest differing place, and select the true <, = or > statement.",
  ],
  [
    "large-place-value",
    "digit-value-and-comparison",
    "Name the value of a digit and compare whole numbers from 1,000 to 999,999.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// Early data displays: sorting, picture graphs and scaled bar graphs (K–3).
for (const [skillId, suffix, description] of [
  [
    "sort-and-count",
    "shape-groups",
    "Sort shapes by kind and count the objects in one group.",
  ],
  [
    "sort-and-count",
    "compare-groups",
    "Sort shapes by kind and identify the group with the most or fewest.",
  ],
  [
    "categorical-data",
    "three-category-questions",
    "Answer total and comparison questions from a three-category picture graph.",
  ],
  [
    "scaled-graphs",
    "scaled-picture-graphs",
    "Read picture graphs with a key of 2, 5 or 10, including half symbols.",
  ],
  [
    "scaled-graphs",
    "scaled-bar-graphs",
    "Read scaled bar graphs and solve one- and two-step how-many-more problems.",
  ],
  [
    "line-plots",
    "read-whole-unit-plots",
    "Read counts and length differences from a whole-unit line plot.",
  ],
  [
    "fraction-line-plots",
    "read-half-quarter-plots",
    "Count measurements at or beyond half- and quarter-unit lengths on a line plot.",
  ],
  [
    "fraction-plot-arithmetic",
    "like-fraction-plot-operations",
    "Add and subtract like-fraction lengths read from a line plot.",
  ],
  [
    "fraction-plot-arithmetic",
    "build-match-center",
    "Build a fractional line plot from a list, choose the plot that matches a list, and find the mode, median or range.",
  ],
  [
    "frequency-bar-graphs",
    "tables-and-scaled-bars",
    "Build a frequency table with intervals of 5, 10, 25, 50 or 100, and answer a two-step question from a frequency table or a scaled bar graph.",
  ],
  [
    "fraction-plot-computation",
    "equal-share",
    "Find the equal share of fractional amounts pooled from a line plot.",
  ],
  [
    "statistical-questions",
    "recognize-variability",
    "Recognize a question that anticipates variability in its answers.",
  ],
  [
    "mean-median",
    "dot-plot-mean",
    "Calculate the exact mean of whole-number data shown in a dot plot.",
  ],
  [
    "mean-median",
    "mean-total-relation",
    "Use mean × count = total to find a missing value.",
  ],
  ["distribution-plots", "histograms", "Count values in histogram intervals."],
  [
    "distribution-plots",
    "box-plots",
    "Read five-number summaries and quarters of data from box plots.",
  ],
  [
    "variability",
    "mean-absolute-deviation",
    "Calculate the mean absolute deviation of dot-plot data.",
  ],
  [
    "variability",
    "dot-plot-iqr",
    "Calculate the interquartile range of dot-plot data.",
  ],
  [
    "variability",
    "appropriate-center",
    "Choose the median as the typical value when an extreme value pulls the mean.",
  ],
  [
    "sampling",
    "representative-samples",
    "Choose the random sampling method that represents a population.",
  ],
  [
    "sampling",
    "population-estimates",
    "Scale a random sample's fraction up to a population count.",
  ],
  [
    "sampling",
    "sampling-variation",
    "Combine the varying counts of many random samples into one estimate.",
  ],
  [
    "compare-distributions",
    "centers-in-mads",
    "Express the difference between two means as a multiple of their shared MAD.",
  ],
  [
    "compare-distributions",
    "box-plot-comparison",
    "Compare medians and interquartile ranges of two box plots on one scale.",
  ],
  [
    "scatterplots",
    "association-patterns",
    "Classify a scatter plot's association as positive linear, negative linear, nonlinear or none.",
  ],
  [
    "scatterplots",
    "trend-line-models",
    "Predict with a trend line and interpret its slope in context.",
  ],
  [
    "two-way-tables",
    "complete-tables",
    "Find missing counts in a two-way table from its row and column totals.",
  ],
  [
    "two-way-tables",
    "relative-frequency-association",
    "Compare relative frequencies within rows to judge association.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// Place-value addition and subtraction cover bounded parts of their skills.
for (const [skillId, suffix, description] of [
  [
    "addition-within-100",
    "two-digit-sums",
    "Add two two-digit numbers with sums to 100 and find the addend that makes 100.",
  ],
  [
    "subtraction-within-100",
    "two-digit-differences",
    "Subtract a two-digit number from a number up to 100, regrouping a ten when needed.",
  ],
  [
    "add-subtract-thousands",
    "three-digit-algorithms",
    "Add and subtract three-digit numbers within 1000, regrouping in any place and across zeros.",
  ],
  [
    "whole-add-subtract",
    "six-digit-algorithms",
    "Add and subtract whole numbers of four to six digits with the standard algorithm.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// Fact, counting and mental place-value tasks cover bounded parts of their skills.
for (const [skillId, suffix, description] of [
  [
    "facts-within-5",
    "sums-differences-to-five",
    "Add or subtract with numbers and results from 0 to 5, including zero.",
  ],
  [
    "counting-arithmetic",
    "count-on-back-steps",
    "Count on or back from a start within 0 to 20, and name the number added or subtracted by a count.",
  ],
  [
    "addition-facts",
    "facts-across-ten",
    "Add one-digit numbers with sums 11 to 18 and subtract within 20, mostly across ten.",
  ],
  [
    "mental-tens-hundreds",
    "ten-hundred-more-less",
    "Add or subtract 10 or 100 to or from a number from 100 to 900, including regrouping across a hundred.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// Multiplication and division tasks cover bounded parts of their skills.
for (const [skillId, suffix, description] of [
  [
    "multiply-tens",
    "one-digit-times-tens",
    "Multiply a one-digit number by a multiple of ten from 10 to 90.",
  ],
  [
    "whole-multiplication",
    "one-digit-factor",
    "Multiply a two- to four-digit number by a one-digit number.",
  ],
  [
    "whole-multiplication",
    "two-digit-area-model",
    "Find a two-digit by two-digit product from an area model split by place value.",
  ],
  [
    "multidigit-products",
    "two-digit-multiplier",
    "Multiply a two- or three-digit number by a two-digit number.",
  ],
  [
    "whole-division",
    "one-digit-divisor",
    "Find whole-number quotients and remainders for dividends up to 9,999 and one-digit divisors.",
  ],
  [
    "multidigit-quotients",
    "two-digit-divisor",
    "Find exact whole-number quotients for dividends up to 9,999 and two-digit divisors.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// One-digit multiplication and division with arrays cover bounded parts of their skills.
for (const [skillId, suffix, description] of [
  [
    "multiplication-facts",
    "array-facts",
    "Find products of factors 2 to 10 from an equation, a covered dot array, a story of equal rows, or the turned array.",
  ],
  [
    "division-facts",
    "related-facts",
    "Find quotients within 100 from the related multiplication fact, a covered array, or rows of chairs.",
  ],
  [
    "missing-factor",
    "unknown-factor-divisor",
    "Find an unknown factor or divisor in a one-digit multiplication or division equation within 100.",
  ],
  [
    "division-meaning",
    "share-measure",
    "Find the size of each share or the number of groups when counters or objects divide exactly.",
  ],
  [
    "arithmetic-patterns",
    "table-patterns",
    "Find a product in a multiplication-table window from the row step, doubling, or the sum of two rows.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// Counting, number-line, rounding and powers-of-ten tasks cover bounded facets.
for (const [skillId, suffix, description] of [
  [
    "count-to-100",
    "counts-and-chart",
    "Find a missing number in a count by ones or tens within 100, or in a window of the hundred chart.",
  ],
  [
    "write-numerals",
    "frames-to-twenty",
    "Write the numeral for 0 to 20 counters shown in ten-frames.",
  ],
  [
    "number-line-arithmetic",
    "tens-and-ones-hops",
    "Add or subtract within 100 as a tens hop and an ones hop, and find a hop's length between two numbers.",
  ],
  [
    "round-whole-numbers",
    "nearest-ten-hundred",
    "Round whole numbers below 1,000 to the nearest ten or hundred, including halfway values and carries.",
  ],
  [
    "large-place-value",
    "rounding-large",
    "Round whole numbers through 999,999 to the nearest ten, hundred, thousand, ten thousand or hundred thousand, including numbers through 10,000.",
  ],
  [
    "large-place-value",
    "ten-times",
    "Compare the values of one digit in two places of a whole number. Each place to the left is worth ten times as much.",
  ],
  [
    "large-place-value",
    "digit-shift",
    "Find the value of a digit after it shifts one place left or right, and multiply a whole number by 10 or 100.",
  ],
  [
    "large-place-value",
    "number-names",
    "Match a whole number up to 1,000,000 with its number name, in either direction.",
  ],
  [
    "large-place-value",
    "scaled-line",
    "Read or locate a whole number on a number line counted by 1,000, 10,000 or 100,000.",
  ],
  [
    "powers-of-ten",
    "shift-by-powers",
    "Multiply or divide by 10, 100 or 1,000 written plainly or as powers of ten.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });

// Bounded rational-expression steps do not establish all rational operations.
for (const [skillId, suffix, description] of [
  [
    "rational-expression-domain",
    "factored-denominator",
    "Identify all excluded real inputs from a denominator given as two monic linear factors, including repeated factors and a numerator sharing a factor.",
  ],
  [
    "rational-expressions",
    "cancel-common-linear-factor",
    "Recognize a simplified quotient of bounded quadratics with one common monic linear factor, while retaining both distinct original excluded inputs. Does not assess addition, subtraction, multiplication or division of separate rational expressions.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description: description!,
      status: "implemented",
    });

// These introductory slices do not establish full skill coverage.
for (const [skillId, suffix, description] of [
  [
    "geometric-proof",
    "angle-step-reasons",
    "Choose a reason for one angle statement from explicit givens: vertical angles, a linear pair, corresponding angles on parallel lines, or triangle angle sum. Constructed and multistep proofs require separate assessment.",
  ],
  [
    "rational-equation-one-denominator",
    "constant-numerator",
    "Construct an exact solution for a nonzero integer numerator over a monic linear denominator equaling a nonzero integer. Multiple denominators require separate assessment.",
  ],
  [
    "rational-equations",
    "linear-domain-check",
    "Choose all solutions for bounded linear-over-monic-linear equations, including excluded candidates, identities on the original domain and contradictions. Higher-degree and multiple denominators require separate assessment.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description: description!,
      status: "implemented",
    });

// Bounded square-root equations; higher-degree radicands and multiple roots are separate tasks.
for (const [skillId, suffix, description] of [
  [
    "square-root-equations",
    "isolated-linear-radicand",
    "Construct an exact rational solution when a square root of a nonconstant linear expression equals a nonnegative integer.",
  ],
  [
    "square-root-equations",
    "outside-constant",
    "Undo an outside integer addition or subtraction, then construct an exact solution when the isolated square root equals a nonnegative integer.",
  ],
  [
    "radical-equations",
    "linear-right-side-check",
    "Choose all real solutions of a square root of a nonconstant linear expression equaling a monic linear expression. Squaring yields two distinct integer candidates; check both, including zero, one or two valid solutions. Repeated or irrational candidates and multiple radicals are not assessed.",
  ],
])
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description: description!,
      status: "implemented",
    });

for (const [skillId, suffix, description] of [
  [
    "like-fraction-addition",
    "decompose-and-story",
    "Decompose a fraction into sums with the same denominator, including a sum of unit fractions, and add two fractions of one whole in a length, volume, or time story.",
  ],
  [
    "mixed-numbers",
    "add-subtract",
    "Add and subtract mixed numbers that share a denominator, including sums and differences that regroup.",
  ],
  [
    "fraction-times-whole",
    "unit-multiple",
    "Write a fraction as copies of a unit fraction and a product of a whole number and a fraction as copies of that unit fraction.",
  ],
  [
    "fraction-equivalence",
    "number-line-and-identity",
    "Name one point with equivalent fractions in at least three denominators on a number line, and build equivalent fractions by multiplying the numerator and the denominator by the same whole number.",
  ],
  [
    "fraction-comparison",
    "symbols",
    "Record fraction comparisons with greater than, equal to, or less than, including a common denominator, and state when two fractions of different wholes cannot be compared.",
  ],
  [
    "compare-decimals",
    "symbols",
    "Record decimal comparisons to hundredths with greater than, equal to, or less than, including a trailing zero that does not change the value.",
  ],
  [
    "decimal-fractions",
    "locate-and-place",
    "Locate a fraction or a decimal on a number line, name the place and the value of one digit in a decimal that stops at hundredths, and rename tenths as hundredths including amounts above one.",
  ],
] as const) {
  skills
    .find((s) => s.id === skillId)!
    .facets.push({
      id: `${skillId}.${suffix}`,
      description,
      status: "implemented",
    });
}

// Every link to a numbered standard is a facet `<skill>.<standard>`, so the
// coverage report can say which problem types practise it
// (src/content/standard-practice.ts, tests/standard-links.test.ts).
const numberedStandards = new Map(
  standards.filter((s) => s.scope === "standard").map((s) => [s.id, s]),
);
for (const skill of skills)
  for (const { standardId } of skill.alignments) {
    const standard = numberedStandards.get(standardId);
    const id = `${skill.id}.${standardId}`;
    if (standard && !skill.facets.some((facet) => facet.id === id))
      skill.facets.push({
        id,
        description: standard.description,
        status: "planned",
      });
  }
