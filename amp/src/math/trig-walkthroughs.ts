import { act, lessonStep } from "./scene/author";
import type { Scene, Element, Point } from "./scene/spec";

// Private worked illustrations. Equal units on both axes for geometry.
// The periodic plots use independent scales for time and height.
const tau = Math.PI * 2;
const origin: Point = [0, 0];
const clean = (x: number) => (Math.abs(x) < 1e-10 ? 0 : x);
const at = (angle: number, r = 1): Point => [
  clean(r * Math.cos(angle)),
  clean(r * Math.sin(angle)),
];
function axes(r: number): Element[] {
  return (
    [
      [[-r, 0], [r, 0], "x"],
      [[0, -r], [0, r], "y"],
    ] as [Point, Point, string][]
  ).flatMap(([from, to, text]): Element[] => [
    { type: "segment", from, to, stroke: "axis", arrow: "end" },
    {
      type: "text",
      text,
      at: to,
      offset: text === "x" ? [10, 0] : [0, -10],
      font: "math",
    },
  ]);
}

type Inverse = "arcsin" | "arccos" | "arctan";
export function circleReading(
  angle: number,
  options: { inverse?: Inverse; radius?: number; original?: number } = {},
): Scene {
  const { inverse, radius = 1, original } = options;
  const r = Math.abs(radius);
  const [x, y] = at(angle, radius);
  const elements: Element[] = [
    ...axes(1.24 * r),
    { type: "circle", id: "circle", center: origin, r, stroke: "axis" },
  ];
  const steps: NonNullable<Scene["steps"]> = [];
  if (inverse) {
    const upper = inverse === "arccos";
    const open = inverse === "arctan";
    elements.push({
      type: "arc",
      id: "range",
      center: origin,
      r,
      from: upper ? 0 : -90,
      to: upper ? 180 : 90,
      stroke: "warm",
      width: 4,
    });
    if (open)
      for (const s of [-1, 1])
        elements.push({
          type: "point",
          at: [0, s * r],
          color: "warm",
          shape: "open",
        });
    steps.push(
      lessonStep(
        upper
          ? "Arccos uses the upper semicircle."
          : open
            ? "Arctan uses the right semicircle without either endpoint."
            : "Arcsin uses the right semicircle, including both endpoints.",
        act.trace("range"),
      ),
    );
  }
  if (original !== undefined || radius < 0) {
    const start = at(original ?? angle, r);
    elements.push({
      type: "segment",
      from: origin,
      to: start,
      id: "first",
      dash: "dash",
      stroke: "warm",
      width: 3,
    });
    steps.push(
      lessonStep(
        radius < 0
          ? "The dashed ray points along the given angle."
          : "The dashed radius shows a possible starting point.",
        act.trace("first"),
      ),
    );
  }
  elements.push(
    {
      type: "segment",
      id: "radius",
      from: origin,
      to: [x, y],
      stroke: "accent",
      width: 3,
    },
    { type: "point", id: "end", at: [x, y], color: "accent", r: 5 },
  );
  steps.push(
    lessonStep(
      radius < 0
        ? "A negative radius sends the point the same distance in the opposite direction."
        : original !== undefined
          ? "Follow the symmetry to the final radius. A whole number of turns leaves the endpoint in place."
          : r === 1
            ? "Locate the endpoint one unit from the origin."
            : `Locate the endpoint ${r} units from the origin.`,
      act.trace("radius"),
      act.appear("end"),
    ),
  );
  if (x && y) {
    elements.push(
      {
        type: "segment",
        id: "run",
        from: [0, 0],
        to: [x, 0],
        width: 3,
        stroke: "warm",
      },
      {
        type: "segment",
        id: "rise",
        from: [x, 0],
        to: [x, y],
        width: 3,
        stroke: "warm",
        dash: "dash",
      },
    );
    steps.push(
      lessonStep(
        `Read the horizontal change ${x < 0 ? "left" : "right"} and the vertical change ${y < 0 ? "down" : "up"}.`,
        act.trace("run"),
        act.trace("rise"),
      ),
    );
  } else
    steps.push(
      lessonStep(
        x
          ? "On the horizontal axis the vertical coordinate is zero."
          : "On the vertical axis the horizontal coordinate is zero.",
        act.highlight("end"),
      ),
    );
  return {
    v: 1,
    title:
      r === 1
        ? "Coordinates on the unit circle"
        : "Radius and rectangular coordinates",
    width: 300,
    maxHeight: 256,
    elements,
    steps,
  };
}

