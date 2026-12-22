/**
 * Curves that are not y = f(x): a path x(t), y(t), a polar curve r(θ), the
 * polar grid under it, and a part of a circle. Pure geometry in the figure's
 * own units (y up, angles counterclockwise from three o'clock); the stage maps
 * it to pixels.
 */
import { compile } from "./expr";
import type { Part } from "./schema";

export type Pt = [number, number];
/** A number, or a constant expression: "2pi", "pi/6". */
export type Const = number | string;

/** The value of a constant an author wrote, with a message that names where it stands. */
export function constant(v: Const, where: string): number {
  if (typeof v === "number") return v;
  let out: number;
  try { out = compile(v, [])(0); } catch (err) { throw new Error(`${where}: ${(err as Error).message}. Give a number or a constant such as "2pi" or "pi/6".`); }
  if (!Number.isFinite(out)) throw new Error(`${where}: "${v}" is not a number.`);
  return out;
}

export type CurveSpec = { x: string; y: string } | { r: string };
export type ParamCurve = {
  /** Where the curve is at t. */
  at: (t: number) => Pt;
  /** r at the angle t, for a polar curve. It may be negative: the point is then behind the pole. */
  r?: (t: number) => number;
  /** Where t starts and ends. The curve is drawn from the first to the second, so `from` may be the larger. */
  from: number;
  to: number;
};

/** Read a curve in t. A polar curve makes one turn, 0 to 2π, unless it says otherwise. */
export function paramCurve(id: string, plot: CurveSpec, from?: Const, to?: Const): ParamCurve {
  const read = (src: string, what: string, names: string[]) => {
    try { return compile(src, names); } catch (err) { throw new Error(`plot ${id}: ${what}: ${(err as Error).message}`); }
  };
  const polar = "r" in plot;
  if (!polar && (from === undefined || to === undefined)) throw new Error(`plot ${id}: a curve x(t), y(t) needs "from" and "to", the first and last t.`);
  const a = constant(from ?? 0, `plot ${id}: from`), b = constant(to ?? "2pi", `plot ${id}: to`);
  if (a === b) throw new Error(`plot ${id}: "from" and "to" are the same t, so there is nothing to draw.`);
  if (polar) {
    const r = read(plot.r, "r", ["t", "theta"]);
    return { r, at: (t) => { const k = r(t); return [k * Math.cos(t), k * Math.sin(t)]; }, from: a, to: b };
  }
  const x = read(plot.x, "x", ["t"]), y = read(plot.y, "y", ["t"]);
  return { at: (t) => [x(t), y(t)], from: a, to: b };
}

/** t kept on the curve. A hair past an end (6.2832 for 2π) is the end; farther is an error the author can act on. */
export function onCurve(c: ParamCurve, t: number, where: string): number {
  const lo = Math.min(c.from, c.to), hi = Math.max(c.from, c.to);
  if (t < lo - 1e-3 || t > hi + 1e-3) throw new Error(`${where}: t = ${+t.toFixed(4)} is off the curve, whose t runs from ${+c.from.toFixed(4)} to ${+c.to.toFixed(4)}. Change t, or the curve's "from" and "to".`);
  return Math.min(hi, Math.max(lo, t));
}

const STEPS = 720;
/** The curve's box, for a figure without a view. Null when it has no finite point. */
export function curveBox(c: ParamCurve): [Pt, Pt] | null {
  let l = Infinity, b = Infinity, r = -Infinity, t = -Infinity;
  for (let k = 0; k <= STEPS; k++) {
    const [x, y] = c.at(c.from + ((c.to - c.from) * k) / STEPS);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    l = Math.min(l, x); r = Math.max(r, x); b = Math.min(b, y); t = Math.max(t, y);
  }
  return r >= l ? [[l, b], [r, t]] : null;
}

/**
 * The curve from its start to `upto` (its end when omitted), as unbroken runs
 * of points. The steps of t are fixed, so what is already drawn never shifts
 * while a point traces on. A run ends where the curve has no value or shoots
 * off past the view (a hyperbola between its branches), and reaches the view's
 * edge first.
 */
