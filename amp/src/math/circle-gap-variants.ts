import { term as grouped } from "./agreement";
import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import {
  chooseAxes,
  defineAxis,
  wordingSince,
  type AxisRevision,
} from "./variation/axes";
import { forcingLegacySurfaces } from "./number-domain-axes";
import {
  choice,
  finish,
  fraction,
  pick,
  rng,
  shuffled,
  type Item,
  type Rng,
} from "./number-geometry-clause-kit";
import { around, circleDiagram, graph, scene } from "./scene/author";
import type { Point } from "./scene/spec";

export const circleCoordinateTasks = [
  "translated-equation",
  "possible-coordinate",
  "translated-resized-equation",
  "symbolic-center-radius",
  "expanded-radical-radius",
  "axis-tangency-equation",
  "concentric-radius-squared",
] as const;
export type CircleCoordinateTask = (typeof circleCoordinateTasks)[number];

/** A separate task axis preserves the earlier clause axis and its hash stream.
 * `since` is that axis and the stored problem id. `wording` counts later
 * catalog revisions, which keep that id. Absent means none. `revised` gives
 * the draw weights of the legacy surface and each task from a later version
 * on, and names the tasks that version `added`. */
export const circleGapEntries: Record<
  string,
  {
    since: number;
    tasks: readonly string[];
    wording?: number;
    revised?: AxisRevision & { added: readonly string[] };
  }
> = {
  // 4: "1 unit", not "1 units". 5: the whole equation from center and point.
  "circle-equation": {
    since: 3,
    tasks: [...circleCoordinateTasks, "center-point-equation"],
    wording: 2,
    revised: {
      since: 5,
      added: ["center-point-equation"],
      weights: [7, 1, 1, 1, 1, 1, 1, 1, 2],
    },
  },
  // 3: a positive term prints bare.
  "coordinate-distance-exact": {
    since: 2,
    tasks: ["compare-to-circle"],
    wording: 1,
  },
  "circle-segment-lengths": {
    since: 2,
    tasks: ["point-membership"],
    wording: 1,
  },
  // 4: fewer arc readings, none of which repeats the printed number, and the
  // right inscribed angle whose chord is a diameter.
  "circle-angles": {
    since: 3,
    tasks: ["arc-to-central", "right-angle-diameter"],
    wording: 1,
    revised: {
      since: 4,
      added: ["right-angle-diameter"],
      weights: [17, 1, 2],
    },
  },
  "mcas-circle-radius-distance": { since: 2, tasks: ["identify-segment"] },
};

export function withCircleGapMetadata(
  meta: TemplateMetadata,
): TemplateMetadata {
  const e = circleGapEntries[meta.id];
  if (!e) return meta;
  return {
    ...meta,
    version: e.since + (e.wording ?? 0),
    reprintsFrom: meta.reprintsFrom ?? meta.version,
    ...(!meta.requiredResponseCapability
      ? { hasNumericVariants: true as const }
      : {}),
    requiredResponseCapabilities: [
      ...new Set([
        ...(meta.requiredResponseCapabilities ?? []),
        ...(meta.requiredResponseCapability
          ? [meta.requiredResponseCapability]
          : []),
        "single-choice-v1" as const,
      ]),
    ],
  };
}

/** Older extensions gate at their original revision, not the new catalog revision. */
export function beforeCircleGapMetadata(
  meta: TemplateMetadata,
): TemplateMetadata {
  const e = circleGapEntries[meta.id];
  return e ? { ...meta, version: e.since - 1 } : meta;
}

export const circleNumber = (n: number): string =>
  n
    .toLocaleString("en-US", { maximumFractionDigits: 8 })
    .replaceAll(",", "{,}");
const m = (s: string) =>
  /^-?[\d{,}]+(?:\.\d+)?$/.test(s) ? s.replaceAll("{,}", ",") : `$${s}$`;
const difference = (v: string, c: number | string): string =>
  typeof c === "string"
    ? `${v}-${c}`
    : c === 0
      ? v
      : `${v}${c < 0 ? "+" : "-"}${circleNumber(Math.abs(c))}`;
/** A zero center coordinate prints as x^2, never (x)^2. */
const square = (v: string, c: number): string =>
  c === 0 ? `${v}^2` : `(${difference(v, c)})^2`;
export type CircleModel = { h: number; k: number; R: number };
export const circleEquation = (
  c: CircleModel,
  rhs: number | string = c.R,
): string =>
  `${square("x", c.h)}+${square("y", c.k)}=${typeof rhs === "number" ? circleNumber(rhs) : rhs}`;
const sameCircle = (a: CircleModel, b: CircleModel) =>
  a.h === b.h && a.k === b.k && a.R === b.R;
export function circleRoot(R: number): string {
  if (Number.isInteger(Math.sqrt(R) * 4)) return circleNumber(Math.sqrt(R));
  // Every squared radius has denominator dividing four. Simplify the exact root.
  let n = R * 4,
    outside = 1;
  for (let f = 2; f * f <= n; f++)
    while (n % (f * f) === 0) {
      n /= f * f;
      outside *= f;
    }
  if (n === 1) return circleNumber(outside / 2);
  const top = `${outside === 1 ? "" : outside}\\sqrt{${circleNumber(n)}}`;
  return outside % 2 === 0
    ? `${outside === 2 ? "" : outside / 2}\\sqrt{${circleNumber(n)}}`
    : `\\frac{${top}}{2}`;
}
const centerText = (c: CircleModel) =>
  `(${circleNumber(c.h)},${circleNumber(c.k)})`;
