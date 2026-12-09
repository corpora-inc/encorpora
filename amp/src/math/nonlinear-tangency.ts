import type { TemplateMetadata } from "./contracts";
import {
  assemble,
  constText,
  linearText,
  seeded,
  termText,
  type Random,
} from "./algebra-one-kit";
import { defineAxis } from "./variation/axes";
import {
  leastIntegerAbove,
  q,
  qAbs,
  qEq,
  qSub,
  texInt,
  texQ,
  type Q,
} from "./nonlinear-rational";

/**
 * Count stays the legacy task. The later tasks ask for a tangency coordinate
 * or for the least integer with no intersection. `since: 2` keeps a stored
 * version-1 seed on the count task.
 */
export const countTaskAxes = {
  task: defineAxis(
    "task",
    [
      "count",
      "tangent-x",
      "tangent-k",
      "tangent-height",
      "least-height",
      "least-k",
    ] as const,
    {
      legacy: "count",
      silentLegacy: true,
      since: 2,
      weights: [5, 2, 2, 2, 2, 2],
    },
  ),
};

export type CountTask = (typeof countTaskAxes.task.values)[number];

/** x-coordinate where y = ax^2+bx+c meets y = mx+k at exactly one point. */
export function tangentX(a: number, b: number, m: number): Q {
  return q(-(b - m), 2 * a);
}

/** Intercept k that makes y = mx+k tangent to y = ax^2+bx+c. */
export function tangentK(a: number, b: number, c: number, m: number): Q {
  const x = tangentX(a, b, m);
  return qSub(q(c), q(a * x.n * x.n, x.d * x.d));
}

/** Height of the vertex of y = ax^2+bx+c. */
export function vertexHeight(a: number, b: number, c: number): Q {
  return qSub(q(c), q(b * b, 4 * a));
}

/**
 * Least integer k such that y = ax^2+bx+k misses the horizontal line y = h.
 * The parabola must open upward, so the condition is a lower bound on k.
 */
export function leastConstant(a: number, b: number, h: Q): number {
  if (a <= 0) throw new Error("Upward parabola required");
  return leastIntegerAbove(qAddSafe(h, q(b * b, 4 * a)));
}

function qAddSafe(a: Q, b: Q): Q {
  return q(a.n * b.d + b.n * a.d, a.d * b.d);
}

const quadText = (a: number, b: number, c: number) =>
  `${termText(a, "x^2")}${termText(b, "x", false)}${constText(c)}`;

/** Show left − right without stacking two minus signs. */
function difference(left: number, right: number, result: number): string {
  return right < 0
    ? `$${texInt(left)} + ${texInt(-right)} = ${texInt(result)}$`
    : `$${texInt(left)} - ${texInt(right)} = ${texInt(result)}$`;
}

/** Vertex height as one equation, adding when the squared term is negative. */
function heightEquation(c: number, a: number, b: number, v: Q): string {
  const piece = q(b * b, 4 * a);
  const body =
    piece.n < 0
      ? `${texInt(c)} + ${texQ(q(-piece.n, piece.d))}`
      : `${texInt(c)} - ${texQ(piece)}`;
  return `$${body} = ${texQ(v)}$`;
}

function heightSentence(c: number, a: number, b: number, v: Q): string {
  const piece = q(b * b, 4 * a);
  const equation = heightEquation(c, a, b, v);
  return piece.n < 0
    ? `The leading coefficient is negative, so $\\frac{b^2}{4a}$ is negative. Subtracting it from the constant term gives ${equation}`
    : `Subtract $\\frac{b^2}{4a}$ from the constant term: ${equation}`;
}

const slopeText = (m: number) => linearText(m, 0);

/** One decimal place from an integer number of tenths: 25 → 2.5, −5 → −0.5. */
export function tenthsTex(tenths: number): string {
  const sign = tenths < 0 ? "−" : "";
  const t = Math.abs(tenths);
  const whole = Math.floor(t / 10);
  const frac = t % 10;
  return frac === 0 ? `${sign}${whole}` : `${sign}${whole}.${frac}`;
}

