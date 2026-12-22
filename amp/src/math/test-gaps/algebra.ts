import { gcd, pick } from "../chain-kit";
import type { Random } from "../variation/axes";
import type { ClauseSurface } from "../clause-kit";
import {
  choiceTask,
  drawn,
  need,
  notPrinted,
  type TestGapEntry,
  type Wrong,
} from "./kit";
import { joined, less, quadratic, ratio } from "./terms";

/**
 * Fractions with letters in them (A-APR.D.6 and A-APR.D.7), and roots and
 * fraction exponents with a coefficient, a numeric base or an unknown
 * exponent (N-RN.A.2).
 */
const frac = (n: string, d: string) => `\\frac{${n}}{${d}}`;

function addTerm(r: Random) {
  const x = "x";
  const a = pick(r, ["a", "b", "k", "n"]);
  const h = r(1, 9) * (r(0, 1) ? 1 : -1);
  const k = r(2, 12);
  const m = r(1, 5);
  need(k !== m && k !== Math.abs(h));
  const num = (n: number) => (n === 1 ? "" : `${n}`);
  const D = less(x, h);
  const inside = quadratic(m, -m * h, k);
  const ok = `$${frac(`${a}(${inside})`, D)}$`;
  const wrong: Wrong[] = [
    {
      label: `$${frac(
        `${a}(${joined([
          [m, x],
          [k, ""],
        ])})`,
        D,
      )}$`,
      feedback: `The term $${num(m)}${a}${x}$ needs the denominator $${D}$ first. Multiply it by $${D}$, top and bottom.`,
    },
    {
      label: `$${frac(
        `${a}(${joined([
          [m, "x^2"],
          [k, ""],
        ])})`,
        D,
      )}$`,
      feedback: `$${num(m)}${x}$ times $${D}$ has two terms: $${joined([
        [m, "x^2"],
        [-m * h, x],
      ])}$.`,
    },
    {
      label: `$${frac(`${a}(${quadratic(m, m * h, k)})`, D)}$`,
      feedback: `Check the sign: $${num(m)}${x}(${D}) = ${joined([
        [m, "x^2"],
        [-m * h, x],
      ])}$.`,
    },
    {
      label: `$${frac(`${a}(${inside})`, `${x}(${D})`)}$`,
      feedback: `The common denominator is $${D}$. The term $${num(m)}${a}${x}$ has the denominator 1, not $${x}$.`,
    },
    {
      label: `$${frac(`${a}(${quadratic(k, -k * h, m)})`, D)}$`,
      feedback: `The $${k}$ is already over $${D}$. Only the other term is multiplied by $${D}$.`,
    },
    {
      label: `$${frac(`${a}^2(${inside})`, D)}$`,
      feedback: `The letter $${a}$ is a factor of each term. When it is taken out of a sum, it is taken out once.`,
    },
  ];
  return choiceTask(r, {
    prompt: `Which expression is equivalent to $${frac(`${k}${a}`, D)} + ${num(m)}${a}${x}$, where $${x} \\ne ${h}$?`,
    correct: ok,
    wrong,
    hint: `Write $${num(m)}${a}${x}$ as a fraction with the denominator $${D}$. What must its top be?`,
    explanation: [
      `A sum of fractions needs one denominator. Multiply $${num(m)}${a}${x}$ by $${frac(D, D)}$, which equals 1.`,
      `The sum is $${frac(`${k}${a} + ${num(m)}${a}${x}(${D})`, D)}$.`,
      `Both terms on top have the factor $${a}$. Take it out: $${a}(${k} + ${num(m)}${x}(${D})) = ${a}(${inside})$.`,
      `The result is ${ok}.`,
    ],
  });
}