const squaredReading = (c: CircleModel) =>
  `In $${circleEquation(c)}$, the center is $${centerText(c)}$ and the radius squared is ${circleNumber(c.R).replaceAll("{,}", ",")}.`;
const circleModel = (r: Rng): CircleModel => {
  const d = pick(r, [1, 2]);
  return {
    h: r(-60, 60) / 2,
    k: r(-60, 60) / 2,
    R: r(0, 1) ? r(1, 30) ** 2 : r(2, 900) / d ** 2,
  };
};
type WrongCircle = { circle: CircleModel; feedback: string };
function equations(r: Rng, correct: CircleModel, wrong: WrongCircle[]) {
  const distinct = wrong.filter(
    (w, i) =>
      w.circle.R > 0 &&
      !sameCircle(w.circle, correct) &&
      !wrong.slice(0, i).some((p) => sameCircle(p.circle, w.circle)),
  );
  if (distinct.length < 3) return null;
  return choice(
    r,
    m(circleEquation(correct)),
    distinct.map((w) => ({
      label: m(circleEquation(w.circle)),
      feedback: w.feedback,
    })),
  );
}

export type CircleCoordinateFixture = CircleModel & {
  u?: number;
  v?: number;
  scale?: number;
  parameterAxis?: "x" | "y";
  axis?: "x" | "y";
  possibleX?: number;
  expandedMoved?: boolean;
};
/** The same exact model supplies all displayed quantities and the private key. */
export function circleCoordinateItem(
  r: Rng,
  task: CircleCoordinateTask,
  fixed?: CircleCoordinateFixture,
): Item {
  for (let attempt = 0; attempt < 200; attempt++) {
    const c = fixed ?? circleModel(r),
      { h, k, R } = c;
    const read = squaredReading(c);
    if (
      task === "translated-equation" ||
      task === "translated-resized-equation"
    ) {
      const shift = (pick(r, [-1, 1]) * r(1, 60)) / 2;
      const horizontal = r(0, 1) === 0;
      const u = fixed?.u ?? (horizontal ? shift : 0),
        v = fixed?.v ?? (horizontal ? 0 : shift);
      const s =
        task === "translated-equation"
          ? 1
          : (fixed?.scale ?? pick(r, [0.5, 1.5, 2, 3, 4, 5]));
      // Keep the drawn circle legible when the coordinate grid includes zero.
      if (
        task === "translated-resized-equation" &&
        Math.sqrt(R) < Math.max(Math.abs(h), Math.abs(k)) / 2
      )
        continue;
      const target = { h: h + u, k: k + v, R: R * s * s };
      const options = equations(
        r,
        target,
        task === "translated-equation"
          ? [
              {
                circle: { h: h - u, k: k - v, R },
                feedback:
                  "Add the stated shift to the center, with its direction, before writing the coordinate differences.",
              },
              {
                circle: { h: h + v, k: k + u, R },
                feedback:
                  "A horizontal shift changes the first coordinate; a vertical shift changes the second.",
              },
              {
                circle: c,
                feedback:
                  "A nonzero translation moves the center. The old center cannot describe the translated circle.",
              },
            ]
          : [
              {
                circle: { ...target, R: R * s },
                feedback:
                  "The right side is the radius squared. Square the radius multiplier too.",
              },
              {
                circle: { h: (h + u) * s, k: (k + v) * s, R: target.R },
                feedback:
                  "Resizing about the circle's own center keeps that center fixed.",
              },
              {
                circle: { h: h - u, k: k - v, R: target.R },
                feedback:
                  "The center moves in the stated direction. Subtract its new coordinates inside the squares.",
              },
              {
                circle: { ...c, R: target.R },
                feedback:
                  "Resizing does not undo the translation. Use the translated center.",
              },
            ],
      );
      if (!options) continue;
      const steps = (n: number, direction: string) =>
        `${circleNumber(Math.abs(n))} ${wordingSince(4) && Math.abs(n) === 1 ? "unit" : "units"} ${direction}`;
      const moves = [
        u ? steps(u, u < 0 ? "left" : "right") : "",
        v ? steps(v, v < 0 ? "down" : "up") : "",
      ]
        .filter(Boolean)
        .join(" and ");
      const radius = Math.sqrt(R),
        pad = Math.max(1, radius / 5);
      const low = Math.floor(Math.min(-1, h - radius - pad, k - radius - pad));
      const high = Math.ceil(Math.max(1, h + radius + pad, k + radius + pad));
      const tick = [1, 2, 5, 10, 20].find((x) => (high - low) / x <= 12)!;
      return {
        prompt: `A circle has equation $${circleEquation(c)}$. Translate it ${moves}.${s === 1 ? "" : ` Then multiply its radius by ${s}, keeping its translated center fixed.`} Which equation describes the resulting circle?`,
        ...options,
        ...(task === "translated-resized-equation"
          ? {
              figure: {
                kind: "scene" as const,
                scene: graph({
                  x: [low, high],
                  y: [low, high],
                  grid: [tick, tick],
                  tick: [tick, tick],
                })
                  .circle([h, k], radius, { showCenter: true })
                  .scene({ width: 360, maxHeight: 320 }),
              },
            }
          : {}),
        hint: `Read the center from $${circleEquation(c)}$. Apply the ${moves} shift to that center first.`,
        explanation: [
          read,
          `Moving ${moves} takes the center from $${centerText(c)}$ to $${centerText(target)}$.`,
          ...(s === 1
            ? ["A translation leaves the radius unchanged."]
            : [
                `The radius multiplier is ${s}, so the squared radius becomes $${s}^2\\cdot ${circleNumber(R)}=${circleNumber(target.R)}$.`,
              ]),
          `Subtract the new center coordinates: $${circleEquation(target)}$.`,
        ],
      };
    }
    if (task === "possible-coordinate") {
      const radius = Math.sqrt(R);
      const x =
        fixed?.possibleX ??
        (Number.isInteger(radius * 2) && r(0, 2) === 0
          ? h + pick(r, [-1, 1]) * radius
          : h + r(-Math.floor(radius * 2), Math.floor(radius * 2)) / 2);
      const candidates = [
        [
          h - R,
          "The right side is the radius squared, not the radius. Take its square root before finding horizontal extremes.",
        ],
        [
          h + R,
          "Use the radius, not its square, as the largest horizontal distance from the center.",
        ],
        [
          k - Math.floor(radius),
          "Horizontal bounds use the center's first coordinate, not its second.",
        ],
        [
          k + Math.floor(radius),
          "Use the horizontal center coordinate when finding possible horizontal coordinates.",
        ],
        [
          -Math.floor(radius),
          "A bound measured from zero ignores the circle's horizontal center.",
        ],
        [
          Math.floor(radius),
          "Account for the center's horizontal offset before testing a coordinate.",
        ],
      ] as const;
      const wrong = candidates.filter(
        ([q], i) =>
          (q - h) ** 2 > R && !candidates.slice(0, i).some(([p]) => p === q),
      );
      if (wrong.length < 3) continue;
      return {
        prompt: `A circle has equation $${circleEquation(c)}$. Which value could be the $x$-coordinate of a point on this circle?`,
        ...choice(
          r,
          m(circleNumber(x)),
          wrong.map(([q, feedback]) => ({
            label: m(circleNumber(q)),
            feedback,
          })),
        ),
        hint: `In $${circleEquation(c)}$, the squared vertical difference cannot be negative. Bound the squared horizontal difference first.`,
        explanation: [
          read,
          `A possible horizontal coordinate must satisfy $${square("x", h)}\\le ${circleNumber(R)}$.`,
          `For $x=${x}$, the squared horizontal difference is ${circleNumber((x - h) ** 2).replaceAll("{,}", ",")}, at most ${circleNumber(R).replaceAll("{,}", ",")}.`,
          `The remaining squared vertical difference is $${circleNumber(R)}-${circleNumber((x - h) ** 2)}=${circleNumber(R - (x - h) ** 2)}$, so at least one point on the circle has this horizontal coordinate.`,
        ],
      };
    }
    if (task === "symbolic-center-radius") {
      const axis = fixed?.parameterAxis ?? pick(r, ["x", "y"] as const);
      const a = axis === "x" ? k : h,
        radius = fixed ? Math.sqrt(R) : r(2, 30);
      if (a === 0 || radius === 1 || !Number.isInteger(radius)) continue;
      const cx = axis === "x" ? "t" : circleNumber(a),
        cy = axis === "y" ? "t" : circleNumber(a);
      const eq = `(${difference("x", axis === "x" ? "t" : a)})^2+(${difference("y", axis === "y" ? "t" : a)})^2=${radius ** 2}`;
      const statement = (x: string, y: string, r: number) =>
        `Center $(${x},${y})$ and radius ${r}`;
      return {
        prompt: `A circle has equation $${eq}$, where $t$ is real. Which statement gives its center and radius for every real value of $t$?`,
        ...choice(r, statement(cx, cy, radius), [
          {
            label: statement(
              axis === "x" ? "t" : circleNumber(-a),
              axis === "y" ? "t" : circleNumber(-a),
              radius,
            ),
            feedback:
              "The center coordinate has the opposite sign from the constant added inside its square.",
          },
          {
            label: statement(cy, cx, radius),
            feedback:
              "Read the horizontal coordinate from the square containing $x$, then the vertical coordinate from the square containing $y$.",
          },
          {
            label: statement(cx, cy, radius ** 2),
            feedback:
              "The right side is the square of the radius. Take its positive square root.",
          },
        ]),
        hint: `Compare $${eq}$ with $(x-h)^2+(y-k)^2=r^2$. Match the square containing $t$ with its coordinate.`,
        explanation: [
          `The center makes both coordinate differences zero, so its coordinates are $(${cx},${cy})$.`,
          `The radius is the positive square root of ${radius ** 2}: $\\sqrt{${radius ** 2}}=${radius}$.`,
          "The parameter can be any real number; it changes one center coordinate without changing the radius.",
        ],
      };
    }
    if (task === "expanded-radical-radius") {
      if (Number.isInteger(Math.sqrt(R)) || h === 0 || k === 0) continue;
      const F = h * h + k * k - R;
      const term = (n: number, v = "") =>
        n === 0
          ? ""
          : `${n < 0 ? "-" : "+"}${v && Math.abs(n) === 1 ? "" : circleNumber(Math.abs(n))}${v}`;
      const moved = fixed?.expandedMoved ?? r(0, 1) === 0;
      const eq = moved
        ? `x^2${term(-2 * h, "x")}+y^2=${circleNumber(-F)}${term(2 * k, "y")}`
        : `x^2+y^2${term(-2 * h, "x")}${term(-2 * k, "y")}${term(F)}=0`;
      const candidates = [
        {
          square: -F,
          feedback:
            "Moving the constant alone does not complete either square. Add both missing squares.",
        },
        {
          square: -F + h * h,
          feedback:
            "Complete the square for both coordinates, not just the horizontal coordinate.",
        },
        {
          square: -F + k * k,
          feedback:
            "Complete the square for both coordinates, not just the vertical coordinate.",
        },
        {
          square: R * R,
          feedback:
            "The completed right side is the radius squared. Take its square root to find the radius.",
        },
      ].filter(
        (w, i, all) =>
          w.square > 0 &&
          w.square !== R &&
          !all.slice(0, i).some((v) => v.square === w.square),
      );
      if (candidates.length < 3) continue;
      return {
        prompt: `The equation $${eq}$ describes a circle. What is its exact radius?`,
        ...choice(
          r,
          m(circleRoot(R)),
          candidates.map((w) => ({
            label: m(circleRoot(w.square)),
            feedback: w.feedback,
          })),
        ),
        hint: `Collect the coordinate terms. Half of the $x$-coefficient ${-2 * h} is ${-h}; its square completes the $x$ part.`,
        explanation: [
          `Bring the linear terms together: $x^2${term(-2 * h, "x")}+y^2${term(-2 * k, "y")}=${circleNumber(-F)}$.`,
          `Add both missing squares, ${circleNumber(h * h).replaceAll("{,}", ",")} and ${circleNumber(k * k).replaceAll("{,}", ",")}, to both sides.`,
          `This gives $${circleEquation(c)}$. The right side is the radius squared.`,
          `The radius is $${circleRoot(R)}$. Keep this exact value instead of rounding.`,
        ],
      };
    }
    if (task === "axis-tangency-equation") {
      const axis = fixed?.axis ?? pick(r, ["x", "y"] as const);
      // `across` is the center coordinate measured away from the named axis.
      const across = axis === "y" ? h : k,
        along = axis === "y" ? k : h,
        distance = Math.abs(across);
      if (
        distance === 0 ||
        distance === 1 ||
        distance > 12 ||
        along === 0 ||
        Math.abs(along) === distance
      )
        continue;
      // As in released items, every option has the same radius; the centers differ.
      const R2 = distance ** 2;
      const at = (a: number, b: number): CircleModel =>
        axis === "y" ? { h: a, k: b, R: R2 } : { h: b, k: a, R: R2 };
      const target = at(across, along);
      const options = equations(r, target, [
        {
          circle: at(along, across),
          feedback: `The distance to the $${axis}$-axis comes from the center's $${axis === "y" ? "x" : "y"}$-coordinate, not its other coordinate.`,
        },
        {
          circle: at(0, along),
          feedback:
            "A circle centered on the axis crosses that axis twice; it is not tangent to it.",
        },
        {
          circle: at(Math.sign(across) * R2, along),
          feedback:
            "The right side is the radius squared. Compare the center's distance with its square root.",
        },
      ]);
      if (!options) continue;
      return {
        prompt: `Which equation describes a circle that meets the $${axis}$-axis at exactly one point?`,
        ...options,
        hint: `Each right side is ${circleNumber(R2).replaceAll("{,}", ",")}, the radius squared. Take its square root, then find each center's distance to the $${axis}$-axis.`,
        explanation: [
          "An axis touches a circle once when its distance from the center equals the radius.",
          `Every option has radius $\\sqrt{${circleNumber(R2)}}=${circleNumber(distance)}$.`,
          `The center $${centerText(target)}$ is ${circleNumber(distance).replaceAll("{,}", ",")} units from the $${axis}$-axis, so $${circleEquation(target)}$ touches it once. A center closer to the axis gives two crossings; a farther one gives none.`,
        ],
      };
    }
    const s = fixed?.scale ?? pick(r, [0.5, 1.5, 2, 3, 4, 5]);
    return {
      prompt: `A circle has equation $${circleEquation(c)}$. A second circle has the same center and ${s} times the radius. Its equation is $${circleEquation(c, "b")}$. What is the value of $b$?`,
      response: { kind: "number", label: "Constant" },
      answer: fraction(R * s * s * 16, 16),
      hint: `The right side ${circleNumber(R).replaceAll("{,}", ",")} is a squared radius. Square the radius multiplier ${s} before applying it.`,
      explanation: [
        read,
        `The new radius is ${s} times as large, so its square is ${s ** 2} times as large.`,
        `Thus $b=${s}^2\\cdot ${circleNumber(R)}=${circleNumber(s * s * R)}$. The center stays fixed.`,
      ],
    };
  }
  throw new Error(`Cannot construct distinct circle choices for ${task}`);
}

