import type { Random } from "./distribution-practice";

type Q = { n: number; d: number };
type Built = {
  prompt: string;
  answer: string;
  hint: string;
  explanation: string[];
};

const gcd = (a: number, b: number): number =>
  b ? gcd(b, a % b) : Math.abs(a);

function q(n: number, d = 1): Q {
  if (d < 0) {
    n = -n;
    d = -d;
  }
  const g = gcd(Math.abs(n), d) || 1;
  return { n: n / g, d: d / g };
}
const add = (a: Q, b: Q): Q => q(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a: Q, b: Q): Q => add(a, q(-b.n, b.d));
const mul = (a: Q, b: Q): Q => q(a.n * b.n, a.d * b.d);
const eq = (a: Q, b: Q) => a.n === b.n && a.d === b.d;
const answerText = (a: Q) => (a.d === 1 ? String(a.n) : `${a.n}/${a.d}`);
const texInt = (n: number) => {
  const body = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "{,}");
  return n < 0 ? `-${body}` : body;
};
const texQ = (a: Q) =>
  a.d === 1
    ? texInt(a.n)
    : `${a.n < 0 ? "-" : ""}\\frac{${texInt(Math.abs(a.n))}}{${a.d}}`;
const math = (tex: string) => `$${tex}$`;

/** A printed coefficient or input. Pieces of a fraction count too: an answer
 * of 2 is an echo of the 2 in 3/2. */
function echoes(value: Q, shown: Q[]): boolean {
  const key = answerText(value);
  const absKey = answerText(q(Math.abs(value.n), value.d));
  for (const item of shown) {
    const text = answerText(item);
    const absText = answerText(q(Math.abs(item.n), item.d));
    // A minus glued to a letter still shows the digits, and a leading minus
    // on a fraction still shows the positive fraction.
    if (text === key || absText === key || text === absKey || absText === absKey)
      return true;
    if (item.d !== 1 && (key === String(Math.abs(item.n)) || key === String(item.d)))
      return true;
  }
  return false;
}

function factor(a: Q): string {
  if (eq(a, q(1))) return "";
  if (eq(a, q(-1))) return "-";
  return texQ(a);
}

function constant(k: Q): string {
  if (k.n === 0) return "";
  return k.n > 0 ? `+${texQ(k)}` : texQ(k);
}

function fCall(x: Q): string {
  const body = texQ(x);
  return body.includes("\\frac") ? `f\\left(${body}\\right)` : `f(${body})`;
}

function promptFor(rule: string, x: Q): string {
  return `A function is defined by $f(x)=${rule}$. What is $${fCall(x)}$?`;
}

/** ax+b with no coefficient of 1 or a zero term. */
function linear(a: number, b: number): string {
  let head = "";
  if (a !== 0) {
    const sign = a < 0 ? "-" : "";
    const mag = Math.abs(a);
    head = `${sign}${mag === 1 ? "" : mag}x`;
  }
  if (b === 0) return head;
  if (!head) return texInt(b);
  return `${head}${b > 0 ? "+" : ""}${texInt(b)}`;
}

