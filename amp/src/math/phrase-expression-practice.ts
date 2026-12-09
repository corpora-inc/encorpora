import { createHash } from "node:crypto";
import type { GeneratedProblem } from "./contracts";
import { random, shuffle, type Random } from "./distribution-practice";
import { evaluate, parseLine, rfEq } from "./expression";
import { fieldsWork, tex, workSurface } from "./structured-work-kit";
import { defineAxis } from "./variation/axes";

/**
 * Phrase translation on `show-work-box-cost`. The task axis is drawn on its
 * own stream. Legacy (and every version below `since`) never calls this file,
 * so the coupon generator keeps its original random stream.
 *
 * A power coefficient is not used here. "Half" is the one rational
 * coefficient, written as division by 2.
 */
export const phraseTaskAxes = {
  task: defineAxis("task", ["legacy", "operation-phrases"] as const, {
    legacy: "legacy",
    silentLegacy: true,
    since: 2,
    weights: [2, 3],
  }),
} as const;

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const LETTERS = ["n", "p", "x", "y"] as const;
type Letter = (typeof LETTERS)[number];

type Kind =
  | "subtract-from"
  | "less-than"
  | "quotient-var-first"
  | "quotient-num-first"
  | "sum"
  | "product"
  | "twice-sum"
  | "half-sum"
  | "times-difference"
  | "times-sum"
  | "divide-difference"
  | "more-than-times";

const ORDER_SENSITIVE: readonly Kind[] = [
  "subtract-from",
  "less-than",
  "quotient-var-first",
  "quotient-num-first",
];
const GROUPED: readonly Kind[] = [
  "twice-sum",
  "half-sum",
  "times-difference",
  "times-sum",
  "divide-difference",
];
const OTHER: readonly Kind[] = ["sum", "product", "more-than-times"];

interface Phrase {
  kind: Kind;
  label: string;
  variable: Letter;
  value: string;
  lines: string[];
}

const show = (value: string, variable: string) =>
  tex(value, { variables: [variable], powers: true });

const same = (a: string, b: string, variable: string) => {
  const options = { variables: [variable], powers: true };
  const left = parseLine(a, options);
  const right = parseLine(b, options);
  if (!left.ok || !right.ok || left.line.parts.length !== 1) return false;
  const part = left.line.parts[0]!;
  const other = right.line.parts[0]!;
  if (part.op || other.op) return false;
  return rfEq(evaluate(part.left), evaluate(other.left));
};

