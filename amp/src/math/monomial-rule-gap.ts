import { term } from "./agreement";
import {
  choice,
  pick,
  type Item,
  type Rng,
} from "./number-geometry-clause-kit";
import { wordingSince } from "./variation/axes";
import {
  add,
  coefficient,
  div,
  eq,
  integer,
  m,
  mul,
  nz,
  pow,
  q,
  tex,
  type Q,
} from "./advanced-algebra-gap-kit";

export const monomialTasks = [
  "monomial-product",
  "monomial-quotient",
  "monomial-power-product",
  "monomial-denominator-power",
] as const;
export type Monomial = { c: Q; e: number[] };
export type MonomialFixture = {
  left: Monomial;
  right: Monomial;
  power: number;
};
const key = (v: Monomial) => `${v.c.n}/${v.c.d}:${v.e.join(",")}`;
const variables = ["x", "y", "z"];
const powers = (es: number[]) =>
  es
    .map((e, i) =>
      e === 0 ? "" : `${variables[i]}${e === 1 ? "" : `^{${e}}`}`,
    )
    .join("");
const signed = (v: Monomial) =>
  powers(v.e) ? `${coefficient(v.c)}${powers(v.e)}` : tex(v.c);
export function monomialTex(v: Monomial): string {
  const top = powers(v.e.map((e) => Math.max(0, e))),
    bottom = powers(v.e.map((e) => Math.max(0, -e)));
  const numerator = `${Math.abs(v.c.n) === 1 && top ? "" : integer(Math.abs(v.c.n))}${top}`;
  const denominator = `${v.c.d === 1 ? "" : integer(v.c.d)}${bottom}`;
  return `${v.c.n < 0 ? "-" : ""}${denominator ? `\\frac{${numerator}}{${denominator}}` : numerator}`;
}

