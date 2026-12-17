import { sensesWithout } from "../glossary/senses";
import type { Lesson } from "./lessons";
import type { ProblemMethod } from "./problem-lessons";

const GEO_SENSES = {
  side: "side",
  vertex: "vertex",
  degrees: "degree-angle",
  "corresponding angles": "corresponding-angles",
  similar: "similar-figures",
  image: "image-transformation",
  center: "center",
  radius: "radius",
  plane: "plane",
  base: "base-shape",
  face: "face-solid",
  edge: "edge",
  solid: "solid-shape",
  unit: "unit",
  tangent: "tangent-line",
  multiple: "multiple",
  "one third": "third",
} as const;
const GEO_NOLINK = [
  "opposite",
  "part",
  "parts",
  "rule",
  "rules",
  "third",
  "whole",
  "change",
  "changes",
  "square",
  "squares",
  "factor",
  "factors",
  "more than",
  "leaves",
  "mean",
  "product",
  "term",
  "terms",
  "scale",
  "prime",
  "opposite side",
  "root",
];

export const satGeometryAdvancedMethods: Record<string, ProblemMethod> = {
  "corresponding-angle-transfer": {
    goal: "Given a similarity or congruence statement and some angles, choose the measure of a named angle in the second triangle.",
    senses: GEO_SENSES,
    noLink: GEO_NOLINK,
    intuition:
      "Two triangles are called similar when they have the same shape, and congruent when they also have the same size. In a statement such as $\\triangle ABC\\sim\\triangle EFD$, where $\\sim$ means is similar to, the letters match in order: $A$ with $E$, $B$ with $F$, and $C$ with $D$. Angles that match up are called corresponding angles, and in similar or congruent triangles they are equal. A scale factor, the number that multiplies every side, changes side lengths only, never angles.",
    terms: [
      ["corresponding", "Similar triangles have equal corresponding angles."],
      "similar-figures",
      "congruent",
    ],
    method: [
      "Write the vertex pairs from the order of the letters in the statement.",
      "Find the first-triangle angle at the matching vertex. If it is not given, use the angle sum 180°, or 90° for the two acute angles of a right triangle.",
      "State the corresponding angle with the same measure. Do not multiply it by a scale factor.",
    ],
    watch:
      "Match by position in the statement, not by alphabet or by the position in the picture. A side scale factor never changes an angle.",
  },
  "crossing-segment-similarity": {
    goal: "Two segments cross; use the similar triangles they form to find a missing length.",
    senses: GEO_SENSES,
    noLink: GEO_NOLINK,
    intuition:
      "Where two segments cross at $E$, the angles across from each other at $E$ are called vertical angles, and they are equal. One more equal pair, from a parallel segment or a stated equal angle, makes the two triangles similar: the same shape. In similar triangles, every side divided by its matching side gives the same number. So an equation of two such fractions finds a missing side.",
    terms: ["vertical-angles", "alternate-interior-angles"],
    method: [
      "Name the two triangles and pair their vertices: the crossing point matches itself, and the other vertices match through the equal angles.",
      "Write an equation that sets two fractions of matching sides equal, with the unknown in one of them.",
      "Cross-multiply and solve. Check that the unknown is the side matched with the side you used in its ratio.",
    ],
    watch:
      "Pair sides by their matching corners, not by where they lie. When $A$ corresponds to $B$ and $C$ to $D$, $AE$ pairs with $BE$, and $CE$ with $DE$.",
  },
  "angle-chase-chain": {
    goal: "Combine vertical angles, a triangle angle sum and angles made by parallel lines to find one angle.",
    senses: GEO_SENSES,
    noLink: [...GEO_NOLINK.filter((w) => !["more than"].includes(w))],
    intuition:
      "Each angle fact gives one angle from another. Vertical angles are the angles across from each other at a crossing, and they are equal. Angles along a straight line add to $180^\\circ$. Parallel lines are lines that never meet. When a line crosses two of them, it makes angles at two crossings. Corresponding angles are the angles in matching spots at the two crossings, and they are equal. Its same-side interior angles, between the parallel lines on one side of the crossing line, add to $180^\\circ$. The angles of a triangle add to $180^\\circ$. A chain uses several of these in a row.",
    terms: ["same-side-interior-angles", "corresponding-angles"],
    method: [
      "List what each given fact lets you find: an equation for a variable, or a third angle of a triangle.",
      "Solve for the variable or the third angle first.",
      "Carry that angle across the parallel lines or along the straight line, one fact per step, and stop at the requested angle.",
    ],
    watch:
      "Equal angles come from vertical pairs and matching-spot pairs. Supplementary angles come from straight lines and same-side interior pairs. Decide which before writing the equation.",
  },
  "angle-claim-reasoning": {
    goal: "Decide which angle measure is possible, how two angles compare, or which expression cannot be an angle sum.",
    senses: sensesWithout(GEO_SENSES, "side"),
    noLink: GEO_NOLINK.filter((w) => !["more than"].includes(w)),
    intuition:
      "Some angle questions have a set of possible values rather than one answer. Every angle of a triangle is more than $0^\\circ$, and the three add to $180^\\circ$. So each angle is less than $180^\\circ$ minus any other angle. Two crossing lines make at most two sizes of angle: a given angle and its supplement, the angle that adds with it to $180^\\circ$.",
    terms: ["supplementary"],
    method: [
      "For a triangle, subtract the known angle from 180°. The other two angles are positive and add to that amount, so each is smaller than it.",
      "For two crossing lines, the four angles are two equal to the given angle and two equal to its supplement.",
      "Add every possible pair of angles or compare the two angles named, then pick the choice that the list allows or rules out.",
    ],
    watch:
      "An angle equal to the whole remaining sum would leave 0° for the third angle, so it is not possible. A choice that names one angle is not a sum of two of the angles.",
  },
  "circle-radii-triangle": {
    goal: "Use equal radii to find an angle or length in the triangle formed by two radii and a chord.",
    senses: GEO_SENSES,
    noLink: GEO_NOLINK,
    intuition:
      "A circle's radius is a segment from its center to the circle, and every radius has the same length. A chord is a segment joining two points on the circle. Two radii and a chord that does not pass through the center form a triangle with two equal sides, called an isosceles triangle. Its two angles at the chord are equal. A central angle, the angle at the center, has the same measure as the arc it cuts off.",
    terms: ["chord", "central-angle"],
    method: [
      "Mark both radii equal in the triangle formed by the center and the chord.",
      "For angles, the base angles at the chord are equal and add to 180° minus the central angle.",
      "For lengths, the perimeter is two radii plus the chord. Solve for the missing length.",
    ],
    watch:
      "The equal angles are at the chord's endpoints, not at the center. The perimeter counts the radius twice.",
  },
  "shifted-polynomial-features": {
    goal: "Find an extreme point, the $x$-intercepts or a value of a polynomial whose graph is shifted.",
    intuition:
      "Shifting a graph slides it without changing its shape. In $g(x)=f(x+c)$, read “$f$ of $x$ plus $c$”, the input is changed first, so the graph moves the opposite way from the sign: $f(x+3)$ moves 3 units left. In $g(x)=f(x)+k$ the output is changed, so the graph moves $k$ units up. Every feature, such as an $x$-intercept (where the graph meets the $x$-axis) or the vertex (the turning point of a parabola), moves with it.",
    terms: [
      "x-intercept",
      ["vertex-parabola", "For $ax^2+bx+c$ it is at $x=-\\frac{b}{2a}$."],
    ],
    method: [
      "Find the feature of the original function $f$: its vertex $x$-value, its intercepts, or $f$ at a given input.",
      "For $f(x+c)$ subtract $c$ from every $x$-value of the feature. For $f(x-c)$ add $c$. For $f(x)+k$ add $k$ to every output.",
      "Add, evaluate or report the moved feature as the question asks.",
    ],
    watch:
      "A horizontal shift moves each $x$-intercept the same distance, so the sum of three $x$-intercepts moves by three times the shift.",
  },
  "radical-side-entry": {
    goal: "Find a hypotenuse in simplest radical form and report its radicand or coefficient, or find a leg of a decimal right triangle.",
    senses: GEO_SENSES,
    noLink: GEO_NOLINK.filter(
      (w) => !["factor", "root", "square", "squares"].includes(w),
    ),
    intuition:
      "In a right triangle, the two sides that form the square corner are the legs, and the longest side is the hypotenuse. The Pythagorean theorem is the rule $a^2+b^2=c^2$, where $c$ is the hypotenuse. It often gives a hypotenuse that is not a whole number, written with a root sign. Simplest radical form is the way of writing a root as $m\\sqrt{n}$, with the largest perfect square, a whole number times itself, taken out: $\\sqrt{72}=\\sqrt{36\\cdot2}=6\\sqrt2$.",
    terms: ["radicand", "simplest-radical-form"],
    method: [
      "Compute $c^2=a^2+b^2$, or $b^2=c^2-a^2$ for a missing leg.",
      "For a radical, factor $c^2$ as a perfect square times a smaller whole number and take the square root of the perfect square out front.",
      "Read off the requested number. For decimals, work with the decimal squares and take the square root last.",
    ],
    watch:
      "Take out the largest perfect square. $\\sqrt{72}$ simplifies fully to $6\\sqrt{2}$. $3\\sqrt{8}$ is equal but not fully simplified. Subtract squares to find a leg, never the lengths.",
  },
  "special-triangle-in-figure": {
    goal: "Recognize a 45-45-90 or 30-60-90 triangle in a figure and use its side ratios.",
    senses: GEO_SENSES,
    noLink: GEO_NOLINK.filter((w) => !["opposite side"].includes(w)),
    intuition:
      "Two kinds of right triangle have fixed side ratios. A triangle with angles $45^\\circ$, $45^\\circ$ and $90^\\circ$ has equal legs, and its longest side is a leg times $\\sqrt{2}$. A triangle with angles $30^\\circ$, $60^\\circ$ and $90^\\circ$ has legs in the ratio $1:\\sqrt{3}$, and its longest side is twice the shorter leg. A square cut along a diagonal makes the first kind. An equilateral triangle, with three equal sides, cut by its altitude (the segment from a corner that meets the opposite side at a right angle) makes the second.",
    terms: [
      "altitude",
      [
        "radius",
        "The circumradius is the radius of the circle through all the vertices of a polygon.",
      ],
    ],
    method: [
      "Find the length the figure gives. When all sides are equal, as in a square or an equilateral triangle, the perimeter (the distance around) divided by the number of sides gives one side. When a square's four corners lie on a circle, its diagonal is a diameter: twice the radius.",
      "Draw the altitude of an equilateral triangle, or a diagonal of a square. Name the special right triangle that results.",
      "Apply its ratio, then read off the requested number.",
      "For a chord between perpendicular radii, first find the radius squared from coordinate offsets. The chord squared is twice that value.",
      "For an isosceles right triangle's perimeter, add the hypotenuse to both legs, keeping the radicals exact.",
      "If a rectangle's diagonal is twice its short side $s$, its long side is $s\\sqrt{3}$. Use area $s^2\\sqrt{3}$ to find $s$, then double it for the diameter.",
    ],
    watch:
      "The shorter leg is opposite the smaller angle. When an altitude cuts an equilateral triangle into two right triangles, the altitude is the longer leg of each, not the hypotenuse (the longest side).",
  },
};

