import {
  sceneSchema,
  type Angle,
  type AreaModel,
  type Protractor,
  type Clock,
  type Element,
  type Fn,
  type FractionBar,
  type Graph,
  type LineSpec,
  type NumberLine,
  type PolyArea,
  type Term,
  type Point,
  type Scene,
  type RowBars,
  type Table,
  type Bars,
  type InkRole,
  type LineTable,
  type TenFrame,
  type Venn,
  type Tree,
  type Triangle,
  type CircleDiagram,
} from "./spec";
import type { Action, Step } from "./timeline";
import { treeWidth } from "./components/tree";

/**
 * Author API: chainable builders that produce plain scene data.
 *
 *   numberLine({ min: 0, max: 20 }).hop(8, 5).scene()
 *   areaModel(34, 6).scene()
 *   graph({ x: [-5, 5], y: [-5, 5] }).curve(f.poly(1, 0, -4), { features: ["vertex", "zeros"] }).scene()
 *
 * Builders never compute answers; derived values (a hop's landing, a region's
 * product) stay masked as "?" unless a lesson renders the scene revealed.
 */
type Built = { element(): Element };
type SceneOptions = {
  title?: string;
  note?: string;
  width?: number;
  maxHeight?: number;
  steps?: Step[];
};

/** Several elements in one scene, sharing one coordinate system. */
/** Candidate places for a label around its anchor (a point, the middle of
 * a side), for a text element's `place`: beside, above, below and at the
 * corners, at each distance in pixels in turn. The layout uses the first
 * that is clear of marks, strokes and other labels and grows the figure
 * least. */
export function around(
  ...distances: number[]
): [number, number, -1 | 0 | 1, -1 | 0 | 1][] {
  return distances.flatMap(
    (d) =>
      [
        [d, -d, -1, 1],
        [-d, -d, 1, 1],
        [d, d, -1, -1],
        [-d, d, 1, -1],
        [0, -d - 2, 0, 1],
        [0, d + 2, 0, -1],
        [d + 2, 0, -1, 0],
        [-d - 2, 0, 1, 0],
      ] as [number, number, -1 | 0 | 1, -1 | 0 | 1][],
  );
}

export function scene(...parts: (Element | Built)[]) {
  const elements = parts.map((p) =>
    "element" in p && typeof p.element === "function"
      ? p.element()
      : (p as Element),
  );
  return {
    build(options: SceneOptions = {}): Scene {
      return sceneSchema.parse({ v: 1, ...options, elements });
    },
  };
}

/**
 * Timeline actions. A target is an element id and, optionally, a part:
 * `"nl.hop.0"` is the first hop of the number line with id `nl` (its arc,
 * arrowhead and labels). Hints and lessons address the learner's own scene
 * the same way.
 */
export const act = {
  appear: (target: string, stagger = false): Action => ({
    do: "appear",
    target,
    ...(stagger ? { stagger } : {}),
  }),
  disappear: (target: string): Action => ({ do: "disappear", target }),
  trace: (target: string): Action => ({ do: "trace", target }),
  highlight: (target: string): Action => ({ do: "highlight", target }),
  fill: (
    target: string,
    fill: Extract<Action, { do: "fill" }>["fill"],
  ): Action => ({ do: "fill", target, fill }),
  move: (target: string, by: [number, number]): Action => ({
    do: "move",
    target,
    by,
  }),
  count: (target: string, from = 0): Action => ({ do: "count", target, from }),
};
/** One step: a caption (MathText; `{id}` inserts that label) and its actions. */
export const step = (caption: string, ...actions: Action[]): Step => ({
  caption,
  actions,
});
/** A step only lessons play: it reveals the result, so hints stop before it. */
export const lessonStep = (caption: string, ...actions: Action[]): Step => ({
  caption,
  actions,
  audience: "lesson",
});

abstract class Builder<T extends Element> implements Built {
  constructor(protected spec: T) {}
  id(id: string) {
    this.spec = { ...this.spec, id };
    return this;
  }
  element(): T {
    return structuredClone(this.spec);
  }
  /** This element alone, as a validated scene. */
  scene(options: SceneOptions = {}): Scene {
    return scene(this).build(options);
  }
}

