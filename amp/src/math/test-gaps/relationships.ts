import { decimalText, pick } from "../chain-kit";
import { cardSurface, type Card } from "../curriculum-gap-kit";
import { shuffle } from "../distribution-practice";
import { f, graph, table } from "../scene/author";
import type { Point } from "../scene/spec";
import type { Random } from "../variation/axes";
import {
  choiceTask,
  drawn,
  need,
  picture,
  tableTask,
  type TestGapEntry,
  type Wrong,
} from "./kit";
import { ratio } from "./terms";

/**
 * Proportional or not, from a story, a table, an equation or a graph
 * (7.RP.A.2; TEKS 8.5.F and 8.5.H), the rule of a table as one choice
 * (4.OA.C.5, 5.OA.B.3; TEKS 3.5.E) and a line's equation when it falls or
 * climbs by a fraction (8.F.B.4).
 */
/** Each story told with a start of 0 and with another start. */
const STORIES: ((r: Random) => {
  zero: string;
  not: string;
  why: string;
  k: string;
})[] = [
  (r) => {
    const [k, b] = [r(2, 9), r(4, 20)];
    return {
      zero: `A fair has no entry fee. Each ride costs ${k} dollars.`,
      not: `A fair has an entry fee of ${b} dollars. Each ride costs ${k} dollars.`,
      why: `With 0 rides the cost is already ${b} dollars`,
      k: `The cost is ${k} times the number of rides`,
    };
  },
  (r) => {
    const [k, b] = [r(3, 15), r(20, 90)];
    return {
      zero: `A tank is empty at first. It gains ${k} liters each minute.`,
      not: `A tank holds ${b} liters at first. It gains ${k} liters each minute.`,
      why: `At 0 minutes the tank already holds ${b} liters`,
      k: `The amount of water is ${k} times the number of minutes`,
    };
  },
  (r) => {
    const [k, b] = [r(10, 25), r(5, 30)];
    return {
      zero: `A cyclist starts at home. Each hour the cyclist rides ${k} miles farther away.`,
      not: `A cyclist starts ${b} miles from home. Each hour the cyclist rides ${k} miles farther away.`,
      why: `At 0 hours the distance from home is already ${b} miles`,
      k: `The distance from home is ${k} times the number of hours`,
    };
  },
  (r) => {
    const [k, b] = [r(2, 12), r(15, 60)];
    return {
      zero: `A saver opens an account with no money in it. Each week the saver adds ${k} dollars.`,
      not: `A saver opens an account with ${b} dollars in it. Each week the saver adds ${k} dollars.`,
      why: `At 0 weeks the account already has ${b} dollars`,
      k: `The money saved is ${k} times the number of weeks`,
    };
  },
  (r) => {
    const [k, b] = [r(2, 6), r(3, 12)];
    return {
      zero: `A baker packs ${k} rolls in every bag. No other rolls are made.`,
      not: `A baker packs ${k} rolls in every bag. Another ${b} rolls are made for the shop window.`,
      why: `With 0 bags there are already ${b} rolls`,
      k: `The number of rolls is ${k} times the number of bags`,
    };
  },
  (r) => {
    const [k, b] = [r(20, 60), r(25, 80)];
    return {
      zero: `A plumber charges ${k} dollars for each hour. There is no fee for the visit.`,
      not: `A plumber charges ${k} dollars for each hour. There is a fee of ${b} dollars for the visit.`,
      why: `With 0 hours the charge is already ${b} dollars`,
      k: `The charge is ${k} times the number of hours`,
    };
  },
];
function proportionalStory(r: Random) {
  const four = shuffle(r, [...STORIES])
    .slice(0, 4)
    .map((s) => s(r));
  const want = r(0, 1) === 1;
  const [right, ...others] = four;
  const label = (s: (typeof four)[number], p: boolean) => (p ? s.zero : s.not);
  const why = (s: (typeof four)[number], p: boolean) =>
    p
      ? `${s.k}, and it starts at 0. That is proportional.`
      : `${s.why}. So doubling one amount does not double the other. That is not proportional.`;
  return choiceTask(r, {
    prompt: want
      ? "Which situation describes a proportional relationship?"
      : "Which situation does not describe a proportional relationship?",
    correct: label(right!, want),
    keep: true,
    wrong: others.map((s) => ({
      label: label(s, !want),
      feedback: why(s, !want),
    })),
    hint: `In a proportional relationship one amount is a fixed number times the other. So both are 0 together. Read “${label(others[0]!, !want)}” Is there an amount at the start?`,
    explanation: [
      "Two amounts are proportional when one is always the same number times the other. Then both are 0 at the same time.",
      why(right!, want),
      want
        ? "Each of the other situations starts with an amount that is not 0."
        : "Each of the other situations starts at 0 and grows by a fixed number.",
    ],
  });
}

