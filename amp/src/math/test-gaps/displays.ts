import { gcd, pick } from "../chain-kit";
import { shuffle } from "../distribution-practice";
import type { Element, Scene } from "../scene/spec";
import { scene } from "../scene/author";
import type { Random } from "../variation/axes";
import { choiceTask, drawn, need, picture, type TestGapEntry } from "./kit";

/**
 * One statement about a display, or about two (6.SP.B.4 and 6.SP.B.5,
 * 7.SP.B.3 and 7.SP.B.4; TEKS 6.12, 6.13 and 7.12): the one the data
 * support, or the one they do not. Every kind of statement is written true
 * and false by the same words, so no wording gives the answer away.
 */
interface Claim {
  text: string;
  holds: boolean;
  why: string;
}
/** Four claims of different kinds: one true among false, or the reverse. */
function claimTask(
  r: Random,
  s: {
    prompt: (ask: string) => string;
    claims: Claim[];
    /** "not" items ask for the claim the data do not support. */
    not: boolean;
    asks: [supported: string, not: string];
    hint: string;
    lead: string[];
    figure: Scene;
  },
) {
  const want = !s.not;
  const one = s.claims.filter((c) => c.holds === want);
  const rest = s.claims.filter((c) => c.holds !== want);
  need(one.length && rest.length >= 3);
  const right = pick(r, one);
  const others = shuffle(r, rest).slice(0, 3);
  return choiceTask(r, {
    prompt: s.prompt(s.asks[s.not ? 1 : 0]),
    correct: right.text,
    keep: true,
    wrong: others.map((c) => ({
      label: c.text,
      feedback: s.not ? `The display does support this one. ${c.why}` : c.why,
    })),
    hint: s.hint,
    explanation: [
      ...s.lead,
      ...(s.not
        ? [
            ...others.map((c) => `Supported: ${c.why}`),
            `Not supported: “${right.text}” ${right.why}`,
          ]
        : [
            `“${right.text}” ${right.why}`,
            "Each of the other statements disagrees with the display.",
          ]),
    ],
    figure: picture(s.figure),
  });
}
const build = (e: Element, width = 340) =>
  scene(e).build({ width, maxHeight: 340 });
const half = (n: number, total: number) => (2 * n > total ? "More" : "Fewer");

/* ------------------------------------------------------------ one dot plot */

const GROUPS = [
  {
    who: "players",
    did: "scored",
    what: "points",
    one: "score",
    unit: "points",
  },
  {
    who: "students",
    did: "read",
    what: "books",
    one: "number of books",
    unit: "books",
  },
  {
    who: "campers",
    did: "saw",
    what: "birds",
    one: "number of birds",
    unit: "birds",
  },
  {
    who: "families",
    did: "planted",
    what: "trees",
    one: "number of trees",
    unit: "trees",
  },
] as const;

const plotValues = (r: Random, n: number, max: number) =>
  drawn(r, () => {
    const counts = Array.from({ length: max + 1 }, () => r(0, 6));
    need(counts.reduce((a, b) => a + b, 0) === n);
    need(counts.filter(Boolean).length >= max - 1);
    return counts;
  });
const spread = (counts: number[]) =>
  counts.flatMap((c, v) => Array.from({ length: c }, () => v));
const dots = (values: number[], max: number, unit: string): Element =>
  ({
    type: "dotPlot",
    min: 0,
    max,
    denominator: 1,
    mark: "dot",
    groups: [{ values }],
    unit,
  }) as Element;
const part = (n: number, d: number) => {
  const g = gcd(n, d);
  return `$\\frac{${n / g}}{${d / g}}$`;
};

