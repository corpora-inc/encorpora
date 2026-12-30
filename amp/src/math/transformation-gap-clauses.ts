import {
  choice,
  pick,
  figures,
  type ClauseExtension,
  type ClauseSurface,
} from "./clause-kit";
import { wordingSince, type Random } from "./variation/axes";
import { graph } from "./scene/author";
import type { SemanticFigure } from "./contracts";
import type { Element, Graph, Scene } from "./scene/spec";

type Pt = [number, number];
const turn = ([x, y]: Pt, quarter: number): Pt =>
  (
    [
      [x, y],
      [-y, x],
      [-x, -y],
      [y, -x],
    ] as Pt[]
  )[quarter]!;
const add = ([x, y]: Pt, [a, b]: Pt): Pt => [x + a, y + b];
const named = (pts: Pt[], names: string[]) =>
  pts
    .map(([x, y], i) => `$${names[i]!.replaceAll("′", "'")}(${x},${y})$`)
    .join(", ");
/** A coefficient's size before a letter: 3 in 3u, nothing in u. */
const times = (coefficient: number) =>
  Math.abs(coefficient) === 1 ? "" : `${Math.abs(coefficient)}`;
const affine = (base: number, coefficient: number) =>
  coefficient === 0
    ? String(base)
    : base === 0
      ? `${coefficient > 0 ? "" : "-"}${times(coefficient)}u`
      : `${base}${coefficient > 0 ? "+" : "-"}${times(coefficient)}u`;
/** A translation in the words released tests print: "3 units right and 2 units down". */
const units = (n: number, positive: string, negative: string) =>
  n
    ? `${Math.abs(n)} ${Math.abs(n) === 1 ? "unit" : "units"} ${n > 0 ? positive : negative}`
    : "";
export const shiftWords = ([dx, dy]: Pt) =>
  [units(dx, "right", "left"), units(dy, "up", "down")]
    .filter(Boolean)
    .join(" and ");

/** Describe visible edges clockwise from the topmost, then leftmost corner. */
function edgeDirections(points: Pt[]): string {
  const area = points.reduce((sum, [x, y], i) => {
    const q = points[(i + 1) % points.length]!;
    return sum + x * q[1] - y * q[0];
  }, 0);
  const clockwise = area < 0 ? points : [...points].reverse();
  const first = clockwise.reduce(
    (best, p, i) =>
      p[1] > clockwise[best]![1] ||
      (p[1] === clockwise[best]![1] && p[0] < clockwise[best]![0])
        ? i
        : best,
    0,
  );
  return clockwise
    .map((_, i) => {
      const a = clockwise[(first + i) % clockwise.length]!,
        b = clockwise[(first + i + 1) % clockwise.length]!;
      return [
        b[1] > a[1] ? "up" : b[1] < a[1] ? "down" : "",
        b[0] > a[0] ? "right" : b[0] < a[0] ? "left" : "",
      ]
        .filter(Boolean)
        .join("-");
    })
    .join(", ");
}

function outlineScene(polygons: Pt[][], mirror?: [Pt, Pt], bound = 6): Scene {
  const elements: Element[] = [
    // Paper-colored bounds keep all choice panels at the same scale.
    {
      type: "polygon",
      points: [
        [-bound, -bound],
        [bound, -bound],
        [bound, bound],
        [-bound, bound],
      ],
      stroke: "paper",
      fill: "none",
    },
    ...polygons.map((points, i): Element => ({
      type: "polygon",
      id: i ? "image" : "original",
      points,
      stroke: i ? "warm" : "accent",
      fill: "none",
      width: 2,
    })),
    ...(mirror
      ? [
          {
            type: "segment" as const,
            id: "mirror",
            from: mirror[0],
            to: mirror[1],
            stroke: "muted" as const,
            dash: "dash" as const,
          },
        ]
      : []),
  ];
  return { v: 1, width: 280, maxHeight: 280, elements };
}

/** Each regular model is the exact symbolic set R(cos(2πj/n), sin(2πj/n)).
 * Adding 2π/n to the angle permutes its boundary cyclically. Only the scene
 * projection rounds the coordinates; nonregular models use exact integers. */