class NumberLineBuilder extends Builder<NumberLine> {
  private last: number | undefined;
  mark(
    at: number,
    options: Omit<NonNullable<NumberLine["marks"]>[number], "at"> = {},
  ) {
    this.spec.marks = [
      ...(this.spec.marks ?? []),
      { at, label: true, ...options },
    ];
    return this;
  }
  /** A jump of `by` from `from`; its landing is masked unless `landing: "shown"`. */
  hop(
    from: number,
    by: number,
    options: Omit<NonNullable<NumberLine["hops"]>[number], "from" | "by"> = {},
  ) {
    this.spec.hops = [...(this.spec.hops ?? []), { from, by, ...options }];
    this.last = from + by;
    return this;
  }
  /** Another jump from where the last one landed. */
  then(
    by: number,
    options: Omit<NonNullable<NumberLine["hops"]>[number], "from" | "by"> = {},
  ) {
    if (this.last === undefined) throw new Error("then() follows a hop()");
    return this.hop(this.last, by, options);
  }
  interval(
    from: number | null,
    to: number | null,
    open: [boolean, boolean] = [false, false],
  ) {
    this.spec.intervals = [...(this.spec.intervals ?? []), { from, to, open }];
    return this;
  }
}
export const numberLine = (spec: Omit<NumberLine, "type">) =>
  new NumberLineBuilder({ type: "numberLine", ...spec } as NumberLine);

