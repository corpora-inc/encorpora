import type { TemplateMetadata } from "./contracts";
import { defineAxis, wordingSince } from "./variation/axes";
import {
  chainFamily,
  choiceSurface,
  dispatch,
  pick,
  type ChoiceOption,
} from "./chain-kit";
import { shuffle } from "./distribution-practice";
import { f as fn, graph, scene as sceneOf } from "./scene/author";
import { CARD } from "./figure-choice-practice";
import { polyTex } from "./regents-algebra-two-kit";
import {
  drawQuarticSubset,
  quarticSubsetSurface,
} from "./quartic-equivalent-subsets";

type R = (lo: number, hi: number) => number;
const fail = (): never => {
  throw new Error("Need three retries");
};
const meta = (
  id: string,
  title: string,
  skillId: string,
  difficultyOffset: number,
  description: string,
): TemplateMetadata => ({
  id,
  version: 1,
  title,
  skillId,
  gradeBand: "9–12",
  difficultyOffset,
  requiredResponseCapability: "single-choice-v1",
  ...(/figure/.test(description)
    ? { requiredFigureCapability: "scenes-v1" as const }
    : {}),
  description,
});

export const studyDesignClassifyTemplate = meta(
  "study-design-classify",
  "Classify a described study and give the reason",
  "causal-claims",
  0.3,
  "Decide whether a described study is a randomized experiment or an observational study, and choose the sentence that gives the correct reason.",
);
export const quarticFactoredFormTemplate = {
  ...meta(
    "quartic-factored-form",
    "Choose the factored form of a quartic binomial with a common factor",
    "factor-quadratics",
    0.55,
    "Factor a quartic binomial: one expression for $cx^4-ck^4$, or every equivalent factorization of $cx^4-dx^2$, including a fractional linear factor.",
  ),
  version: 2,
  reprintsFrom: 1 as const,
};
export const cubicQuotientFactoredTemplate = meta(
  "cubic-quotient-factored",
  "Choose the factored quotient of a cubic divided by a linear binomial",
  "rational-expressions",
  0.55,
  "A cubic written in standard form is divided by one of its linear factors with leading coefficient 2, 3 or 5. Choose the factored quotient, by factoring or by division.",
);
export const completeSquareFirstStepsTemplate = meta(
  "complete-square-first-steps",
  "Judge the first steps of completing the square",
  "equation-reasoning",
  0.55,
  "Decide which of three possible first steps on a quadratic equation are valid, including an invalid zero-product step and a sign slip, and choose the correct set.",
);
export const exponentialPointsStatementTemplate = meta(
  "exponential-points-statement",
  "Choose the true statement about an exponential model through three graphed points",
  "exponential-models",
  0.5,
  "Three graphed points at equal spacing show a quantity doubling. Choose the statement that gives the correct doubling time and the matching model, among a wrong time, a wrong base and a linear model; the figure shows the points.",
);
export const rationalAbsCountTemplate: TemplateMetadata = {
  ...meta(
    "rational-abs-solution-count",
    "Count the solutions of a rational expression equal to an absolute value",
    "graphical-equation-solving",
    0.6,
    "Count the solutions, from 0 to 3, of $\\frac{a}{x-h}+k$ or $\\frac{a}{(x-h)^2}+k$ equal to $|x-p|+q$. In half the problems the figure shows both graphs, and in the rest only the equation is given.",
  ),
  // Version 2 is the logarithm and exponential pairs (pattern-function-clauses.ts),
  // which add one to this number.
  version: 2,
  reprintsFrom: 1,
};

const sg = (v: number) => (v < 0 ? `-${-v}` : `${v}`);
/** A linear term in TeX: 1x is x and −1x is -x. */
const mx = (v: number) => (v === 1 ? "x" : v === -1 ? "-x" : `${sg(v)}x`);
const xs = (k: number) =>
  k === 0 ? "x" : `x ${k < 0 ? "-" : "+"} ${Math.abs(k)}`;