function regularOutline(n: number, radius: number): Pt[] {
  return Array.from({ length: n }, (_, j) => [
    radius * Math.cos((2 * Math.PI * j) / n),
    radius * Math.sin((2 * Math.PI * j) / n),
  ]);
}

export function drawnSymmetry(r: Random): ClauseSurface {
  const kind = r(0, 5),
    size = r(2, 3);
  const positive: Pt[] =
    kind < 4
      ? regularOutline(kind + 3, size)
      : kind === 4
        ? [
            [-3, -1],
            [1, -2],
            [3, 1],
            [-1, 2],
          ]
        : [
            [-3, -1],
            [-1, -1],
            [-1, -2],
            [3, -2],
            [3, 1],
            [1, 1],
            [1, 2],
            [-3, 2],
          ];
  const negatives: Pt[][] = [
    // Tall, so it cannot be mistaken for an equilateral triangle.
    [
      [-2, -3],
      [2, -3],
      [0, 4],
    ],
    [
      [-3, -1],
      [-1, -1],
      [-1, -2],
      [3, -2],
      [3, 1],
      [1, 1],
      [1, 3],
      [-3, 3],
    ],
    pick(r, [
      [
        [-2, -1],
        [3, -1],
        [-1, 3],
      ],
      [
        [-3, -2],
        [2, -2],
        [2, -1],
        [-1, -1],
        [-1, 3],
        [-3, 3],
      ],
    ] as Pt[][]),
  ];
  const descriptions = [
    kind < 4
      ? `A closed outline with ${kind + 3} sides, with equal side lengths and equally spaced corners around its center.`
      : kind === 4
        ? "A slanted four-sided outline with two longer opposite sides and two shorter opposite sides."
        : "An eight-sided outline with matching inward steps on opposite sides.",
    "A tall triangle with a short horizontal base and its top corner centered above the base.",
    "An eight-sided outline with inward steps; one outer arm extends farther than the other.",
    negatives[2]!.length === 3
      ? "A triangle with three unequal sides."
      : "An L-shaped outline with unequal arms.",
  ];
  const options = [positive, ...negatives].map((pts, i) => {
    const quarter = r(0, 3),
      offset: Pt = [r(-1, 1), r(-1, 1)];
    return {
      label: `${descriptions[i]} The outline is turned ${quarter * 90} degrees from this description.`,
      scene: outlineScene([pts.map((p) => add(turn(p, quarter), offset))]),
    };
  });
  const feedback = new Map(
    options
      .slice(1)
      .map((o, i) => [
        o.scene,
        [
          "This triangle has a mirror match, but no turn smaller than 360° matches all three corners.",
          "The longer arm does not land on a matching arm. Compare the entire boundary, including each indentation.",
          "A full 360° turn returns every figure to its start. It does not establish the requested symmetry.",
        ][i]!,
      ]),
  );
  const angle = kind < 4 ? 360 / (kind + 3) : 180;
  const p = figures(
    r,
    "Which outline maps exactly onto itself after a rotation greater than 0° and less than 360°?",
    options,
    [
      `The matching outline returns to itself after a ${angle}° turn about its center. Every corner and edge lands on the boundary.`,
      "Compare all indentations as well as the outer tips. Matching only some corners is not enough.",
      "A reflection is a flip across a line. A mirror match alone does not show that a turn will match.",
    ],
    "Pick a distinctive corner or indentation in an outline. Imagine turning it to another corner, then check where every other corner lands.",
  );
  if (p.response.kind === "figure-choice") {
    p.response.noun = "Picture";
    p.response.label = "Choose the outline";
    const first = p.response.options[0]!.scene.elements.find(
      (e) => e.type === "polygon" && e.id === "original",
    );
    if (first?.type === "polygon")
      p.hint = `Start with Picture A, which has ${first.points.length} corners. Turn its topmost corner toward another corner, then check where every edge lands.`;
    p.choiceFeedback = Object.fromEntries(
      p.response.options
        .filter((o) => o.id !== p.answer)
        .map((o) => [o.id, feedback.get(o.scene)!]),
    );
  }
  return p;
}