/** Function families, with polynomial coefficients written highest power first. */
export const f = {
  /** f.poly(2, -3, 1) is 2x² − 3x + 1. */
  poly: (...descending: number[]): Fn => ({
    f: "poly",
    c: [...descending].reverse(),
  }),
  /** a(x − h)² + k */
  vertex: (a: number, h: number, k: number): Fn => ({
    f: "poly",
    c: [a * h * h + k, -2 * a * h, a],
  }),
  rational: (num: number[], den: number[]): Fn => ({
    f: "rational",
    num: [...num].reverse(),
    den: [...den].reverse(),
  }),
  exp: (a: number, b: number, shift: { h?: number; k?: number } = {}): Fn => ({
    f: "exp",
    a,
    b,
    ...shift,
  }),
  log: (
    a: number,
    base: number,
    shift: { h?: number; k?: number } = {},
  ): Fn => ({ f: "log", a, base, ...shift }),
  sin: (a: number, b: number, shift: { h?: number; k?: number } = {}): Fn => ({
    f: "sin",
    a,
    b,
    ...shift,
  }),
  cos: (a: number, b: number, shift: { h?: number; k?: number } = {}): Fn => ({
    f: "cos",
    a,
    b,
    ...shift,
  }),
  tan: (a: number, b: number, shift: { h?: number; k?: number } = {}): Fn => ({
    f: "tan",
    a,
    b,
    ...shift,
  }),
  abs: (a: number, h = 0, k = 0): Fn => ({ f: "abs", a, h, k }),
  sqrt: (a: number, h = 0, k = 0): Fn => ({ f: "sqrt", a, h, k }),
};
type Curve = NonNullable<Graph["curves"]>[number];
type HalfPlane = NonNullable<Graph["regions"]>[number]["halfPlanes"][number];
/** Parse "2x + 3y <= 12", "y > 2x - 1", "x >= 0" into a half-plane. */
export function halfPlane(text: string): HalfPlane {
  const m = /^(.*?)(<=|>=|≤|≥|<|>)(.*)$/.exec(
    text.replace(/\s+/g, "").replace(/−/g, "-"),
  );
  if (!m) throw new Error(`Not an inequality: ${text}`);
  const ops = {
    "<": "<",
    ">": ">",
    "<=": "<=",
    ">=": ">=",
    "≤": "<=",
    "≥": ">=",
  } as const;
  const side = (e: string) => {
    let a = 0,
      b = 0,
      c = 0;
    for (const t of e.replace(/-/g, "+-").split("+").filter(Boolean)) {
      const v = /^(-?\d*\.?\d*)(x|y)?$/.exec(t);
      if (!v) throw new Error(`Unsupported term ${t} in ${text}`);
      const k = v[1] === "" ? 1 : v[1] === "-" ? -1 : Number(v[1]);
      if (v[2] === "x") a += k;
      else if (v[2] === "y") b += k;
      else c += k;
    }
    return { a, b, c };
  };
  const l = side(m[1]!),
    r = side(m[3]!);
  return {
    a: l.a - r.a,
    b: l.b - r.b,
    c: r.c - l.c,
    op: ops[m[2] as keyof typeof ops],
  };
}
class GraphBuilder extends Builder<Graph> {
  private push<K extends keyof Graph>(
    key: K,
    value: NonNullable<Graph[K]> extends (infer U)[] ? U : never,
  ) {
    (this.spec as Record<string, unknown>)[key] = [
      ...((this.spec[key] as unknown[]) ?? []),
      value,
    ];
    return this;
  }
  point(
    x: number,
    y: number,
    label?: string,
    options: {
      open?: boolean;
      derived?: boolean;
      color?: "accent" | "warm" | "gold" | "ink";
    } = {},
  ) {
    return this.push("points", { x, y, label, ...options });
  }
  line(
    line: LineSpec,
    options: {
      dash?: "solid" | "dash" | "dot";
      label?: string;
      color?: "accent" | "warm" | "gold" | "ink";
    } = {},
  ) {
    return this.push("lines", { line, ...options });
  }
  curve(fn: Fn, options: Omit<Curve, "fn"> = {}) {
    return this.push("curves", { fn, ...options });
  }
  /** Shade where every inequality holds: graph(...).shade("y > 2x - 1", "x >= 0"). */
  shade(...inequalities: (string | HalfPlane)[]) {
    return this.push("regions", {
      halfPlanes: inequalities.map((i) =>
        typeof i === "string" ? halfPlane(i) : i,
      ),
    });
  }
  shadeCurve(curve: number, side: "above" | "below") {
    return this.push("curveRegions", { curve, side });
  }
  circle(
    center: Point,
    r: number,
    options: {
      showCenter?: boolean;
      radius?: boolean;
      clip?: boolean;
      color?: "accent" | "warm" | "gold" | "ink";
    } = {},
  ) {
    return this.push("circles", { center, r, ...options });
  }
  segment(
    from: Point,
    to: Point,
    options: {
      dash?: "solid" | "dash" | "dot";
      arrow?: boolean;
      color?: "accent" | "warm" | "gold" | "ink";
    } = {},
  ) {
    return this.push("segments", { from, to, ...options });
  }
  slope(
    from: Point,
    to: Point,
    labels: "shown" | "derived" | "none" = "shown",
  ) {
    return this.push("slopeTriangles", { from, to, labels });
  }
  secant(curve: number, x1: number, x2: number) {
    return this.push("secants", { curve, x: [x1, x2] });
  }
  scatter(points: Point[], fit?: { m: number; b: number }, residuals = false) {
    this.spec.scatter = { points, fit, residuals };
    return this;
  }
  /** A trial line (with residuals when the scatter has them) to compare with the fit. */
  trial(m: number, b: number) {
    this.spec.scatter = { ...this.spec.scatter!, trial: { m, b } };
    return this;
  }
  /** The fit's prediction at x: a point whose y label is derived. */
  predict(x: number) {
    this.spec.scatter = { ...this.spec.scatter!, predict: x };
    return this;
  }
}
export const graph = (spec: Omit<Graph, "type">) =>
  new GraphBuilder({ type: "graph", ...spec } as Graph);

class RowBarsBuilder extends Builder<RowBars> {}
/** Rows as bars, first on one count scale, then each stretched to 100%. */
export const rowBars = (spec: Omit<RowBars, "type">) =>
  new RowBarsBuilder({ type: "rowBars", ...spec } as RowBars);

class TableBuilder extends Builder<Table> {
  /** Label the change between consecutive rows of a body column: +3, ×2. */
  changes(column: number, labels: (string | false)[], color?: InkRole) {
    this.spec.changes = [
      ...(this.spec.changes ?? []),
      { column, labels, ...(color ? { color } : {}) },
    ];
    return this;
  }
  /** Bands behind rows or columns and rings around cells (conditioning). */
  highlight(h: NonNullable<Table["highlight"]>) {
    this.spec.highlight = h;
    return this;
  }
}
/** A table; with `sums`, the last column and row are totals, and derived
 * cells (null in `rows`) are found from them. */
export const table = (spec: Omit<Table, "type">) =>
  new TableBuilder({ type: "table", ...spec } as Table);

