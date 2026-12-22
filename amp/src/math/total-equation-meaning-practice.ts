import { chainFamily, decimalText, dispatch, pick } from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { f, graph } from "./scene/author";
import { choiceTask, need, numberTask, picture } from "./test-gaps/kit";
import { defineAxis } from "./variation/axes";

/**
 * What each part of a two-letter total such as 4x + 10y = 120 stands for
 * (A-SSE.A.1, A-CED.A.2; the SAT's linear equations in two variables): a
 * product, a coefficient, the difference of two of them, the amount of one
 * unit from an intercept, and the constant of y - mx = c.
 */
export const totalEquationMeaningTemplate: TemplateMetadata = {
  id: "total-equation-meaning",
  version: 1,
  title: "What the parts of a total equation mean",
  skillId: "linear-equation-modeling",
  gradeBand: "9–12",
  requiredResponseCapability: "single-choice-v1",
  hasNumericVariants: true,
  description:
    "An equation with two letters gives a total in a story. Say what a product, a number or a letter in it stands for, or find what one unit is worth.",
};

const ASKS = [
  "product",
  "number",
  "worth",
  "compare",
  "graph",
  "rest",
  "rate",
] as const;
const axes = {
  ask: defineAxis("ask", ASKS, { weights: [3, 2, 1, 2, 3, 3, 3] }),
};

/** Two kinds of thing; each one adds a fixed amount to the total. */
const TOTALS = [
  {
    set: "A test has $x$ short questions and $y$ long questions.",
    a: ["short question", "short questions"],
    b: ["long question", "long questions"],
    is: "the total number of points",
    unit: "points",
    each: "points for one",
    all: "points for all the",
    lo: 2,
    hi: 15,
  },
  {
    set: "A theater sells $x$ child tickets and $y$ adult tickets.",
    a: ["child ticket", "child tickets"],
    b: ["adult ticket", "adult tickets"],
    is: "the total sales, in dollars",
    unit: "dollars",
    each: "price, in dollars, of one",
    all: "sales, in dollars, from all the",
    lo: 4,
    hi: 24,
  },
  {
    set: "A truck carries $x$ small crates and $y$ large crates.",
    a: ["small crate", "small crates"],
    b: ["large crate", "large crates"],
    is: "the total mass, in kilograms",
    unit: "kilograms",
    each: "mass, in kilograms, of one",
    all: "mass, in kilograms, of all the",
    lo: 5,
    hi: 40,
  },
  {
    set: "A baker makes $x$ round loaves and $y$ long loaves.",
    a: ["round loaf", "round loaves"],
    b: ["long loaf", "long loaves"],
    is: "the total flour used, in cups",
    unit: "cups",
    each: "flour, in cups, for one",
    all: "flour, in cups, for all the",
    lo: 2,
    hi: 9,
  },
  {
    set: "A builder lays $x$ red tiles and $y$ gray tiles.",
    a: ["red tile", "red tiles"],
    b: ["gray tile", "gray tiles"],
    is: "the total area covered, in square inches",
    unit: "square inches",
    each: "area, in square inches, of one",
    all: "area, in square inches, of all the",
    lo: 4,
    hi: 36,
  },
] as const;
/** Two places of known size; the letters are amounts for each unit. */
const RATES = [
  {
    a: "north field",
    b: "south field",
    size: "acres",
    thing: "trees",
    per: "acre",
  },
  {
    a: "first machine",
    b: "second machine",
    size: "hours",
    thing: "parts",
    per: "hour",
  },
  {
    a: "morning shift",
    b: "evening shift",
    size: "hours",
    thing: "calls",
    per: "hour",
  },
  { a: "old road", b: "new road", size: "miles", thing: "signs", per: "mile" },
] as const;
/** y is the amount at hand; m of it goes to each of x; c is what is left. */
const RESTS = [
  {
    set: "A camp buys $y$ liters of water. It uses the same amount on each of $x$ days.",
    had: "liters bought",
    used: "liters used on all the days",
    one: "liters used on one day",
    left: "liters bought and not used",
    count: "days",
  },
  {
    set: "A baker makes $y$ rolls and puts the same number in each of $x$ bags.",
    had: "rolls made",
    used: "rolls put in all the bags",
    one: "rolls put in one bag",
    left: "rolls made and not put in bags",
    count: "bags",
  },
  {
    set: "A school orders $y$ pencils and gives the same number to each of $x$ students.",
    had: "pencils ordered",
    used: "pencils given to all the students",
    one: "pencils given to one student",
    left: "pencils ordered and not given out",
    count: "students",
  },
  {
    set: "A saver has $y$ dollars and pays the same amount in each of $x$ weeks.",
    had: "dollars the saver has at first",
    used: "dollars paid in all the weeks",
    one: "dollars paid in one week",
    left: "dollars left after all the weeks",
    count: "weeks",
  },
] as const;

