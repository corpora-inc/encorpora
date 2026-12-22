import { chainFamily, dispatch, gcd, pick } from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import type { ClauseSurface } from "./clause-kit";
import { choiceTask, need, notPrinted, type Wrong } from "./test-gaps/kit";
import { joined, plus, quadratic, ratio } from "./test-gaps/terms";
import { defineAxis } from "./variation/axes";

/**
 * Two expressions that are equal for every x have the same number in front
 * of each power (A-SSE.A.2; SAT and ACT items with an unknown constant).
 */
export const matchCoefficientsTemplate: TemplateMetadata = {
  id: "match-coefficients",
  version: 1,
  title: "Find a number by matching two equal expressions",
  skillId: "expression-structure",
  gradeBand: "9–12",
  difficultyOffset: 0.4,
  requiredResponseCapability: "single-choice-v1",
  hasNumericVariants: true,
  description:
    "Two forms of one expression are equal for every value of the letter. Match them term by term to find an unknown number, or to see what must be an integer.",
};
const axes = {
  ask: defineAxis(
    "ask",
    ["square", "multiplier", "middle", "integer", "factor"],
    {
      weights: [3, 2, 3, 3, 3],
    },
  ),
};
const LETTERS = ["x", "y", "t"] as const;

function typed(s: {
  prompt: string;
  n: number;
  d?: number;
  of: string;
  hint: string;
  explanation: string[];
}): ClauseSurface {
  const g = gcd(s.n, s.d ?? 1);
  const [n, d] = [s.n / g, (s.d ?? 1) / g];
  if (d === 1) notPrinted(n, s.prompt, s.hint);
  return {
    prompt: s.prompt,
    response: {
      kind: "fraction",
      label: `Value of ${s.of} (fraction, decimal, or whole number)`,
    },
    answer: d === 1 ? `${n}` : `${n}/${d}`,
    hint: s.hint,
    explanation: s.explanation,
  };
}
const same =
  "The two forms are equal for every value of the letter. So the numbers in front of each power must be equal too.";

