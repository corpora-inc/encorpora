import { gcd, pick } from "../chain-kit";
import { shuffle } from "../distribution-practice";
import { scene, table } from "../scene/author";
import type { Element } from "../scene/spec";
import type { Random } from "../variation/axes";
import {
  choiceTask,
  drawn,
  need,
  picture,
  type TestGapEntry,
  type Wrong,
} from "./kit";
import { ratio } from "./terms";

/**
 * Two summaries of one data set in one statement, the spread of data shown
 * as dots or lists, and a probability from the totals of a two-way table
 * (6.SP.B.5; S-ID.A.2; 7.SP.C.7 and S-CP.A.4; TEKS 6.12 and 6.13).
 */
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
const mean = (v: number[]) => sum(v) / v.length;
const sorted = (v: number[]) => [...v].sort((a, b) => a - b);
const median = (v: number[]) => {
  const s = sorted(v);
  const h = s.length / 2;
  return s.length % 2 ? s[Math.floor(h)]! : (s[h - 1]! + s[h]!) / 2;
};
const range = (v: number[]) => Math.max(...v) - Math.min(...v);
const deviation = (v: number[]) => {
  const m = mean(v);
  return Math.sqrt(mean(v.map((x) => (x - m) ** 2)));
};
const modes = (v: number[]) => {
  const n = (x: number) => v.filter((y) => y === x).length;
  const top = Math.max(...v.map(n));
  return top > 1 ? [...new Set(v.filter((x) => n(x) === top))] : [];
};

type Measure = "mean" | "median" | "mode" | "range";
/** The value of each measure and the values that usual slips give. */
function measures(v: number[], given: number[]) {
  const s = sorted(v);
  const half = Math.floor(v.length / 2);
  return {
    mean: { value: mean(v), slips: [median(v), mean(v) + 1, mean(v) - 1] },
    median: {
      value: median(v),
      slips: [
        v.length % 2 ? given[half]! : (given[half - 1]! + given[half]!) / 2,
        s[half - 1]!,
        s[half + 1] ?? s[half]!,
      ],
    },
    mode: { value: modes(v)[0]!, slips: [Math.max(...v), s[half]!, s[0]!] },
    range: {
      value: range(v),
      slips: [
        Math.max(...v),
        Math.abs(given.at(-1)! - given[0]!),
        range(v) + 1,
      ],
    },
  } satisfies Record<Measure, { value: number; slips: number[] }>;
}
const how = (v: number[], shown: number[], m: Measure): string => {
  const s = sorted(v);
  const h = Math.floor(v.length / 2);
  return m === "mean"
    ? `The mean is the sum divided by how many there are: $${sum(v)} \\div ${v.length} = ${mean(v)}$.`
    : m === "median"
      ? v.length % 2
        ? `In order, the values are ${s.join(", ")}. The middle one is ${s[h]}, so the median is ${median(v)}.`
        : `In order, the values are ${s.join(", ")}. The two in the middle are ${s[h - 1]} and ${s[h]}, so the median is ${median(v)}.`
      : m === "mode"
        ? `The value that occurs most often is ${modes(v)[0]}. It is the mode.`
        : `The range is the greatest value minus the least: $${s.at(-1)} - ${s[0]} = ${range(v)}$.`;
};

