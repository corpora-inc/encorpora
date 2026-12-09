import { gcd } from "./algebra-one-kit";

/** Exact rational, lowest terms, positive denominator. */
export type Q = { readonly n: number; readonly d: number };

export function q(n: number, d = 1): Q {
  if (!Number.isInteger(n) || !Number.isInteger(d) || d === 0)
    throw new Error("Bad rational");
  if (d < 0) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return { n: n / g, d: d / g };
}

export const qAdd = (a: Q, b: Q): Q => q(a.n * b.d + b.n * a.d, a.d * b.d);
export const qSub = (a: Q, b: Q): Q => q(a.n * b.d - b.n * a.d, a.d * b.d);
export const qMul = (a: Q, b: Q): Q => q(a.n * b.n, a.d * b.d);
export const qNeg = (a: Q): Q => q(-a.n, a.d);
export function qDiv(a: Q, b: Q): Q {
  if (b.n === 0) throw new Error("Divide by zero");
  return q(a.n * b.d, a.d * b.n);
}
export const qEq = (a: Q, b: Q) => a.n === b.n && a.d === b.d;
export const qCmp = (a: Q, b: Q) => a.n * b.d - b.n * a.d;
export const qAbs = (a: Q): Q => q(Math.abs(a.n), a.d);

/** Greatest integer that is not greater than the value. */
export function qFloor(a: Q): number {
  if (a.n >= 0) return Math.floor(a.n / a.d);
  return -Math.ceil(-a.n / a.d);
}

/** Least integer strictly greater than the value. */
export const leastIntegerAbove = (a: Q) => qFloor(a) + 1;

const grouped = (mag: number) => {
  const digits = String(mag);
  return digits.length >= 4
    ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, "{,}")
    : digits;
};

/** TeX for a reduced rational: 5, −3, or \\frac{1}{8}. */
export function texQ(v: Q): string {
  const sign = v.n < 0 ? "−" : "";
  const mag = Math.abs(v.n);
  if (v.d === 1) return sign + grouped(mag);
  return `${sign}\\frac{${grouped(mag)}}{${v.d}}`;
}

export function texInt(n: number): string {
  return texQ(q(n));
}

/** A dyadic rational as a JS number. Halves and quarters stay exact. */
export function qNum(v: Q): number {
  if (v.d > 64) throw new Error("Coefficient is not a short dyadic");
  return v.n / v.d;
}