const KINDS = [
  ["bags of soil", "price in dollars"],
  ["hours", "miles traveled"],
  ["cups of flour", "muffins"],
  ["tickets", "cost in dollars"],
] as const;
function proportionalTable(r: Random) {
  const [xName, yName] = pick(r, KINDS);
  const d = pick(r, [1, 1, 2, 4]);
  const k = r(3, 15); // the ratio is k/d
  need(d === 1 || k % 2 === 1);
  const xsOf = () =>
    drawn(r, () => {
      const v = [r(1, 4), r(5, 8), r(9, 12)].map((x) => x * d);
      need(v[1]! - v[0]! !== v[2]! - v[1]! || r(0, 1));
      return v;
    });
  const right = xsOf().map((x): Point => [x, (k * x) / d]);
  const good = (p: Point[]) =>
    p.every(([x, y]) => y * p[0]![0] === x * p[0]![1]);
  const make = (kind: number): Point[] => {
    const xs = xsOf();
    const m = r(2, 12);
    const b = r(1, 9);
    return kind === 0
      ? xs.map((x): Point => [x, (m * x) / d + b])
      : kind === 1
        ? xs.map((x): Point => [x, x + b + 5])
        : xs.map((x, i): Point => [x, (m * x) / d + (i === 2 ? b : 0)]);
  };
  const wrong = [0, 1, 2].map(make);
  need(
    wrong.every(
      (p) => !good(p) && p.every(([, y]) => Number.isInteger(y) && y < 200),
    ),
  );
  need(right.every(([, y]) => Number.isInteger(y)));
  const q = ([x, y]: Point) =>
    `$${y} \\div ${x} = ${Number.isInteger(y / x) ? y / x : ratio(y, x)}$`;
  return tableTask(r, {
    prompt: `Each table gives a number of ${xName}, $x$, and the ${yName}, $y$. Which table shows a proportional relationship?`,
    correct: right,
    wrong: wrong.map((rows) => {
      const other = rows.find(([x, y]) => y * rows[0]![0] !== x * rows[0]![1])!;
      return {
        rows,
        feedback: `Divide $y$ by $x$ in two rows: ${q(rows[0]!)}, but ${q(other)}. The results are not the same.`,
      };
    }),
    hint: `In one table, $x = ${wrong[0]![0]![0]}$ goes with $y = ${wrong[0]![0]![1]}$. Divide $y$ by $x$ in each row. What must be true of the results?`,
    explanation: (name) => [
      "In a proportional relationship $y$ divided by $x$ is the same number in every row.",
      `${name} has ${right.map(q).join(", ")}. The result never changes.`,
      "In each of the other tables at least one row gives another result.",
    ],
  });
}