const pair = (p: Point) => `(${circleNumber(p[0])},${circleNumber(p[1])})`;
export function pointCircleItem(
  r: Rng,
  fixed?: { C: Point; R: Point; P: Point },
): Item {
  const wanted = pick(r, ["inside", "on", "outside"] as const);
  for (let attempt = 0; attempt < 500; attempt++) {
    const C: Point = fixed?.C ?? [r(-12, 12), r(-12, 12)];
    const u = r(-12, 12),
      v = r(-12, 12);
    const R: Point = fixed?.R ?? [C[0] + u, C[1] + v];
    const radius2 = (R[0] - C[0]) ** 2 + (R[1] - C[1]) ** 2;
    if (!radius2) continue;
    const P: Point =
      fixed?.P ??
      (wanted === "on"
        ? [C[0] - (R[1] - C[1]), C[1] + (R[0] - C[0])]
        : [r(-25, 25), r(-25, 25)]);
    if (P.some((n) => Math.abs(n) > 25)) continue;
    const distance2 = (P[0] - C[0]) ** 2 + (P[1] - C[1]) ** 2;
    const location =
      distance2 < radius2 ? "inside" : distance2 === radius2 ? "on" : "outside";
    if (!fixed && location !== wanted) continue;
    const relation =
      location === "inside" ? "<" : location === "on" ? "=" : ">";
    const statement = (where: string, sign: string) =>
      `$P$ lies ${where} the circle because $CP${sign}CR$.`;
    return {
      prompt: `A circle has center $C${pair(C)}$ and passes through $R${pair(R)}$. Point $P$ is at $${pair(P)}$. Which statement correctly locates $P$ and compares its distance from the center with the radius?`,
      ...choice(r, statement(location, relation), [
        {
          label: statement(
            location === "inside" ? "outside" : "inside",
            relation,
          ),
          feedback:
            "A shorter center-to-point distance means inside, an equal distance means on, and a longer distance means outside.",
        },
        {
          label: statement(
            location === "on" ? "outside" : "on",
            location === "on" ? ">" : "=",
          ),
          feedback:
            "Compute both distances from the center before asserting equality or a greater distance.",
        },
        {
          // The location and comparison agree with each other but not with the givens.
          label:
            location === "inside"
              ? statement("outside", ">")
              : statement("inside", "<"),
          feedback:
            "Compare $CP^2$ with $CR^2$. The smaller squared distance belongs to the shorter distance.",
        },
      ]),
      hint: `Use the center $C${pair(C)}$ and the point $R${pair(R)}$ to find the radius squared: square both coordinate differences and add.`,
      explanation: [
        `The radius is $CR$, since $R$ lies on the circle. Its square is $CR^2=(${wordingSince(3) ? `${R[0]}-${grouped(C[0])}` : `${R[0]}-(${C[0]})`})^2+(${wordingSince(3) ? `${R[1]}-${grouped(C[1])}` : `${R[1]}-(${C[1]})`})^2=${radius2}$.`,
        `For the test point, $CP^2=(${wordingSince(3) ? `${P[0]}-${grouped(C[0])}` : `${P[0]}-(${C[0]})`})^2+(${wordingSince(3) ? `${P[1]}-${grouped(C[1])}` : `${P[1]}-(${C[1]})`})^2=${circleNumber(distance2)}$.`,
        `Because $${circleNumber(distance2)}${relation}${radius2}$ and distances are nonnegative, $CP${relation}CR$. Therefore $P$ lies ${location} the circle.`,
      ],
    };
  }
  throw new Error("Cannot construct point-circle classification");
}