export function solutionsOnCircle(angles: number[]): Scene {
  const elements: Element[] = [
    ...axes(1.25),
    { type: "circle", id: "circle", center: origin, r: 1, stroke: "axis" },
  ];
  angles.forEach((a, i) => {
    elements.push(
      {
        type: "segment",
        from: origin,
        to: at(a),
        id: "ray" + i,
        stroke: "accent",
        width: 2,
      },
      { type: "point", at: at(a), color: "warm", id: "hit" + i, r: 5 },
    );
  });
  return {
    v: 1,
    title: "Solution angles in one turn",
    width: 300,
    maxHeight: 256,
    elements,
    steps: [
      lessonStep(
        "Start on the positive horizontal axis. Stop before returning to the starting angle.",
        act.highlight("circle"),
      ),
      lessonStep(
        angles.length
          ? "Each marked endpoint represents one solution angle."
          : "No angle on this circle satisfies the equation.",
        ...angles.flatMap((_, i) => [
          act.trace("ray" + i),
          act.appear("hit" + i),
        ]),
      ),
    ],
  };
}

export function areaHeight(
  a: number,
  b: number,
  angle: number,
  other?: number,
): Scene {
  const elements: Element[] = [];
  const steps: NonNullable<Scene["steps"]> = [];
  [angle, ...(other ? [other] : [])].forEach((deg, i) => {
    const top = at((deg * Math.PI) / 180, b);
    const foot: Point = [top[0], 0];
    const color = i ? "warm" : "accent";
    elements.push(
      {
        id: "tri" + i,
        type: "polygon",
        points: [origin, [a, 0], top],
        stroke: color,
        width: 2,
        fill: i ? "warm-fill" : "accent-fill",
        opacity: 0.8,
      },
      {
        id: "height" + i,
        type: "segment",
        from: foot,
        to: top,
        stroke: i ? "accent" : "warm",
        width: 3,
        dash: "dash",
      },
    );
    if (foot[0] < 0 || foot[0] > a)
      elements.push({
        id: "extend" + i,
        type: "segment",
        from: [foot[0] < 0 ? 0 : a, 0],
        to: foot,
        stroke: "axis",
        dash: "dot",
      });
    steps.push(
      lessonStep(
        `Use the ${a}-unit base. The ${b}-unit side makes a ${deg}° angle with it.`,
        act.appear("tri" + i),
      ),
      lessonStep(
        `The perpendicular height is $${b}\\sin(${deg}^\\circ)$, even when its foot lies outside the base.`,
        act.trace("height" + i),
      ),
    );
  });
  elements.push({
    type: "text",
    at: [a / 2, 0],
    text: `Base = ${a}`,
    offset: [0, 15],
  });
  return {
    v: 1,
    title: other
      ? "Compare heights on a common base"
      : "The height is perpendicular to the base",
    width: 338,
    maxHeight: 246,
    elements,
    steps,
  };
}