/** "The mean is 14 and the range is 9." with each half right or wrong. */
function pairedStatement(
  r: Random,
  v: number[],
  shown: number[],
  from: readonly Measure[],
  s: { prompt: string; figure?: Element; hint: string },
) {
  need(modes(v).length === 1);
  const all = measures(v, shown);
  const [a, b] = shuffle(r, [...from]) as [Measure, Measure];
  const order: Measure[] = ["mean", "median", "mode", "range"];
  const [p, q] = order.indexOf(a) < order.indexOf(b) ? [a, b] : [b, a];
  const slip = (m: Measure) => {
    const options = all[m].slips.filter(
      (x) => x !== all[m].value && Number.isInteger(2 * x) && x > 0,
    );
    need(options.length);
    return pick(r, options);
  };
  const [pv, qv] = [all[p].value, all[q].value];
  need(Number.isInteger(2 * pv) && Number.isInteger(2 * qv) && pv !== qv);
  const [pw, qw] = [slip(p), slip(q)];
  const text = (x: number, y: number) =>
    `The ${p} is ${x}, and the ${q} is ${y}.`;
  return choiceTask(r, {
    prompt: s.prompt,
    correct: text(pv, qv),
    keep: true,
    wrong: [
      { label: text(pw, qv), feedback: how(v, shown, p) },
      { label: text(pv, qw), feedback: how(v, shown, q) },
      {
        label: text(pw, qw),
        feedback: `${how(v, shown, p)} ${how(v, shown, q)}`,
      },
    ],
    hint: s.hint,
    explanation: [
      "Both parts of the statement must be right, so find both numbers.",
      how(v, shown, p),
      how(v, shown, q),
      `So the ${p} is ${pv}, and the ${q} is ${qv}.`,
    ],
    ...(s.figure
      ? { figure: picture(scene(s.figure).build({ width: 300 })) }
      : {}),
  });
}

const LISTS = [
  ["points a team scored in each game", "games"],
  ["pages a student read each day", "days"],
  ["minutes a runner trained each day", "days"],
  ["eggs a farm collected each morning", "mornings"],
  ["people on each bus", "buses"],
] as const;
function listStatement(r: Random) {
  const [what, things] = pick(r, LISTS);
  const n = pick(r, [6, 7, 8, 10]);
  const base = r(4, 30);
  const v = Array.from({ length: n }, () => base + r(0, 14));
  need(Number.isInteger(mean(v)) && mean(v) !== median(v));
  return pairedStatement(r, v, v, ["mean", "median", "mode", "range"], {
    prompt: `The list shows the number of ${what}, for ${n} ${things}: ${v.join(", ")}. Which statement about the data is true?`,
    hint: `Put the ${n} numbers in order first. Then the middle, the most common value, and the first and last are easy to see.`,
  });
}

const PLANTS = [
  ["the ages, in years, of the volunteers at a library", "years"],
  ["the scores of the students on a test", "points"],
  ["the masses, in kilograms, of the dogs at a show", "kilograms"],
  ["the numbers of pages in the books on a shelf", "pages"],
] as const;
function stemLeafStatement(r: Random) {
  const [what, unit] = pick(r, PLANTS);
  const first = r(1, 5);
  const v: number[] = [];
  for (let s = first; s < first + r(3, 4); s++)
    for (let k = r(2, 4); k > 0; k--) v.push(10 * s + r(0, 9));
  v.sort((a, b) => a - b);
  need(v.length % 2 === 1 && v.length >= 9);
  need(v[0] !== v[1] && v.at(-1) !== v.at(-2));
  const key = v[2]!;
  const stems = [...new Set(v.map((x) => Math.floor(x / 10)))];
  return pairedStatement(r, v, v, ["median", "mode", "range"], {
    prompt: `The stem-and-leaf plot shows ${what}. Key: $${Math.floor(key / 10)} \\mid ${key % 10}$ means ${key} ${unit}. Which statement about the data is true?`,
    figure: table({
      id: "plot",
      corner: "Stem",
      columns: ["Leaf"],
      rows: stems.map((s) => ({
        label: String(s),
        cells: [
          v
            .filter((x) => Math.floor(x / 10) === s)
            .map((x) => x % 10)
            .join(" "),
        ],
      })),
    }).element(),
    hint: `The key shows that a leaf goes with its own stem. The least value is ${v[0]}. Read the others the same way, row by row.`,
  });
}