/* ------------------------------------------------ study design */
const experiments = [
  (n: number) =>
    `A researcher randomly assigns ${n} volunteers to take a new vitamin or a placebo for 8 weeks and then measures each volunteer's energy level.`,
  (n: number) =>
    `A farmer randomly picks half of ${n} plots to receive a new fertilizer and the other half to receive none, then measures the crop yield of every plot.`,
  (n: number) =>
    `A teacher flips a coin for each of ${n} students to decide whether the student uses a study app or a paper guide, and compares their test scores.`,
  (n: number) =>
    `A company randomly assigns ${n} employees to a four-day or a five-day work week and compares their productivity scores after three months.`,
];
const observations = [
  (n: number) =>
    `A researcher surveys ${n} adults about how many hours they sleep each night and records their reaction times.`,
  (n: number) =>
    `A school records the grades of ${n} students who chose to join the band and of ${n} who chose not to join.`,
  (n: number) =>
    `A doctor reviews the records of ${n} patients, some of whom already take a vitamin, and compares their blood pressure.`,
  (n: number) =>
    `A city counts the number of ${n} households that already use solar panels and compares their electric bills with those of the households that do not.`,
];
export const studyDesignClassify = chainFamily({
  template: studyDesignClassifyTemplate,
  axes: { kind: defineAxis("kind", ["experiment", "observational"] as const) },
  model: (r: R, ax) => ({
    idx: r(0, 3),
    n: pick(r, [40, 60, 80, 120, 150, 200] as const),
    exp: ax.kind === "experiment",
  }),
  variant: (m) => `${m.exp ? "experiment" : "observational"}-${m.idx}`,
  render: (m, _ax, r) => {
    const text = (m.exp ? experiments : observations)[m.idx]!(m.n);
    const E1 =
      "Experiment, because the researcher assigned who received each treatment";
    const O1 =
      "Observational study, because the researcher only recorded values for groups that already existed";
    const E2 =
      "Experiment, because the researcher measured a response variable";
    const O2 = "Observational study, because the subjects were not all alike";
    const correct = m.exp ? E1 : O1;
    const fb: Record<string, string> = {
      [E1]: "Assigning each subject to a treatment is what makes a study an experiment. In this study nobody was assigned a treatment by the researcher.",
      [O1]: "In this study the researcher assigned the treatments, so it is an experiment. An observational study only records what already happens.",
      [E2]: "Both kinds of study measure a response. What makes a study an experiment is that the researcher assigns the treatments.",
      [O2]: "Subjects are never all alike. A study is observational when the researcher does not assign the treatments.",
    };
    const options: ChoiceOption[] = [E1, O1, E2, O2].map((label) =>
      label === correct
        ? { label, correct: true as const }
        : { label, feedback: fb[label]! },
    );
    return choiceSurface(r, {
      prompt: `${text} Which statement correctly classifies this study and gives the reason?`,
      label: "Choose the statement",
      options,
      hint: `In the study of ${m.n} subjects, ask who decided which treatment or group each subject was in: the researcher, or the subjects themselves or circumstances.`,
      explanation: [
        "Studies come in two kinds. In an experiment, the researcher assigns each subject a treatment, the thing being tested. In an observational study, the researcher only records what happens.",
        ...(m.exp
          ? [
              "Here the researcher decides, by chance, which treatment each subject receives.",
              "Assigning by chance makes the groups alike on average, so a difference in results can be traced to the treatment.",
              "So this study is an experiment.",
            ]
          : [
              "Here the groups already existed, or the subjects chose them. The researcher assigned nothing.",
              "Without assignment, the groups may differ in other ways, so a difference cannot be traced to one cause.",
              "So this study is observational.",
            ]),
      ],
    });
  },
});

/* ------------------------------------------------ eval helper text */
const prod = (c: number, parts: string[]) =>
  `${c === 1 ? "" : c}${parts.join("")}`;
const bin = (k: number, v = "x") =>
  `(${v} ${k < 0 ? "-" : "+"} ${Math.abs(k)})`;