function dotPlotClaims(r: Random) {
  const g = pick(r, GROUPS);
  const max = r(5, 7);
  const n = pick(r, [16, 20, 24]);
  const counts = plotValues(r, n, max);
  const atLeast = (v: number) => counts.slice(v).reduce((a, b) => a + b, 0);
  const below = (v: number) => n - atLeast(v);
  const claims: Claim[] = [];
  const add = (text: string, holds: boolean, why: string) =>
    claims.push({ text, holds, why });
  // More or fewer than half.
  const t = r(2, max - 1);
  need(2 * atLeast(t) !== n);
  const said = pick(r, ["More", "Fewer"]);
  add(
    `${said} than half of the ${g.who} ${g.did} at least ${t} ${g.what}.`,
    said === half(atLeast(t), n),
    `Count the dots at ${t} and above: ${atLeast(t)} of ${n}.`,
  );
  // An exact part of the data.
  const u = r(1, max - 2);
  const true1 = below(u + 1);
  const shown = r(0, 1) ? true1 : pick(r, [below(u), below(u + 2)]);
  need(shown > 0 && shown < n && n / gcd(shown, n) <= 12);
  add(
    `Exactly ${part(shown, n)} of the ${g.who} ${g.did} ${u} ${g.what} or fewer.`,
    shown === true1,
    `Count the dots at ${u} and below: ${true1} of ${n}, which is ${part(true1, n)}.`,
  );
  // Two values compared.
  const [a, b] = shuffle(
    r,
    counts.map((_, i) => i),
  ) as [number, number];
  need(counts[a] !== counts[b]);
  add(
    `More ${g.who} ${g.did} ${a} ${g.what} than ${b} ${g.what}.`,
    counts[a]! > counts[b]!,
    `There are ${counts[a]} dots at ${a} and ${counts[b]} at ${b}.`,
  );
  // Two stacks together.
  const c = r(0, max - 1);
  const pair = counts[c]! + counts[c + 1]!;
  const told = r(0, 1) ? pair : pair + pick(r, [-1, 1, 2]);
  need(told > 1);
  add(
    `Exactly ${told} ${g.who} ${g.did} ${c} or ${c + 1} ${g.what}.`,
    told === pair,
    `There are ${counts[c]} dots at ${c} and ${counts[c + 1]} at ${c + 1}, so ${pair} together.`,
  );
  // The most common value.
  const top = Math.max(...counts);
  need(counts.filter((v) => v === top).length === 1);
  const mode = counts.indexOf(top);
  const named = r(0, 1)
    ? mode
    : pick(
        r,
        counts.map((_, i) => i),
      );
  add(
    `The most common ${g.one} is ${named}.`,
    named === mode,
    `The tallest stack is at ${mode}.`,
  );
  const not = r(0, 1) === 1;
  return claimTask(r, {
    prompt: (ask) =>
      `The dot plot shows how many ${g.what} each of ${n} ${g.who} ${g.did}. Each dot is one of the ${g.who}. ${ask}`,
    asks: [
      "Which statement does the dot plot support?",
      "Which statement does the dot plot not support?",
    ],
    claims,
    not,
    hint: `Each dot is one of the ${n} ${g.who}. For each statement, count the dots it talks about. Half of ${n} is ${n / 2}.`,
    lead: [`Test each statement by counting dots. There are ${n} dots in all.`],
    figure: build(dots(spread(counts), max, g.unit)),
  });
}

