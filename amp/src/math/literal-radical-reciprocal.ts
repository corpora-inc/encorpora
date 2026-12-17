import type { Random } from "./distribution-practice";
import type { Draft } from "./distribution-practice";

type Choice = { label: string; correct?: true; feedback?: string };

const math = (tex: string) => `$${tex}$`;

/** A choice set is kept only when the expressions differ at these points. */
function distinct(
  labels: string[],
  value: (tex: string, env: Record<string, number>) => number,
  envs: Record<string, number>[],
): boolean {
  let rows: number[][];
  try {
    rows = labels.map((label) => envs.map((env) => value(label, env)));
  } catch {
    return false;
  }
  for (let i = 0; i < rows.length; i++)
    for (let j = i + 1; j < rows.length; j++)
      if (rows[i]!.every((v, k) => Math.abs(v - rows[j]![k]!) < 1e-9))
        return false;
  return true;
}

function evalTex(tex: string, env: Record<string, number>): number {
  let js = tex
    .replaceAll(" ", "")
    .replace(/\\left/g, "")
    .replace(/\\right/g, "")
    .replace(/\^\{(\d+)\}/g, "**$1")
    .replace(/\^(\d)/g, "**$1");
  for (let i = 0; i < 6; i++)
    js = js.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)");
  js = js
    .replace(/\\sqrt\{([^{}]+)\}/g, "Math.sqrt($1)")
    .replace(/([0-9a-z)])\(/g, "$1*(")
    .replace(/(\d)([a-z])/g, "$1*$2")
    .replace(/([uvwxytn])(?=[uvwxytn])/g, "$1*");
  const names = Object.keys(env);
  return new Function(...names, `return ${js};`)(
    ...names.map((name) => env[name]),
  ) as number;
}

function choiceDraft(
  prompt: string,
  choices: Choice[],
  hint: string,
  explanation: string[],
  envs: Record<string, number>[],
): Draft | null {
  const labels = choices.map((c) => c.label);
  if (new Set(labels).size !== 4) return null;
  if (!distinct(labels.map((l) => l.replaceAll("$", "")), evalTex, envs))
    return null;
  const key = choices.find((c) => c.correct)!.label.replaceAll("$", "");
  let hits = 0;
  try {
    for (const env of envs) {
      const values = labels.map((label) =>
        evalTex(label.replaceAll("$", ""), env),
      );
      const want = evalTex(key, env);
      if (values.filter((v) => Math.abs(v - want) < 1e-6).length === 1) hits++;
    }
  } catch {
    return null;
  }
  if (hits !== envs.length) return null;
  return { prompt, answer: "", hint, explanation, choices };
}

/** ratio = coefficient times a square root of (target + constant). */
function shiftedRadical(r: Random): Draft | null {
  const scale = r(2, 8);
  const coef = r(2, 6);
  const added = r(2, 40);
  const topLetter = r(0, 1) === 0 ? "x" : "y";
  const botLetter = topLetter === "x" ? "y" : "x";
  const num = scale * coef;
  const den = scale;
  const doubledNum = 2 * num;
  const doubledDen = 2 * den;
  const reduced = `\\frac{${topLetter}}{${botLetter}}`;
  const unreduced = `\\frac{${doubledNum}${topLetter}}{${doubledDen}${botLetter}}`;
  const key = `\\left(${reduced}\\right)^{2}-${added}`;
  const choices: Choice[] = [
    { label: math(key), correct: true },
    {
      label: math(`\\sqrt{${reduced}}-${added}`),
      feedback: `The isolated ratio is squared, because it equals the square root. Taking another root undoes the wrong operation.`,
    },
    {
      label: math(`\\left(${unreduced}\\right)^{2}-${added}`),
      feedback: `That ratio still has the factor ${coef} from the right side. Divide by ${coef} before squaring.`,
    },
    {
      label: math(`\\sqrt{${unreduced}}-${added}`),
      feedback: `That both keeps the factor ${coef} and takes a root instead of squaring.`,
    },
  ];
  const envs = [2, 3, 5].map((n) => ({
    x: topLetter === "x" ? n * n : n,
    y: topLetter === "y" ? n * n : n,
    w: 1,
  }));
  return choiceDraft(
    `The equation $\\frac{${num}${topLetter}}{${den}${botLetter}}=${coef}\\sqrt{w+${added}}$ relates the positive numbers $w$, $x$, and $y$. Which expression equals $w$?`,
    choices,
    `The right side is ${coef} times a square root, and the left side is a ratio with ${num} and ${den}. Divide so the square root stands alone, then square both sides and subtract ${added}.`,
    [
      `All three letters stand for positive numbers.`,
      `The left side simplifies: $\\frac{${num}${topLetter}}{${den}${botLetter}}=${coef}\\frac{${topLetter}}{${botLetter}}$.`,
      `Divide both sides by ${coef}: $\\frac{${topLetter}}{${botLetter}}=\\sqrt{w+${added}}$.`,
      `Square both sides: $\\left(\\frac{${topLetter}}{${botLetter}}\\right)^{2}=w+${added}$.`,
      `Subtract ${added}: $w=\\left(\\frac{${topLetter}}{${botLetter}}\\right)^{2}-${added}$.`,
    ],
    envs,
  );
}