function within(v: Q, limit: number) {
  return qAbs(v).n <= limit * qAbs(v).d;
}

function shows(answer: Q, values: number[]) {
  // Every quadratic prompt shows the exponent 2. A spaced minus, as in "− 13",
  // is also read as the positive 13, so the absolute value of each coefficient
  // is on the page too.
  return (
    qEq(answer, q(2)) ||
    values.some((v) => qEq(answer, q(v)) || qEq(answer, q(Math.abs(v))))
  );
}

type Draw = {
  prompt: string;
  answer: Q;
  hint: string;
  explanation: string[];
  label: string;
  tags: string[];
};

function tangentLine(r: Random, ask: "x" | "k"): Draw | null {
  const wide = r(0, 3) === 0;
  const lim = wide ? 6 : 3;
  const a = r(0, 1) === 0 ? r(1, lim) : -r(1, lim);
  const mLim = wide ? 80 : 12;
  let m = r(-mLim, mLim);
  if (m === 0) m = 1;
  const fractional = r(0, 1) === 0;
  const x = fractional
    ? q(2 * r(-20, 19) + 1, 2)
    : q(r(0, 1) === 0 ? r(1, wide ? 12 : 6) : -r(1, wide ? 12 : 6));
  if (!within(x, 30)) return null;
  // b = m - 2ax, so the contact is exactly x. m = 0 would make that the
  // parabola's own axis, and x = 0 makes a sign error give the same value.
  const twice = q(2 * a).n * x.n;
  if (twice % x.d !== 0) return null;
  const b = m - twice / x.d;
  if (Math.abs(b) > 200) return null;
  const cLim = wide ? 200 : 40;
  const c = r(-cLim, cLim);
  const k = tangentK(a, b, c, m);
  if (!within(k, 500)) return null;
  const answer = ask === "x" ? x : k;
  const axis = q(-b, 2 * a);
  const plus = q(c * x.d * x.d + a * x.n * x.n, x.d * x.d);
  if (
    shows(answer, [a, b, c, m]) ||
    (ask === "x" && qEq(answer, k)) ||
    (ask === "k" && (qEq(answer, x) || qEq(k, plus) || qEq(k, vertexHeight(a, b, c)))) ||
    qEq(answer, axis) ||
    qEq(answer, vertexHeight(a, b, c)) ||
    qEq(x, q(0)) ||
    qEq(k, q(0))
  )
    return null;
  const quad = quadText(a, b, c);
  const slope = slopeText(m);
  const shared = `The system is $y = ${quad}$ and $y = ${slope} + k$, where $k$ is a constant. The graphs meet at exactly one point.`;
  const coef = b - m;
  const parabolaAt = qAddSafe(
    q(a * x.n * x.n, x.d * x.d),
    qAddSafe(q(b * x.n, x.d), q(c)),
  );
  const clean: string[] = [
    `A shared point uses one $x$ and the same $y$ from both equations. Set $${quad}$ equal to $${slope} + k$, then subtract the line. The $x$ coefficient that remains is ${difference(b, m, coef)}.`,
    `One meeting point means that quadratic has one solution. Divide the opposite of $${texInt(coef)}$ by $${texInt(2 * a)}$: $x = ${texQ(x)}$.`,
    ask === "x"
      ? `The original parabola's axis is $${texQ(axis)}$, which is not this $x$, because the slope $${texInt(m)}$ was removed first. The $x$-coordinate is $${texQ(x)}$.`
      : `At that $x$ the parabola equals $${texQ(parabolaAt)}$. The line equals its slope times $x$, plus $k$. Matching the two heights gives $k = ${texQ(k)}$.`,
  ];
  return {
    prompt:
      ask === "x"
        ? `${shared} What is the $x$-coordinate of that point?`
        : `${shared} What is the value of $k$?`,
    answer,
    hint:
      ask === "x"
        ? `The line's slope is ${texInt(m)}. Subtract that slope from the parabola's $x$ coefficient, ${texInt(b)}, before you look for the single solution.`
        : `The leading coefficient is ${texInt(a)} and the line's slope is ${texInt(m)}. Find the single shared $x$, then match the two heights to find $k$.`,
    explanation: clean,
    label: ask === "x" ? "x-coordinate" : "k",
    tags: [ask === "x" ? "tangent-x" : "tangent-k", fractional ? "fractional" : "integer"],
  };
}

