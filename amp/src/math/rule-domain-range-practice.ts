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
 * Domain or range from a rule, with no graph drawn (HSF.IF.B.5): the domain
 * of an even root of ax + b, the range or domain of a(x - h)^2 + k and
 * a|x - h| + k, and the rule that has a stated range.
 */
export const ruleDomainRangeTemplate: TemplateMetadata = {
  id: "rule-domain-range",
  version: 1,
  title: "Find a domain or range from a rule",
  skillId: "function-domain-range",
  gradeBand: "9–12",
  requiredResponseCapability: "single-choice-v1",
  description:
    "From the rule alone, choose the domain of a square root or fourth root, or the domain or range of a quadratic in vertex form or an absolute value function, or choose the rule that has a given range.",
  glossarySenses: { domain: "domain", range: "range-function" },
  glossaryNoLink: ["rule", "rules", "square", "sign", "root"],
};

const q = (v: number) => {
  if (Number.isInteger(v)) return String(v);
  return `${v < 0 ? "-" : ""}\\frac{${Math.abs(v) * 2}}{2}`;
};
const tail = (v: number) => (v === 0 ? "" : v < 0 ? ` - ${-v}` : ` + ${v}`);
const lead = (a: number) => (a === 1 ? "" : a === -1 ? "-" : String(a));
type Shape = "square" | "bars";
const inside = (h: number) => `x${tail(-h)}`;
/** "2(x - 3)^2 + 1" or "-|x + 4| - 2" */
const ruleTex = (shape: Shape, a: number, h: number, k: number) =>
  `${lead(a)}${shape === "square" ? `(${inside(h)})^2` : `|${inside(h)}|`}${tail(k)}`;
const ALL = "All real numbers";
const nonzero = (r: Random, size: number) => (r(0, 1) ? 1 : -1) * r(1, size);

const rootCase = (r: Random) => {
  const index = pick(r, [2, 2, 4]);
  const a = pick(r, [1, 2, 3, 4, 5, -1, -2, -3, -4]);
  // The boundary is a whole number, or a half when 2 divides a once.
  const edge = Math.abs(a) === 2 && r(0, 2) === 0 ? r(-4, 4) + 0.5 : r(-7, 7);
  need(edge !== 0);
  const b = -a * edge;
  const body = `${lead(a)}x${tail(b)}`;
  return { index, a, b, edge, body };
};

