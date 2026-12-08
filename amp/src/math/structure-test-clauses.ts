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
const shifts = [-3, -2, -1, 0, 1, 2, 3] as const;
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
  const base =
    numerator === 1 && denominator === 2
      ? "\\frac{1}{2}"
      : String(numerator / denominator);
  // Coefficients print as tests print them: 40 and 52.5, not 40.0 and 52.50.
  return selected.map((s, i) => {
    const coefficient = String((values[i]!.top * 1000) / values[i]!.bottom / 1000);
    return {
      shift: s,
      coefficient,
      rule: `f(x)=${coefficient}(${base})^{${s === 0 ? "x" : `x${s < 0 ? "+" : "-"}${Math.abs(s)}`}}`,
    };
  });
}

/** The key's rank among the four coefficients is drawn first, so it is the
 * largest or smallest as often as a middle one. Whole coefficients come in at
 * least pairs and decimals likewise, so neither form marks an option. */
function initialValueDraw(r: Random) {
  for (;;) {
    const [numerator, denominator] = pick(r, bases);
    const candidates = Array.from({ length: 491 }, (_, i) => i + 10).filter(
      (c) =>
        shifts.every((s) => {
          const { top, bottom } = shiftCoefficient(c, numerator, denominator, s);
          return (top * 1000) % bottom === 0;
        }),
    );
    const initial = pick(r, candidates);
    // For a base above 1, an exponent x+k has the smaller coefficient.
    const grows = numerator > denominator;
    const smaller = r(0, 3);
    const selected = [
      0,
      ...shuffle(r, grows ? [-1, -2, -3] : [1, 2, 3]).slice(0, smaller),
      ...shuffle(r, grows ? [1, 2, 3] : [-1, -2, -3]).slice(0, 3 - smaller),
    ];
    const rules = initialValueRules(initial, numerator, denominator, selected);
    const whole = rules.filter((x) => !x.coefficient.includes(".")).length;
    // No coefficient of 1 and none equal to the base, which reads as f(0).
    const plain = rules.every(
      (x) => Number(x.coefficient) !== 1 && Number(x.coefficient) !== numerator / denominator,
    );
    if (plain && (whole === 4 || whole === 2))
      return { numerator, denominator, initial, rules };
  }
}

export function initialValueVisible(r: Random): ClauseSurface {
  const { numerator, denominator, initial, rules } = initialValueDraw(r);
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

const linear = (a: number, b: number) =>
  a === 0
    ? String(b)
    : `${a === 1 ? "" : a}t${b === 0 ? "" : b > 0 ? `+${b}` : b}`;
export function areaFactorMeaning(r: Random): ClauseSurface {
  const simple = r(0, 3) === 0;
  let a = simple ? 1 : r(1, 6),
    b = simple ? r(1, 15) : r(-15, 15);
  let c = simple ? 1 : r(1, 6),
    d = simple ? 0 : r(-15, 15);
  if (a < c || (a === c && b < d)) [a, b, c, d] = [c, d, a, b];
  // The length stays at least as large as the width on the whole stated domain.
  const start = Math.max(
    0,
    Math.floor(-b / a) + 1,
    Math.floor(-d / c) + 1,
    a > c ? Math.floor((d - b) / (a - c)) + 1 : 0,
  );
  const length = linear(a, b),
    width = linear(c, d);
  const givenWidth = Boolean(r(0, 1));
  const given = givenWidth ? width : length;
  const answer = givenWidth ? length : width;
  const requested = givenWidth ? "length" : "width";
  const factors = r(0, 1) ? [length, width] : [width, length];
  // A monomial factor prints first and bare, as in t(t+4), never (t)(t+4).
  const bare = factors.find((f) => /^\d*t$/.test(f));
  const other = factors.find((f) => f !== bare) ?? factors[1]!;
  const area = bare ? `${bare}(${other})` : `(${factors[0]})(${factors[1]})`;
  const knownWrong = given === answer ? String(givenWidth ? a : c) : given;
  const monomial = (givenWidth ? b : d) === 0;
  return explainedChoice(
    r,
    {
      prompt: `A rectangle has area $A(t)=${area}$ square meters for $t\\ge ${start}$. Its ${givenWidth ? "width" : "length"} is $${given}$ meters. Which expression gives its ${requested}, in meters?`,
      hint: `Area equals length times width. Locate the given dimension $${given}$ among the two factors of the area.`,
      explanation: [
        `The area is the product of the two dimensions: $A(t)=${area}$. Divide by the given dimension $${given}$ to find the other one.`,
        `Cancel that positive factor. The ${requested} is $${answer}$ meters.`,
        `At $t=${start}$, the length is ${a * start + b} ${a * start + b === 1 ? "meter" : "meters"} and the width is ${c * start + d} ${c * start + d === 1 ? "meter" : "meters"}. Both increase as $t$ increases, so both stay positive.`,
        `Their difference is $${linear(a - c, b - d)}$. It is nonnegative on the stated domain, so the dimension names are consistent.`,
      ],
    },
    answer,
    [
      [
        area,
        "This product gives area in square meters, not a side length in meters.",
      ],
      [
        knownWrong,
        given === answer
          ? "A coefficient alone omits the variable part of the side length."
          : "This is the dimension already given. Divide the area by it to find the other dimension.",
      ],
      [
        linear(a + c, monomial ? 0 : b + d),
        monomial
          ? "Adding the variable coefficients and dropping the constants does not isolate a factor of the area."
          : "Adding the dimensions is part of a perimeter calculation. Area is their product.",
      ],
    ],
  );
}

export const structureTestExtensions: Record<string, ClauseExtension> = {
  "structure-meaning": {
    variants: ["initial-value-visible", "area-factor-meaning"],
    capability: "single-choice-v1",
    build: (r, task) =>
      formatTask(
        task === "initial-value-visible"
          ? initialValueVisible(r)
          : areaFactorMeaning(r),
      ),
  },
};