export function ungriddedReflection(r: Random): ClauseSurface {
  const outlines: Pt[][] = [
    [
      [1, -2],
      [4, -2],
      [5, 0],
      [2, 3],
      [1, 1],
    ],
    [
      [1, -3],
      [5, -3],
      [5, -2],
      [2, -2],
      [2, 2],
      [1, 2],
    ],
    [
      [1, -3],
      [4, -3],
      [5, -1],
      [3, 0],
      [4, 2],
      [2, 3],
      [1, 1],
    ],
    [
      [1, -3],
      [5, -3],
      [5, -2],
      [3, -2],
      [3, 0],
      [2, 0],
      [2, 2],
      [1, 2],
    ],
  ];
  const original = pick(r, outlines);
  const orientation = r(0, 2),
    // Mirroring the whole panel moves the original to either side of the line.
    side = pick(r, [1, -1]);
  const orient = ([u, y]: Pt): Pt => {
    const x = side * u;
    return orientation === 0
      ? [x, y]
      : orientation === 1
        ? [-y, x]
        : [x + y, y - x];
  };
  const reflected = original.map(([x, y]): Pt => [-x, y]);
  const width =
    Math.min(...original.map((p) => p[0])) +
    Math.max(...original.map((p) => p[0]));
  // The wrong-distance image sits two extra units from the mirror, so its
  // gap is visibly larger than the original's at phone width.
  const images = [
    reflected,
    original.map(([x, y]): Pt => [x - width, y]),
    original.map(([x, y]): Pt => [-x, -y]),
    reflected.map(([x, y]): Pt => [x - 2, y]),
  ];
  // One scale for all four panels, as tight as the widest panel allows.
  const bound =
    Math.max(
      ...[original, ...images].flatMap((pts) =>
        pts.flatMap((p) => orient(p).map(Math.abs)),
      ),
    ) + 1;
  const reach = orientation === 2 ? bound - 1 : bound;
  const mirror: [Pt, Pt] = [orient([0, -reach]), orient([0, reach])];
  const wrongFeedback = [
    "This image slides across the line without reversing the outline.",
    "This image makes a half-turn. Compare which ends of the outline are nearest the mirror.",
    "The outline reverses, but corresponding corners are not equally far from the mirror.",
  ];
  const options = images.map((pts, i) => ({
    label: `${["Vertical", "Horizontal", "Diagonal"][orientation]} line. From top, clockwise: first ${edgeDirections(original.map(orient)).replaceAll(", ", "/")}; second ${edgeDirections(pts.map(orient)).replaceAll(", ", "/")}. Gaps: ${i === 3 ? "larger on image side" : "same size"}.`,
    scene: outlineScene([original.map(orient), pts.map(orient)], mirror, bound),
  }));
  const feedback = new Map(
    options.slice(1).map((o, i) => [o.scene, wrongFeedback[i]!]),
  );
  const p = figures(
    r,
    "Which panel shows the original outline and its image after one reflection across the dashed line?",
    options,
    [
      "A reflection flips the outline across its mirror line.",
      "Join any corner to its matching corner. The joining segment must cross the mirror at a right angle, with equal lengths on each side.",
      "Check the entire outline: a slide keeps its orientation, a half-turn changes both directions, and an extra shift spoils equal distances.",
    ],
    `Follow a corner nearest the ${["vertical", "horizontal", "diagonal"][orientation]} dashed line. Compare its distance from the line with its matching corner's distance.`,
  );
  if (p.response.kind === "figure-choice") {
    p.response.noun = "Picture";
    p.response.label = "Choose the reflection";
    p.choiceFeedback = Object.fromEntries(
      p.response.options
        .filter((o) => o.id !== p.answer)
        .map((o) => [o.id, feedback.get(o.scene)!]),
    );
  }
  return p;
}

const reflect = ([x, y]: Pt, axis: "x" | "y"): Pt =>
  axis === "x" ? [x, -y] : [-x, y];