export const matchCoefficients = chainFamily({
  template: matchCoefficientsTemplate,
  axes,
  model: (r) => ({ x: pick(r, LETTERS), k: pick(r, ["k", "c", "n"]) }),
  variant: () => "match",
  render: ({ x, k }, { ask }, r) => {
    if (ask === "square") {
      const a = pick(r, [1, 1, 1, 2, 3, 4, 5]);
      const v = r(3, 15);
      need(gcd(a, v) === 1);
      const s = r(0, 1) ? 1 : -1;
      const inner = `${a === 1 ? "" : a}${x} ${s > 0 ? "+" : "-"} ${k}`;
      const out = quadratic(a * a, s * 2 * a * v, v * v, x);
      const mid = 2 * a * v;
      if (r(0, 1))
        return typed({
          prompt: `The expressions $(${inner})^2$ and $${out}$ are equal for all values of $${x}$, where $${k}$ is a positive constant. What is the value of $${k}$?`,
          n: v,
          of: k,
          hint: `Multiply out $(${inner})^2$. The term with $${x}$ alone appears twice. Match it with $${joined([[s * mid, x]])}$.`,
          explanation: [
            `Multiply out: $(${inner})^2 = ${a === 1 ? "" : a * a}${x}^2 ${s > 0 ? "+" : "-"} ${2 * a}${k}${x} + ${k}^2$.`,
            same,
            `Match the terms with $${x}$: $${2 * a}${k} = ${mid}$, so $${k} = ${v}$. Check the last term: $${v}^2 = ${v * v}$.`,
          ],
        });
      const c = (n: number) => `$${n}$`;
      const wrong: Wrong[] = [
        {
          label: c(mid),
          feedback: `The middle term of the square is $${2 * a}${k}${x}$, not $${k}${x}$.`,
        },
        {
          label: c(v * v),
          feedback: `The last term of the square is $${k}^2$, not $${k}$.`,
        },
        {
          label: c(2 * v),
          feedback: `Match the middle terms again: $${2 * a}${k} = ${mid}$.`,
        },
        {
          label: c(4 * v),
          feedback: `Divide ${mid} by $${2 * a}$. Do not multiply.`,
        },
        {
          label: c(v + 1),
          feedback: `Check it: $${v + 1}^2$ is not ${v * v}.`,
        },
        {
          label: c(v - 1),
          feedback: `Check it: $${v - 1}^2$ is not ${v * v}.`,
        },
      ];
      return choiceTask(r, {
        prompt: `For what positive value of $${k}$ is $(${inner})^2 = ${out}$ true for all values of $${x}$?`,
        correct: c(v),
        wrong,
        hint: `Multiply out $(${inner})^2$. How many times does the product of the two terms appear? Match it with $${joined([[s * mid, x]])}$.`,
        explanation: [
          `Multiply out: $(${inner})^2 = ${a === 1 ? "" : a * a}${x}^2 ${s > 0 ? "+" : "-"} ${2 * a}${k}${x} + ${k}^2$.`,
          same,
          `Match the terms with $${x}$: $${2 * a}${k} = ${mid}$, so $${k} = ${v}$. Check: $${v}^2 = ${v * v}$.`,
        ],
      });
    }
    if (ask === "multiplier") {
      // m x^p (u x + w) written as k x^p (g u x + g w): k = m / g.
      const [u, w] = [r(1, 6), r(1, 9) * (r(0, 1) ? 1 : -1)];
      need(gcd(u, w) === 1);
      const [m, g] = [r(2, 15), r(2, 9)];
      need(m !== g && gcd(m, g) < g);
      const [p, step] = [r(1, 3), r(1, 2)];
      const X = (e: number) => (e === 0 ? "" : e === 1 ? x : `${x}^${e}`);
      const left = joined([
        [m * u, X(p + step)],
        [m * w, X(p)],
      ]);
      const inner = joined([
        [g * u, X(step)],
        [g * w, ""],
      ]);
      return typed({
        prompt: `The expression $${left}$ is equivalent to $${k}${X(p)}(${inner})$, where $${k}$ is a constant. What is the value of $${k}$?`,
        n: m,
        d: g,
        of: k,
        hint: `Multiply $${k}${X(p)}$ by the first term in the parentheses. The result must equal $${joined([[m * u, X(p + step)]])}$.`,
        explanation: [
          `Multiply out: $${k}${X(p)}(${inner})$ has the terms $${g * u}${k}${X(p + step)}$ and $${g * w}${k}${X(p)}$.`,
          same,
          `Match the first terms: $${g * u}${k} = ${m * u}$, so $${k} = ${ratio(m, g)}$.`,
          `The second terms agree: $${g * w} \\times ${ratio(m, g)} = ${m * w}$.`,
        ],
      });
    }
    if (ask === "middle") {
      // (a x + m)(b x + c) with the last number known and m, n unknown.
      const [a, b] = [r(1, 5), r(1, 4)];
      const c = r(2, 9) * (r(0, 1) ? 1 : -1);
      const m = r(2, 9) * (r(0, 1) ? 1 : -1);
      const n = a * c + b * m;
      need(n !== 0 && gcd(a, m) === 1 && gcd(b, c) === 1);
      const A = a === 1 ? "" : a;
      const B = b === 1 ? "" : b;
      return typed({
        prompt: `In the equation $(${A}${x} + m)(${B}${x}${plus(c)}) = ${a * b === 1 ? "" : a * b}${x}^2 + n${x}${plus(m * c)}$, $m$ and $n$ are constants. The equation is true for all values of $${x}$. What is the value of $n$?`,
        n,
        of: "n",
        hint: `Start with the last terms: $m$ times $${c}$ must be $${m * c}$. Then multiply out to find the terms with $${x}$.`,
        explanation: [
          same,
          `Match the last terms: $m \\times ${c < 0 ? `(${c})` : c} = ${m * c}$, so $m = ${m}$.`,
          `The terms with $${x}$ come from two products: $${a === 1 ? "" : a}${x} \\times ${c < 0 ? `(${c})` : c}$ and $m \\times ${B}${x}$.`,
          `So $n = ${a * c}${plus(b * m)} = ${n}$.`,
        ],
      });
    }
    if (ask === "integer") {
      const [h, j] = [r(2, 5), r(2, 9)];
      const kk = r(2, 11) * (r(0, 2) ? -1 : 1);
      const lead = h;
      const last = kk * j;
      const size = Math.abs(last);
      need(size > lead && size % lead !== 0 && gcd(h, kk) === 1);
      // (h x + k)(x + j): h is the leading number, and k·j is the last one.
      const form = `(h${x} + k)(${x} + j)`;
      const F = (p: string, q: string) => `$\\frac{${p}}{${q}}$`;
      const byLast = r(0, 1) === 1;
      const letters = byLast ? pick(r, ["k", "j"]) : "h";
      const right = byLast ? F(`${size}`, letters) : F(`${lead}`, "h");
      const why = {
        last: `Matching the last terms gives $kj = ${last}$. With $k$ and $j$ integers, each of them divides ${size} with no remainder.`,
        first: `Matching the first terms gives $h = ${lead}$. It need not divide ${size} or $b$.`,
        b: `Matching the middle terms gives $b = hj + k$. That need not be a multiple of $h$, $k$ or $j$.`,
        lead: `Nothing makes $k$ or $j$ divide ${lead}. They divide ${size}.`,
      };
      const wrong: Wrong[] = [
        { label: F("b", "h"), feedback: why.b },
        { label: F("b", "k"), feedback: why.b },
        { label: F("b", "j"), feedback: why.b },
        { label: F(`${size}`, "h"), feedback: why.first },
        { label: F(`${lead}`, "k"), feedback: why.lead },
        { label: F(`${lead}`, "j"), feedback: why.lead },
      ];
      return choiceTask(r, {
        prompt: `The expression $${lead}${x}^2 + b${x}${plus(last)}$ can be written as $${form}$, where $h$, $k$ and $j$ are integer constants and $b$ is a constant. Which of these must be an integer?`,
        correct: right,
        wrong,
        hint: `Multiply out $${form}$. Match the terms with $${lead}${x}^2$, with $b${x}$ and with $${last}$. What do $h$, $k$ and $j$ multiply to make?`,
        explanation: [
          `Multiply out: $${form} = h${x}^2 + (hj + k)${x} + kj$.`,
          byLast
            ? why.last
            : `Matching the first terms gives $h = ${lead}$, so ${right} is 1, an integer.`,
          byLast
            ? `So ${right} must be an integer. The others are integers only for some values.`
            : "The others are integers only for some values.",
        ],
      });
    }
    // Which quadratic has a factor a x + k for a positive integer k?
    const a = pick(r, [2, 3, 5]);
    const kk = r(1, 9);
    need(gcd(a, kk) === 1);
    const other = r(1, 7) * (r(0, 1) ? 1 : -1);
    const lead = a * pick(r, [1, 2, 3]);
    const p = lead / a;
    const make = (m: number, n: number): [number, number, number] => [
      lead,
      a * n + p * m,
      m * n,
    ];
    const right = make(kk, other);
    const root = ([A, B, C]: readonly number[]) => {
      // A x² + B x + C is 0 at x = -m/a for some whole m from 1 to 400?
      for (let m = 1; m <= 400; m++)
        if (A! * m * m - B! * a * m + C! * a * a === 0) return m;
      return 0;
    };
    const near = Array.from({ length: 12 }, (): [number, number, number] => [
      lead,
      right[1] + r(-9, 9),
      right[2] + r(-9, 9),
    ]).filter((q) => q[1] !== 0 && q[2] !== 0 && root(q) === 0);
    need(near.length >= 4 && root(right) === kk && right[1] !== 0);
    const show = (q: readonly number[]) =>
      `$${quadratic(q[0]!, q[1]!, q[2]!, x)}$`;
    const wrong: Wrong[] = near.slice(0, 6).map((q) => ({
      label: show(q),
      feedback: `Write it as $(${a}${x} + k)(${p === 1 ? "" : p}${x} + m)$. No positive integer $k$ gives both the middle term and the last term.`,
    }));
    return choiceTask(r, {
      prompt: `Which expression has a factor of the form $${a}${x} + k$, where $k$ is a positive integer?`,
      correct: show(right),
      wrong,
      hint: `If $${a}${x} + k$ is a factor, the other factor starts with $${p === 1 ? "" : p}${x}$. Call it $${p === 1 ? "" : p}${x} + m$. What must $k$ and $m$ multiply to?`,
      explanation: [
        `Such an expression equals $(${a}${x} + k)(${p === 1 ? "" : p}${x} + m) = ${lead}${x}^2 + (${a}m + ${p === 1 ? "" : p}k)${x} + km$.`,
        `For ${show(right)}, match the terms: $km = ${right[2]}$ and $${a}m + ${p === 1 ? "" : p}k = ${right[1]}$.`,
        `The numbers $k = ${kk}$ and $m = ${other}$ fit both. So the factor is $${a}${x} + ${kk}$.`,
        "For the other expressions no positive integer $k$ fits both.",
      ],
    });
  },
});

export const matchCoefficientsTemplates = [matchCoefficientsTemplate] as const;
export const generateMatchCoefficients = dispatch(matchCoefficientsTemplates, {
  "match-coefficients": (seed) => matchCoefficients.generate(seed).problem,
});