function horizontalTangent(r: Random, least: boolean): Draw | null {
  const wide = r(0, 3) === 0;
  const lim = wide ? 6 : 3;
  // Least-integer height is asked only for a downward parabola. A horizontal
  // line below an upward parabola has no least integer that misses it.
  const a = least ? -r(1, lim) : r(0, 1) === 0 ? r(1, lim) : -r(1, lim);
  const wantInteger = r(0, 1) === 0;
  const bLim = wide ? 40 : 16;
  let b = r(-bLim, bLim);
  if (b === 0) b = 2;
  if (wantInteger) {
    // b^2/(4a) is an integer when b is a multiple of 2|a|'s square root's
    // denominator. Forcing b even and |a| = 1 makes the piece an integer.
    if (Math.abs(a) !== 1) return null;
    b = 2 * (b < 0 ? -r(1, wide ? 20 : 8) : r(1, wide ? 20 : 8));
  } else if (b % 2 === 0 && Math.abs(a) === 1) {
    b += b < 0 ? -1 : 1;
  }
  if (Math.abs(b) > 200) return null;
  const c = r(wide ? -200 : -30, wide ? 200 : 30);
  const v = vertexHeight(a, b, c);
  if (!within(v, 500)) return null;
  const integerVertex = v.d === 1;
  if (wantInteger !== integerVertex) return null;
  const axis = q(-b, 2 * a);
  const wrongSign = qSub(q(c), q(b * b, 4 * Math.abs(a)));
  if (least) {
    const answer = q(leastIntegerAbove(v));
    const wrongLeast = a < 0 ? leastIntegerAbove(wrongSign) : answer.n;
    if (
      shows(answer, [a, b, c]) ||
      qEq(answer, v) ||
      qEq(answer, axis) ||
      qEq(answer, q(-axis.n, axis.d)) ||
      wrongLeast === answer.n
    )
      return null;
    const quad = quadText(a, b, c);
    const boundary = integerVertex
      ? `The vertex height $${texQ(v)}$ is an integer, so the line $y = ${texQ(v)}$ touches the parabola. It is not a miss.`
      : `The vertex height $${texQ(v)}$ is not an integer. Every horizontal line strictly above it misses the parabola.`;
    return {
      prompt: `The system is $y = ${quad}$ and $y = k$, where $k$ is an integer. The system has no real solution. What is the least possible value of $k$?`,
      answer,
      hint: `The leading coefficient is ${texInt(a)}, so the parabola opens downward. Find the vertex height, then take the least integer strictly above it. The constant term is ${texInt(c)}.`,
      explanation: [
        `The parabola opens downward. Its highest point is the vertex, at horizontal coordinate $${texQ(axis)}$. ${heightSentence(c, a, b, v)}.`,
        boundary,
        `The least integer strictly above $${texQ(v)}$ is $${texQ(answer)}$.`,
      ],
      label: "k",
      tags: ["least-height", integerVertex ? "integer-vertex" : "fractional-vertex"],
    };
  }
  if (
    shows(v, [a, b, c]) ||
    qEq(v, axis) ||
    qEq(v, q(-axis.n, axis.d)) ||
    (a < 0 && qEq(v, wrongSign))
  )
    return null;
  const quad = quadText(a, b, c);
  const opens = a < 0 ? "downward" : "upward";
  const extreme = a < 0 ? "highest" : "lowest";
  return {
    prompt: `The system is $y = ${quad}$ and $y = k$, where $k$ is a constant. The graphs meet at exactly one point. What is the value of $k$?`,
    answer: v,
    hint: `The parabola opens ${opens}: its leading coefficient is ${texInt(a)}. A horizontal line meets it once at the ${extreme} point. The $x$ coefficient is ${texInt(b)}.`,
    explanation: [
      `A horizontal line meets the parabola once at the vertex, the ${extreme} point. The vertex's $x$-coordinate is the opposite of the $x$ coefficient divided by twice the leading coefficient: $${texQ(axis)}$.`,
      `Its height comes from the constant term and $\\frac{b^2}{4a}$. ${heightSentence(c, a, b, v)}.`,
      `So the horizontal line is $y = ${texQ(v)}$. The axis value $${texQ(axis)}$ is the $x$-coordinate of that point, not the height.`,
    ],
    label: "k",
    tags: ["tangent-height", integerVertex ? "integer-vertex" : "fractional-vertex", opens],
  };
}