function coordinateFigure(
  original: Pt[],
  image?: Pt[],
  center?: Pt,
): SemanticFigure {
  // The origin stays in view, so both axes are the true axes, as on the tests.
  const all: Pt[] = [
    [0, 0],
    ...original,
    ...(image ?? []),
    ...(center ? [center] : []),
  ];
  const xs = all.map((p) => p[0]),
    ys = all.map((p) => p[1]);
  const span = Math.max(
    Math.max(...xs) - Math.min(...xs),
    Math.max(...ys) - Math.min(...ys),
  );
  const tick = span > 40 ? 10 : span > 22 ? 5 : span > 12 ? 2 : 1;
  const bounds = (ns: number[]): Pt => [
    Math.floor((Math.min(...ns) - 1) / tick) * tick,
    Math.ceil((Math.max(...ns) + 1) / tick) * tick,
  ];
  const x = bounds(xs),
    y = bounds(ys);
  const grid = Math.max(x[1] - x[0], y[1] - y[0]) > 60 ? 2 : 1;
  const g = graph({ x, y, grid, tick, aspect: 1 });
  const draw = (pts: Pt[], prime: boolean) =>
    pts.forEach((p, i) => {
      const color = prime ? "warm" : "accent";
      g.point(...p, `${"ABCDE"[i]}${prime ? "′" : ""}`, { color });
      g.segment(p, pts[(i + 1) % pts.length]!, { color });
    });
  draw(original, false);
  if (image) draw(image, true);
  if (center) g.point(...center, "Z", { color: "gold" });
  return {
    kind: "scene",
    scene: g.scene({
      width: 440,
      maxHeight: 440,
      note: `Each small grid square is ${grid} ${grid === 1 ? "unit" : "units"} on each axis.`,
    }),
  };
}

export function composeCoordinates(r: Random): ClauseSurface {
  for (let attempt = 0; attempt < 500; attempt++) {
    const original: Pt[] = Array.from({ length: 3 }, () => [
      r(-9, 9),
      r(-9, 9),
    ]);
    const [a, b, c] = original as [Pt, Pt, Pt];
    if ((b[0] - a[0]) * (c[1] - a[1]) === (c[0] - a[0]) * (b[1] - a[1]))
      continue;
    const axis = pick(r, ["x", "y"] as const),
      shift: Pt = [r(-7, 7), r(-7, 7)];
    // Translating first gives the keyed coordinates when the shift has no
    // component across the mirror; keep the order visible in the answer.
    if (!shift[axis === "x" ? 1 : 0]) continue;
    const intermediate = original.map((p) => reflect(p, axis));
    const final = intermediate.map((p) => add(p, shift));
    if (final.some((p) => p.some((x) => Math.abs(x) > 15))) continue;
    const showWork = !!r(0, 1);
    const values = [...(showWork ? intermediate : []), ...final];
    const labels = [
      ...(showWork
        ? ["A after reflection", "B after reflection", "C after reflection"]
        : []),
      "A′",
      "B′",
      "C′",
    ];
    return {
      prompt: `Triangle $ABC$ has vertices ${named(original, ["A", "B", "C"])}. Reflect it over the $${axis}$-axis, then translate it ${shiftWords(shift)}. ${showWork ? "Enter the reflected coordinates and then the final coordinates." : "Enter the final coordinates of every labeled vertex."} Each small grid square is 1 unit on each axis.`,
      response: {
        kind: "structured-work",
        label: wordingSince(4)
          ? "Enter $x$, then $y$, for each vertex"
          : "Enter x, then y, for each vertex",
        layout: "steps",
        mode: "build",
        banks: [],
        rows: labels.map((label, i) => ({
          id: `r${i + 1}`,
          label,
          fields: [
            { kind: "number", label: "x-coordinate", maxLength: 12 },
            { kind: "number", label: "y-coordinate", maxLength: 12 },
          ],
        })),
      },
      answer: JSON.stringify(values.map((p) => p.map(String))),
      workGrading: {
        mode: "fields",
        fields: values.map((p) =>
          p.map((value) => ({ kind: "number" as const, value: String(value) })),
        ),
      },
      figure: coordinateFigure(original),
      hint: `Start with $A(${a.join(",")})$. Reflection over the $${axis}$-axis changes the sign of its $${axis === "x" ? "y" : "x"}$-coordinate. Keep the other coordinate.`,
      explanation: [
        `First reflect: ${named(intermediate, ["A", "B", "C"])}. Only the coordinate perpendicular to the mirror changes sign.`,
        `Then translate ${shiftWords(shift)}: add $${shift[0]}$ to each $x$-coordinate and $${shift[1]}$ to each $y$-coordinate. ${named(final, ["A′", "B′", "C′"])}.`,
        "Check each labeled row separately. Keep $x$ before $y$, use the signed shifts, and apply the reflection before the translation.",
      ],
    };
  }
  throw new Error("Could not construct bounded triangle images");
}