/* ------------------------------------------------ quartic */
export const quarticFactoredForm = chainFamily({
  template: quarticFactoredFormTemplate,
  axes: {
    task: defineAxis("task", ["single", "subset"] as const, {
      legacy: "single",
      weights: [1, 2],
      silentLegacy: true,
      since: 2,
    }),
  },
  model: (r: R, ax) => {
    if (ax.task === "subset") {
      const drawn = drawQuarticSubset(r);
      if (drawn === null) throw new Error("Need three retries");
      return { mode: "subset" as const, drawn };
    }
    return {
      mode: "single" as const,
      c: pick(r, [2, 3, 4, 5, 6] as const),
      k: r(2, 3),
    };
  },
  variant: (m) =>
    m.mode === "subset" ? `subset-${m.drawn.trueIndex.length}` : `k-${m.k}`,
  render: (m, _a, r) => {
    if (m.mode === "subset") return quarticSubsetSurface(m.drawn, r);
    const { c, k } = m;
    const expr = `${c}x^4 - ${c * k ** 4}`;
    const lab = (s: string) => `$${s}$`;
    const sumK = `(x^2 + ${k * k})`;
    const difK = `(x^2 - ${k * k})`;
    const options: ChoiceOption[] = [
      { label: lab(prod(c, [bin(-k), bin(k), sumK])), correct: true },
      {
        label: lab(prod(1, [bin(-k), bin(k), sumK])),
        feedback: `Removing the common factor ${c} gives $x^4 - ${k ** 4}$, so ${c} must stay in front of the factored form.`,
      },
      {
        label: lab(prod(c, [bin(-k), bin(k), difK])),
        feedback: `$x^2 - ${k * k}$ was factored once, leaving $x^2 + ${k * k}$, not a second difference of squares: the second quadratic factor is the sum $x^2 + ${k * k}$.`,
      },
      {
        label: lab(prod(c, [sumK, sumK])),
        feedback: `$${sumK.slice(1, -1)}$ squared expands to $x^4 + ${2 * k * k}x^2 + ${k ** 4}$; $x^4 - ${k ** 4}$ has no $x^2$ term and its constant term is negative.`,
      },
      {
        label: lab(prod(c, [bin(-k), bin(-k), sumK])),
        feedback: `A difference of squares has one factor $(x - ${k})$ and one factor $(x + ${k})$, not $(x - ${k})$ twice.`,
      },
    ];
    return choiceSurface(r, {
      prompt: `Which expression is equivalent to $${expr}$?`,
      label: "Choose the expression",
      options,
      hint: `Take out the common factor of ${c} and ${c * k ** 4} first, then notice that $x^4$ is $(x^2)^2$ and ${k ** 4} is ${k * k} squared.`,
      explanation: [
        `Factoring means rewriting as a product, things multiplied. First take out ${c}, the largest number that divides both terms: $${expr} = ${c}(x^4 - ${k ** 4})$.`,
        `A difference of squares, one square minus another, factors as $a^2 - b^2 = (a - b)(a + b)$. Here $x^4 = (x^2)^2$ and $${k ** 4} = ${k * k}^2$.`,
        `So $x^4 - ${k ** 4} = (x^2 - ${k * k})(x^2 + ${k * k})$.`,
        `$x^2 - ${k * k}$ is again a difference of squares: $(x - ${k})(x + ${k})$. The sum $x^2 + ${k * k}$ does not factor with whole numbers.`,
        `The fully factored form is $${expr} = ${prod(c, [bin(-k), bin(k), sumK])}$.`,
      ],
    });
  },
});

