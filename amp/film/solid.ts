/**
 * A solid from its true dimensions, cut by a plane, leaned, filled or parted
 * into layers. Pure geometry and timeline: solid-view.ts sets elements from it.
 *
 * Every solid here is one outline (a circle or a polygon) scaled by k(z) at
 * height z, so a cut, a volume and a lean are exact for all of them. World
 * coordinates are x right, y away, z up, in the figure's units, about the
 * solid's own origin: the middle of its base, a sphere's centre, a double
 * cone's tip. The projection is the app's (math/scene/components/solid.ts), so a
 * film's solid looks like the one in the problem.
 */
import { project } from "../src/math/scene/components/solid";

export type P2 = [number, number];
export type P3 = [number, number, number];
export const SOLID_KINDS = ["prism", "pyramid", "cylinder", "cone", "double-cone", "sphere", "hemisphere"] as const;
export type SolidKind = (typeof SOLID_KINDS)[number];
export const SOLID_DIMS = ["r", "dia", "w", "d", "h", "slant", "cut", "tip", "level", "alpha", "beta"] as const;
export type SolidDim = (typeof SOLID_DIMS)[number];
export type SolidSpec = {
  id: string;
  solid: SolidKind;
  r?: number; w?: number; d?: number; h?: number;
  /** Area of the base, in place of r or w. */
  area?: number;
  /** A cone's angle between its side and its axis, in degrees, in place of r. */
  alpha?: number;
  /** A regular base with this many sides, each w long. */
  sides?: number;
  /** A cone or a pyramid standing on its tip: a cup. */
  tip?: "up" | "down";
  /** A cylinder with a cone taken out: tip at the middle of the base, open at the top. */
  bore?: "cone";
  /** Seen level, from the side: heights and angles are true. */
  side?: boolean;
  dims?: Partial<Record<SolidDim, string>>;
  slice?: { h?: number; deg?: number; off?: number; beside?: string; tex?: string; len?: string };
  level?: number;
  layers?: number;
  later?: string[];
};
/** A plane: it crosses the axis (or a line `off` beside it) at height h, and makes `deg` degrees with the axis. 90 is level. */
export type Cut = { h: number; deg: number; off: number };
export type Loop = { pts: P2[]; /** Edge i (from point i to the next) runs along a flat end of the solid, not its side. */ chord: boolean[] };
export type Section = { loops: Loop[]; hole?: P2[] };
type Piece = { z0: number; z1: number; k: (z: number) => number };

const RAD = Math.PI / 180;
/** How a polygon base is turned, so three faces show. */
export const TURN = -32 * RAD;
/** Which way the plane rises on a round solid: away and to the right, so the cut face looks at us. */
const RISE = 55 * RAD;
const ROUND = 96;
export const MAX_LAYERS = 40, MAX_CELLS = 10;
const clamp = (u: number) => Math.max(0, Math.min(1, u));
export const smooth = (u: number) => { u = clamp(u); return u * u * u * (u * (u * 6 - 15) + 10); };
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
export const area = (pts: readonly P2[]) => Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