export const satGeometryAdvancedPrinciples: Record<string, string> = {
  "corresponding-angle-transfer":
    "If $\\triangle ABC\\sim\\triangle DEF$, then $\\angle A=\\angle D$, $\\angle B=\\angle E$ and $\\angle C=\\angle F$, and the corresponding sides satisfy $\\frac{DE}{AB}=\\frac{EF}{BC}=\\frac{FD}{CA}$. Congruent triangles are the case where this ratio is 1.",
  "crossing-segment-similarity":
    "Two triangles with two pairs of equal angles are similar (AA), and corresponding sides of similar triangles are proportional. Vertical angles are equal.",
  "angle-chase-chain":
    "Vertical angles are equal. Angles on a straight line add to 180°. When a transversal crosses parallel lines, corresponding angles are equal and same-side interior angles add to 180°. The angles of a triangle add to 180°.",
  "angle-claim-reasoning":
    "In a triangle each angle is positive and the three add to 180°, so each is less than 180° minus either of the others. Two crossing lines form angles of measure $\\theta$ and $180°-\\theta$ only.",
  "circle-radii-triangle":
    "All radii of a circle are equal, so a triangle formed by two radii and a chord is isosceles, and angles opposite equal sides are equal. A central angle has the same measure as its minor arc.",
  "shifted-polynomial-features":
    "The graph of $y=f(x-c)$ is the graph of $y=f(x)$ moved $c$ units to the right, and the graph of $y=f(x)+k$ is moved $k$ units up. A point $(u,v)$ of $f$ becomes $(u+c,v)$ and $(u,v+k)$ respectively.",
  "radical-side-entry":
    "In a right triangle with legs $a$ and $b$ and hypotenuse $c$, $a^2+b^2=c^2$. If $c^2=m^2n$ with $m$ and $n$ positive integers, then $c=m\\sqrt{n}$.",
  "special-triangle-in-figure":
    "A 45-45-90 triangle has sides in the ratio $1:1:\\sqrt{2}$, and a 30-60-90 triangle has sides in the ratio $1:\\sqrt{3}:2$. The shorter leg is opposite the smaller angle. Two perpendicular radii give a chord $r\\sqrt{2}$. A rectangle inscribed in a circle has its diagonal as the diameter. An isosceles right triangle with hypotenuse $H$ has perimeter $H+H\\sqrt{2}$.",
};