/* ------------------------------------------------ cubic quotient */
export const cubicQuotientFactored = chainFamily({
  template: cubicQuotientFactoredTemplate,
  axes: { lead: defineAxis("lead", ["two", "three", "five"] as const) },
  model: (r: R, ax) => {
    const a = ax.lead === "two" ? 2 : ax.lead === "three" ? 3 : 5;
    const b = r(-5, 5);
    const m = r(-5, 5);
    const n = r(-5, 5);
    if (!b || !m || !n || m === n || m === -n) fail();
    return { a, b, m, n };
  },
  variant: (m) => `lead-${m.a}`,
  render: (m, _ax, r) => {
    const { a, b, m: p, n: q } = m;
    // numerator = (a x + b)(x - p)(x - q)
    const quad = [1, -(p + q), p * q];
    const num = [
      a * quad[0]!,
      a * quad[1]! + b * quad[0]!,
      a * quad[2]! + b * quad[1]!,
      b * quad[2]!,
    ];
    const lin = `${a}x ${b < 0 ? "-" : "+"} ${Math.abs(b)}`;
    const lab = (s: string) => `$${s}$`;
    const options: ChoiceOption[] = [
      { label: lab(`${bin(-p)}${bin(-q)}`), correct: true },
      {
        label: lab(`${bin(p)}${bin(q)}`),
        feedback: `Each factor $(x - r)$ has a zero at $x = r$. Check by multiplying: $${bin(p)}${bin(q)}$ has the opposite signs.`,
      },
      {
        label: lab(`${a}${bin(-p)}${bin(-q)}`),
        feedback: `The leading coefficient ${a} of the cubic comes from the divisor $${lin}$, so it cancels and does not stay in the quotient.`,
      },
      {
        label: lab(`${bin(-p)}${bin(q)}`),
        feedback: `Only one sign is changed here; multiplying the two factors gives a middle term of $${mx(q - p)}$, not $${mx(-(p + q))}$.`,
      },
    ];
    return choiceSurface(r, {
      prompt: `Which expression is equivalent to $\\frac{${polyTex(num)}}{${lin}}$, where $${lin} \\ne 0$?`,
      label: "Choose the expression",
      options,
      hint: `Divide $${polyTex(num)}$ by $${lin}$ using long division or by checking that $${lin}$ is a factor, then factor the quadratic quotient.`,
      explanation: [
        `A cubic has $x^3$ as its highest power. Dividing it by $${lin}$ means finding what $${lin}$ must be multiplied by to give it.`,
        `Long division gives the quotient, the result of dividing: $${polyTex(quad)}$, with remainder 0. So $${lin}$ is a factor.`,
        `To factor $x^2 + bx + c$, find two numbers that multiply to $c$ and add to $b$, the number multiplying $x$.`,
        `${-p} and ${-q} multiply to ${p * q} and add to ${-(p + q)}, so $${polyTex(quad)} = ${bin(-p)}${bin(-q)}$.`,
        `The quotient in factored form is $${bin(-p)}${bin(-q)}$.`,
      ],
    });
  },
});

/* ------------------------------------------------ complete square steps */
interface Step {
  text: string;
  poly: number[] | null; // equivalent a'x^2+b'x+c' = 0, null for a zero-product conclusion
  valid: boolean;
  reason: string;
}
export function completeSquareSteps(a: number, b: number, c: number): Step[] {
  const lhs2 = polyTex([a, b, 0]);
  const sign = (v: number) => (v < 0 ? "-" : "+");
  return [
    {
      text: `$${polyTex([1, b / a, c / a])} = 0$`,
      poly: [1, b / a, c / a],
      valid: true,
      reason: `dividing every term by ${a} keeps the same solutions`,
    },
    {
      text: `$${lhs2} = ${-c}$`,
      poly: [a, b, c],
      valid: true,
      reason: `subtracting ${c} from both sides keeps the same solutions`,
    },
    {
      text: `$${lhs2} = ${c}$`,
      poly: [a, b, -c],
      valid: false,
      reason: `the constant ${c} changes sign when it moves to the other side, giving ${-c}`,
    },
    {
      text: `$${polyTex([1, b, c])} = 0$`,
      poly: [1, b, c],
      valid: false,
      reason: `every term, including the constant, must be divided by ${a}; here only the first term was`,
    },
    {
      text: `$x(${a}x ${sign(b)} ${Math.abs(b)}) = ${-c}$, so $x = ${-c}$ or $${a}x ${sign(b)} ${Math.abs(b)} = ${-c}$`,
      poly: null,
      valid: false,
      reason:
        "the zero-product property applies only when the product equals 0, not another number",
    },
  ];
}
const roman = ["I", "II", "III"];
const setLabel = (idx: number[]) =>
  idx.length === 3
    ? "All three steps are correct"
    : idx.length === 1
      ? `Only step ${roman[idx[0]!]} is correct`
      : `Only steps ${roman[idx[0]!]} and ${roman[idx[1]!]} are correct`;
