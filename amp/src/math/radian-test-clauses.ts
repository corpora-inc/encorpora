import {
  pick,
  picture,
  scene,
  type ClauseExtension,
  type ClauseSurface,
} from "./clause-kit";
import { explainedChoice, formatTask } from "./right-triangle-test-clauses";
import type { Random } from "./variation/axes";
import type { Element, Point } from "./scene/spec";

const denominators = [2, 3, 4, 5, 6, 8, 9, 10, 12] as const;
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** n/d of pi as tests print it: \frac{5\pi}{6}, \frac{\pi}{4}, 2\pi, -\frac{\pi}{3}. */
const pi = (n: number, d: number): string => {
  if (n < 0) return `-${pi(-n, d)}`;
  if (n === 0) return "0";
  const g = gcd(n, d),
    top = n / g === 1 ? "\\pi" : `${n / g}\\pi`;
  return d / g === 1 ? top : `\\frac{${top}}{${d / g}}`;
};

export function radianComposition(r: Random, task: string): ClauseSurface {
  if (task === "sum-then-convert") {
    let a: number,
      b: number,
      c: number,
      d: number,
      numerator: number,
      denominator: number;
    do {
      b = pick(r, denominators);
      d = pick(r, denominators);
      a = r(1, 2 * b - 1);
      c = r(1, 2 * d - 1);
      numerator = a * d + c * b;
      denominator = b * d;
    } while (
      gcd(a, b) !== 1 ||
      gcd(c, d) !== 1 ||
      b === d ||
      numerator > 2 * denominator ||
      (360 * numerator) % denominator !== 0 ||
      // Every choice is a whole or half degree, so no format marks the key.
      (360 * (a + c)) % (b + d) !== 0 ||
      a * d === c * b
    );
    const degrees = (180 * numerator) / denominator,
      increase = Boolean(r(0, 1));
    const left = pi(a, b),
      right = pi(c, d),
      summed = pi(numerator, denominator);
    return explainedChoice(
      r,
      {
        prompt: increase
          ? `Angle $P$ measures $${left}$ radians. Angle $Q$ measures $${right}$ radians more than angle $P$. What is the measure of angle $Q$ in degrees?`
          : `Add $${left}$ radians and $${right}$ radians. What is the sum in degrees?`,
        hint: `Express the coefficients of $${left}$ and $${right}$ with a common denominator before adding. One half turn is $\\pi$ radians or 180°.`,
        explanation: [
          `The angle to convert is the sum $${left}+${right}=${summed}$. Add fractions using a common denominator.`,
          `A half turn is $\\pi$ radians or 180°. Multiply the radian total by $180/\\pi$.`,
          `$${summed}\\cdot\\frac{180}{\\pi}=${degrees}^\\circ$.`,
        ],
      },
      `${degrees}^\\circ`,
      [
        [
          `${(180 * (a + c)) / (b + d)}^\\circ`,
          "Adding denominators does not add fractions. Rewrite with a common denominator first.",
        ],
        [
          `${(180 * a) / b}^\\circ`,
          "This converts only the first angle. Include the second radian amount.",
        ],
        [
          `${2 * degrees}^\\circ`,
          "A half turn is $\\pi$ radians. Multiply the coefficient of $\\pi$ by 180.",
        ],
      ],
    );
  }
  if (task === "quadrant-angle") {
    const ref = pick(r, [30, 45, 60]),
      quadrant = r(0, 3),
      angles = [ref, 180 - ref, 180 + ref, 360 - ref];
    const theta = angles[quadrant]!,
      point: Point = [
        2 * Math.cos((theta * Math.PI) / 180),
        2 * Math.sin((theta * Math.PI) / 180),
      ];
    const location = ["upper right", "upper left", "lower left", "lower right"][
      quadrant
    ]!;
    const elements: Element[] = [
      {
        type: "segment",
        id: "x-axis",
        from: [-2.5, 0],
        to: [2.5, 0],
        arrow: "both",
        stroke: "axis",
      },
      {
        type: "segment",
        id: "y-axis",
        from: [0, -2.5],
        to: [0, 2.5],
        arrow: "both",
        stroke: "axis",
      },
      {
        type: "text",
        at: [2.5, 0],
        text: "x",
        font: "math",
        offset: [6, 0],
        align: [-1, 0],
      },
      {
        type: "text",
        at: [0, 2.5],
        text: "y",
        font: "math",
        offset: [0, -6],
        align: [0, 1],
      },
      // Opposite the terminal ray, so the ray never runs through the label.
      {
        type: "text",
        at: [-0.16, quadrant >= 2 ? 0.22 : -0.22],
        text: "O",
        font: "math",
      },
      {
        type: "segment",
        id: "initial-ray",
        from: [0, 0],
        to: [2.1, 0],
        arrow: "end",
        stroke: "ink",
        width: 2.5,
      },
      {
        type: "segment",
        id: "terminal-ray",
        from: [0, 0],
        to: point,
        arrow: "end",
        stroke: "ink",
        width: 2.5,
      },
      {
        type: "arc",
        id: "counterclockwise",
        center: [0, 0],
        r: 0.7,
        from: 0,
        to: theta,
        arrow: "end",
        stroke: "ink",
        width: 2,
      },
    ];
    const correct = pi(theta, 180),
      others = angles.filter((_, q) => q !== quadrant),
      dropped = r(0, others.length - 1);
    return explainedChoice(
      r,
      {
        prompt:
          "The diagram shows an angle measured counterclockwise from the positive $x$-axis, with $0\\le\\theta<2\\pi$. Which radian measure could match the angle?",
        hint: "A full turn is $2\\pi$ radians. Locate the terminal ray between two neighboring quarter-turn boundaries, each $\\pi/2$ radians apart.",
        explanation: [
          `The terminal ray is in the ${location} part of the plane, quadrant ${quadrant + 1}.`,
          `Counterclockwise angles in that quadrant lie between $${quadrant === 0 ? "0" : pi(quadrant, 2)}$ and $${pi(quadrant + 1, 2)}$.`,
          `$${correct}$ is the only listed measure in that interval. $${pi(theta - 360, 180)}$ ends on the same ray, but it is negative, so it is outside $0\\le\\theta<2\\pi$. The sketch determines the quadrant; no angle measurement is needed.`,
        ],
        figure: picture(
          scene(
            elements,
            `Counterclockwise from the positive x-axis to a terminal ray in the ${location} quadrant`,
          ),
        ),
      },
      correct,
      [
        // The stated interval, not the ray, rules out the clockwise coterminal measure.
        [
          pi(theta - 360, 180),
          "This negative measure ends on the same ray, but the angle must satisfy $0\\le\\theta<2\\pi$.",
        ],
        ...others
          .filter((_, i) => i !== dropped)
          .map(
            (a) =>
              [
                pi(a, 180),
                "This measure ends in a different quadrant. Follow the counterclockwise arrow from the positive $x$-axis.",
              ] as [string, string],
          ),
      ],
    );
  }
  throw new Error(`Unknown radian task ${task}`);
}

export const radianTestExtensions: Record<string, ClauseExtension> = {
  "degree-radian-conversion": {
    variants: ["sum-then-convert", "quadrant-angle"],
    capability: "single-choice-v1",
    since: 2,
    build: (r, task) => formatTask(radianComposition(r, task)),
  },
};