export function wave(
  A: number,
  k: number,
  form: "cos" | "sin",
  start: string,
  end: string,
  timeFraction?: number,
  scale = true,
): Scene {
  const fn = form === "cos" ? Math.cos : Math.sin;
  const point = (f: number): Point => [
    4 * f,
    clean(Math.sign(A) * fn(f * tau)),
  ];
  const elements: Element[] = [];
  for (const y of [-1, 0, 1]) {
    elements.push({
      type: "segment",
      from: [0, y],
      to: [4, y],
      stroke: y ? "grid" : "axis",
      dash: "dash",
      id: y ? "bound" + (y + 1) : "mid",
    });
    if (scale)
      elements.push({
        type: "text",
        at: [0, y],
        align: [1, 0],
        offset: [-8, 0],
        text: String(k + Math.abs(A) * y),
      });
  }
  elements.push({
    type: "polyline",
    id: "wave",
    stroke: "accent",
    width: 3,
    points: Array.from({ length: 97 }, (_, i) => point(i / 96)),
  });
  for (let i = 0; i <= 4; i++)
    elements.push({
      type: "point",
      at: point(i / 4),
      color: "accent",
      r: 3,
      id: "quarter" + i,
    });
  for (const [i, label] of [start, end].entries())
    elements.push({
      type: "text",
      text: label,
      at: [4 * i, -1],
      offset: [0, 17],
      bold: true,
    });
  const steps = [
    lessonStep(
      scale
        ? `The midline is halfway between the extremes, at ${k}.`
        : "Follow one cycle of sine from its midline.",
      act.highlight("mid"),
    ),
    lessonStep(
      "The five points divide a full cycle into quarters.",
      act.trace("wave"),
      ...Array.from({ length: 5 }, (_, i) => act.appear("quarter" + i)),
    ),
  ];
  if (timeFraction !== undefined) {
    const p = point(timeFraction);
    elements.push(
      {
        type: "segment",
        id: "guide",
        from: [p[0], -1.18],
        to: p,
        dash: "dash",
        stroke: "warm",
        width: 2,
      },
      { type: "point", at: p, color: "warm", r: 5, id: "read" },
    );
    steps.push(
      lessonStep(
        "The marked point gives the height at the requested time.",
        act.trace("guide"),
        act.appear("read"),
      ),
    );
  }
  return {
    v: 1,
    title: "One complete cycle",
    elements,
    steps,
    width: 340,
    maxHeight: 222,
  };
}

/** The two signed changes and the displacement they produce. */
export function displacement(
  x: number,
  y: number,
  dx: number,
  dy: number,
): Scene {
  const start: Point = [x, y],
    elbow: Point = [x + dx, y],
    end: Point = [x + dx, y + dy];
  const elements: Element[] = [
    { type: "point", at: start, id: "start", color: "warm", r: 4 },
  ];
  if (dx)
    elements.push({
      type: "segment",
      id: "run",
      from: start,
      to: elbow,
      dash: "dash",
      stroke: "warm",
      width: 2,
    });
  if (dy)
    elements.push({
      type: "segment",
      id: "rise",
      from: elbow,
      to: end,
      dash: "dash",
      stroke: "warm",
      width: 2,
    });
  if (dx || dy)
    elements.push({
      type: "segment",
      id: "move",
      from: start,
      to: end,
      stroke: "accent",
      width: 3,
      arrow: "end",
    });
  for (const [p, sign] of [
    [start, -1],
    [end, 1],
  ] as const)
    elements.push({
      type: "text",
      text: `(${p[0]}, ${p[1]})`,
      at: p,
      offset: [0, (dy < 0 ? 1 : -1) * sign * 18],
    });
  return {
    v: 1,
    title: "Horizontal and vertical changes",
    width: 320,
    maxHeight: 228,
    elements,
    steps: [
      lessonStep(
        `Change $x$ by ${dx} and $y$ by ${dy}.`,
        ...(dx ? [act.trace("run")] : []),
        ...(dy ? [act.trace("rise")] : []),
      ),
      lessonStep(
        dx || dy
          ? "The arrow joins the starting point to the final point."
          : "A zero displacement ends where it began.",
        dx || dy ? act.trace("move") : act.highlight("start"),
      ),
    ],
  };
}