export const totalEquationMeaning = chainFamily({
  template: totalEquationMeaningTemplate,
  axes,
  model: (r, { ask }) => {
    const s = pick(r, TOTALS);
    const half = ask !== "graph" && r(0, 2) === 0 ? 5 : 0;
    const a = 10 * r(s.lo, s.hi) + half;
    const b = 10 * r(s.lo, s.hi);
    need(Math.abs(a - b) >= 20);
    const [x, y] = [2 * r(5, 60), 2 * r(5, 60)];
    return { s, a, b, total: a * x + b * y, first: r(0, 1) === 1 };
  },
  variant: () => "total",
  render: ({ s, a, b, total, first }, { ask }, r) => {
    const n = (v: number) => decimalText(v, 10);
    const eq = `${n(a)}x + ${n(b)}y = ${n(total)}`;
    const mine = first ? s.a : s.b;
    const theirs = first ? s.b : s.a;
    const [v, k] = first ? ["x", a] : ["y", b];
    const lead = `${s.set} The equation $${eq}$ gives ${s.is}.`;
    const why = `$${v}$ counts the ${mine[1]}. Each ${mine[0]} adds $${n(k)}$ to the total, so $${n(k)}${v}$ is what all of them add together.`;
    if (ask === "product" || ask === "number") {
      const product = ask === "product";
      const each = (t: readonly string[]) => `The ${s.each} ${t[0]}`;
      const all = (t: readonly string[]) => `The ${s.all} ${t[1]}`;
      const right = product ? all(mine) : each(mine);
      const part = product ? `${n(k)}${v}` : n(k);
      const slip = (label: string, feedback: string) => ({ label, feedback });
      return choiceTask(r, {
        prompt: `${lead} What does ${product ? "the term" : "the number"} $${part}$ stand for?`,
        correct: right,
        keep: true,
        wrong: [
          product
            ? slip(
                each(mine),
                `That is the number $${n(k)}$ alone. Here it is multiplied by $${v}$, the number of ${mine[1]}.`,
              )
            : slip(
                all(mine),
                `That is the whole term $${n(k)}${v}$. The number alone goes with one ${mine[0]}.`,
              ),
          slip(
            all(theirs),
            `The ${theirs[1]} are counted by $${first ? "y" : "x"}$.`,
          ),
          slip(
            each(theirs),
            `The ${theirs[1]} are counted by $${first ? "y" : "x"}$.`,
          ),
        ],
        hint: `Suppose there is 1 ${mine[0]}, so $${v} = 1$. What does it add to the total? What do 2 of them add?`,
        explanation: [
          why,
          product
            ? `So the term $${part}$ is: ${right.toLowerCase()}.`
            : `So the number $${part}$ is: ${right.toLowerCase()}.`,
        ],
      });
    }
    if (ask === "worth")
      return {
        prompt: `${lead} What is the ${s.each} ${mine[0]}?`,
        response: { kind: "number", label: `Amount (${s.unit})` },
        answer: n(k),
        hint: `The ${mine[1]} are counted by $${v}$. Which term of $${eq}$ has that letter, and what does it add when $${v} = 1$?`,
        explanation: [
          why,
          `For one ${mine[0]}, $${v} = 1$, and the term is $${n(k)}$. The answer is ${n(k)} ${s.unit}.`,
        ],
      };
    if (ask === "compare") {
      const [more, less] = a > b ? [s.a, s.b] : [s.b, s.a];
      const [hi, lo] = [Math.max(a, b), Math.min(a, b)];
      return numberTask({
        prompt: `${lead} By how many ${s.unit} is the ${s.each} ${more[0]} greater than the ${s.each} ${less[0]}?`,
        answer: n(hi - lo),
        label: `Difference (${s.unit})`,
        hint: `The letters count the things, so ${n(total)} is not needed. What does one ${more[0]} add to the total, and what does one ${less[0]} add?`,
        explanation: [
          `The number in front of each letter goes with one thing. One ${s.a[0]} adds $${n(a)}$, and one ${s.b[0]} adds $${n(b)}$.`,
          `The difference is $${n(hi)} - ${n(lo)} = ${n(hi - lo)}$ ${s.unit}.`,
        ],
      });
    }
    if (ask === "graph") {
      const [p, q] = [r(3, 12), r(3, 12)];
      const one = r(s.lo, s.hi);
      // Both crossings are whole: one unit of each kind weighs c/p and c/q.
      const c = one * p;
      need(p !== q && c % q === 0 && c / q <= 60 && c <= 480);
      const cross = first ? p : q;
      const worth = c / cross;
      need(![1, 2, 4, 6, 8, 10, 12].includes(worth) || worth > 12);
      return numberTask({
        prompt: `${s.set} The graph shows all the pairs $(x, y)$ that make a total of ${c} ${s.unit}. What is the ${s.each} ${mine[0]}?`,
        answer: worth,
        label: `Amount (${s.unit})`,
        hint: `Look at the point where the line meets the $${v}$-axis. There the number of ${theirs[1]} is 0. How many ${mine[1]} make the whole ${c}?`,
        explanation: [
          `On the $${v}$-axis the number of ${theirs[1]} is 0, so the whole total comes from the ${mine[1]}.`,
          `The line meets that axis at ${cross}. So ${cross} ${mine[1]} make ${c} ${s.unit}.`,
          `One ${mine[0]} makes $${c} \\div ${cross} = ${worth}$ ${s.unit}.`,
        ],
        figure: picture(
          graph({
            x: [0, 13],
            y: [0, 13],
            grid: 1,
            tick: 2,
            axisNames: ["x", "y"],
          })
            .curve(f.poly(-q / p, q), { domain: [0, p] })
            .point(p, 0)
            .point(0, q)
            .scene({ width: 300, maxHeight: 300 }),
        ),
      });
    }
    if (ask === "rest") {
      const t = pick(r, RESTS);
      const m = r(2, 15);
      const c = r(5, 90);
      need(m !== c);
      const parts = {
        [`${c}`]: [
          "left",
          `The whole amount is $y$, and $${m}x$ of it is used. What is left is $y - ${m}x$, which equals $${c}$.`,
        ],
        [`${m}x`]: [
          "used",
          `Each of the $x$ ${t.count} takes $${m}$. All of them together take $${m}x$.`,
        ],
        [`${m}`]: [
          "one",
          `The number $${m}$ is multiplied by $x$, the number of ${t.count}. So it goes with one of them.`,
        ],
      } as const;
      const part = pick(r, [`${c}`, `${c}`, `${m}x`, `${m}`]);
      const [right, because] = parts[part]!;
      const say = (key: "had" | "used" | "one" | "left") =>
        `The number of ${t[key]}`;
      return choiceTask(r, {
        prompt: `${t.set} The equation $y - ${m}x = ${c}$ describes the story. What does $${part}$ stand for?`,
        correct: say(right as "left"),
        keep: true,
        wrong: (["had", "used", "one", "left"] as const)
          .filter((key) => key !== right)
          .map((key) => ({ label: say(key), feedback: because })),
        hint: `Read $y - ${m}x$ in the story: start with $y$, and take $${m}$ away for each of the ${t.count}.`,
        explanation: [
          `$y$ is the amount at the start. Taking away $${m}x$ takes away $${m}$ for each of the $x$ ${t.count}.`,
          because,
          `So $${part}$ is the number of ${t[right as "left"]}.`,
        ],
      });
    }
    const t = pick(r, RATES);
    const [p, q] = [r(4, 40), r(4, 40)];
    const [x, y] = [r(5, 60), r(5, 60)];
    need(p !== q);
    const [me, you] = first ? [t.a, t.b] : [t.b, t.a];
    const [letter, size] = first ? ["x", p] : ["y", q];
    const product = r(0, 1) === 1;
    const per = (w: string) =>
      `The number of ${t.thing} for each ${t.per} of the ${w}`;
    const whole = (w: string) => `The number of ${t.thing} for the whole ${w}`;
    const right = product ? whole(me) : per(me);
    const because = `The ${me} has ${size} ${t.size}. When $${size}$ is multiplied by the number for each ${t.per}, the result is the number for all of it.`;
    return choiceTask(r, {
      prompt: `The ${t.a} has ${p} ${t.size}, and the ${t.b} has ${q} ${t.size}. The equation $${p}x + ${q}y = ${p * x + q * y}$ gives the total number of ${t.thing} for both. What does $${product ? `${size}${letter}` : letter}$ stand for?`,
      correct: right,
      keep: true,
      wrong: [
        {
          label: product ? per(me) : whole(me),
          feedback: `${because} So $${letter}$ is for each ${t.per}, and $${size}${letter}$ is for all of it.`,
        },
        {
          label: whole(you),
          feedback: `The ${you} has ${first ? q : p} ${t.size}. Look for the term with that number.`,
        },
        {
          label: per(you),
          feedback: `The ${you} has ${first ? q : p} ${t.size}. Look for the term with that number.`,
        },
      ],
      hint: `Here ${size} is the number of ${t.size} of one of the two. What must it be multiplied by to give a number of ${t.thing}?`,
      explanation: [
        because,
        `So $${letter}$ is the number of ${t.thing} for each ${t.per}, and $${size}${letter}$ is the number for the whole ${me}.`,
      ],
    });
  },
});

export const totalEquationMeaningTemplates = [
  totalEquationMeaningTemplate,
] as const;
export const generateTotalEquationMeaning = dispatch(
  totalEquationMeaningTemplates,
  {
    "total-equation-meaning": (seed) =>
      totalEquationMeaning.generate(seed).problem,
  },
);
