import type { GeneratedProblem, TemplateMetadata } from "./contracts";
import { forcingLegacySurfaces } from "./number-domain-axes";
import { chooseAxes, defineAxis, type AxisRevision } from "./variation/axes";
import {
  choice,
  finish,
  fracTex,
  fraction,
  gcd,
  parts,
  pick,
  rng,
  shuffled,
  type Item,
  type Rng,
} from "./number-geometry-clause-kit";
import { around, circleDiagram, scene } from "./scene/author";
import type { Element, Point } from "./scene/spec";

/** Separate task streams leave all earlier generators and clause draws intact. */
export const congruenceArcEntries: Record<
  string,
  {
    since: number;
    task: string;
    capability: NonNullable<TemplateMetadata["requiredResponseCapability"]>;
    /** Draw weights for the legacy surfaces, then the task, from a later
     * catalog revision on. Stored tasks keep the ids of `since`. */
    revised?: AxisRevision;
  }
> = {
  "arc-length-coefficient": {
    since: 2,
    task: "diameter-ratio",
    capability: "single-choice-v1",
  },
  "compass-straightedge-reasoning": {
    since: 3,
    task: "identify-finished-polygon",
    capability: "single-choice-v1",
    // Inscribed polygons have a skill of their own; here they stay a sidelight.
    revised: { since: 4, weights: [19, 1] },
  },
  "parallelogram-property-consequences": {
    since: 2,
    task: "claims-and-transversal",
    capability: "multi-part-choice-v1",
  },
  "sector-area-coefficient": {
    since: 2,
    task: "remaining-sector-expression",
    capability: "single-choice-v1",
  },
  "similar-triangles-side": {
    since: 2,
    task: "consistent-length-set",
    capability: "single-choice-v1",
  },
  "triangle-congruence-criteria": {
    since: 2,
    task: "decide-after-aa",
    capability: "single-choice-v1",
  },
};

export function withCongruenceArcMetadata(
  meta: TemplateMetadata,
): TemplateMetadata {
  const entry = congruenceArcEntries[meta.id];
  if (!entry) return meta;
  return {
    ...meta,
    version: entry.revised?.since ?? entry.since,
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
        entry.capability,
      ]),
    ],
  };
}

export function beforeCongruenceArcMetadata(
  meta: TemplateMetadata,
): TemplateMetadata {
  const entry = congruenceArcEntries[meta.id];
  return entry ? { ...meta, version: entry.since - 1 } : meta;
}

export function congruenceInformationItem(
  r: Rng,
  fixed?: { alpha: number; beta: number; side: number },
): Item {
  const left = shuffled(r, ["J", "K", "L"]),
    right = shuffled(r, ["U", "V", "W"]);
  const alpha = fixed?.alpha ?? r(20, 75);
  const beta =
    fixed?.beta ??
    pick(
      r,
      Array.from({ length: 56 }, (_, i) => i + 20).filter((n) => n !== alpha),
    );
  const side = fixed?.side ?? r(0, 2);
  const first = left[side]! + left[(side + 1) % 3]!,
    second = right[side]! + right[(side + 1) % 3]!,
    // The one-triangle option names a different side, so the key is not
    // the only option that shares its segment with another.
    lone = left[(side + 1) % 3]! + left[(side + 2) % 3]!;
  return {
    prompt: `Triangles $${left.join("")}$ and $${right.join("")}$ pair vertices $${left[0]} \\leftrightarrow ${right[0]}$, $${left[1]} \\leftrightarrow ${right[1]}$, and $${left[2]} \\leftrightarrow ${right[2]}$. Angles $${left[0]}$ and $${right[0]}$ each measure ${alpha}°. Angles $${left[1]}$ and $${right[1]}$ each measure ${beta}°. Which measurements would decide whether triangle $${left.join("")}$ is congruent to triangle $${right.join("")}$?`,
    ...choice(r, `Measure both $${first}$ and $${second}$.`, [
      {
        label: `Measure angle $${left[2]}$.`,
        feedback: `The third angle is already fixed by ${alpha}° and ${beta}°. Angles do not compare the triangles' sizes.`,
      },
      {
        label: `Measure only $${lone}$.`,
        feedback:
          "One length in one triangle gives no length comparison with the other triangle.",
      },
      {
        label: "No more measurements are needed.",
        feedback:
          "Equal angle pairs fix the shape, but a larger or smaller triangle can have the same angles.",
      },
    ]),
    hint: `Use the ${alpha}° and ${beta}° angle pairs to decide what is fixed. Then consider what measurement compares the sizes of both triangles.`,
    explanation: [
      `The third angle in each triangle is $180^\\circ-${alpha}^\\circ-${beta}^\\circ=${180 - alpha - beta}^\\circ$. All matching angles are equal, so the triangles are similar: they have the same shape.`,
      `Compare corresponding sides $${first}$ and $${second}$. Similar triangles have one common side-length multiplier.`,
      "If these measured lengths are equal, that multiplier is 1 and the triangles are congruent, meaning equal in shape and size. Unequal lengths show that they are not congruent.",
      "Both possible outcomes answer whether the triangles are congruent. The measurements do not have to turn out equal to be sufficient information.",
    ],
  };
}