export function pentagonSequence(r: Random): ClauseSurface {
  for (let attempt = 0; attempt < 500; attempt++) {
    const quarter = r(0, 3),
      offset: Pt = [r(-4, 3), r(-4, 3)];
    const base = pick(r, [
      [
        [0, 0],
        [4, 0],
        [5, 2],
        [2, 5],
        [0, 3],
      ],
      [
        [0, 0],
        [5, 0],
        [2, 2],
        [4, 5],
        [0, 4],
      ],
    ] as Pt[][]);
    const original = base.map((p) => add(turn(p, quarter), offset));
    if (original.some((p) => p.some((x) => Math.abs(x) > 8))) continue;
    const axis = pick(r, ["x", "y"] as const),
      shift: Pt = [r(-10, 10), r(-10, 10)];
    // A nonzero perpendicular component makes the reversed order distinct.
    if (!shift[axis === "y" ? 0 : 1]) continue;
    const image = original.map((p) => add(reflect(p, axis), shift));
    if (image.some((p) => p.some((x) => Math.abs(x) > 20))) continue;
    // Separate polygons and labels so the correspondence is readable.
    const extent = (pts: Pt[], j: number) => [
      Math.min(...pts.map((p) => p[j]!)),
      Math.max(...pts.map((p) => p[j]!)),
    ];
    if (
      ![0, 1].some((j) => {
        const a = extent(original, j),
          b = extent(image, j);
        return a[1]! + 2 <= b[0]! || b[1]! + 2 <= a[0]!;
      })
    )
      continue;
    const text = (mirror: "x" | "y", vector: Pt, reverse = false) => {
      const flip = `reflect over the $${mirror}$-axis`,
        slide = `translate ${shiftWords(vector)}`;
      const [first, second] = reverse ? [slide, flip] : [flip, slide];
      return `${first[0]!.toUpperCase()}${first.slice(1)}, then ${second}.`;
    };
    // Each axis and each order appears in exactly two options, so the key is
    // not the option that agrees with the others. The wrong-axis sequence
    // with its own shift still sends A to A', so one vertex cannot decide.
    const other = axis === "x" ? "y" : "x";
    const aOnly: Pt = [
      image[0]![0] - reflect(original[0]!, other)[0],
      image[0]![1] - reflect(original[0]!, other)[1],
    ];
    const swapped = reflect(shift, other);
    if (
      (!aOnly[0] && !aOnly[1]) ||
      (aOnly[0] === shift[0] && aOnly[1] === shift[1]) ||
      (swapped[0] === aOnly[0] && swapped[1] === aOnly[1])
    )
      continue;
    const correct = text(axis, shift),
      wrong = [
        text(other, aOnly),
        text(axis, shift, true),
        text(other, shift, true),
      ];
    const p = choice(
      r,
      "Which sequence maps every vertex of pentagon $ABCDE$ to its primed partner in $A'B'C'D'E'$ on the grid? Each small grid square is 1 unit on each axis.",
      correct,
      wrong,
      [
        `Reflect over the $${axis}$-axis. Vertex $A(${original[0]!.join(",")})$ becomes $(${reflect(original[0]!, axis).join(",")})$.`,
        `Its final location is $A'(${image[0]!.join(",")})$, so the remaining shift is ${shiftWords(shift)}.`,
        `Applying those same two steps to every vertex gives ${named(image, ["A′", "B′", "C′", "D′", "E′"])}.`,
        `Check more than one vertex: reflecting over the $${other}$-axis and then translating ${shiftWords(aOnly)} also sends $A$ to $A'$, but not $B$ to $B'$.`,
        "The order matters: when the translation comes first, the reflection reverses its component across the mirror.",
      ],
      `Begin at $A(${original[0]!.join(",")})$. Try reflecting $A$ across an axis, then count the shifts needed to reach $A'$. Check $B$ the same way.`,
      coordinateFigure(original, image),
    );
    const feedback = [
      "This sequence sends $A$ to $A'$, but not the other vertices. Check a second vertex: the mirror must reverse the pentagon in the right direction.",
      "Translating first reverses one part of the shift when the reflection follows. Apply the steps in their stated order.",
      "Check the direction the pentagon is reversed. Then apply the steps in their stated order to a second vertex.",
    ];
    if (p.response.kind === "choice")
      p.choiceFeedback = Object.fromEntries(
        p.response.options
          .filter((o) => o.id !== p.answer)
          .map((o) => [o.id, feedback[wrong.indexOf(o.label)]!]),
      );
    return p;
  }
  throw new Error("Could not construct separated pentagons");
}

