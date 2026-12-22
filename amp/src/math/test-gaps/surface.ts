import { pick } from "../chain-kit";
import type { SemanticFigure } from "../contracts";
import { scene } from "../scene/author";
import type { Element, Point } from "../scene/spec";
import type { Random } from "../variation/axes";
import {
  choiceTask,
  drawn,
  need,
  numberTask,
  picture,
  type TestGapEntry,
} from "./kit";

/**
 * Surface area without a net to add up: from a drawn prism's dimensions with
 * S = Ph + 2B, back to a height, an open box, two prisms joined, an
 * expression with a letter, and the net of a pyramid on a rectangle
 * (7.G.B.6; TEKS 7.9.D and 8.7.B; the SAT's area and volume items).
 */
const units = ["cm", "in", "ft"] as const;
const words = { cm: "centimeters", in: "inches", ft: "feet" } as const;
const square = (u: keyof typeof words) => `square ${words[u]}`;

const box = (
  unit: "cm" | "in" | "ft",
  length: number,
  width: number,
  height: number,
): SemanticFigure => {
  const whole = (n: number) => ({ n, d: 1 as const });
  return {
    kind: "fraction-box-prism",
    unit,
    length: whole(length),
    width: whole(width),
    height: whole(height),
    cubeEdge: null,
  } as SemanticFigure;
};

function boxTotal(r: Random) {
  const u = pick(r, units);
  const l = r(5, 18);
  const w = r(3, 12);
  const h = r(4, 20);
  need(l > w && h !== l && h !== w);
  const P = 2 * (l + w);
  const B = l * w;
  const S = P * h + 2 * B;
  const explanation = [
    `The sides of the prism unroll into one rectangle. Its length is the distance around the base, $P = 2(${l} + ${w}) = ${P}$, and its height is $${h}$.`,
    `So the sides together have area $Ph = ${P} \\times ${h} = ${P * h}$.`,
    `The base and the top are equal rectangles. Each has area $B = ${l} \\times ${w} = ${B}$, so together they have area $2B = ${2 * B}$.`,
    `The total is $S = Ph + 2B = ${P * h} + ${2 * B} = ${S}$ ${square(u)}.`,
  ];
  if (r(0, 1)) {
    const thing = pick(r, ["toy box", "gift box", "storage chest", "crate"]);
    const prompt = `A ${thing} is a rectangular prism with a lid. Its base has a perimeter of ${P} ${words[u]} and an area of ${B} ${square(u)}. The ${thing} is ${h} ${words[u]} tall. What is its total surface area, in ${square(u)}?`;
    return numberTask({
      prompt,
      answer: S,
      label: `Total surface area (${square(u)})`,
      hint: `The sides unroll into one rectangle that is ${P} ${words[u]} long and ${h} ${words[u]} tall. Find its area, then think about which two faces are left.`,
      explanation: [
        `The four sides unroll into one rectangle. Its length is the perimeter of the base, so its area is $Ph = ${P} \\times ${h} = ${P * h}$.`,
        `The base and the lid each have area $B = ${B}$. Together that is $2B = ${2 * B}$.`,
        `The total is $S = Ph + 2B = ${P * h} + ${2 * B} = ${S}$ ${square(u)}.`,
      ],
    });
  }
  return numberTask({
    prompt: `The figure shows a rectangular prism. Lengths are in ${words[u]}. What is the total surface area of the prism, in ${square(u)}?`,
    answer: S,
    label: `Total surface area (${square(u)})`,
    hint: `Use the ${l} by ${w} face as the base. Find the distance around it, and multiply by the height, ${h}. That covers the four sides.`,
    explanation,
    figure: box(u, l, w, h),
  });
}

const RIGHT = [
  [3, 4, 5],
  [6, 8, 10],
  [5, 12, 13],
  [9, 12, 15],
  [8, 15, 17],
] as const;