function leastK(r: Random): Draw | null {
  const wide = r(0, 3) === 0;
  const a = r(1, wide ? 6 : 3);
  const bLim = wide ? 36 : 14;
  let b = r(-bLim, bLim);
  if (b === 0) b = r(1, 6);
  if (Math.abs(b) > 200) return null;
  // The known line is a signed tenth, including halves such as 2.5, and
  // sometimes an integer. The unknown is the parabola's constant term.
  const decimal = r(0, 2) !== 0;
  const span = wide ? 80 : 40;
  const tenths = decimal ? r(-span, span) : 10 * r(-Math.floor(span / 10), Math.floor(span / 10));
  if (!decimal && tenths % 10 !== 0) return null;
  const h = q(tenths, 10);
  const piece = q(b * b, 4 * a);
  const threshold = qAddSafe(h, piece);
  const answerN = leastIntegerAbove(threshold);
  if (answerN < 1 || answerN > 500) return null;
  const answer = q(answerN);
  const ignoreLine = leastIntegerAbove(piece);
  const flipped = leastIntegerAbove(qAddSafe(q(-h.n, h.d), piece));
  if (
    shows(answer, [a, b, tenths, Math.abs(tenths)]) ||
    qEq(answer, h) ||
    answerN === ignoreLine ||
    answerN === flipped ||
    answerN === 0
  )
    return null;
  const quad = `${termText(a, "x^2")}${termText(b, "x", false)}`;
  const height = tenthsTex(tenths);
  const boundary = threshold.d === 1
    ? `When $k = ${texQ(threshold)}$, the vertex sits on the line, so the graphs meet. That value is not allowed.`
    : `The cutoff $${texQ(threshold)}$ is not an integer. $k$ has to be an integer strictly greater than that cutoff.`;
  return {
    prompt: `The system is $y = ${height}$ and $y = ${quad} + k$, where $k$ is a positive integer. The system has no real solution. What is the least possible value of $k$?`,
    answer,
    hint: `The horizontal line is at $${height}$, and the leading coefficient is ${texInt(a)}. The parabola opens upward, so raising $k$ lifts the vertex. Find the smallest positive integer $k$ that puts the vertex strictly above the line.`,
    explanation: [
      `The parabola opens upward. With constant term $k$, the vertex height is $k$ minus $${texQ(piece)}$.`,
      `The graphs miss each other when that height is strictly above $${height}$${h.d === 1 ? "" : `, which is $${texQ(h)}$`}. So $k$ is strictly greater than $${texQ(threshold)}$.`,
      boundary,
      `The least integer strictly greater than $${texQ(threshold)}$ is $${texInt(answerN)}$.`,
    ],
    label: "k",
    tags: ["least-k", decimal ? "decimal-line" : "integer-line"],
  };
}

function draw(task: Exclude<CountTask, "count">, r: Random): Draw | null {
  if (task === "tangent-x") return tangentLine(r, "x");
  if (task === "tangent-k") return tangentLine(r, "k");
  if (task === "tangent-height") return horizontalTangent(r, false);
  if (task === "least-height") return horizontalTangent(r, true);
  return leastK(r);
}

