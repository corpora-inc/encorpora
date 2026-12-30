/** Terms of an expression as a book prints them: no coefficient of 1, no
 * "+ (-3)", no "- (-3)" and no "+ 0". */

/** The first term: times(1, "x") is "x", times(-1, "x") is "-x" and
 * times(3, "x") is "3x". */
export const times = (n: number, part: string) =>
  `${n === 1 ? "" : n === -1 ? "-" : n}${part}`;

/** A later term with its sign: plus(3) is "+3", plus(-1, "x") is "-x" and
 * plus(0) is "". `gap` goes around the sign: plus(3, "", " ") is " + 3". */
export const plus = (n: number, part = "", gap = "") =>
  n === 0
    ? ""
    : `${gap}${n < 0 ? "-" : "+"}${gap}${part && Math.abs(n) === 1 ? "" : Math.abs(n)}${part}`;