function vertex(r: Random): Built | null {
  const a = q(r(1, 16) * (r(0, 1) === 0 ? 1 : -1), 2);
  const drawnH = q(r(1, 80) * (r(0, 1) === 0 ? 1 : -1), 4);
  const k = q(r(-80, 80), 4);
  const form = r(0, 1) === 0 ? "x-h" : "h-x";
  // Tests write (h-x) with a positive h, never (-27/4-x).
  const h = form === "h-x" ? q(Math.abs(drawnH.n), drawnH.d) : drawnH;
  let x = q(r(-48, 48), [1, 2, 4][r(0, 2)]!);
  // Released items also evaluate exactly at the vertex: the squared term is
  // zero and the value is the constant. The learner must see that.
  const atVertex = r(0, 4) === 0;
  if (atVertex) {
    if (k.n === 0) return null;
    x = h;
  } else if (r(0, 2) === 0) {
    const step = [q(1, 4), q(1, 2), q(1)][r(0, 2)]!;
    const near = add(h, r(0, 1) === 0 ? step : q(-step.n, step.d));
    const xf = near.n / near.d;
    if (xf >= -12 && xf <= 12) x = near;
  }
  if (x.n / x.d < -12 || x.n / x.d > 12) return null;
  const diff = form === "x-h" ? sub(x, h) : sub(h, x);
  // Off the vertex task, an input that lands on the vertex is redrawn.
  if (!atVertex && diff.n === 0) return null;
  const square = mul(diff, diff);
  const scaled = mul(a, square);
  const value = add(scaled, k);
  const squaredFirst =
    form === "x-h"
      ? add(mul(a, sub(mul(x, x), h)), k)
      : add(mul(a, sub(h, mul(x, x))), k);
  if (eq(squaredFirst, value)) return null;
  if (diff.n < 0 && eq(add(mul(a, q(-square.n, square.d)), k), value))
    return null;
  const inside = form === "x-h"
    ? h.n < 0
      ? `x+${texQ(q(-h.n, h.d))}`
      : `x-${texQ(h)}`
    : `${texQ(h)}-x`;
  const rule = `${factor(a)}\\left(${inside}\\right)^{2}${constant(k)}`;
  const shown = [x, q(2)];
  if (!eq(a, q(1)) && !eq(a, q(-1))) shown.push(a);
  shown.push(h, ...(k.n === 0 ? [] : [k]));
  if (!atVertex && echoes(value, shown)) return null;
  const input = math(texQ(x));
  const one = eq(a, q(1));
  const hint = [
    `Replace $x$ with ${input}.`,
    "Work inside the parentheses first, then square that result.",
    diff.n < 0 ? "The inside is negative, and a negative number squared is positive." : "",
    one && k.n === 0
      ? ""
      : one
        ? "Then combine the constant outside the square."
        : k.n === 0
          ? "Then multiply by the factor in front of the square."
          : "Then multiply by the factor in front and combine the constant.",
  ]
    .filter(Boolean)
    .join(" ");
  const steps = [
    `Replace $x$ with ${input}. Inside the parentheses, $${inside}$ equals ${math(texQ(diff))}.`,
    diff.n === 0
      ? `Zero squared is $0$, so the whole squared term is $0$, whatever factor is in front of it.`
      : diff.n < 0
      ? `That difference is negative. Squaring it gives a positive number: $\\left(${texQ(diff)}\\right)^{2} = ${texQ(square)}$.`
      : `Square the difference: $\\left(${texQ(diff)}\\right)^{2} = ${texQ(square)}$.`,
  ];
  if (!eq(a, q(1)) && diff.n !== 0)
    steps.push(
      `Multiply by ${math(texQ(a))}: ${math(`${texQ(a)}\\times ${texQ(square)}`)} = ${math(texQ(scaled))}.`,
    );
  if (diff.n === 0) {
    steps.push(`Only the constant ${math(texQ(k))} is left.`);
  } else if (k.n !== 0) {
    const mag = math(texQ(q(Math.abs(k.n), k.d)));
    steps.push(
      k.n > 0
        ? `Add ${mag}: ${math(`${texQ(scaled)}+${texQ(k)}`)} = ${math(texQ(value))}.`
        : `Subtract ${mag}: ${math(`${texQ(scaled)}-${texQ(q(-k.n, k.d))}`)} = ${math(texQ(value))}.`,
    );
  }
  steps.push(`So $${fCall(x)} = ${texQ(value)}$.`);
  return {
    prompt: promptFor(rule, x),
    answer: answerText(value),
    hint,
    explanation: steps,
  };
}