function pureRadical(r: Random): Draft | null {
  const c = r(2, 20);
  const form = r(0, 2);
  const square = c * c;
  let equation = "";
  let key = "";
  let choices: Choice[] = [];
  if (form === 0) {
    equation = `u=${c}\\sqrt{\\frac{v}{w}}`;
    key = `\\frac{wu^{2}}{${square}}`;
    choices = [
      { label: math(key), correct: true },
      {
        label: math(`\\frac{wu}{${c}}`),
        feedback: `Neither $u$ nor ${c} was squared. Isolating the root and squaring squares both.`,
      },
      {
        label: math(`${square}wu^{2}`),
        feedback: `${c} was squared and multiplied instead of divided. After dividing by ${c}, the square ${square} is in the denominator.`,
      },
      {
        label: math(`\\frac{u^{2}}{${square}w}`),
        feedback: `$w$ was under the root in the denominator, so after squaring it belongs in the numerator.`,
      },
    ];
  } else if (form === 1) {
    equation = `u=\\frac{${c}\\sqrt{v}}{w}`;
    key = `\\frac{u^{2}w^{2}}{${square}}`;
    choices = [
      { label: math(key), correct: true },
      {
        label: math(`\\frac{u^{2}w^{2}}{${c}}`),
        feedback: `${c} is squared along with the rest of the isolated ratio. The denominator is ${square}, not ${c}.`,
      },
      {
        label: math(`\\frac{${square}}{u^{2}w^{2}}`),
        feedback: `That inverts the squared equation. $v$ is the radicand, so it stays in the numerator.`,
      },
      {
        label: math(`\\frac{u^{2}w}{${square}}`),
        feedback: `$w$ is outside the root in the denominator, so it is squared too. One factor of $w$ is not enough.`,
      },
    ];
  } else {
    equation = `u=\\frac{\\sqrt{${c}v}}{w}`;
    key = `\\frac{u^{2}w^{2}}{${c}}`;
    choices = [
      { label: math(key), correct: true },
      {
        label: math(`\\frac{u^{2}w^{2}}{${square}}`),
        feedback: `${c} is inside the root, so squaring brings it out once. It is not squared again.`,
      },
      {
        label: math(`\\frac{${c}}{u^{2}w^{2}}`),
        feedback: `That inverts the result. After clearing the denominator, $v$ is in the numerator.`,
      },
      {
        label: math(`\\frac{u^{2}w}{${c}}`),
        feedback: `The $w$ in the denominator is outside the root, so squaring produces $w^{2}$.`,
      },
    ];
  }
  const envs = [
    { u: 2, v: 3, w: 4 },
    { u: 3, v: 5, w: 2 },
    { u: 4, v: 7, w: 3 },
  ];
  const asked = "v";
  return choiceDraft(
    `The equation $${equation}$ relates the positive numbers $u$, $v$, and $w$. Which expression equals $${asked}$?`,
    choices,
    `In $${equation}$, ${c} and the root are the operations on $v$. Isolate the root, then square both sides.`,
    form === 0
      ? [
          `Divide by ${c}: $\\sqrt{\\frac{v}{w}}=\\frac{u}{${c}}$.`,
          `Square both sides: $\\frac{v}{w}=\\frac{u^{2}}{${square}}$.`,
          `Multiply by $w$: $v=\\frac{wu^{2}}{${square}}$.`,
        ]
      : form === 1
        ? [
            `Multiply by $w$ and divide by ${c}: $\\sqrt{v}=\\frac{uw}{${c}}$.`,
            `Square both sides: $v=\\frac{u^{2}w^{2}}{${square}}$.`,
          ]
        : [
            `Multiply by $w$: $\\sqrt{${c}v}=uw$.`,
            `Square both sides: $${c}v=u^{2}w^{2}$.`,
            `Divide by ${c}: $v=\\frac{u^{2}w^{2}}{${c}}$.`,
          ],
    envs,
  );
}