/** The convex outline around points: the silhouette of a convex solid. */
export function hull(points: readonly P2[]): P2[] {
  const ps = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: P2[]) => {
    const out: P2[] = [];
    for (const p of list) {
      while (out.length > 1) {
        const a = out[out.length - 2]!, b = out[out.length - 1]!;
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-12) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return ps.length < 3 ? ps : [...half(ps), ...half(ps.reverse())];
}

const NEEDS: Record<SolidKind, string[]> = {
  prism: ["w", "h", "d", "sides", "area"], pyramid: ["w", "h", "d", "sides", "area", "tip"],
  cylinder: ["r", "h", "area", "bore"], cone: ["r", "h", "area", "alpha", "tip"], "double-cone": ["r", "h", "area", "alpha"],
  sphere: ["r"], hemisphere: ["r"],
};

/** A solid's own shape, worked out once. */
export class SolidShape {
  round: boolean;
  /** The outline at full size, counterclockwise from above. */
  outline: P2[];
  pieces: Piece[];
  z0: number; z1: number;
  r: number; w: number; d: number;
  constructor(public spec: SolidSpec) {
    const p = spec, kind = p.solid, bad = (m: string) => new Error(`solid ${p.id}: ${m}`);
    for (const key of ["r", "w", "d", "h", "area", "alpha", "sides", "tip", "bore"] as const)
      if (p[key] !== undefined && !NEEDS[kind].includes(key)) throw bad(`a ${kind} has no "${key}". It takes ${NEEDS[kind].join(", ")}.`);
    this.round = kind !== "prism" && kind !== "pyramid";
    const h = p.h ?? 0;
    if (kind !== "sphere" && kind !== "hemisphere" && !(h > 0)) throw bad(`give its height "h".`);
    const ways = (keys: ("r" | "w" | "area" | "alpha")[]) => {
      if (keys.filter((k) => p[k] !== undefined).length !== 1) throw bad(`give exactly one of ${keys.map((k) => `"${k}"`).join(", ")} for the size of its base.`);
    };
    this.r = this.w = this.d = 0;
    if (this.round) {
      ways(kind.includes("cone") ? ["r", "area", "alpha"] : kind === "cylinder" ? ["r", "area"] : ["r"]);
      if (p.alpha !== undefined && !(p.alpha > 0 && p.alpha < 80)) throw bad(`"alpha" is between the side and the axis, more than 0 and less than 80 degrees.`);
      this.r = p.r ?? (p.area !== undefined ? Math.sqrt(p.area / Math.PI) : h * Math.tan(p.alpha! * RAD));
      this.outline = Array.from({ length: ROUND }, (_, i): P2 => [this.r * Math.cos((2 * Math.PI * i) / ROUND), this.r * Math.sin((2 * Math.PI * i) / ROUND)]);
    } else {
      ways(["w", "area"]);
      if (p.sides !== undefined && (p.d !== undefined || p.area !== undefined)) throw bad(`"sides" makes a regular base from "w", the length of one side. Leave out "d" and "area".`);
      this.w = p.w ?? Math.sqrt(p.area!);
      this.d = p.d ?? this.w;
      const n = p.sides;
      const flat: P2[] = n
        ? Array.from({ length: n }, (_, i): P2 => { const R = this.w / 2 / Math.sin(Math.PI / n), a = -Math.PI / 2 - Math.PI / n + (2 * Math.PI * i) / n; return [R * Math.cos(a), R * Math.sin(a)]; })
        : [[-this.w / 2, -this.d / 2], [this.w / 2, -this.d / 2], [this.w / 2, this.d / 2], [-this.w / 2, this.d / 2]];
      const a = p.side ? 0 : TURN, c = Math.cos(a), s = Math.sin(a);
      this.outline = flat.map(([x, y]): P2 => [x * c - y * s, x * s + y * c]);
    }
    const R = this.r;
    this.pieces = kind === "sphere" ? [{ z0: -R, z1: R, k: (z) => Math.sqrt(Math.max(0, 1 - (z / R) ** 2)) }]
      : kind === "hemisphere" ? [{ z0: 0, z1: R, k: (z) => Math.sqrt(Math.max(0, 1 - (z / R) ** 2)) }]
      : kind === "double-cone" ? [{ z0: -h, z1: 0, k: (z) => clamp(-z / h) }, { z0: 0, z1: h, k: (z) => clamp(z / h) }]
      : kind === "prism" || kind === "cylinder" ? [{ z0: 0, z1: h, k: () => 1 }]
      : [{ z0: 0, z1: h, k: p.tip === "down" ? (z) => clamp(z / h) : (z) => clamp(1 - z / h) }];
    this.z0 = this.pieces[0]!.z0; this.z1 = this.pieces[this.pieces.length - 1]!.z1;
    for (const key of Object.keys(p.dims ?? {}) as SolidDim[]) {
      const why = this.noDim(key);
      if (why) throw bad(`dims.${key}: ${why}`);
    }
  }
  private noDim(key: SolidDim): string | undefined {
    const p = this.spec, kind = p.solid;
    if ((key === "r" || key === "dia") && !this.round) return "only a round solid has one.";
    if ((key === "w" || key === "d") && this.round) return "a round solid is measured by r.";
    if (key === "d" && p.sides) return `a regular base is measured by w, one side.`;
    if ((key === "w" || key === "d") && p.side) return "seen from the side, the base is a line. Label it on the ordinary view.";
    if (key === "h" && (kind === "sphere" || kind === "hemisphere")) return "it is as tall as its radius says; label r.";
    if (key === "slant" && !(kind === "cone" || kind === "double-cone")) return "only a cone has one slant length.";
    if (key === "tip" && !(kind === "cone" || kind === "pyramid")) return "it is the distance from the cut to the tip of a cone or a pyramid.";
    if ((key === "alpha" || key === "beta") && !(p.side && kind.includes("cone"))) return `an angle is true only seen from the side. Give a cone or double cone "side": true.`;
    return undefined;
  }
  /** Volume below height z, as a share of the whole. */
  shareBelow(z: number): number {
    const p = this.spec, u = clamp((z - this.z0) / (this.z1 - this.z0));
    if (p.solid === "sphere") { const t = 2 * u - 1; return ((t + 1) ** 2 * (2 - t)) / 4; }
    if (p.solid === "hemisphere") return (3 * u - u ** 3) / 2;
    if (p.solid === "cone" || p.solid === "pyramid") return p.tip === "down" ? u ** 3 : 1 - (1 - u) ** 3;
    return u;
  }
  /** The height that has this share of the volume below it. */
  heightOf(share: number): number {
    let a = this.z0, b = this.z1;
    for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (this.shareBelow(m) < share) a = m; else b = m; }
    return share <= 0 ? this.z0 : share >= 1 ? this.z1 : (a + b) / 2;
  }
  ring(piece: Piece, z: number): P2[] { const k = piece.k(z); return this.outline.map(([x, y]): P2 => [x * k, y * k]); }
  /** The direction the plane rises, on the ground. */
  get rise(): P2 {
    if (this.spec.side) return [1, 0];
    const a = this.round ? RISE : TURN + Math.PI;
    return [Math.cos(a), Math.sin(a)];
  }
  /** Plane coordinates (s up the slope, v level) to the world. */
  onPlane(c: Cut, [s, v]: P2): P3 {
    const u = this.rise, b = c.deg * RAD, rho = c.off + s * Math.sin(b);
    return [rho * u[0] - v * u[1], rho * u[1] + v * u[0], c.h + s * Math.cos(b)];
  }
  /** How far a point is on our side of the plane. */
  above(c: Cut, q: P3): number {
    const u = this.rise, b = c.deg * RAD;
    return -Math.cos(b) * (q[0] * u[0] + q[1] * u[1] - c.off) + Math.sin(b) * (q[2] - c.h);
  }
  /** The flat face a plane cuts, in plane coordinates. */
  section(c: Cut): Section {
    const b = c.deg * RAD, sin = Math.sin(b), cos = Math.abs(Math.cos(b)) < 1e-12 ? 0 : Math.cos(b);
    const loops: Loop[] = [];
    for (const [i, piece] of this.pieces.entries()) {
      // a level cut belongs to one piece only
      if (!cos && (c.h < piece.z0 - 1e-9 || c.h > piece.z1 + 1e-9 || (i > 0 && c.h <= piece.z0))) continue;
      loops.push(...(this.round ? this.roundSection(piece, c, sin, cos) : this.flatSection(piece, c)));
    }
    const out: Section = { loops };
    if (this.spec.bore && loops.length) {
      const k = clamp(c.h / this.z1);
      out.hole = loops[0]!.pts.map(([s, v]): P2 => [s * k, v * k]);
    }
    return out;
  }
  private roundSection(piece: Piece, c: Cut, sin: number, cos: number): Loop[] {
    const { r } = this, ball = this.spec.solid === "sphere" || this.spec.solid === "hemisphere";
    // the solid is where v² ≤ f(s): a quadratic in s for every round solid
    let A: number, B: number, C: number;
    if (ball) { A = -1; B = -2 * (c.h * cos + c.off * sin); C = r * r - c.h * c.h - c.off * c.off; }
    else {
      const m = (piece.k(piece.z1) - piece.k(piece.z0)) * r / (piece.z1 - piece.z0), n = piece.k(piece.z0) * r + m * (c.h - piece.z0);
      A = (m * cos) ** 2 - sin * sin; B = 2 * (m * cos * n - c.off * sin); C = n * n - c.off * c.off;
    }
    const f = (s: number) => A * s * s + B * s + C;
    const far = 4 * (r + this.z1 - this.z0 + Math.abs(c.h) + Math.abs(c.off));
    let lo = -far, hi = far;
    if (cos) { lo = (piece.z0 - c.h) / cos; hi = (piece.z1 - c.h) / cos; }
    const D = B * B - 4 * A * C, stops = [lo, hi];
    if (Math.abs(A) > 1e-12) { if (D > 0) for (const q of [-1, 1]) { const s = (-B + q * Math.sqrt(D)) / (2 * A); if (s > lo && s < hi) stops.push(s); } }
    else if (Math.abs(B) > 1e-12) { const s = -C / B; if (s > lo && s < hi) stops.push(s); }
    stops.sort((a, b) => a - b);
    const loops: Loop[] = [], N = 48;
    for (let i = 0; i + 1 < stops.length; i++) {
      const a = stops[i]!, z = stops[i + 1]!;
      if (z - a < 1e-7 * far || f((a + z) / 2) <= 1e-12 * far * far) continue;
      const half = Array.from({ length: N + 1 }, (_, j): P2 => { const s = (a + z) / 2 - ((z - a) / 2) * Math.cos((Math.PI * j) / N); return [s, Math.sqrt(Math.max(0, f(s)))]; });
      const pts: P2[] = [...half.map(([s, v]): P2 => [s, -v]), ...half.reverse()];
      const width = 1e-5 * far;
      loops.push({ pts, chord: pts.map((_, j) => (j === N && half[0]![1] > width) || (j === pts.length - 1 && half[N]![1] > width)) });
    }
    return loops;
  }
  private flatSection(piece: Piece, c: Cut): Loop[] {
    const u = this.rise, b = c.deg * RAD, low = this.ring(piece, piece.z0), high = this.ring(piece, piece.z1), n = low.length;
    const edges: [P3, P3][] = low.flatMap((p, i): [P3, P3][] => {
      const j = (i + 1) % n, q = low[j]!, P = high[i]!, Q = high[j]!;
      return [[[...p, piece.z0], [...q, piece.z0]], [[...P, piece.z1], [...Q, piece.z1]], [[...p, piece.z0], [...P, piece.z1]]];
    });
    const pts: P2[] = [];
    for (const [p, q] of edges) {
      const x = this.above(c, p), y = this.above(c, q);
      if ((x > 1e-12) === (y > 1e-12) && Math.abs(x) > 1e-9 && Math.abs(y) > 1e-9) continue;
      const cut = Math.abs(x - y) < 1e-12 ? [0, 1] : [clamp(x / (x - y))];
      for (const t of cut) {
        const w: P3 = [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];
        if (Math.abs(this.above(c, w)) > 1e-9) continue;
        pts.push([(w[0] * u[0] + w[1] * u[1] - c.off) * Math.sin(b) + (w[2] - c.h) * Math.cos(b), -w[0] * u[1] + w[1] * u[0]]);
      }
    }
    const pts2 = hull(pts);
    return pts2.length < 3 ? [] : [{ pts: pts2, chord: pts2.map(() => false) }];
  }
  /** The curve a plane makes on the whole, endless solid; undefined for a polygon base. */
  curve(c: Cut): "circle" | "ellipse" | "parabola" | "hyperbola" | "other" | undefined {
    if (!this.round) return undefined;
    if (c.deg > 90 - 1e-9 || this.spec.solid === "sphere" || this.spec.solid === "hemisphere") return "circle";
    if (this.spec.solid === "cylinder") return c.deg > 1e-9 ? "ellipse" : "other";
    const half = Math.atan(this.r / this.spec.h!) / RAD;
    if (Math.abs(c.off) < 1e-9 && Math.abs(c.h - this.apex) < 1e-9) return "other";
    return Math.abs(c.deg - half) < 0.05 ? "parabola" : c.deg > half ? "ellipse" : "hyperbola";
  }
  get apex() { return this.spec.solid === "double-cone" || this.spec.tip === "down" ? 0 : this.z1; }
}
/** The area of a section: the length of a cut, squared up, ring or curve alike. */
export function sectionArea(shape: SolidShape, c: Cut): number {
  const s = shape.section(c);
  // a level slice is the base scaled, so its area is exact
  if (c.deg > 90 - 1e-9 && s.loops.length) {
    const piece = shape.pieces.find((q) => c.h >= q.z0 - 1e-9 && c.h <= q.z1 + 1e-9)!, k = piece.k(c.h) ** 2;
    const base = shape.round ? Math.PI * shape.r ** 2 : area(shape.outline);
    return base * (k - (shape.spec.bore ? (c.h / shape.z1) ** 2 : 0));
  }
  return s.loops.reduce((n, l) => n + area(l.pts), 0);
}
/** Plane coordinates to the flat picture beside the solid: a base lies as seen from above, a tilted cut stands with its high end up. */
export const flatten = (shape: SolidShape, [s, v]: P2): P2 => (shape.round ? [-v, s] : [-s, -v]);