function triangularTotal(r: Random) {
  const u = pick(r, units);
  const [a, b, c] = pick(r, RIGHT);
  const depth = r(4, 20);
  need(depth !== a && depth !== b && depth !== c);
  // Two equal right triangles back to back make an isosceles face.
  const isosceles = r(0, 1) === 1;
  const flip = r(0, 1) === 1;
  const base = isosceles ? 2 * (flip ? a : b) : flip ? b : a;
  const height = flip ? (isosceles ? b : a) : isosceles ? a : b;
  const P = isosceles ? base + 2 * c : a + b + c;
  const B = (base * height) / 2;
  const S = P * depth + 2 * B;
  need(Math.max(base, height) / Math.min(base, height) <= 3 && S < 1500);
  const face: Point[] = isosceles
    ? [
        [0, 0],
        [base, 0],
        [base / 2, height],
      ]
    : [
        [0, 0],
        [base, 0],
        [0, height],
      ];
  const sides = isosceles ? [base, c, c] : [base, c, height];
  const shape = isosceles
    ? `The triangle's height, measured straight up from its ${base}-${words[u].replace(/s$/, "").replace("inche", "inch").replace("feet", "foot")} side, is ${height} ${words[u]}.`
    : "The front face is a right triangle.";
  return numberTask({
    prompt: `The figure shows a triangular prism that is ${depth} ${words[u]} long. ${shape} Lengths are in ${words[u]}. What is the total surface area of the prism, in ${square(u)}?`,
    answer: S,
    label: `Total surface area (${square(u)})`,
    hint: `The three rectangles unroll into one rectangle. Its length is the distance around the triangle, and its other side is ${depth} ${words[u]}. The two triangles are left to add.`,
    explanation: [
      `The three rectangular faces unroll into one rectangle. Its length is the perimeter of the triangle, $P = ${sides.join(" + ")} = ${P}$.`,
      `The other side of that rectangle is $${depth}$, so the three faces have area $Ph = ${P} \\times ${depth} = ${P * depth}$.`,
      `Each triangle has area $B = \\frac{1}{2} \\times ${base} \\times ${height} = ${B}$. The two triangles together have area $${2 * B}$.`,
      `The total is $S = Ph + 2B = ${P * depth} + ${2 * B} = ${S}$ ${square(u)}.`,
    ],
    figure: {
      kind: "extruded-polygon",
      unit: u,
      face,
      sides,
      depth,
    } as SemanticFigure,
  });
}

function heightFromLateral(r: Random) {
  const u = pick(r, units);
  const sides = [r(4, 15), r(4, 15), r(4, 15)].sort((x, y) => x - y);
  const [a, b, c] = sides as [number, number, number];
  need(a + b > c + 1 && !(a === b && b === c));
  const P = a + b + c;
  const h = r(6, 25);
  const L = P * h;
  const prompt = `A triangular prism has a lateral surface area of ${L} ${square(u)}. The sides of its triangular base are ${a} ${words[u]}, ${b} ${words[u]} and ${c} ${words[u]} long. What is the height of the prism, in ${words[u]}?`;
  return numberTask({
    prompt,
    answer: h,
    label: `Height (${words[u]})`,
    hint: `The lateral surface is the three rectangles, without the two triangles. They unroll into one rectangle of area ${L}. How long is the side that goes around the base?`,
    explanation: [
      `The lateral surface is the rectangles around the prism. They unroll into one rectangle. Its length is the perimeter of the base and its other side is the height, so $L = Ph$.`,
      `The perimeter of the base is $P = ${a} + ${b} + ${c} = ${P}$.`,
      `So $${L} = ${P}h$. Divide both sides by $${P}$: $h = ${L} \\div ${P} = ${h}$ ${words[u]}.`,
    ],
  });
}

