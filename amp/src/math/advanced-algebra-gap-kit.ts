import { gcd, type Rng } from "./number-geometry-clause-kit";

/** Reduced exact rationals; all generator coefficients fit safe integers. */
export type Q = { n: number; d: number };
export function q(n: number, d = 1): Q {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || !d)
    throw new Error("Invalid exact rational");
  const g = gcd(n, d) * Math.sign(d);
  return { n: n / g, d: d / g };
}
export const add = (a: Q, b: Q) => q(a.n * b.d + b.n * a.d, a.d * b.d);
export const neg = (a: Q) => q(-a.n, a.d);
export const sub = (a: Q, b: Q) => add(a, neg(b));
export const mul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d);
export const div = (a: Q, b: Q) => q(a.n * b.d, a.d * b.n);
export const abs = (a: Q) => q(Math.abs(a.n), a.d);
export const eq = (a: Q, b: Q) => a.n === b.n && a.d === b.d;
export const pow = (a: Q, n: number) =>
  n < 0 ? q(a.d ** -n, a.n ** -n) : q(a.n ** n, a.d ** n);
export const integer = (n: number) =>
  n.toLocaleString("en-US").replaceAll(",", "{,}");
export const tex = (a: Q): string =>
  a.d === 1
    ? integer(a.n)
    : `${a.n < 0 ? "-" : ""}\\frac{${integer(Math.abs(a.n))}}{${integer(a.d)}}`;
export const m = (s: string | number) => `$${s}$`;
export const signedTerm = (a: Q) =>
  a.n === 0 ? "" : `${a.n < 0 ? "-" : "+"}${tex(abs(a))}`;
export const coefficient = (a: Q) =>
  eq(a, q(1)) ? "" : eq(a, q(-1)) ? "-" : tex(a);
export const nz = (r: Rng, max: number) => r(1, max) * (r(0, 1) ? 1 : -1);