const polar = (radius: number, degrees: number): Point => [
  radius * Math.cos((degrees * Math.PI) / 180),
  radius * Math.sin((degrees * Math.PI) / 180),
];
const pointLabels = (names: string[], points: Point[]): Element[] =>
  names.map((text, i) => ({
    type: "text",
    id: `name-${text}`,
    at: points[i]!,
    text,
    font: "math",
    place: around(10, 18),
    halo: true,
  }));

export const unshadedAngles = [
  35, 50, 65, 80, 110, 140, 200, 230, 260, 305,
] as const;
export function remainingSectorItem(
  r: Rng,
  fixed?: {
    radius: number;
    alpha: number;
    diameter: boolean;
    rotation?: number;
  },
): Item {
  for (let attempt = 0; attempt < 100; attempt++) {
    const radius = fixed?.radius ?? r(5, 40) / 2,
      alpha = fixed?.alpha ?? pick(r, unshadedAngles);
    const diameter = fixed?.diameter ?? r(0, 1) === 1,
      rotation = fixed?.rotation ?? r(0, 23) * 15;
    const beta = 360 - alpha,
      twiceRadius = radius * 2;
    const coefficients = [
      [beta * twiceRadius ** 2, 1440],
      [alpha * twiceRadius ** 2, 1440],
      [beta * twiceRadius, 360],
      [alpha * twiceRadius, 360],
    ];
    if (
      radius === 2 ||
      alpha === 180 ||
      new Set(coefficients.map(([n, d]) => fraction(n!, d!))).size !== 4
    ) {
      if (fixed)
        throw new Error("Sector parameters collide under a wrong method");
      continue;
    }
    const [A, B] = shuffled(r, ["P", "Q"]) as [string, string];
    const term = (angle: number, circumference = false) =>
      `$\\frac{${angle}}{360}\\cdot ${circumference ? `2\\pi\\cdot ${radius}` : `\\pi\\cdot ${radius}^2`}$`;
    const labelPoint = polar(0.62, rotation + alpha / 2);
    return {
      prompt: `Circle $O$ has ${diameter ? `diameter ${2 * radius}` : `radius ${radius}`} centimeters. Its unshaded sector has central angle ${alpha}°. Which expression gives the shaded area in square centimeters?`,
      // Two angles by two formulas: every fraction and every formula appears
      // twice, so no option is the one the others vary from.
      ...choice(r, term(beta), [
        {
          label: term(alpha),
          feedback: `The ${alpha}° angle names the unshaded sector. Subtract it from a full turn before finding the shaded fraction.`,
        },
        {
          label: term(beta, true),
          feedback:
            "A fraction of the circumference gives a boundary length. For area, use the radius squared times $\\pi$.",
        },
        {
          label: term(alpha, true),
          feedback: `This is the arc length of the unshaded ${alpha}° sector. Use the shaded angle and the circle's area instead.`,
        },
      ]),
      figure: {
        kind: "scene",
        scene: scene(
          {
            type: "arc",
            id: "shaded-sector",
            center: [0, 0],
            r: 1,
            from: rotation + alpha,
            to: rotation + 360,
            fill: "accent-fill",
            stroke: "ink",
            width: 1,
          },
          circleDiagram({
            id: "sector-circle",
            center: true,
            points: [
              { name: A, at: rotation },
              { name: B, at: rotation + alpha },
            ],
            segments: [
              { from: "O", to: A },
              { from: "O", to: B },
            ],
          }),
          {
            type: "arc",
            id: "unshaded-angle",
            center: [0, 0],
            r: 0.36,
            from: rotation,
            to: rotation + alpha,
            stroke: "accent",
            width: 1.5,
          },
          {
            type: "text",
            id: "unshaded-angle-label",
            at: labelPoint,
            text: `${alpha}°`,
            font: "math",
            halo: true,
          },
        ).build({ width: 320, maxHeight: 320 }),
      },
      hint: `The ${alpha}° angle belongs to the unshaded region. Find the fraction of a full 360° turn that is shaded, then use the circle's area.`,
      explanation: [
        `The shaded angle is $360^\\circ-${alpha}^\\circ=${beta}^\\circ$. It occupies $\\frac{${beta}}{360}$ of the circle.`,
        diameter
          ? `Half the ${2 * radius}-centimeter diameter gives radius ${radius} centimeters. The whole circle has area $\\pi\\cdot ${radius}^2$ square centimeters.`
          : `The radius is ${radius} centimeters. The whole circle has area $\\pi\\cdot ${radius}^2$ square centimeters.`,
        `Multiply that area by the shaded fraction: ${term(beta)}. This is $${piMultiple(coefficients[0]![0]!, coefficients[0]![1]!)}$ square centimeters.`,
        "A sector is a portion of the circle between two radii and their arc. Its area has the same fraction of the circle as its central angle has of a full turn.",
      ],
    };
  }
  throw new Error("Could not construct distinct remaining-sector choices");
}