// ------------------------------------------------------------------ projection
export const seen = (shape: SolidShape, [x, y, z]: P3): P2 => (shape.spec.side ? [x, z] : project(x, y, z));
/** Toward the viewer. */
const EYE = (() => { const up = project(0, 0, 1)[1], away = project(0, 1, 0)[1]; return [0, -up, away] as P3; })();
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Positive when the face a, b, c (counterclockwise from outside) looks at the eye. */
const facing = (eye: P3, a: P3, b: P3, c: P3) => {
  const u: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v: P3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return dot([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], eye);
};

/** How one slab of a solid is drawn: its silhouette, its faces, and its edges in front and behind. */
export type Slab = { outline: P2[]; faces: { pts: P2[]; tone: 0 | 1 | 2 }[]; front: P2[][]; back: P2[][]; top?: P2[]; base?: P2[] };
/**
 * The part of a piece between two heights, and on one side of a plane when it is
 * given, shifted sideways by `shift(z)`. Convex, so its silhouette is a hull.
 */
export function slab(shape: SolidShape, piece: Piece, a: number, b: number, shift: (z: number) => number, keep?: { cut: Cut; side: 1 | -1 }): Slab {
  const ball = shape.spec.solid === "sphere" || shape.spec.solid === "hemisphere", r = shape.r;
  const eye: P3 = shape.spec.side ? [0, -1, 0] : EYE;
  const at = ([x, y]: P2, z: number): P3 => [x + shift(z), y, z];
  const side = (q: P3) => (keep ? keep.side * shape.above(keep.cut, q) : 1);
  const S = (q: P3) => seen(shape, q);
  const low = shape.ring(piece, a).map((p) => at(p, a)), high = shape.ring(piece, b).map((p) => at(p, b)), n = low.length;
  const clipLine = (p: P3, q: P3): [P3, P3] | null => {
    const x = side(p), y = side(q);
    if (x < -1e-9 && y < -1e-9) return null;
    if (x >= -1e-9 && y >= -1e-9) return [p, q];
    const t = x / (x - y), m: P3 = [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];
    return x < 0 ? [m, q] : [p, m];
  };
  const clipFace = (pts: P3[]) => pts.flatMap((p, i): P3[] => {
    const q = pts[(i + 1) % pts.length]!, x = side(p), y = side(q), out: P3[] = [];
    if (x >= -1e-9) out.push(p);
    if ((x > 1e-9 && y < -1e-9) || (x < -1e-9 && y > 1e-9)) { const t = x / (x - y); out.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)]); }
    return out;
  });
  const cloud: P3[] = [];
  for (let i = 0; i < n; i++) for (const e of [clipLine(low[i]!, high[i]!), clipLine(low[i]!, low[(i + 1) % n]!), clipLine(high[i]!, high[(i + 1) % n]!)]) if (e) cloud.push(...e);
  if (ball) {
    // the great circle that is its edge as we see it
    const over: P3 = shape.spec.side ? [0, 0, 1] : [0, EYE[2], -EYE[1]];
    for (let i = 0; i < 2 * ROUND; i++) {
      const t = (Math.PI * i) / ROUND, q: P3 = [r * Math.cos(t), r * Math.sin(t) * over[1], r * Math.sin(t) * over[2]];
      if (q[2] >= a - 1e-9 && q[2] <= b + 1e-9) { const w: P3 = [q[0] + shift(q[2]), q[1], q[2]]; if (side(w) >= -1e-9) cloud.push(w); }
    }
  }
  if (keep) for (const l of shape.section(keep.cut).loops) for (const p of l.pts) { const q = shape.onPlane(keep.cut, p); if (q[2] >= a - 1e-6 && q[2] <= b + 1e-6) cloud.push(q); }
  const outline = hull(cloud.map(S));
  // which of its sides look at us
  const shows = low.map((p, i) => {
    const j = (i + 1) % n;
    if (ball) { const m = (q: P3): P3 => [q[0] - shift(q[2]), q[1], q[2]]; return dot(m(p), eye) > 1e-9 || dot(m(high[i]!), eye) > 1e-9; }
    const wide = Math.hypot(low[j]![0] - p[0], low[j]![1] - p[1]) > 1e-9;
    return (wide ? facing(eye, p, low[j]!, high[i]!) : facing(eye, high[j]!, high[i]!, p)) > 1e-9;
  });
  const front: P2[][] = [], back: P2[][] = [], faces: Slab["faces"] = [];
  const wideAt = (ring: P3[]) => Math.hypot(ring[0]![0] - ring[1]![0], ring[0]![1] - ring[1]![1]) > 1e-9;
  if (!shape.round) {
    low.forEach((p, i) => {
      const j = (i + 1) % n;
      if (shows[i]) {
        const pts = clipFace([p, low[j]!, high[j]!, high[i]!]).map(S);
        // the wide front is the plain tone; a side turned right is the darker one
        if (pts.length > 2) faces.push({ pts, tone: low[j]![1] - p[1] > 1e-9 ? 1 : 0 });
      }
      const up = clipLine(p, high[i]!);
      if (up) (shows[i] || shows[(i + n - 1) % n] ? front : back).push(up.map(S));
    });
  }
  const rim = (ring: P3[], capSeen: boolean) => {
    if (!wideAt(ring)) return;
    let run: P2[] | null = null, was = false;
    for (let i = 0; i <= n; i++) {
      const e = clipLine(ring[i % n]!, ring[(i + 1) % n]!), vis = capSeen || shows[i % n]!;
      if (!e) { run = null; continue; }
      if (run && was === vis && side(ring[i % n]!) >= -1e-9) run.push(S(e[1]));
      else { run = e.map(S); (vis ? front : back).push(run); }
      was = vis;
    }
  };
  rim(low, false);
  rim(high, !shape.spec.side);
  const cap = (ring: P3[]) => { if (!wideAt(ring)) return undefined; const c = clipFace(ring); return c.length > 2 ? c.map(S) : undefined; };
  const top = cap(high);
  if (top && !shape.spec.side) faces.push({ pts: top, tone: 2 });
  return { outline, faces, front, back, top, base: cap(low) };
}

