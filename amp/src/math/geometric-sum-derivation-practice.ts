import {
  chainFamily,
  choiceSurface,
  dispatch,
  pick,
  type ChoiceOption,
} from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { need } from "./curriculum-gap-kit";
import { defineAxis } from "./variation/axes";

/**
 * A step in deriving the sum of a finite geometric series (HSA.SSE.B.4):
 * write S, multiply by r, subtract, divide. Supply a missing line, the reason
 * the middle terms cancel, or the reason r must not be 1.
 */
export const geometricSumDerivationTemplate: TemplateMetadata = {
  id: "geometric-sum-derivation",
  version: 1,
  title: "Derive the sum of a geometric series",
  skillId: "sequence-sums",
  gradeBand: "9–12",
  requiredResponseCapability: "single-choice-v1",
  description:
    "In the argument that finds the sum $S$ of a finite geometric series from $S$ and $rS$, supply the missing line, the reason most terms cancel, or the reason $r$ must not be 1.",
  glossaryNoLink: ["line", "lines", "power", "term", "terms"],
};

interface Ratio {
  n: number;
  d: number;
}
const ratios: readonly Ratio[] = [
  { n: 2, d: 1 },
  { n: 3, d: 1 },
  { n: 4, d: 1 },
  { n: 5, d: 1 },
  { n: 6, d: 1 },
  { n: 1, d: 2 },
  { n: 1, d: 3 },
  { n: 2, d: 3 },
  { n: 3, d: 2 },
];
const words: Record<number, string> = { 4: "four", 5: "five" };