export function tangentPointItem(
  r: Rng,
  fixed?: { C: Point; T: Point; t: number },
): Item {
  for (let attempt = 0; attempt < 100; attempt++) {
    const C: Point = fixed?.C ?? [r(-20, 20), r(-20, 20)];
    const axis = r(0, 9);
    const T: Point = fixed?.T ?? [
      C[0] + (axis === 0 ? 0 : pick(r, [-1, 1]) * r(1, 12)),
      C[1] + (axis === 1 ? 0 : pick(r, [-1, 1]) * r(1, 12)),
    ];
    const u = T[0] - C[0],
      v = T[1] - C[1];
    if (!u && !v) continue;
    const t = fixed?.t ?? pick(r, [-2, -1, 0.5, 1, 2]);
    const Q: Point = [T[0] + t * v, T[1] - t * u];
    const candidates: { point: Point; feedback: string }[] = [
      {
        point: [T[0] + t * u, T[1] + t * v],
        feedback:
          "Moving along the radius does not follow its perpendicular tangent.",
      },
      {
        point: [T[0] + t * v, T[1] + t * u],
        feedback:
          "A perpendicular direction swaps the radius components and reverses one sign. Swapping alone is insufficient.",
      },
      {
        point: [C[0] + t * v, C[1] - t * u],
        feedback:
          "The perpendicular line must pass through the tangent point, not through the center.",
      },
      {
        point: [Q[0] + u, Q[1] + v],
        feedback:
          "This point lies on a parallel line displaced along the radius. A correct direction alone does not locate the tangent.",
      },
    ];
    const wrong = candidates.filter(
      ({ point: p }, i) =>
        u * (p[0] - T[0]) + v * (p[1] - T[1]) !== 0 &&
        !candidates
          .slice(0, i)
          .some(({ point: q }) => p[0] === q[0] && p[1] === q[1]),
    );
    if (wrong.length < 3) continue;
    return {
      prompt: `A circle has center $C${pair(C)}$. A line is tangent to the circle at $T${pair(T)}$. Which other point lies on this tangent line?`,
      ...choice(
        r,
        m(pair(Q)),
        wrong.map(({ point, feedback }) => ({
          label: m(pair(point)),
          feedback,
        })),
      ),
      hint: `Subtract $C${pair(C)}$ from $T${pair(T)}$ to find the radius's horizontal and vertical changes. The tangent is perpendicular to that radius.`,
      explanation: [
        `The radius from $C$ to $T$ changes horizontally by $${wordingSince(3) ? `${T[0]}-${grouped(C[0])}` : `${T[0]}-(${C[0]})`}=${u}$ and vertically by $${wordingSince(3) ? `${T[1]}-${grouped(C[1])}` : `${T[1]}-(${C[1]})`}=${v}$.`,
        `For a perpendicular displacement, the products of corresponding changes add to zero. The tangent through $T$ therefore satisfies $${wordingSince(3) ? `${grouped(u)}(x-${grouped(T[0])})+${grouped(v)}(y-${grouped(T[1])})` : `(${u})(x-(${T[0]}))+(${v})(y-(${T[1]}))`}=0$.`,
        `For $Q${pair(Q)}$, this sum is $${wordingSince(3) ? `${grouped(u)}(${Q[0]}-${grouped(T[0])})+${grouped(v)}(${Q[1]}-${grouped(T[1])})` : `(${u})(${Q[0]}-(${T[0]}))+(${v})(${Q[1]}-(${T[1]}))`}=0$. The other points give nonzero sums.`,
        "This condition also works when a radius is horizontal or vertical.",
      ],
    };
  }
  throw new Error("Cannot construct distinct tangent points");
}