const grouped = (n: number) =>
  n
    .toLocaleString("en-US", { maximumFractionDigits: 8 })
    .replaceAll(",", "{,}");
const piMultiple = (n: number, d = 1): string => {
  const g = gcd(n, d);
  n /= g;
  d /= g;
  const top = `${n === 1 ? "" : grouped(n)}\\pi`;
  return d === 1 ? top : `\\frac{${top}}{${grouped(d)}}`;
};

/** Exact numerator/denominator pairs, including the three specified wrong methods. */
export function diameterArcCoefficients(
  radiusQuarters: number,
  part: number,
  other: number,
): [number, number][] {
  return [
    [radiusQuarters * part, 4 * (part + other)],
    [radiusQuarters * part, 2 * (part + other)],
    [radiusQuarters * other, 4 * (part + other)],
    [radiusQuarters * part, 4 * other],
  ];
}

export function diameterArcItem(r: Rng): Item {
  const circumference = r(0, 1) === 1;
  for (let attempt = 0; attempt < 500; attempt++) {
    const a = r(1, 9),
      b = r(1, 9);
    if (a === b || gcd(a, b) !== 1) continue;
    const askFirst = r(0, 1) === 0,
      part = askFirst ? a : b,
      other = askFirst ? b : a;
    // A whole-number circumference (as tests print it, up to 200π) is a
    // multiple of every denominator, so each choice is a whole multiple of π.
    // Radius givens use half units through 40 and keep fractional choices.
    const step = (2 * (a + b) * other) / gcd(a + b, other);
    if (circumference && step > 200) continue;
    const radiusQuarters = circumference
      ? 2 * step * r(Math.ceil(8 / step), Math.floor(200 / step))
      : 2 * r(4, 80);
    const radius = radiusQuarters / 4;
    const values = diameterArcCoefficients(radiusQuarters, part, other);
    if (new Set(values.map(([n, d]) => fraction(n, d))).size !== 4) continue;
    const denominators = values.map(([n, d]) => d / gcd(n, d));
    if (circumference && denominators.some((d) => d !== 1))
      throw new Error("Circumference arc choices must be whole multiples");
    // All choices use the same integer/fraction form; the key shares its denominator.
    if (
      denominators.some((d) => (d === 1) !== (denominators[0] === 1)) ||
      !denominators.slice(1).includes(denominators[0]!)
    )
      continue;
    const [A, B, C, D] = shuffled(r, ["J", "K", "L", "M"]) as [
      string,
      string,
      string,
      string,
    ];
    const rotation = r(0, 23) * 15,
      theta = (180 * a) / (a + b);
    const target = askFirst ? C + D : D + A,
      source = askFirst ? A + B : B + C;
    const given = circumference
      ? `circumference $${piMultiple(radiusQuarters, 2)}$ units`
      : `radius ${radius} units`;
    return {
      prompt: `Circle $O$ has ${given}. Segments $${A}${C}$ and $${B}${D}$ are diameters. The adjacent minor arc lengths satisfy $${A}${B}:${B}${C}=${a}:${b}$. What is the exact length, in units, of minor arc $${target}$?`,
      ...choice(
        r,
        `$${piMultiple(...values[0]!)}$`,
        values.slice(1).map(([n, d], i) => ({
          label: `$${piMultiple(n, d)}$`,
          feedback: [
            "The two adjacent arcs fill a semicircle. Splitting the full circumference doubles the requested length.",
            `Arc $${target}$ matches opposite arc $${source}$. Use its share of the ratio, not the other share.`,
            `The semicircle contains ${a + b} total ratio parts. Divide by that sum, not by the other ratio part.`,
          ][i]!,
        })),
      ),
      figure: {
        kind: "scene",
        scene: circleDiagram({
          id: "diameters",
          center: true,
          points: [
            { name: A, at: rotation },
            { name: B, at: rotation + theta },
            { name: C, at: rotation + 180 },
            { name: D, at: rotation + 180 + theta },
          ],
          segments: [
            { from: A, to: C },
            { from: B, to: D },
          ],
        }).scene({ width: 320, maxHeight: 320 }),
      },
      hint: `Arcs $${A}${B}$ and $${B}${C}$ share the ${a}:${b} ratio and together run from one end of diameter $${A}${C}$ to the other. Find their total length first.`,
      explanation: [
        `A diameter divides a circle into two semicircles. The two given adjacent arcs total $${piMultiple(radiusQuarters, 4)}$ units, half the circumference.`,
        `The ratio has $${a}+${b}=${a + b}$ equal parts. Arc $${source}$ gets ${part} of those parts, so its length is $\\frac{${part}}{${a + b}}\\times ${piMultiple(radiusQuarters, 4)}=${piMultiple(...values[0]!)}$.`,
        `The diameters form equal opposite angles at $O$. Equal central angles intercept equal arcs, so opposite arc $${target}$ has the same length.`,
      ],
    };
  }
  throw new Error("Could not construct distinct arc-ratio choices");
}