export const geometricSumDerivation = chainFamily({
  template: geometricSumDerivationTemplate,
  axes: {
    step: defineAxis(
      "step",
      ["multiply", "subtract", "cancel", "divide", "not-one"] as const,
      { legacy: "multiply", weights: [3, 3, 2, 3, 1] },
    ),
  },
  model: (r, axes) => {
    const a = r(2, 9);
    const ratio = pick(r, ratios);
    // Fractions take more room, and the lines have to stay readable on a phone.
    const count = ratio.d === 1 ? r(4, 5) : 4;
    // A first term equal to the ratio would blur which number is which.
    need(ratio.d > 1 || a !== ratio.n);
    // With r = 2, 1 - r is -1, so multiplying by it is the same as dividing and
    // the last wrong choice would be true.
    need(axes.step !== "divide" || ratio.d > 1 || ratio.n !== 2);
    return { step: axes.step, a, ratio, count, ask: r(0, 2) };
  },
  variant: (m) =>
    m.step === "cancel" || m.step === "not-one"
      ? `${m.step}-${m.ask + 1}`
      : m.step,
  render: (m, _axes, r) => {
    const { a, ratio, count } = m;
    const whole = ratio.d === 1;
    const q = whole ? String(ratio.n) : `\\frac{${ratio.n}}{${ratio.d}}`;
    const base = whole ? q : `\\left(${q}\\right)`;
    const power = (k: number) =>
      k === 0 ? `${a}` : `${a} \\cdot ${k === 1 ? q : `${base}^{${k}}`}`;
    const sum = (exponents: number[]) => exponents.map(power).join(" + ");
    const upTo = (from: number, to: number, by = 1) =>
      Array.from({ length: (to - from) / by + 1 }, (_, i) => from + i * by);
    const rS = `${q}S`;
    const left = `S - ${rS}`;
    const lines = [
      `$S = ${sum(upTo(0, count - 1))}$`,
      `$${rS} = ${sum(upTo(1, count))}$`,
      `$${left} = ${a} - ${power(count)}$`,
      `$S = \\frac{${a}\\left(1 - ${base}^{${count}}\\right)}{1 - ${q}}$`,
    ] as const;
    /** The argument on display, one line under another at the equals signs. */
    const written = (hole?: number) => {
      const rows = lines.map((text, i) => {
        const [left, right] = text
          .slice(1, -1)
          .replaceAll(q, whole ? q : q.replace("\\frac", "\\tfrac"))
          .split(" = ");
        const body = i === hole ? "\\square" : `${left} &= ${right}`;
        return `&\\text{Line ${i + 1}} & ${body}`;
      });
      return `The four lines are: $\\begin{aligned}${rows.join(" \\\\ ")}\\end{aligned}$`;
    };
    const intro = `Here is a way to find the sum $S$ of a geometric series with first term $${a}$, common ratio $${q}$ and ${words[count]} terms.`;
    const steps = [
      `Line 1 writes the sum. Each term is $${q}$ times the one before it.`,
      `Line 2 multiplies both sides of line 1 by $${q}$. Every power of $${q}$ goes up by 1, so the terms are the same as before, moved along one place.`,
      `Line 3 subtracts line 2 from line 1. The terms from $${power(1)}$ to $${power(count - 1)}$ are in both lines, so they cancel. Only the first term of line 1 and the last term of line 2 are left.`,
      `Line 4 writes the left side as $\\left(1 - ${q}\\right)S$ and the right side as $${a}\\left(1 - ${base}^{${count}}\\right)$. Then it divides both sides by $1 - ${q}$, which is not 0.`,
    ];
    const missing = (hole: number, options: ChoiceOption[], hint: string) =>
      choiceSurface(r, {
        prompt: `${intro} Line ${hole + 1} is missing. Which equation belongs there? ${written(hole)}`,
        label: "Choose the missing line",
        options,
        hint,
        explanation: [
          ...steps,
          `The missing line ${hole + 1} is ${lines[hole]!}.`,
        ],
      });
    if (m.step === "multiply")
      return missing(
        1,
        [
          { label: lines[1], correct: true },
          {
            label: `$${rS} = ${sum(upTo(1, count - 1))}$`,
            feedback: `The last term of line 1, $${power(count - 1)}$, is multiplied by $${q}$ too. It becomes $${power(count)}$.`,
          },
          {
            label: `$${rS} = ${sum([1, ...upTo(1, count - 1)])}$`,
            feedback: `This multiplies only the first term by $${q}$. Every term of the sum must be multiplied.`,
          },
          {
            label: `$${rS} = ${sum(upTo(0, 2 * count - 2, 2))}$`,
            feedback: `Multiplying by $${q}$ raises each exponent by 1. It does not double the exponents or leave the first term alone.`,
          },
        ],
        `Line 3 subtracts $${rS}$, so line 2 must say what $${rS}$ is. Multiply each term of line 1 by $${q}$. What happens to each exponent?`,
      );
    if (m.step === "subtract")
      return missing(
        2,
        [
          { label: lines[2], correct: true },
          {
            label: `$${left} = ${a} + ${power(count)}$`,
            feedback: `The last term of line 2 is being subtracted, so it keeps a minus sign.`,
          },
          {
            label: `$${left} = ${power(count)} - ${a}$`,
            feedback: `This is $${rS} - S$. For $${left}$, line 1 comes first, so $${a}$ is positive.`,
          },
          {
            label: `$${left} = ${a} - ${power(count - 1)}$`,
            feedback: `$${power(count - 1)}$ is in both lines, so it cancels. The term left over in line 2 is $${power(count)}$.`,
          },
        ],
        `Write line 2 under line 1 and cross out every term that is in both. One term of line 1, $${a}$, has no match. Which term of line 2 has none?`,
      );
    if (m.step === "divide")
      return missing(
        3,
        [
          { label: lines[3], correct: true },
          {
            label: `$S = \\frac{${a}\\left(1 - ${base}^{${count - 1}}\\right)}{1 - ${q}}$`,
            feedback: `Line 3 has the exponent ${count}, one for each term of the series. It does not drop to ${count - 1}.`,
          },
          {
            label: `$S = \\frac{${a}\\left(1 - ${base}^{${count}}\\right)}{1 + ${q}}$`,
            feedback: `$${left}$ is $\\left(1 - ${q}\\right)S$, not $\\left(1 + ${q}\\right)S$.`,
          },
          {
            label: `$S = ${a}\\left(1 - ${base}^{${count}}\\right)\\left(1 - ${q}\\right)$`,
            feedback: `$S$ is multiplied by $1 - ${q}$ on the left side. Undo that by dividing, not by multiplying again.`,
          },
        ],
        `On the left of line 3, take out the common factor $S$: $${left}$ is $S$ times what number? On the right, take out the common factor $${a}$.`,
      );
    if (m.step === "cancel") {
      const kept = `So lines 1 and 2 share every term except $${a}$ and $${power(count)}$, and those two are left in line 3.`;
      const reason = (s: {
        question: string;
        options: ChoiceOption[];
        hint: string;
      }) =>
        choiceSurface(r, {
          prompt: `${intro} ${s.question} ${written()}`,
          label: "Choose one answer",
          options: s.options,
          hint: s.hint,
          explanation: [...steps, kept],
        });
      if (m.ask === 0)
        return reason({
          question: "Why does line 3 have only two terms on the right?",
          options: [
            {
              label: `Every term of line 1 except $${a}$ is also in line 2, so the matching terms subtract to 0.`,
              correct: true,
            },
            {
              label: `Lines 1 and 2 have the same number of terms, so all of the terms subtract to 0.`,
              feedback: `The two lines both have ${count} terms, but not the same ones. $${a}$ is only in line 1 and $${power(count)}$ is only in line 2.`,
            },
            {
              label: `The middle terms are too small to change the sum, so they can be left out.`,
              feedback: `No term is dropped for its size. The middle terms are exactly equal in both lines, so each difference is exactly 0.`,
            },
            {
              label: `The middle terms of line 1 add to 0, so only its first and last terms are left.`,
              feedback: `The middle terms of line 1 are all positive, so they cannot add to 0. They cancel with equal terms of line 2.`,
            },
          ],
          hint: `Compare $${power(1)}$ in line 1 with the first term of line 2. Do the same for the next term of each.`,
        });
      const those = (exponents: number[]) =>
        `$${exponents.map(power).join(",\\; ")}$`;
      if (m.ask === 1)
        return reason({
          question: "Which terms cancel when line 2 is subtracted from line 1?",
          options: [
            { label: those(upTo(1, count - 1)), correct: true },
            {
              label: those(upTo(0, count - 1)),
              feedback: `These are all the terms of line 1. $${a}$ is not in line 2, so it does not cancel.`,
            },
            {
              label: those(upTo(1, count)),
              feedback: `These are all the terms of line 2. $${power(count)}$ is not in line 1, so it does not cancel.`,
            },
            {
              label: those([0, count]),
              feedback: `These are the two terms that are left in line 3. The terms that cancel are the ones in both lines.`,
            },
          ],
          hint: `A term cancels only if it is in both lines. Is $${a}$ in line 2? Check each term of line 1 in the same way.`,
        });
      return reason({
        question: `Why is $${power(count)}$ still there in line 3?`,
        options: [
          {
            label: `It is only in line 2, so no term of line 1 cancels it.`,
            correct: true,
          },
          {
            label: `It is the last term of line 1, and the last term always stays.`,
            feedback: `The last term of line 1 is $${power(count - 1)}$. That term is in line 2 as well, so it cancels.`,
          },
          {
            label: `It is in both lines, so it is counted twice.`,
            feedback: `Line 1 stops at $${power(count - 1)}$, so $${power(count)}$ is not in it. A term in both lines would cancel.`,
          },
          {
            label: `It is the sum of all the terms that cancel.`,
            feedback: `Terms that cancel leave 0. $${power(count)}$ is one term of line 2, the one with no match in line 1.`,
          },
        ],
        hint: `Look for $${power(count)}$ in line 1. What is the last term of that line?`,
      });
    }
    const equal = count * a;
    const atOne = [
      ...steps,
      `With $r = 1$, line 3 becomes $S - S = ${a} - ${a}$, or $0 = 0$. That is true but says nothing about $S$.`,
      `Line 4 would then divide by $1 - 1 = 0$, which has no meaning. When $r = 1$, add the equal terms instead: $S = ${count} \\cdot ${a} = ${equal}$.`,
    ];
    if (m.ask === 0)
      return choiceSurface(r, {
        prompt: `${intro} The same steps work for other common ratios $r$ in place of $${q}$. Why must $r$ not be 1? ${written()}`,
        label: "Choose the reason",
        options: [
          {
            label: `Line 4 would divide by $1 - r = 0$, and division by 0 has no meaning.`,
            correct: true,
          },
          {
            label: `Every term would be 0, so the series would have no sum.`,
            feedback: `With $r = 1$ every term is $${a}$, not 0. The sum is $${count} \\cdot ${a} = ${equal}$, but line 4 cannot find it.`,
          },
          {
            label: `The terms would keep growing, so the series would have no sum.`,
            feedback: `With $r = 1$ every term is $${a}$. They do not grow, and ${words[count]} of them have the sum $${equal}$.`,
          },
          {
            label: `Line 2 would be false, because multiplying by 1 changes the sum.`,
            feedback: `Multiplying by 1 changes nothing, so line 2 would be true. Line 3 would say $0 = 0$, and line 4 is the step that fails.`,
          },
        ],
        hint: `Put 1 in place of $${q}$ in each line, one at a time, starting from the first term $${a}$. Which line asks for something that cannot be done?`,
        explanation: atOne,
      });
    if (m.ask === 1)
      return choiceSurface(r, {
        prompt: `${intro} Now keep the first term $${a}$ and the ${words[count]} terms, but let the common ratio be 1. What does line 3 say then? ${written()}`,
        label: "Choose what line 3 says",
        options: [
          {
            label: `$0 = 0$, which is true but does not tell what $S$ is`,
            correct: true,
          },
          {
            label: `$S = ${a}$, because only the first term is left`,
            feedback: `The last term of line 2 is left too. With a common ratio of 1 it is also $${a}$, so the right side is $${a} - ${a}$.`,
          },
          {
            label: `$0 = ${a}$, which is false, so the series has no sum`,
            feedback: `The right side has two terms, $${a} - ${a}$, which make 0. The series does have a sum: ${words[count]} terms of $${a}$ add to $${equal}$.`,
          },
          {
            label: `$S = 0$, because all of the terms cancel`,
            feedback: `The left side is $S - S$, which is 0 whatever $S$ is. So this line does not say that $S$ is 0.`,
          },
        ],
        hint: `Put 1 in place of $${q}$ on both sides of line 3. What is $S - 1S$? What does the last term of line 3 become?`,
        explanation: atOne,
      });
    return choiceSurface(r, {
      prompt: `${intro} Now keep the first term $${a}$ and the ${words[count]} terms, but let the common ratio be 1. What is $S$ then? ${written()}`,
      label: "Choose the sum",
      options: [
        {
          label: `$S = ${equal}$, found by adding the equal terms`,
          correct: true,
        },
        {
          label: `$S = 0$, because line 3 becomes $0 = 0$`,
          feedback: `Line 3 becomes $0 = 0$ whatever $S$ is, so it does not give a value. Write out the ${words[count]} terms, each equal to $${a}$.`,
        },
        {
          label: `$S = ${a}$, because multiplying by 1 changes nothing`,
          feedback: `Each term is $${a}$, but there are ${words[count]} of them to add.`,
        },
        {
          label: `There is no sum, because line 4 divides by 0`,
          feedback: `Line 4 fails, so this way of finding $S$ does not work. The ${words[count]} terms are still numbers, and they can be added.`,
        },
      ],
      hint: `Write line 1 again with 1 in place of $${q}$. What is each of the ${words[count]} terms?`,
      explanation: atOne,
    });
  },
});

export const geometricSumDerivationTemplates = [
  geometricSumDerivationTemplate,
] as const;
export const generateGeometricSumDerivation = dispatch(
  geometricSumDerivationTemplates,
  {
    "geometric-sum-derivation": (seed) =>
      geometricSumDerivation.generate(seed).problem,
  },
);
