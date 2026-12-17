import { term } from "./agreement";
import { choice, type Item, type Rng } from "./number-geometry-clause-kit";
import { eq, m, neg, pow, q, tex } from "./advanced-algebra-gap-kit";
import { wordingSince } from "./variation/axes";

export function negativePowerItem(
  r: Rng,
  task: string,
  fixed?: { base: number; exponent: number },
): Item {
  const b = fixed?.base ?? r(2, 9),
    n = fixed?.exponent ?? r(1, 6);
  const target = pow(q(b), -n);
  let correct: string,
    wrong: { label: string; feedback: string }[],
    steps: string[];
  if (task === "negative-power-products") {
    const j = r(1, 3),
      k = -n - j;
    const reverse = r(0, 1) === 1;
    const expression = (a: number, c: number) =>
      reverse
        ? `${b}^{${c}}\\cdot ${b}^{${a}}`
        : `${b}^{${a}}\\cdot ${b}^{${c}}`;
    correct = expression(j, k);
    const candidates = [
      [-j, k],
      [j, -k],
      [-j, -k],
    ].map(([a, c]) => ({
      a: a!,
      c: c!,
      value: pow(q(b), a! + c!),
    }));
    if (
      candidates.some((w) => eq(w.value, target)) ||
      new Set(candidates.map((w) => `${w.value.n}/${w.value.d}`)).size !== 3
    )
      throw new Error("Negative-power product choices coincide");
    wrong = candidates.map((w) => ({
      label: m(expression(w.a, w.c)),
      feedback:
        "Add the exponents with their signs when multiplying powers of the same base.",
    }));
    steps = [
      `For ${m(correct)}, add the exponents: $${wordingSince(3) ? (reverse ? `${k}+${term(j)}` : `${j}+${term(k)}`) : reverse ? `${k}+(${j})` : `${j}+(${k})`}=${-n}$.`,
      `Thus $${correct}=${b}^{-${n}}=${tex(target)}$. The other products have different exponent sums.`,
    ];
  } else {
    const reciprocal = r(0, 1) === 0;
    correct = reciprocal
      ? `(\\frac{1}{${b}})^{${n}}`
      : `\\frac{1}{${b}^{${n}}}`;
    // Balance sign and reciprocal features. An even power of a negative base
    // would duplicate a positive option, so put that negative sign outside.
    const negativeReciprocal =
      n % 2 && reciprocal ? `(-\\frac{1}{${b}})^{${n}}` : `-${correct}`;
    const negativePower = n % 2 ? `(-${b})^{${n}}` : `-${b}^{${n}}`;
    const values = [target, neg(target), pow(q(b), n), neg(pow(q(b), n))];
    if (new Set(values.map((v) => `${v.n}/${v.d}`)).size !== 4)
      throw new Error("Negative-power choices coincide");
    wrong = [
      {
        label: m(negativeReciprocal),
        feedback:
          "A negative exponent does not make this positive base's value negative.",
      },
      {
        label: m(`${b}^{${n}}`),
        feedback:
          "Changing the exponent to positive also requires taking the reciprocal.",
      },
      {
        label: m(negativePower),
        feedback:
          "Negating the value or the base does not take the reciprocal.",
      },
    ];
    steps = [
      `A negative exponent means take the reciprocal: $${b}^{-${n}}=\\frac{1}{${b}^{${n}}}=${tex(target)}$.`,
      `The equivalent expression is ${m(correct)}. Since the base is positive, its reciprocal is positive too.`,
    ];
  }
  return {
    prompt: `Which expression has the same value as $${b}^{-${n}}$?`,
    ...choice(r, m(correct), wrong),
    hint:
      task === "negative-power-products"
        ? `Each product uses base ${b}. Add its exponents with their signs, then compare the sum with the given exponent.`
        : `The base ${b} is positive. A negative exponent asks for a reciprocal, not a negative value.`,
    explanation: steps,
  };
}