/** Safe draw used only when random search finds nothing. It still depends on the seed. */
function fallback(task: Exclude<CountTask, "count">, r: Random): Draw {
  const n = r(2, 7);
  if (task === "tangent-x" || task === "tangent-k") {
    const a = 1;
    const m = 3;
    const x = q(n + 4);
    const b = m - 2 * a * x.n;
    const c = 1 - n;
    const k = tangentK(a, b, c, m);
    const quad = quadText(a, b, c);
    const slope = slopeText(m);
    const shared = `The system is $y = ${quad}$ and $y = ${slope} + k$, where $k$ is a constant. The graphs meet at exactly one point.`;
    return {
      prompt:
        task === "tangent-x"
          ? `${shared} What is the $x$-coordinate of that point?`
          : `${shared} What is the value of $k$?`,
      answer: task === "tangent-x" ? x : k,
      hint: `The line's slope is ${texInt(m)}. Subtract it from the $x$ coefficient ${texInt(b)} before you solve for one meeting point.`,
      explanation: [
        `Subtract the slope $${texInt(m)}$ from the $x$ coefficient $${texInt(b)}$. The coefficient that remains is $${texInt(b - m)}$.`,
        `One meeting point has $x = ${texQ(x)}$.`,
        task === "tangent-x"
          ? `The requested $x$-coordinate is $${texQ(x)}$.`
          : `Matching heights at that $x$ gives $k = ${texQ(k)}$.`,
      ],
      label: task === "tangent-x" ? "x-coordinate" : "k",
      tags: [task, "fallback"],
    };
  }
  if (task === "tangent-height" || task === "least-height") {
    const a = -1;
    const b = 2;
    const c = n + 5;
    const v = vertexHeight(a, b, c);
    const answer = task === "tangent-height" ? v : q(leastIntegerAbove(v));
    const quad = quadText(a, b, c);
    return {
      prompt:
        task === "tangent-height"
          ? `The system is $y = ${quad}$ and $y = k$, where $k$ is a constant. The graphs meet at exactly one point. What is the value of $k$?`
          : `The system is $y = ${quad}$ and $y = k$, where $k$ is an integer. The system has no real solution. What is the least possible value of $k$?`,
      answer,
      hint: `The leading coefficient is ${texInt(a)}, so the parabola opens downward. The $x$ coefficient is ${texInt(b)}. Use the vertex height.`,
      explanation: [
        `The vertex height is ${heightEquation(c, a, b, v)}.`,
        task === "tangent-height"
          ? `The horizontal line that meets the parabola once is $y = ${texQ(v)}$.`
          : `The least integer strictly above $${texQ(v)}$ is $${texQ(answer)}$.`,
      ],
      label: "k",
      tags: [task, "fallback"],
    };
  }
  const a = 1;
  const b = 4;
  const h = q(n + 1, 2);
  const answerN = leastConstant(a, b, h);
  const quad = `${termText(a, "x^2")}${termText(b, "x", false)}`;
  const height = tenthsTex((n + 1) * 5);
  const threshold = qAddSafe(h, q(b * b, 4 * a));
  return {
    prompt: `The system is $y = ${height}$ and $y = ${quad} + k$, where $k$ is a positive integer. The system has no real solution. What is the least possible value of $k$?`,
    answer: q(answerN),
    hint: `The horizontal line is at $${height}$, and the leading coefficient is ${texInt(a)}. Lift the vertex until it is strictly above the line.`,
    explanation: [
      `The vertex height is $k$ minus $${texQ(q(b * b, 4 * a))}$.`,
      `$k$ must be strictly greater than $${texQ(threshold)}$.`,
      `The least such positive integer is $${texInt(answerN)}$.`,
    ],
    label: "k",
    tags: ["least-k", "fallback"],
  };
}

export function buildTangency(
  meta: TemplateMetadata,
  seed: string,
  task: Exclude<CountTask, "count">,
) {
  const r = seeded(`${meta.id}:tangency`, seed);
  let drawn: Draw | null = null;
  for (let attempt = 0; attempt < 240 && !drawn; attempt++) drawn = draw(task, r);
  const ready = drawn ?? fallback(task, r);
  if (ready.explanation.some((line) => line.includes("undefined")))
    throw new Error("Incomplete tangency explanation");
  const built = assemble(
    meta,
    seed,
    {
      prompt: ready.prompt,
      answer: ready.answer,
      hint: ready.hint,
      explanation: ready.explanation,
      tags: ready.tags,
    },
    r,
    ready.label,
    "fraction",
  );
  built.problem.variant = { id: task, axes: { task } };
  return built;
}
