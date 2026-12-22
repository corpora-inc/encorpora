import { gcd, pick } from "../chain-kit";
import { shuffle } from "../distribution-practice";
import { f, graph } from "../scene/author";
import type { Random } from "../variation/axes";
import {
  choiceTask,
  drawn,
  need,
  numberTask,
  picture,
  type TestGapEntry,
  type Wrong,
} from "./kit";
import { joined, less, plus, put, quadratic } from "./terms";

/**
 * How many real solutions a quadratic has, asked across equations and as a
 * limit on a coefficient (A-REI.B.4), and a quadratic's coefficients from
 * its vertex, zeros, points or table (F-IF.C.8, A-CED.A.2).
 */
const COUNTS = [
  {
    say: "no real solutions",
    why: "less than 0, so there are no real solutions",
  },
  {
    say: "exactly one real solution",
    why: "0, so there is exactly one real solution",
  },
  {
    say: "exactly two distinct real solutions",
    why: "more than 0, so there are two",
  },
] as const;

function countAcrossEquations(r: Random) {
  const ask = pick(r, [0, 0, 1, 2]);
  type Eq = [number, number, number];
  const D = ([a, b, c]: Eq) => b * b - 4 * a * c;
  const kind = (e: Eq) => (D(e) < 0 ? 0 : D(e) === 0 ? 1 : 2);
  const draw = (want: number): Eq =>
    drawn(r, () => {
      if (want === 1) {
        const [p, q] = [r(1, 4), r(1, 7) * (r(0, 1) ? 1 : -1)];
        need(gcd(p, q) === 1);
        return [p * p, 2 * p * q, q * q];
      }
      const e: Eq = [
        r(1, 6) * (r(0, 5) ? 1 : -1),
        r(1, 12) * (r(0, 1) ? 1 : -1),
        r(1, 14) * (r(0, 3) ? 1 : -1),
      ];
      need(kind(e) === want && Math.abs(D(e)) < 200);
      return e;
    });
  const rest = shuffle(
    r,
    [0, 1, 2].filter((k) => k !== ask),
  );
  const eqs = [ask, rest[0]!, rest[1]!, pick(r, rest)].map(draw);
  // The sign of the last number alone does not decide it.
  need(eqs.slice(1).filter(([a, , c]) => a * c > 0).length >= 2);
  const text = (e: Eq) => `$${quadratic(...e)} = 0$`;
  const disc = (e: Eq) =>
    `$b^2 - 4ac = ${put(e[1])}^2 - 4 \\times ${put(e[0])} \\times ${put(e[2])} = ${D(e)}$`;
  const right = eqs[0]!;
  return choiceTask(r, {
    prompt: `Which equation has ${COUNTS[ask]!.say}?`,
    correct: text(right),
    keep: true,
    wrong: eqs.slice(1).map((e) => ({
      label: text(e),
      feedback: `Here ${disc(e)}. That is ${COUNTS[kind(e)]!.why}.`,
    })),
    hint: `For $ax^2 + bx + c = 0$, work out $b^2 - 4ac$. For ${text(eqs[1]!)} it starts with $${put(eqs[1]![1])}^2$. What does its sign tell you?`,
    explanation: [
      "The number $b^2 - 4ac$ is called the discriminant. Less than 0 means no real solutions, 0 means one, and more than 0 means two.",
      `For ${text(right)}: ${disc(right)}.`,
      `That is ${COUNTS[ask]!.why}. None of the other equations gives this.`,
    ],
  });
}