export function vectorPair(u: readonly number[], v: readonly number[]): Scene {
  const a: Point = [u[0], u[1]],
    b: Point = [v[0], v[1]];
  const span = Math.max(1, ...[...a, ...b].map(Math.abs));
  const elements = axes(1.25 * span);
  for (const [p, id, color] of [
    [a, "u", "accent"],
    [b, "v", "warm"],
  ] as const) {
    if (p[0] || p[1])
      elements.push({
        type: "segment",
        id,
        from: origin,
        to: p,
        arrow: "end",
        width: id === "u" ? 4 : 2.5,
        stroke: color,
      });
    else elements.push({ type: "point", id, at: origin, color, r: 5 });
  }
  const dot = a[0] * b[0] + a[1] * b[1];
  const zero = !(a[0] || a[1]) || !(b[0] || b[1]);
  return {
    v: 1,
    title: "Compare the two vectors at the origin",
    width: 300,
    maxHeight: 246,
    elements,
    steps: [
      lessonStep(
        `Start with $\\mathbf{u}=\\langle${a.join(",")}\\rangle$.`,
        act.appear("u"),
      ),
      lessonStep(
        `Add $\\mathbf{v}=\\langle${b.join(",")}\\rangle$ at the same starting point.`,
        act.appear("v"),
      ),
      lessonStep(
        zero
          ? "A zero vector has no direction. Its dot product with every vector is zero."
          : dot === 0
            ? "A right angle gives a zero dot product."
            : dot > 0
              ? "The angle is less than 90°, so the dot product is positive."
              : "The angle is greater than 90°, so the dot product is negative.",
        act.highlight("u"),
        act.highlight("v"),
      ),
    ],
  };
}

/** Draw a centered conic in true coordinates. a follows the chosen axis. */
export function conic(
  h: number,
  k: number,
  a: number,
  b: number,
  kind: "ellipse" | "hyperbola" | "parabola",
  vertical = false,
  showFoci = false,
): Scene {
  const here = (u: number, v: number): Point =>
    vertical ? [h + v, k + u] : [h + u, k + v];
  const elements: Element[] = [];
  const steps: NonNullable<Scene["steps"]> = [];
  const sign = kind === "hyperbola" ? 1 : -1;
  const c = Math.sqrt(Math.max(0, a * a + sign * b * b));
  const scale =
    kind === "parabola" ? Math.abs(a) : Math.max(a, b, showFoci ? c : 0);
  const center: Point = [h, k];
  for (const d of [0, 1])
    elements.push({
      type: "segment",
      stroke: "axis",
      dash: "dash",
      from: here(d ? 0 : -1.25 * scale, d ? -1.25 * scale : 0),
      to: here(d ? 0 : 1.25 * scale, d ? 1.25 * scale : 0),
    });
  const branches = kind === "hyperbola" ? [-1, 1] : [1];
  for (const dir of branches) {
    const points = Array.from({ length: 97 }, (_, i) => {
      const f = i / 96;
      if (kind === "ellipse")
        return here(a * Math.cos(f * tau), b * Math.sin(f * tau));
      if (kind === "parabola") {
        const v = (f * 2 - 1) * scale;
        return here((v * v) / a, v);
      }
      const t = 2 * f - 1;
      return here(dir * a * Math.cosh(t), b * Math.sinh(t));
    });
    elements.push({
      type: "polyline",
      id: "curve" + (dir + 1),
      points,
      stroke: "accent",
      width: 3,
    });
  }
  elements.push({
    type: "point",
    id: "center",
    at: center,
    color: "warm",
    r: 4,
  });
  const noun = kind === "parabola" ? "vertex" : "center";
  steps.push(
    lessonStep(
      `The dashed guides meet at the ${noun} $(${h},${k})$.`,
      act.highlight("center"),
    ),
    lessonStep(
      kind === "ellipse"
        ? a === b
          ? "All points are the same distance from the center."
          : "The two semiaxes have different lengths."
        : kind === "hyperbola"
          ? "The branches open in opposite directions."
          : "The curve opens along its axis of symmetry.",
      ...branches.map((d) => act.trace("curve" + (d + 1))),
    ),
  );
  if (showFoci) {
    for (const d of [-1, 1])
      elements.push({
        type: "point",
        at: here(d * c, 0),
        color: "warm",
        id: "focus" + (d + 1),
        r: 4,
      });
    steps.push(
      lessonStep(
        kind === "ellipse"
          ? "The foci lie between the two vertices on the major axis."
          : "Each focus lies beyond its vertex on the transverse axis.",
        act.appear("focus0"),
        act.appear("focus2"),
      ),
    );
    if (kind === "ellipse") {
      for (const d of [-1, 1])
        elements.push({
          type: "segment",
          stroke: "warm",
          width: 2,
          id: "distance" + (d + 1),
          from: here(d * c, 0),
          to: here(0, b),
        });
      steps.push(
        lessonStep(
          "The two distances from the marked foci to this point on the ellipse add to the major axis length.",
          act.trace("distance0"),
          act.trace("distance2"),
        ),
      );
    }
  }
  return {
    v: 1,
    title: "The curve and its symmetry",
    width: 312,
    maxHeight: 244,
    elements,
    steps,
  };
}