const ORDERS = [
  {
    shop: "sandwich shop",
    thing: "sandwiches",
    part: "slices of cheese",
    who: "orders",
  },
  { shop: "pizza shop", thing: "pizzas", part: "toppings", who: "orders" },
  { shop: "yogurt shop", thing: "cups", part: "fruits", who: "orders" },
  { shop: "bagel shop", thing: "bags", part: "bagels", who: "orders" },
] as const;
function dotPlotPrediction(r: Random) {
  const o = pick(r, ORDERS);
  const max = 5;
  const n = pick(r, [20, 25]);
  const counts = plotValues(r, n, max);
  const next = pick(r, [100, 200, 500]);
  const claims: Claim[] = [];
  const two = (i: number, j: number) => counts[i]! + counts[j]!;
  const compare = (x: [number, number], y: [number, number]) => {
    const [p, q] = [two(...x), two(...y)];
    need(Math.abs(p - q) >= 2);
    claims.push({
      text: `More of them will have ${x[0]} or ${x[1]} ${o.part} than ${y[0]} or ${y[1]}.`,
      holds: p > q,
      why: `In the sample, ${p} have ${x[0]} or ${x[1]} and ${q} have ${y[0]} or ${y[1]}.`,
    });
  };
  const flip = <T>(p: [T, T]): [T, T] => (r(0, 1) ? p : [p[1], p[0]]);
  compare(
    ...flip<[number, number]>([
      [0, 1],
      [4, 5],
    ]),
  );
  compare(
    ...flip<[number, number]>([
      [1, 2],
      [3, 4],
    ]),
  );
  compare(
    ...flip<[number, number]>([
      [0, 1],
      [2, 3],
    ]),
  );
  compare(
    ...flip<[number, number]>([
      [2, 3],
      [4, 5],
    ]),
  );
  const v = r(0, max);
  const fair = (counts[v]! * next) / n;
  const wrongShare = pick(r, [counts[v]!, fair * 2, fair / 2]);
  const told = r(0, 1) ? fair : wrongShare;
  need(counts[v]! > 0 && Number.isInteger(told));
  claims.push({
    text: `About ${told} of them will have ${v} ${o.part}.`,
    holds: told === fair,
    why: `In the sample, ${counts[v]} of ${n} have ${v}. The same part of ${next} is ${fair}.`,
  });
  return claimTask(r, {
    prompt: () =>
      `A ${o.shop} looks at a random sample of ${n} ${o.who}. The dot plot shows the number of ${o.part} in each. The shop will fill ${next} more ${o.who}. Which prediction does the dot plot support?`,
    asks: ["", ""],
    claims,
    not: false,
    hint: `Each dot is one of the ${n} ${o.who} in the sample. Count the dots for each value, and add the two values a prediction puts together.`,
    lead: [
      `A random sample shows about how a larger group will turn out. The parts of the ${next} ${o.who} should be close to the parts of the ${n} in the sample.`,
    ],
    figure: build(dots(spread(counts), max, o.part)),
  });
}

/* --------------------------------------------------------------- histogram */