export function arcCentralItem(
  r: Rng,
  fixed: {
    theta?: number;
    arcGiven: "minor" | "major";
    format: "number" | "choice";
    rotation?: number;
  },
): Item {
  let theta = fixed.theta ?? r(20, 350) / 2;
  // At 120 degrees two misconception transforms collide (or become correct).
  while (fixed.format === "choice" && theta === 120) theta = r(20, 350) / 2;
  const major = fixed.arcGiven === "major",
    given = major ? 360 - theta : theta;
  const rotation = fixed.rotation ?? r(0, 359);
  const [A, B, D] = shuffled(r, ["A", "B", "D", "F", "G"]).slice(0, 3) as [
    string,
    string,
    string,
  ];
  const arc = major ? `${A}${D}${B}` : `${A}${B}`;
  const wrong = major
    ? [
        {
          value: given / 2,
          feedback:
            "Halving an arc finds an inscribed angle, whose vertex is on the circle. This vertex is at the center.",
        },
        {
          value: given,
          feedback:
            "The major arc goes the long way around. The requested angle is less than a half turn.",
        },
        {
          value: theta / 2,
          feedback:
            "After finding the minor arc, use its full measure for the central angle. Do not halve it.",
        },
      ]
    : [
        {
          value: given / 2,
          feedback:
            "A central angle equals its intercepted arc. Halving applies to an inscribed angle.",
        },
        {
          value: given * 2,
          feedback:
            "The given measure is an arc, not an inscribed angle. Do not double it.",
        },
        {
          value: 360 - given,
          feedback:
            "The smaller central angle intercepts the minor arc, not the remaining major arc.",
        },
      ];
  return {
    prompt: `In circle $O$, the marked ${fixed.arcGiven} arc $${arc}$ measures ${given}°. What is the measure, in degrees, of the nonreflex central angle $${A}O${B}$ (the angle less than 180°)?`,
    ...(fixed.format === "choice"
      ? choice(
          r,
          `${theta}°`,
          wrong.map((w) => ({ label: `${w.value}°`, feedback: w.feedback })),
        )
      : {
          response: { kind: "number" as const, label: "Degrees" },
          answer: String(theta),
        }),
    figure: {
      kind: "scene",
      scene: circleDiagram({
        id: "circle",
        center: true,
        points: [
          { name: A, at: rotation },
          { name: B, at: rotation + theta },
          ...(major
            ? [{ name: D, at: (rotation + theta + (360 - theta) / 4) % 360 }]
            : []),
        ],
        segments: [
          { from: "O", to: A },
          { from: "O", to: B },
        ],
        arcs: [
          {
            from: major ? B : A,
            to: major ? A : B,
            label: `${given}°`,
            color: "accent",
          },
        ],
        angles: [{ at: "O", from: A, to: B, label: null, color: "gold" }],
      }).scene({ width: 360, maxHeight: 320 }),
    },
    hint: `The marked arc measures ${given}°. Decide whether it is the short arc or the long arc between $${A}$ and $${B}$ before using the central angle rule.`,
    explanation: [
      "A central angle has its vertex at the center. Its degree measure equals the measure of the arc it intercepts.",
      major
        ? `The marked major arc takes the long way around. A full turn is 360°, so the minor arc measures $360^\\circ-${given}^\\circ=${theta}^\\circ$.`
        : `The marked minor arc measures ${given}°, so the angle at the center intercepting it has that same measure.`,
      `The requested angle $${A}O${B}$ measures ${theta}°. Halving an arc would instead give an angle with its vertex on the circle.`,
    ],
  };
}

