import {
  choice,
  pick,
  type Item,
  type Rng,
} from "./number-geometry-clause-kit";
import {
  abs,
  add,
  coefficient,
  div,
  eq,
  m,
  mul,
  neg,
  nz,
  q,
  signedTerm,
  sub,
  tex,
  type Q,
} from "./advanced-algebra-gap-kit";

export const clearSquareTasks = [
  "clear-square-denominator",
  "clear-square-coefficient",
  "clear-square-function",
] as const;
export type ClearSquareFixture = { scale: Q; offset: Q; root: Q };
const rootText = (x: Q, all: boolean) =>
  all ? m(`\\{${tex(neg(abs(x)))},${tex(abs(x))}\\}`) : m(tex(x));
const rationalRoot = (x: Q): Q | null => {
  if (x.n < 0) return null;
  const n = Math.sqrt(x.n),
    d = Math.sqrt(x.d);
  return Number.isInteger(n) && Number.isInteger(d) ? q(n, d) : null;
};

export function clearSquareItem(
  r: Rng,
  task: string,
  format: string,
  domain: string,
  fixed?: ClearSquareFixture,
): Item {
  for (let attempt = 0; attempt < 200; attempt++) {
    // Whole denominators extend through 36 to cover the released scaling range.
    const scale =
      fixed?.scale ??
      q(
        nz(r, task === "clear-square-denominator" ? 36 : 12),
        pick(r, [1, 1, 2, 4]),
      );
    if (task !== "clear-square-function" && eq(abs(scale), q(1))) continue;
    const offset =
      task === "clear-square-function"
        ? (fixed?.offset ?? q(r(-100, 100)))
        : q(0);
    const root =
      fixed?.root ??
      (domain === "integer" ? q(r(1, 30)) : q(r(1, 20), r(2, 5)));
    if (eq(root, q(1))) continue;
    const square = mul(root, root),
      a = task === "clear-square-denominator" ? div(q(1), scale) : scale;
    const output = add(mul(a, square), offset);
    const all = format === "all-roots";
    const chosen = r(0, 1) ? root : neg(root);
    const f = (x: Q) => add(mul(a, mul(x, x)), offset);
    const tooEarly = rationalRoot(output);
    const wrongShift = rationalRoot(div(add(output, offset), a));
    const candidates = [
      ...(task === "clear-square-denominator" && tooEarly
        ? [
            {
              value: tooEarly,
              feedback:
                "Clear the denominator before taking a square root of the right side.",
            },
          ]
        : []),
      ...(offset.n && wrongShift
        ? [
            {
              value: wrongShift,
              feedback:
                "Subtract the outside constant from the output, retaining its sign. Adding it instead changes the isolated square.",
            },
          ]
        : []),
      {
        value: abs(mul(a, root)),
        feedback:
          "Undo the scaling before taking a square root. Reversing the scaling operation changes the roots.",
      },
      {
        value: square,
        feedback:
          "This is the isolated square. Take its square roots to recover the inputs.",
      },
      {
        value: div(square, q(2)),
        feedback: "Taking a square root is not division by 2.",
      },
      {
        value: abs(output),
        feedback:
          "The output is given. Undo the function's operations to recover its inputs.",
      },
    ].filter(
      (w, i, xs) =>
        w.value.n > 0 &&
        !eq(f(w.value), output) &&
        !xs.slice(0, i).some((v) => eq(v.value, w.value)),
    );
    if (candidates.length < 2) continue;
    const eligible = all
      ? candidates
      : candidates.filter((w) => w.value.d === root.d);
    if (!eligible.length) continue;
    const wrongMagnitude = pick(r, eligible);
    const otherMagnitude = candidates.find(
      (w) => !eq(w.value, wrongMagnitude.value),
    )!;
    const wrong = all
      ? [
          {
            label: rootText(root, false),
            feedback:
              "Both opposite inputs have the same square. Include both when all real solutions are requested.",
          },
          {
            label: rootText(wrongMagnitude.value, true),
            feedback: wrongMagnitude.feedback,
          },
          {
            label: rootText(wrongMagnitude.value, false),
            feedback: `${wrongMagnitude.feedback} Include both signs for a positive isolated square.`,
          },
        ]
      : [
          {
            label: rootText(wrongMagnitude.value, false),
            feedback: wrongMagnitude.feedback,
          },
          {
            label: rootText(otherMagnitude.value, false),
            feedback: otherMagnitude.feedback,
          },
          {
            label: rootText(neg(otherMagnitude.value), false),
            feedback: otherMagnitude.feedback,
          },
        ];
    // Sets use braces consistently, including the one-root misconceptions.
    if (all)
      for (const w of wrong)
        if (!w.label.includes("\\{"))
          w.label = m(`\\{${w.label.slice(1, -1)}\\}`);
    const lhs =
      task === "clear-square-denominator"
        ? `\\frac{x^2}{${tex(scale)}}`
        : `${coefficient(scale)}x^2${signedTerm(offset)}`;
    const prompt =
      task === "clear-square-function"
        ? `Let $f(x)=${lhs}$. ${all ? "Which set contains all real inputs that satisfy" : "Which listed input satisfies"} $f(x)=${tex(output)}$?`
        : `${all ? "Which set contains all real solutions" : "Which listed value of $x$ is a solution"} of $${lhs}=${tex(output)}$?`;
    return {
      prompt,
      ...choice(r, rootText(all ? root : chosen, all), wrong),
      hint:
        task === "clear-square-denominator"
          ? `In $${lhs}=${tex(output)}$, undo division by multiplying both sides by the denominator before taking square roots.`
          : `In $${lhs}=${tex(output)}$, undo ${offset.n ? "the outside shift, then " : ""}the multiplier before taking square roots.`,
      explanation: [
        ...(offset.n
          ? [
              `Subtract the outside constant: $${coefficient(a)}x^2=${tex(output)}-(${tex(offset)})=${tex(sub(output, offset))}$.`,
            ]
          : []),
        task === "clear-square-denominator"
          ? `Multiply both sides by ${m(tex(scale))}: $x^2=(${tex(output)})(${tex(scale)})=${tex(square)}$.`
          : `Divide by ${m(tex(scale))}: $x^2=\\frac{${tex(sub(output, offset))}}{${tex(scale)}}=${tex(square)}$.`,
        `Both opposite inputs have this square: $x=${tex(root)}$ or $x=${tex(neg(root))}$.`,
        all
          ? `The complete solution set is ${rootText(root, true)}.`
          : `Only ${m(tex(chosen))} is listed. Its square is ${m(tex(square))}, which gives the required output ${m(tex(output))}.`,
      ],
    };
  }
  throw new Error("Cannot construct cleared-square choices");
}