function factorFirst(r: Random) {
  if (r(0, 2) === 0) {
    // Denominators that are opposites of each other.
    const h = r(2, 9);
    const p = r(2, 9);
    const whole = r(0, 1) === 1;
    const q = whole ? p * h : r(2, 30);
    need(q !== p && (whole || q % p !== 0));
    const top = (n: number, c: number) =>
      joined([
        [n, "x"],
        [c, ""],
      ]);
    const D = less("x", h);
    const ok = whole ? `$${p}$` : `$${frac(top(p, -q), D)}$`;
    const wrong: Wrong[] = [
      {
        label: whole ? `$-${p}$` : `$${frac(top(-p, q), D)}$`,
        feedback: `The first fraction keeps its sign. Only the second one changes.`,
      },
      {
        label: `$${frac(top(p, q), D)}$`,
        feedback: `$${h} - x$ is the opposite of $${D}$. Writing the second fraction over $${D}$ changes its sign.`,
      },
      {
        label: whole ? "$0$" : `$${frac(top(p, q), `(${D})(${h} - x)`)}$`,
        feedback: whole
          ? `The two fractions are not opposites. Their tops over $${D}$ add to $${top(p, -q)}$.`
          : `The denominators are opposites, so $${D}$ alone is a common denominator.`,
      },
      {
        label: whole ? `$${p * h}$` : `$${frac(top(p, -q), `${h} - x`)}$`,
        feedback: whole
          ? `The top is $${top(p, -q)} = ${p}(${D})$. The factor $${D}$ cancels, and ${p} is left.`
          : `The top belongs over $${D}$, the denominator of the first fraction.`,
      },
    ];
    return choiceTask(r, {
      prompt: `Which expression is equivalent to $${frac(`${p}x`, D)} + ${frac(`${q}`, `${h} - x`)}$, where $x \\ne ${h}$?`,
      correct: ok,
      wrong,
      hint: `Compare $${h} - x$ with $${D}$. If $x = ${h + 1}$, what is each of them?`,
      explanation: [
        `$${h} - x = -(${D})$, so $${frac(`${q}`, `${h} - x`)} = -${frac(`${q}`, D)}$.`,
        `Now both fractions have the denominator $${D}$: $${frac(`${p}x`, D)} - ${frac(`${q}`, D)} = ${frac(top(p, -q), D)}$.`,
        ...(whole
          ? [
              `The top is $${top(p, -q)} = ${p}(${D})$. The factor $${D}$ cancels, and the result is $${p}$.`,
            ]
          : []),
      ],
    });
  }
  const s = r(0, 1) ? 1 : -1;
  const S = s > 0 ? "+" : "-";
  const [p, q] = [r(1, 12), r(1, 12)];
  need(p !== q);
  const [M, big] = pick(r, [
    ["x", `x^2 ${S} xy`],
    ["xy", `x^2y ${S} xy^2`],
    ["y", `xy ${S} y^2`],
    ["x^2", `x^3 ${S} x^2y`],
  ] as const);
  const D = `x ${S} y`;
  const n = (c: number) => (c === 1 ? "" : `${c}`);
  const ok = `$${frac(`${p} + ${n(q)}${M}`, big)}$`;
  const swap = r(0, 1) === 1;
  const F1 = frac(`${p}`, big);
  const F2 = frac(`${q}`, D);
  const wrong: Wrong[] = [
    {
      label: `$${frac(`${p + q}`, big)}$`,
      feedback: `The second fraction has the denominator $${D}$. Its top and bottom must be multiplied by $${M}$ first.`,
    },
    {
      label: `$${frac(`${q} + ${n(p)}${M}`, big)}$`,
      feedback: `The fraction with $${big}$ already has the common denominator. The other one is multiplied by $${M}$.`,
    },
    {
      label: `$${frac(`${n(p + q)}${M}`, big)}$`,
      feedback: `Only the fraction over $${D}$ is multiplied by $${M}$. The ${p} stays as it is.`,
    },
    {
      label: `$${frac(`${p} + ${n(q)}${M}`, D)}$`,
      feedback: `The common denominator is $${big}$, not $${D}$.`,
    },
    {
      label: `$${frac(`${p + q}`, D)}$`,
      feedback: `Denominators are not the same here, so the tops cannot be added yet.`,
    },
    {
      label: `$${frac(`${q} + ${n(p)}${M}`, D)}$`,
      feedback: `The common denominator is $${big} = ${M}(${D})$. The ${q} is multiplied by $${M}$, not the ${p}.`,
    },
  ];
  return choiceTask(r, {
    prompt: `Which expression is equivalent to $${swap ? F2 : F1} + ${swap ? F1 : F2}$ for all allowed values of $x$ and $y$?`,
    correct: ok,
    wrong,
    hint: `Factor $${big}$. Which factor does it share with the denominator of $${F2}$?`,
    explanation: [
      `Factor the longer denominator: $${big} = ${M}(${D})$. So it is a common denominator.`,
      `Multiply the top and bottom of $${F2}$ by $${M}$: $${frac(`${n(q)}${M}`, big)}$.`,
      `Add the tops: ${ok}.`,
    ],
  });
}