export function monomialRuleItem(
  r: Rng,
  task: string,
  variableCount: string,
  representation: string,
  fixed?: MonomialFixture,
): Item {
  for (let attempt = 0; attempt < 200; attempt++) {
    const denominator = task === "monomial-denominator-power";
    const count = denominator ? 1 : variableCount === "two" ? 2 : 3;
    // Quotients keep the released range (-12..30). Where a misconception
    // multiplies two exponents, or a power multiplies one, smaller inputs
    // keep every option plausible: y^672 would be struck on sight.
    const [lo, hi] =
      task === "monomial-quotient"
        ? [-12, 30]
        : task === "monomial-product"
          ? [-8, 9]
          : [-9, 9];
    const vector = () => variables.map((_, i) => (i < count ? r(lo, hi) : 0));
    const signedForm =
      task === "monomial-product" && representation === "signed";
    const left = fixed?.left ?? { c: q(nz(r, 12)), e: vector() };
    const right =
      fixed?.right ??
      (denominator
        ? { c: q(1), e: [1, 0, 0] }
        : { c: q(nz(r, 12)), e: vector() });
    // A power of 1 is not written; the product task covers that case.
    const outer = fixed?.power ?? pick(r, [-3, -2, -1, 2, 3, 4]);
    // A powered coefficient stays a size a learner can check (6^2=36, not
    // 12^4), and the denominator task always has a coefficient to power.
    if (
      !fixed &&
      (task === "monomial-power-product" || denominator) &&
      (Math.abs(left.c.n) ** Math.abs(outer) > 1000 ||
        (denominator && Math.abs(left.c.n) < 2))
    )
      continue;
    let correct: Monomial,
      badCoefficient: Q,
      badExponents: number[],
      expression: string,
      exponentStep: string,
      coefficientStep: string,
      coefficientError: string,
      exponentError: string;
    const operation = (op: string, a: number, b: number) =>
      b === 0
        ? `${a}`
        : a === 0
          ? `${op === "-" ? -b : b}`
          : wordingSince(3)
            ? `${a}${op}${term(b)}`
            : `${a}${op}(${b})`;
    if (task === "monomial-product") {
      correct = {
        c: mul(left.c, right.c),
        e: left.e.map((e, i) => e + right.e[i]!),
      };
      badCoefficient = add(left.c, right.c);
      badExponents = left.e.map((e, i) => e * right.e[i]!);
      expression = `(${signed(left)})(${signed(right)})`;
      coefficientStep = wordingSince(3)
        ? `Multiply the coefficients: $${term(tex(left.c))}\\cdot ${term(tex(right.c))}=${tex(correct.c)}$.`
        : `Multiply the coefficients: $(${tex(left.c)})(${tex(right.c)})=${tex(correct.c)}$.`;
      exponentStep = left.e
        .slice(0, count)
        .map(
          (e, i) =>
            `$${variables[i]}: ${operation("+", e, right.e[i]!)}=${correct.e[i]}$`,
        )
        .join("; ");
      coefficientError =
        "Multiply the numerical coefficients; adding them does not multiply the monomials.";
      exponentError =
        "For a product with the same base, add exponents. Multiplying exponents applies to a power raised to a power.";
    } else if (task === "monomial-quotient") {
      correct = {
        c: div(left.c, right.c),
        e: left.e.map((e, i) => e - right.e[i]!),
      };
      if (
        !fixed &&
        (representation === "denominator-only"
          ? !correct.e.some((e) => e < 0) || correct.e.some((e) => e > 0)
          : !correct.e.some((e) => e > 0) || !correct.e.some((e) => e < 0))
      )
        continue;
      badCoefficient = mul(left.c, right.c);
      badExponents = left.e.map((e, i) => e + right.e[i]!);
      expression = `\\frac{${signed(left)}}{${signed(right)}}`;
      coefficientStep = eq(right.c, q(1))
        ? `The coefficient is $${tex(correct.c)}$.`
        : `Divide the coefficients: $${tex(left.c)}\\div ${right.c.n < 0 ? `(${tex(right.c)})` : tex(right.c)}=${tex(correct.c)}$.`;
      exponentStep = left.e
        .slice(0, count)
        .map(
          (e, i) =>
            `$${variables[i]}: ${operation("-", e, right.e[i]!)}=${correct.e[i]}$`,
        )
        .join("; ");
      coefficientError =
        "Divide the numerator coefficient by the denominator coefficient.";
      exponentError =
        "Subtract each denominator exponent from its numerator exponent. Do not add the two exponents.";
    } else if (denominator) {
      // Both presentations keep the trailing factor outside the powered group.
      const n =
        representation === "power-over-factor" ? -Math.abs(outer) : outer;
      const signedPower = representation === "power-over-factor" ? n : -n;
      correct = {
        c: pow(left.c, signedPower),
        e: left.e.map((e, i) => e * signedPower - right.e[i]!),
      };
      badCoefficient = div(q(1), mul(left.c, q(-signedPower)));
      badExponents = left.e.map((e, i) =>
        e === 0 ? -right.e[i]! : -(e - signedPower) - right.e[i]!,
      );
      expression =
        representation === "power-over-factor"
          ? `\\frac{(${signed(left)})^{${n}}}{${signed(right)}}`
          : `\\frac{1}{(${signed(left)})^{${n}}\\cdot ${signed(right)}}`;
      exponentStep = wordingSince(3)
        ? `$x: ${term(left.e[0]!)}\\cdot ${term(signedPower)}-${term(right.e[0]!)}=${correct.e[0]}$`
        : `$x: (${left.e[0]})(${signedPower})-(${right.e[0]})=${correct.e[0]}$`;
      coefficientStep = `${representation === "power-over-factor" ? "The outer power applies to the coefficient" : "Moving the powered group to the numerator makes its power " + `$${signedPower}$`}: $${wordingSince(3) && /^[\d{,}.]+$/.test(tex(left.c)) ? `${tex(left.c)}^{${signedPower}}` : `(${tex(left.c)})^{${signedPower}}`}=${tex(correct.c)}$.`;
      coefficientError =
        "Raise the entire coefficient to the power, then take the reciprocal for a negative effective power. Multiplying the coefficient by the exponent is different.";
      exponentError =
        "Multiply exponents inside the powered group. The trailing denominator factor is outside that group, so subtract its exponent separately.";
    } else {
      correct = {
        c: mul(pow(left.c, outer), right.c),
        e: left.e.map((e, i) => e * outer + right.e[i]!),
      };
      badCoefficient =
        outer === 1 ? add(left.c, right.c) : mul(left.c, right.c);
      badExponents = left.e.map((e, i) =>
        i < count ? e + outer + right.e[i]! : 0,
      );
      expression = `(${signed(left)})^{${outer}}(${signed(right)})`;
      coefficientStep = `The outer power applies to the coefficient too: $${wordingSince(3) && /^[\d{,}.]+$/.test(tex(left.c)) ? tex(left.c) : `(${tex(left.c)})`}^{${outer}}(${tex(right.c)})=${tex(correct.c)}$.`;
      exponentStep = left.e
        .slice(0, count)
        .map(
          (e, i) =>
            `$${variables[i]}: ${wordingSince(3) ? `${term(e)}\\cdot ${term(outer)}${right.e[i] === 0 ? "" : `+${term(right.e[i]!)}`}` : `(${e})(${outer})${right.e[i] === 0 ? "" : `+(${right.e[i]})`}`}=${correct.e[i]}$`,
        )
        .join("; ");
      coefficientError =
        outer === 1
          ? "Multiply the coefficients of the two factors."
          : "The outer power applies to the coefficient too; a negative power also takes its reciprocal.";
      exponentError =
        "Multiply each inside exponent by the outer exponent before adding the exponent from the other factor.";
    }
    let models: Monomial[];
    if (task === "monomial-quotient" && eq(correct.c, badCoefficient)) {
      // Unit denominator coefficients need no coefficient operation. Balance
      // independent exponent errors instead, preserving bare-variable quotients.
      const wrongFirst = correct.e.map((e, i) =>
        i === 0 ? badExponents[i]! : e,
      );
      const wrongRest = correct.e.map((e, i) =>
        i === 0 ? e : badExponents[i]!,
      );
      models = [
        correct,
        { c: correct.c, e: wrongFirst },
        { c: correct.c, e: wrongRest },
        { c: correct.c, e: badExponents },
      ];
      coefficientError =
        "For the first variable, subtract its denominator exponent from its numerator exponent.";
      exponentError =
        "Subtract denominator exponents for the other variables too, keeping every sign.";
    } else {
      if (!badCoefficient.n || eq(correct.c, badCoefficient)) continue;
      models = [
        correct,
        { c: badCoefficient, e: correct.e },
        { c: correct.c, e: badExponents },
        { c: badCoefficient, e: badExponents },
      ];
    }
    if (new Set(models.map(key)).size !== 4) continue;
    // Each coefficient and each exponent pattern appears twice. A correct option
    // cannot be found by voting on the features shared by three other options.
    const render = (v: Monomial) => m(signedForm ? signed(v) : monomialTex(v));
    const variableList = variables
      .slice(0, count)
      .map((v) => m(v))
      .join(", ");
    return {
      prompt: signedForm
        ? `For nonzero real ${variableList}, which expression is equivalent to $${expression}$?`
        : `For nonzero real ${variableList}, which expression equals $${expression}$ using only positive exponents?`,
      ...choice(r, render(correct), [
        { label: render(models[1]!), feedback: coefficientError },
        { label: render(models[2]!), feedback: exponentError },
        {
          label: render(models[3]!),
          feedback: `${coefficientError} ${exponentError}`,
        },
      ]),
      hint: `In $${expression}$, ${task === "monomial-product" ? "multiply the coefficients and add exponents of matching bases" : task === "monomial-quotient" ? "divide the coefficients and subtract the bottom exponents from the top exponents" : "apply the outer power to every factor inside its parentheses first"}.`,
      explanation: [
        coefficientStep,
        `Combine the signed exponents: ${exponentStep}.`,
        ...(!signedForm && correct.e.some((e) => e < 0)
          ? [
              "Move each factor with a negative exponent across the fraction bar and make its exponent positive.",
            ]
          : []),
        ...(correct.e.slice(0, count).some((e) => e === 0)
          ? ["A zero exponent contributes 1 because the variable is nonzero."]
          : []),
        `The result is ${render(correct)}.`,
      ],
    };
  }
  throw new Error("Cannot construct distinct monomial choices");
}