function openBox(r: Random) {
  const u = pick(r, units);
  const thing = pick(r, ["planter", "drawer", "tray", "bin", "fish tank"]);
  if (r(0, 1)) {
    const s = r(4, 25);
    const S = 5 * s * s;
    return numberTask({
      prompt: `A ${thing} is a cube with no top. Each edge is ${s} ${words[u]} long. What is the total area of its outside faces, in ${square(u)}?`,
      answer: S,
      label: `Area (${square(u)})`,
      hint: `Each face is a square with sides of ${s} ${words[u]}. A cube has 6 faces. How many are left when the top is missing?`,
      explanation: [
        `Each face is a square with area $${s} \\times ${s} = ${s * s}$ ${square(u)}.`,
        `A cube has 6 faces. With no top, 5 faces are left.`,
        `The area is $5 \\times ${s * s} = ${S}$ ${square(u)}.`,
      ],
    });
  }
  const l = r(6, 24);
  const w = r(4, 15);
  const h = r(3, 14);
  need(l > w && w !== h && l !== h);
  const S = l * w + 2 * h * (l + w);
  return numberTask({
    prompt: `A ${thing} is a rectangular prism with no top. Its base is ${l} ${words[u]} by ${w} ${words[u]}, and it is ${h} ${words[u]} tall. What is the total area of its outside faces, in ${square(u)}?`,
    answer: S,
    label: `Area (${square(u)})`,
    hint: `Count the faces that are there: the ${l} by ${w} base and four sides. There is only one ${l} by ${w} face.`,
    explanation: [
      `The four sides unroll into one rectangle. It is $2(${l} + ${w}) = ${2 * (l + w)}$ long and $${h}$ tall, so its area is $${2 * (l + w) * h}$.`,
      `The base has area $${l} \\times ${w} = ${l * w}$. There is no top, so this face is counted once.`,
      `The total is $${2 * (l + w) * h} + ${l * w} = ${S}$ ${square(u)}.`,
    ],
  });
}

/** Each prism has surface K = 2s² + 4sh; joined they have 2K − 2s². */
function joinedPrisms(r: Random) {
  const u = pick(r, units);
  // s / (s + 2h) = 1/n makes the hidden faces a simple part of K.
  const n = r(4, 12);
  const s = 2 * r(2, 15);
  const h = (s * (n - 1)) / 2;
  need(h <= 90 && h !== s);
  const prompt = `Two identical rectangular prisms each have a height of ${h} ${words[u]} and a square base. Each prism has a surface area of $K$ ${square(u)}. The prisms are joined along a square base to make one taller prism. The surface area of the new prism is $\\frac{${2 * n - 1}}{${n}}K$ ${square(u)}. What is the side length of each base, in ${words[u]}?`;
  return numberTask({
    prompt,
    answer: s,
    label: `Side length (${words[u]})`,
    hint: `Apart, the two prisms have surface area $2K$. Joined, they have $\\frac{${2 * n - 1}}{${n}}K$. Which faces went out of sight?`,
    explanation: [
      `Let each base be a square with side $s$. Joining the prisms hides two square faces, so the area drops by $2s^2$.`,
      `The drop is $2K - \\frac{${2 * n - 1}}{${n}}K = \\frac{1}{${n}}K$. So $2s^2 = \\frac{1}{${n}}K$, which gives $K = ${2 * n}s^2$.`,
      `Each prism has two square bases and four sides that are $s$ by $${h}$. So $K = 2s^2 + ${4 * h}s$.`,
      `Set these equal: $${2 * n}s^2 = 2s^2 + ${4 * h}s$, so $${2 * n - 2}s^2 = ${4 * h}s$. A length is not 0, so divide by $s$: $s = ${4 * h} \\div ${2 * n - 2} = ${s}$ ${words[u]}.`,
    ],
  });
}