export function polarCurve(
  a: number,
  b: number,
  fn: "sin" | "cos",
  n = 1,
  line?: number,
): Scene {
  const span = line === undefined ? Math.abs(a) + Math.abs(b) : 1;
  const points: Point[] =
    line === undefined
      ? Array.from({ length: 337 }, (_, i) => {
          const theta = (tau * i) / 336;
          return at(theta, a + b * Math[fn](n * theta));
        })
      : [at(line, -1), at(line)];
  return {
    v: 1,
    title: "The polar graph",
    width: 312,
    maxHeight: 258,
    elements: [
      ...axes(span * 1.16),
      { type: "polyline", points, stroke: "accent", id: "curve", width: 2.5 },
      { type: "point", id: "pole", at: origin, color: "warm" },
    ],
    steps: [
      lessonStep(
        "Measure distance from the pole at the center.",
        act.highlight("pole"),
      ),
      lessonStep(
        line === undefined
          ? "Trace the graph as the angle increases. A negative radius places the point opposite the angle's ray."
          : "The angle stays fixed while positive and negative radii trace a line.",
        act.trace("curve"),
      ),
    ],
  };
}

export function coneCut(
  alpha: number,
  beta: number,
  vertex = false,
  example = false,
): Scene {
  const w = Math.tan((alpha * Math.PI) / 180);
  const angle = (beta * Math.PI) / 180;
  const dx = Math.sin(angle);
  const dy = Math.cos(angle);
  // Offset along the plane normal. A horizontal cut must clear the vertex
  // too. Keep both crossings with the side lines on the visible cone.
  const gap = beta === alpha ? dx + w * dy : Math.abs(dx - w * dy);
  const offset = vertex ? 0 : Math.min(0.32, 0.8 * gap);
  const end = (s: number): Point => {
    const t = Math.min(
      (1.13 * w + s * offset * dy) / dx,
      (1.13 - s * offset * dx) / dy,
    );
    return [-offset * dy + s * t * dx, offset * dx + s * t * dy];
  };
  const elements: Element[] = [
    {
      type: "segment",
      id: "axis",
      from: [0, -1.1],
      to: [0, 1.1],
      dash: "dash",
      stroke: "axis",
    },
  ];
  for (const s of [-1, 1])
    elements.push({
      type: "polygon",
      points: [[-w, s], [w, s], origin],
      stroke: "accent",
      fill: "accent-fill",
      width: 2,
    });
  elements.push(
    {
      type: "segment",
      from: end(-1),
      to: end(1),
      stroke: "warm",
      width: 3,
      id: "cut",
    },
    { type: "point", at: origin, r: 4, color: "ink" },
  );
  return {
    v: 1,
    title: "Side view of a plane cutting a double cone",
    width: 312,
    maxHeight: 232,
    elements,
    steps: [
      lessonStep(
        `${example ? "In this example the" : "The"} sides make a ${alpha}° angle with the dashed axis.`,
        act.highlight("axis"),
      ),
      lessonStep(
        `The plane appears edge-on at ${beta}° to the axis. It ${vertex ? "passes through" : "misses"} the vertex.`,
        act.trace("cut"),
      ),
    ],
  };
}

export function scaledVector(v: Point, c: number): Scene {
  const [x, y] = v.map(clean);
  const span =
    1.2 * Math.max(Math.abs(x), Math.abs(y)) * Math.max(1, Math.abs(c));
  return {
    v: 1,
    title: "Scaling a vector",
    width: 300,
    maxHeight: 238,
    elements: [
      ...axes(span),
      {
        type: "segment",
        from: origin,
        to: [x, y],
        stroke: "warm",
        width: 4,
        arrow: "end",
        id: "before",
      },
      {
        type: "segment",
        from: origin,
        to: [x * c, y * c],
        stroke: "accent",
        width: 2,
        arrow: "end",
        id: "after",
      },
    ],
    steps: [
      lessonStep(
        "Start with the given vector at the origin.",
        act.highlight("before"),
      ),
      lessonStep(
        `Scale the length by ${Math.abs(c)}. ${c < 0 ? "Reverse the direction." : "Keep the direction."}`,
        act.trace("after"),
      ),
    ],
  };
}

