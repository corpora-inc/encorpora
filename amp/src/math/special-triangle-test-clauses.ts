import {
  pick,
  picture,
  type ClauseExtension,
  type ClauseSurface,
} from "./clause-kit";
import { circleDiagram, triangle } from "./scene/author";
import {
  explainedChoice,
  formatTask,
  rootText,
} from "./right-triangle-test-clauses";
import type { Random } from "./variation/axes";

export function specialConfigurations(r: Random, task: string): ClauseSurface {
  if (task === "coordinate-radius-chord") {
    const a = r(1, 12);
    let b = r(2, 250);
    // A perfect-square radicand would be a whole-number offset, not a radical.
    while (Number.isInteger(Math.sqrt(b))) b = r(2, 250);
    const flip = Boolean(r(0, 1)),
      draw = Boolean(r(0, 1));
    const r2 = a * a + b,
      chord = rootText(2 * r2),
      radius = rootText(r2);
    const at =
      (Math.atan2(flip ? a : Math.sqrt(b), flip ? Math.sqrt(b) : a) * 180) /
      Math.PI;
    return explainedChoice(
      r,
      {
        prompt: `A circle has center $O=(h,k)$ and point $A=${flip ? `(h+\\sqrt{${b}},k+${a})` : `(h+${a},k+\\sqrt{${b}})`}$ on the circle. Point $B$ is also on the circle, and $\\angle AOB=90^\\circ$. What is the length of chord $AB$?`,
        hint: `Subtract the center coordinates from those of $A$. The offsets are ${a} and $\\sqrt{${b}}$; square and add them to find the radius squared.`,
        explanation: [
          `Subtracting $(h,k)$ removes the center's location. The radius satisfies $r^2=${a}^2+(\\sqrt{${b}})^2=${r2}$.`,
          "The two radii are equal and meet at a right angle. They are the legs of an isosceles right triangle whose hypotenuse is the chord.",
          `Thus $AB^2=r^2+r^2=${2 * r2}$ and $AB=${chord}$.`,
        ],
        ...(draw
          ? {
              figure: picture(
                circleDiagram({
                  center: true,
                  points: [
                    { name: "A", at },
                    { name: "B", at: at + 90 },
                  ],
                  segments: [
                    { from: "O", to: "A" },
                    { from: "O", to: "B" },
                    { from: "A", to: "B" },
                  ],
                  angles: [{ at: "O", from: "A", to: "B", mark: "right" }],
                }).scene({ title: "Two perpendicular radii and their chord" }),
              ),
            }
          : {}),
      },
      chord,
      [
        [
          radius,
          "This is the radius. The chord is the hypotenuse of the triangle formed by the two radii.",
        ],
        [
          rootText(4 * r2),
          "This is the diameter. A 90° central angle gives a chord shorter than the diameter.",
        ],
        [
          rootText(2 * (a * a + b * b)),
          `The vertical or horizontal offset is $\\sqrt{${b}}$, so its square is ${b}, not $${b}^2$.`,
        ],
      ],
    );
  }
  if (task === "square-side-choice") {
    const k = r(2, 40),
      mode = r(0, 3),
      d = mode === 3 ? pick(r, [3, 5, 6, 7, 10]) : 2;
    const radius = rootText(k * k * d),
      diameter = rootText(4 * k * k * d),
      side = rootText(2 * k * k * d);
    const given =
      mode === 1
        ? `\\frac{${2 * k}\\sqrt{2}}{2}`
        : mode === 2
          ? diameter
          : radius;
    return explainedChoice(
      r,
      {
        prompt: `All four vertices of square $ABCD$ lie on a circle with ${mode === 2 ? "diameter" : "radius"} $${given}$. What is the side length of the square?`,
        hint: `A diagonal of the square passes through the circle's center. Use the given ${mode === 2 ? "diameter" : "radius"} $${given}$ to determine that diagonal.`,
        explanation: [
          `The diagonal is the diameter, $${diameter}$. It splits the square into two right triangles with equal legs.`,
          `If a side is $s$, the diagonal squared is $s^2+s^2=2s^2$. Thus $s^2=${2 * k * k * d}$.`,
          `Take the positive square root: $s=${side}$.`,
        ],
        figure: picture(
          circleDiagram({
            points: [
              { name: "A", at: 45 },
              { name: "B", at: 135 },
              { name: "C", at: 225 },
              { name: "D", at: 315 },
            ],
            segments: [
              { from: "A", to: "B" },
              { from: "B", to: "C" },
              { from: "C", to: "D" },
              { from: "D", to: "A" },
              { from: "A", to: "C", dash: true },
            ],
            angles: [{ at: "B", from: "A", to: "C", mark: "right" }],
          }).scene({ title: "Square with a diagonal inside a circle" }),
        ),
      },
      side,
      [
        [
          radius,
          "This is the radius. A square's side is longer than its circumscribed circle's radius.",
        ],
        [diameter, "The diameter is the square's diagonal, not its side."],
        [
          rootText(2 * k * k * d, 2),
          "This divides the radius by the square root of two; divide the diameter by that factor instead.",
        ],
      ],
    );
  }
  if (task === "isosceles-perimeter") {
    const H = r(3, 100),
      leg = rootText(2 * H * H, 2),
      twoLegs = rootText(2 * H * H);
    return explainedChoice(
      r,
      {
        prompt: `An isosceles right triangle $ABC$ has its right angle at $C$ and hypotenuse $AB=${H}$. What is its perimeter?`,
        hint: `The two legs have equal length. Use $AB=${H}$ in the Pythagorean theorem to find a leg before adding all three sides.`,
        explanation: [
          `Let each leg have length $s$. Then $2s^2=${H}^2$, so $s=${leg}$.`,
          `The perimeter is the sum of all three sides: $P=${H}+2(${leg})$.`,
          `Therefore $P=${H}+${twoLegs}$.`,
        ],
        figure: picture(
          triangle([
            [0, 0],
            [4, 0],
            [4, 4],
          ])
            .names("A", "C", "B")
            .angle(1, { mark: "right" })
            .side(0, { ticks: 1 })
            .side(1, { ticks: 1 })
            .side(2, { label: String(H) })
            .scene(),
        ),
      },
      `${H}+${twoLegs}`,
      [
        [twoLegs, "This adds the two legs but omits the hypotenuse."],
        [
          String(2 * H),
          "Each leg is longer than half the hypotenuse; halving the hypotenuse does not give a leg.",
        ],
        [
          `${H}+${rootText(8 * H * H)}`,
          "A leg is the hypotenuse divided by the square root of two, not multiplied by it.",
        ],
      ],
    );
  }
  if (task === "inscribed-rectangle-area") {
    // From 3: at n=2 the area coefficient 4 would equal the diameter.
    const n = r(3, 60),
      area = n * n;
    return {
      prompt: `All four vertices of rectangle $ABCD$ lie on a circle. The rectangle's diagonal is twice its shorter side, and its area is $${area}\\sqrt{3}$ square units. What is the circle's diameter, in units?`,
      response: { kind: "number", label: "Diameter" },
      answer: String(2 * n),
      hint: `The area is $${area}\\sqrt{3}$. Call the shorter side $s$ and write the diagonal as $2s$. Use a right triangle to express the longer side in terms of $s$.`,
      explanation: [
        "A diagonal cuts a rectangle into right triangles. If the shorter side is $s$, the longer side has square $(2s)^2-s^2=3s^2$.",
        `The longer side is $s\\sqrt{3}$, so the area is $s^2\\sqrt{3}=${area}\\sqrt{3}$. Hence $s^2=${area}$ and $s=${n}$.`,
        `A rectangle's diagonal is a diameter of its circumscribed circle. The diameter is $2s=2(${n})=${2 * n}$.`,
      ],
      figure: picture(
        circleDiagram({
          points: [
            { name: "A", at: 30 },
            { name: "B", at: 150 },
            { name: "C", at: 210 },
            { name: "D", at: 330 },
          ],
          segments: [
            { from: "A", to: "B" },
            { from: "B", to: "C" },
            { from: "C", to: "D" },
            { from: "D", to: "A" },
            { from: "A", to: "C", dash: true },
          ],
          angles: [{ at: "B", from: "A", to: "C", mark: "right" }],
        }).scene({ title: "Rectangle and its diagonal inscribed in a circle" }),
      ),
    };
  }
  throw new Error(`Unknown special configuration ${task}`);
}

export const specialTriangleTestExtensions: Record<string, ClauseExtension> = {
  "special-triangle-in-figure": {
    variants: [
      "coordinate-radius-chord",
      "square-side-choice",
      "isosceles-perimeter",
      "inscribed-rectangle-area",
    ],
    capability: "single-choice-v1",
    build: (r, task) => formatTask(specialConfigurations(r, task)),
  },
};
