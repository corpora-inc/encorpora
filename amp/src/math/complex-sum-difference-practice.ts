import {
  chainFamily,
  choiceSurface,
  dispatch,
  pick,
  type ChoiceOption,
} from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { need } from "./curriculum-gap-kit";
import { defineAxis, type Random } from "./variation/axes";

/**
 * Add, subtract and multiply complex numbers (HSN.CN.A.2): a sum, a
 * difference, and a product with a number or a complex number taken away.
 */
export const complexSumDifferenceTemplate: TemplateMetadata = {
  id: "complex-sum-difference",
  version: 1,
  title: "Add, subtract and multiply complex numbers",
  skillId: "complex-numbers",
  gradeBand: "9–12",
  requiredResponseCapability: "single-choice-v1",
  description:
    "Write a sum, a difference, or a product minus a number, of complex numbers in the form $a + bi$.",
  glossaryNoLink: ["part", "parts", "term", "terms", "sign"],
};

interface Z {
  re: number;
  im: number;
}
const z = (re: number, im: number): Z => ({ re, im });
const imag = (v: number) => (v === 1 ? "i" : v === -1 ? "-i" : `${v}i`);
const tex = ({ re, im }: Z) =>
  im === 0
    ? String(re)
    : re === 0
      ? imag(im)
      : `${re} ${im < 0 ? "-" : "+"} ${imag(Math.abs(im))}`;
const wrap = (v: number) => (v < 0 ? `(${v})` : String(v));

interface Slip {
  v: number;
  why: string;
}
/** The answer, one slip in each part, and both slips together. Each value of
 * a part is then in two of the four choices, so counting which values come up
 * most often says nothing about the answer. */
function grid(
  r: Random,
  answer: Z,
  real: Slip[],
  imaginary: Slip[],
): ChoiceOption[] {
  const usable = (slips: Slip[], right: number) => {
    const left = slips.filter((s) => s.v !== 0 && s.v !== right);
    need(left.length);
    return pick(r, left);
  };
  const a = usable(real, answer.re);
  const b = usable(imaginary, answer.im);
  const option = (value: Z, feedback: string) => ({
    label: `$${tex(value)}$`,
    feedback,
  });
  return [
    { label: `$${tex(answer)}$`, correct: true },
    option(z(a.v, answer.im), `The $i$ term is right. ${a.why}`),
    option(z(answer.re, b.v), `The real part is right. ${b.why}`),
    option(z(a.v, b.v), `Neither part is right. ${a.why} ${b.why}`),
  ];
}
const nonzero = (r: Random, size: number) => (r(0, 1) ? 1 : -1) * r(1, size);