function phrase(kind: Kind, variable: Letter, r: Random): Phrase {
  const n = r(2, 12);
  const k = r(2, 12);
  const v = `$${variable}$`;
  if (kind === "subtract-from") {
    const value = `${n}-${variable}`;
    return {
      kind,
      label: `Subtract ${v} from ${n}`,
      variable,
      value,
      lines: [
        `Subtract ${v} from ${n} starts at ${n} and takes ${v} away: $${show(value, variable)}$.`,
        `$${show(`${variable}-${n}`, variable)}$ takes ${n} away from ${v}. Subtraction does not turn around.`,
      ],
    };
  }
  if (kind === "less-than") {
    const value = `${variable}-${n}`;
    return {
      kind,
      label: `${n} less than ${v}`,
      variable,
      value,
      lines: [
        `${n} less than ${v} means ${v} with ${n} taken away: $${show(value, variable)}$.`,
        `$${show(`${n}-${variable}`, variable)}$ is ${n} with ${v} taken away. That is the other order.`,
      ],
    };
  }
  if (kind === "quotient-var-first") {
    const value = `${variable}/${n}`;
    return {
      kind,
      label: `The quotient of ${v} and ${n}`,
      variable,
      value,
      lines: [
        `Quotient means the result of division. The quotient of ${v} and ${n} divides ${v} by ${n}: $${show(value, variable)}$.`,
        `The quotient of ${n} and ${v} would be $${show(`${n}/${variable}`, variable)}$, the numbers in the other order.`,
      ],
    };
  }
  if (kind === "quotient-num-first") {
    const value = `${n}/${variable}`;
    return {
      kind,
      label: `The quotient of ${n} and ${v}`,
      variable,
      value,
      lines: [
        `Quotient means the result of division. The quotient of ${n} and ${v} divides ${n} by ${v}: $${show(value, variable)}$.`,
        `Dividing ${v} by ${n} instead gives $${show(`${variable}/${n}`, variable)}$.`,
      ],
    };
  }
  if (kind === "sum") {
    const value = `${variable}+${n}`;
    return {
      kind,
      label: `The sum of ${v} and ${n}`,
      variable,
      value,
      lines: [
        `The sum of ${v} and ${n} adds them: $${show(value, variable)}$.`,
        `Adding in either order is the same sum. Multiplying, $${show(`${n}${variable}`, variable)}$, is not that sum.`,
      ],
    };
  }
  if (kind === "product") {
    const value = `${n}${variable}`;
    return {
      kind,
      label: `The product of ${n} and ${v}`,
      variable,
      value,
      lines: [
        `The product of ${n} and ${v} multiplies them: $${show(value, variable)}$.`,
        `The order of a product does not matter. Adding, $${show(`${n}+${variable}`, variable)}$, is a sum, not a product.`,
      ],
    };
  }
  if (kind === "twice-sum") {
    const value = `2(${variable}+${n})`;
    const onlyFirst = `2${variable}+${n}`;
    const onlySecond = `${variable}+${2 * n}`;
    const squared = `${variable}^2+${n}`;
    for (const wrong of [onlyFirst, onlySecond, squared])
      if (same(value, wrong, variable))
        throw new Error(`Twice-sum distractor matches ${variable}`);
    return {
      kind,
      label: `Twice the sum of ${v} and ${n}`,
      variable,
      value,
      lines: [
        `Twice the sum doubles the whole sum. Group ${v} and ${n} first: $${show(value, variable)}$, which is $${show(`2${variable}+${2 * n}`, variable)}$.`,
        `Doubling only ${v} gives $${show(onlyFirst, variable)}$. Doubling only ${n} gives $${show(onlySecond, variable)}$. Squaring ${v} is not doubling: $${show(squared, variable)}$.`,
      ],
    };
  }
  if (kind === "half-sum") {
    const value = `(${variable}+${n})/2`;
    const onlyFirst = `${variable}/2+${n}`;
    if (same(value, onlyFirst, variable))
      throw new Error(`Half-sum distractor matches ${variable}`);
    return {
      kind,
      label: `Half the sum of ${v} and ${n}`,
      variable,
      value,
      lines: [
        `Half the sum divides the whole sum by 2: $${show(value, variable)}$.`,
        `Halving only ${v} gives $${show(onlyFirst, variable)}$. The ${n} has to be inside the half too.`,
      ],
    };
  }
  if (kind === "times-difference") {
    const value = `${k}(${variable}-${n})`;
    const onlyFirst = `${k}${variable}-${n}`;
    if (same(value, onlyFirst, variable))
      throw new Error(`Times-difference distractor matches ${variable}`);
    return {
      kind,
      label: `${k} times the difference of ${v} and ${n}`,
      variable,
      value,
      lines: [
        `${k} times the difference multiplies the whole difference: $${show(value, variable)}$, which is $${show(`${k}${variable}-${k * n}`, variable)}$.`,
        `Multiplying only ${v} gives $${show(onlyFirst, variable)}$. The ${n} is inside the difference, so ${k} multiplies it too.`,
      ],
    };
  }
  if (kind === "times-sum") {
    const value = `${k}(${variable}+${n})`;
    const onlyFirst = `${k}${variable}+${n}`;
    if (same(value, onlyFirst, variable))
      throw new Error(`Times-sum distractor matches ${variable}`);
    return {
      kind,
      label: `${k} times the sum of ${v} and ${n}`,
      variable,
      value,
      lines: [
        `${k} times the sum multiplies the whole sum: $${show(value, variable)}$, which is $${show(`${k}${variable}+${k * n}`, variable)}$.`,
        `Multiplying only ${v} gives $${show(onlyFirst, variable)}$. The ${n} stays outside that product.`,
      ],
    };
  }
  if (kind === "divide-difference") {
    const value = `(${variable}-${n})/${k}`;
    const onlySecond = `${variable}-${n}/${k}`;
    if (same(value, onlySecond, variable))
      throw new Error(`Divide-difference distractor matches ${variable}`);
    const g = gcd(n, k);
    const piece =
      k / g === 1 ? `${n / g}` : `\\frac{${n / g}}{${k / g}}`;
    return {
      kind,
      label: `Divide the difference of ${v} and ${n} by ${k}`,
      variable,
      value,
      lines: [
        `Divide the whole difference by ${k}. Group ${v} and ${n} first: $${show(value, variable)}$.`,
        `Dividing only ${n} gives $${variable}-${piece}$. That is not the difference split into ${k} equal parts.`,
      ],
    };
  }
  const factor = k === n ? (k === 12 ? 2 : k + 1) : k;
  const value = `${factor}${variable}+${n}`;
  const swapped = `${n}${variable}+${factor}`;
  const grouped = `${factor}(${variable}+${n})`;
  if (same(value, swapped, variable) || same(value, grouped, variable))
    throw new Error(`More-than-times distractor matches ${variable}`);
  return {
    kind,
    label: `${n} more than ${factor} times ${v}`,
    variable,
    value,
    lines: [
      `${factor} times ${v} comes first. ${n} more than that adds ${n} after the multiplication: $${show(value, variable)}$.`,
      `Adding before multiplying gives $${show(grouped, variable)}$. Swapping the numbers gives $${show(swapped, variable)}$.`,
    ],
  };
}