const compassOutlines = {
  hexagon: "A regular hexagon inscribed in the circle.",
  triangle: "An equilateral triangle inscribed in the circle.",
  square: "A square inscribed in the circle.",
  separate: "Six separate triangles inside the circle.",
  irregular: "An irregular hexagon inscribed in the circle.",
};

export function compassPolygonItem(
  r: Rng,
  fixed?: {
    radius: number;
    rotation: number;
    direction: number;
    join?: "neighbors" | "alternate";
  },
): Item {
  const radius = fixed?.radius ?? r(2, 12),
    rotation = fixed?.rotation ?? r(0, 23) * 15;
  const direction = fixed?.direction ?? pick(r, [-1, 1]);
  // Joining every second mark is the companion case: the outline then changes
  // with the joining order, so the key is read from the prompt, not memorized.
  const join: "neighbors" | "alternate" =
    fixed?.join ??
    (fixed
      ? "neighbors"
      : pick(r, ["neighbors", "neighbors", "alternate"] as const));
  const names = shuffled(r, ["A", "B", "C", "D", "E", "F"]);
  const degrees = names.map(
    (_, i) => (rotation + direction * i * 60 + 360) % 360,
  );
  const coords = degrees.map((d) => polar(1, d));
  const arcs: Element[] = coords.map((center, i) => {
    const target = coords[(i + 1) % 6]!;
    const bearing =
      (Math.atan2(target[1] - center[1], target[0] - center[0]) * 180) /
      Math.PI;
    // Most of each arc runs inside the circle; a short stub crosses it, so
    // the mark's name, placed outward, stays clear of the arc.
    const probe = polar(1, bearing + 10);
    const inward =
      Math.hypot(center[0] + probe[0], center[1] + probe[1]) < 1 ? 1 : -1;
    const ends = [bearing - inward * 3, bearing + inward * 24];
    return {
      type: "arc",
      id: `compass-${i}`,
      center,
      r: 1,
      from: Math.min(...ends),
      to: Math.max(...ends),
      stroke: "warm",
      dash: "dash",
      width: 1.5,
    };
  });
  const neighbors = join === "neighbors";
  const order = neighbors
    ? [...names, names[0]!]
    : [names[0]!, names[2]!, names[4]!, names[0]!];
  const others = [
    {
      label: compassOutlines.square,
      feedback: neighbors
        ? "The construction creates six equal boundary gaps, not the four needed for a square."
        : "Every second mark gives three vertices, not the four of a square.",
    },
    {
      label: compassOutlines.separate,
      feedback: neighbors
        ? "The requested segments join neighboring boundary marks. No segments from those marks to the center are added."
        : "Only the three chords between the chosen marks are drawn. They form one triangle.",
    },
    {
      label: compassOutlines.irregular,
      feedback: neighbors
        ? "Every compass step uses the same radius, so the resulting chords and central gaps are equal. The hexagon is regular."
        : "Only three marks are joined, so the outline has three sides, not six.",
    },
  ];
  return {
    prompt: `Circle $O$ has radius ${radius} units. Set a compass opening to ${radius} units and start at $${names[0]}$. Moving ${direction > 0 ? "counterclockwise" : "clockwise"}, center the compass at each new boundary mark and draw an arc to locate the next mark on the circle. Six steps return to the start. What single outline results when a straightedge connects ${neighbors ? "neighboring marks" : "every second mark"} in this order: $${order.join(", ")}$?`,
    // Both possible outlines are always offered, with two of the three others.
    ...choice(
      r,
      neighbors ? compassOutlines.hexagon : compassOutlines.triangle,
      [
        neighbors
          ? {
              label: compassOutlines.triangle,
              feedback:
                "A triangle joins every second mark. Joining all six neighbors gives six sides.",
            }
          : {
              label: compassOutlines.hexagon,
              feedback:
                "A hexagon joins all six neighboring marks. Joining every second mark skips three of them.",
            },
        ...shuffled(r, others).slice(0, 2),
      ],
    ),
    figure: {
      kind: "scene",
      scene: scene(
        circleDiagram({
          id: "construction-circle",
          center: true,
          points: names.map((name, i) => ({ name, at: degrees[i]! })),
        }),
        ...arcs,
      ).build({ width: 320, maxHeight: 320 }),
    },
    hint: neighbors
      ? `Each new chord spans the unchanged ${radius}-unit compass opening. Compare that length with the two radii from $O$ to its endpoints.`
      : `Neighboring marks are one ${radius}-unit compass opening apart. Find the central angle between $${order[0]}$ and $${order[1]}$, two steps apart.`,
    explanation: neighbors
      ? [
          `Each chord between neighbors and the two radii to its endpoints have length ${radius} units. These form an equilateral triangle, meaning all three sides are equal.`,
          "Each such triangle has three 60° angles. The radius turns 60° at each compass step; six steps fill 360°.",
          "Connecting neighboring marks makes six equal sides and six equal interior angles. That is a regular hexagon. It is inscribed because all its vertices lie on the circle.",
          "The compass arcs locate points. They are not edges of the final polygon, and the construction adds no center-to-vertex edges.",
        ]
      : [
          `Each ${radius}-unit compass step makes an equilateral triangle with two radii, so neighboring marks are 60° apart around $O$.`,
          `Marks $${order[0]}$, $${order[1]}$ and $${order[2]}$ are each two steps from the next, so they are 120° apart. Three 120° gaps fill 360°.`,
          "Equal central angles cut equal chords. The three chords are equal, so the outline is an equilateral triangle inscribed in the circle.",
          "The skipped marks are not vertices, and the compass arcs are not edges.",
        ],
  };
}