export const ruleDomainRange = chainFamily({
  template: ruleDomainRangeTemplate,
  axes: {
    task: defineAxis(
      "task",
      ["root-domain", "radicand", "range", "domain", "which-rule"] as const,
      // No form is rarer than one in fifteen, so a lesson always finds an
      // example of the learner's own form among its near seeds.
      { legacy: "range", weights: [8, 2, 10, 2, 8] },
    ),
  },
  model: (r, axes) => {
    const shape = pick(r, ["square", "bars"] as const);
    const a = (r(0, 1) ? 1 : -1) * r(1, 5);
    const h = nonzero(r, 8);
    const k = nonzero(r, 9);
    // h and k apart, in size too, so mixing them up is always visible.
    need(Math.abs(h) !== Math.abs(k));
    return { task: axes.task, shape, a, h, k, root: rootCase(r) };
  },
  variant: (m) => m.task,
  render: (m, _axes, r) => {
    const { shape, a, h, k } = m;
    const part = shape === "square" ? `$(${inside(h)})^2$` : `$|${inside(h)}|$`;
    const never =
      shape === "square"
        ? `A square is never negative, so ${part} is 0 or more.`
        : `An absolute value is a distance from 0, so ${part} is 0 or more.`;
    const f = ruleTex(shape, a, h, k);
    if (m.task === "root-domain" || m.task === "radicand") {
      const { index, a: c, edge, body } = m.root;
      const root = index === 2 ? `\\sqrt{${body}}` : `\\sqrt[4]{${body}}`;
      const word = index === 2 ? "square" : "fourth";
      const why = `An even root, such as a ${word} root, of a negative number is not a real number. The root of 0 is 0, which is real.`;
      if (m.task === "radicand")
        return choiceSurface(r, {
          prompt: `The value of $${root}$ is a real number. What must be true of $${body}$?`,
          label: "Choose one answer",
          options: [
            { label: `$${body} \\ge 0$`, correct: true },
            {
              label: `$${body} > 0$`,
              feedback: `$${body}$ can also be 0, because the ${word} root of 0 is 0, a real number.`,
            },
            {
              label: `$${body} \\ne 0$`,
              feedback: `That is the rule for a denominator. The ${word} root of 0 is 0, which is real, but the ${word} root of a negative number is not.`,
            },
            {
              label: `$${body}$ can be any real number.`,
              feedback: `Try a negative value: no real number raised to the power ${index} gives $-16$, so $\\sqrt${index === 2 ? "" : "[4]"}{-16}$ is not real.`,
            },
          ],
          hint: `Think of $${body}$ as one number under the ${word} root. Ask whether the root is real when that number is $16$, when it is $0$ and when it is $-16$.`,
          explanation: [
            `The expression under a root sign is called the radicand. Here it is $${body}$.`,
            `A real number raised to the even power ${index} is never negative. So no real number is the ${word} root of a negative number.`,
            `The ${word} root of 0 is 0, and every positive number has a real ${word} root.`,
            `So the radicand must be 0 or more: $${body} \\ge 0$.`,
          ],
        });
      const up = c > 0;
      const right = `$x ${up ? "\\ge" : "\\le"} ${q(edge)}$`;
      const step = -m.root.b;
      const turned = up
        ? ""
        : " Dividing by a negative number reverses the inequality sign.";
      return choiceSurface(r, {
        prompt: `What is the domain of $f(x) = ${root}$, among the real numbers?`,
        label: "Choose the domain",
        options: [
          { label: right, correct: true },
          {
            label: `$x ${up ? "\\le" : "\\ge"} ${q(edge)}$`,
            feedback: up
              ? `This keeps the inputs that make $${body}$ negative. Solve $${body} \\ge 0$.`
              : `Solving $${body} \\ge 0$ means dividing by $${c}$. Dividing by a negative number reverses the inequality sign.`,
          },
          {
            label: `$x ${up ? "\\ge" : "\\le"} ${q(-edge)}$`,
            feedback: `The boundary has the wrong sign. $${body}$ is 0 when $x = ${q(edge)}$.`,
          },
          r(0, 1)
            ? {
                label: `$x ${up ? ">" : "<"} ${q(edge)}$`,
                feedback: `The input $${q(edge)}$ belongs too: it gives the ${word} root of 0, which is 0.`,
              }
            : {
                label: ALL,
                feedback: `Some inputs make $${body}$ negative, and a negative number has no real ${word} root.`,
              },
        ],
        hint: `The number under the ${word} root cannot be negative. Write that as an inequality with $${body}$, then solve it for $x$.`,
        explanation: [
          `The domain is the set of inputs $x$ that give a real output. ${why}`,
          `So the expression under the root must be 0 or more: $${body} \\ge 0$.`,
          m.root.b === 0
            ? ""
            : `${step > 0 ? `Add ${step} to` : `Subtract ${-step} from`} both sides: $${lead(c)}x \\ge ${step}$.`,
          ...(c === 1
            ? []
            : [`Divide both sides by $${c}$: ${right}.${turned}`]),
          `The domain is ${right}.`,
        ].filter(Boolean),
      });
    }
    const up = a > 0;
    const sign = up ? "\\ge" : "\\le";
    const least = up ? "least" : "greatest";
    // A rule such as -(x - 3)^2 + 4 shows a minus sign, not the number -1.
    const front =
      a === 1
        ? ""
        : a === -1
          ? "The minus sign in front makes it 0 or less. "
          : `Multiplying by $${a}$ gives a number that is 0 or ${up ? "more" : "less"}. `;
    const reach = `${front}${k > 0 ? `Adding ${k}` : `Subtracting ${-k}`} moves every output, so the outputs are $${k}$ or ${up ? "more" : "less"}.`;
    const opens =
      a === 1
        ? "There is no minus sign in front, so the graph opens up"
        : a === -1
          ? "There is a minus sign in front, so the graph opens down"
          : `The number in front, $${a}$, is ${up ? "positive, so the graph opens up" : "negative, so the graph opens down"}`;
    const attained = `The output $${k}$ is reached at $x = ${h}$, where ${part} is 0. Every number ${up ? "above" : "below"} it is reached too, because ${part} can be as large as you like.`;
    if (m.task === "range" || m.task === "domain") {
      const range = m.task === "range";
      const options: ChoiceOption[] = range
        ? [
            { label: `$y ${sign} ${k}$`, correct: true },
            {
              label: `$y ${up ? "\\le" : "\\ge"} ${k}$`,
              feedback: `${opens} and $${k}$ is the ${least} output.`,
            },
            {
              label: `$y ${sign} ${h}$`,
              feedback: `$${h}$ is the input where the ${least} output happens. The range is about outputs, and that output is $${k}$.`,
            },
            r(0, 1)
              ? {
                  label: ALL,
                  feedback: `Every real number can go in, so that is the domain. The outputs stop at $${k}$.`,
                }
              : {
                  label: `$y ${sign} ${-k}$`,
                  feedback: `Check the sign of the number added at the end. At $x = ${h}$ the output is $${k}$.`,
                },
          ]
        : [
            { label: ALL, correct: true },
            {
              label: `$x ${sign} ${h}$`,
              feedback: `Inputs on both sides of $${h}$ work. The rule gives a real output for every $x$.`,
            },
            {
              label: `$x ${sign} ${k}$`,
              feedback: `$${k}$ limits the outputs, which is the range. Nothing in the rule limits the input $x$.`,
            },
            {
              label: `All real numbers except $${h}$`,
              feedback: `At $x = ${h}$, ${part} is 0 and the output is $${k}$. That is allowed: nothing is divided by 0.`,
            },
          ];
      return choiceSurface(r, {
        prompt: `What is the ${range ? "range" : "domain"} of $f(x) = ${f}$?`,
        label: `Choose the ${range ? "range" : "domain"}`,
        options,
        hint: range
          ? `Ask what values ${part} can have. Then see what ${a === 1 ? "" : a === -1 ? "the minus sign in front and " : `multiplying by $${a}$ and `}${k > 0 ? `adding ${k}` : `subtracting ${-k}`} ${a === 1 ? "does" : "do"} to them.`
          : `The domain is about inputs. Try $x = ${h}$, a number below it and a number above it in the rule. Does any input fail?`,
        explanation: range
          ? [
              `The range is the set of all outputs. ${never}`,
              reach,
              attained,
              `The range is $y ${sign} ${k}$.`,
            ]
          : [
              `The domain is the set of inputs $x$ that give a real output.`,
              `The rule uses subtracting or adding, ${shape === "square" ? "squaring" : "absolute value"}${a === 1 ? "" : " and multiplying"}. Each of these works for every real number.`,
              `No input makes a denominator 0 or puts a negative number under an even root.`,
              `The domain is all real numbers. The number $${k}$ limits only the outputs.`,
            ],
      });
    }
    // Which rule has the stated range?
    const size = Math.abs(a);
    const other = pick(
      r,
      [1, 2, 3, 4, 5].filter((v) => v !== size),
    );
    // With no number written in front, the rule shows a minus sign or nothing.
    const turnedFront =
      size === 1
        ? up
          ? "There is a minus sign in front"
          : "There is no minus sign in front"
        : `The number in front is ${up ? "negative" : "positive"}`;
    return choiceSurface(r, {
      prompt: `The range of a function is $y ${sign} ${k}$. Which rule could the function have?`,
      label: "Choose the rule",
      options: [
        { label: `$f(x) = ${f}$`, correct: true },
        {
          label: `$f(x) = ${ruleTex(shape, -a, h, k)}$`,
          feedback: `${turnedFront}, so $${k}$ is the ${up ? "greatest" : "least"} output. The range is $y ${up ? "\\le" : "\\ge"} ${k}$.`,
        },
        {
          label: `$f(x) = ${ruleTex(shape, up ? other : -other, k, h)}$`,
          feedback: `Here $${k}$ is the input where the ${least} output happens. The ${least} output is $${h}$, so the range is $y ${sign} ${h}$.`,
        },
        {
          label: `$f(x) = ${ruleTex(shape, a, h, -k)}$`,
          feedback: `The number added at the end is $${-k}$, so the range is $y ${sign} ${-k}$.`,
        },
      ],
      hint: `The range says $${k}$ is the ${least} output. In each rule, find the output when the ${shape === "square" ? "squared" : "absolute value"} part is 0, and ask whether the other outputs are above it or below it.`,
      explanation: [
        `The range $y ${sign} ${k}$ means the ${least} output is $${k}$ and every number ${up ? "above" : "below"} it is also an output.`,
        shape === "square"
          ? "A square is never negative. So in each rule, the output when the squared part is 0 is the least or the greatest one."
          : "An absolute value is never negative. So in each rule, the output when the absolute value part is 0 is the least or the greatest one.",
        `That output is the number added at the end, so it must be $${k}$. It is the ${least} output when the number in front is ${up ? "positive" : "negative"}.${size === 1 ? " With no number written, the number in front is $1$, or $-1$ after a minus sign." : ""}`,
        `Only $f(x) = ${f}$ has both.`,
      ],
    });
  },
});

export const ruleDomainRangeTemplates = [ruleDomainRangeTemplate] as const;
export const generateRuleDomainRange = dispatch(ruleDomainRangeTemplates, {
  "rule-domain-range": (seed) => ruleDomainRange.generate(seed).problem,
});
