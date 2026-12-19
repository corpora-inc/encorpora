/**
 * Small curves the reactions are written with, and a seeded random. Pure.
 * `p` is a reaction's progress, 0 at its start and 1 at its end.
 */

/** 0 below `a`, 1 above `b`, smooth between. */
export function ramp(p: number, a: number, b: number) {
  if (b <= a) return p >= b ? 1 : 0;
  const t = Math.min(1, Math.max(0, (p - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** In over a..b, held, out over c..d. */
export const env = (p: number, a: number, b: number, c: number, d: number) =>
  ramp(p, a, b) * (1 - ramp(p, c, d));

/** One smooth hump from a to b, peaking in the middle. */
export function bump(p: number, a: number, b: number) {
  if (p <= a || p >= b) return 0;
  return Math.sin((Math.PI * (p - a)) / (b - a));
}

/** `n` full waves across a..b (0 outside). */
export function waves(p: number, a: number, b: number, n: number, phase = 0) {
  if (p <= a || p >= b) return 0;
  return Math.sin(((p - a) / (b - a)) * Math.PI * 2 * n + phase);
}

/** Positive humps only: taps, pats, stomps. */
export function taps(p: number, a: number, b: number, n: number) {
  return Math.max(0, waves(p, a, b, n, -Math.PI / 2) * 0.5 + 0.5) * (p > a && p < b ? 1 : 0);
}

/** A jump's height through a..b: up and down like a ball. */
export function arc(p: number, a: number, b: number) {
  if (p <= a || p >= b) return 0;
  const t = (p - a) / (b - a);
  return 4 * t * (1 - t);
}

/** Overshoot and settle: 0 → 1 with a springy landing. */
export function springIn(t: number) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - Math.exp(-6 * t) * Math.cos(t * 11);
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Approach a target with a half-life, frame-rate independent. */
export function follow(current: number, target: number, halfLife: number, dt: number) {
  if (halfLife <= 0 || dt <= 0) return dt <= 0 ? current : target;
  return target + (current - target) * Math.pow(0.5, dt / halfLife);
}

/** A seeded random in [0, 1): the same seed, the same sequence. */
export function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick by weight. */
export function weighted<T>(items: readonly T[], weight: (item: T) => number, r: number): T | undefined {
  let total = 0;
  for (const item of items) total += Math.max(0, weight(item));
  if (total <= 0) return items[Math.floor(r * items.length)];
  let x = r * total;
  for (const item of items) {
    x -= Math.max(0, weight(item));
    if (x < 0) return item;
  }
  return items[items.length - 1];
}