export function parallelogramPartsItem(
  r: Rng,
  fixed?: {
    L: number;
    l: number;
    theta: number;
    p: number;
    q: number;
    a: number;
    c: number;
  },
): Item {
  for (let attempt = 0; attempt < 500; attempt++) {
    const L = fixed?.L ?? r(8, 16),
      l = fixed?.l ?? r(2, 6),
      theta = fixed?.theta ?? r(25, 65);
    const p = fixed?.p ?? r(1, 12),
      q = fixed?.q ?? pick(r, [1, 2, 3, 4]);
    // Coefficients are multiples of x's denominator, so the angle labels have
    // whole-number offsets, as tests print them.
    const a =
        fixed?.a ?? q * r(Math.max(2, Math.ceil(3 / q)), Math.floor(60 / q)),
      c = fixed?.c ?? q * r(Math.ceil(2 / q), a / q - 1);
    const b = theta * q - a * p,
      d = theta * q - c * p;
    const values = [
      [p, q],
      [q, p],
      [180 * q - b - d, q * (a + c)],
      [d - b, q * (a + c)],
    ] as const;
    if (
      a === c ||
      Math.abs(b / q) > 90 ||
      Math.abs(d / q) > 90 ||
      new Set(values.map(([n, d]) => fraction(n, d))).size !== 4
    )
      continue;
    // Neither the key nor a distractor may be the lone integer/fraction form.
    const integers = values.filter(([n, d]) => n % d === 0).length;
    if (integers === 1 || integers === 3) continue;
    const P = polar(l, theta),
      Q: Point = [L, 0],
      S: Point = [0, 0],
      R: Point = [L - P[0], -P[1]],
      T: Point = [L / 2, 0];
    const distance = (u: Point, v: Point) =>
      Math.hypot(u[0] - v[0], u[1] - v[1]);
    if (
      // Part 1 is judged from the diagram, so the full diagonals must look
      // plainly unequal, not nearly a rectangle's.
      Math.min(distance(P, R), L) / Math.max(distance(P, R), L) > 0.8 ||
      Math.abs(distance(P, Q) - l) < 0.5 ||
      P[1] / L < 0.17
    )
      continue;
    const names = shuffled(r, ["E", "F", "G", "H"]),
      [pn, qn, rn, sn] = names;
    const rotation = r(0, 23) * 15,
      rot = (v: Point): Point => {
        const [co, si] = polar(1, rotation);
        return [v[0] * co - v[1] * si, v[0] * si + v[1] * co];
      };
    const offsetText = (n: number) =>
      n === 0 ? "" : `${n < 0 ? "-" : "+"}${fracTex(Math.abs(n), q)}`;
    const first = `${a}x${offsetText(b)}`,
      second = `${c}x${offsetText(d)}`;
    const points = [P, Q, R, S, T].map(rot);
    const sceneExpression = (coef: number, offset: number) =>
      `${coef}x${offset === 0 ? "" : `${offset < 0 ? "−" : "+"}${fraction(Math.abs(offset), q)}`}`;
    const anchorS = rot([L * 0.12, P[1] + 1.5]),
      anchorQ = rot([L * 0.88, -P[1] - 1.5]);
    const arcS = rot(polar(0.75, theta / 2)),
      shiftQ = polar(0.75, 180 + theta / 2);
    const arcQ = rot([L + shiftQ[0], shiftQ[1]]);
    const elements: Element[] = [
      {
        type: "polyline",
        id: "parallelogram",
        points: points.slice(0, 4),
        closed: true,
      },
      {
        type: "segment",
        id: "diagonal-pr",
        from: points[0]!,
        to: points[2]!,
        dash: "dash",
      },
      { type: "segment", id: "diagonal-sq", from: points[3]!, to: points[1]! },
      {
        type: "arc",
        id: "angle-s",
        center: points[3]!,
        r: 0.75,
        from: rotation,
        to: rotation + theta,
        stroke: "accent",
      },
      {
        type: "arc",
        id: "angle-q",
        center: points[1]!,
        r: 0.75,
        from: rotation + 180,
        to: rotation + 180 + theta,
        stroke: "accent",
      },
      {
        type: "segment",
        id: "leader-s",
        from: anchorS,
        to: arcS,
        stroke: "muted",
        width: 0.75,
      },
      {
        type: "segment",
        id: "leader-q",
        from: anchorQ,
        to: arcQ,
        stroke: "muted",
        width: 0.75,
      },
      {
        type: "text",
        id: "angle-s-label",
        at: anchorS,
        text: `(${sceneExpression(a, b)})°`,
        font: "math",
        halo: true,
      },
      {
        type: "text",
        id: "angle-q-label",
        at: anchorQ,
        text: `(${sceneExpression(c, d)})°`,
        font: "math",
        halo: true,
      },
      ...pointLabels([...names, "T"], points),
    ];
    return {
      prompt: `Nonrectangular parallelogram $${names.join("")}$ has diagonals meeting at $T$. The marked angles are $m\\angle ${pn}${sn}${qn}=(${first})^\\circ$ and $m\\angle ${rn}${qn}${sn}=(${second})^\\circ$. Answer both parts using the same diagram.`,
      ...parts(r, [
        {
          label: "Part 1: Which segment-congruence statement is false?",
          correct: `$\\overline{${pn}${rn}}\\cong\\overline{${sn}${qn}}$`,
          wrong: [
            `$\\overline{${pn}${qn}}\\cong\\overline{${sn}${rn}}$`,
            `$\\overline{${pn}T}\\cong\\overline{${rn}T}$`,
            `$\\overline{${pn}${sn}}\\cong\\overline{${qn}${rn}}$`,
          ],
        },
        {
          label: "Part 2: What is the value of $x$?",
          correct: `$x=${fracTex(p, q)}$`,
          wrong: values.slice(1).map(([n, d]) => `$x=${fracTex(n, d)}$`),
        },
      ]),
      figure: {
        kind: "scene",
        // Read aloud: the figure is drawn from primitives, so this title is
        // its whole spoken description. Givens only.
        scene: scene(...elements).build({
          title: `Parallelogram ${names.join("")} with diagonals ${pn}${rn} (dashed) and ${sn}${qn} meeting at T. Angle ${pn}${sn}${qn} is marked (${sceneExpression(a, b)})° and angle ${rn}${qn}${sn} is marked (${sceneExpression(c, d)})°`,
          width: 320,
          maxHeight: 320,
        }),
      },
      hint: `Start with Part 1: distinguish a whole diagonal from a diagonal half ending at $T$. For Part 2, locate the angle labeled $(${first})^\\circ$ and the opposite parallel side.`,
      explanation: [
        `Opposite sides of parallelogram $${names.join("")}$ have equal lengths. Its diagonals bisect each other, meaning each is cut into two equal halves at $T$.`,
        `The full diagonals $${pn}${rn}$ and $${sn}${qn}$ are unequal: equal diagonals in a parallelogram would make it a rectangle. Thus their congruence statement is false.`,
        `Sides $${sn}${pn}$ and $${qn}${rn}$ are parallel. Diagonal $${sn}${qn}$ crosses them, making the marked alternate interior angles equal. These angles are at $${sn}$ and $${qn}$, not at $T$.`,
        `Set $${first}=${second}$. Subtract the variable terms and constants to obtain ${a - c === 1 ? `$x=${fracTex(p, q)}$.` : `$${a - c}x=${fracTex(d - b, q)}$, so $x=${fracTex(p, q)}$.`}`,
        `Substitution gives ${theta}° for each marked angle. Using 180° as their sum, adding the coefficients, or taking the reciprocal does not solve the equal-angle equation.`,
      ],
    };
  }
  throw new Error("Could not construct distinct parallelogram choices");
}