function commonBinomial(r: Random) {
  const h = r(1, 12) * (r(0, 1) ? 1 : -1);
  const n = r(1, 12) * (r(0, 1) ? 1 : -1);
  const k = r(2, 9);
  need(n !== h && n !== -h && Math.abs(n) !== k);
  const B = less("x", h);
  const top = `x(${B})${n < 0 ? " + " : " - "}${Math.abs(n)}(${B})`;
  const bottom = joined([
    [k, "x"],
    [-k * h, ""],
  ]);
  const F = (u: string, v: string) => `$${frac(u, v)}$`;
  return choiceTask(r, {
    prompt: `Which expression is equivalent to $${frac(top, bottom)}$, where $x \\ne ${h}$?`,
    correct: F(less("x", n), `${k}`),
    wrong: [
      {
        label: F(less("x", -n), `${k}`),
        feedback: `Check the sign in front of $${Math.abs(n)}(${B})$.`,
      },
      {
        label: F(less("x", n), `${k}x`),
        feedback: `The bottom is $${k}(${B})$. After $${B}$ cancels, only ${k} is left.`,
      },
      {
        label: F(less("x", h), `${k}`),
        feedback: `The factor $${B}$ cancels. The factor that is left on top is $${less("x", n)}$.`,
      },
      {
        label: F(
          joined([
            [1, "x^2"],
            [-n, ""],
          ]),
          `${k}`,
        ),
        feedback: `Take $${B}$ out of both terms on top. What is left is $${less("x", n)}$.`,
      },
      {
        label: `$${less("x", n)}$`,
        feedback: `The bottom is $${k}(${B})$. The ${k} does not cancel.`,
      },
      {
        label: F(less("x", -n), `${k}x`),
        feedback: `Check the sign of the ${Math.abs(n)}, and factor the bottom: $${k}(${B})$.`,
      },
    ],
    hint: `Both terms on top have the same factor in parentheses. Can you find $${B}$ in $${bottom}$ too?`,
    explanation: [
      `Both terms on top have the factor $${B}$: $${top} = (${B})(${less("x", n)})$.`,
      `The bottom has it too: $${bottom} = ${k}(${B})$.`,
      `Since $x \\ne ${h}$, the factor $${B}$ is not 0 and cancels. The result is ${F(less("x", n), `${k}`)}.`,
    ],
  });
}

function cubicQuotient(r: Random) {
  // k x (x - h)(x + h) over m x² (x + h), with the top written either way.
  const h = r(1, 9);
  const k = r(2, 9);
  const s = r(0, 1) ? 1 : -1; // which factor the bottom shares
  const turned = r(0, 1) === 1;
  const x3: [number, string] = [k, "x^3"];
  const x1: [number, string] = [-k * h * h, "x"];
  const top = turned
    ? joined([
        [k * h * h, "x"],
        [-k, "x^3"],
      ])
    : joined([x3, x1]);
  const bottom = joined([
    [1, "x^3"],
    [s * h, "x^2"],
  ]);
  const F = (u: string, v: string) => `$${frac(u, v)}$`;
  const kn = `${k}`;
  // top = ±k x (x - h)(x + h); bottom = x²(x + s h)
  const left = less("x", s * h); // the factor that stays
  const rev = joined([
    [s * h, ""],
    [-1, "x"],
  ]);
  const good = turned ? F(`${kn}(${rev})`, "x") : F(`${kn}(${left})`, "x");
  const other = less("x", -s * h);
  const gone = `$x + ${h}$ or $x - ${h}$`;
  return choiceTask(r, {
    prompt: `Which expression is equivalent to $${frac(top, bottom)}$, where $x \\ne 0$ and $x \\ne ${-s * h}$?`,
    correct: good,
    wrong: [
      {
        label: turned ? F(`${kn}(${left})`, "x") : F(`${kn}(${rev})`, "x"),
        feedback: `Check the sign. With $x = ${h + 1}$ the top is ${turned ? "negative" : "positive"}.`,
      },
      {
        label: F(`${kn}(${other})`, "x"),
        feedback: `Of ${gone}, the factor $${other}$ is in the bottom too, so it cancels. The other one stays.`,
      },
      {
        label: F(`${kn}(${turned ? rev : left})`, "x^2"),
        feedback: `The top has one factor $x$ and the bottom has two. One is left below.`,
      },
      {
        label: `$${kn}(${turned ? rev : left})$`,
        feedback: `The top has one factor $x$ and the bottom has two. One is left below.`,
      },
      {
        label: F(turned ? rev : left, "x"),
        feedback: `Each term on top has the factor ${k}. It does not cancel.`,
      },
      {
        label: F(`${kn}(${other})`, "x^2"),
        feedback: `The factor $${other}$ cancels, and so does one $x$.`,
      },
    ],
    hint: `Take the largest common factor out of $${top}$ first. Does what is left look like one square minus another?`,
    explanation: [
      `Top: $${top} = ${turned ? "-" : ""}${k}x(x^2 - ${h * h}) = ${turned ? "-" : ""}${k}x(x - ${h})(x + ${h})$.`,
      `Bottom: $${bottom} = x^2(${other})$.`,
      `Cancel one $x$ and the factor $${other}$: $${turned ? "-" : ""}${frac(`${k}(${left})`, "x")}$.${turned ? ` The minus sign turns $${left}$ into $${rev}$.` : ""}`,
      `The result is ${good}.`,
    ],
  });
}