function areaExpression(r: Random) {
  const u = pick(r, units);
  const v = pick(r, ["k", "n", "t", "w"]);
  const l = r(3, 12);
  const m = r(2, 6);
  const h = r(3, 12);
  need(h !== l && h !== m && l !== m);
  const text = (a: number, b: number) => `$${a}${v} + ${b}$`;
  const a = 2 * l * m + 2 * m * h;
  const b = 2 * l * h;
  const s = choiceTask(r, {
    prompt: `A rectangular prism has a height of ${h} ${words[u]}. Its base is ${l} ${words[u]} long and has an area of $${l * m}${v}$ ${square(u)}. Which expression gives the total surface area of the prism, in ${square(u)}?`,
    correct: text(a, b),
    wrong: [
      {
        label: text(a, b / 2),
        feedback: `The ${l} by ${h} side has a matching side across from it. Count both.`,
      },
      {
        label: text(a - l * m, b),
        feedback:
          "This counts the base once. The top has the same area as the base.",
      },
      {
        label: text(2 * l * m + m * h, b),
        feedback: `The $${m}${v}$ by ${h} side has a matching side across from it. Count both.`,
      },
      {
        label: text(2 * m * h, b),
        feedback:
          "This is the four sides only. The total also has the base and the top.",
      },
      {
        label: text(a, 2 * (l + h)),
        feedback: `Two of the sides are ${l} by ${h}. Multiply to get an area. This adds.`,
      },
      {
        label: text(a, 4 * l * h),
        feedback: `Only two sides are ${l} by ${h}. This counts four.`,
      },
      {
        label: text(l * m + m * h, b / 2),
        feedback:
          "This counts one face of each size. Every face has a matching face across from it.",
      },
      {
        label: text(2 * l * m + 2 * l * m * h, b),
        feedback: `The width of the base is $${l * m}${v} \\div ${l}$, not $${l * m}${v}$.`,
      },
    ],
    hint: `The area of the base is length times width. The length is ${l}, so what is the width when the area is $${l * m}${v}$?`,
    explanation: [
      `The base has area $${l * m}${v}$ and length $${l}$, so its width is $${l * m}${v} \\div ${l} = ${m}${v}$.`,
      `The base and the top together have area $2 \\times ${l * m}${v} = ${2 * l * m}${v}$.`,
      `Two sides are $${l}$ by $${h}$, with area $2 \\times ${l * h} = ${b}$. Two sides are $${m}${v}$ by $${h}$, with area $2 \\times ${m * h}${v} = ${2 * m * h}${v}$.`,
      `The total is $${2 * l * m}${v} + ${b} + ${2 * m * h}${v} = ${a}${v} + ${b}$.`,
    ],
  });
  return s;
}