function proportionalEquation(r: Random) {
  const m10 =
    pick(r, [5, 15, 20, 25, 30, 35, 40, 60, 70, 80, 120]) * (r(0, 3) ? 1 : -1);
  const m = decimalText(m10, 10);
  const b = r(0, 1) ? r(1, 9) * (r(0, 3) ? 1 : -1) : 0;
  const other = b || r(1, 9);
  const eq = `y = ${m}x${b === 0 ? "" : b < 0 ? ` - ${-b}` : ` + ${b}`}`;
  const say = (yes: boolean, at0: number) =>
    `Its graph crosses the $y$-axis at $(0, ${at0})$, and it is ${yes ? "" : "not "}proportional.`;
  const right = b === 0;
  const startWhy = `Put $x = 0$ into the equation: $y = ${m}(0)${b === 0 ? "" : b < 0 ? ` - ${-b}` : ` + ${b}`} = ${b}$.`;
  const isWhy = right
    ? `$y$ is always $${m}$ times $x$, with nothing added. That is proportional.`
    : `The $${b}$ is added every time, so $y$ is not a fixed number times $x$.`;
  return choiceTask(r, {
    prompt: `Which statement about the relationship $${eq}$ is true?`,
    correct: say(right, b),
    keep: true,
    wrong: [
      { label: say(!right, b), feedback: isWhy },
      { label: say(right, right ? other : 0), feedback: startWhy },
      {
        label: say(!right, right ? other : 0),
        feedback: `${startWhy} ${isWhy}`,
      },
    ],
    hint: `A proportional relationship has the form $y = kx$, and its graph goes through $(0, 0)$. What does $${eq}$ give for $x = 0$?`,
    explanation: [startWhy, isWhy, `${say(right, b)}`],
  });
}

function graphOfRule(r: Random) {
  const [n, d] = pick(r, [
    [1, 2],
    [3, 2],
    [2, 1],
    [3, 1],
    [5, 2],
    [2, 3],
    [4, 3],
    [4, 1],
  ] as const);
  const s = r(0, 1) ? 1 : -1;
  const k = (s * n) / d;
  const b = r(1, 5) * (r(0, 1) ? 1 : -1);
  const eq = `y = ${ratio(s * n, d)}x`;
  // Every card is told by its points at 0 and at one other x.
  const at = d * (d === 1 && n <= 2 ? 2 : 1) * (r(0, 1) ? 1 : -1);
  const card = (m: number, c: number, feedback?: string): Card => {
    need(Math.abs(m * at + c) <= 8);
    return {
      description: `A straight line through (0, ${c}) and (${at}, ${m * at + c})`,
      scene: graph({
        x: [-8, 8],
        y: [-8, 8],
        grid: 1,
        tick: 4,
        axisNames: ["x", "y"],
      })
        .curve(f.poly(m, c))
        .scene({ width: 220, maxHeight: 220 }),
      ...(feedback ? { feedback } : {}),
    };
  };
  return cardSurface(r, {
    prompt: `Which graph shows the proportional relationship $${eq}$?`,
    label: "Choose the graph",
    noun: "Graph",
    correct: card(k, 0),
    wrong: [
      card(
        -k,
        0,
        `This line ${k > 0 ? "falls" : "rises"} from left to right. The number $${ratio(s * n, d)}$ is ${k > 0 ? "positive" : "negative"}, so the line must ${k > 0 ? "rise" : "fall"}.`,
      ),
      card(
        k,
        b,
        `This line has the right steepness but crosses the $y$-axis at $${b}$. For $x = 0$ the rule gives 0.`,
      ),
      card(
        -k,
        b,
        `For $x = 0$ the rule gives 0, but this line crosses the $y$-axis at $${b}$. It also goes the wrong way.`,
      ),
    ],
    hint: `Work out one more point. For $x = ${2 * d > 4 ? d : 2}$, what is $${ratio(s * n, d)} \\times ${2 * d > 4 ? d : 2}$? The line also goes through the point for $x = 0$.`,
    explanation: (name) => [
      `For $x = 0$ the rule gives $y = 0$, so the line goes through the origin.`,
      `For $x = ${d === 1 ? 1 : d}$ it gives $y = ${s * n}$. So the line goes through $(${d}, ${s * n})$ and ${k > 0 ? "rises" : "falls"} from left to right.`,
      `${name} shows this line.`,
    ],
  });
}

