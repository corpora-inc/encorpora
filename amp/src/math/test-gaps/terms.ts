import { gcd } from "../chain-kit";

/** Terms with whole coefficients: joined([[1, "x^2"], [-3, "x"], [2, ""]])
 * is "x^2 - 3x + 2". Terms of 0 are left out. */
export const joined = (terms: readonly (readonly [number, string])[]) =>
  terms
    .filter(([c]) => c !== 0)
    .map(([c, v], i) => {
      const size = Math.abs(c) === 1 && v ? "" : `${Math.abs(c)}`;
      return `${i ? (c < 0 ? " - " : " + ") : c < 0 ? "-" : ""}${size}${v}`;
    })
    .join("") || "0";
export const quadratic = (a: number, b: number, c: number, x = "x") =>
  joined([
    [a, `${x}^2`],
    [b, x],
    [c, ""],
  ]);
/** "x - 3", "x + 3" or "x" for a shift. */
export const less = (x: string, n: number) =>
  n === 0 ? x : `${x} ${n < 0 ? "+" : "-"} ${Math.abs(n)}`;
/** " + 5" or " - 5"; nothing for 0. */
export const plus = (n: number) =>
  n === 0 ? "" : n < 0 ? ` - ${-n}` : ` + ${n}`;
/** A fraction in lowest terms, whole when it can be. */
export const ratio = (n: number, d: number) => {
  const g = gcd(n, d) * (d < 0 ? -1 : 1);
  const [p, q] = [n / g, d / g];
  return q === 1 ? `${p}` : `${p < 0 ? "-" : ""}\\frac{${Math.abs(p)}}{${q}}`;
};
/** A number put into a rule: negatives in parentheses. */
export const put = (n: number) => (n < 0 ? `(${n})` : `${n}`);
