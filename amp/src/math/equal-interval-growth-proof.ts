import { pick, type ClauseSurface } from "./clause-kit";
import { shuffle } from "./distribution-practice";
import type { Random } from "./variation/axes";

export type GrowthProofModel = {
  m: number;
  c: number;
  a: number;
  bn: number;
  bd: number;
  h: number;
};
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
const rational = (n: number, d = 1): string => {
  const g = gcd(n, d),
    a = n / g,
    b = d / g;
  return b === 1
    ? String(a)
    : `${a < 0 ? "-" : ""}\\frac{${Math.abs(a)}}{${b}}`;
};
const group = (s: string) => `(${s})`;
const proofLines = (name: string, lines: string[]) =>
  `$\\begin{aligned}${name}&=${lines.join("\\\\&=")}\\end{aligned}$`;

export function equalIntervalGrowthProof(
  r: Random,
  task: string,
  fixed?: GrowthProofModel,
): ClauseSurface {
  const general = task === "general-interval-proof";
  const [bn, bd] = pick(r, [
    [1, 2],
    [2, 3],
    [3, 2],
    [2, 1],
    [3, 1],
  ] as const);
  const model = fixed ?? {
    m: pick(r, [-4, -3, -2, -1, 0.5, 1, 2, 3, 4]),
    // Nonzero intercept and nonunit amplitude keep both cancellation errors false.
    c: pick(r, [-9, -8, -7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8, 9]),
    a: r(2, 5),
    bn,
    bd,
    h: r(1, 3),
  };
  const { m, c, a, h } = model;
  // Numbers are substituted as a person writes them: 3x+9, not (3)x+(9);
  // an integer base without parentheses, a fractional base inside them.
  const k = (v: number) => rational(Math.round(v * 2), 2);
  const term = (v: number, x = "") =>
    x && k(v) === "1" ? x : x && k(v) === "-1" ? `-${x}` : `${k(v)}${x}`;
  const sum = (terms: string[]) =>
    terms.map((t, i) => (i === 0 || t.startsWith("-") ? t : `+${t}`)).join("");
  const B = general
    ? "b"
    : model.bd === 1
      ? String(model.bn)
      : group(rational(model.bn, model.bd));
  const H = general ? "h" : String(h);
  const linear = general ? "mx+c" : sum([term(m, "x"), term(c)]);
  const difference = general
    ? "m(x+h)+c-(mx+c)"
    : `${sum([term(m, `(x+${h})`), term(c)])}-(${linear})`;
  const A = general ? "a" : `${a}\\cdot`;
  const ratio = `\\frac{${A}${B}^{x+${H}}}{${A}${B}^{x}}`;
  const product = general ? "mh" : k(m * h);
  const factor = general ? "b^h" : rational(model.bn ** h, model.bd ** h);
  const hx = h === 1 ? "x" : `${h}x`;
  const arguments_ = [
    {
      d: [
        difference,
        general
          ? "mx+m\\cdot h+c-mx-c"
          : sum([term(m, "x"), term(m * h), term(c), term(-m, "x"), term(-c)]),
        product,
      ],
      q: [ratio, `\\frac{${A}${B}^x\\cdot ${B}^{${H}}}{${A}${B}^x}`, factor],
      feedback: "",
      correct: true,
    },
    {
      d: [
        difference,
        general
          ? "mx+m+c-mx-c"
          : sum([term(m, "x"), term(m), term(c), term(-m, "x"), term(-c)]),
        general ? "m" : k(m),
      ],
      q: [
        ratio,
        `\\frac{${general ? "a" : a}(${B}^x+${B}+${H})}{${A}${B}^x}`,
        general ? `${B}+${H}` : rational(model.bn + h * model.bd, model.bd),
      ],
      feedback:
        "Distribute over the entire interval. Powers multiply over added exponents; the base and interval are not added.",
      correct: false,
    },
    {
      d: [
        difference,
        general
          ? "mx+m\\cdot h+c-mx"
          : sum([term(m, "x"), term(m * h), term(c), term(-m, "x")]),
        general ? "m\\cdot h+c" : k(m * h + c),
      ],
      q: [
        ratio,
        `\\frac{${A}${B}^x\\cdot ${B}^{${H}}}{${B}^x}`,
        general
          ? `a${B}^{${H}}`
          : rational(a * model.bn ** h, model.bd ** h),
      ],
      feedback:
        "Subtract both original linear terms. Divide by the entire original exponential value, including its starting multiplier.",
      correct: false,
    },
    {
      d: [
        difference,
        general
          ? "mx+mx\\cdot h+c-mx-c"
          : sum([
              term(m, "x"),
              term(m * h, "x"),
              term(c),
              term(-m, "x"),
              term(-c),
            ]),
        general ? "mx\\cdot h" : term(m * h, "x"),
      ],
      q: [
        ratio,
        general
          ? `\\frac{a${B}^{x+x\\cdot h}}{a${B}^x}`
          : `\\frac{${A}${B}^{x+${hx}}}{${A}${B}^x}`,
        general ? `${B}^{x\\cdot h}` : `${B}^{${hx}}`,
      ],
      feedback:
        "Distributing does not insert another starting input. Adding exponents uses the interval length, not starting input times interval length.",
      correct: false,
    },
  ];
  // Every argument ends with the same claim, so only its algebra decides.
  const conclusion =
    "For a fixed interval length, neither result depends on the starting input, so every such interval has the same difference and the same factor.";
  const right = arguments_[0]!;
  const order = shuffle(r, arguments_);
  const intro = general
    ? "Let $f(x)=mx+c$ and $g(x)=ab^x$, where $a\\ne0$, $b>0$, and $b\\ne1$. An interval of length $h>0$ runs from $x$ to $x+h$."
    : `Let $f(x)=${linear}$ and $g(x)=${a}\\cdot${B}^x$. The interval from $x$ to $x+${h}$ has length ${h}. The starting input $x$ can be any real number.`;
  return {
    prompt: `${intro} Write $D=f(x+${H})-f(x)$ for the difference and $R=\\frac{g(x+${H})}{g(x)}$ for the factor. Which argument proves that equal input intervals give equal differences and equal factors?\n\n${order.map((arg, i) => `Argument ${i + 1}\n${proofLines("D", arg.d)}\n${proofLines("R", arg.q)}\n${conclusion}`).join("\n\n")}`,
    response: {
      kind: "choice",
      label: "Choose the complete argument",
      options: order.map((_, i) => ({
        id: `option-${"abcd"[i]}`,
        label: `Argument ${i + 1}`,
      })),
    },
    answer: `option-${"abcd"[order.findIndex((arg) => arg.correct)]}`,
    hint: general
      ? "Replace $x$ by $x+h$ in both rules. Subtract the original linear expression and divide by the original exponential expression. Which terms cancel?"
      : `Replace $x$ by $x+${h}$ in both rules. Subtract both original linear terms; divide by the entire original exponential value.`,
    explanation: [
      `Distribute, then subtract both original terms: ${proofLines("D", right.d)}. The intercept cancels.`,
      `For a positive base, $${B}^{x+${H}}=${B}^x\\cdot ${B}^{${H}}$. Divide out the nonzero amplitude and $${B}^x$: ${proofLines("R", right.q)}.`,
      general
        ? "Because $a\\ne0$ and $b>0$, $g(x)\\ne0$, so division is valid. For fixed $h$, the results $mh$ and $b^h$ contain no $x$."
        : `The exponential value is never zero because its amplitude and base are positive. For every interval of that length, the difference is $${product}$ and the factor is $${factor}$.`,
      general
        ? "A negative slope gives equal decreases. A base between 0 and 1 gives equal factors below 1, which means decay."
        : `${m < 0 ? "The negative difference describes a decrease." : "The positive difference describes an increase."} ${model.bn < model.bd ? "The factor is between 0 and 1: each interval multiplies the output by the same fraction, so it decays." : "The factor exceeds 1: each interval multiplies the output by the same amount, so it grows."}`,
      "An identity works for every starting input. A few matching table rows can check examples, but cannot prove that claim.",
    ],
    choiceFeedback: Object.fromEntries(
      order.flatMap((arg, i) =>
        arg.correct ? [] : [[`option-${"abcd"[i]}`, arg.feedback]],
      ),
    ),
  };
}