/* ------------------------------------------------------- the rule of a table */
const PAIRS = [
  ["Boxes", "Crayons", "number of boxes", "number of crayons"],
  ["Laps", "Minutes", "number of laps", "number of minutes"],
  ["Pounds", "Tacos", "number of pounds", "number of tacos"],
  ["In", "Out", "In number", "Out number"],
  ["Plants", "Seeds", "number of plants", "number of seeds"],
] as const;
type Op = "+" | "-" | "x" | "/";
const apply = (op: Op, k: number, x: number) =>
  op === "+" ? x + k : op === "-" ? x - k : op === "x" ? x * k : x / k;
const opSay = (op: Op, k: number, from: string) =>
  op === "+"
    ? `Add ${k} to the ${from}`
    : op === "-"
      ? `Subtract ${k} from the ${from}`
      : op === "x"
        ? `Multiply the ${from} by ${k}`
        : `Divide the ${from} by ${k}`;
const sign = { "+": "+", "-": "-", x: "\\times", "/": "\\div" } as const;
function tableOf(r: Random, op: Op, k: number) {
  const xs = drawn(r, () => {
    const v = [r(1, 5), r(3, 8), r(5, 10), r(7, 12)];
    need(v.every((x, i) => i === 0 || x > v[i - 1]!));
    return op === "/"
      ? v.map((x) => x * k)
      : op === "-"
        ? v.map((x) => x + k)
        : v;
  });
  return xs.map((x): Point => [x, apply(op, k, x)]);
}
function ruleOfTable(r: Random) {
  const [X, Y, from] = pick(r, PAIRS);
  const story = X !== "In";
  const op = pick(
    r,
    story ? (["x", "x", "+"] as const) : (["x", "/", "/", "+", "-"] as const),
  );
  const k = op === "+" || op === "-" ? r(3, 20) : r(2, 9);
  const rows = tableOf(r, op, k);
  const row = pick(r, rows.slice(0, 2));
  const [x, y] = row;
  // Rules that fit one row and fail in another, then rules with a slip.
  const pool: [Op, number][] = [];
  for (const [u, v] of rows) {
    if (v > u) pool.push(["+", v - u]);
    if (v < u) pool.push(["-", u - v]);
    if (v % u === 0 && v > u) pool.push(["x", v / u]);
    if (u % v === 0 && u > v) pool.push(["/", u / v]);
  }
  pool.push([op, k + 1]);
  pool.push([op, k + 2]);
  if (k > 2) pool.push([op, k - 1]);
  if (k > 3) pool.push([op, k - 2]);
  pool.push([op === "x" ? "/" : op === "/" ? "x" : op === "+" ? "-" : "+", k]);
  const wrong = pool
    .filter(([o, j]) => rows.some(([u, v]) => apply(o, j, u) !== v))
    .map(([o, j]): Wrong => {
      const miss = rows.find(([u, v]) => apply(o, j, u) !== v)!;
      const got = apply(o, j, miss[0]);
      return {
        label: opSay(o, j, from),
        feedback: `Try it on ${miss[0]}: the result is ${got < 0 ? "less than 0" : Number.isInteger(got) ? got : "not a whole number"}, but the table has ${miss[1]}.`,
      };
    });
  return choiceTask(r, {
    prompt: `The table shows pairs of numbers that follow one rule. Which rule gives each number under “${Y}”?`,
    correct: opSay(op, k, from),
    wrong,
    hint: `Look at the pair ${x} and ${y}. Find a way to go from ${x} to ${y}, and then try it on every other row.`,
    explanation: [
      "The rule must work for every row, not only for one.",
      ...rows.map(([u, v]) => `$${u} ${sign[op]} ${k} = ${v}$.`),
      `The rule is: ${opSay(op, k, from).toLowerCase().replace(from.toLowerCase(), from)}.`,
    ],
    figure: picture(
      table({
        corner: X,
        columns: [Y],
        rows: rows.map(([u, v]) => ({ label: `${u}`, cells: [v] })),
      }).scene({ width: 240 }),
    ),
  });
}