function reciprocal(r: Random): Draft | null {
  const factor = r(2, 7);
  const part = r(1, Math.floor(15 / factor));
  const coefficient = factor * part;
  const difference = r(0, 1) === 1;
  const sign = difference ? "-" : "+";
  const denom = difference ? "w-t" : "w+t";
  const combined = part === 1 ? denom : `${part}(${denom})`;
  const key = `\\frac{${factor}tw}{${denom}}`;
  // The reduced fraction is not the only choice with this denominator.
  // Omitting the factor keeps the same bottom and is still wrong.
  const shared: Choice = {
    label: math(`\\frac{tw}{${denom}}`),
    feedback: `That leaves out ${factor}. The numerator is $${factor}tw$, and $${denom}$ is the denominator.`,
  };
  const product: Choice = {
    label: math(`${coefficient}tw`),
    feedback: `That multiplies ${coefficient}, the numerator on the left, by $tw$ and stops. The right side is one fraction, so $n$ is a fraction too.`,
  };
  const binomial: Choice = {
    label: math(difference ? `${factor}(t-w)` : `${factor}(w+t)`),
    feedback: difference
      ? `That is negative, because $t-w$ is negative when $w>t$. The value of $n$ is positive, and it still has $tw$ in the numerator.`
      : `That multiplies ${factor} by the sum $w+t$. The numerator of $n$ is $${factor}tw$, and $w+t$ is the denominator.`,
  };
  const choices: Choice[] = [
    { label: math(key), correct: true },
    shared,
    r(0, 1) === 0 ? product : binomial,
    {
      label: math(`\\frac{${denom}}{${factor}tw}`),
      feedback: `That flips the fraction. $n$ has $${factor}tw$ on top and $${denom}$ on the bottom.`,
    },
  ];
  const envs = difference
    ? [
        { n: 1, t: 2, w: 5 },
        { n: 1, t: 3, w: 7 },
        { n: 1, t: 4, w: 9 },
      ]
    : [
        { n: 1, t: 2, w: 5 },
        { n: 1, t: 3, w: 4 },
        { n: 1, t: 1, w: 6 },
      ];
  const cleared = part === 1
    ? `$n=\\frac{${factor}tw}{${denom}}$.`
    : `$n=\\frac{${coefficient}tw}{${combined}}=\\frac{${factor}tw}{${denom}}$.`;
  // Tests also print the t term beside n: C/n - A/t = -A/w (or = A/w).
  const moved = r(0, 1) === 1;
  const isolated = `\\frac{${coefficient}}{n}=\\frac{${part}}{t}${sign}\\frac{${part}}{w}`;
  const equation = moved
    ? `\\frac{${coefficient}}{n}-\\frac{${part}}{t}=${difference ? "-" : ""}\\frac{${part}}{w}`
    : isolated;
  return choiceDraft(
    `The equation $${equation}$ relates the positive numbers $n$, $t$, and ${difference ? "$w$, with $w>t$" : "$w$"}. Which expression equals $n$?`,
    choices,
    `${moved ? `First add $\\frac{${part}}{t}$ to both sides. ` : ""}Write $\\frac{${part}}{t}${sign}\\frac{${part}}{w}$ as one fraction over $tw$. Then flip both sides and multiply by ${coefficient}.`,
    [
      ...(moved ? [`Add $\\frac{${part}}{t}$ to both sides: $${isolated}$.`] : []),
      `A common denominator of $t$ and $w$ is $tw$.`,
      `$\\frac{${part}}{t}${sign}\\frac{${part}}{w}=\\frac{${combined}}{tw}$.`,
      `$\\frac{${coefficient}}{n}=\\frac{${combined}}{tw}$, so ${cleared}`,
    ],
    envs,
  );
}

export function literalIsolate(r: Random, task: string): Draft {
  for (let attempt = 0; attempt < 40; attempt++) {
    const draft =
      task === "reciprocal"
        ? reciprocal(r)
        : r(0, 1) === 0
          ? shiftedRadical(r)
          : pureRadical(r);
    if (draft) return draft;
  }
  throw new Error("Need three literal isolates");
}