function nonoriginDilationCandidate(
  r: Random,
  [num, den]: Pt,
): ClauseSurface | null {
  // Both center coordinates are nonzero: dividing an image coordinate by an
  // original coordinate (measuring from the origin) never gives the factor.
  let center: Pt;
  do {
    center = [r(-12, 12), r(-12, 12)];
  } while (!center[0] || !center[1]);
  // Factors 7 and 9 put the image off a readable phone grid; at most 4 keeps
  // every grid square countable with the origin in view.
  const width = den * r(1, Math.floor(6 / den));
  // Comparable sides keep the small original readable at the larger factors.
  const heights = Array.from(
    { length: Math.floor(6 / den) },
    (_, i) => (i + 1) * den,
  ).filter((h) => Math.max(h, width) <= 2 * Math.min(h, width));
  const height = pick(r, heights),
    sx = pick(r, [-1, 1]),
    sy = pick(r, [-1, 1]);
  const offset = den;
  const offsets: Pt[] = [
    [offset, offset],
    [offset + width, offset],
    [offset + width, offset + height],
    [offset, offset + height],
  ].map(([x, y]) => [sx * x!, sy * y!]);
  const original = offsets.map((p) => add(center, p));
  const image = offsets.map(([x, y]): Pt =>
    add(center, [(num * x) / den, (num * y) / den]),
  );
  // Subtracting a length from its image (instead of dividing) must not give
  // the factor either: reject |kL - L| = k for every distance and side.
  if (
    [offset, offset + width, offset + height, width, height].some(
      (length) => Math.abs(num - den) * length === num,
    )
  )
    return null;
  const answer = den === 1 ? String(num) : `${num}/${den}`;
  const distance = Math.abs(offsets[0]![0]),
    imageDistance = (distance * num) / den;
  const figure = coordinateFigure(original, image, center);
  return {
    prompt: `Rectangle $A'B'C'D'$ is the image of rectangle $ABCD$ under a dilation centered at the plotted point $Z$. What is the scale factor from $ABCD$ to $A'B'C'D'$? ${figure.kind === "scene" ? figure.scene.note : ""}`,
    response: { kind: "number", label: "Scale factor" },
    answer,
    figure,
    hint: `${figure.kind === "scene" ? figure.scene.note : ""} Start at $Z(${center.join(",")})$. Compare its horizontal distances to $A$ and $A'$.`,
    explanation: [
      `The center is $Z(${center.join(",")})$. Point $A$ has horizontal distance $${distance}$ from $Z$; $A'$ has horizontal distance $${imageDistance}$.`,
      `Divide image distance by original distance: $${imageDistance}\\div ${distance}=${answer}$. Subtract the center's coordinate before comparing coordinates.`,
      `Check a second vertex: the horizontal distances from $Z$ to $B$ and $B'$ are $${offset + width}$ and $${((offset + width) * num) / den}$. Their ratio is also $${answer}$.`,
      `The matching side lengths are $AB=${width}$ and $A'B'=${(width * num) / den}$, so their ratio confirms the scale factor $${answer}$.`,
      "Use a ratio, not a difference. Reversing original and image gives the reciprocal factor.",
    ],
  };
}

export function nonoriginDilation(r: Random): ClauseSurface {
  // The factor is drawn once, so the readability retries keep every factor
  // equally likely.
  const factor = pick(r, [
    [1, 4],
    [1, 2],
    [3, 2],
    [2, 1],
    [3, 1],
    [4, 1],
  ] as Pt[]);
  for (let attempt = 0; attempt < 500; attempt++) {
    const candidate = nonoriginDilationCandidate(r, factor);
    if (!candidate) continue;
    if (candidate.figure?.kind !== "scene")
      throw new Error("Missing dilation grid");
    const g = candidate.figure.scene.elements[0] as Graph;
    // At most 30 units across keeps one-unit squares countable on a phone.
    if (Math.max(g.x[1] - g.x[0], g.y[1] - g.y[0]) > 30) continue;
    // Reserve 98 of a compact 288 px stage for margins and tick labels.
    // This geometry-only bound keeps selection independent of renderer changes.
    const scale = 190 / Math.max(g.x[1] - g.x[0], g.y[1] - g.y[0]);
    const points = g.points!;
    if (
      points.some((a, i) =>
        points.slice(i + 1).some((b) => {
          const distance = Math.hypot(a.x - b.x, a.y - b.y);
          return distance > 0 && distance * scale < 10;
        }),
      )
    )
      continue;
    return candidate;
  }
  throw new Error("Could not construct readable rectangle images");
}