function cubic(r: Random): Built | null {
  const a = r(1, 12) * (r(0, 1) === 0 ? 1 : -1);
  let b = 0;
  if (r(0, 2) !== 0) {
    b = r(-40, 40);
    if (b === 0) b = r(0, 1) === 0 ? r(1, 40) : -r(1, 40);
  }
  const c = r(-40, 40);
  const x = r(-8, 8);
  if (x === 0) return null;
  const cube = x * x * x;
  const value = a * cube + b * x + c;
  const shown = [q(a), q(x), q(3)];
  if (b !== 0) shown.push(q(b));
  if (c !== 0) shown.push(q(c));
  if (echoes(q(value), shown)) return null;
  const rule = `${linear(a, 0).replace(/x$/, "x^{3}")}${b === 0 ? "" : b > 0 ? `+${linear(b, 0)}` : linear(b, 0)}${c === 0 ? "" : c > 0 ? `+${texInt(c)}` : texInt(c)}`;
  const input = math(texInt(x));
  const hint = [
    `Replace $x$ with ${input}. Cube the input before multiplying.`,
    x < 0 ? "A negative number cubed stays negative." : "",
    "Multiplying the input by 3 is a different operation.",
  ]
    .filter(Boolean)
    .join(" ");
  const steps = [
    `Replace every $x$ with ${input}.`,
    x < 0
      ? `Cube first. A negative number cubed is negative: $\\left(${x}\\right)^{3} = ${texInt(cube)}$.`
      : `Cube first: $${x}^{3} = ${texInt(cube)}$.`,
  ];
  if (a === -1)
    steps.push(`The factor is $-1$, so the cube changes sign: ${math(texInt(-cube))}.`);
  else if (a !== 1)
    steps.push(
      `Multiply by ${a < 0 ? math(texInt(a)) : a}: ${math(`${texInt(a)}\\times ${cube < 0 ? `(${cube})` : texInt(cube)}`)} = ${math(texInt(a * cube))}.`,
    );
  if (b !== 0)
    steps.push(
      `The middle term is ${math(`${texInt(b)}\\times ${x < 0 ? `(${x})` : texInt(x)}`)} = ${math(texInt(b * x))}.`,
    );
  if (c !== 0) steps.push(`The constant is ${math(texInt(c))}.`);
  const parts = [a * cube];
  if (b !== 0) parts.push(b * x);
  if (c !== 0) parts.push(c);
  const joined = parts
    .map((n, i) => (i === 0 ? texInt(n) : n < 0 ? texInt(n) : `+${texInt(n)}`))
    .join("");
  steps.push(
    parts.length === 1
      ? `So $f(${x}) = ${texInt(value)}$.`
      : `Add those results: ${math(joined)} = ${math(texInt(value))}.`,
  );
  return {
    prompt: promptFor(rule, q(x)),
    answer: String(value),
    hint,
    explanation: steps,
  };
}

function rational(r: Random): Built | null {
  let a = r(-20, 20);
  const b = r(-20, 20);
  const c = r(-20, 20);
  const d = r(-20, 20);
  if (r(0, 3) === 0) a = 0;
  if ((a === 0 && b === 0) || c === 0 || b === 0) return null;
  const x = r(-12, 12);
  const den = c * x + d;
  if (den === 0 || den === 1 || den === -1) return null;
  const num = a * x + b;
  const value = q(num, den);
  const partial = add(q(a * x, den), q(b));
  if (eq(partial, value)) return null;
  const shown = [q(x), q(b), q(c)];
  if (a !== 0) shown.push(q(a));
  if (d !== 0) shown.push(q(d));
  if (echoes(value, shown)) return null;
  const rule = `\\frac{${linear(a, b)}}{${linear(c, d)}}`;
  const input = math(texInt(x));
  const slot = x < 0 ? `(${x})` : String(x);
  const placed = (coef: number, constantTerm: number) => {
    if (coef === 0) return texInt(constantTerm);
    const head =
      coef === 1 ? slot : coef === -1 ? `-${slot}` : `${texInt(coef)}\\times ${slot}`;
    if (constantTerm === 0) return head;
    return `${head}${constantTerm > 0 ? "+" : ""}${texInt(constantTerm)}`;
  };
  const shownB = b < 0 ? math(texInt(b)) : String(b);
  const hint =
    a === 0
      ? `The numerator is the constant ${shownB}. Replace $x$ with ${input} in the denominator, then divide.`
      : `Replace $x$ with ${input} in the whole numerator and the whole denominator, then divide. Dividing only the first numerator term leaves ${shownB} out of the division.`;
  const steps = [
    a === 0
      ? `The numerator does not use $x$. It is ${math(texInt(b))}.`
      : `Numerator at ${input}: ${math(placed(a, b))} = ${math(texInt(num))}.`,
    `Denominator at ${input}: ${math(placed(c, d))} = ${math(texInt(den))}.`,
    `Divide ${math(texInt(num))} by ${math(texInt(den))}: ${math(texQ(value))}.`,
    `So $f(${x}) = ${texQ(value)}$.`,
  ];
  return {
    prompt: promptFor(rule, q(x)),
    answer: answerText(value),
    hint,
    explanation: steps,
  };
}