export const completeSquareFirstSteps = chainFamily({
  template: completeSquareFirstStepsTemplate,
  axes: {},
  model: (r: R) => {
    const a = pick(r, [2, 3, 4] as const);
    const b = a * r(1, 4) * (r(0, 1) ? 1 : -1);
    const c = a * r(1, 5) * (r(0, 1) ? 1 : -1);
    const all = completeSquareSteps(a, b, c);
    const pickIdx = shuffle(r, [0, 1, 2, 3, 4]).slice(0, 3);
    const steps = pickIdx.map((i) => all[i]!);
    const valid = steps.map((s, i) => (s.valid ? i : -1)).filter((i) => i >= 0);
    if (!valid.length || valid.length === 3) fail();
    return { a, b, c, steps, valid };
  },
  variant: (m) => `valid-${m.valid.length}`,
  render: (m, _ax, r) => {
    const { a, b, c, steps, valid } = m;
    const key = valid.join("");
    const subsets: number[][] = [
      [0],
      [1],
      [2],
      [0, 1],
      [0, 2],
      [1, 2],
      [0, 1, 2],
    ];
    const wrong = shuffle(
      r,
      subsets.filter((s) => s.join("") !== key),
    ).slice(0, 3);
    const options: ChoiceOption[] = [{ label: setLabel(valid), correct: true }];
    for (const s of wrong) {
      const bad = [0, 1, 2].filter((i) =>
        s.includes(i) ? !steps[i]!.valid : steps[i]!.valid,
      );
      const i = bad[0]!;
      options.push({
        label: setLabel(s),
        feedback: steps[i]!.valid
          ? `Step ${roman[i]} is correct: ${steps[i]!.reason}.`
          : `Step ${roman[i]} is not correct: ${steps[i]!.reason}.`,
      });
    }
    return choiceSurface(r, {
      prompt: `A student begins to solve $${polyTex([a, b, c])} = 0$ and considers three first steps. Step I: ${steps[0]!.text}. Step II: ${steps[1]!.text}. Step III: ${steps[2]!.text}. Which choice describes the correct steps? A correct step leaves the solutions unchanged.`,
      label: "Choose the statement",
      options,
      hint: `For each step, compare it with $${polyTex([a, b, c])} = 0$: did the same operation happen to every term, and did the constant ${c} change sign when it moved? Test the steps one at a time.`,
      explanation: [
        "A correct step does the same thing to both sides, so the new equation has exactly the same solutions.",
        ...steps.map(
          (s, i) =>
            `Step ${roman[i]} is ${s.valid ? "correct" : "not correct"}: ${s.reason}.`,
        ),
        `So the correct steps are ${
          steps.some((s) => s.valid)
            ? steps
                .map((s, i) => (s.valid ? `Step ${roman[i]}` : ""))
                .filter(Boolean)
                .join(" and ")
            : "none of them"
        }.`,
      ],
    });
  },
});

/* ------------------------------------------------ exponential points */
export const exponentialPointsStatement = chainFamily({
  template: exponentialPointsStatementTemplate,
  axes: {},
  model: (r: R) => ({ T: r(2, 5), A: pick(r, [10, 20, 40, 50] as const) }),
  variant: (m) => `t-${m.T}`,
  render: (m, _ax, r) => {
    const { T, A } = m;
    const pts = [
      [0, A],
      [T, 2 * A],
      [2 * T, 4 * A],
    ] as const;
    const lab = (s: string) => `$${s}$`;
    const options: ChoiceOption[] = [
      {
        label: lab(
          `\\text{doubles every } ${T} \\text{ units: } y = ${A}\\cdot 2^{x/${T}}`,
        ),
        correct: true,
      },
      {
        label: lab(
          `\\text{doubles every } ${2 * T} \\text{ units: } y = ${A}\\cdot 2^{x/${2 * T}}`,
        ),
        feedback: `From $(${T}, ${2 * A})$ to $(${2 * T}, ${4 * A})$ the value doubles in ${T} units, not ${2 * T}.`,
      },
      {
        label: lab(`\\text{doubles every unit: } y = ${A}\\cdot 2^{x}`),
        feedback: `At $x = 1$ this model gives ${2 * A}, but the graph shows ${2 * A} only at $x = ${T}$.`,
      },
      {
        label: lab(`\\text{grows linearly: } y = ${A} + ${A / T}x`),
        feedback: `A linear model adds the same amount in equal steps. Here the value rises by ${A}, then by ${2 * A}, so the growth is not constant.`,
      },
    ];
    const plot = graph({
      x: [0, 3 * T],
      y: [0, 5 * A],
      grid: [1, A],
      tick: [T, A],
      aspect: 1,
      axisNames: ["x", "y"],
    });
    let g = plot;
    for (const [x, y] of pts) g = g.point(x, y, undefined, { color: "accent" });
    const surface = choiceSurface(r, {
      prompt: `Three points of an exponential model are graphed: $(0, ${A})$, $(${T}, ${2 * A})$ and $(${2 * T}, ${4 * A})$. Which statement is true?`,
      label: "Choose the statement",
      options,
      hint: `Compare the $y$-values at equal spacing: ${A}, ${2 * A} and ${4 * A}, at $x = 0, ${T}, ${2 * T}$. Find the factor by which the value is multiplied each time $x$ increases by ${T}.`,
      explanation: [
        `An exponential model multiplies by the same factor over equal steps of $x$. So compare the points ${T} apart.`,
        `From $(0, ${A})$ to $(${T}, ${2 * A})$ the value is multiplied by 2, and from $(${T}, ${2 * A})$ to $(${2 * T}, ${4 * A})$ it is multiplied by 2 again.`,
        `The value at $x = 0$, ${A}, is the starting amount. The exponent $x/${T}$ counts how many ${T}-unit steps have passed.`,
        `So the value doubles every ${T} units, and the model is $y = ${A}\\cdot 2^{x/${T}}$.`,
      ],
    });
    return (
      surface && {
        ...surface,
        figure: { kind: "scene" as const, scene: sceneOf(g).build(CARD) },
      }
    );
  },
});

