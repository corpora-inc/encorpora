import type { ProblemVariant } from "./contracts";
import { plus as signedTerm, times } from "./signed-terms";
import {
  axisRecord,
  chooseAxes,
  defineAxis,
  type Random,
} from "./variation/axes";

/**
 * The extreme output of a quadratic, or the input where it happens, from a
 * rule in vertex form or in standard form (`quadratic-vertex`, version 2).
 * Version 1 asked only for the minimum of a rule in vertex form, whose answer
 * is the last number in the question.
 */
export const quadraticExtremeAxes = {
  rule: defineAxis("rule", ["vertex", "standard"] as const),
  extreme: defineAxis("extreme", ["minimum", "maximum"] as const),
  ask: defineAxis("ask", ["value", "input"] as const),
};

const plus = (n: number, part = "") => signedTerm(n, part, " ");
const inParens = (n: number) => (n < 0 ? `(${n})` : `${n}`);

export function quadraticExtreme(seed: string, r: Random) {
  const axes = chooseAxes("quadratic-vertex", seed, quadraticExtremeAxes);
  const up = axes.extreme === "minimum";
  const standard = axes.rule === "standard";
  const a = (up ? 1 : -1) * r(1, standard ? 3 : 5);
  const h = (r(0, 1) ? 1 : -1) * r(1, standard ? 6 : 12);
  let k = r(1, 20) * (r(0, 1) ? 1 : -1);
  // Asked for one coordinate, a learner who gives the other is wrong.
  if (k === h) k += 1;
  if (k === 0) k = 2;
  const b = -2 * a * h,
    c = a * h * h + k;
  const square = `(x${plus(-h)})^2`;
  const rule = standard
    ? `${times(a, "x^2")}${plus(b, "x")}${plus(c)}`
    : `${times(a, square)}${plus(k)}`;
  const word = axes.extreme;
  const lowest = up ? "lowest" : "highest";
  const answer = `${axes.ask === "value" ? k : h}`;
  const prompt =
    axes.ask === "value"
      ? `For real $x$, what is the ${word} value of $f(x) = ${rule}$?`
      : `For real $x$, at which value of $x$ does $f(x) = ${rule}$ reach its ${word}?`;
  const asked =
    axes.ask === "value"
      ? `The question asks for the output, so the ${word} value of $f(x)$ is ${k}.`
      : `The question asks for the input, so the ${word} is reached at $x = ${h}$.`;
  const hint = standard
    ? `The graph is a parabola, and its turning point is at $x = -\\frac{b}{2a}$. Here $a = ${a}$ and $b = ${b}$.${axes.ask === "value" ? " Put that input into the rule." : ""}`
    : `$${square}$ is never negative. For which $x$ is it 0, and ${a === 1 ? `what does it do to $${plus(k).trim()}$` : a === -1 ? "what does the minus sign in front do to it" : `what does the number $${a}$ in front do to it`} at every other $x$?`;
  const factor =
    a === 1
      ? "So"
      : a === -1
        ? "The minus sign in front makes it negative, so"
        : `It is multiplied by the ${up ? "positive" : "negative"} number ${a}, so`;
  const explanation = standard
    ? [
        `The number in front of $x^2$ is ${a}, which is ${up ? "positive, so the parabola opens up and has a lowest point" : "negative, so the parabola opens down and has a highest point"}. That turning point is called the vertex.`,
        `The vertex is at $x = -\\frac{b}{2a}$, with $a = ${a}$ and $b = ${b}$. So $x = -\\frac{${b}}{2 \\times ${inParens(a)}} = ${h}$.`,
        `The output there is $f(${h}) = ${a === 1 ? "" : a === -1 ? "-" : `${a} \\times `}${inParens(h)}^2${b < 0 ? " - " : " + "}${Math.abs(b)} \\times ${inParens(h)}${plus(c)} = ${k}$.`,
        `So the ${lowest} output is ${k}, and it is reached at $x = ${h}$.`,
        asked,
      ]
    : [
        `A square is never negative: $${square}$ is 0 when $x = ${h}$ and positive at every other $x$.`,
        up
          ? `${factor} at every other $x$ something is added to ${k}. The output is never less than ${k}.`
          : `${factor} at every other $x$ something is taken away from ${k}. The output is never more than ${k}.`,
        `At $x = ${h}$ the square is 0, so $f(${h}) = ${k}$. The point $(${h}, ${k})$ is the vertex, the ${lowest} point of the parabola.`,
        asked,
      ];
  const variant: ProblemVariant = {
    id: `${axes.rule}-${word}-${axes.ask}`,
    axes: axisRecord(axes),
  };
  return { prompt, answer, hint, explanation, variant };
}