function radical(r: Random): Built | null {
  const large = r(0, 2) === 0;
  const a = large ? 1 : r(1, 5);
  const h = large ? 0 : r(-20, 20);
  let k = large ? r(100, 500) : r(-500, 500);
  if (large && r(0, 1) === 0) k = -k;
  const s = r(1, 20);
  // s = 0 would make the value the printed outside constant. s = a makes
  // adding the radicand instead of its root give the same value.
  if (k === 0 || s === a) return null;
  const x = s * s - h;
  const value = a * s + k;
  const rootOfSum = x + k;
  const root = Math.round(Math.sqrt(rootOfSum));
  if (root * root === rootOfSum && (root === value || a * root === value))
    return null;
  const shown = [q(x), q(k)];
  if (a !== 1) shown.push(q(a));
  if (h !== 0) shown.push(q(h));
  if (echoes(q(value), shown)) return null;
  const inside = h === 0 ? "x" : h > 0 ? `x+${h}` : `x-${-h}`;
  const rule = `${a === 1 ? "" : a}\\sqrt{${inside}}${k > 0 ? "+" : ""}${texInt(k)}`;
  const input = math(texInt(x));
  const hint = [
    `Replace $x$ with ${input}.`,
    h === 0
      ? "The input is already the number under the root."
      : "Add inside the root before taking the square root.",
    a === 1 ? "" : `Then multiply the root by ${a}.`,
    k > 0 ? "Add the constant outside the root after the root is taken." : "Then combine the constant outside the root.",
  ]
    .filter(Boolean)
    .join(" ");
  const steps = [
    h === 0
      ? `The input ${input} is the radicand.`
      : `Inside the root: ${math(`${texInt(x)}${h > 0 ? "+" : ""}${texInt(h)}`)} = ${math(texInt(s * s))}.`,
    s === 1
      ? "The radicand is 1, and the square root of 1 is 1."
      : `The square root of ${math(texInt(s * s))} is ${s}.`,
  ];
  if (a !== 1)
    steps.push(`Multiply by ${a}: ${math(`${a}\\times ${s}`)} = ${math(texInt(a * s))}.`);
  steps.push(
    k > 0
      ? `Add ${math(texInt(k))}: ${math(`${a * s}+${k}`)} = ${math(texInt(value))}.`
      : `Subtract ${math(texInt(-k))}: ${math(`${a * s}-${-k}`)} = ${math(texInt(value))}.`,
  );
  steps.push(`So $f(${texInt(x)}) = ${texInt(value)}$.`);
  return {
    prompt: promptFor(rule, q(x)),
    answer: String(value),
    hint,
    explanation: steps,
  };
}

export function nonlinearRule(
  r: Random,
  task: "vertex" | "cubic" | "rational" | "radical",
): Built {
  const build =
    task === "vertex"
      ? vertex
      : task === "cubic"
        ? cubic
        : task === "rational"
          ? rational
          : radical;
  for (let attempt = 0; attempt < 80; attempt++) {
    const built = build(r);
    if (built) return built;
  }
  throw new Error("Need three nonlinear rules");
}