function nextOfTable(r: Random) {
  const [X, Y, , to] = pick(
    r,
    PAIRS.filter(([x]) => x !== "In"),
  );
  const k = r(3, 9);
  const xs = [1, 2, 3, 4];
  const rows = xs.map((x): Point => [x, x * k]);
  const at = r(7, 12);
  const last = rows.at(-1)!;
  need(at !== k);
  const text = (a: number, o: string, b: number) => `$${a} ${o} ${b}$`;
  return choiceTask(r, {
    prompt: `The table shows a pattern. If the pattern goes on, which expression gives the ${to} for ${at} ${X.toLowerCase()}?`,
    correct: text(at, "\\times", k),
    wrong: [
      {
        label: text(at, "+", k),
        feedback: `Try this on the first rows: $2 + ${k}$ is ${2 + k}, but the table has ${2 * k}.`,
      },
      {
        label: text(last[1], "+", k),
        feedback: `This gives the number for ${last[0] + 1}, one step after the table. You need ${at}.`,
      },
      {
        label: text(at, "\\times", k + 1),
        feedback: `For each 1 more in the first column, the second goes up by ${k}, not ${k + 1}.`,
      },
      {
        label: text(last[1], "\\times", at),
        feedback: `The ${last[1]} already stands for ${last[0]} ${X.toLowerCase()}. Multiply ${at} by the amount for 1.`,
      },
      {
        label: text(at, "+", last[1]),
        feedback: `Adding ${at} to the last number does not follow the pattern.`,
      },
      {
        label: text(last[1], "+", k * 2),
        feedback: `This gives the number for ${last[0] + 2}. You need ${at}.`,
      },
    ],
    hint: `How much belongs to 1 in the first column? How does that take you from 3 to ${3 * k}?`,
    explanation: [
      `For 1 the table has ${k}. For 2 it has ${2 * k}, and for 3 it has ${3 * k}. Each number is ${k} times the number in the first column.`,
      `For ${at}, multiply ${at} by ${k}: ${text(at, "\\times", k)}.`,
    ],
    figure: picture(
      table({
        corner: X,
        columns: [Y],
        rows: rows.map(([u, v]) => ({ label: `${u}`, cells: [v] })),
      }).scene({ width: 240 }),
    ),
  });
}

/* ------------------------------------------------------- a line's equation */
function lineEquation(r: Random) {
  const [n, d] = pick(r, [
    [1, 2],
    [3, 2],
    [1, 3],
    [2, 3],
    [4, 3],
    [3, 4],
    [1, 4],
    [5, 2],
    [1, 1],
    [2, 1],
    [3, 1],
  ] as const);
  const s = r(0, 2) ? -1 : 1;
  const b = r(1, 6) * (r(0, 1) ? 1 : -1);
  need(!(s > 0 && b > 0 && d === 1));
  const [p, q]: [Point, Point] = [
    [0, b],
    [d * (r(0, 1) ? 1 : -1) * (n <= 1 ? 2 : 1), 0],
  ];
  q[1] = (s * n * q[0]) / d + b;
  need(Math.abs(q[1]) <= 8 && Math.abs(q[0]) <= 8);
  const eq = (m: string, c: number) =>
    `$y = ${m === "1" ? "" : m === "-1" ? "-" : m}x${c < 0 ? ` - ${-c}` : ` + ${c}`}$`;
  const m = ratio(s * n, d);
  const back = ratio(s * d, n);
  const minus = (v: string) => (v.startsWith("-") ? v.slice(1) : `-${v}`);
  const up = s > 0;
  const way = `The line ${up ? "rises" : "falls"} from left to right, so the number multiplying $x$ is ${up ? "positive" : "negative"}.`;
  const cross = `The line crosses the $y$-axis at $${b}$, so the equation ends with $${b < 0 ? "-" : "+"} ${Math.abs(b)}$.`;
  const wrong: Wrong[] = [
    { label: eq(minus(m), b), feedback: way },
    { label: eq(m, -b), feedback: cross },
    { label: eq(minus(m), -b), feedback: `${way} ${cross}` },
    {
      label: eq(back, b),
      feedback: `Slope is the change in $y$ over the change in $x$. This has it turned over.`,
    },
    {
      label: eq(minus(back), b),
      feedback: `${way} The slope is also turned over.`,
    },
    {
      label: eq(back, -b),
      feedback: `${cross} The slope is also turned over.`,
    },
  ];
  return choiceTask(r, {
    prompt:
      "The graph shows a line that passes through points $A$ and $B$. Which equation represents the line?",
    correct: eq(m, b),
    wrong,
    hint: `Point $A$ is $(0, ${b})$, on the $y$-axis. From $A$, how far up or down and how far left or right is $B$?`,
    explanation: [
      cross,
      `From $A(${p[0]}, ${p[1]})$ to $B(${q[0]}, ${q[1]})$ the change in $y$ is $${q[1] - p[1]}$ and the change in $x$ is $${q[0]}$. The slope is $\\frac{${q[1] - p[1]}}{${q[0]}}${ratio(q[1] - p[1], q[0]) === `\\frac{${q[1] - p[1]}}{${q[0]}}` ? "" : ` = ${m}`}$.`,
      `In $y = mx + b$, put in the slope and the crossing: ${eq(m, b)}.`,
    ],
    figure: picture(
      graph({ x: [-9, 9], y: [-9, 9], grid: 1, tick: 2, axisNames: ["x", "y"] })
        .curve(f.poly((s * n) / d, b))
        .point(p[0], p[1], "A")
        .point(q[0], q[1], "B")
        .scene({ width: 320, maxHeight: 320 }),
    ),
  });
}

