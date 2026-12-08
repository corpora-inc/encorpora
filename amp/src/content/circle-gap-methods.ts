import type { ProblemMethod } from "./problem-lessons";

const model =
  "A circle consists of points at one fixed distance from its center. That distance is its radius. In $(x-h)^2+(y-k)^2=R$, the center is $(h,k)$ and $R$ is the radius squared.";
const circle = (
  goal: string,
  method: string[],
  watch: string,
): ProblemMethod => ({ goal, intuition: model, method, watch });

export const circleGapMethods: Record<string, ProblemMethod> = {
  "identify-segment": {
    goal: "Identify a radius among drawn segments.",
    intuition:
      "A circle's boundary is the same distance from its center in every direction. A segment that reaches from the center to that boundary is a radius.",
    method: [
      "Find the point explicitly marked as the center. Identify the endpoints of each offered segment.",
      "Choose the segment with one endpoint at the center and the other on the circle.",
      "A diameter crosses the whole circle through the center. A chord joins two boundary points. A segment ending inside the circle stops too soon.",
    ],
    watch:
      "Check both endpoints. Merely touching or crossing the center does not make an entire segment a radius.",
  },
  "arc-to-central": {
    goal: "Find an angle at a circle's center from a marked arc.",
    intuition:
      "An arc is part of a circle's boundary. Two radii open onto an arc. The angle between them has the same degree measure as that arc.",
    method: [
      "Identify the marked arc. A minor arc is the shorter path between its endpoints; a major arc is the longer path.",
      "For the angle less than 180°, use the minor arc. If the major arc is given, subtract its measure from 360°.",
      "The central angle equals the resulting minor arc measure.",
    ],
    watch:
      "Halving an arc applies to an angle with its vertex on the circle, not at the center.",
  },
  "point-membership": {
    goal: "Choose a point on the tangent to a circle at a given point.",
    intuition:
      "A tangent touches a circle once. At that point it makes a right angle with the radius, the segment from the center.",
    method: [
      "Subtract the center coordinates from the tangent point's coordinates to get the radius's horizontal and vertical changes.",
      "A perpendicular direction swaps those changes and reverses one sign. Start this direction at the tangent point.",
      "Test a candidate by subtracting the tangent point. Multiply matching components of this displacement and the radius, then add: zero means perpendicular.",
    ],
    watch:
      "The tangent passes through the tangent point. A perpendicular line through the center is a different line.",
  },
  "compare-to-circle": {
    goal: "Locate a point relative to a circle by comparing distances.",
    intuition:
      "The radius is the distance from the center to any point on the circle. Points inside are closer; points outside are farther away.",
    method: [
      "Subtract the center coordinates from the coordinates of the known point on the circle. Square both differences and add to get the squared radius.",
      "Repeat for the test point. Compare the two squared distances without rounding square roots.",
      "A smaller square means inside, equality means on, and a larger square means outside. Check both the location and the reason in each option.",
    ],
    watch:
      "The two distances must start at the center. Compare lengths with lengths or squares with squares.",
  },
  "translated-equation": circle(
    "Write the equation after moving a circle.",
    [
      "Read the center from the coordinate differences; its signs reverse those inside the squares.",
      "Add horizontal and vertical shifts to the corresponding center coordinates. A translation leaves the radius unchanged.",
      "Subtract the new center coordinates inside the squares and keep the same squared radius.",
    ],
    "Moving down subtracts from the center's vertical coordinate. The sign inside the new square comes from subtracting that coordinate.",
  ),
  "translated-resized-equation": circle(
    "Write the equation after moving a circle and changing its radius.",
    [
      "Read the original center and squared radius from the equation. Match them with the graph.",
      "Move the center by the stated translation. Resizing about that center does not move it again.",
      "Square the radius multiplier and multiply the old right side by that square. Write the equation using the translated center.",
    ],
    "A radius multiplied by three has a square multiplied by nine. Do not multiply the center when resizing about itself.",
  ),
  "possible-coordinate": circle(
    "Decide whether a horizontal coordinate can occur on a circle.",
    [
      "Subtract the center's horizontal coordinate from the proposed coordinate and square the difference.",
      "Compare this square with the equation's right side. It can be no greater, because the other squared difference cannot be negative.",
      "Equality gives a leftmost or rightmost point. A smaller value allows a point above or below the center's horizontal line.",
    ],
    "Use the horizontal center coordinate, and compare squared distances with squared distances.",
  ),
  "symbolic-center-radius": circle(
    "Read a circle's center and radius when one coordinate is a parameter.",
    [
      "A parameter is a number that can vary. Find the coordinate values that make both differences zero.",
      "Keep the horizontal coordinate first, even when it is a letter. Take the positive square root of the right side for the radius.",
      "Check that the statement works for every allowed value of the parameter.",
    ],
    "A variable center coordinate does not make the radius variable when the right side is fixed.",
  ),
  "expanded-radical-radius": circle(
    "Find an exact radius by completing both coordinate squares.",
    [
      "Bring the linear coordinate terms to the same side and move the constant to the other side.",
      "For each coordinate, halve its linear coefficient and square that number. Add both squares to both sides.",
      "Write the two completed squares. The positive square root of the new right side is the radius; keep a root exact.",
    ],
    "Moving the constant alone does not complete the squares. Both coordinate squares contribute to the new right side.",
  ),
  "axis-tangency-equation": circle(
    "Choose a circle that touches an axis exactly once.",
    [
      "Read each circle's center and radius. The distance from $(h,k)$ to the vertical axis is $|h|$; to the horizontal axis it is $|k|$.",
      "Compare that distance with the radius: equal means one contact, smaller means two crossings, and larger means none.",
    ],
    "Compare distance with radius, or square both before comparing. A center on an axis gives two crossings for a positive radius.",
  ),
  "concentric-radius-squared": circle(
    "Find the squared radius of a larger or smaller circle with the same center.",
    [
      "Circles with the same center are concentric. Read the original squared radius from the equation's right side.",
      "Square the radius multiplier, then multiply the original right side by it. Keep both center coordinates unchanged.",
    ],
    "The right side scales by the square of the radius multiplier, even when that multiplier is a fraction.",
  ),
};
