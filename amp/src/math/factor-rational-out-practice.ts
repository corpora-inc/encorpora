import { chainFamily, choiceSurface, dispatch, gcd, pick } from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { need } from "./curriculum-gap-kit";
import { defineAxis } from "./variation/axes";

/**
 * Factor a fraction or a negative number out of a linear expression
 * (7.EE.A.1). The model is one factor and the expression inside; every
 * coefficient shown is computed from them exactly.
 */
export const factorRationalOutTemplate: TemplateMetadata = {
  id: "factor-rational-out",
  version: 1,
  title: "Factor out a fraction or a negative number",
  skillId: "linear-expressions",
  gradeBand: "6–8",
  requiredResponseCapability: "single-choice-v1",
  description:
    "Choose the expression that results when a stated fraction or negative number is factored out of a two-term linear expression, or the expression that belongs in the parentheses.",
  glossarySenses: {
    term: "term-expression",
    terms: "term-expression",
    product: "product-multiply",
  },
};

type Q = readonly [number, number];
const q = (n: number, d = 1): Q => {
  const g = (gcd(n, d) || 1) * (d < 0 ? -1 : 1);
  return [n / g, d / g];
};
const times = (a: Q, b: Q) => q(a[0] * b[0], a[1] * b[1]);
const over = (a: Q, b: Q) => q(a[0] * b[1], a[1] * b[0]);
const minus = (a: Q): Q => [-a[0], a[1]];
const size = ([n, d]: Q) =>
  d === 1 ? `${Math.abs(n)}` : `\\frac{${Math.abs(n)}}{${d}}`;
const tex = (v: Q) => `${v[0] < 0 ? "-" : ""}${size(v)}`;
/** A linear expression, letter first or number first. */
function linear(a: Q, b: Q, letter: string, numberFirst: boolean) {
  const x = `${Math.abs(a[0]) === 1 && a[1] === 1 ? "" : size(a)}${letter}`;
  const parts: [Q, string][] = [
    [a, x],
    [b, size(b)],
  ];
  if (numberFirst) parts.reverse();
  const [[p, first], [s, second]] = parts as [[Q, string], [Q, string]];
  return `${p[0] < 0 ? "-" : ""}${first} ${s[0] < 0 ? "-" : "+"} ${second}`;
}

const axes = {
  factor: defineAxis(
    "factor",
    ["negative-fraction", "fraction", "negative-integer"],
    { weights: [2, 2, 1] },
  ),
  ask: defineAxis("ask", ["whole", "inside"], { weights: [2, 1] }),
};
const FRACTIONS: readonly Q[] = [
  [1, 2],
  [1, 3],
  [1, 4],
  [1, 5],
  [2, 3],
  [3, 4],
  [2, 5],
  [3, 2],
];

export const factorRationalOut = chainFamily({
  template: factorRationalOutTemplate,
  axes,
  model: (r, ax) => {
    const sign = () => (r(0, 1) ? 1 : -1);
    let f: Q;
    let inside: [Q, Q];
    if (ax.factor === "negative-integer") {
      f = q(-r(2, 6));
      // The number left inside is a fraction at least some of the time.
      inside = [
        q(sign() * r(1, 7)),
        q(sign() * r(1, 15), r(0, 2) ? Math.abs(f[0]) : 1),
      ];
    } else {
      const base = pick(r, FRACTIONS);
      f = ax.factor === "fraction" ? base : minus(base);
      inside = [q(sign() * r(2, 12)), q(sign() * r(1, 12))];
    }
    const outer: [Q, Q] = [times(f, inside[0]), times(f, inside[1])];
    need([...outer, ...inside].every(([n, d]) => Math.abs(n) <= 40 && d <= 6));
    // Something is left to do: the two terms are not already the inside.
    need(Math.abs(inside[0][0]) !== Math.abs(inside[1][0]));
    return {
      f,
      inside,
      outer,
      letter: pick(r, ["x", "x", "n", "a", "y", "m"]),
      numberFirst: r(0, 3) === 0,
    };
  },
  variant: (m) => `${m.f[0] < 0 ? "negative" : "positive"}-over-${m.f[1]}`,
  render: (m, ax, r) => {
    const { f, letter } = m;
    const [p, c] = m.inside;
    const [a, b] = m.outer;
    const show = (u: Q, v: Q) => linear(u, v, letter, m.numberFirst);
    const F = tex(f);
    const wrap = (body: string) =>
      `${F}${body}`.includes("frac")
        ? `\\left(${body}\\right)`
        : `(${body})`;
    const whole = ax.ask === "whole";
    const label = (u: Q, v: Q) =>
      whole
        ? `$${F}${wrap(show(u, v))}$`
        : `$${show(u, v)}$`;
    const negative = f[0] < 0;
    const ax1 = `${tex(a)}${letter}`.replace(/^(-?)1([a-z])$/, "$1$2");
    const px = `${tex(p)}${letter}`.replace(/^(-?)1([a-z])$/, "$1$2");
    const group = (v: Q) => (v[0] < 0 ? `(${tex(v)})` : tex(v));
    const options = [
      { label: label(p, c), correct: true as const },
      {
        label: label(p, minus(c)),
        feedback: `Check the number term: $${F} \\cdot ${group(minus(c))} = ${tex(minus(b))}$, but the expression has $${tex(b)}$. ${negative ? "Dividing by a negative number changes the sign of every term." : "Dividing by a positive number keeps the sign of every term."}`,
      },
      {
        label: label(p, b),
        feedback: `The number term was not divided by $${F}$. Multiplying back gives $${tex(times(f, b))}$ instead of $${tex(b)}$.`,
      },
      {
        label: label(times(f, a), times(f, b)),
        feedback: `This multiplies each term by $${F}$. To factor $${F}$ out, divide each term by it.`,
      },
      {
        label: label(a, c),
        feedback: `The $${letter}$ term was not divided by $${F}$. Every term must be divided.`,
      },
    ];
    const flip: Q = q(f[1], f[0]);
    const divide = (v: string, by: Q, answer: string) =>
      f[1] === 1
        ? `$${v} \\div ${group(f)} = ${answer}$`
        : `$${v} \\div ${group(f)} = ${v} \\cdot ${group(by)} = ${answer}$`;
    return choiceSurface(r, {
      prompt: whole
        ? `Factor $${F}$ out of $${show(a, b)}$. Which expression is the result?`
        : `Which expression belongs in the parentheses?\n$${show(a, b)} = ${F}(\\;?\\;)$`,
      options,
      hint: `Undo the multiplying by $${F}$: divide the term $${ax1}$ and the term $${tex(b)}$ each by $${F}$.${f[1] === 1 ? "" : ` Dividing by $${F}$ is the same as multiplying by $${tex(flip)}$.`}`,
      explanation: [
        `Factoring out $${F}$ writes the expression as $${F}$ times something, so each term is divided by $${F}$.`,
        `The $${letter}$ term: ${divide(ax1, flip, px)}.`,
        `The number term: ${divide(tex(b), flip, tex(c))}.`,
        `So $${show(a, b)} = ${F}${wrap(show(p, c))}$.`,
        `Check by multiplying back: $${F} \\cdot ${p[0] < 0 ? `(${px})` : px} = ${ax1}$ and $${F} \\cdot ${group(c)} = ${tex(b)}$.`,
      ],
    });
  },
});

export const factorRationalOutTemplates = [factorRationalOutTemplate] as const;
export const generateFactorRationalOut = dispatch(factorRationalOutTemplates, {
  "factor-rational-out": (seed) => factorRationalOut.generate(seed).problem,
});