export function drawnRadiusItem(
  r: Rng,
  fixed?: {
    radius: number;
    rotation: number;
    interior: Point;
    names: [string, string, string, string, string];
  },
): Item {
  const radius = fixed?.radius ?? r(2, 8),
    rotation = fixed?.rotation ?? r(0, 359);
  const [A, B, C, D, E] =
    fixed?.names ??
    (shuffled(r, ["A", "B", "C", "D", "E"]) as [
      string,
      string,
      string,
      string,
      string,
    ]);
  const inside: Point = fixed?.interior ?? [
    -radius * pick(r, [0.3, 0.4, 0.5]),
    -radius * 0.2,
  ];
  // circleDiagram is a unit-radius component. Normalize private drawing coordinates;
  // the learner is not given a coordinate grid or a numerical length.
  const turn = (rotation * Math.PI) / 180;
  const e: Point = [
    (inside[0] * Math.cos(turn) - inside[1] * Math.sin(turn)) / radius,
    (inside[0] * Math.sin(turn) + inside[1] * Math.cos(turn)) / radius,
  ];
  return {
    prompt: `Point $O$ is the center of the circle. Points $${A}$, $${B}$, $${C}$ and $${D}$ lie on the circle; $${E}$ lies inside it. Which drawn segment is a radius?`,
    ...choice(r, m(`\\overline{O${A}}`), [
      {
        label: m(`\\overline{${B}${C}}`),
        feedback:
          "A radius starts at the center. This chord joins two points on the circle instead.",
      },
      {
        label: m(`\\overline{${C}${D}}`),
        feedback:
          "This diameter goes all the way across the circle. A radius goes from the center to one boundary point.",
      },
      {
        label: m(`\\overline{O${E}}`),
        feedback:
          "Starting at the center is not enough. A radius ends on the circle, not inside it.",
      },
    ]),
    figure: {
      kind: "scene",
      scene: scene(
        circleDiagram({
          id: "circle",
          center: true,
          points: [
            { name: A, at: rotation + 90 },
            { name: B, at: rotation + (Math.atan2(4, 3) * 180) / Math.PI },
            { name: C, at: rotation },
            { name: D, at: rotation + 180 },
          ],
          segments: [
            { from: "O", to: A },
            { from: B, to: C },
            { from: C, to: D },
          ],
        }),
        { type: "segment", id: "interior-segment", from: [0, 0], to: e },
        { type: "point", id: "interior-point", at: e },
        {
          type: "text",
          id: "interior-name",
          at: e,
          text: E,
          font: "math",
          place: around(8, 16),
          halo: true,
        },
      ).build({ width: 340, maxHeight: 320 }),
    },
    hint: `Start at the marked center $O$. For each drawn segment ending there, check whether its other endpoint lies on the circle or inside it at $${E}$.`,
    explanation: [
      "A radius is a segment joining the center to a point on the circle.",
      `Segment $O${A}$ starts at center $O$ and ends at $${A}$ on the circle, so it is a radius.`,
      `Segment $${B}${C}$ is a chord: both endpoints are on the circle. Segment $${C}${D}$ is a diameter: it joins opposite boundary points through the center.`,
      `Segment $O${E}$ ends inside the circle, so it does not extend a full radius.`,
    ],
  };
}