function extremesStatement(r: Random) {
  const [what, unit] = pick(r, PLANTS);
  const first = r(1, 5);
  const v: number[] = [];
  for (let s = first; s < first + 4; s++)
    for (let k = r(2, 4); k > 0; k--) v.push(10 * s + r(0, 9));
  v.sort((a, b) => a - b);
  const [lo, hi] = [v[0]!, v.at(-1)!];
  need(v[1] !== lo && v.at(-2) !== hi && lo % 10 !== 0 && hi % 10 !== 0);
  const key = v[3]!;
  const stems = [...new Set(v.map((x) => Math.floor(x / 10)))];
  // The leaf beside the end one: the row is not read to its end.
  const loWrong = v[1]!;
  const hiWrong = v.at(-2)!;
  const text = (a: number, b: number) =>
    `The least value is ${a}, and the greatest value is ${b}.`;
  const lowWhy = `The least value is the first leaf of the first row, with its stem: ${lo}.`;
  const highWhy = `The greatest value is the last leaf of the last row, with its stem: ${hi}.`;
  return choiceTask(r, {
    prompt: `The stem-and-leaf plot shows ${what}. Key: $${Math.floor(key / 10)} \\mid ${key % 10}$ means ${key} ${unit}. Which statement is true?`,
    correct: text(lo, hi),
    keep: true,
    wrong: [
      { label: text(loWrong, hi), feedback: lowWhy },
      { label: text(lo, hiWrong), feedback: highWhy },
      { label: text(loWrong, hiWrong), feedback: `${lowWhy} ${highWhy}` },
    ],
    hint: `The key joins stem ${Math.floor(key / 10)} and leaf ${key % 10} to make ${key}. Which row has the least values, and which leaf in it is the least?`,
    explanation: [
      "The stems go from least to greatest, and so do the leaves in each row.",
      lowWhy,
      highWhy,
    ],
    figure: picture(
      table({
        id: "plot",
        corner: "Stem",
        columns: ["Leaf"],
        rows: stems.map((s) => ({
          label: String(s),
          cells: [
            v
              .filter((x) => Math.floor(x / 10) === s)
              .map((x) => x % 10)
              .join(" "),
          ],
        })),
      }).scene({ width: 300 }),
    ),
  });
}

function spreadOfDots(r: Random) {
  // B is A slid along, mirrored, stretched about its middle, or both.
  const counts = drawn(r, () => {
    const c = Array.from({ length: r(5, 6) }, () => r(0, 4));
    const n = sum(c);
    need(c[0]! > 0 && c.at(-1)! > 0 && n >= 7 && n <= 15 && n % 2 === 1);
    return c;
  });
  const from = r(1, 12);
  const A = counts.flatMap((k, i) => Array.from({ length: k }, () => from + i));
  const same = r(0, 1) === 1; // median
  const still = r(0, 1) === 1; // spread
  const by = pick(r, [2, 3, 4, 5]) * (r(0, 1) ? 1 : -1);
  const mid = median(A);
  const measure = pick(r, ["range", "standard deviation"] as const);
  let B: number[];
  if (still) B = same ? A.map((x) => 2 * mid - x) : A.map((x) => x + by);
  else {
    const out = A.map((x) =>
      x > mid ? x + r(1, 2) : x < mid ? x - r(1, 2) : x,
    );
    B = same ? out : out.map((x) => x + by);
  }
  need(Math.min(...B) >= 0 && Math.max(...B, ...A) <= 24);
  need((median(B) === mid) === same);
  const size = measure === "range" ? range : deviation;
  const equal = Math.abs(size(A) - size(B)) < 1e-9;
  need(equal === still && (still || size(B) >= 1.25 * size(A)));
  need(JSON.stringify(sorted(A)) !== JSON.stringify(sorted(B)));
  const lo = Math.min(...A, ...B);
  const hi = Math.max(...A, ...B);
  const say = (m: boolean, s: boolean) =>
    `The medians are ${m ? "equal" : "different"}, and the ${measure}s are ${s ? "equal" : "different"}.`;
  const mw = `The median is the middle dot of ${A.length}. It is ${mid} for Set A and ${median(B)} for Set B.`;
  const sw =
    measure === "range"
      ? `The range is the last value minus the first. It is ${range(A)} for Set A and ${range(B)} for Set B.`
      : still
        ? `The dots of Set B have the same shape as those of Set A, ${same ? "turned around" : "only slid along"}. Their distances from the mean are the same, so the standard deviations are equal.`
        : "The dots of Set B stand farther from their mean than those of Set A. So the standard deviation of Set B is greater.";
  return choiceTask(r, {
    prompt: `The dot plots show Set A and Set B, with ${A.length} values each. Which statement compares their medians and their ${measure}s?`,
    correct: say(same, still),
    keep: true,
    wrong: [
      { label: say(!same, still), feedback: mw },
      { label: say(same, !still), feedback: sw },
      { label: say(!same, !still), feedback: `${mw} ${sw}` },
    ],
    hint:
      measure === "range"
        ? `Count in to the middle one of the ${A.length} dots in each plot. Then read the first and the last value of each.`
        : `Count in to the middle one of the ${A.length} dots in each plot. The standard deviation tells how far values lie from their mean. You can compare it by looking, without computing.`,
    explanation: [mw, sw, `So the statement is: ${say(same, still)}`],
    figure: picture(
      scene({
        type: "dotPlot",
        min: Math.max(0, lo - 1),
        max: hi + 1,
        denominator: 1,
        mark: "dot",
        groups: [
          { label: "Set A", values: A },
          { label: "Set B", values: sorted(B) },
        ],
      } as Element).build({ width: 360, maxHeight: 340 }),
    ),
  });
}