/* ------------------------------------------------ roots and fraction powers */
const root = (n: number, v: string) =>
  n === 2 ? `\\sqrt{${v}}` : `\\sqrt[${n}]{${v}}`;
const power = (v: string, e: number) => (e === 1 ? v : `${v}^{${e}}`);
function entry(s: {
  prompt: string;
  n: number;
  d: number;
  label: string;
  hint: string;
  explanation: string[];
}): ClauseSurface {
  const g = gcd(s.n, s.d);
  const [n, d] = [s.n / g, s.d / g];
  if (d === 1) notPrinted(n, s.prompt, s.hint);
  return {
    prompt: s.prompt,
    response: {
      kind: "fraction",
      label: `${s.label} (fraction, decimal, or whole number)`,
    },
    answer: d === 1 ? `${n}` : `${n}/${d}`,
    hint: s.hint,
    explanation: s.explanation,
  };
}

function rootsToPower(r: Random) {
  const [n, m] = pick(r, [
    [2, 3],
    [3, 2],
    [2, 4],
    [4, 2],
    [3, 4],
    [3, 3],
    [2, 2],
    [5, 2],
  ] as const);
  const [A, B] = [r(2, n > 3 ? 2 : 4), r(2, m > 3 ? 2 : 5)];
  const [p, q] = [r(1, 7), r(1, 7)];
  need(gcd(p, n) === 1 && gcd(q, m) === 1);
  const [e1, e2] = [ratio(p, n), ratio(q, m)];
  const total = [p * m + q * n, n * m] as const;
  const given = `${root(n, `${A ** n}${power("x", p)}`)} \\cdot ${root(m, `${B ** m}${power("x", q)}`)}`;
  const askB = r(0, 2) > 0;
  const steps = [
    `Take each root apart. A root of a product is the product of the roots.`,
    `$${root(n, `${A ** n}${power("x", p)}`)} = ${A}x^{${e1}}$, because $${A}^${n} = ${A ** n}$.`,
    `$${root(m, `${B ** m}${power("x", q)}`)} = ${B}x^{${e2}}$, because $${B}^${m} = ${B ** m}$.`,
    `Multiply the numbers and add the exponents: $${A} \\cdot ${B} = ${A * B}$ and $${e1} + ${e2} = ${ratio(...total)}$.`,
  ];
  return entry({
    prompt: `For $x > 0$, the expression $${given}$ is equivalent to $ax^b$, where $a$ and $b$ are constants. What is the value of $${askB ? "b" : "a"}$?`,
    n: askB ? total[0] : A * B,
    d: askB ? total[1] : 1,
    label: `Value of ${askB ? "b" : "a"}`,
    hint: askB
      ? `Write each root as a power of $x$. For the first, the power inside is ${p} and the root is ${n === 2 ? "a square root" : `number ${n}`}. How do exponents combine in a product?`
      : `Take the root of each number by itself. What number, used as a factor ${n} times, gives ${A ** n}?`,
    explanation: [
      ...steps,
      `So $${askB ? "b" : "a"} = ${askB ? ratio(...total) : A * B}$.`,
    ],
  });
}