/* ------------------------------------------------ rational = abs count */
export function countRationalAbs(
  a: number,
  h: number,
  k: number,
  p: number,
  q: number,
): { count: number; roots: number[] } | null {
  const roots: number[] = [];
  for (const s of [1, -1]) {
    const A = s;
    const B = -s * h - s * p + q - k;
    const C = s * p * h - q * h - a + k * h;
    const D = B * B - 4 * A * C;
    if (D < 0) continue;
    if (D === 0) return null;
    const sq = Math.sqrt(D);
    for (const root of [(-B + sq) / (2 * A), (-B - sq) / (2 * A)]) {
      if (Math.abs(root - h) < 1e-6) return null;
      if (Math.abs(root - p) < 1e-6) return null;
      if (s === 1 ? root > p : root < p) roots.push(root);
    }
  }
  return { count: roots.length, roots };
}
interface RationalAbsModel {
  a: number;
  h: number;
  k: number;
  p: number;
  q: number;
  count: number;
  /** Version 3: the power of x − h under the fraction, the meeting points,
   * and whether the graphs are drawn. */
  power?: 1 | 2;
  roots?: number[];
  drawn?: boolean;
}
/** Where a/(x − h)^power + k meets |x − p| + q, or null when a crossing is too
 * near another, a near miss or the edge of the drawn window to read. Beyond
 * |x| = 12 the V is above every curve drawn here. */
export function readableMeetings(
  m: Pick<RationalAbsModel, "a" | "h" | "k" | "p" | "q">,
  power: 1 | 2,
): number[] | null {
  const gap = (x: number) =>
    m.a / (x - m.h) ** power + m.k - (Math.abs(x - m.p) + m.q);
  const roots: number[] = [];
  const step = 0.02;
  for (const [lo, hi] of [
    [-12, m.h],
    [m.h, 12],
  ] as const) {
    // Offset by half a step, so no sample is the pole.
    const xsOf = Array.from(
      { length: Math.round((hi - lo) / step) },
      (_, i) => lo + (i + 0.5) * step,
    );
    const d = xsOf.map(gap);
    for (let i = 1; i < d.length; i++) {
      if (d[i - 1]! * d[i]! <= 0) {
        roots.push((xsOf[i - 1]! + xsOf[i]!) / 2);
        continue;
      }
      const next = d[i + 1];
      const near =
        next !== undefined &&
        Math.abs(d[i]!) <= Math.abs(d[i - 1]!) &&
        Math.abs(d[i]!) <= Math.abs(next) &&
        d[i]! * next > 0;
      if (near && Math.abs(d[i]!) < 0.4) return null;
    }
  }
  if (
    roots.some(
      (x, i) =>
        Math.abs(x) > 6.5 ||
        Math.abs(Math.abs(x - m.p) + m.q) > 6.5 ||
        (i > 0 && x - roots[i - 1]! < 0.6),
    )
  )
    return null;
  return roots;
}
/** The answer is drawn first, so each of 0, 1, 2 and 3 is as likely. A simple
 * pole gives an odd number of meetings with the V and a squared one an even
 * number, so the power follows the answer. */