const AGES = [
  {
    what: "the ages of the people at a concert",
    who: "people",
    unit: "Age (years)",
    width: 10,
    say: "years old",
  },
  {
    what: "the lengths of the trails in a park",
    who: "trails",
    unit: "Length (miles)",
    width: 5,
    say: "miles long",
  },
  {
    what: "the ages, in weeks, of the kittens at a shelter",
    who: "kittens",
    unit: "Age (weeks)",
    width: 3,
    say: "weeks old",
  },
  {
    what: "the heights of the plants in a garden",
    who: "plants",
    unit: "Height (inches)",
    width: 4,
    say: "inches tall",
  },
] as const;
function histogramClaims(r: Random) {
  const g = pick(r, AGES);
  const bins = r(5, 6);
  const counts = Array.from({ length: bins }, () => r(1, 12));
  const start = g.width * r(0, 3);
  const edge = (i: number) => start + i * g.width;
  const n = counts.reduce((a, b) => a + b, 0);
  const claims: Claim[] = [];
  const range = (i: number, j: number) =>
    `the ${j - i === 1 ? "bar" : "bars"} from ${edge(i)} to ${edge(j)}`;
  const add = (i: number, j: number) =>
    counts.slice(i, j).reduce((a, b) => a + b, 0);
  const bars = (i: number, j: number) =>
    j - i === 1
      ? `${counts[i]}`
      : `$${counts.slice(i, j).join(" + ")} = ${add(i, j)}$`;
  // Two bars against one or two others.
  const versus = (a: [number, number], b: [number, number]) => {
    const [x, y] = r(0, 1) ? [a, b] : [b, a];
    need(add(...x) !== add(...y));
    claims.push({
      text: `More ${g.who} are in ${range(...x)} than in ${range(...y)}.`,
      holds: add(...x) > add(...y),
      why: `There are ${bars(...x)} in ${range(...x)}, and ${bars(...y)} in ${range(...y)}.`,
    });
  };
  versus([0, 2], [2, 3]);
  versus([bins - 2, bins], [1, 2]);
  versus([0, 2], [bins - 2, bins]);
  const cut = r(1, bins - 1);
  const above = r(0, 1) === 1;
  const true2 = above ? add(cut, bins) : add(0, cut);
  const told = r(0, 1)
    ? true2
    : above
      ? add(cut - 1, bins)
      : cut < bins - 1
        ? add(0, cut + 1)
        : true2 - counts[0]!;
  need(told > 0 && told < n);
  claims.push({
    text: `Exactly ${told} ${g.who} are ${above ? `${edge(cut)} ${g.say} or more` : `less than ${edge(cut)} ${g.say}`}.`,
    holds: told === true2,
    why: `Add the bars ${above ? `from ${edge(cut)} up` : `below ${edge(cut)}`}: ${above ? bars(cut, bins) : bars(0, cut)}.`,
  });
  const h = r(1, bins - 1);
  need(2 * add(h, bins) !== n);
  const said = pick(r, ["More", "Fewer"]);
  claims.push({
    text: `${said} than half of the ${g.who} are ${edge(h)} ${g.say} or more.`,
    holds: said === half(add(h, bins), n),
    why: `The bars from ${edge(h)} up give ${bars(h, bins)}, out of ${n} in all.`,
  });
  const top = 2 * Math.ceil((Math.max(...counts) + 1) / 2);
  const not = r(0, 2) === 0;
  return claimTask(r, {
    prompt: (ask) => `The histogram shows ${g.what}. ${ask}`,
    asks: [
      "Which statement is true?",
      "Three of the statements are true. Which one is not true?",
    ],
    claims,
    not,
    hint: `Each bar is ${g.width} wide and starts at the number on its left. Read the bars a statement talks about, and add when it covers more than one.`,
    lead: [
      `From left to right the bars are ${counts.join(", ")}. Together that is ${n} ${g.who}.`,
    ],
    figure: build(
      {
        type: "barChart",
        bins: { start, width: g.width, counts },
        max: top,
        step: 2,
        unit: `Number of ${g.who}`,
        xUnit: g.unit,
      } as Element,
      360,
    ),
  });
}

/* ------------------------------------------------------------- two groups */

const PAIRS = [
  {
    what: "the money that students in two grades spent on lunch",
    a: "Grade 7",
    b: "Grade 8",
    unit: "Dollars",
  },
  {
    what: "the time that members of two clubs practiced",
    a: "Chess club",
    b: "Drama club",
    unit: "Minutes",
  },
  {
    what: "the heights of the plants in two gardens",
    a: "Garden A",
    b: "Garden B",
    unit: "Centimeters",
  },
  {
    what: "the points that two teams scored in their games",
    a: "Team A",
    b: "Team B",
    unit: "Points",
  },
] as const;
type Five = [number, number, number, number, number];
const symmetric = ([a, b, c, d, e]: Five) => c - b === d - c && b - a === e - d;

