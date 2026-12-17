import type { ProblemMethod } from "./problem-lessons";

export const rightTriangleTestMethods: Record<string, ProblemMethod> = {
  "sum-then-convert": {
    goal: "Add two radian measures and express the result in degrees.",
    intuition:
      "Radians and degrees measure the same turn with different units. A half turn is $\\pi$ radians or 180°, so one unit of $\\pi$ corresponds to 180°.",
    method: [
      "Write the sum, including any increase over the first angle.",
      "Use a common denominator to add the fractional coefficients of $\\pi$.",
      "Multiply the total coefficient by 180 to express the angle in degrees.",
    ],
    watch:
      "Add the fractions before converting. Do not add denominators or use the full-turn value 360 for one multiple of $\\pi$.",
  },
  "quadrant-angle": {
    goal: "Choose a radian measure that matches a drawn angle's quadrant.",
    intuition:
      "A quadrant is one of four regions formed by the coordinate axes. Angles in standard position start on the positive horizontal axis and turn counterclockwise when positive.",
    method: [
      "Follow the arrow from the initial ray to the terminal ray, the final direction.",
      "Locate that final ray between two quarter-turn boundaries: $0$, $\\pi/2$, $\\pi$, $3\\pi/2$, and $2\\pi$.",
      "Choose the only radian measure inside that interval, using the stated one-turn range.",
    ],
    watch:
      "A qualitative sketch gives the quadrant. Do not estimate an exact angle from the drawing. A negative measure can end on the same ray, but it is outside $0\\le\\theta<2\\pi$.",
  },
  "product-sum-rewrite": {
    goal: "Rewrite a sum of trigonometric products using complementary angles.",
    intuition:
      "Complementary angles add to 90°. The sine of one equals the cosine of the other because both compare the same leg with the hypotenuse.",
    method: [
      "Check that the two given angles add to 90°.",
      "Replace each sine factor with cosine of the other angle, keeping multiplication and addition in place.",
      "A product of two equal factors becomes a square. Compare the complete resulting expression with the options.",
    ],
    watch:
      "The two products need not equal each other. Squaring a factor is different from doubling it.",
  },
  "radical-transfer": {
    goal: "Transfer an exact sine or cosine value to the complementary angle.",
    intuition:
      "In a right triangle, the hypotenuse is across from the square corner; the other sides are legs. The leg opposite one acute angle touches the other.",
    method: [
      "Subtract the right angle from 180° to see that the two acute angles add to 90°.",
      "Identify the leg compared with the hypotenuse in the given ratio.",
      "The other angle uses the same leg and hypotenuse, so the complementary sine or cosine has the same value.",
    ],
    watch:
      "Do not take a reciprocal or find the other leg when both ratios use the same leg.",
  },
  "coordinate-radius-chord": {
    goal: "Find a chord from symbolic coordinates and a right central angle.",
    intuition:
      "A chord joins two points on a circle; a radius joins the center to a point on the circle. Subtracting center coordinates gives the radius's horizontal and vertical offsets.",
    method: [
      "Subtract the center coordinates from the circle point and square both offsets.",
      "Add those squares to find the radius squared.",
      "The chord squared is twice the radius squared. Take the positive square root.",
    ],
    watch:
      "Squaring a square root removes the root sign; it does not square the number under the sign again.",
  },
  "square-side-choice": {
    goal: "Choose an exact square side length from its circumscribed circle.",
    intuition:
      "A diagonal joins opposite corners of a square. When every corner lies on a circle, the diagonal is a diameter: a segment through the center with both ends on the circle.",
    method: [
      "Double the radius to find the diameter, or use the given diameter.",
      "The diagonal forms a right triangle with two equal legs. Divide the diagonal by $\\sqrt{2}$ to find a side.",
    ],
    watch:
      "The diameter is the diagonal, not a side. Keep the complete radical expression in the answer.",
  },
  "isosceles-perimeter": {
    goal: "Find the full perimeter of an isosceles right triangle.",
    intuition:
      "Isosceles means two sides are equal. In a right triangle these equal sides are the legs, touching the square corner. The hypotenuse is the longest side, across from that corner.",
    method: [
      "Divide the hypotenuse by $\\sqrt{2}$ to find each equal leg.",
      "Add both legs and the hypotenuse to get the perimeter, the distance around the triangle.",
    ],
    watch:
      "The two legs alone do not give the perimeter. Include all three sides.",
  },
  "inscribed-rectangle-area": {
    goal: "Find a circle's diameter from an inscribed rectangle's area and side condition.",
    intuition:
      "An inscribed rectangle has all four corners on a circle. Its diagonal passes through the center, making a right triangle with two sides of the rectangle.",
    method: [
      "Call the short side $s$. Use diagonal $2s$ to find the long side $s\\sqrt{3}$ from the Pythagorean theorem.",
      "Set the area equal to $s^2\\sqrt{3}$, cancel $\\sqrt{3}$, and take the positive square root.",
      "Double the short side to obtain the diagonal, which is the circle's diameter.",
    ],
    watch:
      "The area coefficient is the square of the short side. Finding the short side is only an intermediate step.",
  },
  "cosine-other-angle": {
    goal: "Find the cosine of the other acute angle from a given cosine.",
    intuition:
      "Cosine compares a leg with the hypotenuse, the side opposite the right angle. At the other acute angle, the adjacent leg changes.",
    method: [
      "Use the given ratio as proportional adjacent and hypotenuse lengths.",
      "Subtract the squares and take the positive square root to find the other leg.",
      "Divide that leg by the hypotenuse and reduce the fraction.",
    ],
    watch:
      "Changing the reference angle swaps the legs, but keeps the same hypotenuse.",
  },
  "special-angle-tangent": {
    goal: "Find an exact tangent from a 30° or 60° angle.",
    intuition:
      "Cutting an equilateral triangle in half gives a right triangle with side ratios $1:\\sqrt{3}:2$. Tangent compares its two legs.",
    method: [
      "The two acute angles add to 90°. Find the angle being asked about.",
      "Identify its opposite and adjacent legs in the special triangle.",
      "Divide opposite by adjacent; the common scale factor cancels.",
    ],
    watch:
      "The hypotenuse sets the size, but the tangent depends only on the angle.",
  },
  "similar-sine": {
    goal: "Transfer a sine ratio between corresponding angles of similar triangles.",
    intuition:
      "Similar triangles have the same shape. Their corresponding side lengths change by one common factor, leaving each side ratio unchanged.",
    method: [
      "Use the named correspondence to pair the requested angle with its partner.",
      "Write sine as opposite leg divided by hypotenuse.",
      "Multiply both lengths by the scale factor; cancel it from the ratio.",
    ],
    watch: "Scaling the numerator alone changes the ratio incorrectly.",
  },
  "hypotenuse-expression": {
    goal: "Choose an expression for a hypotenuse from its opposite leg and angle.",
    intuition:
      "Sine is the opposite leg divided by the hypotenuse. Dividing the known opposite length by sine recovers the hypotenuse.",
    method: [
      "Name the given leg relative to the marked angle.",
      "Write $\\sin A=\\ell/H$, where $\\ell$ is the opposite leg and $H$ is the hypotenuse.",
      "Multiply by $H$ and divide by $\\sin A$ to isolate the length.",
    ],
    watch:
      "Use sine for an opposite leg. The hypotenuse must be longer than either leg.",
  },
  "altitude-tangent": {
    goal: "Find tangent using an altitude to the hypotenuse.",
    intuition:
      "An altitude meets the opposite side at a right angle. The altitude from a right-angle vertex to the hypotenuse, the longest side, forms two smaller triangles similar to the whole triangle.",
    method: [
      "Name the two segments of the hypotenuse and the altitude between them.",
      "Use $CD^2=AD\\cdot DB$ to calculate the missing segment.",
      "In the smaller triangle containing the target angle, divide the opposite leg by the adjacent leg.",
    ],
    watch:
      "A segment adjacent to one angle may be opposite its complementary angle. Locate the requested angle first.",
  },
};