export function parameterCoordinateAngles(r: Random): ClauseSurface {
  const center: Pt = [r(-12, 12), r(-12, 12)];
  const a = r(2, 12),
    quarter = r(0, 3);
  const directions = [turn([0, 1], quarter), turn([1, 0], quarter)];
  const ends = directions.map(([x, y]) => add(center, [a * x, a * y]));
  const symbolic = ends.map(
    ([x, y], i) =>
      `$${["D", "E"][i]}(${affine(x, directions[i]![0])},${affine(y, directions[i]![1])})$`,
  );
  const explanation = [
    `Subtract the coordinates of $A$ from those of $B$ and $C$. The two legs have length $${a}$ and meet at a right angle.`,
    `The legs from $A$ to $D$ and $E$ each have length $${a}+u$. They also meet at a right angle.`,
    "Equal legs give equal opposite angles. Each triangle's two acute angles therefore measure 45°.",
    "The acute angles add to 90°, so the requested angle is $(90-t)^\\circ$. Changing a length does not add degrees to an angle.",
  ];
  const p = choice(
    r,
    `Triangles $ABC$ and $ADE$ have coordinates ${named([center, ...ends], ["A", "B", "C"])}, ${symbolic.join(" and ")}, where $u>0$. If $\\angle ABC=t^\\circ$, which expression gives $\\angle AED$?`,
    "$(90-t)^\\circ$",
    ["$(90-(t-u))^\\circ$", "$(90-(t+u))^\\circ$", "$(90+u)^\\circ$"],
    explanation,
    `Subtract $A${`(${center.join(",")})`}$ from $B${`(${ends[0]!.join(",")})`}$ to find one leg's length. Compare the perpendicular leg.`,
  );
  if (p.response.kind === "choice")
    p.choiceFeedback = Object.fromEntries(
      p.response.options
        .filter((o) => o.id !== p.answer)
        .map((o) => [
          o.id,
          o.label.includes("(t-u)")
            ? "Adding $u$ changes a length, not an angle. Compare the two equal perpendicular legs."
            : o.label.includes("(t+u)")
              ? "Subtracting $u$ from an angle mixes length and angle measures. The legs grow together."
              : "The requested angle is acute. The expression $90+u$ is greater than 90 because $u$ is positive.",
        ]),
    );
  return p;
}

/** A right triangle with unequal legs, dilated from its right angle by a factor
 * that depends on u. Either acute angle of the image is asked, and both
 * questions offer the same four expressions. */