function boxClaims(r: Random) {
  const g = pick(r, PAIRS);
  const step = pick(r, [1, 2, 5]);
  const five = (even: boolean): Five =>
    drawn(r, () => {
      const lo = r(1, 7);
      const [p, q] = [r(1, 5), r(1, 5)];
      const [s, t] = even ? [q, p] : [r(1, 5), r(1, 5)];
      const box: Five = [
        lo,
        lo + p,
        lo + p + q,
        lo + p + q + s,
        lo + p + q + s + t,
      ];
      need(box[4] <= 22 && even === symmetric(box));
      // An uneven box is plainly uneven.
      need(even || Math.abs(q - s) >= 2 || Math.abs(p - t) >= 2);
      return box.map((v) => v * step) as Five;
    });
  const A = five(r(0, 1) === 1);
  const B = five(r(0, 1) === 1);
  const iqr = (x: Five) => x[3] - x[1];
  const wide = (x: Five) => x[4] - x[0];
  need(iqr(A) !== iqr(B) && wide(A) !== wide(B) && A[2] !== B[2]);
  const claims: Claim[] = [];
  const [one, two, X, Y] = r(0, 1)
    ? ([g.a, g.b, A, B] as const)
    : ([g.b, g.a, B, A] as const);
  const shape = (x: Five) =>
    symmetric(x)
      ? "matching parts on each side of the middle line"
      : "parts that do not match on each side of the middle line";
  claims.push({
    text: `The data for ${one} are symmetric.`,
    holds: symmetric(X),
    why: `The plot for ${one} has ${shape(X)}.`,
  });
  claims.push({
    text: `The data for ${two} are not symmetric.`,
    holds: !symmetric(Y),
    why: `The plot for ${two} has ${shape(Y)}.`,
  });
  const compare = (name: string, f: (x: Five) => number, how: string) => {
    const more = r(0, 1) === 1;
    claims.push({
      text: `The ${name} is ${more ? "greater" : "less"} for ${one} than for ${two}.`,
      holds: f(X) > f(Y) === more,
      why: `The ${name} is ${how}: ${f(X)} for ${one} and ${f(Y)} for ${two}.`,
    });
  };
  compare("interquartile range", iqr, "the length of the box");
  compare("range", wide, "the distance from end to end");
  compare("median", (x) => x[2], "the line inside the box");
  const over = r(0, 1) === 1;
  need(X[1] !== Y[2]);
  claims.push({
    text: `At least three fourths of the data for ${one} are ${over ? "at or above" : "at or below"} the median for ${two}.`,
    holds: over ? X[1] >= Y[2] : X[3] <= Y[2],
    why: over
      ? `Three fourths of the data for ${one} are at or above the left end of its box, ${X[1]}. The median for ${two} is ${Y[2]}.`
      : `Three fourths of the data for ${one} are at or below the right end of its box, ${X[3]}. The median for ${two} is ${Y[2]}.`,
  });
  const end = step * 24;
  return claimTask(r, {
    prompt: (ask) => `The box plots show ${g.what}. ${ask}`,
    asks: [
      "Which statement do the box plots support?",
      "Which statement do the box plots not support?",
    ],
    claims,
    not: r(0, 2) === 0,
    hint: `Read five numbers from each plot: the two ends, the two edges of the box and the line inside it. The box for ${g.a} goes from ${A[1]} to ${A[3]}.`,
    lead: [
      `From left to right, ${g.a} has ${A.join(", ")} and ${g.b} has ${B.join(", ")}.`,
    ],
    figure: build(
      {
        type: "boxPlot",
        min: 0,
        max: end,
        step: step * 2,
        groups: [
          { label: g.a, summary: A },
          { label: g.b, summary: B },
        ],
        unit: g.unit,
      } as Element,
      360,
    ),
  });
}

