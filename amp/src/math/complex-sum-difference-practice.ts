import {
  chainFamily,
  choiceSurface,
  dispatch,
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
      const options: ChoiceOption[] = [
        { label: `$${tex(answer)}$`, correct: true },
      ];
      const add = (value: Z, feedback: string) => {
        if (value.re !== answer.re || value.im !== answer.im)
          options.push({ label: `$${tex(value)}$`, feedback });
      };
      const undone = `The minus sign applies to both parts of $${tex(v)}$. The $i$ terms give $${u.im} - ${wrap(v.im)} = ${answer.im}$.`;
      if (plus)
        add(
          z(answer.re, u.im - v.im),
          `The real parts are right. The $i$ terms also add: $${u.im} + ${wrap(v.im)} = ${answer.im}$.`,
        );
      else add(z(answer.re, u.im + v.im), undone);
      add(
        z(u.re - s * v.re, answer.im),
        `The $i$ terms are right. The real parts give $${u.re} ${plus ? "+" : "-"} ${wrap(v.re)} = ${answer.re}$.`,
      );
      if (r(0, 1))
        add(
          z(0, answer.re + answer.im),
          "A real number and a multiple of $i$ are not like terms, so they cannot be joined into one term.",
        );
      add(
        z(answer.im, answer.re),
        `The two parts are switched. The number without $i$ comes from $${u.re}$ and $${v.re}$.`,
      );
      add(
        z(-answer.re, -answer.im),
        `Both signs are reversed. Start from $${tex(u)}$ and ${plus ? "add" : "subtract"} each part of $${tex(v)}$.`,
      );
      need(new Set(options.map((o) => o.label)).size >= 4);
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
    const options: ChoiceOption[] = [
      { label: `$${tex(answer)}$`, correct: true },
    ];
    const add = (value: Z, feedback: string) => {
      if (value.re !== answer.re || value.im !== answer.im)
        options.push({ label: `$${tex(value)}$`, feedback });
    };
    const slips: [Z, string][] = [
      [
        z(ac + bd - t.re, answer.im),
        `This uses $i^2 = 1$. Since $i^2 = -1$, the product of $${imag(u.im)}$ and $${imag(v.im)}$ is $${-bd}$, not $${bd}$.`,
      ],
      t.im
        ? [
            z(answer.re, product.im + t.im),
            `The minus sign also applies to the $i$ term of $${tex(t)}$. The $i$ terms give $${product.im} - ${wrap(t.im)} = ${answer.im}$.`,
          ]
        : [
            z(product.re, product.im - t.re),
            `$${t.re}$ is a real number, so it is taken from the real part $${product.re}$, not from the $i$ term.`,
          ],
      [
        z(answer.re, ad - bc - t.im),
        `Add both cross products, each with its own sign: $${imag(ad)}$ and $${imag(bc)}$.`,
      ],
      [
        z(product.re + t.re, product.im + t.im),
        `The product is right, but this adds $${tex(t)}$ instead of subtracting it.`,
      ],
      [
        z(ac - bd - t.re, bd - t.im),
        `Each term of $${tex(u)}$ multiplies each term of $${tex(v)}$. The $i$ terms are $${imag(ad)}$ and $${imag(bc)}$.`,
      ],
    ];
    const start = r(0, 3);
    for (let i = 0; i < 4; i++) add(...slips[(start + i) % 4]!);
    add(...slips[4]!);
    need(new Set(options.map((o) => o.label)).size >= 4);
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
