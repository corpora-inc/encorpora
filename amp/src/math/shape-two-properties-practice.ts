import { chainFamily, dispatch, pick } from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { cardSurface, type Card } from "./curriculum-gap-kit";
import { scene, venn } from "./scene/author";
import type { Element, Scene } from "./scene/spec";
import { count } from "./agreement";
import { defineAxis, type Random } from "./variation/axes";

/**
 * Sort a shape by two properties at once (5.G.B.4): the shape with both, or
 * with only one. The four shapes shown fill the four regions of the Venn
 * diagram, and every property is computed from the drawn corners.
 */
type Pt = readonly [number, number];

export const shapeTwoPropertiesTemplate: TemplateMetadata = {
  id: "shape-two-properties",
  version: 1,
  title: "Choose the shape with both properties, or only one",
  skillId: "shape-hierarchy",
  gradeBand: "3–5",
  requiredResponseCapability: "figure-choice-v1",
  requiredFigureCapability: "scenes-v1",
  description:
    "From four drawn shapes, choose the one that has both of two stated properties, or one property and not the other, asked in words or with a Venn diagram: parallel sides, a right angle, all sides equal, four sides.",
  glossarySenses: { side: "side", sides: "side" },
};

const regular = (n: number, r: number, turn = 0): Pt[] =>
  Array.from({ length: n }, (_, i) => {
    const t = Math.PI / 2 + turn + (2 * Math.PI * i) / n;
    return [r * Math.cos(t), r * Math.sin(t)] as const;
  });
export const shapes: readonly { name: string; corners: readonly Pt[] }[] = [
  {
    name: "square",
    corners: [
      [-2, -2],
      [2, -2],
      [2, 2],
      [-2, 2],
    ],
  },
  {
    name: "rectangle",
    corners: [
      [-3, -1.5],
      [3, -1.5],
      [3, 1.5],
      [-3, 1.5],
    ],
  },
  {
    name: "rhombus",
    corners: [
      [-3, 0],
      [0, -1.8],
      [3, 0],
      [0, 1.8],
    ],
  },
  {
    name: "parallelogram",
    corners: [
      [-3, -1.5],
      [1.4, -1.5],
      [3, 1.5],
      [-1.4, 1.5],
    ],
  },
  {
    name: "trapezoid",
    corners: [
      [-3, -1.5],
      [3, -1.5],
      [1.6, 1.5],
      [-1.2, 1.5],
    ],
  },
  {
    name: "right trapezoid",
    corners: [
      [-3, -1.5],
      [3, -1.5],
      [1, 1.5],
      [-3, 1.5],
    ],
  },
  {
    name: "kite",
    corners: [
      [0, -2.4],
      [1.6, 0.7],
      [0, 2],
      [-1.6, 0.7],
    ],
  },
  {
    name: "right kite",
    corners: [
      [0, -2.4],
      [2, 1],
      [0, 2.1764705882352944],
      [-2, 1],
    ],
  },
  {
    name: "uneven quadrilateral",
    corners: [
      [-3, -1.6],
      [2.6, -1.6],
      [3.8, 0.4],
      [-4.1, 2.4],
    ],
  },
  {
    name: "right triangle",
    corners: [
      [-2.6, -1.8],
      [2.6, -1.8],
      [-2.6, 1.8],
    ],
  },
  { name: "equilateral triangle", corners: regular(3, 2.5) },
  {
    name: "scalene triangle",
    corners: [
      [-3, -1.4],
      [3, -1.8],
      [1.4, 1.8],
    ],
  },
  { name: "regular pentagon", corners: regular(5, 2.4) },
  {
    name: "house",
    corners: [
      [-2.2, -2],
      [2.2, -2],
      [2.2, 0.6],
      [0, 2.4],
      [-2.2, 0.6],
    ],
  },
  { name: "regular hexagon", corners: regular(6, 2.4) },
  {
    name: "stretched hexagon",
    corners: [
      [-3, 0],
      [-1.8, -1.7],
      [1.8, -1.7],
      [3, 0],
      [1.8, 1.7],
      [-1.8, 1.7],
    ],
  },
];