export function dilatedTriangleAngles(r: Random): ClauseSurface {
  const center: Pt = [r(-9, 9), r(-9, 9)];
  const [p, q] = pick(r, [
      [1, 2],
      [2, 1],
      [1, 3],
      [3, 1],
      [2, 3],
      [3, 2],
      [3, 4],
      [4, 3],
    ] as Pt[]),
    part = r(2, 4),
    quarter = r(0, 3),
    legs = [p * part, q * part];
  const directions = [turn([0, 1], quarter), turn([1, 0], quarter)];
  const ends = directions.map(([x, y], i) =>
    add(center, [legs[i]! * x, legs[i]! * y]),
  );
  const symbolic = ends.map(([x, y], i) => {
    const step = [p, q][i]!;
    return `$${["D", "E"][i]}(${affine(x, step * directions[i]![0])},${affine(y, step * directions[i]![1])})$`;
  });
  const same = r(0, 1) === 0;
  const asked = same ? "ADE" : "AED";
  const image = (leg: number, step: number) => `${leg}+${times(step)}u`;
  /** Image leg over leg, then reduced when the leg has a common factor. */
  const growth = (leg: number, step: number) =>
    `\\frac{${image(leg, step)}}{${leg}}${step === 1 ? "" : `=\\frac{${part}+u}{${part}}`}`;
  const labels = {
    kept: "$t^\\circ$",
    other: "$(90-t)^\\circ$",
    keptPlus: "$(t+u)^\\circ$",
    otherPlus: "$(90-(t+u))^\\circ$",
  };
  const correct = same ? labels.kept : labels.other;
  const surface = choice(
    r,
    `Triangles $ABC$ and $ADE$ have coordinates ${named([center, ...ends], ["A", "B", "C"])}, ${symbolic.join(" and ")}, where $u>0$. If $\\angle ABC=t^\\circ$, which expression gives $\\angle ${asked}$?`,
    correct,
    Object.values(labels).filter((label) => label !== correct),
    [
      `Subtract the coordinates of $A$ to find the legs: $AB=${legs[0]}$ and $AC=${legs[1]}$, at a right angle. In the same directions, $AD=${image(legs[0]!, p)}$ and $AE=${image(legs[1]!, q)}$.`,
      `Compare the matching legs: $\\frac{AD}{AB}=${growth(legs[0]!, p)}$ and $\\frac{AE}{AC}=${growth(legs[1]!, q)}$. The ratios are equal.`,
      "Both legs are multiplied by one number, so triangle $ADE$ is a dilation of triangle $ABC$ with center $A$. A dilation keeps every angle: $D$ matches $B$, and $E$ matches $C$.",
      same
        ? "So $\\angle ADE=\\angle ABC=t^\\circ$. The number $u$ changes lengths, not angles."
        : "So $\\angle ADE=t^\\circ$. The two acute angles of a right triangle add to $90^\\circ$, so $\\angle AED=(90-t)^\\circ$. The number $u$ changes lengths, not angles.",
    ],
    `Compare $AD$ with $AB$, which is ${legs[0]} units long, and $AE$ with $AC$, which is ${legs[1]} units long. Is each leg multiplied by the same number?`,
  );
  if (surface.response.kind === "choice") {
    const why: Record<string, string> = {
      [labels.kept]:
        "This is the angle at $D$, which matches $B$. The question asks for the other acute angle.",
      [labels.other]:
        "This is the angle at $E$, which matches $C$. The question asks for the angle that matches $B$.",
      [labels.keptPlus]:
        "Adding to the lengths does not add degrees to an angle. Both legs are multiplied by one number, so the angles stay the same.",
      [labels.otherPlus]:
        "The number $u$ is part of a length. It cannot be added to an angle, and a dilation keeps every angle.",
    };
    surface.choiceFeedback = Object.fromEntries(
      surface.response.options
        .filter((o) => o.id !== surface.answer)
        .map((o) => [o.id, why[o.label]!]),
    );
  }
  return surface;
}

export const transformationGapExtensions: Record<string, ClauseExtension> = {
  "dilation-measure": {
    axisId: "task",
    variants: ["parameter-coordinate-angles"],
    capability: "single-choice-v1",
    // 4: unequal legs, either acute angle, and a tenth of the draws.
    since: 3,
    wording: 1,
    revised: { since: 4, weights: [9, 1] },
    build: (r) =>
      wordingSince(4) ? dilatedTriangleAngles(r) : parameterCoordinateAngles(r),
  },
  "transformation-image": {
    axisId: "task",
    variants: ["compose-all-vertices", "ungridded-reflection"],
    capability: "structured-work-v1",
    // Version 4 only typesets the coordinate labels. These tasks arrived at 3.
    since: 3,
    build: (r, task) =>
      task === "ungridded-reflection"
        ? ungriddedReflection(r)
        : composeCoordinates(r),
  },
  "mcas-rotational-symmetry": {
    axisId: "task",
    variants: ["drawn-outline"],
    capability: "figure-choice-v1",
    build: drawnSymmetry,
  },
  "transformation-sequence-mapping": {
    axisId: "task",
    variants: ["graphed-pentagon"],
    capability: "single-choice-v1",
    build: pentagonSequence,
  },
  "dilation-scale-factor": {
    axisId: "task",
    variants: ["nonorigin-rectangle"],
    capability: undefined,
    build: nonoriginDilation,
  },
};