/** Three phrases: one order-sensitive, one grouped, and one more. */
export function operationPhrases(seed: string): GeneratedProblem {
  const r = random("show-work-box-cost", seed);
  const letters = shuffle(r, [...LETTERS]).slice(0, 3) as Letter[];
  const kinds: Kind[] = [
    ORDER_SENSITIVE[r(0, ORDER_SENSITIVE.length - 1)]!,
    GROUPED[r(0, GROUPED.length - 1)]!,
    r(0, 1)
      ? OTHER[r(0, OTHER.length - 1)]!
      : ORDER_SENSITIVE[r(0, ORDER_SENSITIVE.length - 1)]!,
  ];
  const phrases = shuffle(
    r,
    kinds.map((kind, i) => phrase(kind, letters[i]!, r)),
  );
  const steps = phrases.map((item) => ({
    label: item.label,
    kind: "expression" as const,
    value: item.value,
    variables: [item.variable],
  }));
  const built = fieldsWork(steps, "build", r, "Your work");
  const surface = workSurface(built, {
    prompt: `Write an expression for each phrase. ${phrases.map((item) => item.label).join(". ")}.`,
    hint: `${
      phrases.some((item) => item.kind.startsWith("quotient"))
        ? "Quotient means the result of division. "
        : ""
    }In “${phrases.find((item) => ORDER_SENSITIVE.includes(item.kind))!.label}”, decide which quantity comes first. If a whole sum or difference is multiplied or divided, group it.`,
    explanation: [
      "Translate each phrase by itself. Name the operation, then which quantity comes first.",
      ...phrases.flatMap((item) => item.lines),
      "Addition and multiplication can switch order. Subtraction and division cannot, and a group stays together when the whole group is multiplied or divided.",
    ],
  });
  return {
    public: {
      id: createHash("sha256")
        .update(
          JSON.stringify([
            "show-work-box-cost",
            2,
            seed,
            "operation-phrases",
          ]),
        )
        .digest("hex"),
      templateId: "show-work-box-cost",
      templateVersion: 1,
      seed,
      skillId: "variable-expressions",
      prompt: surface.prompt,
      response: surface.response,
    },
    answer: surface.answer,
    hint: surface.hint,
    explanation: surface.explanation,
    workGrading: surface.workGrading,
    variant: {
      id: "operation-phrases",
      axes: { task: "operation-phrases" },
    },
  };
}