function mostSpread(r: Random) {
  const n = pick(r, [4, 5]);
  const most = r(0, 2) > 0;
  const lists = [0, 1, 2, 3].map(() =>
    drawn(r, () => {
      const from = r(1, 60);
      const width = pick(r, [2, 4, 8, 12, 20, 30]);
      const v = Array.from({ length: n }, () => from + r(0, width));
      need(new Set(v).size >= 2);
      return sorted(v);
    }),
  );
  const by = [...lists].sort((a, b) => deviation(b) - deviation(a));
  if (!most) by.reverse();
  const [first, second] = [deviation(by[0]!), deviation(by[1]!)];
  need(most ? first >= 1.35 * second : second >= 1.35 * first);
  // Large numbers are not the same as spread-out numbers.
  need(
    most
      ? mean(by[0]!) < Math.max(...lists.map(mean))
      : mean(by[0]!) > Math.min(...lists.map(mean)),
  );
  const text = (v: number[]) => v.join(", ");
  const word = most ? "greatest" : "least";
  return choiceTask(r, {
    prompt: `Which data set has the ${word} standard deviation? You can decide without computing it.`,
    correct: text(by[0]!),
    keep: true,
    wrong: by.slice(1).map((v) => ({
      label: text(v),
      feedback: `These values go from ${v[0]} to ${v.at(-1)}. In ${text(by[0]!)} the values lie ${most ? "farther from" : "closer to"} one another.`,
    })),
    hint: `The standard deviation tells how far the values lie from their mean. In ${text(by[1]!)}, how far apart are the values?`,
    explanation: [
      "The standard deviation is about how far values lie from their own mean. It does not depend on how large the numbers are.",
      ...by.map(
        (v) => `In ${text(v)}, the values are spread over ${range(v)}.`,
      ),
      `The set ${text(by[0]!)} is the ${most ? "most" : "least"} spread out, so it has the ${word} standard deviation.`,
    ],
  });
}