/** The whole equation of a circle from its center and one point on it. */
export function centerPointEquationItem(r: Rng): Item {
  for (let attempt = 0; attempt < 200; attempt++) {
    const h = r(-9, 9),
      k = r(-9, 9),
      dx = pick(r, [-1, 1]) * r(1, 9),
      dy = pick(r, [-1, 1]) * r(1, 9);
    if (!h && !k) continue;
    const P: Point = [h + dx, k + dy],
      R = dx * dx + dy * dy,
      sum = Math.abs(dx) + Math.abs(dy);
    const target = { h, k, R };
    const others: WrongCircle[] = [
      {
        circle: { h: P[0], k: P[1], R },
        feedback:
          "This circle is centered at $P$. The parentheses hold the coordinates of the center $C$.",
      },
      {
        circle: { h, k, R: sum * sum },
        feedback:
          "This adds the two changes before squaring. Square each change first, then add.",
      },
      {
        circle: { h, k, R: sum },
        feedback:
          "The right side is the radius squared: the sum of the squares of the two changes, not of the changes themselves.",
      },
    ];
    // The signs of the center are always tested.
    const options = equations(r, target, [
      {
        circle: { h: -h, k: -k, R },
        feedback:
          "The equation subtracts the center's coordinates, so each sign inside the parentheses is the opposite of the center's.",
      },
      ...shuffled(r, others).slice(0, 2),
    ]);
    if (!options) continue;
    const change = (from: number, to: number) =>
      `${to}-${grouped(from)}=${to - from}`;
    return {
      prompt: `A circle has center $C${pair([h, k])}$ and passes through $P${pair(P)}$. Which equation describes the circle?`,
      ...options,
      hint: `The radius is the distance from $C${pair([h, k])}$ to $P${pair(P)}$. Find the change in $x$ and the change in $y$ first.`,
      explanation: [
        "A circle with center $(h,k)$ and radius $r$ has equation $(x-h)^2+(y-k)^2=r^2$: every point on it is $r$ from the center.",
        `From $C$ to $P$, $x$ changes by $${change(h, P[0])}$ and $y$ changes by $${change(k, P[1])}$.`,
        `By the Pythagorean theorem, $r^2=${grouped(dx)}^2+${grouped(dy)}^2=${dx * dx}+${dy * dy}=${R}$. The equation uses $r^2$, so there is no square root to take.`,
        `Subtract the center's coordinates from $x$ and $y$: $${circleEquation(target)}$.`,
      ],
    };
  }
  throw new Error("Cannot construct distinct center-and-point equations");
}

/** The converse of the angle in a semicircle: a right inscribed angle opens
 * onto half the circle, so its chord is a diameter. */
