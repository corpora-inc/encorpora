import { pick, type ClauseExtension, type ClauseSurface } from "./clause-kit";
import { shuffle } from "./distribution-practice";
import { explainedChoice, formatTask } from "./right-triangle-test-clauses";
import type { Random } from "./variation/axes";

const bases = [
  [1, 2],
  [4, 5],
  [6, 5],
  [3, 2],
  [2, 1],
  [3, 1],
] as const;
const shifts = [-2, -1, 0, 1, 2] as const;
const shiftCoefficient = (
  initial: number,
  numerator: number,
  denominator: number,
  shift: number,
) => {
  const top =
    initial * (shift < 0 ? denominator : numerator) ** Math.abs(shift);
  const bottom = (shift < 0 ? numerator : denominator) ** Math.abs(shift);
  return { top, bottom };
};

/** All four rules have one exact coefficient and the same positive base. */
export function initialValueRules(
  initial: number,
  numerator: number,
  denominator: number,
  selected: readonly number[],
) {
  const values = selected.map((s) =>
    shiftCoefficient(initial, numerator, denominator, s),
  );
  if (values.some(({ top, bottom }) => (top * 1000) % bottom !== 0))
    throw new Error("Coefficients need at most three decimal places");
  const places = Math.max(
    ...values.map(({ top, bottom }) => {
      for (let p = 0; p <= 3; p++) if ((top * 10 ** p) % bottom === 0) return p;
      return 3;
    }),
  );
  const base =
    numerator === 1 && denominator === 2
      ? "\\frac{1}{2}"
      : String(numerator / denominator);
  return selected.map((s, i) => ({
    shift: s,
    coefficient: (values[i]!.top / values[i]!.bottom).toFixed(places),
    rule: `f(x)=${(values[i]!.top / values[i]!.bottom).toFixed(places)}(${base})^{${s === 0 ? "x" : `x${s < 0 ? "+" : "-"}${Math.abs(s)}`}}`,
  }));
}

export function initialValueVisible(r: Random): ClauseSurface {
  const [numerator, denominator] = pick(r, bases);
  const candidates = Array.from({ length: 491 }, (_, i) => i + 10).filter((c) =>
    shifts.every((s) => {
      const { top, bottom } = shiftCoefficient(c, numerator, denominator, s);
      return (top * 1000) % bottom === 0;
    }),
  );
  const initial = pick(r, candidates);
  const selected = [0, ...shuffle(r, [-2, -1, 1, 2]).slice(0, 3)];
  const rules = initialValueRules(initial, numerator, denominator, selected);
  const correct = rules[0]!;
  return explainedChoice(
    r,
    {
      prompt:
        "The four rules below define the same exponential function. Which rule displays the initial value, $f(0)$, as its coefficient, the number multiplying the power?",
      hint: `Each rule uses the same base, $${numerator === 1 ? "\\frac{1}{2}" : String(numerator / denominator)}$. Substitute $x=0$ into each exponent. When that exponent is 0, the power equals 1.`,
      explanation: [
        `For $${correct.rule}$, substituting $x=0$ makes the power equal 1. Thus $f(0)=${initial}$.`,
        "A shifted exponent is not zero at the starting input. Its displayed coefficient must be multiplied by another factor to find the initial value.",
        "All four rules are equivalent. The unshifted rule is the one whose coefficient alone displays the starting value.",
      ],
    },
    correct.rule,
    rules
      .slice(1)
      .map((rule) => [
        rule.rule,
        `At $x=0$, this exponent is $${-rule.shift}$, not 0. Its coefficient ${rule.coefficient} must be multiplied by the resulting power to find the initial value.`,
      ]),
  );
}

export const structureTestExtensions: Record<string, ClauseExtension> = {
  "structure-meaning": {
    variants: ["initial-value-visible"],
    capability: "single-choice-v1",
    build: (r) => formatTask(initialValueVisible(r)),
  },
};