function meansAndSpread(r: Random) {
  const n = 4;
  const m = r(70, 90);
  const equalMean = r(0, 1) === 1;
  const equalSpread = r(0, 1) === 1;
  // Distances from the mean that add to 0.
  const shape = () =>
    drawn(r, () => {
      const d = [r(-12, 12), r(-12, 12), r(-12, 12)];
      d.push(-sum(d));
      need(Math.abs(d[3]!) <= 12 && new Set(d).size === n);
      return d;
    });
  const A = shape();
  const B = equalSpread ? A.map((v) => -v) : shape();
  need(
    equalSpread ||
      deviation(B) >= 1.4 * deviation(A) ||
      deviation(A) >= 1.4 * deviation(B),
  );
  const by = equalMean ? 0 : r(1, 8) * (r(0, 1) ? 1 : -1);
  const a = shuffle(
    r,
    A.map((v) => m + v),
  );
  const b = shuffle(
    r,
    B.map((v) => m + by + v),
  );
  need(Math.max(...a, ...b) <= 100 && sorted(a).join() !== sorted(b).join());
  const wide = deviation(a) > deviation(b);
  const names = pick(r, [
    ["Ana", "Ben"],
    ["Team 1", "Team 2"],
    ["Class A", "Class B"],
  ]);
  const say = (same: boolean, spread: string) =>
    `The means are ${same ? "equal" : "different"}, and the scores of ${spread}.`;
  const more = (first: boolean) =>
    `${names[first ? 0 : 1]} have the greater standard deviation`;
  const level = `${names.join(" and ")} have equal standard deviations`;
  const right = equalSpread ? level : more(wide);
  const other = equalSpread
    ? more(r(0, 1) === 1)
    : r(0, 1)
      ? level
      : more(!wide);
  const mw = `The mean is $${sum(a)} \\div ${n} = ${mean(a)}$ for ${names[0]} and $${sum(b)} \\div ${n} = ${mean(b)}$ for ${names[1]}.`;
  const far = (v: number[]) =>
    sorted(v.map((x) => Math.abs(x - mean(v)))).join(", ");
  const sw = `The distances from the mean are ${far(a)} for ${names[0]} and ${far(b)} for ${names[1]}. ${equalSpread ? "They are the same, so the standard deviations are equal." : `Those of ${names[wide ? 0 : 1]} are larger as a whole: the standard deviations are about ${deviation(a).toFixed(1)} and ${deviation(b).toFixed(1)}.`}`;
  return choiceTask(r, {
    prompt: `The four test scores of ${names[0]} are ${a.join(", ")}. The four test scores of ${names[1]} are ${b.join(", ")}. Which statement is true?`,
    correct: say(equalMean, right),
    keep: true,
    wrong: [
      { label: say(!equalMean, right), feedback: mw },
      { label: say(equalMean, other), feedback: sw },
      { label: say(!equalMean, other), feedback: `${mw} ${sw}` },
    ],
    hint: `Find both means first. For ${names[0]}, add ${a.join(", ")} and divide by ${n}. Then see how far each score lies from its own mean.`,
    explanation: [
      mw,
      "The standard deviation is the square root of the mean of the squared distances from the mean. So larger distances give a larger one.",
      sw,
    ],
  });
}