function lineReaches(r: Random) {
  const a = r(2, 7) * (r(0, 1) ? 1 : -1);
  const b = r(2, 7) * (r(0, 1) ? 1 : -1);
  const k = r(9, 24) * (r(0, 1) ? 1 : -1);
  need(Math.abs(a) !== Math.abs(b));
  // y = -(b/a)x + b meets y = k at x = a(b - k)/b
  const top = a * (b - k);
  need(top % b !== 0 && Math.abs(top / b) > 9);
  const x = (n: number, d: number) => `$\\left(${ratio(n, d)}, ${k}\\right)$`;
  const m = ratio(-b, a);
  const mx = m === "1" ? "x" : m === "-1" ? "-x" : `${m}x`;
  return choiceTask(r, {
    prompt: `The graph shows a line that crosses the axes at $(${a}, 0)$ and $(0, ${b})$. The line goes on past the grid. At which point does it meet the line $y = ${k}$?`,
    correct: x(top, b),
    wrong: [
      {
        label: x(-top, b),
        feedback: `Check the sign of the slope. From $(${a}, 0)$ to $(0, ${b})$ the slope is $${m}$.`,
      },
      {
        label: x(a * (b + k), b),
        feedback: `Subtract $${b}$ from $${k}$. This adds them.`,
      },
      {
        label: x(b * (b - k), a),
        feedback:
          "This has the slope turned over. Slope is the change in $y$ over the change in $x$.",
      },
      {
        label: x(-a * k, b),
        feedback: `The line crosses the $y$-axis at $${b}$, not at 0. Put it into the equation.`,
      },
      {
        label: x(a * k, b),
        feedback: `The line crosses the $y$-axis at $${b}$, not at 0. Check the sign of the slope too.`,
      },
      {
        label: x(-b * (b - k), a),
        feedback: "This has the slope turned over, and its sign is wrong.",
      },
    ],
    hint: `First write the equation of the line from its crossings, $(${a}, 0)$ and $(0, ${b})$. Then put $${k}$ in place of $y$.`,
    explanation: [
      `The slope is the change in $y$ over the change in $x$: from $(${a}, 0)$ to $(0, ${b})$ it is $\\frac{${b}}{${-a}} = ${m}$. The line is $y = ${mx}${b < 0 ? ` - ${-b}` : ` + ${b}`}$.`,
      `Put $y = ${k}$: $${k} = ${mx}${b < 0 ? ` - ${-b}` : ` + ${b}`}$, so $${mx} = ${k - b}$.`,
      `Then $x = ${ratio(top, b)}$. The point is ${x(top, b)}.`,
    ],
    figure: picture(
      graph({ x: [-8, 8], y: [-8, 8], grid: 1, tick: 2, axisNames: ["x", "y"] })
        .curve(f.poly(-b / a, b))
        .point(a, 0)
        .point(0, b)
        .scene({ width: 320, maxHeight: 320 }),
    ),
  });
}