export const complexSumDifference = chainFamily({
  template: complexSumDifferenceTemplate,
  axes: {
    task: defineAxis("task", ["sum", "difference", "product"] as const, {
      legacy: "sum",
      weights: [2, 3, 3],
    }),
    /** What is taken from a product: a real number or a complex one. */
    less: defineAxis("less", ["real", "complex"] as const),
  },
  model: (r, axes) => {
    const size = axes.task === "product" ? 5 : 12;
    const u = z(nonzero(r, size), nonzero(r, size));
    const v = z(nonzero(r, size), nonzero(r, size));
    const t = z(nonzero(r, 9), axes.less === "complex" ? nonzero(r, 9) : 0);
    // A plus and a minus somewhere, so each sign has to be read.
    need(axes.task === "product" || u.im * v.im < 0 || u.re * v.re < 0);
    return { task: axes.task, u, v, t: axes.task === "product" ? t : null };
  },
  variant: (m) => (m.t ? `product-${m.t.im ? "complex" : "real"}` : m.task),
  render: (m, _axes, r) => {
    const { u, v } = m;
    if (!m.t) {
      const plus = m.task === "sum";
      const s = plus ? 1 : -1;
      const answer = z(u.re + s * v.re, u.im + s * v.im);
      need(answer.re !== 0 && answer.im !== 0);
      const [x, y] = [`$${u.re}$`, `$${wrap(v.re)}$`];
      const options = grid(
        r,
        answer,
        [
          {
            v: u.re - s * v.re,
            why: `The real parts give $${u.re} ${plus ? "+" : "-"} ${wrap(v.re)} = ${answer.re}$.`,
          },
          {
            v: -answer.re,
            why: `Check the sign of the real part. Start from ${x} and ${plus ? `add ${y}` : `take away ${y}`} to get $${answer.re}$.`,
          },
        ],
        [
          {
            v: u.im - s * v.im,
            why: plus
              ? `The $i$ terms also add: $${u.im} + ${wrap(v.im)} = ${answer.im}$.`
              : `The minus sign applies to both parts of $${tex(v)}$. The $i$ terms give $${u.im} - ${wrap(v.im)} = ${answer.im}$.`,
          },
          {
            v: -answer.im,
            why: `Check the sign of the $i$ term: $${u.im} ${plus ? "+" : "-"} ${wrap(v.im)} = ${answer.im}$.`,
          },
        ],
      );
      return choiceSurface(r, {
        prompt: `Write $(${tex(u)}) ${plus ? "+" : "-"} (${tex(v)})$ in the form $a + bi$.`,
        label: "Choose the result",
        options,
        hint: plus
          ? `Treat $i$ like a letter and collect like terms. Put $${u.re}$ with $${v.re}$, and $${imag(u.im)}$ with $${imag(v.im)}$.`
          : `Taking away $${tex(v)}$ takes away both of its parts. First rewrite the difference with no parentheses, watching each sign.`,
        explanation: [
          "A complex number $a + bi$ has a real part $a$ and an imaginary part $b$, the number that multiplies $i$. Numbers without $i$ are like terms, and so are multiples of $i$.",
          ...(plus
            ? []
            : [
                `Subtract every term of the second number: $${tex(u)} ${v.re < 0 ? "+" : "-"} ${Math.abs(v.re)} ${v.im < 0 ? "+" : "-"} ${imag(Math.abs(v.im))}$.`,
              ]),
          `Combine the real parts: $${u.re} ${plus ? "+" : "-"} ${wrap(v.re)} = ${answer.re}$.`,
          `Combine the $i$ terms: $${imag(u.im)} ${plus ? "+" : "-"} ${v.im < 0 ? `(${imag(v.im)})` : imag(v.im)} = ${imag(answer.im)}$.`,
          `The ${plus ? "sum" : "difference"} is $${tex(answer)}$.`,
        ],
      });
    }
    const { t } = m;
    const [ac, bd] = [u.re * v.re, u.im * v.im];
    const [ad, bc] = [u.re * v.im, u.im * v.re];
    const product = z(ac - bd, ad + bc);
    const answer = z(product.re - t.re, product.im - t.im);
    need(product.re !== 0 && product.im !== 0);
    need(answer.re !== 0 && answer.im !== 0);
    const cross = `Add both cross products, each with its own sign: $${imag(ad)}$ and $${imag(bc)}$.`;
    const options = grid(
      r,
      answer,
      [
        {
          v: ac + bd - t.re,
          why: `Since $i^2 = -1$, the product of $${imag(u.im)}$ and $${imag(v.im)}$ is $${-bd}$, not $${bd}$.`,
        },
        {
          v: product.re + t.re,
          why: `The real part of the product is $${product.re}$. Subtract $${t.re}$ from it: $${product.re} - ${wrap(t.re)} = ${answer.re}$.`,
        },
        {
          v: ac - t.re,
          why: `The product of $${imag(u.im)}$ and $${imag(v.im)}$ is the real number $${-bd}$, so it belongs in the real part.`,
        },
      ],
      [
        t.im
          ? {
              v: product.im + t.im,
              why: `The minus sign also applies to the $i$ term of $${tex(t)}$. The $i$ terms give $${product.im} - ${wrap(t.im)} = ${answer.im}$.`,
            }
          : {
              v: product.im - t.re,
              why: `$${t.re}$ is a real number, so it is not taken from the $i$ term. That term stays $${imag(product.im)}$.`,
            },
        { v: ad - bc - t.im, why: cross },
        { v: ad - t.im, why: cross },
      ],
    );
    const away = t.im ? `(${tex(t)})` : wrap(t.re);
    return choiceSurface(r, {
      prompt: `Write $(${tex(u)})(${tex(v)}) - ${away}$ in the form $a + bi$.`,
      label: "Choose the result",
      options,
      hint: `Multiply before you subtract. Multiply each term of $${tex(u)}$ by each term of $${tex(v)}$, and replace $i^2$ with $-1$. Then take away $${tex(t)}$.`,
      explanation: [
        "Multiply first, as in any expression. The number $i$ is defined by $i^2 = -1$.",
        `Each term of the first number times each term of the second gives $${ac} ${ad < 0 ? "-" : "+"} ${imag(Math.abs(ad))} ${bc < 0 ? "-" : "+"} ${imag(Math.abs(bc))} ${bd < 0 ? "-" : "+"} ${Math.abs(bd) === 1 ? "" : Math.abs(bd)}i^2$.`,
        `Since $i^2 = -1$, the last term is $${-bd}$. The product is $${tex(product)}$.`,
        t.im
          ? `Subtract both parts of $${tex(t)}$: the real parts give $${product.re} - ${wrap(t.re)} = ${answer.re}$, and the $i$ terms give $${imag(product.im)} - ${t.im < 0 ? `(${imag(t.im)})` : imag(t.im)} = ${imag(answer.im)}$.`
          : `Subtract $${t.re}$ from the real part: $${product.re} - ${wrap(t.re)} = ${answer.re}$. The $i$ term stays the same.`,
        `The result is $${tex(answer)}$.`,
      ],
    });
  },
});

export const complexSumDifferenceTemplates = [
  complexSumDifferenceTemplate,
] as const;
export const generateComplexSumDifference = dispatch(
  complexSumDifferenceTemplates,
  {
    "complex-sum-difference": (seed) =>
      complexSumDifference.generate(seed).problem,
  },
);