/* -------------------------------------------- properties from the corners */
interface Facts {
  sides: number;
  parallel: number;
  right: number;
  equal: boolean;
}
export function factsOf(corners: readonly Pt[]): Facts {
  const n = corners.length;
  const vector = corners.map((p, i) => {
    const q = corners[(i + 1) % n]!;
    return [q[0] - p[0], q[1] - p[1]] as const;
  });
  const angle = (u: Pt, v: Pt) => {
    const t =
      (Math.atan2(
        Math.abs(u[0] * v[1] - u[1] * v[0]),
        Math.abs(u[0] * v[0] + u[1] * v[1]),
      ) *
        180) /
      Math.PI;
    return t;
  };
  let parallel = 0;
  let right = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      if (angle(vector[i]!, vector[j]!) < 0.01) parallel++;
  for (let i = 0; i < n; i++)
    if (angle(vector[i]!, vector[(i + 1) % n]!) > 89.99) right++;
  const lengths = vector.map(([x, y]) => Math.hypot(x, y));
  return {
    sides: n,
    parallel,
    right,
    // Corners are rounded to six places after a turn, which moves a side
    // length by a few millionths. Sides that are unequal differ by far more.
    equal: Math.max(...lengths) - Math.min(...lengths) < 1e-4,
  };
}

const properties = {
  parallel: {
    set: "Parallel sides",
    has: "has at least one pair of parallel sides",
    not: "has no parallel sides",
    circle: "shapes with at least one pair of parallel sides",
    look: "Parallel sides stay the same distance apart and never meet, even if you make them longer.",
    test: (f: Facts) => f.parallel > 0,
  },
  right: {
    set: "Right angle",
    has: "has at least one right angle",
    not: "has no right angle",
    circle: "shapes with at least one right angle",
    look: "A right angle is a square corner. It is marked with a small square.",
    test: (f: Facts) => f.right > 0,
  },
  equal: {
    set: "All sides equal",
    has: "has all sides the same length",
    not: "has sides of different lengths",
    circle: "shapes with all sides the same length",
    look: "A small mark across every side shows that all the sides are the same length.",
    test: (f: Facts) => f.equal,
  },
  four: {
    set: "4 sides",
    has: "has exactly 4 sides",
    not: "does not have 4 sides",
    circle: "shapes with exactly 4 sides",
    look: "Count the sides, one for each straight part of the outline.",
    test: (f: Facts) => f.sides === 4,
  },
} as const;
type Property = keyof typeof properties;
const pairs: readonly (readonly [Property, Property])[] = [
  ["parallel", "right"],
  ["parallel", "right"],
  ["parallel", "equal"],
  ["right", "equal"],
  ["four", "parallel"],
  ["four", "right"],
  ["four", "equal"],
];

/** The turns, in degrees, a shape is drawn at. */
export const turns = [0, 15, 30, 90, 105, 180, 200, 270] as const;
/** A shape turned and perhaps flipped, as it is drawn: corners to six
 * decimal places. */
export function placed(
  corners: readonly Pt[],
  degrees: number,
  flip: 1 | -1,
): Pt[] {
  const t = (degrees * Math.PI) / 180;
  return corners.map(([x, y]): Pt => [
    Math.round(1e6 * (flip * x * Math.cos(t) - y * Math.sin(t))) / 1e6,
    Math.round(1e6 * (flip * x * Math.sin(t) + y * Math.cos(t))) / 1e6,
  ]);
}

export function draw(corners: readonly Pt[]): Scene {
  const n = corners.length;
  const f = factsOf(corners);
  const elements: Element[] = [
    {
      type: "polygon",
      id: "shape",
      points: corners.map((p) => [p[0], p[1]]),
      fill: "accent-fill",
      stroke: "ink",
      width: 2,
    },
  ];
  const unit = (p: Pt, q: Pt): Pt => {
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
  };
  corners.forEach((p, i) => {
    const next = corners[(i + 1) % n]!;
    const u = unit(p, corners[(i + n - 1) % n]!);
    const v = unit(p, next);
    if (Math.abs(u[0] * v[0] + u[1] * v[1]) < 1e-4) {
      const s = 0.42;
      elements.push({
        type: "polyline",
        id: `right${i}`,
        points: [
          [p[0] + s * u[0], p[1] + s * u[1]],
          [p[0] + s * (u[0] + v[0]), p[1] + s * (u[1] + v[1])],
          [p[0] + s * v[0], p[1] + s * v[1]],
        ],
        stroke: "ink",
        width: 1.5,
      });
    }
    if (f.equal) {
      const m: Pt = [(p[0] + next[0]) / 2, (p[1] + next[1]) / 2];
      elements.push({
        type: "segment",
        id: `equal${i}`,
        from: [m[0] - 0.22 * v[1], m[1] + 0.22 * v[0]],
        to: [m[0] + 0.22 * v[1], m[1] - 0.22 * v[0]],
        stroke: "ink",
        width: 2,
      });
    }
  });
  return scene(...elements).build({ width: 200, maxHeight: 160 });
}
function describe(f: Facts) {
  const pairsOf = f.parallel
    ? count(f.parallel, "pair") + " of parallel sides"
    : "no parallel sides";
  const angles = f.right ? count(f.right, "right angle") : "no right angles";
  return `A shape with ${f.sides} sides, ${pairsOf} and ${angles}. ${f.equal ? "All its sides are the same length." : "Its sides are not all the same length."}`;
}