export function similarLengthsItem(
  r: Rng,
  fixed?: { a: number; b: number; k: number; angle: number },
): Item {
  const a = fixed?.a ?? r(2, 20);
  const b =
    fixed?.b ??
    pick(
      r,
      Array.from({ length: 19 }, (_, i) => i + 2).filter(
        (n) => n !== a && n / a >= 1 / 3 && n / a <= 3,
      ),
    );
  const k = fixed?.k ?? pick(r, [1.5, 2, 2.5, 3, 4]);
  const angle = fixed?.angle ?? r(35, 100);
  const [A, B, C, D] = shuffled(r, ["A", "B", "C", "D"]) as [
    string,
    string,
    string,
    string,
  ];
  const rotation = r(0, 23) * 15,
    direction = pick(r, [-1, 1]);
  const points: Point[] = [
    [0, 0],
    polar(a, rotation),
    polar(b, rotation + direction * angle),
    polar(k * a, rotation),
    polar(k * b, rotation + direction * angle),
  ];
  const segments = [
    [0, 3],
    [0, 4],
    [1, 2],
    [3, 4],
  ].map(([i, j], n): Element => ({
    type: "segment",
    id: `edge-${n}`,
    from: points[i!]!,
    to: points[j!]!,
  }));
  const names = [`O${A}`, `O${B}`, `O${C}`, `O${D}`],
    order = shuffled(r, [0, 1, 2, 3]);
  const tuple = (values: number[]) =>
    order.map((i) => `$${names[i]}=${values[i]}$`).join(", ");
  // Wrong sets are not one-value edits of the key: the added amount is the
  // average growth, and the uneven set scales the other side by another
  // multiplier, so no outer length is shared by three of the four options.
  const k2 = pick(
    r,
    [1.5, 2, 2.5, 3, 4].filter((m) => m !== k),
  );
  let added = Math.round((k - 1) * (a + b)) / 2;
  const outers = (t: number) => [
    [k * a, k * b],
    [a + t, b + t],
    [k * a, k2 * b],
    [k * b, k * a],
  ];
  while (new Set(outers(added).map((o) => o.join())).size !== 4) added += 0.5;
  return {
    prompt: `Triangle $O${A}${B}$ is similar to triangle $O${C}${D}$, with $${A} \\leftrightarrow ${C}$ and $${B} \\leftrightarrow ${D}$. Point $${A}$ lies between $O$ and $${C}$; $${B}$ lies between $O$ and $${D}$. Which set of lengths, in units, fits both triangles?`,
    ...choice(r, tuple([a, b, k * a, k * b]), [
      {
        label: tuple([a, b, a + added, b + added]),
        feedback: `Adding ${added} to both inner lengths does not multiply them by the same number. Similar triangles need one multiplier.`,
      },
      {
        label: tuple([a, b, k * a, k2 * b]),
        feedback: `Here $O${C}$ is ${k} times $O${A}$, but $O${D}$ is ${k2} times $O${B}$. Both matching pairs must use the same multiplier.`,
      },
      {
        label: tuple([a, b, k * b, k * a]),
        feedback: `Follow the vertex pairs: $O${A}$ matches $O${C}$ and $O${B}$ matches $O${D}$. Do not swap the matching sides.`,
      },
    ]),
    figure: {
      kind: "scene",
      scene: scene(
        ...segments,
        ...pointLabels(["O", A, B, C, D], points),
      ).build({ width: 320, maxHeight: 300 }),
    },
    hint: `Find $O${A}$ and $O${C}$ in each proposed set. Compare their multiplier with the one from $O${B}$ to $O${D}$.`,
    explanation: [
      `Matching sides are $O${A}$ with $O${C}$ and $O${B}$ with $O${D}$. Similar triangles have the same multiplier between each matching pair.`,
      `For the consistent set, $\\frac{${k * a}}{${a}}=${k}$ and $\\frac{${k * b}}{${b}}=${k}$. Both outer lengths exceed their matching inner lengths.`,
      `Cross multiplication checks the equality exactly: $${k * a}\\times ${b}=${k * b}\\times ${a}=${grouped(k * a * b)}$.`,
      "Adding the same amount to both sides, using two different multipliers, or swapping the corresponding sides fails this equality.",
    ],
  };
}