/** Place-value parts of a whole number: 345 → [300, 40, 5]. */
export function placeValueParts(n: number) {
  const digits = String(Math.trunc(Math.abs(n))).split("");
  const parts = digits
    .map((d, i) => Number(d) * 10 ** (digits.length - 1 - i))
    .filter((v) => v > 0);
  return parts.length ? parts : [0];
}
class AreaBuilder extends Builder<AreaModel> {
  products(mode: "shown" | "derived" | "none") {
    this.spec.products = mode;
    return this;
  }
  unitGrid() {
    this.spec.unitGrid = true;
    return this;
  }
}
/** areaModel(34, 6) splits each factor by place value; arrays give the parts. */
export const areaModel = (
  across: number | number[],
  down: number | number[],
  options: Partial<Omit<AreaModel, "type" | "across" | "down">> = {},
) =>
  new AreaBuilder({
    type: "areaModel",
    across: Array.isArray(across) ? across : placeValueParts(across),
    down: Array.isArray(down) ? down : placeValueParts(down),
    ...options,
  } as AreaModel);

/** polyArea([[1, 1], [3, 0]], [[1, 1], [2, 0]]) is (x + 3)(x + 2) as tiles;
 * the region terms stay masked unless a lesson reveals them. */
export const polyArea = (
  across: Term[],
  down: Term[],
  options: Partial<Omit<PolyArea, "type" | "across" | "down">> = {},
) => new Simple<PolyArea>({ type: "polyArea", across, down, ...options });

class Simple<T extends Element> extends Builder<T> {}
export const array = (
  rows: number,
  columns: number,
  options: {
    shape?: "square" | "dot";
    splitAfterRow?: number;
    splitAfterColumn?: number;
    /** Math-unit offset, so several arrays can share one scene. */
    at?: [number, number];
  } = {},
) => new Simple({ type: "array", rows, columns, ...options });
export const tenFrame = (...counts: number[]) =>
  new Simple<TenFrame>({
    type: "tenFrame",
    frames: counts.reduce((a, b) => a + b, 0) > 10 ? 2 : 1,
    groups: counts.map((count) => ({ count })),
  });
export const baseTen = (n: number) =>
  new Simple({
    type: "baseTen",
    hundreds: Math.floor(n / 100),
    tens: Math.floor((n % 100) / 10),
    ones: n % 10,
  });
export const fractionBar = (
  ...bars: {
    shaded: number;
    parts: number;
    wholes?: number;
    label?: string | false;
  }[]
) => new Simple<FractionBar>({ type: "fractionBar", bars });
export const clock = (hour: number, minute: number) =>
  new Simple<Clock>({ type: "clock", hour, minute });

type Entry = string | number | null;
const entry = (v: Entry) =>
  v === null ? null : typeof v === "number" ? String(v).replace("-", "−") : v;

class VennBuilder extends Builder<Venn> {
  /** Values by region: a (first only), ab (both), b (second only), none. */
  regions(values: Partial<Record<"a" | "ab" | "b" | "none", Entry>>) {
    this.spec.regions = Object.fromEntries(
      Object.entries(values).map(([k, v]) => [k, entry(v as Entry)]),
    );
    return this;
  }
  totals(a: Entry, b: Entry) {
    this.spec.totals = [entry(a), entry(b)];
    return this;
  }
  shade(...regions: NonNullable<Venn["shade"]>) {
    this.spec.shade = regions;
    return this;
  }
}
/** venn("Art", "Music", { universe: "40 students" }).regions({ a: 12, ab: 6, b: 9, none: 13 }) */
export const venn = (
  a: string,
  b: string,
  options: { universe?: string } = {},
) => new VennBuilder({ type: "venn", sets: [a, b], ...options });