function countAcrossSquares(r: Random) {
  const ask = pick(r, [0, 1, 1, 2]);
  const make = (want: number) => {
    const a = pick(r, [1, 1, 2, 3, 4, 5]);
    const h = r(1, 12) * (r(0, 1) ? 1 : -1);
    const over = want === 0 ? -r(1, 20) : want === 1 ? 0 : r(1, 20);
    const k = r(0, 2) ? r(1, 15) * (r(0, 1) ? 1 : -1) : 0;
    // a(x - h)² + k = over + k
    const right = over + k;
    return {
      label: `$${a === 1 ? "" : a}(${less("x", h)})^2${plus(k)} = ${right}$`,
      square: `${a === 1 ? "" : a}(${less("x", h)})^2 = ${over}`,
      h,
      want,
    };
  };
  const rest = shuffle(
    r,
    [0, 1, 2].filter((k) => k !== ask),
  );
  const items = [ask, rest[0]!, rest[1]!, pick(r, rest)].map(make);
  need(new Set(items.map((i) => Math.abs(i.h))).size === 4);
  const tells = (i: (typeof items)[number]) =>
    `Alone on one side, the square gives $${i.square}$. ${
      i.want === 0
        ? "A square is never less than 0, so there are no real solutions."
        : i.want === 1
          ? `Only 0 has the square 0, so $x = ${i.h}$ is the one solution.`
          : "Two numbers, one positive and one negative, have this square. So there are two solutions."
    }`;
  const right = items[0]!;
  return choiceTask(r, {
    prompt: `Which equation has ${COUNTS[ask]!.say}?`,
    correct: right.label,
    keep: true,
    wrong: items.slice(1).map((i) => ({ label: i.label, feedback: tells(i) })),
    hint: `Leave the square alone on one side, starting with ${items[1]!.label}. Then ask: is the other side positive, 0 or negative?`,
    explanation: [
      "Move the number outside the square to the other side. A square can equal a positive number in two ways, 0 in one way and a negative number in no way.",
      `For ${right.label}: ${tells(right)}`,
    ],
  });
}

function extremeInteger(r: Random) {
  const which = pick(r, ["a", "c", "b"] as const);
  const down = r(0, 2) === 0;
  const s = down ? -1 : 1;
  if (which === "b") {
    // b² < 4ac
    const [a, c] = [r(1, 9), r(1, 60)];
    const lim = 4 * a * c;
    const answer = Math.ceil(Math.sqrt(lim)) - 1;
    need(answer >= 3 && answer !== a && answer !== c);
    return numberTask({
      prompt: `In the equation $${s === -1 ? "-" : ""}${a === 1 ? "" : a}x^2 + bx ${s < 0 ? "-" : "+"} ${c} = 0$, $b$ is an integer. The equation has no real solutions. What is the greatest possible value of $b$?`,
      answer,
      label: "Greatest value of b",
      hint: `There are no real solutions when $b^2 - 4ac$ is less than 0. Here $4ac = 4 \\times ${put(s * a)} \\times ${put(s * c)}$.`,
      explanation: [
        `A quadratic equation has no real solutions when $b^2 - 4ac < 0$.`,
        `Here $4ac = 4 \\times ${put(s * a)} \\times ${put(s * c)} = ${lim}$, so $b^2 < ${lim}$.`,
        `$${answer}^2 = ${answer * answer}$ is less than $${lim}$, and $${answer + 1}^2 = ${(answer + 1) ** 2}$ is not. The greatest integer is $${answer}$.`,
      ],
    });
  }
  // The unknown is the first or the last number: b² < 4 · known · k.
  const known = r(1, 9);
  const b = r(3, 24) * (r(0, 1) ? 1 : -1);
  const q = (b * b) / (4 * known);
  const least = Math.floor(q) + 1;
  const answer = s * least;
  need(least >= 2 && least < 90 && least !== known && least !== Math.abs(b));
  const k = which;
  const eq =
    which === "a"
      ? `ax^2${plus(b)}x${plus(s * known)} = 0`
      : `${s * known === 1 ? "" : s * known === -1 ? "-" : s * known}x^2${plus(b)}x + c = 0`;
  const word = down ? "greatest" : "least";
  return numberTask({
    prompt: `In the equation $${eq}$, $${k}$ is ${which === "a" ? "an integer that is not 0" : "an integer"}. The equation has no real solutions. What is the ${word} possible value of $${k}$?`,
    answer,
    label: `${down ? "Greatest" : "Least"} value of ${k}`,
    hint: `There are no real solutions when $b^2 - 4ac$ is less than 0. Here $b^2 = ${put(b)}^2$. How large must $4ac$ be?`,
    explanation: [
      `A quadratic equation has no real solutions when $b^2 - 4ac < 0$, which means $b^2 < 4ac$.`,
      `Here $${b * b} < 4 \\times ${put(s * known)} \\times ${k}$, so $${b * b} < ${4 * s * known}${k}$.`,
      down
        ? `Divide by $${-4 * known}$, a negative number. The sign turns around: $${k} < -\\frac{${b * b}}{${4 * known}}$, about $${(-q).toFixed(2)}$.`
        : `Divide by $${4 * known}$: $${k} > \\frac{${b * b}}{${4 * known}}$, about $${q.toFixed(2)}$.`,
      `The ${word} integer that fits is $${answer}$.`,
    ],
  });
}

