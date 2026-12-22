import { chainFamily, dispatch, pick } from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { f, graph } from "./scene/author";
import type { Fn } from "./scene/spec";
import { choiceTask, need, picture } from "./test-gaps/kit";
import { defineAxis } from "./variation/axes";

/**
 * A point of a curved graph read in its story (F-IF.B.4; the SAT's items on
 * context graphs): where it starts, where it reaches 0, and a marked point
 * with decimals. Beside each right sentence stand one that swaps the two
 * numbers and one that reads a change or a greatest value.
 */
export const curvePointMeaningTemplate: TemplateMetadata = {
  id: "curve-point-meaning",
  version: 1,
  title: "What a point on a curved graph means",
  skillId: "qualitative-graphs",
  gradeBand: "6–8",
  difficultyOffset: 1,
  requiredResponseCapability: "single-choice-v1",
  requiredFigureCapability: "scenes-v1",
  description:
    "A curved graph shows how something changes with time. Say what a marked point or a crossing with an axis means, or read the amount at the start.",
};
const axes = {
  ask: defineAxis("ask", ["start", "end", "point", "read"], {
    weights: [3, 2, 3, 2],
  }),
};

interface Story {
  what: string;
  it: string;
  begin: string;
  time: string;
  one: string;
  unit: string;
  y: string;
  /** falls to 0, rises then falls to 0, falls slowly, or grows */
  shape: "drain" | "arc" | "decay" | "growth";
  zero?: string;
}
const STORIES: readonly Story[] = [
  {
    what: "the height of a ball above the ground",
    it: "the ball's height",
    begin: "the ball is thrown",
    time: "seconds",
    one: "second",
    unit: "feet",
    y: "Height (feet)",
    shape: "arc",
    zero: "The ball reaches the ground",
  },
  {
    what: "the height of a toy rocket above the ground",
    it: "the rocket's height",
    begin: "the rocket is launched",
    time: "seconds",
    one: "second",
    unit: "meters",
    y: "Height (meters)",
    shape: "arc",
    zero: "The rocket reaches the ground",
  },
  {
    what: "the depth of water in a tank",
    it: "the water's depth",
    begin: "the drain is opened",
    time: "minutes",
    one: "minute",
    unit: "inches",
    y: "Depth (inches)",
    shape: "drain",
    zero: "The tank becomes empty",
  },
  {
    what: "the charge left in a lamp",
    it: "the lamp's charge",
    begin: "the lamp is switched on",
    time: "hours",
    one: "hour",
    unit: "percent",
    y: "Charge (percent)",
    shape: "drain",
    zero: "The lamp runs out of charge",
  },
  {
    what: "the value of a machine",
    it: "the machine's value",
    begin: "the machine is bought",
    time: "years",
    one: "year",
    unit: "thousand dollars",
    y: "Value ($1000s)",
    shape: "decay",
  },
  {
    what: "the mass of a medicine in the body",
    it: "the medicine's mass",
    begin: "the medicine is taken",
    time: "hours",
    one: "hour",
    unit: "milligrams",
    y: "Mass (mg)",
    shape: "decay",
  },
  {
    what: "the number of fish in a pond, in hundreds",
    it: "the number of fish",
    begin: "the count begins",
    time: "years",
    one: "year",
    unit: "hundred",
    y: "Fish (hundreds)",
    shape: "growth",
  },
  {
    what: "the mass of a plant",
    it: "the plant's mass",
    begin: "the plant is potted",
    time: "weeks",
    one: "week",
    unit: "grams",
    y: "Mass (grams)",
    shape: "growth",
  },
] as const;
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const tenth = (v: number) => Math.round(10 * v) / 10;