export function congruenceArcProblem(
  meta: TemplateMetadata,
  seed: string,
  force?: string,
): GeneratedProblem | null {
  const entry = congruenceArcEntries[meta.id];
  if (!entry || forcingLegacySurfaces() || (force && force !== entry.task))
    return null;
  const task =
    force ??
    chooseAxes(meta.id, seed, {
      task: defineAxis("task", ["legacy", entry.task], {
        legacy: "legacy",
        silentLegacy: true,
        since: entry.since,
        weights: [1, 1],
        ...(entry.revised ? { revised: entry.revised } : {}),
        needs: { [entry.task]: "scenes-v1" },
      }),
    }).task;
  if (task === "legacy") return null;
  const r = rng(`${meta.id}:${task}`, seed);
  const item =
    task === "remaining-sector-expression"
      ? remainingSectorItem(r)
      : task === "diameter-ratio"
        ? diameterArcItem(r)
        : task === "identify-finished-polygon"
          ? compassPolygonItem(r)
          : task === "claims-and-transversal"
            ? parallelogramPartsItem(r)
            : task === "consistent-length-set"
              ? similarLengthsItem(r)
              : congruenceInformationItem(r);
  return {
    ...finish({ ...meta, version: entry.since }, seed, task, item),
    variant: { id: task, axes: { task, clause: task } },
  };
}