export function rightLeg(known: number, hyp: number, missing: number): Scene {
  const q = Math.min(known, missing) * 0.16;
  return {
    v: 1,
    title: "The hypotenuse faces the right angle",
    width: 326,
    maxHeight: 244,
    elements: [
      {
        type: "segment",
        id: "base",
        from: origin,
        to: [known, 0],
        stroke: "accent",
        width: 3,
      },
      {
        type: "segment",
        id: "unknown",
        from: origin,
        to: [0, missing],
        stroke: "accent",
        width: 3,
      },
      {
        type: "segment",
        id: "hyp",
        from: [known, 0],
        to: [0, missing],
        stroke: "warm",
        width: 3,
      },
      {
        type: "polyline",
        id: "square",
        points: [
          [q, 0],
          [q, q],
          [0, q],
        ],
        stroke: "ink",
      },
      {
        type: "text",
        at: [known / 2, 0],
        text: String(known),
        offset: [0, 16],
      },
      { type: "text", at: [0, missing / 2], text: "x", offset: [-14, 0] },
      {
        type: "text",
        at: [known / 2, missing / 2],
        text: String(hyp),
        offset: [12, -12],
        align: [-1, 1],
      },
    ],
    steps: [
      lessonStep(
        `The two legs meet at a right angle. The ${hyp} cm side is opposite that angle.`,
        act.highlight("square"),
        act.highlight("hyp"),
      ),
      lessonStep(
        `Subtract the square of the known leg. $x^2=${hyp}^2-${known}^2$.`,
        act.highlight("unknown"),
      ),
    ],
  };
}

export function complexMidpoint(
  a: number,
  b: number,
  c: number,
  d: number,
): Scene {
  const m: Point = [(a + c) / 2, (b + d) / 2];
  const scene = displacement(a, b, c - a, d - b);
  return {
    ...scene,
    title: "Halfway along a segment in the complex plane",
    elements: [
      {
        type: "segment",
        id: "join",
        from: [a, b],
        to: [c, d],
        width: 3,
        stroke: "accent",
      },
      { type: "point", at: [a, b], color: "accent" },
      { type: "point", at: [c, d], color: "accent" },
      ...scene.elements.filter((e) => e.type === "text"),
      { type: "point", id: "mid", at: m, r: 5, color: "warm" },
    ],
    steps: [
      lessonStep(
        "Each endpoint gives a real part and an imaginary part.",
        act.trace("join"),
      ),
      lessonStep(
        `At the midpoint each part is the average of the endpoint values. The coordinates are $(${m[0]},${m[1]})$.`,
        act.appear("mid"),
      ),
    ],
  };
}
export function complexCircle(h: number, k: number, r: number): Scene {
  return {
    v: 1,
    title: "A fixed distance from the center",
    width: 306,
    maxHeight: 250,
    elements: [
      {
        type: "circle",
        id: "circle",
        center: [h, k],
        r,
        stroke: "accent",
        width: 3,
      },
      { type: "point", id: "center", at: [h, k], color: "warm" },
      {
        type: "segment",
        id: "radius",
        from: [h, k],
        to: [h + r, k],
        width: 2,
        stroke: "warm",
      },
      { type: "text", at: [h + r / 2, k], offset: [0, -16], text: String(r) },
      { type: "text", at: [h, k], text: `(${h}, ${k})`, offset: [0, 17] },
    ],
    steps: [
      lessonStep(
        `Start at the point $(${h},${k})$ and move ${r} units.`,
        act.trace("radius"),
      ),
      lessonStep(
        "Every point on this circle is the same distance from the center.",
        act.trace("circle"),
      ),
    ],
  };
}