const axes = {
  region: defineAxis("region", ["both", "only-one"]),
  presentation: defineAxis("presentation", ["words", "venn"]),
};

export const shapeTwoProperties = chainFamily({
  template: shapeTwoPropertiesTemplate,
  axes,
  model: (r: Random) => {
    const pair = pick(r, pairs);
    const [a, b] = r(0, 1) ? pair : ([pair[1], pair[0]] as const);
    const inRegion = (first: boolean, second: boolean) => {
      // Turning or flipping a shape keeps every property.
      const shape = pick(
        r,
        shapes.filter(({ corners }) => {
          const facts = factsOf(corners);
          return (
            properties[a].test(facts) === first &&
            properties[b].test(facts) === second
          );
        }),
      );
      const corners = placed(
        shape.corners,
        pick(r, turns),
        r(0, 1) ? 1 : -1,
      );
      return { corners, facts: factsOf(corners) };
    };
    return {
      a,
      b,
      both: inRegion(true, true),
      first: inRegion(true, false),
      second: inRegion(false, true),
      neither: inRegion(false, false),
    };
  },
  variant: (m) => `${m.a}-${m.b}`,
  render: (m, ax, r) => {
    const A = properties[m.a];
    const B = properties[m.b];
    const both = ax.region === "both";
    const why = {
      both: `This shape ${A.has}, but it also ${B.has}.`,
      first: `This shape ${A.has}, but it ${B.not}.`,
      second: `This shape ${B.has}, but it ${A.not}.`,
      neither: `This shape ${A.not}, and it ${B.not}.`,
    };
    const card = (key: "both" | "first" | "second" | "neither"): Card => ({
      description: describe(m[key].facts),
      scene: draw(m[key].corners),
      feedback: why[key],
    });
    const { feedback: _, ...correct } = card(both ? "both" : "first");
    const wrong = [
      card(both ? "first" : "both"),
      card("second"),
      card("neither"),
    ];
    const ask = both
      ? `Which shape ${A.has} and also ${B.has}?`
      : `Which shape ${A.has} but ${B.not}?`;
    const diagram = ax.presentation === "venn";
    return cardSurface(r, {
      prompt: diagram
        ? `The Venn diagram has a circle for ${A.circle} and a circle for ${B.circle}. Which shape belongs in the part marked with a question mark?`
        : ask,
      label: "Choose the shape",
      noun: "Picture",
      ...(diagram
        ? {
            figure: {
              kind: "scene" as const,
              scene: venn(A.set, B.set)
                .regions(both ? { ab: "?" } : { a: "?" })
                .scene({ width: 320, maxHeight: 240 }),
            },
          }
        : {}),
      correct,
      wrong,
      hint: diagram
        ? both
          ? `The question mark is where the two circles overlap. Cross out each shape that is missing one of the two properties. Test "${A.set.toLowerCase()}" first, then "${B.set.toLowerCase()}".`
          : `The question mark is inside the circle "${A.set}" but outside the circle "${B.set}". Keep the shapes that pass the first test, then check the second.`
        : `Use one property at a time. First keep only the shapes where this is true: the shape ${A.has}. Then look among those for one that ${both ? B.has : B.not}.`,
      explanation: (name) => [
        A.look,
        B.look,
        both
          ? `The shape must pass both tests. ${why.first.replace("This", "One")} ${why.second.replace("This", "Another")}`
          : `The shape must pass the first test and fail the second. ${why.both.replace("This", "One")}`,
        `${name} ${A.has}, and it ${both ? B.has : B.not}. It is the one that fits.`,
      ],
    });
  },
});

export const shapeTwoPropertiesTemplates = [
  shapeTwoPropertiesTemplate,
] as const;
export const generateShapeTwoProperties = dispatch(
  shapeTwoPropertiesTemplates,
  {
    "shape-two-properties": (seed) => shapeTwoProperties.generate(seed).problem,
  },
);