const TABLES = [
  {
    one: "desk",
    rows: ["Wood", "Metal"],
    cols: ["Brown", "Gray", "White"],
    say: (c: string) => `is ${c.toLowerCase()}`,
    row: (c: string) => `is made of ${c.toLowerCase()}`,
    set: "desks in a store room",
  },
  {
    one: "student",
    rows: ["Grade 9", "Grade 10"],
    cols: ["Bus", "Car", "Walk"],
    say: (c: string) =>
      ({ Bus: "comes by bus", Car: "comes by car", Walk: "walks to school" })[
        c
      ]!,
    row: (c: string) => `is in ${c.toLowerCase()}`,
    set: "students at a school",
  },
  {
    one: "shirt",
    rows: ["Cotton", "Wool"],
    cols: ["Small", "Medium", "Large"],
    say: (c: string) => `is ${c.toLowerCase()}`,
    row: (c: string) => `is made of ${c.toLowerCase()}`,
    set: "shirts on a rack",
  },
  {
    one: "tile",
    rows: ["Square", "Round"],
    cols: ["Red", "Blue", "Green"],
    say: (c: string) => `is ${c.toLowerCase()}`,
    row: (c: string) => `is ${c.toLowerCase()}`,
    set: "tiles in a box",
  },
] as const;
function tableMargin(r: Random) {
  const t = pick(r, TABLES);
  const cells = t.rows.map(() => t.cols.map(() => r(2, 24)));
  const total = sum(cells.flat());
  const totals = r(0, 2) > 0;
  const byRow = r(0, 2) === 0;
  const i = byRow ? r(0, 1) : r(0, 2);
  const part = byRow ? sum([...cells[i]!]) : sum(cells.map((row) => row[i]!));
  const name = byRow ? t.rows[i]! : t.cols[i]!;
  const label = (p: number, q: number) => `$${ratio(p, q)}$`;
  need(part !== total - part && total <= 100);
  need(total / gcd(part, total) > 2);
  const inner = byRow ? cells[i]![0]! : cells[0]![i]!;
  const other = byRow ? sum(cells.map((row) => row[0]!)) : sum([...cells[0]!]);
  const wrong: Wrong[] = [
    {
      label: label(part, total - part),
      feedback: `This compares ${part} with the other ${total - part}. A probability compares with all ${total}.`,
    },
    {
      label: label(inner, total),
      feedback: `This uses one cell, ${inner}. Every ${t.one} of this kind counts, in all its cells.`,
    },
    {
      label: label(inner, part),
      feedback: `The ${t.one} is chosen from all ${total}, not only from the ${part}.`,
    },
    {
      label: label(inner, other),
      feedback: `The ${t.one} is chosen from all ${total}, not only from the ${other}.`,
    },
    {
      label: label(total - part, total),
      feedback: `This is the probability that it is not of this kind.`,
    },
    {
      label: label(1, byRow ? 2 : 3),
      feedback: `The kinds do not have equal numbers. Use the counts in the table.`,
    },
  ];
  const parts = byRow ? cells[i]! : cells.map((row) => row[i]!);
  const typed = r(0, 1) === 1;
  const g = gcd(part, total);
  const s = choiceTask(r, {
    prompt: `The table shows the ${t.set}. One ${t.one} is chosen at random. What is the probability that it ${byRow ? t.row(name) : t.say(name)}?`,
    correct: label(part, total),
    wrong,
    hint: `Any ${t.one} in the table can be chosen. How many are there in all, and how many are counted under “${name}”?${totals ? "" : ` One of those counts is ${parts[0]}.`}`,
    explanation: [
      totals
        ? `The total for “${name}” is ${part}, and the total for the whole table is ${total}.`
        : `Add the counts for “${name}”: $${parts.join(" + ")} = ${part}$. Add all the counts: ${total}.`,
      `Each ${t.one} is equally likely. So the probability is $\\frac{${part}}{${total}}$${gcd(part, total) > 1 ? `, which is $${ratio(part, total)}$` : ""}.`,
    ],
    figure: picture(
      table({
        columns: [...t.cols, ...(totals ? ["Total"] : [])],
        rows: [
          ...cells.map((row, k) => ({
            label: t.rows[k]!,
            cells: [...row, ...(totals ? [sum([...row])] : [])],
          })),
          ...(totals
            ? [
                {
                  label: "Total",
                  cells: [
                    ...t.cols.map((_, k) => sum(cells.map((row) => row[k]!))),
                    total,
                  ],
                },
              ]
            : []),
        ],
      }).scene({ width: 360 }),
    ),
  });
  if (!typed) return s;
  const { choiceFeedback: _choices, ...rest } = s;
  return {
    ...rest,
    response: {
      kind: "fraction" as const,
      label: "Probability (fraction or decimal)",
    },
    answer: `${part / g}/${total / g}`,
  };
}

export const summaryTasks: Record<string, TestGapEntry> = {
  "measure-meaning-choice": {
    since: 2,
    tasks: ["two-summaries-list"],
    capabilities: ["single-choice-v1"],
    build: (r) => drawn(r, listStatement),
  },
  "stem-leaf-read": {
    since: 2,
    tasks: ["two-summaries-stem-leaf", "extremes-stem-leaf"],
    capabilities: ["single-choice-v1"],
    build: (r, task) =>
      drawn(
        r,
        task === "extremes-stem-leaf" ? extremesStatement : stemLeafStatement,
      ),
  },
  "standard-deviation-compare": {
    since: 3,
    tasks: ["spread-of-dots", "most-spread-list", "means-and-spread"],
    capabilities: ["single-choice-v1"],
    build: (r, task) =>
      drawn(
        r,
        task === "spread-of-dots"
          ? spreadOfDots
          : task === "most-spread-list"
            ? mostSpread
            : meansAndSpread,
      ),
  },
  "simple-probability": {
    since: 3,
    tasks: ["two-way-table-total"],
    capabilities: ["single-choice-v1"],
    build: (r) => drawn(r, tableMargin),
  },
};