/** Heights with several whole slant heights: half a side → slant. */
const PYRAMIDS: Record<number, readonly (readonly [number, number])[]> = {
  8: [
    [6, 10],
    [15, 17],
  ],
  12: [
    [5, 13],
    [9, 15],
    [16, 20],
    [35, 37],
  ],
  15: [
    [8, 17],
    [20, 25],
    [36, 39],
  ],
  20: [
    [15, 25],
    [21, 29],
    [48, 52],
  ],
  24: [
    [7, 25],
    [10, 26],
    [18, 30],
    [32, 40],
  ],
  36: [
    [15, 39],
    [27, 45],
    [48, 60],
  ],
  40: [
    [9, 41],
    [30, 50],
    [42, 58],
  ],
};
function pyramidNet(r: Random) {
  const u = pick(r, units);
  const halves = PYRAMIDS[pick(r, [12, 12, 24, 24, 15, 20, 36, 40, 8])]!;
  const [p, q] = [pick(r, halves), pick(r, halves)];
  need(p[0] > q[0] && p[0] / q[0] < 3);
  // The faces on the long sides lean over half the short side.
  const k = pick(r, [1, 1, 2]);
  const l = (2 * p[0]) / k;
  const w = (2 * q[0]) / k;
  const onLong = q[1] / k;
  const onShort = p[1] / k;
  need(l <= 60 && onLong >= 4 && Number.isInteger(l * onLong + w * onShort));
  const S = l * w + l * onLong + w * onShort;
  const dash = (id: string, from: Point, to: Point): Element => ({
    type: "segment",
    id,
    from,
    to,
    dash: "dash",
    width: 1.6,
  });
  const name = (
    id: string,
    at: Point,
    value: number,
    align: [-1 | 0 | 1, -1 | 0 | 1],
    offset: [number, number],
  ): Element => ({
    type: "text",
    id,
    at,
    text: `${value} ${u}`,
    font: "sans",
    size: "md",
    align,
    offset,
    halo: true,
  });
  const figure = picture(
    scene(
      {
        type: "rect",
        id: "base",
        at: [0, 0],
        size: [l, w],
        fill: "accent-fill",
      } as Element,
      ...(
        [
          [
            [0, 0],
            [l, 0],
            [l / 2, -onLong],
          ],
          [
            [0, w],
            [l, w],
            [l / 2, w + onLong],
          ],
          [
            [0, 0],
            [0, w],
            [-onShort, w / 2],
          ],
          [
            [l, 0],
            [l, w],
            [l + onShort, w / 2],
          ],
        ] as Point[][]
      ).map((points, i): Element => ({
        type: "polygon",
        id: `face${i}`,
        points,
      })),
      dash("slant-long", [l / 2, w], [l / 2, w + onLong]),
      dash("slant-short", [l, w / 2], [l + onShort, w / 2]),
      name("length", [l / 2, 0], l, [0, 1], [0, -5]),
      name("width", [0, w / 2], w, [-1, 0], [5, 0]),
      name("on-long", [l / 2, w + onLong / 3], onLong, [-1, 0], [5, 0]),
      name("on-short", [l + onShort / 3, w / 2], onShort, [0, 1], [0, -5]),
    ).build({ width: 360, maxHeight: 360 }),
  );
  return numberTask({
    prompt: `The figure is the net of a pyramid with a rectangular base. The dashed segments are the heights of the triangles. What is the total surface area of the pyramid, in ${square(u)}?`,
    answer: S,
    label: `Total surface area (${square(u)})`,
    hint: `Start with the ${l} by ${w} rectangle. The triangles come in two pairs: one pair stands on the ${l} side and the other on the ${w} side.`,
    explanation: [
      `The base is a rectangle with area $${l} \\times ${w} = ${l * w}$.`,
      `Two triangles stand on the sides of length $${l}$, with height $${onLong}$. Each has area $\\frac{1}{2} \\times ${l} \\times ${onLong} = ${(l * onLong) / 2}$, so the pair has area $${l * onLong}$.`,
      `Two triangles stand on the sides of length $${w}$, with height $${onShort}$. Each has area $\\frac{1}{2} \\times ${w} \\times ${onShort} = ${(w * onShort) / 2}$, so the pair has area $${w * onShort}$.`,
      `The total is $${l * w} + ${l * onLong} + ${w * onShort} = ${S}$ ${square(u)}.`,
    ],
    figure,
  });
}

const builders = {
  "prism-total-dimensions": boxTotal,
  "triangle-prism-total": triangularTotal,
  "prism-height-lateral": heightFromLateral,
  "open-box-area": openBox,
  "joined-prisms-side": joinedPrisms,
  "prism-area-expression": areaExpression,
} as const;

export const surfaceTasks: Record<string, TestGapEntry> = {
  "cylinder-prism-surface-area": {
    since: 2,
    tasks: Object.keys(builders),
    capabilities: ["single-choice-v1"],
    build: (r, task) => drawn(r, builders[task as keyof typeof builders]),
  },
  "net-surface-area": {
    since: 2,
    tasks: ["rectangle-pyramid-net"],
    capabilities: [],
    build: (r) => drawn(r, pyramidNet),
  },
};