export const curvePointMeaning = chainFamily({
  template: curvePointMeaningTemplate,
  axes,
  model: (r, { ask }) => {
    const s = pick(
      r,
      STORIES.filter((t) => ask !== "end" || t.zero),
    );
    const step = pick(r, [2, 5, 10]);
    const start =
      step * r(s.shape === "growth" ? 1 : 3, s.shape === "growth" ? 3 : 8);
    const last = r(5, 10);
    let fn: Fn;
    let at: (x: number) => number;
    if (s.shape === "arc") {
      const back = -r(1, 3);
      const a = start / (-back * last);
      at = (x) => -a * (x - back) * (x - last);
      fn = f.poly(-a, a * (back + last), -a * back * last);
    } else if (s.shape === "drain") {
      const a = start / (last * last);
      at = (x) => a * (last - x) ** 2;
      fn = f.poly(a, -2 * a * last, start);
    } else {
      const b =
        s.shape === "decay"
          ? pick(r, [0.6, 0.7, 0.8])
          : pick(r, [1.15, 1.2, 1.25]);
      at = (x) => start * b ** x;
      fn = f.exp(start, b);
    }
    const end = s.zero ? last : 10;
    const high = Math.max(
      ...Array.from({ length: 101 }, (_, i) => at((end * i) / 100)),
    );
    const top = step * (Math.ceil(high / step) + 1);
    need(top / step <= 14);
    const px = r(11, 10 * end - 9) / 10;
    const py = tenth(at(px));
    need(!Number.isInteger(px) && !Number.isInteger(py) && py > 0.12 * top);
    need(px !== py && Math.abs(at(px) - high) > 0.05 * top);
    return { s, step, start, last, fn, at, end, top, px, py, high };
  },
  variant: ({ s }) => s.shape,
  render: ({ s, step, start, last, fn, at, end, top, px, py }, { ask }, r) => {
    const amount = (v: number) =>
      s.unit === "hundred" ? `${v} hundred` : `${v} ${s.unit}`;
    const far = end + 1;
    const g = graph({
      x: [0, far],
      y: [0, top],
      grid: [1, step],
      tick: [1, step * (top / step > 8 ? 2 : 1)],
      axisNames: [cap(s.time), s.y],
      aspect: (0.8 * far) / top,
    }).curve(fn, { domain: [0, end] });
    if (ask === "point") g.point(px, py, `(${px}, ${py})`);
    const figure = picture(g.scene({ width: 340, maxHeight: 320 }));
    const lead = `The graph shows ${s.what}, $y$, for $x$ ${s.time} after ${s.begin}.`;
    const after = (v: number | string) =>
      `${v} ${v === 1 ? s.one : s.time} after ${s.begin}`;
    const is = (x: number, y: number) =>
      x === 0
        ? `When ${s.begin}, ${s.it} is ${amount(y)}.`
        : `${cap(after(x))}, ${s.it} is ${amount(y)}.`;
    const greatest = (y: number) =>
      `The greatest value of ${s.it} is ${amount(y)}.`;
    const change = (x: number, y: number) =>
      `In ${x} ${x === 1 ? s.one : s.time}, ${s.it} changes by ${amount(y)}.`;
    const axesSay = `The first number of a point, $x$, is a number of ${s.time}. The second, $y$, tells ${s.it}.`;
    if (ask === "read") {
      const others = [2, 3, 4, 5, 6, 7]
        .filter((x) => x < end)
        .map((x) => step * Math.round(at(x) / step));
      const pool = [
        ...others,
        start + step,
        start - step,
        start + 2 * step,
        top - step,
      ].filter((v) => v > 0 && v !== start);
      return choiceTask(r, {
        prompt: `${lead} Based on the graph, what is ${s.it} when ${s.begin}?`,
        correct: amount(start),
        wrong: [...new Set(pool)].map((v) => ({
          label: amount(v),
          feedback: `Go to the time 0, at the left edge of the graph. The curve is not at ${v} there.`,
        })),
        hint: `When ${s.begin}, no time has passed. Which $x$ is that, and where is the curve for it? Each square is ${step} tall.`,
        explanation: [
          `When ${s.begin}, 0 ${s.time} have passed, so $x = 0$.`,
          `The curve meets the $y$-axis at ${start}. So ${s.it} is ${amount(start)}.`,
        ],
        figure,
      });
    }
    if (ask === "start") {
      const right = is(0, start);
      return choiceTask(r, {
        prompt: `${lead} The graph meets the $y$-axis at $(0, ${start})$. What does this point mean?`,
        correct: right,
        keep: true,
        wrong: [
          {
            label: `${cap(after(start))}, ${s.it} is ${amount(0)}.`,
            feedback: `${axesSay} This swaps them.`,
          },
          {
            label: change(1, start),
            feedback: `One point gives the amount at one time. It does not tell how much changes.`,
          },
          r(0, 1)
            ? {
                label:
                  s.shape === "arc" || s.shape === "growth"
                    ? greatest(start)
                    : `The least value of ${s.it} is ${amount(start)}.`,
                feedback: `The curve ${s.shape === "arc" || s.shape === "growth" ? "goes higher" : "goes lower"} than this point.`,
              }
            : {
                label: `When ${s.begin}, ${s.it} is ${amount(0)}.`,
                feedback: `At $x = 0$ the curve is at a height of ${start}, not 0.`,
              },
        ],
        hint: `Every point on the $y$-axis has $x = 0$. How many ${s.time} have passed there, and what does the ${start} measure?`,
        explanation: [
          axesSay,
          `In $(0, ${start})$, 0 ${s.time} have passed, and ${s.it} is ${amount(start)}.`,
          `So: ${right}`,
        ],
        figure,
      });
    }
    if (ask === "end") {
      const zero = `${s.zero} ${after(last)}.`;
      return choiceTask(r, {
        prompt: `${lead} The graph meets the $x$-axis at $(${last}, 0)$. What does this point mean?`,
        correct: zero,
        keep: true,
        wrong: [
          {
            label: `When ${s.begin}, ${s.it} is ${amount(last)}.`,
            feedback: `${axesSay} This swaps them.`,
          },
          s.shape === "arc"
            ? {
                label: `${cap(s.it)} is greatest ${after(last)}.`,
                feedback: `At this point $y$ is 0, the least height on the graph.`,
              }
            : {
                label: `${cap(s.it)} starts to fall ${after(last)}.`,
                feedback: `The curve falls before this point. Here $y$ is 0.`,
              },
          {
            label: change(1, last),
            feedback: `The ${last} is a number of ${s.time}. It is not an amount of ${s.it}.`,
          },
        ],
        hint: `Every point on the $x$-axis has $y = 0$. What is ${s.it} when $y$ is 0, and what does the ${last} count?`,
        explanation: [
          axesSay,
          `In $(${last}, 0)$, ${last} ${s.time} have passed, and ${s.it} is 0.`,
          `So: ${zero}`,
        ],
        figure,
      });
    }
    const right = is(px, py);
    return choiceTask(r, {
      prompt: `${lead} The point $(${px}, ${py})$ is on the graph. What does this point mean?`,
      correct: right,
      keep: true,
      wrong: [
        { label: is(py, px), feedback: `${axesSay} This swaps them.` },
        r(0, 1)
          ? {
              label: `${cap(s.it)} is greatest, ${amount(py)}, ${after(px)}.`,
              feedback: `The curve goes higher than this point somewhere else.`,
            }
          : {
              label: `${cap(s.it)} is least, ${amount(py)}, ${after(px)}.`,
              feedback: `The curve goes lower than this point somewhere else.`,
            },
        r(0, 1)
          ? {
              label: change(px, py),
              feedback: `The $y$-value is the amount at that time, not the change up to then.`,
            }
          : {
              label: change(py, px),
              feedback: `${axesSay} And a point gives an amount, not a change.`,
            },
      ],
      hint: `In $(${px}, ${py})$ the first number is read on the axis for ${s.time}. What is read on the other axis?`,
      explanation: [
        axesSay,
        `In $(${px}, ${py})$, ${px} ${s.time} have passed, and ${s.it} is ${amount(py)}.`,
        `So: ${right}`,
      ],
      figure,
    });
  },
});

export const curvePointMeaningTemplates = [curvePointMeaningTemplate] as const;
export const generateCurvePointMeaning = dispatch(curvePointMeaningTemplates, {
  "curve-point-meaning": (seed) => curvePointMeaning.generate(seed).problem,
});