function unknownExponent(r: Random) {
  if (r(0, 1)) {
    const [n, p, q] = [r(2, 7), r(2, 12), r(2, 6)];
    need(gcd(p, n) === 1 && p !== q && n !== q);
    const v = pick(r, ["x", "w", "t"]);
    const k = pick(r, ["k", "n", "c"]);
    return entry({
      prompt: `For all $${v} > 0$, $${root(n, power(v, p))} = (${power(v, q)})^{${k}}$, where $${k}$ is a constant. What is the value of $${k}$?`,
      n: p,
      d: n * q,
      label: `Value of ${k}`,
      hint: `Write both sides as a single power of $${v}$. On the right, a power of a power: what happens to ${q} and $${k}$?`,
      explanation: [
        `The left side is $${v}^{${ratio(p, n)}}$: the power inside over the root.`,
        `The right side is $${v}^{${q}${k}}$, because the exponents of a power of a power multiply.`,
        `The two sides are equal for every $${v} > 0$, so the exponents are equal: $${q}${k} = ${ratio(p, n)}$.`,
        `Divide by ${q}: $${k} = ${ratio(p, n * q)}$.`,
      ],
    });
  }
  const [a, b, c, d] = [r(2, 6), r(2, 6), r(1, 5), r(1, 7)];
  need(gcd(c, a) === 1 && gcd(d, b) === 1 && a !== b);
  const [m, n] = pick(r, [
    ["m", "n"],
    ["p", "q"],
    ["u", "v"],
  ] as const);
  // m^{c/a} = n^{d/b}, so m = n^{(d a)/(b c)}
  return entry({
    prompt: `The positive numbers $${m}$ and $${n}$ are not 1, and $${root(a, power(m, c))} = ${root(b, power(n, d))}$. If $${m} = ${n}^k$, what is the value of $k$?`,
    n: d * a,
    d: b * c,
    label: "Value of k",
    hint: `Write each root as a power: the left side is $${m}$ to the power $${ratio(c, a)}$. What power of both sides leaves $${m}$ alone?`,
    explanation: [
      `As powers the equation is $${m}^{${ratio(c, a)}} = ${n}^{${ratio(d, b)}}$.`,
      `Raise both sides to the power $${ratio(a, c)}$, so that the exponent of $${m}$ becomes 1.`,
      `The exponents on the right multiply: $k = ${ratio(d, b)} \\times ${ratio(a, c)} = ${ratio(d * a, b * c)}$.`,
    ],
  });
}

function evaluateRoot(r: Random) {
  const n = r(2, 4);
  const b = pick(r, n === 2 ? [2, 3, 5, 6, 7] : [2, 3, 5]);
  const p = r(1, 7);
  const q = r(1, 7);
  const e = (p + q) / n;
  need(Number.isInteger(e) && e >= 2 && b ** e <= 700 && p % n !== 0);
  const right = b ** e;
  const text = (v: number) => `$${v}$`;
  return choiceTask(r, {
    prompt: `What is the value of $${root(n, power(`${b}`, p))} \\cdot ${root(n, power(`${b}`, q))}$?`,
    correct: text(right),
    wrong: [
      {
        label: text(b ** (e + 1)),
        feedback: `The exponent is $${p + q} \\div ${n} = ${e}$, not ${e + 1}.`,
      },
      {
        label: text(b ** (e - 1)),
        feedback: `The exponent is $${p + q} \\div ${n} = ${e}$, not ${e - 1}.`,
      },
      {
        label: text(b * e),
        feedback: `$${b}^{${e}}$ is ${b} used as a factor ${e} times. It is not $${b} \\times ${e}$.`,
      },
      {
        label: text(b * (p + q)),
        feedback: `The exponents tell how many factors of ${b} there are. Do not multiply ${b} by them.`,
      },
      {
        label: text(right * n),
        feedback: `The root divides the exponent by ${n}. It does not multiply the value by ${n}.`,
      },
      {
        label: text((b * (p + q)) / n),
        feedback: `The exponent $${p + q} \\div ${n} = ${e}$ belongs on the ${b}: $${b}^{${e}}$.`,
      },
    ].filter((w) => !w.label.includes(".")),
    hint: `Both roots are of the same kind, so put the powers of ${b} under one root. What is $${power(`${b}`, p)} \\cdot ${power(`${b}`, q)}$ as one power?`,
    explanation: [
      `Roots of the same kind multiply under one root: $${root(n, `${power(`${b}`, p)} \\cdot ${power(`${b}`, q)}`)} = ${root(n, `${b}^{${p + q}}`)}$.`,
      `The root divides the exponent by ${n}: $${b}^{${p + q} \\div ${n}} = ${b}^{${e}}$.`,
      `$${b}^{${e}} = ${right}$.`,
    ],
  });
}