export function traceCurve(c: ParamCurve, view: readonly number[], upto = c.to): Pt[][] {
  const w = view[2]! - view[0]!, h = view[3]! - view[1]!;
  const end = c.to > c.from ? Math.min(upto, c.to) : Math.max(upto, c.to);
  const whole = c.to - c.from, n = Math.floor(((end - c.from) / whole) * STEPS + 1e-9);
  const runs: Pt[][] = [];
  let run: Pt[] = [];
  const ok = (p: Pt) => Number.isFinite(p[0]) && Number.isFinite(p[1]);
  // in the view, or within one view of it
  const near = (p: Pt) => ok(p) && p[0] > view[0]! - w && p[0] < view[2]! + w && p[1] > view[1]! - h && p[1] < view[3]! + h;
  const lift = () => { if (run.length > 1) runs.push(run); run = []; };
  const join = (t0: number, a: Pt, t1: number, b: Pt, depth: number) => {
    const na = near(a), nb = near(b);
    if (!na && !nb) return lift();
    if (na && nb && Math.abs(b[0] - a[0]) <= w / 4 && Math.abs(b[1] - a[1]) <= h / 4) {
      if (!run.length) run.push(a);
      run.push(b);
      return;
    }
    if (!depth) return lift();
    const m = (t0 + t1) / 2, p = c.at(m);
    join(t0, a, m, p, depth - 1);
    join(m, p, t1, b, depth - 1);
  };
  let t0 = c.from, a = c.at(t0);
  for (let k = 1; k <= n + 1; k++) {
    const t1 = k <= n ? c.from + (whole * k) / STEPS : end;
    if (t1 === t0) break;
    const b = c.at(t1);
    join(t0, a, t1, b, 30);
    t0 = t1; a = b;
  }
  lift();
  return runs;
}

// ------------------------------------------------------------------ the polar grid
export type PolarSpec = { r: number; step?: number; every?: number; rays?: number; rayEvery?: number };
/** The grid's circles and rays, and which of them carry a number. Rays are in degrees. */
export function polarGrid(id: string, p: PolarSpec) {
  const step = p.step ?? 1, rays = p.rays ?? 30;
  const count = p.r / step;
  if (Math.abs(count - Math.round(count)) > 1e-6) throw new Error(`axes ${id}: the outer circle r = ${p.r} is not a whole number of steps of ${step}. Change "r" or "step".`);
  if (count > 12.5) throw new Error(`axes ${id}: ${Math.round(count)} circles are too many to read. Use a larger "step" (at most 12 circles).`);
  if (rays < 10 || Math.abs(360 / rays - Math.round(360 / rays)) > 1e-9) throw new Error(`axes ${id}: "rays" is the degrees between rays; it must divide 360 and be at least 10. ${rays} does not.`);
  const every = p.every ?? step * Math.ceil(count / 4), rayEvery = p.rayEvery ?? Math.max(30, rays);
  const whole = (v: number, by: number) => Math.abs(v / by - Math.round(v / by)) < 1e-6;
  if (!whole(every, step)) throw new Error(`axes ${id}: "every" (${every}) must be a multiple of "step" (${step}), so each number sits on a circle.`);
  if (!whole(rayEvery, rays) || !whole(360, rayEvery)) throw new Error(`axes ${id}: "rayEvery" (${rayEvery}) must be a multiple of "rays" (${rays}) that divides 360, so each angle sits on a ray.`);
  const circles = Array.from({ length: Math.round(count) }, (_, k) => (k + 1) * step);
  const angles = Array.from({ length: Math.round(360 / rays) }, (_, k) => k * rays);
  return { circles, angles, numbers: circles.filter((v) => whole(v, every)), named: angles.filter((v) => whole(v, rayEvery)) };
}

/** An angle as an author's TeX: "30^\\circ", or in radians as a fraction of π. */
export function angleTex(deg: number, unit: "deg" | "rad"): string {
  if (unit === "deg") return `${+deg.toFixed(4)}^\\circ`;
  if (deg === 0) return "0";
  // in whole tenths of a degree, so 22.5 is exact
  let a = Math.round(deg * 10), b = 1800;
  for (let x = a, y = b; ; ) { if (!y) { a /= x; b /= x; break; } [x, y] = [y, x % y]; }
  const top = a === 1 ? "\\pi" : `${a}\\pi`;
  return b === 1 ? top : `\\frac{${top}}{${b}}`;
}

// ------------------------------------------------------------------ part of a circle
/** The direction from a centre to a point, in degrees from 0 up to 360. */
export function direction(c: Pt, p: Pt): number {
  const d = (Math.atan2(p[1] - c[1], p[0] - c[0]) * 180) / Math.PI;
  return d < 0 ? d + 360 : d;
}

/** The angles, in degrees, along an arc counterclockwise from `a` for `span` degrees, the first `drawn` of it. */
export function arcAngles(a: number, span: number, drawn = 1, step = 3.75): number[] {
  const end = Math.min(360, span) * Math.min(1, Math.max(0, drawn));
  const out: number[] = [];
  for (let k = 0; k * step < end - 1e-9; k++) out.push(a + k * step);
  if (end > 0) out.push(a + end);
  return out;
}

/** Whether a part uses anything in this file, which players before v6 do not draw. */
export const needsParam = (p: Part): boolean =>
  ("plot" in p && [p.plot, p.from, p.to].some((v, i) => (i ? typeof v === "string" : typeof v !== "string"))) ||
  ("circle" in p && (p.through !== undefined || p.arc !== undefined)) ||
  ("axes" in p && p.axes === "polar") ||
  ("label" in p && /@(t|deg|r)\b/.test(p.label));