function countedModel(r: R): RationalAbsModel {
  const count = r(0, 3);
  const drawn = r(0, 1) === 0;
  const power = count % 2 ? 1 : 2;
  for (let attempt = 0; attempt < 600; attempt++) {
    const m = {
      a: (r(0, 1) ? 1 : -1) * r(1, 6),
      h: r(-3, 3),
      k: r(-3, 3),
      p: r(-3, 3),
      q: r(-3, 3),
    };
    const roots = readableMeetings(m, power);
    if (roots?.length === count) return { ...m, count, power, roots, drawn };
  }
  return fail();
}
function countedSurface(m: RationalAbsModel, r: R) {
  const { a, h, k, p, q, count, power, roots, drawn } = m;
  const constant = (v: number) =>
    v === 0 ? "" : ` ${v < 0 ? "-" : "+"} ${Math.abs(v)}`;
  const bottom =
    power === 1 ? xs(-h) : h === 0 ? "x^2" : `\\left(${xs(-h)}\\right)^2`;
  const left = `${a < 0 ? "-" : ""}\\frac{${Math.abs(a)}}{${bottom}}${constant(k)}`;
  const right = `|${xs(-p)}|${constant(q)}`;
  const times = (n: number) =>
    n === 1 ? "once" : n === 2 ? "twice" : `${n} times`;
  const at = (values: number[]) =>
    values.length
      ? `meet ${times(values.length)}, near ${values.map((x) => `$x = ${Number(x.toFixed(1))}$`).join(values.length > 2 ? ", " : " and ")}`
      : "do not meet";
  const before = roots!.filter((x) => x < h),
    after = roots!.filter((x) => x > h);
  const surface = choiceSurface(r, {
    prompt: drawn
      ? `The graphs of $y = ${left}$ and $y = ${right}$ are shown. How many solutions does the equation $${left} = ${right}$ have?`
      : `How many real solutions does the equation $${left} = ${right}$ have?`,
    label: "Choose the number of solutions",
    options: [
      { label: `${count}`, correct: true },
      ...shuffle(
        r,
        [0, 1, 2, 3].filter((n) => n !== count),
      ).map((n) => ({
        label: `${n}`,
        feedback:
          n > count
            ? `The two graphs ${count === 0 ? "never meet" : `meet at only ${count} point${count === 1 ? "" : "s"}`}. Branches that come close to each other are not solutions unless they meet.`
            : `The two graphs meet at ${count} point${count === 1 ? "" : "s"}. Look on both sides of the asymptote $x = ${h}$, and on both sides of the corner of the V-shaped graph.`,
      })),
    ],
    hint: `${drawn ? "Follow" : "Sketch"} the two graphs. The left side has a vertical asymptote at $x = ${h}$ and levels off near $y = ${k}$. The right side is V-shaped, with its corner at $(${p}, ${q})$. Count the points where they meet, first left of the asymptote and then right of it.`,
    explanation: [
      "A solution is a value of $x$ that gives both sides the same value. That is a point where the graphs of the two sides meet.",
      `The left side has no value at $x = ${h}$, where its denominator is 0, so its graph has two branches. ${
        power === 2
          ? `The square is positive on both sides of ${h}, so both branches run ${a > 0 ? "up" : "down"} beside the asymptote.`
          : `Beside the asymptote one branch runs up and the other runs down.`
      }`,
      `Left of $x = ${h}$ the graphs ${at(before)}. Right of it they ${at(after)}.`,
      `To check with algebra, replace $|${xs(-p)}|$ by $${xs(-p)}$ for $x \\ge ${p}$ and by its opposite for $x < ${p}$. Multiply both sides by $${bottom}$, solve, and keep only the roots that belong to the case.`,
      `The equation has ${count} solution${count === 1 ? "" : "s"}.`,
    ],
  });
  if (!surface || !drawn) return surface;
  const curve =
    power === 1
      ? fn.rational([k, a - k * h], [1, -h])
      : fn.rational([k, -2 * k * h, a + k * h * h], [1, -2 * h, h * h]);
  const g = graph({
    x: [-8, 8],
    y: [-8, 8],
    grid: 1,
    tick: 2,
    aspect: 1,
    axisNames: ["x", "y"],
  })
    .curve(curve, { color: "accent" })
    .curve(fn.abs(1, p, q), { color: "warm" });
  return {
    ...surface,
    figure: { kind: "scene" as const, scene: sceneOf(g).build(CARD) },
  };
}
export const rationalAbsCount = chainFamily({
  template: rationalAbsCountTemplate,
  axes: {},
  model: (r: R): RationalAbsModel => {
    if (wordingSince(3)) return countedModel(r);
    const a = (r(0, 1) ? 1 : -1) * r(1, 6);
    const h = r(-3, 3);
    const k = r(-3, 3);
    const p = r(-3, 3);
    const q = r(-3, 3);
    const res = countRationalAbs(a, h, k, p, q);
    if (!res) fail();
    if (
      res!.roots.some(
        (x) => Math.abs(x) > 6.5 || Math.abs(Math.abs(x - p) + q) > 6.5,
      )
    )
      fail();
    return { a, h, k, p, q, count: res!.count };
  },
  variant: (m) => `count-${m.count}`,
  render: (m, _ax, r) => {
    if (m.power) return countedSurface(m, r);
    const { a, h, k, p, q, count } = m;
    const others = shuffle(
      r,
      [0, 1, 2, 3, 4].filter((n) => n !== count),
    ).slice(0, 3);
    const lab = (n: number) => `${n}`;
    const options: ChoiceOption[] = [
      { label: lab(count), correct: true },
      ...others.map((n) => ({
        label: lab(n),
        feedback: `Count the points where the two graphs meet: there ${count === 1 ? "is" : "are"} ${count}, not ${n}. Each meeting point is one solution.`,
      })),
    ];
    const left = `\\frac{${a}}{${xs(-h)}}${k === 0 ? "" : ` ${k < 0 ? "-" : "+"} ${Math.abs(k)}`}`;
    const right = `|${xs(-p)}|${q === 0 ? "" : ` ${q < 0 ? "-" : "+"} ${Math.abs(q)}`}`;
    const g = graph({
      x: [-8, 8],
      y: [-8, 8],
      grid: 1,
      tick: 2,
      aspect: 1,
      axisNames: ["x", "y"],
    })
      .curve(fn.rational([k, a - k * h], [1, -h]), { color: "accent" })
      .curve(fn.abs(1, p, q), { color: "warm" });
    const surface = choiceSurface(r, {
      prompt: `The graphs of $y = ${left}$ and $y = ${right}$ are shown. How many solutions does the equation $${left} = ${right}$ have?`,
      label: "Choose the number of solutions",
      options,
      hint: `A solution is a point where the graph of $y = ${left}$ meets the graph of $y = ${right}$. The first graph has a vertical asymptote at $x = ${h}$; count the meeting points on each side of it.`,
      explanation: [
        `The absolute value splits into $x \\ge ${p}$ and $x < ${p}$. In each case, multiply both sides by $${xs(-h)}$ to get a quadratic.`,
        `Solve each quadratic and keep only the roots that satisfy the case's condition and are not ${h}.`,
        `Each solution is an $x$ where the two graphs meet, so the count matches the crossing points in the picture.`,
        `The equation has ${count} solution${count === 1 ? "" : "s"}.`,
      ],
    });
    return (
      surface && {
        ...surface,
        figure: { kind: "scene" as const, scene: sceneOf(g).build(CARD) },
      }
    );
  },
});

export const regentsAlgebraTwoReasoningTemplates = [
  studyDesignClassifyTemplate,
  quarticFactoredFormTemplate,
  cubicQuotientFactoredTemplate,
  completeSquareFirstStepsTemplate,
  exponentialPointsStatementTemplate,
  rationalAbsCountTemplate,
];
export const regentsAlgebraTwoReasoningGenerate = dispatch(
  regentsAlgebraTwoReasoningTemplates,
  {
    "study-design-classify": (s) => studyDesignClassify.generate(s).problem,
    "quartic-factored-form": (s) => quarticFactoredForm.generate(s).problem,
    "cubic-quotient-factored": (s) => cubicQuotientFactored.generate(s).problem,
    "complete-square-first-steps": (s) =>
      completeSquareFirstSteps.generate(s).problem,
    "exponential-points-statement": (s) =>
      exponentialPointsStatement.generate(s).problem,
    "rational-abs-solution-count": (s) => rationalAbsCount.generate(s).problem,
  },
);