function oneBase(r: Random) {
  const b = pick(r, [2, 3, 5]);
  const [i, j] = [r(1, 4), r(1, 4)];
  const [p, q] = [2 * r(0, 3) + 1, 2 * r(0, 3) + 1];
  need(i !== j && b ** Math.max(i, j) <= 130);
  const [P, Q] = [b ** i, b ** j];
  const total = i * p + j * q; // over 2
  const E = (n: number, d: number) => `$${b}^{${ratio(n, d)}}$`;
  const half = (v: number, n: number) => `${v}^{${ratio(n, 2)}}`;
  return choiceTask(r, {
    prompt: `Which expression is equivalent to $${half(P, p)} \\cdot ${half(Q, q)}$?`,
    correct: E(total, 2),
    wrong: [
      {
        label: E(p + q, 2),
        feedback: `Write ${Math.max(P, Q)} as a power of ${b} first. Its exponent multiplies the exponent outside.`,
      },
      {
        label: E(i * p * j * q, 4),
        feedback:
          "In a product of powers with the same base, exponents are added, not multiplied.",
      },
      {
        label: E(total, 1),
        feedback: `The exponents are halves: add $${ratio(i * p, 2)}$ and $${ratio(j * q, 2)}$.`,
      },
      {
        label: E(2 * i + p + 2 * j + q, 2),
        feedback:
          "For a power of a power, multiply the exponents. This adds them.",
      },
      {
        label: E(total + 2, 2),
        feedback: `Add the exponents again: $${ratio(i * p, 2)} + ${ratio(j * q, 2)}$.`,
      },
      {
        label: `$${P * Q}^{${ratio(p + q, 2)}}$`,
        feedback: "Bases are not multiplied when the exponents are added.",
      },
      {
        label: `$${P * Q}^{${ratio(p * q, 4)}}$`,
        feedback: `The bases are different powers of ${b}. Write both with base ${b} first.`,
      },
      // Two of these can be equal numbers in other clothes.
    ].filter(({ label }) => {
      const [, base, top, half2, whole] =
        /^\$(\d+)\^\{(?:\\frac\{(\d+)\}\{(\d+)\}|(\d+))\}\$$/.exec(label)!;
      const e = whole ? Number(whole) : Number(top) / Number(half2);
      return (
        Math.abs(e * Math.log(Number(base)) - (total / 2) * Math.log(b)) > 1e-9
      );
    }),
    hint: `Both ${P} and ${Q} are powers of ${b}. What power of ${b} is ${Math.max(P, Q)}?`,
    explanation: [
      `Write both numbers with the base ${b}: $${P} = ${b}^{${i}}$ and $${Q} = ${b}^{${j}}$.`,
      `Multiply the exponents of a power of a power: $${half(P, p)} = ${b}^{${ratio(i * p, 2)}}$ and $${half(Q, q)} = ${b}^{${ratio(j * q, 2)}}$.`,
      `The bases are the same, so add the exponents: $${ratio(i * p, 2)} + ${ratio(j * q, 2)} = ${ratio(total, 2)}$. The result is ${E(total, 2)}.`,
    ],
  });
}

const roots = {
  "roots-to-one-power": rootsToPower,
  "exponent-from-roots": unknownExponent,
  "product-of-roots-value": evaluateRoot,
  "powers-to-one-base": oneBase,
} as const;
export const algebraTasks: Record<string, TestGapEntry> = {
  "rational-expression-operation": {
    since: 4,
    tasks: ["fraction-plus-term", "factor-to-add"],
    capabilities: ["single-choice-v1"],
    build: (r, task) =>
      drawn(r, task === "fraction-plus-term" ? addTerm : factorFirst),
  },
  "rational-expression-simplify": {
    since: 2,
    tasks: ["cancel-common-binomial", "cancel-from-cubics"],
    capabilities: ["single-choice-v1"],
    build: (r, task) =>
      drawn(
        r,
        task === "cancel-common-binomial" ? commonBinomial : cubicQuotient,
      ),
  },
  "rational-exponent-product": {
    since: 2,
    tasks: Object.keys(roots),
    capabilities: ["single-choice-v1"],
    numeric: true,
    build: (r, task) => drawn(r, roots[task as keyof typeof roots]),
  },
};