// ------------------------------------------------------------------ timeline
type Step = { t0: number; dur: number; to: number };
/** A value that moves from wherever it is when a step begins. */
export function track(start: number, steps: Step[], t: number, upto = steps.length): number {
  let v = start;
  for (let i = 0; i < upto; i++) {
    const s = steps[i]!;
    if (t < s.t0) break;
    v = lerp(track(start, steps, s.t0, i), s.to, smooth((t - s.t0) / s.dur));
  }
  return v;
}
export type SolidAction =
  | { do: "slice"; h?: number; deg?: number; off?: number }
  | { do: "lean"; by: number }
  | { do: "fill"; to?: number; share?: number }
  | { do: "partition"; into: number | number[] };
export type SolidState = {
  /** The plane, and how far it has come in (0 to 1); undefined before its first slice. */
  cut?: Cut; in: number;
  /** How far the top stands to the right of where it began. */
  lean: number;
  /** How high it is filled; undefined when nothing is ever poured. */
  level?: number;
  /** Equal layers, and how far they have parted from one body. */
  layers: number; parted: number;
  /** A box's equal parts along w, d and h. */
  cells?: [number, number, number];
};
const fits = (v: number) => Math.round(v * 1e6) / 1e6;

export class SolidModel {
  shape: SolidShape;
  private cutH: Step[] = []; private cutDeg: Step[] = []; private cutOff: Step[] = [];
  private first?: { t0: number; dur: number; cut: Cut };
  private leans: Step[] = [];
  private pours: Step[] = [];
  private parts: { t0: number; dur: number; layers: number; cells?: [number, number, number] }[] = [];
  /** Where each slice comes to rest, for the checks. */
  rests: Cut[] = [];
  constructor(public spec: SolidSpec) {
    this.shape = new SolidShape(spec);
    const s = spec.slice;
    if (s && s.h !== undefined) {
      this.first = { t0: -1e6, dur: 1, cut: this.checkCut({ h: s.h, deg: s.deg ?? 90, off: s.off ?? 0 }) };
    } else if (s && (s.deg !== undefined || s.off !== undefined)) throw this.bad(`the slice needs its height "h".`);
    if (spec.level !== undefined) this.checkLevel(spec.level);
    if (spec.layers !== undefined) this.parts.push({ t0: -1e6, dur: 1, layers: this.checkLayers(spec.layers) });
    const names = this.names();
    for (const l of spec.later ?? []) if (!names.includes(l)) throw this.bad(`"later" names "${l}". It can hold ${names.join(", ")}.`);
  }
  private bad(m: string) { return new Error(`solid ${this.spec.id}: ${m}`); }
  /** What can be shown, hidden or lit inside this solid. */
  names(): string[] {
    return [...new Set(["body", "base", "top", "side", "axis", "above", "slice", "flat", "level", ...Object.keys(this.spec.dims ?? {})])];
  }
  /** A dotted name's rest, checked. */
  check(what: string, sub: string) {
    if (!sub || this.names().includes(sub)) return;
    const m = sub.match(/^layer\.(\d+)$/), most = Math.max(0, ...this.parts.map((p) => p.layers));
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= most) return;
    throw this.bad(`${what} "${this.spec.id}.${sub}": it has ${this.names().map((n) => `${this.spec.id}.${n}`).join(", ")}${most > 1 ? ` and ${this.spec.id}.layer.1 to ${most}, from the bottom` : ""}. Dimensions are those in "dims".`);
  }
  private checkCut(c: Cut): Cut {
    const { shape } = this, p = this.spec;
    if (!(c.h >= shape.z0 && c.h <= shape.z1)) throw this.bad(`a cut at height ${fits(c.h)} misses it. Its heights run from ${fits(shape.z0)} to ${fits(shape.z1)}.`);
    if (!(c.deg >= 0 && c.deg <= 90)) throw this.bad(`"deg" is the plane's angle with the axis, from 0 (upright) to 90 (level).`);
    if (c.off && p.bore) throw this.bad(`a solid with a cone taken out is cut across its axis; leave out "off".`);
    if (c.deg < 90 && p.bore) throw this.bad("a solid with a cone taken out is cut level only.");
    if (c.deg < 90 && (this.leans.length || this.parts.length)) throw this.bad("a leaned or layered solid is cut level only.");
    if (this.pours.length || p.level !== undefined) throw this.bad("it is filled, so it cannot also be cut. Use a second solid.");
    this.rests.push(c);
    return c;
  }
  private checkLevel(z: number) {
    const p = this.spec, { shape } = this;
    if (p.bore || p.solid === "double-cone") throw this.bad(`a ${p.bore ? "bored cylinder" : "double cone"} cannot be filled.`);
    if (this.first || this.leans.length || this.parts.length) throw this.bad("a cut, leaned or layered solid cannot be filled. Use a second solid.");
    if (!(z >= 0 && z <= shape.z1 - shape.z0)) throw this.bad(`it fills to a height from 0 to ${fits(shape.z1 - shape.z0)}, not ${fits(z)}.`);
  }
  private checkLayers(n: number) {
    if (!Number.isInteger(n) || n < 1 || n > MAX_LAYERS) throw this.bad(`it parts into 1 to ${MAX_LAYERS} layers.`);
    if (this.spec.bore || this.spec.solid === "double-cone" || this.spec.side) throw this.bad(`${this.spec.side ? "seen from the side" : this.spec.bore ? "with a cone taken out" : "a double cone"}, it does not part into layers.`);
    return n;
  }
  apply(a: SolidAction, at: { t0: number; dur: number }) {
    const { t0, dur } = at;
    if (a.do === "slice") {
      if (a.h === undefined && a.deg === undefined && a.off === undefined) throw this.bad(`slice: say where: a height "h", an angle "deg" with the axis, or both.`);
      const now: Cut = this.first
        ? { h: this.cutH.at(-1)?.to ?? this.first.cut.h, deg: this.cutDeg.at(-1)?.to ?? this.first.cut.deg, off: this.cutOff.at(-1)?.to ?? this.first.cut.off }
        : { h: NaN, deg: this.spec.slice?.deg ?? 90, off: 0 };
      const cut = { h: a.h ?? now.h, deg: a.deg ?? now.deg, off: a.off ?? now.off };
      if (Number.isNaN(cut.h)) throw this.bad(`the first slice needs its height "h".`);
      this.checkCut(cut);
      if (!this.first) { this.first = { t0, dur, cut }; return; }
      if (a.h !== undefined) this.cutH.push({ t0, dur, to: a.h });
      if (a.deg !== undefined) this.cutDeg.push({ t0, dur, to: a.deg });
      if (a.off !== undefined) this.cutOff.push({ t0, dur, to: a.off });
    } else if (a.do === "lean") {
      const kind = this.spec.solid;
      if (this.spec.bore || kind === "double-cone" || this.spec.side) throw this.bad(`${this.spec.side ? "seen from the side" : this.spec.bore ? "with a cone taken out" : "a double cone"}, it does not lean.`);
      if ((kind === "sphere" || kind === "hemisphere") && !this.parts.some((p) => p.layers > 1 && p.t0 + p.dur <= t0 + 1e-6)) throw this.bad(`a ${kind} leans only as a stack: partition it into layers first.`);
      if (this.rests.some((c) => c.deg < 90)) throw this.bad("a solid cut at a slant does not lean.");
      if (this.pours.length || this.spec.level !== undefined) throw this.bad("a filled solid does not lean.");
      if (this.parts.some((p) => p.cells)) throw this.bad("a box parted into cells does not lean. Part it into layers.");
      this.leans.push({ t0, dur, to: a.by });
    } else if (a.do === "fill") {
      if ((a.to === undefined) === (a.share === undefined)) throw this.bad(`fill: give a height "to", or a "share" of its volume from 0 to 1.`);
      if (a.to !== undefined) this.checkLevel(a.to); else this.checkLevel(0);
      this.pours.push({ t0, dur, to: a.share ?? this.shape.shareBelow(this.shape.z0 + a.to!) });
    } else {
      if (Array.isArray(a.into)) {
        if (this.spec.solid !== "prism" || this.spec.sides || this.spec.side) throw this.bad(`only a box parts into [along w, along d, along h]. Give a number of layers.`);
        if (this.leans.length || this.first) throw this.bad("a cut or leaned box parts into layers, not cells.");
        const [w, d, h] = a.into as [number, number, number];
        this.parts.push({ t0, dur, layers: 1, cells: [w, d, h] });
      } else {
        if (this.rests.some((c) => c.deg < 90)) throw this.bad("a solid cut at a slant does not part into layers.");
        if (this.pours.length || this.spec.level !== undefined) throw this.bad("a filled solid does not part into layers.");
        this.parts.push({ t0, dur, layers: this.checkLayers(a.into) });
      }
    }
  }
  /** Does the plane ever come? */
  get sliced() { return !!this.first; }
  get poured() { return this.spec.level !== undefined || this.pours.length > 0; }
  get maxLayers() { return Math.max(1, ...this.parts.map((p) => p.layers)); }
  at(t: number): SolidState {
    const f = this.first, last = this.parts.filter((p) => t >= p.t0).at(-1);
    const start = this.shape.shareBelow(this.shape.z0 + (this.spec.level ?? 0));
    const share = this.poured ? track(start, this.pours, t) : undefined;
    return {
      cut: f && t >= f.t0 ? { h: track(f.cut.h, this.cutH, t), deg: track(f.cut.deg, this.cutDeg, t), off: track(f.cut.off, this.cutOff, t) } : undefined,
      in: f ? clamp((t - f.t0) / f.dur) : 0,
      lean: track(0, this.leans, t),
      level: share === undefined ? undefined : this.shape.heightOf(share),
      layers: last?.layers ?? 1, cells: last?.cells, parted: last ? smooth((t - last.t0) / last.dur) : 0,
    };
  }
  /** Every moment something here is under way. */
  spans(): { t0: number; dur: number }[] {
    return [...(this.first ? [this.first] : []), ...this.cutH, ...this.cutDeg, ...this.cutOff, ...this.leans, ...this.pours, ...this.parts].filter((s) => s.t0 > -1e5);
  }
  private moving(t: number) { return this.spans().some((s) => t > s.t0 && t < s.t0 + s.dur); }
  /** Every position the plane passes, for the room its slice and its patch need. */
  cuts(): Cut[] {
    if (!this.first) return [];
    const ts = [this.first.t0, ...[...this.cutH, ...this.cutDeg, ...this.cutOff].flatMap((s) => [0.2, 0.4, 0.6, 0.8, 1].map((u) => s.t0 + s.dur * u))];
    return ts.map((t) => this.at(t).cut!);
  }
  leanRange(): [number, number] { const v = [0, ...this.leans.map((l) => l.to)]; return [Math.min(...v), Math.max(...v)]; }
  /**
   * How far the solid is moved sideways at height z. A solid body slants evenly;
   * a stack moves in whole layers, each keeping its shape.
   */
  shift(st: SolidState, layer: number) {
    const { z0, z1 } = this.shape, H = z1 - z0, n = st.layers, p = n > 1 ? st.parted : 0;
    return (z: number) => st.lean * lerp((z - z0) / H, n > 1 ? layer / (n - 1) : 0, p);
  }
  shiftAt(st: SolidState, z: number) {
    const { z0, z1 } = this.shape, n = st.layers;
    return this.shift(st, Math.min(n - 1, Math.max(0, Math.floor(((z - z0) / (z1 - z0)) * n - 1e-9))))(z);
  }
  /** The plane's patch, in plane coordinates: wide enough to show around the solid, longer where the cut is. */
  patch(c: Cut): { s0: number; s1: number; v: number } {
    const u = this.shape.rise, along = (k: (p: P2) => number) => Math.max(...this.shape.outline.map((p) => Math.abs(k(p))));
    const a = 1.15 * along((p) => p[0] * u[0] + p[1] * u[1]), b = 1.15 * along((p) => p[1] * u[0] - p[0] * u[1]);
    const pts = this.shape.section(c).loops.flatMap((l) => l.pts), pad = 0.15 * this.reach;
    return {
      s0: Math.min(-a, ...pts.map((p) => p[0] - pad)), s1: Math.max(a, ...pts.map((p) => p[0] + pad)),
      v: Math.max(b, ...pts.map((p) => Math.abs(p[1]) + pad)),
    };
  }
  get reach() { return Math.max(...this.shape.outline.map(([x, y]) => Math.hypot(x, y))); }
  /** The box everything of the solid stays inside for the whole shot, about its origin. The flat slice is apart. */
  extent(): { l: number; r: number; b: number; t: number } {
    const { shape } = this, pts: P2[] = [];
    const S = (q: P3) => pts.push(seen(shape, q));
    for (const by of this.leanRange()) for (const piece of shape.pieces) for (let i = 0; i <= 8; i++) {
      const z = lerp(piece.z0, piece.z1, i / 8), x = (by * (z - shape.z0)) / (shape.z1 - shape.z0);
      for (const p of shape.ring(piece, z)) S([p[0] + x, p[1], z]);
    }
    if (this.spec.solid === "sphere" || this.spec.solid === "hemisphere") pts.push([0, shape.r]);
    if (this.spec.solid === "sphere") pts.push([0, -shape.r]);
    for (const c of this.cuts()) {
      const q = this.patch(c);
      for (const s of [q.s0, q.s1]) for (const v of [-q.v, q.v]) { const w = shape.onPlane(c, [s, v]); for (const by of this.leanRange()) S([w[0] + (by * (c.h - shape.z0)) / (shape.z1 - shape.z0), w[1], w[2]]); }
    }
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { l: Math.min(...xs), r: Math.max(...xs), b: Math.min(...ys), t: Math.max(...ys) };
  }
  /** The flat slice: its loops about the middle of its own box. */
  flat(c: Cut): { loops: { pts: P2[]; chord: boolean[] }[]; hole?: P2[]; w: number; h: number } {
    const { shape } = this, sec = shape.section(c);
    const loops = sec.loops.map((l) => ({ pts: l.pts.map((p) => flatten(shape, p)), chord: l.chord }));
    const all = loops.flatMap((l) => l.pts);
    if (!all.length) return { loops: [], w: 0, h: 0 };
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    const l = Math.min(...xs), r = Math.max(...xs), b = Math.min(...ys), t = Math.max(...ys);
    const to = (p: P2): P2 => [p[0] - (l + r) / 2, p[1] - (b + t) / 2];
    return { loops: loops.map((x) => ({ ...x, pts: x.pts.map(to) })), hole: sec.hole?.map((p) => to(flatten(shape, p))), w: r - l, h: t - b };
  }
  /** Half the room the flat slice ever needs. */
  flatRoom(): { w: number; h: number } {
    const all = this.cuts().map((c) => this.flat(c));
    return { w: Math.max(0, ...all.map((f) => f.w)) / 2, h: Math.max(0, ...all.map((f) => f.h)) / 2 };
  }
  /** What does not teach what it says: a curve the solid is too short to hold. */
  problems(): string[] {
    const { shape } = this;
    return this.rests.flatMap((c) => {
      const sec = shape.section(c);
      if (shape.curve(c) === "ellipse" && sec.loops.some((l) => l.chord.some(Boolean)))
        return [`solid ${this.spec.id}: the cut at height ${fits(c.h)}, ${fits(c.deg)}° leaves through its flat end, so the ellipse is not whole. Cut nearer the tip, or make the solid taller.`];
      return [];
    });
  }
  /** Fill in a label's live numbers: @A the slice's area, @p that over π, @r its radius, @w its width, @h the cut's height, @t its distance from the tip, @b its angle, @l the filled height, @v the filled volume. */
  read(text: string, t: number, num: (v: number) => string): string {
    if (!text.includes("@")) return text;
    const st = this.at(t), c = st.cut, { shape } = this;
    return text.replace(/@([Aprwhtblv])/g, (_, key: string) => {
      if (key === "l" || key === "v") {
        if (st.level === undefined) return "?";
        return num(key === "l" ? st.level - shape.z0 : this.volume() * shape.shareBelow(st.level));
      }
      if (!c) return "?";
      const piece = shape.pieces.find((q) => c.h >= q.z0 - 1e-9 && c.h <= q.z1 + 1e-9)!;
      return num({ A: () => sectionArea(shape, c), p: () => sectionArea(shape, c) / Math.PI, r: () => shape.r * piece.k(c.h), w: () => shape.w * piece.k(c.h), h: () => c.h, t: () => Math.abs(c.h - shape.apex), b: () => (this.moving(t) ? Math.round(c.deg) : c.deg) }[key as "A"]());
    });
  }
  volume(): number {
    const { shape } = this, H = shape.z1 - shape.z0, B = shape.round ? Math.PI * shape.r ** 2 : area(shape.outline);
    const k = this.spec.solid;
    if (k === "sphere") return (4 / 3) * Math.PI * shape.r ** 3;
    if (k === "hemisphere" || this.spec.bore) return (2 / 3) * B * H;
    return k === "prism" || k === "cylinder" ? B * H : (B * H) / 3;
  }
}