export const satGeometryAdvancedLessons: Lesson[] = [
  {
    id: "sat-similarity-correspondence",
    title: "Corresponding parts of similar and congruent triangles",
    summary:
      "Two triangles are called similar when they have the same shape, and congruent when they also have the same size. A statement such as $\\triangle ABC\\sim\\triangle EFD$ pairs the corners by the order of the letters. Matching angles are always equal, so an angle in one triangle tells you its partner in the other. Where two segments cross, equal angles can make two similar triangles, and their sides then give a missing length.",
    templateIds: [
      "corresponding-angle-transfer",
      "crossing-segment-similarity",
    ],
    senses: GEO_SENSES,
    noLink: GEO_NOLINK,
    objectives: [
      "Read the vertex pairing from a similarity or congruence statement and transfer an angle across it.",
      "Use vertical angles and a parallel or equal-angle premise to find a missing length in crossing segments.",
    ],
    sections: [
      {
        stage: "intuition",
        title: "The statement is a matching list",
        paragraphs: [
          "Two triangles are called similar when they have the same shape. Angles that match up are called corresponding angles, and they are equal. Every side divided by its matching side gives one common number. In $\\triangle ABC\\sim\\triangle EFD$ the first letters match, the second letters match and the third letters match: $A$ with $E$, $B$ with $F$, $C$ with $D$. The order of letters carries the whole pairing, not the position in a picture.",
          "A scale factor, the number every length is multiplied by, describes lengths only. If $\\triangle EFD$ has sides twice as long, its angles are still equal to the corresponding angles of $\\triangle ABC$.",
        ],
      },
    ],
    workedExample: {
      prompt:
        "$\\triangle ABC\\sim\\triangle EFD$. In $\\triangle ABC$, $\\angle A=48°$ and $\\angle B=67°$. What is $\\angle D$?",
      steps: [
        "The letters pair in order: $A$ with $E$, $B$ with $F$, $C$ with $D$. So $\\angle D$ matches $\\angle C$.",
        "The angles of $\\triangle ABC$ add to 180°, so $\\angle C=180^\\circ-48^\\circ-67^\\circ=65^\\circ$.",
        "Corresponding angles are equal, so $\\angle D=65°$.",
      ],
      answer: "$65°$",
    },
    closingSections: [
      {
        stage: "method",
        title: "Crossing segments",
        paragraphs: [
          "When segments $AB$ and $CD$ cross at $E$, the angles $\\angle AEC$ and $\\angle BED$ are vertical angles, so they are equal. If $AC\\parallel BD$, the alternate interior angles at $A$ and $B$, which sit between the parallel segments on opposite sides of $AB$, are equal too. Two equal angle pairs make $\\triangle AEC\\sim\\triangle BED$, matching $A$ with $B$, $E$ with itself, and $C$ with $D$.",
          "Then $\\frac{AE}{BE}=\\frac{CE}{DE}=\\frac{AC}{BD}$. Put the unknown in one ratio, cross-multiply and solve. For $AE=6$, $BE=9$ and $CE=10$ the equation $\\frac{6}{9}=\\frac{10}{DE}$ gives $DE=15$.",
        ],
      },
      {
        stage: "formal",
        title: "Why two angles are enough",
        paragraphs: [
          "The three angles of a triangle add to 180°, so two equal angle pairs force the third pair to be equal. All three angles equal makes the triangles similar (AA similarity). Congruent triangles are similar with ratio 1, so the same letter-matching rule applies to them.",
        ],
      },
    ],
    pitfalls: [
      "Pair vertices by the order of the letters in the statement.",
      "Do not multiply an angle by a side scale factor.",
      "Pair sides by their matching corners: $AE$ goes with $BE$ when $A$ matches $B$.",
    ],
    parentGuide:
      "Ask the learner to write the three vertex pairs in $\\triangle ABC\\sim\\triangle EFD$ before looking for any angle.",
  },
  {
    id: "sat-angle-chains-and-bounds",
    title: "Angle chains and what angles must or cannot be",
    summary:
      "A few angle facts link angles to each other. Angles across from each other at a crossing are equal, and angles along a straight line add to 180°. Chain these facts one step at a time to reach the angle you want. The same facts also show what an angle could be, and what it cannot be.",
    templateIds: ["angle-chase-chain", "angle-claim-reasoning"],
    senses: GEO_SENSES,
    noLink: GEO_NOLINK,
    objectives: [
      "Chain two or three angle facts to reach a requested angle.",
      "Use the triangle angle sum as a bound and list the sums two crossing lines allow.",
    ],
    sections: [
      {
        stage: "intuition",
        title: "One fact at a time",
        paragraphs: [
          "Vertical angles, the angles across from each other where two lines cross, are equal. Angles on a straight line add to 180°. A transversal is a line that crosses two other lines. Here those lines are parallel: they never meet. Corresponding angles are the angles in matching spots at the two crossings, and they are equal. Same-side interior angles add to 180°. The angles of a triangle add to 180°. An angle chain uses a few of these in order; each step gives the next angle.",
          "Some questions ask what an angle can be rather than what it is. A triangle with a 120° angle leaves 60° to share between the other two angles, so each of those must be less than 60°.",
        ],
      },
    ],
    workedExample: {
      prompt:
        "In triangle $ABC$, $\\angle A=50°$ and $\\angle B=60°$. $D$ is on $AB$, $E$ is on $BC$, and $DE\\parallel AC$. Find the obtuse angle $\\angle DEC$.",
      steps: [
        "The angles of the triangle add to 180°, so $\\angle C=180^\\circ-50^\\circ-60^\\circ=70^\\circ$.",
        "$DE\\parallel AC$, so corresponding angles are equal: $\\angle DEB=\\angle C=70°$.",
        "$\\angle DEB$ and $\\angle DEC$ lie on the straight line $BC$, so $\\angle DEC=180^\\circ-70^\\circ=110^\\circ$.",
      ],
      answer: "$110°$",
    },
    closingSections: [
      {
        stage: "method",
        title: "Bounds and lists",
        paragraphs: [
          "Two crossing lines form four angles: two equal to a given angle $\\theta$ and two equal to $180°-\\theta$. Choosing two of them gives only three sums: $2\\theta$, 180° and $360°-2\\theta$. Any other total, such as $\\theta+90°$ when $\\theta$ is not 90°, cannot be the sum.",
          "For a triangle, subtract the known angle from 180°. If a triangle has a 100° angle, the other two angles add to 80°, so one of them could be 30° but could not be 80°, since that would leave 0°.",
        ],
      },
      {
        stage: "formal",
        title: "Why the list is complete",
        paragraphs: [
          "Two lines meeting at a point make four angles in two vertical pairs. Vertical angles are equal and adjacent angles form a straight line, so the measures are $\\theta,180°-\\theta,\\theta,180°-\\theta$. Every sum of two of these is $2\\theta$, 180° or $360°-2\\theta$.",
        ],
      },
    ],
    pitfalls: [
      "Decide whether a pair is equal (vertical, corresponding) or supplementary (straight line, same-side interior) before writing the equation.",
      "An angle that uses up the whole remaining sum leaves 0° for the third angle.",
    ],
    parentGuide:
      "Ask the learner to name the angle fact they use at each step of a chain, in order.",
  },
  {
    id: "sat-radii-and-special-triangles",
    title: "Radii, right triangles and special triangles in figures",
    summary:
      "Look for a triangle you know inside a figure. A radius goes from a circle's center to the circle, and all radii of one circle are equal. So two radii that do not lie on one straight line, and the segment joining their ends, make a triangle with two equal sides. In a triangle with a square corner, the longest side follows from the other two, and it is often a square root. Cutting a square corner to corner, or a triangle with three equal sides down its middle, makes triangles whose sides always keep the same proportions.",
    templateIds: [
      "circle-radii-triangle",
      "radical-side-entry",
      "special-triangle-in-figure",
    ],
    senses: GEO_SENSES,
    noLink: GEO_NOLINK,
    objectives: [
      "Use equal radii to find an angle or a length in the triangle formed by two radii and a chord.",
      "Write a hypotenuse in simplest radical form and find a leg with decimal sides.",
      "Use 45-45-90 and 30-60-90 ratios in a square inscribed in a circle and in an equilateral triangle.",
    ],
    sections: [
      {
        stage: "intuition",
        title: "Look for the right or isosceles triangle",
        paragraphs: [
          "A circle's center is the point in its middle. A radius is a segment from the center to the circle, and every radius has the same length. A chord joins two points of the circle. So two radii and a chord form an isosceles triangle, a triangle with two equal sides, with equal angles at the chord. A central angle has the same measure in degrees as the arc it cuts off. The three angles of a triangle add to 180°, so each equal angle at the chord is $(180^\\circ - \\text{central angle}) \\div 2$.",
          "A right triangle has one right angle, a square corner. Its longest side, across from the right angle, is the hypotenuse, and the other two sides are the legs. The Pythagorean theorem is the rule $c^2=a^2+b^2$ for a hypotenuse $c$ and legs $a$ and $b$. So $c$ is the square root of $a^2+b^2$: the positive number whose square is $a^2+b^2$, written with the root sign $\\sqrt{\\ }$. A perfect square is a whole number times itself, such as 9. When $c^2$ has a perfect-square factor, take its root out front: $\\sqrt{90}=\\sqrt{9\\cdot10}=3\\sqrt{10}$. This is called simplest radical form, written $m\\sqrt{n}$.",
          "A diagonal of a square is the segment joining opposite corners. It cuts the square into two right triangles with angles of 45, 45 and 90 degrees, called 45-45-90 triangles. An equilateral triangle has three equal sides and three 60-degree angles. Its altitude is the segment from a corner that meets the opposite side at a right angle. It cuts the triangle into two 30-60-90 triangles. In each kind, the sides always keep the same ratio, the same comparison by division, whatever the size. A square is inscribed in a circle when all four of its corners lie on the circle.",
        ],
      },
    ],
    workedExample: {
      prompt:
        "A square is inscribed in a circle of radius $5\\sqrt{2}$. What is the side length of the square?",
      steps: [
        "A diagonal of the square passes through the center, so it is a diameter: $2\\cdot5\\sqrt{2}=10\\sqrt{2}$.",
        "A diagonal cuts the square into two 45-45-90 triangles whose legs are sides. The diagonal is the side times $\\sqrt{2}$.",
        "Side $=\\frac{10\\sqrt{2}}{\\sqrt{2}}=10$.",
      ],
      answer: "$10$",
    },
    closingSections: [
      {
        stage: "method",
        title: "Radicals, and the two ratios",
        paragraphs: [
          "For legs 6 and 8 the hypotenuse is 10. For legs 3 and 9, $c^2=90=9\\cdot10$, so $c=3\\sqrt{10}$: here $m=3$ and $n=10$. For decimals, square each length, add or subtract the squares as the Pythagorean theorem says, and take the root last. A triangle with hypotenuse 1.3 and leg 0.5 has other leg $\\sqrt{1.69-0.25}=1.2$.",
          "A 45-45-90 triangle has sides in the ratio $1:1:\\sqrt{2}$. A 30-60-90 triangle has sides in the ratio $1:\\sqrt{3}:2$, with the shorter leg opposite 30°. An altitude of an equilateral triangle with side $s$ is the longer leg of such a triangle, so it measures $\\frac{s\\sqrt{3}}{2}$.",
          "For center $(h,k)$ and circle point $(h+3,k+\\sqrt{7})$, the radius squared is $3^2+7=16$. Two perpendicular radii then give a chord of length $\\sqrt{16+16}=4\\sqrt{2}$.",
          "An isosceles right triangle with hypotenuse 11 has each leg $11\\sqrt{2}/2$. Its perimeter is $11+11\\sqrt{2}$.",
          "Suppose an inscribed rectangle has diagonal twice its shorter side $s$. The longer side has square $(2s)^2-s^2=3s^2$, so it is $s\\sqrt{3}$.",
          "If its area is $81\\sqrt{3}$, then $s^2=81$ and $s=9$. The circle's diameter is the diagonal, $2s=18$.",
        ],
      },
      {
        stage: "formal",
        title: "Where the ratios come from",
        paragraphs: [
          "Half of an equilateral triangle of side $s$ is a right triangle with hypotenuse $s$ and a leg $\\frac{s}{2}$, so the other leg is $\\sqrt{s^2-\\frac{s^2}{4}}=\\frac{s\\sqrt{3}}{2}$. A square of side $s$ has diagonal $\\sqrt{s^2+s^2}=s\\sqrt{2}$.",
        ],
      },
    ],
    pitfalls: [
      "The perimeter of the triangle formed by a chord and two radii counts the radius twice.",
      "Take out the largest perfect square from the root.",
      "A diagonal of an inscribed square is a diameter, not a radius.",
    ],
    parentGuide:
      "Ask the learner to draw a square in a circle and mark which segment is the diameter.",
  },
  {
    id: "sat-shifted-polynomials",
    title: "Features of shifted polynomials",
    summary:
      "A polynomial is a sum of terms like $x^2$ and $-8x$. Shifting a graph slides it without changing its shape. A horizontal shift moves every point left or right, so every feature, such as a zero (an input that makes the function 0) or a highest point, moves by the same amount. A vertical shift adds the same number to every output, so the graph moves up or down. The sign inside the brackets works backward: $f(x - 2)$ moves the graph 2 units right.",
    senses: {
      unit: "unit",
      factor: "factor-number",
      vertex: "vertex-parabola",
    },
    noLink: ["opposite"],
    templateIds: ["shifted-polynomial-features"],
    objectives: [
      "Tell how $f(x - c)$, $f(x + c)$ and $f(x) + k$ move the graph of $f$.",
      "Find a shifted graph's $x$-intercepts, the $x$-value of its highest or lowest point, or one of its values.",
    ],
    sections: [
      {
        stage: "intuition",
        title: "Change the input or change the output",
        paragraphs: [
          "We write $f(x)$, read “$f$ of $x$”, for the output of the function $f$ at input $x$. In $g(x) = f(x - 2)$, the function $g$ gives at $x$ what $f$ gave 2 units earlier, at $x - 2$. So every point of the graph of $f$ moves 2 units right.",
          "In $g(x) = f(x) + 2$, every output is 2 greater, so the graph moves up 2. Changing the input moves the graph sideways, the opposite way from the sign. Changing the output moves it up or down.",
          "An $x$-intercept is a point where a graph meets the $x$-axis. For $f(x) = (x - 1)(x + 2)(x - 4)$, a polynomial written as factors multiplied together, the $x$-intercepts are at $x = 1$, $-2$ and 4, because each makes one factor 0.",
        ],
      },
    ],
    workedExample: {
      prompt:
        "$f(x)=(x-1)(x+2)(x-4)$ and $g(x)=f(x-3)$. What is the sum of the $x$-intercepts of $g$?",
      steps: [
        "The $x$-intercepts of $f$ are at 1, $-2$ and 4, because each makes one factor zero.",
        "$g(x) = f(x - 3)$ is 0 when $x - 3$ is one of those numbers, so $x$ is 3 greater. The intercepts of $g$ are at 4, 1 and 7.",
        "Add them: $4 + 1 + 7 = 12$. Check: the sum for $f$ is $1 - 2 + 4 = 3$, and each of the three intercepts moved 3, so $3 + 3 \\times 3 = 12$.",
      ],
      answer: "$12$",
    },
    closingSections: [
      {
        stage: "method",
        title: "Vertex of a shifted quadratic",
        paragraphs: [
          "A quadratic like $f(x) = x^2 - 8x + 19$ has a U-shaped graph called a parabola. Its turning point is called the vertex. For $ax^2 + bx + c$, the vertex is at $x = -\\tfrac{b}{2a}$, so here it is at $x = -\\tfrac{-8}{2} = 4$. For $g(x) = f(x + 3)$ the graph moves 3 units left, so the lowest point is at $x = 4 - 3 = 1$.",
          "For a vertical shift, work out the original value first: if $f(0) = -6$ and $g(x) = f(x) + 4$, then $g(0) = -6 + 4 = -2$.",
        ],
      },
      {
        stage: "formal",
        title: "Why the sign works backward",
        paragraphs: [
          "$g(x) = f(x - c)$ equals $f(u)$ when $x = u + c$. So the point $(u, f(u))$ of the graph of $f$ appears on the graph of $g$ at $(u + c, f(u))$, which is $c$ units to the right.",
        ],
      },
    ],
    pitfalls: [
      "The graph of $f(x + 3)$ moves left, not right.",
      "Shifting a graph $c$ units right moves each of its $x$-intercepts $c$ units right. If there are three, their sum grows by $3c$.",
    ],
    parentGuide:
      "Ask the learner to say in words whether $f(x + 2)$ moves a graph left or right, and why.",
  },
];