type TreeOutcome = {
  label: string;
  p: Entry;
  /** The learner finds this branch: "?" unless revealed. */
  derived?: boolean;
  leaf?: Entry;
};
class TreeBuilder extends Builder<Tree> {
  highlight(...paths: string[]) {
    this.spec.highlight = paths;
    return this;
  }
  /** Write each path's product in the leaf column (masked unless "shown"). */
  products(mode: "shown" | "derived" = "derived") {
    this.spec.products = mode;
    return this;
  }
  /** A tree is as wide as its labels: the scene widens to hold it. */
  override scene(options: SceneOptions = {}): Scene {
    const natural = Math.ceil(treeWidth(this.spec) + 16);
    return super.scene({
      width: Math.min(720, Math.max(360, natural)),
      ...options,
    });
  }
}
/** tree([{ label: "R", p: "3/5", children: [{ label: "R", p: "2/4" }, …] }, …]) */
export const tree = (
  branches: (TreeOutcome & { children?: TreeOutcome[] })[],
) => {
  const outcome = (o: TreeOutcome) => ({
    label: o.label,
    p: entry(o.p),
    ...(o.derived ? { derived: true } : {}),
    ...(o.leaf !== undefined ? { leaf: entry(o.leaf) } : {}),
  });
  return new TreeBuilder({
    type: "tree",
    branches: branches.map((b) => ({
      ...outcome(b),
      ...(b.children ? { children: b.children.map(outcome) } : {}),
    })),
  });
};
/** A protractor on a vertex: one ray on its baseline, the other crossing
 * the scales. */
export const protractor = (
  rays: [number, number],
  labels?: [string, string, string],
  at?: [number, number],
) =>
  new Simple<Protractor>({
    type: "protractor",
    rays,
    ...(labels ? { labels } : {}),
    ...(at ? { at } : {}),
  });
/** Rays from one vertex with angle marks between chosen pairs. */
export const angle = (spec: Omit<Angle, "type">) =>
  new Simple<Angle>({ type: "angle", ...spec });

/** lineTable([["x", "0", "1"], ["y", "3", { text: "5", derived: true }]]):
 * headings down the first column unless `header` says otherwise. */
export const lineTable = (
  rows: LineTable["rows"],
  options: Partial<Omit<LineTable, "type" | "rows">> = {},
) => new Simple<LineTable>({ type: "lineTable", rows, ...options });

/** bars(["0", "1", "2"], { values: [1, 2, 4] }), or two series side by side. */
export const bars = (
  categories: (string | number)[],
  ...series: Bars["series"]
) =>
  new Simple<Bars>({
    type: "bars",
    categories: categories.map(String),
    series,
  });
const text = (v: Entry | undefined) => (v === undefined ? undefined : entry(v));
class TriangleBuilder extends Builder<Triangle> {
  names(a: string, b: string, c: string) {
    this.spec.names = [a, b, c];
    return this;
  }
  /** Side i runs from vertex i to vertex i + 1. */
  side(
    i: 0 | 1 | 2,
    spec: { label?: Entry; ticks?: number; color?: "accent" | "warm" | "gold" },
  ) {
    const sides = this.spec.sides ?? [{}, {}, {}];
    sides[i] = {
      ...(spec.label !== undefined ? { label: text(spec.label) } : {}),
      ...(spec.ticks ? { ticks: spec.ticks } : {}),
      ...(spec.color ? { color: spec.color } : {}),
    };
    this.spec.sides = sides as Triangle["sides"];
    return this;
  }
  angle(
    i: 0 | 1 | 2,
    spec: {
      mark?: "arc" | "right";
      arcs?: number;
      label?: Entry;
      color?: "accent" | "warm" | "gold";
    },
  ) {
    const angles = this.spec.angles ?? [{}, {}, {}];
    angles[i] = {
      ...(spec.mark ? { mark: spec.mark } : {}),
      ...(spec.arcs ? { arcs: spec.arcs } : {}),
      ...(spec.label !== undefined ? { label: text(spec.label) } : {}),
      ...(spec.color ? { color: spec.color } : {}),
    };
    this.spec.angles = angles as Triangle["angles"];
    return this;
  }
}
/** triangle([[0, 0], [4, 0], [0, 3]]).names("A", "B", "C").side(0, { label: 4 }).angle(0, { mark: "right" }) */
export const triangle = (
  points: [Point, Point, Point],
  options: { fill?: Triangle["fill"]; dash?: boolean } = {},
) => new TriangleBuilder({ type: "triangle", points, ...options });

class CircleDiagramBuilder extends Builder<CircleDiagram> {}
/** circleDiagram({ points: [{ name: "A", at: 200 }, …], center: true, segments: […] }) */
export const circleDiagram = (spec: Omit<CircleDiagram, "type">) =>
  new CircleDiagramBuilder({ type: "circleDiagram", ...spec } as CircleDiagram);