function coefficientSum(r: Random) {
  if (r(0, 1)) {
    // Zeros known, first number an integer greater than 1: a + b = a(1 - p - q).
    const [p, q] = [r(1, 9) * (r(0, 1) ? 1 : -1), r(1, 9) * (r(0, 1) ? 1 : -1)];
    const unit = 1 - p - q;
    need(p < q && Math.abs(unit) >= 4 && p + q !== 0);
    const a = r(2, 5);
    const right = a * unit;
    const off = shuffle(
      r,
      [1, 2, 3, -1, -2, -3].map((d) => (a + (d % 3)) * unit + d),
    ).filter((v) => v % unit !== 0);
    const wrong: Wrong[] = [
      {
        label: `$${unit}$`,
        feedback: `This is the sum when $a = 1$. The problem says that $a$ is greater than 1.`,
      },
      ...off.map((v) => ({
        label: `$${v}$`,
        feedback: `The sum is $${unit}a$. No integer $a$ gives $${v}$.`,
      })),
    ];
    return choiceTask(r, {
      prompt: `The function $f(x) = ax^2 + bx + c$ has zeros at $x = ${p}$ and $x = ${q}$, where $a$ is an integer greater than 1. Which could be the value of $a + b$?`,
      correct: `$${right}$`,
      wrong,
      hint: `The zeros $${p}$ and $${q}$ give the factors: $f(x) = a(${less("x", p)})(${less("x", q)})$. Multiply out. What is $b$ in terms of $a$?`,
      explanation: [
        `A quadratic with these zeros is $f(x) = a(${less("x", p)})(${less("x", q)}) = a(${quadratic(1, -p - q, p * q)})$.`,
        `So $b = ${-p - q === 1 ? "" : -p - q === -1 ? "-" : -p - q}a$, and $a + b = ${unit}a$.`,
        `With $a$ an integer greater than 1, the sum is a multiple of $${unit}$. For $a = ${a}$ it is $${right}$.`,
      ],
    });
  }
  const h = r(2, 9);
  const k = r(6, 40) * (r(0, 1) ? 1 : -1);
  const up = k < 0;
  const beyond = (d: number) => k + (up ? d : -d);
  const right = beyond(r(2, 20));
  need(right !== 0);
  const wrong = [
    {
      label: `$${k}$`,
      feedback: `The value $${k}$ is reached only at $x = ${h}$, the vertex. The sum is $f(1)$.`,
    },
    ...[r(1, 9), r(10, 18), r(19, 27)].map((d) => ({
      label: `$${beyond(-d)}$`,
      feedback: `The sum is $f(1)$. The parabola opens ${up ? "up" : "down"}, so no value is ${up ? "less" : "more"} than $${k}$.`,
    })),
  ];
  return choiceTask(r, {
    prompt: `The graph of $y = ax^2 + bx + c$ in the $xy$-plane has its vertex at $(${h}, ${k})$ and crosses the $x$-axis at two points. Which could be the value of $a + b + c$?`,
    correct: `$${right}$`,
    wrong,
    hint: `Put $x = 1$ into $ax^2 + bx + c$. So $a + b + c$ is a height on the graph. Does the parabola open up or down from $(${h}, ${k})$?`,
    explanation: [
      "At $x = 1$ the rule gives $a + b + c$. So the sum is the height of the graph at $x = 1$.",
      `The vertex is ${up ? "below" : "above"} the $x$-axis, and the graph crosses that axis twice. So the parabola opens ${up ? "up" : "down"}, and the vertex is its ${up ? "lowest" : "highest"} point.`,
      `Every other height is ${up ? "more" : "less"} than $${k}$. Since $x = 1$ is not the vertex, the sum is ${up ? "more" : "less"} than $${k}$. Only $${right}$ is.`,
    ],
  });
}