function timesOrMore(r: Random) {
  const k = r(2, 15);
  const [x, y] = pick(r, [
    ["x", "y"],
    ["n", "p"],
    ["a", "b"],
    ["t", "d"],
  ] as const);
  const swap = r(0, 1) === 1;
  const plusForm = r(0, 1) ? `${y} = ${k} + ${x}` : `${y} = ${x} + ${k}`;
  const timesForm = `${y} = ${k}${x}`;
  const forms = swap ? [plusForm, timesForm] : [timesForm, plusForm];
  const kinds = swap
    ? (["more", "times"] as const)
    : (["times", "more"] as const);
  const say = (first: string, second: string) => {
    const part = (kind: string) =>
      kind === "times" ? `${k} times $${x}$` : `${k} more than $${x}$`;
    return `In $${forms[0]}$, $${y}$ is ${part(first)}. In $${forms[1]}$, $${y}$ is ${part(second)}.`;
  };
  const at = r(2, 9);
  const test = `Try $${x} = ${at}$: $${timesForm}$ gives ${k * at}, and $${plusForm}$ gives ${k + at}.`;
  need(k * at !== k + at);
  const o = (kind: string) => (kind === "times" ? "more" : "times");
  return choiceTask(r, {
    prompt: `Which statement describes how $${x}$ and $${y}$ are related in the equations $${forms[0]}$ and $${forms[1]}$?`,
    correct: say(kinds[0], kinds[1]),
    keep: true,
    wrong: [
      {
        label: say(o(kinds[0]), o(kinds[1])),
        feedback: `This has the two turned around. ${test}`,
      },
      {
        label: say(kinds[0], o(kinds[1])),
        feedback: `The first part is right. ${test}`,
      },
      {
        label: say(o(kinds[0]), kinds[1]),
        feedback: `The second part is right. ${test}`,
      },
    ],
    hint: `A number written right beside a letter multiplies it. What does the $+$ do to the ${k} in the other equation?`,
    explanation: [
      `In $${timesForm}$ the ${k} stands beside $${x}$, so it multiplies. That makes $${y}$ ${k} times $${x}$.`,
      `In $${plusForm}$ the ${k} is added. That makes $${y}$ ${k} more than $${x}$.`,
      test,
    ],
  });
}

const rules = {
  "proportional-story": proportionalStory,
  "proportional-table": proportionalTable,
  "proportional-equation": proportionalEquation,
  "graph-of-proportional-rule": graphOfRule,
  "times-or-more": timesOrMore,
} as const;
export const relationshipTasks: Record<string, TestGapEntry> = {
  "proportional-rule-choice": {
    since: 2,
    tasks: Object.keys(rules),
    capabilities: ["single-choice-v1", "figure-choice-v1"],
    build: (r, task) => drawn(r, rules[task as keyof typeof rules]),
  },
  "table-rule-sentence": {
    since: 2,
    tasks: ["rule-of-table", "expression-next-in-table"],
    capabilities: ["single-choice-v1"],
    build: (r, task) =>
      drawn(r, task === "rule-of-table" ? ruleOfTable : nextOfTable),
  },
  "graph-equation-choice": {
    since: 2,
    tasks: ["any-line-equation", "line-past-the-grid"],
    capabilities: ["single-choice-v1"],
    build: (r, task) =>
      drawn(r, task === "any-line-equation" ? lineEquation : lineReaches),
  },
};
