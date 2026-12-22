import type { GradeBand } from "../../../amp/src/curriculum/types.js";

export type Level = {
  grade: GradeBand;
  slug: string;
  label: string;
  headline: string;
  introduction: string;
  connection: string;
  themes: string[];
  sample: string;
};
export const levels: Level[] = [
  {
    grade: "K",
    slug: "kindergarten",
    label: "Kindergarten",
    headline: "Make numbers mean something.",
    introduction:
      "Count a collection, compare two groups, build a shape and see how a number can split into parts. Kindergarten mathematics connects spoken numbers and written symbols to things a child can see and reason about.",
    connection:
      "Knowing that the last count tells how many is the beginning of arithmetic. Seeing seven as five and two prepares a child to add, subtract and make ten. Recognizing the same shape after it turns builds geometric understanding.",
    themes: [
      "Counting and comparing",
      "Joining and separating",
      "Ten and extra ones",
      "Shapes, position and measurement",
    ],
    sample: "count-objects",
  },
  {
    grade: "1",
    slug: "grade-1",
    label: "Grade 1",
    headline: "Build arithmetic from relationships.",
    introduction:
      "First-grade mathematics turns counting into useful strategies. Learners make ten, connect addition with subtraction, read tens and ones, measure lengths and describe equal shares.",
    connection:
      "For 8 + 5, moving two from the five makes 10 + 3. That is more than a shortcut: the total stays the same when the parts are reorganized. The same reasoning supports later regrouping and algebra.",
    themes: [
      "Addition and subtraction",
      "Tens and ones",
      "Length and time",
      "Shapes and equal parts",
    ],
    sample: "add-within-20",
  },
  {
    grade: "2",
    slug: "grade-2",
    label: "Grade 2",
    headline: "See the structure in bigger numbers.",
    introduction:
      "Second-grade mathematics develops hundreds, tens and ones, fluent addition and subtraction, measurement, money, time and equal groups. Bigger calculations become understandable when the quantities stay visible.",
    connection:
      "Trading one hundred for ten tens changes the representation while preserving the number. Arranging objects in equal rows connects repeated addition to multiplication. These are structural ideas a learner will use for years.",
    themes: [
      "Place value through hundreds",
      "Addition and subtraction strategies",
      "Measurement, time and money",
      "Arrays, shapes and data",
    ],
    sample: "array-add-rows-total",
  },
  {
    grade: "3",
    slug: "grade-3",
    label: "Grade 3",
    headline: "Connect multiplication, fractions and area.",
    introduction:
      "Third grade brings powerful new connections: equal groups become multiplication, sharing becomes division, equal parts become fractions, and rows of squares become area.",
    connection:
      "A rectangle with three rows of five unit squares contains 15 squares. The picture explains both 3 × 5 and the rectangle's area. Splitting a whole into equal parts introduces the unit fraction that later supports fraction comparison and calculation.",
    themes: [
      "Multiplication and division",
      "Fractions as numbers",
      "Area and perimeter",
      "Measurement, time and data",
    ],
    sample: "rectangle-area",
  },
  {
    grade: "4",
    slug: "grade-4",
    label: "Grade 4",
    headline: "Reason with whole numbers and fractions.",
    introduction:
      "Fourth-grade learners work with larger whole numbers, equivalent fractions, decimal hundredths, angles and measurement conversions.",
    connection:
      "Two fractions can use different-sized parts and name the same amount. Place value explains why multiplying a digit's place by ten changes its value. Both ideas prepare learners to calculate with fractions and decimals confidently.",
    themes: [
      "Whole-number operations",
      "Fraction equivalence and comparison",
      "Decimals through hundredths",
      "Angles and measurement",
    ],
    sample: "compare-unlike-fractions",
  },
  {
    grade: "5",
    slug: "grade-5",
    label: "Grade 5",
    headline: "Make fractions and decimals work together.",
    introduction:
      "Fifth grade extends arithmetic to unlike-denominator fractions and decimal operations, while developing volume, coordinate graphs and numerical expressions. Clear models keep the calculations connected to their meaning.",
    connection:
      "To add one fourth and one sixth, rename both using twelfths. The common denominator names equal-sized units, making the addition meaningful. Volume builds on area by stacking equal layers of unit cubes.",
    themes: [
      "Fraction operations",
      "Decimal place value and calculation",
      "Volume and measurement",
      "Coordinates and expressions",
    ],
    sample: "add-fractions",
  },
  {
    grade: "6",
    slug: "grade-6",
    label: "Grade 6",
    headline: "From arithmetic to algebraic thinking.",
    introduction:
      "Sixth-grade mathematics develops ratios, rates, percentages, signed numbers, expressions, equations and statistical questions. Learners begin to describe relationships that hold beyond a single calculation.",
    connection:
      "A unit rate connects a table, a graph and a calculation. A variable names a quantity that can change or is unknown. Finding a triangle's area connects a new shape to the familiar area of a rectangle.",
    themes: [
      "Ratios, rates and percentages",
      "Rational numbers",
      "Expressions and equations",
      "Geometry and statistics",
    ],
    sample: "triangle-area-base-height",
  },
  {
    grade: "7",
    slug: "grade-7",
    label: "Grade 7",
    headline: "Use proportional reasoning everywhere.",
    introduction:
      "Seventh grade connects proportional relationships, rational-number operations, equations, geometry and probability. Learners use the same mathematical structure in prices, scales, percentages and changing quantities.",
    connection:
      "A percentage increase and a scale drawing both describe multiplicative relationships. An equation records the steps linking an unknown quantity to a known total. Signed numbers extend arithmetic to direction and change.",
    themes: [
      "Proportions and percentages",
      "Signed rational arithmetic",
      "Equations and inequalities",
      "Geometry, sampling and probability",
    ],
    sample: "two-step-word-problem",
  },
  {
    grade: "8",
    slug: "grade-8",
    label: "Grade 8",
    headline: "Connect equations, graphs and geometry.",
    introduction:
      "Eighth-grade mathematics develops linear relationships, functions, systems, transformations, exponents and the Pythagorean theorem. Learners move between representations and use each to reveal something useful.",
    connection:
      "A line's slope is a rate of change that can be read from a graph, a table or an equation. A right triangle connects squared lengths, and that relationship extends to distance on a coordinate plane.",
    themes: [
      "Linear equations and systems",
      "Functions and graphs",
      "Exponents and irrational numbers",
      "Transformations and right triangles",
    ],
    sample: "right-triangle",
  },
  {
    grade: "algebra-1",
    slug: "algebra-1",
    label: "Algebra 1",
    headline: "Read the relationships behind the symbols.",
    introduction:
      "Algebra 1 connects expressions, equations and functions to quantities and change. Learners solve linear relationships, investigate quadratic structure, compare models and interpret data.",
    connection:
      "An equation, a table and a graph can describe the same relationship. Each offers a different view: solving locates an unknown, a table reveals numerical patterns, and a graph shows how values change together.",
    themes: [
      "Expressions and equations",
      "Linear functions and systems",
      "Quadratic relationships",
      "Models and data",
    ],
    sample: "quadratic-vertex",
  },
  {
    grade: "geometry",
    slug: "geometry",
    label: "Geometry",
    headline: "See a relationship. Explain why it holds.",
    introduction:
      "Geometry develops reasoning through shapes, transformations, congruence, similarity, measurement and coordinate relationships. A useful diagram makes the givens clear and supports a justified conclusion.",
    connection:
      "Transformations explain why figures are congruent or similar. Coordinates connect geometric relationships to algebra. Area and volume formulas become more memorable when learners can derive them from familiar shapes.",
    themes: [
      "Congruence and similarity",
      "Angles, triangles and circles",
      "Coordinate geometry",
      "Area, volume and geometric reasoning",
    ],
    sample: "fl-trapezoid-consequences",
  },
  {
    grade: "algebra-2",
    slug: "algebra-2",
    label: "Algebra 2",
    headline: "Understand the families of functions.",
    introduction:
      "Algebra 2 extends work with polynomial, rational, radical, exponential and logarithmic relationships. Learners connect symbolic structure to graphs, solutions and the situations a function can model.",
    connection:
      "Factoring reveals zeros, a denominator identifies excluded inputs, and an inverse relationship can make an equation solvable. Checking a solution against the original expression keeps the manipulation connected to the question.",
    themes: [
      "Polynomial structure",
      "Rational and radical relationships",
      "Exponential and logarithmic functions",
      "Complex numbers and modeling",
    ],
    sample: "rational-two-denominators",
  },
  {
    grade: "precalculus",
    slug: "precalculus",
    label: "Precalculus",
    headline: "Bring functions, angles and change into focus.",
    introduction:
      "Precalculus deepens function reasoning and trigonometry, connecting algebraic forms, graphs, angles, periodic behavior and more advanced models.",
    connection:
      "The unit circle connects an angle to coordinates and turns trigonometric ratios into functions. Composition and inverses describe how processes combine or reverse. These connections prepare learners to reason about changing quantities in calculus.",
    themes: [
      "Functions, composition and inverses",
      "Trigonometry and the unit circle",
      "Trigonometric equations",
      "Advanced algebraic modeling",
    ],
    sample: "complex-plane-forms",
  },
];