function pointsOnGraph(r: Random) {
  const a = pick(r, [1, 1, 2, -1, -2]);
  const h = r(-3, 3);
  const k = r(-7, 7);
  const [b, c] = [-2 * a * h, a * h * h + k];
  const [x1, x2] = [h - r(1, 3), h + r(1, 3)];
  const at = (x: number) => a * x * x + b * x + c;
  need(b !== 0 && c !== 0 && x1 !== 0 && x2 !== 0 && x1 + x2 !== 0);
  need([at(x1), at(x2), k].every((v) => Math.abs(v) <= 9));
  need(h - x1 !== x2 - h);
  const answer = b * c;
  return numberTask({
    prompt: `The graph shows the parabola $y = ${a === 1 ? "" : a === -1 ? "-" : a}x^2 + bx + c$, where $b$ and $c$ are constants. It passes through the points $P(${x1}, ${at(x1)})$ and $Q(${x2}, ${at(x2)})$. What is the value of $bc$?`,
    answer,
    label: "Value of bc",
    hint: `Each point makes the equation true. Put $x = ${x1}$ and $y = ${at(x1)}$ into it to get one equation in $b$ and $c$. Then do the same with $Q$.`,
    explanation: [
      `Point $P$ gives $${at(x1)} = ${joined([
        [a * x1 * x1, ""],
        [x1, "b"],
        [1, "c"],
      ])}$. Point $Q$ gives $${at(x2)} = ${joined([
        [a * x2 * x2, ""],
        [x2, "b"],
        [1, "c"],
      ])}$.`,
      `Move the numbers to one side: $${joined([
        [x1, "b"],
        [1, "c"],
      ])} = ${at(x1) - a * x1 * x1}$ and $${joined([
        [x2, "b"],
        [1, "c"],
      ])} = ${at(x2) - a * x2 * x2}$.`,
      `Subtract the first from the second: $${x2 - x1 === 1 ? "" : x2 - x1}b = ${at(x2) - a * x2 * x2 - at(x1) + a * x1 * x1}$, so $b = ${b}$. Then $c = ${c}$.`,
      `The product is $bc = ${put(b)} \\times ${put(c)} = ${answer}$.`,
    ],
    figure: picture(
      graph({
        x: [-8, 8],
        y: [-10, 10],
        grid: 1,
        tick: 2,
        axisNames: ["x", "y"],
      })
        .curve(f.poly(a, b, c))
        .point(x1, at(x1), "P")
        .point(x2, at(x2), "Q")
        .scene({ width: 320, maxHeight: 340 }),
    ),
  });
}