function twoDotPlots(r: Random) {
  const g = pick(r, PAIRS);
  const max = 10;
  const shape = (even: boolean) =>
    drawn(r, () => {
      const from = r(0, 4);
      const size = r(4, 6);
      need(from + size <= max);
      const c = Array.from({ length: size + 1 }, () => r(0, 4));
      if (even) for (let i = 0; i <= size; i++) c[size - i] = c[i]!;
      need(c[0]! > 0 && c[size]! > 0);
      const total = c.reduce((a, b) => a + b, 0);
      need(total >= 9 && total <= 15 && total % 2 === 1);
      const same = c.every((v, i) => v === c[size - i]);
      need(same === even);
      // An uneven plot is plainly uneven.
      need(
        even || c.reduce((s, v, i) => s + Math.abs(v - c[size - i]!), 0) >= 6,
      );
      return c.flatMap((k, i) => Array.from({ length: k }, () => from + i));
    });
  const A = shape(r(0, 1) === 1);
  const evenB = r(0, 1) === 1;
  const B = drawn(r, () => {
    const b = shape(evenB);
    need(b.length === A.length);
    return b;
  });
  const even = (v: number[]) =>
    v.every((x, i) => x + v[v.length - 1 - i]! === v[0]! + v.at(-1)!);
  const range = (v: number[]) => v.at(-1)! - v[0]!;
  const median = (v: number[]) => v[(v.length - 1) / 2]!;
  need(range(A) !== range(B) && median(A) !== median(B));
  const [one, two, X, Y] = r(0, 1)
    ? ([g.a, g.b, A, B] as const)
    : ([g.b, g.a, B, A] as const);
  const looks = (v: number[]) =>
    even(v)
      ? "stacks that match on each side of the middle"
      : "stacks that do not match on each side of the middle";
  const claims: Claim[] = [
    {
      text: `The data for ${one} are symmetric.`,
      holds: even(X),
      why: `The plot for ${one} has ${looks(X)}.`,
    },
    {
      text: `The data for ${two} are not symmetric.`,
      holds: !even(Y),
      why: `The plot for ${two} has ${looks(Y)}.`,
    },
  ];
  const compare = (name: string, f: (v: number[]) => number, how: string) => {
    const more = r(0, 1) === 1;
    claims.push({
      text: `The ${name} is ${more ? "greater" : "less"} for ${one} than for ${two}.`,
      holds: f(X) > f(Y) === more,
      why: `The ${name} is ${how}: ${f(X)} for ${one} and ${f(Y)} for ${two}.`,
    });
  };
  compare("range", range, "the greatest value minus the least");
  compare("median", median, "the middle dot when they are counted in order");
  const line = r(3, 7);
  const count = (v: number[]) => v.filter((x) => x >= line).length;
  need(count(X) !== count(Y));
  const said = pick(r, ["More", "Fewer"]);
  claims.push({
    text: `${said} dots are at ${line} or more for ${one} than for ${two}.`,
    holds: count(X) > count(Y) === (said === "More"),
    why: `At ${line} or more there are ${count(X)} dots for ${one} and ${count(Y)} for ${two}.`,
  });
  return claimTask(r, {
    prompt: (ask) =>
      `The dot plots show ${g.what}, ${A.length} for each. ${ask}`,
    asks: [
      "Which statement do the dot plots support?",
      "Which statement do the dot plots not support?",
    ],
    claims,
    not: r(0, 2) === 0,
    hint: `Each plot has ${A.length} dots. For its shape, see whether the stacks on the left match the stacks on the right. For its spread, read the first and the last dot.`,
    lead: [
      "A plot is symmetric when its left side is the mirror image of its right side.",
    ],
    figure: build(
      {
        type: "dotPlot",
        min: 0,
        max,
        denominator: 1,
        mark: "dot",
        groups: [
          { label: g.a, values: A },
          { label: g.b, values: B },
        ],
        unit: g.unit,
      } as Element,
      360,
    ),
  });
}

export const displayTasks: Record<string, TestGapEntry> = {
  "dot-plot-statement-select": {
    since: 2,
    tasks: ["dot-plot-one-statement", "dot-plot-prediction"],
    capabilities: ["single-choice-v1"],
    build: (r, task) =>
      drawn(
        r,
        task === "dot-plot-prediction" ? dotPlotPrediction : dotPlotClaims,
      ),
  },
  "histogram-read": {
    since: 2,
    tasks: ["histogram-statement"],
    capabilities: ["single-choice-v1"],
    build: (r) => drawn(r, histogramClaims),
  },
  "compare-distributions-choice": {
    since: 2,
    tasks: ["box-plots-statement", "two-dot-plots-statement"],
    capabilities: ["single-choice-v1"],
    build: (r, task) =>
      drawn(r, task === "box-plots-statement" ? boxClaims : twoDotPlots),
  },
};