export function rightAngleDiameterItem(r: Rng): Item {
  const [A, B, C] = shuffled(r, ["A", "B", "C", "D", "E", "F"]).slice(0, 3) as [
    string,
    string,
    string,
  ];
  // The angle at A, opposite chord BC. The angles at A and B total 90 degrees.
  const alpha = pick(
      r,
      Array.from({ length: 51 }, (_, i) => i + 20).filter((n) => n !== 45),
    ),
    beta = 90 - alpha;
  const marked = r(0, 1) === 0;
  const rotation = r(0, 23) * 15;
  const chord = (p: string, q: string) => `$\\overline{${p}${q}}$`;
  const angle = `$\\angle ${C}$`;
  const longerLeg = alpha > beta ? [B, C] : [A, C];
  return {
    prompt: `Triangle $${A}${B}${C}$ has all three vertices on a circle. ${marked ? `$\\angle ${C}=90^\\circ$.` : `$\\angle ${A}=${alpha}^\\circ$ and $\\angle ${B}=${beta}^\\circ$.`} Which statement about the circle is true, for the reason given?`,
    ...choice(
      r,
      `${chord(A, B)} is a diameter, because ${angle} is half of an arc of $180^\\circ$.`,
      [
        {
          label: `${chord(A, B)} is a diameter, because the longest side of a triangle inscribed in a circle is always a diameter.`,
          feedback: `Every triangle fits in a circle, and most have no side through its center. The size of ${angle} is what matters here.`,
        },
        {
          label: `${chord(A, B)} is not a diameter, because ${angle} opens onto an arc of $90^\\circ$.`,
          feedback:
            "An inscribed angle is half of its arc, not equal to it. Double the angle to get the arc.",
        },
        {
          label: `${chord(longerLeg[0]!, longerLeg[1]!)} is a diameter, because it is a side of ${angle}.`,
          feedback: `${chord(longerLeg[0]!, longerLeg[1]!)} is a leg of the right triangle. Look at the chord across from ${angle}.`,
        },
      ],
    ),
    figure: {
      kind: "scene",
      // No center is drawn: whether a side passes through it is the question.
      scene: circleDiagram({
        id: "circle",
        points: [
          { name: A, at: rotation },
          { name: B, at: rotation + 180 },
          { name: C, at: rotation + 180 + 2 * alpha },
        ],
        segments: [
          { from: A, to: B },
          { from: B, to: C },
          { from: C, to: A },
        ],
        angles: marked
          ? [{ at: C, from: A, to: B, mark: "right" }]
          : [
              { at: A, from: B, to: C, label: `${alpha}°` },
              { at: B, from: C, to: A, label: `${beta}°`, color: "accent" },
            ],
      }).scene({ width: 340, maxHeight: 320 }),
    },
    hint: marked
      ? `${angle} is an inscribed angle of $90^\\circ$. How large is the arc it opens onto?`
      : `Use $${alpha}^\\circ$ and $${beta}^\\circ$ to find ${angle} first. Then ask how large an arc it opens onto.`,
    explanation: [
      ...(marked
        ? []
        : [
            `The angles of a triangle add to $180^\\circ$, so ${angle} measures $180-${alpha}-${beta}=90^\\circ$.`,
          ]),
      `${angle} is an inscribed angle: its vertex is on the circle. An inscribed angle is half of the arc it opens onto.`,
      `So the arc across from ${angle}, from $${A}$ to $${B}$, measures $2\\times90=180^\\circ$. That is half of the circle.`,
      `A chord that cuts off half of the circle passes through the center, so ${chord(A, B)} is a diameter.`,
    ],
  };
}

export function circleGapProblem(
  meta: TemplateMetadata,
  seed: string,
  force?: string,
): GeneratedProblem | null {
  const e = circleGapEntries[meta.id];
  if (!e || forcingLegacySurfaces() || (force && !e.tasks.includes(force)))
    return null;
  const added = e.revised?.added ?? [];
  const task =
    force ??
    chooseAxes(meta.id, seed, {
      task: defineAxis("task", ["legacy", ...e.tasks], {
        legacy: "legacy",
        silentLegacy: true,
        since: e.since,
        weights: [
          e.tasks.length - added.length,
          ...e.tasks.map((t) => (added.includes(t) ? 0 : 1)),
        ],
        ...(e.revised ? { revised: e.revised } : {}),
        needs: Object.fromEntries(
          e.tasks.map((t) => [t, "scenes-v1" as const]),
        ),
      }),
    }).task;
  if (task === "legacy") return null;
  const r = rng(`${meta.id}:${task}`, seed);
  const arcAxes =
    task === "arc-to-central"
      ? chooseAxes(meta.id, seed, {
          // A marked minor arc prints the answer, so version 4 stops drawing it.
          "arc-given": defineAxis("arc-given", ["minor", "major"], {
            revised: { since: 4, weights: [0, 1] },
          }),
          "answer-format": defineAxis("answer-format", ["number", "choice"]),
        })
      : undefined;
  const item =
    task === "compare-to-circle"
      ? pointCircleItem(r)
      : task === "point-membership"
        ? tangentPointItem(r)
        : task === "identify-segment"
          ? drawnRadiusItem(r)
          : task === "right-angle-diameter"
            ? rightAngleDiameterItem(r)
            : task === "center-point-equation"
              ? centerPointEquationItem(r)
              : arcAxes
                ? arcCentralItem(r, {
                    arcGiven: arcAxes["arc-given"],
                    format: arcAxes["answer-format"],
                  })
                : circleCoordinateItem(r, task as CircleCoordinateTask);
  const problem = finish({ ...meta, version: e.since }, seed, task, item);
  return {
    ...problem,
    ...(task === "concentric-radius-squared"
      ? { entryPolicy: "sat-spr" as const }
      : {}),
    variant: { id: task, axes: { task, clause: task, ...arcAxes } },
  };
}