function vertexToStandard(r: Random) {
  const a = pick(r, [1, 2, 3, 4, -1, -2, -3]);
  const h = r(1, 7) * (r(0, 1) ? 1 : -1);
  const k = r(1, 12) * (r(0, 1) ? 1 : -1);
  const step = pick(r, [1, 2, 3, -1, -2, -3]);
  const [x, y] = [h + step, a * step * step + k];
  need(x !== 0 && Math.abs(y) <= 40 && Math.abs(a) !== 1);
  const eq = (p: number, q: number, s: number) =>
    `$f(x) = ${quadratic(p, q, s)}$`;
  const [b, c] = [-2 * a * h, a * h * h + k];
  need(c !== 0);
  const wrong: Wrong[] = [
    {
      label: eq(a, -b, c),
      feedback: `This has its vertex at $x = ${-h}$. The vertex form is $a(${less("x", h)})^2${plus(k)}$.`,
    },
    {
      label: eq(1, -2 * h, h * h + k),
      feedback: `This has $a = 1$. At $x = ${x}$ it gives $${step * step + k}$, not $${y}$.`,
    },
    {
      label: eq(-a, -b, -a * h * h + k),
      feedback: `This has the right vertex but opens the other way. At $x = ${x}$ it gives $${-a * step * step + k}$, not $${y}$.`,
    },
    {
      label: eq(a, b, h * h + k),
      feedback: `The number $a = ${a}$ multiplies every term of the square, the last one too.`,
    },
    {
      label: eq(a, -2 * h, h * h + k),
      feedback: `The number $a = ${a}$ multiplies every term of the square, not only the first.`,
    },
    {
      label: eq(a, b, a * h * h),
      feedback: `The $${k}$ of the vertex was left out at the end.`,
    },
    {
      label: eq(a, b, a * h * h - k),
      feedback: `The $y$-coordinate of the vertex is added: $${plus(k).trim()}$.`,
    },
  ];
  return choiceTask(r, {
    prompt: `The graph of the quadratic function $f$ has its vertex at $(${h}, ${k})$ and passes through $(${x}, ${y})$. Which equation defines $f$?`,
    correct: eq(a, b, c),
    wrong,
    hint: `With the vertex at $(${h}, ${k})$, write $f(x) = a(${less("x", h)})^2${plus(k)}$. Use the other point to find $a$.`,
    explanation: [
      `A parabola with vertex $(${h}, ${k})$ has the rule $f(x) = a(${less("x", h)})^2${plus(k)}$.`,
      `At $x = ${x}$ the value is $${y}$: $${y} = a \\times ${put(step)}^2${plus(k)}$. So ${step * step === 1 ? "" : `$${step * step}a = ${y - k}$ and `}$a = ${a}$.`,
      `Square: $(${less("x", h)})^2 = ${quadratic(1, -2 * h, h * h)}$. Multiply each term by $${a}$: $${quadratic(a, b, a * h * h)}$.`,
      `${k < 0 ? "Subtract" : "Add"} $${Math.abs(k)}$: $f(x) = ${quadratic(a, b, c)}$.`,
    ],
  });
}

function equalOutputs(r: Random) {
  const a = pick(r, [1, 2, 3, -1, -2]);
  const p = r(-6, 5);
  const q = p + r(2, 8);
  const k = r(2, 20) * (r(0, 1) ? 1 : -1);
  const t = r(-8, 9);
  need(t !== p && t !== q && p !== 0 && q !== 0 && p + q !== 0);
  need(Math.abs(t - p) !== Math.abs(q - t));
  const at = (x: number) => a * (x - p) * (x - q) + k;
  need(Math.abs(at(t)) <= 99 && at(t) !== k);
  const xs = [p, q, t].sort((u, v) => u - v);
  need(xs[1]! - xs[0]! !== xs[2]! - xs[1]!);
  const lead = a === 1 ? "" : a === -1 ? "-" : `${a}`;
  const rule = (u: number, v: number, s: number, m = lead) =>
    `$f(x) = ${m}(${less("x", u)})(${less("x", v)})${plus(s)}$`;
  const wrong: Wrong[] = [
    {
      label: rule(-p, -q, k),
      feedback: `At $x = ${p}$ the first factor should be 0. In $${less("x", -p)}$ it is not.`,
    },
    {
      label: rule(p, q, -k),
      feedback: `At $x = ${p}$ this gives $${-k}$, not $${k}$.`,
    },
    {
      label: rule(-p, -q, -k),
      feedback: `At $x = ${p}$ the product should be 0, and the value should be $${k}$.`,
    },
    {
      label: rule(p, q, k, a < 0 ? (a === -1 ? "" : `${-a}`) : `-${lead}`),
      feedback: `This is right at $x = ${p}$ and $x = ${q}$. At $x = ${t}$ it gives $${2 * k - at(t)}$, not $${at(t)}$.`,
    },
    {
      label: rule(p, -q, k),
      feedback: `At $x = ${q}$ the second factor should be 0. In $${less("x", -q)}$ it is not.`,
    },
  ];
  return choiceTask(r, {
    prompt: `The table shows three values of $x$ and their values of $f(x)$ for a quadratic function $f$. Which equation defines $f$? $\\begin{array}{c|ccc}x&${xs.join("&")}\\\\\\hline f(x)&${xs.map(at).join("&")}\\end{array}$`,
    correct: rule(p, q, k),
    wrong,
    hint: `Two inputs give the same value, $${k}$. A product with factors that are 0 at $x = ${p}$ and at $x = ${q}$ adds nothing there.`,
    explanation: [
      `The value is $${k}$ at both $x = ${p}$ and $x = ${q}$. So $f(x) - ${put(k)}$ is 0 at both, and $f(x) = a(${less("x", p)})(${less("x", q)})${plus(k)}$.`,
      `Use the third pair. At $x = ${t}$ the factors are $${t - p}$ and $${t - q}$, with product $${(t - p) * (t - q)}$.`,
      `So $${at(t)} = ${(t - p) * (t - q)}a${plus(k)}$, which gives $a = ${a}$.`,
      `The equation is ${rule(p, q, k)}.`,
    ],
  });
}

const DISC: Record<string, string> = {
  rational: "two different real solutions, both rational",
  irrational: "two different real solutions, both irrational",
  equal: "one real solution",
  none: "no real solutions",
};
function discriminantValue(r: Random) {
  const ask = pick(r, [
    "irrational",
    "irrational",
    "rational",
    "none",
    "equal",
  ]);
  const roots = shuffle(r, [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const squares = roots.slice(0, 2).map((v) => v * v);
  const others = shuffle(
    r,
    Array.from({ length: 120 }, (_, i) => i + 2).filter(
      (v) => !Number.isInteger(Math.sqrt(v)),
    ),
  );
  const value = (kind: string, i: number) =>
    kind === "rational"
      ? squares[i % 2]!
      : kind === "irrational"
        ? others[i]!
        : kind === "none"
          ? r(0, 1)
            ? -squares[i % 2]!
            : -others[i + 4]!
          : 0;
  const kinds = [
    ask,
    ...shuffle(
      r,
      Object.keys(DISC).filter((k) => k !== ask),
    ),
  ];
  const label = (v: number) => `$${v}$`;
  const why = (kind: string, v: number) =>
    kind === "rational"
      ? `$${v} = ${Math.sqrt(v)}^2$ is a perfect square, so the solutions are rational and different.`
      : kind === "irrational"
        ? `$${v}$ is positive but not a perfect square, so its square root is irrational. There are two different irrational solutions.`
        : kind === "none"
          ? `$${v}$ is negative, and no real number has a negative square. There are no real solutions.`
          : "With 0 under the root, both signs give the same number. There is one real solution.";
  const vals = kinds.map((k, i) => value(k, i));
  const a = r(2, 9);
  return choiceTask(r, {
    prompt: `The equation $${a}x^2 + bx + c = 0$ has integer coefficients and ${DISC[ask]}. Which could be the value of $b^2 - 4ac$?`,
    correct: label(vals[0]!),
    keep: true,
    wrong: kinds.slice(1).map((k, i) => ({
      label: label(vals[i + 1]!),
      feedback: why(k, vals[i + 1]!),
    })),
    hint: `The solutions are $\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2 \\times ${a}}$. What kind of number must the root be?`,
    explanation: [
      "In the quadratic formula, $b^2 - 4ac$ is under a square root. It is called the discriminant.",
      why(ask, vals[0]!),
      `So the value could be $${vals[0]!}$.`,
    ],
  });
}

const counting = {
  "equation-by-count": countAcrossEquations,
  "square-equation-by-count": countAcrossSquares,
  "discriminant-value": discriminantValue,
} as const;
const data = {
  "coefficient-sum-possible": coefficientSum,
  "coefficients-from-graph": pointsOnGraph,
  "vertex-to-standard": vertexToStandard,
  "table-equal-outputs": equalOutputs,
} as const;
export const quadraticTasks: Record<string, TestGapEntry> = {
  "quadratic-real-solution-count": {
    since: 2,
    tasks: Object.keys(counting),
    capabilities: ["single-choice-v1"],
    build: (r, task) => drawn(r, counting[task as keyof typeof counting]),
  },
  "quadratic-parameter-root": {
    since: 3,
    tasks: ["integer-limit-no-solution"],
    capabilities: [],
    build: (r) => drawn(r, extremeInteger),
  },
  "quadratic-from-data": {
    since: 2,
    tasks: Object.keys(data),
    capabilities: ["single-choice-v1"],
    numeric: true,
    build: (r, task) => drawn(r, data[task as keyof typeof data]),
  },
};
