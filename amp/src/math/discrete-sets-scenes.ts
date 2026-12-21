import {
  act,
  lessonStep as cue,
  numberLine,
  table,
  tree,
  venn,
} from "./scene/author";
import type { Step } from "./scene/timeline";
import type { Table } from "./scene/spec";

// Lesson scenes are separate from the public drawing. Each cue names a part
// of the same diagram, so quantities stay in place as the reasoning unfolds.
const { appear, highlight, fill } = act;
const row = (label: string | number, ...cells: (string | number)[]) => ({
  label: String(label),
  cells,
});
const grid = (title: string, spec: Omit<Table, "type">, ...steps: Step[]) =>
  table(spec).id("t").scene({ title, steps, maxHeight: 440 });
const column = (rows: Table["rows"], j: number) =>
  rows.map((_, i) => appear(`t.cell.${i}.${j}`));
const ring = (i: number, j: number) => appear(`t.mark.${i}.${j}`);
const band = (i: number) => appear(`t.band.row.${i}`);
const sum = (xs: number[]) => xs.reduce((n, x) => n + x, 0);
const list = (xs: number[]) => xs.join(", ");
const mark = (test: boolean) => (test ? "Yes" : "No");
const paint = (name: "a" | "b" | "ab" | "none") =>
  fill(`v.region.${name}`, "gold-fill");

export function subset(a: number[], b: number[], trim: boolean) {
  const both = a.filter((x) => b.includes(x)),
    left = a.filter((x) => !b.includes(x)),
    right = b.filter((x) => !a.includes(x));
  return venn("A", "B")
    .id("v")
    .totals(a.length, b.length)
    .regions({ a: left.length, ab: both.length, b: right.length })
    .scene({
      title: "Match equal members and count each region",
      steps: [
        cue(
          `The shared numbers are ${list(both)}. Count each of them once in the middle.`,
          appear("v.count.ab"),
          fill("v.region.ab", "accent-fill"),
        ),
        cue(
          `Only $B$ contains ${list(right)}.`,
          appear("v.count.b"),
          ...(trim ? [paint("b")] : []),
        ),
        cue(
          trim
            ? `Every member of $A$ has a match. Remove the extras from $B$. The number to remove is $${b.length}-${both.length}=${right.length}$.`
            : `The single member on the left is ${left[0]}. It belongs to $A$ and is absent from $B$, so $A$ is not a subset of $B$.`,
          appear("v.count.a"),
          ...(trim ? [highlight("v.count.b")] : [paint("a")]),
        ),
      ],
    });
}

export function requiredSubset(n: number, label: number) {
  const other = label === 1 ? 2 : 1;
  return grid(
    "Each free decision doubles the number of subsets",
    {
      corner: "Stage",
      columns: ["Choices", "Subsets"],
      rows: [
        row("Start", 0, 1),
        row("First", 1, 2),
        row("Second", 2, 4),
        row("Final", n - 1, 2 ** (n - 1)),
      ],
      highlight: { rows: [3] },
    },
    cue(
      `Start with just ${label}. It must be included, so there is only one starting subset.`,
      appear("t.cell.0"),
    ),
    cue(
      `For ${other}, keep the starting subset and make a copy with ${other} added. That gives two subsets.`,
      appear("t.cell.1"),
    ),
    cue(
      "For the next free choice, make a copy of each existing subset again. Each copy contains the new member.",
      appear("t.cell.2"),
    ),
    cue(
      `The ${n}-member set has $${n}-1=${n - 1}$ free choices. Doubling that many times gives $2^{${n - 1}}=${2 ** (n - 1)}$ subsets.`,
      appear("t.cell.3"),
      band(3),
    ),
  );
}

export function missingSubset(a: number[], pairs: number[][], k: number) {
  return grid(
    "Omit one member at a time to find every pair",
    {
      corner: "Omit",
      columns: ["Pair", "Listed?"],
      rows: a.map((x, i) => row(x, list(pairs[i]!), mark(i !== k))),
      highlight: { rows: [k] },
    },
    cue(
      `Each two-member subset leaves out exactly one of ${list(a)}. Use one row per omitted number.`,
      highlight("t.corner"),
    ),
    cue(
      "Read each row across. The two numbers left over form a pair. This lists each possible pair once.",
      appear("t.cell", true),
    ),
    cue(
      `Only the pair ${list(pairs[k]!)} is missing from the learner’s list. Enter ${pairs[k]!.join("")}.`,
      band(k),
    ),
  );
}

export function repair(y: number[], i: number, ans: number, del: boolean) {
  const outputs = [...y].sort((a, b) => a - b),
    j = outputs.indexOf(ans);
  const rows = y.map((v, k) =>
    row(
      k + 1,
      ...outputs.map((w) =>
        k === i && w === ans ? (del ? "1" : "0") : String(+(v === w)),
      ),
    ),
  );
  return grid(
    "One row per input and one column per output",
    {
      corner: "In",
      columns: outputs.map(String),
      rows,
      highlight: { rows: [i], columns: [j], cells: [[i, j]] },
    },
    cue(
      `A 1 marks a listed pair. Look across input ${i + 1}. It has ${del ? "two marks" : "no mark"}.`,
      band(i),
    ),
    cue(
      `Look down each output column. The column for ${ans} also has ${del ? "two marks" : "no mark"}.`,
      appear(`t.band.column.${j}`),
    ),
    cue(
      `${del ? "Remove" : "Add"} the pair $(${i + 1},${ans})$ where the two meet. That change would leave one mark in every row and column. The output is ${ans}.`,
      ring(i, j),
    ),
  );
}

export function inverse(x: number[], y: number[], to: number) {
  const pairs = x.map((v, i) => [v, y[i]!] as const).sort(([a], [b]) => a - b);
  const hits = pairs.flatMap(([, w], i) => (w === to ? [i] : []));
  const out = hits.map((i) => pairs[i]![0]);
  const rows = pairs.map(([v, w]) => row(`${v}→${w}`, w, v));
  return grid(
    "Switch input and output to reverse each arrow",
    {
      corner: "Original",
      columns: ["Input", "Output"],
      rows,
      highlight: { rows: hits },
    },
    cue(
      "The old output becomes the new input. Copy the number at the tip of each arrow.",
      ...column(rows, 0),
    ),
    cue(
      `The old input becomes the new output. Read back along each arrow that ends at ${to}.`,
      ...column(rows, 1),
      ...hits.map(band),
    ),
    cue(
      out.length === 1
        ? `Only one arrow ends at ${to}. The reversed relation sends ${to} to ${out[0]}.`
        : `Two arrows end at ${to}. Add the new outputs to get $${out.join("+")}=${sum(out)}$.`,
      ...hits.map((i) => highlight(`t.cell.${i}.1`)),
    ),
  );
}

export function remainders(
  members: number[],
  step: number,
  anchor: number,
  n: number,
  last: boolean,
) {
  const end = members.at(-1)!;
  const line = numberLine({
    min: members[0]!,
    max: end,
    // Ticks start at multiples of their spacing. A nonzero remainder
    // shifts every member away from a multiple of the divisor.
    step: 1,
    labels: members,
  }).id("line");
  members.forEach((m, i) => {
    line.mark(m, { label: false, color: m === anchor ? "warm" : "accent" });
    if (i) line.hop(m - step, step, { label: false, landing: "none" });
  });
  return line.scene({
    title: `Numbers that leave remainder ${members[0]} when divided by ${step}`,
    steps: [
      cue(
        `Dividing ${anchor} by ${step} leaves ${members[0]}. Start the group at that remainder.`,
        highlight(`line.mark.${members.indexOf(anchor)}`),
        highlight("line.mark.0"),
      ),
      cue(
        `Every hop adds ${step}. Adding one more whole group of ${step} leaves the remainder unchanged.`,
        appear("line.hop", true),
      ),
      cue(
        `The next hop would land at ${end + step}, past the limit of ${n}. ${last ? `The largest member is ${end}.` : `Counting both endpoints gives ${members.length} members.`}`,
        highlight(last ? `line.mark.${members.length - 1}` : "line.mark"),
      ),
    ],
  });
}

export function partition(
  groups: number[][],
  start: number,
  member: number,
  overlap: boolean,
) {
  const rows = Array.from({ length: 8 }, (_, i) => {
    const marks = groups.map((g) => Number(g.includes(i + start)));
    return row(i + start, ...marks, sum(marks));
  });
  return grid(
    "Count the groups containing each integer",
    {
      corner: "Value",
      columns: ["G1", "G2", "G3", "Total"],
      rows,
      highlight: { rows: [member - start] },
    },
    cue(
      "Read the groups in the order given. Each 1 means the number on the left belongs to that group.",
      highlight("t.column.0"),
      highlight("t.column.1"),
      highlight("t.column.2"),
    ),
    cue(
      "Add across each row. In a partition, every number belongs to exactly one group.",
      ...column(rows, 3),
    ),
    cue(
      `Only ${member} has a total of ${overlap ? "2, so it appears twice" : "0, so it is missing"}.`,
      band(member - start),
    ),
  );
}

export function membership(
  all: number[],
  a: number[],
  b: number[],
  keep: number[],
  variant: number,
) {
  const groups = ["Both", "A only", "B only", "Neither"].map((label, i) => {
    const values = all.filter(
      (x) => Number(!a.includes(x)) * 2 + Number(!b.includes(x)) === i,
    );
    return { label, values, selected: values.some((x) => keep.includes(x)) };
  });
  const rows = groups.map((g) => row(g.label, list(g.values), sum(g.values)));
  const hits = groups.flatMap((g, i) => (g.selected ? [i] : []));
  return grid(
    "Sort the numbers into disjoint regions",
    {
      corner: "Region",
      columns: ["Members", "Sum"],
      rows,
      highlight: { rows: hits },
    },
    cue(
      `Check every number from ${all[0]} through ${all.at(-1)} against both lists. Each number has just one row.`,
      ...column(rows, 0),
    ),
    cue(
      [
        "The intersection keeps only the row for members in both sets.",
        "The union keeps every row except the one outside both sets. Shared members occur only once.",
        "The difference keeps members of $A$ after removing those also in $B$.",
        "The complement of the union keeps only numbers outside both sets.",
      ][variant]!,
      ...hits.map(band),
    ),
    cue(
      `Add the numbers in the selected ${hits.length === 1 ? "row" : "rows"}. ${keep.length === 1 ? `The only member is ${keep[0]}, so that is the sum.` : `The sum is $${keep.join("+")}=${sum(keep)}$.`}`,
      ...column(rows, 1),
      ...hits.map((i) => highlight(`t.cell.${i}.1`)),
    ),
  );
}

export function orderedPairs(
  a: number[],
  b: number[],
  cap: number,
  limited: boolean,
  counts: number[],
) {
  const rows = b.map((y) =>
    row(y, ...a.map((x) => ((limited ? x + y <= cap : x < y) ? "1" : "0"))),
  );
  rows.push(row("Count", ...counts));
  return grid(
    "Columns give the first entry, rows give the second",
    {
      columns: a.map(String),
      corner: "2nd",
      rows,
      highlight: { rows: [b.length], columns: [0] },
    },
    cue(
      `Read down the column for ${a[0]}. A 1 marks a second entry ${limited ? `that keeps the sum at most ${cap}` : `larger than ${a[0]}`}.`,
      appear("t.band.column.0"),
    ),
    cue(
      `This column gives ${counts[0]} pairs. Count the ones in each column the same way.`,
      band(b.length),
      appear(`t.cell.${b.length}`, true),
    ),
    cue(
      `Every pair has just one first entry. Add the column counts to get $${counts.join("+")}=${sum(counts)}$ pairs.`,
      highlight(`t.cell.${b.length}`),
    ),
  );
}

function clubs(a: number, ab: number, b: number, none: number) {
  return venn("Art", "Band", { universe: `${a + ab + b + none} students` })
    .id("v")
    .totals(a + ab, b + ab)
    .regions({ a, ab, b, none });
}

export function regions(
  a: number,
  both: number,
  b: number,
  neither: number,
  outside: boolean,
) {
  const union = a + both + b,
    n = union + neither;
  return clubs(a, both, b, neither).scene({
    title: "Separate the shared students from the two single groups",
    steps: outside
      ? [
          cue(
            `The same ${both} students belong to both groups. Count them just once.`,
            highlight("v.count.ab"),
            paint("ab"),
          ),
          cue(
            `Subtract the overlap from each total. Art alone has ${a} and band alone has ${b}. These three regions contain $${a}+${both}+${b}=${union}$ students.`,
            appear("v.count.a"),
            appear("v.count.b"),
            fill("v.region.a", "accent-fill"),
            fill("v.region.b", "warm-fill"),
          ),
          cue(
            `Subtract that union from all ${n} students. Outside both circles there are $${n}-${union}=${neither}$.`,
            appear("v.count.none"),
            highlight("v.count.none"),
            fill("v.region.none", "accent-fill"),
          ),
        ]
      : [
          cue(
            `The ${neither} outside both circles leave $${n}-${neither}=${union}$ students inside at least one circle.`,
            highlight("v.count.none"),
          ),
          cue(
            `The circle totals add to $${a + both}+${b + both}=${union + both}$. Only students in the middle were counted twice.`,
            highlight("v.set.0"),
            highlight("v.set.1"),
            paint("ab"),
          ),
          cue(
            `The extra count is $${union + both}-${union}=${both}$ students in both groups. Subtract it from each circle total to fill the two outer parts.`,
            appear("v.count.ab"),
            appear("v.count.a"),
            appear("v.count.b"),
            highlight("v.count.ab"),
          ),
        ],
  });
}

export function bound(
  n: number,
  art: number,
  bandSize: number,
  k: number,
  max: boolean,
) {
  const a = art - k,
    b = bandSize - k,
    none = n - a - b - k;
  return clubs(a, k, b, none).scene({
    title: `One arrangement with the ${max ? "greatest" : "least"} possible overlap`,
    note: "The numbers in the regions give the counts. Areas are schematic.",
    steps: [
      cue(
        max
          ? `A shared student belongs to both groups. The overlap cannot exceed either total, ${art} or ${bandSize}.`
          : `There are only $${n}-${art}=${n - art}$ places outside art for the ${bandSize} band members.`,
        highlight("v.set.0.total"),
        highlight("v.set.1.total"),
      ),
      cue(
        max
          ? `Include every member of the smaller group in both. This gives ${k} shared students.`
          : k === 0
            ? "All band members fit outside art, so the groups can share zero students."
            : `The band needs $${bandSize}-${n - art}=${k}$ places inside art. Put exactly that many in both.`,
        paint("ab"),
        appear("v.count.ab"),
      ),
      cue(
        `Fill the rest from the totals. Check $${a}+${k}+${b}+${none}=${n}$. This arrangement reaches the ${max ? "maximum" : "minimum"} of ${k}.`,
        appear("v.count.a"),
        appear("v.count.b"),
        appear("v.count.none"),
        highlight("v.count.ab"),
      ),
    ],
  });
}

export function counterexamples(
  a: number,
  ab: number,
  b: number,
  none: number,
  intersection: boolean,
) {
  return clubs(a, ab, b, none).scene({
    title: "Find the regions where the two claims disagree",
    steps: [
      cue(
        `For the ${ab} in both groups, both tests fail. For the ${none} in neither group, both tests pass.`,
        highlight("v.count.ab"),
        highlight("v.count.none"),
      ),
      cue(
        intersection
          ? "Students in art alone are outside the intersection, yet they belong to art."
          : "Students in art alone miss band, yet they belong to the union.",
        paint("a"),
        highlight("v.count.a"),
      ),
      cue(
        intersection
          ? "Students in band alone are outside the intersection, yet they belong to band."
          : "Students in band alone miss art, yet they belong to the union.",
        paint("b"),
        highlight("v.count.b"),
      ),
      cue(
        `Only the two shaded regions disagree with the claim. They give $${a}+${b}=${a + b}$ counterexamples.`,
        highlight("v.count.a"),
        highlight("v.count.b"),
      ),
    ],
  });
}

export function differences(d: number, a: number, b: number, chain: boolean) {
  const result = chain ? a + b : -a;
  const rows = [row("x − y", d * a, a)];
  if (chain) rows.push(row("y − z", d * b, b));
  rows.push(row(chain ? "x − z" : "y − x", d * result, result));
  const end = rows.length - 1;
  return grid(
    "Every difference is an integer multiple of the same divisor",
    {
      corner: "Difference",
      columns: ["Value", "Multiplier"],
      rows,
      highlight: { rows: [end] },
    },
    cue(
      `Each value equals ${d} times the number on the right. The first one is $${d}\\times ${a}=${d * a}$.`,
      highlight("t.cell.0"),
    ),
    cue(
      chain
        ? `Add the differences. The two terms in $y$ cancel. This gives $x-z=${d * a}+${d * b}=${d * result}$.`
        : `Changing the order changes the sign. Thus $y-x=-${d * a}$.`,
      band(end),
      appear(`t.cell.${end}.0`),
    ),
    cue(
      chain
        ? `Keep ${d} as the common factor. Its multiplier is $k=${a}+${b}=${result}$.`
        : `Keep ${d} positive. Its multiplier changes sign, so $k=-${a}$.`,
      appear(`t.cell.${end}.1`),
      highlight(`t.cell.${end}.1`),
    ),
  );
}

export function cardsEvent(
  cards: number[],
  m: number,
  k: number,
  union: boolean,
  matches: number[],
) {
  const show = (xs: number[]) => xs.join(",") || "None";
  const rows = [true, false].map((divisible) => {
    const group = cards.filter((x) => (x % m === 0) === divisible);
    return row(
      divisible ? "Yes" : "No",
      show(group.filter((x) => x <= k)),
      show(group.filter((x) => x > k)),
    );
  });
  const cells: [number, number][] = union
    ? [
        [0, 0],
        [0, 1],
        [1, 1],
      ]
    : [[1, 0]];
  return grid(
    `Separate multiples of ${m} and compare each card with the cutoff`,
    {
      corner: "Multiple?",
      columns: [`≤${k}`, `>${k}`],
      rows,
      highlight: { cells },
    },
    cue(
      `The top row has all multiples of ${m}. The bottom row holds the other cards. The left column includes ${k}.`,
      highlight("t.row.0.label"),
      highlight("t.row.1.label"),
    ),
    cue(
      union
        ? `Keep the top row and the right column. Their shared cell counts once.`
        : `Keep the cell in the bottom row for numbers at most ${k}. Both conditions must hold.`,
      appear("t.mark"),
    ),
    cue(
      `Read the selected cards in increasing order. The event contains ${list(matches)}. Enter ${matches.join("")}.`,
      ...cells.map(([i, j]) => highlight(`t.cell.${i}.${j}`)),
    ),
  );
}

export function branches(
  a: number,
  b: number,
  c: number,
  d: number,
  outfit: boolean,
) {
  const first = outfit ? "Striped" : "Morning",
    second = outfit ? "Plain" : "Evening";
  const rows = [row(first, a, b, a * b), row(second, c, d, c * d)];
  return grid(
    "Multiply within a group and add across groups",
    {
      corner: "Group",
      columns: [
        outfit ? "Shirts" : "Buses",
        outfit ? "Hats" : "Trains",
        "Pairs",
      ],
      rows,
      highlight: { rows: [0, 1] },
    },
    cue(
      outfit
        ? `Each of ${a} striped shirts can go with any of ${b} striped hats. That makes $${a}\\times ${b}=${a * b}$ pairs.`
        : `Each of ${a} morning buses offers ${b} train connections. That makes $${a}\\times ${b}=${a * b}$ trips.`,
      band(0),
      appear("t.cell.0.2"),
    ),
    cue(
      `The ${second.toLowerCase()} choices give a separate group of $${c}\\times ${d}=${c * d}$ pairs.`,
      band(1),
      appear("t.cell.1.2"),
    ),
    cue(
      `No pair belongs to both groups. Add $${a * b}+${c * d}=${a * b + c * d}$ pairs.`,
      highlight("t.cell.0.2"),
      highlight("t.cell.1.2"),
    ),
  );
}

export function digits(a: number, b: number, either: boolean, answer: number) {
  const paths = either ? ["0.0", "0.1", "1.0"] : ["0.0"];
  const children = [
    { label: `≥ ${b}`, p: `${10 - b}/10` },
    { label: `< ${b}`, p: `${b}/10` },
  ];
  return tree([
    { label: `< ${a}`, p: `${a}/10`, children },
    { label: `≥ ${a}`, p: `${10 - a}/10`, children },
  ])
    .id("digits")
    .products("shown")
    .scene({
      title: "First digit, second digit and the probability of each path",
      steps: [
        cue(
          `The top branch starts with a digit below ${a}. It has ${a} of the ten possible first digits.`,
          highlight("digits.p1.0"),
          highlight("digits.node1.0"),
        ),
        cue(
          `On either branch, the next digit has $10-${b}=${10 - b}$ choices at least ${b}. The second draw is independent.`,
          appear("digits.b2"),
          appear("digits.node2"),
          appear("digits.p2"),
        ),
        cue(
          `Multiply along each path. The top path passes both tests and contains $${a}\\times ${10 - b}=${a * (10 - b)}$ of the 100 possible pairs.`,
          appear("digits.leaf", true),
          highlight("digits.leaf.0.0"),
        ),
        cue(
          either
            ? `Keep the first three paths. Only the last fails both tests. The chance is $${a * (10 - b)}+${a * b}+${(10 - a) * (10 - b)}=${answer}$ out of 100, or ${answer} percent.`
            : `Only the top path passes both tests. Its probability is ${answer} out of 100, or ${answer} percent.`,
          ...paths.flatMap((p) => [
            highlight(`digits.b2.${p}`),
            highlight(`digits.leaf.${p}`),
          ]),
        ),
      ],
    });
}

export function ranking(
  factors: number[],
  ordered: number,
  orders: number,
  team: boolean,
) {
  const k = factors.length;
  let count = 1;
  const rows = factors.map((choices, i) =>
    row(i + 1, choices, (count *= choices)),
  );
  return grid(
    "Fill one place at a time without repeating a person",
    {
      corner: "Pick",
      columns: ["Choices", "Orders"],
      rows,
      highlight: { rows: [k - 1] },
    },
    cue(
      `Start with ${factors[0]} finalists. Each pick removes one person, so there is one fewer choice on the next row.`,
      ...column(rows, 0),
    ),
    cue(
      `Multiply the choices as you go. After ${k} picks there are $${factors.join("\\times ")}=${ordered}$ orders.`,
      ...column(rows, 1),
      band(k - 1),
    ),
    cue(
      team
        ? `The same team appears in $${k}!=${orders}$ orders. Divide $${ordered}\\div ${orders}=${ordered / orders}$ to count teams.`
        : `Swapping any two people changes their places. Each of the ${ordered} orders is a different result.`,
      highlight(`t.cell.${k - 1}.1`),
    ),
  );
}

export function classify(
  lists: { label: number; inputs: number[]; outputs: number[] }[],
  lo: number,
  hi: number,
) {
  const tallies = (xs: number[], start: number) =>
    [start, start + 1, start + 2]
      .map((x) => xs.filter((v) => v === x).length)
      .join(", ");
  const rows = lists.map(({ label, inputs, outputs }) =>
    row(`[${label}]`, tallies(inputs, lo), tallies(outputs, hi)),
  );
  return grid(
    "Count uses of each input and output in increasing order",
    {
      corner: "List",
      columns: ["Inputs", "Outputs"],
      rows,
      highlight: {
        cells: [
          [0, 0],
          [1, 1],
        ],
        rows: [2],
      },
    },
    cue(
      `Read the input counts from ${lo} through ${lo + 2}. List [${lists[0]!.label}] misses an input, so it fails the function rule.`,
      ...column(rows, 0),
      ring(0, 0),
    ),
    cue(
      `Read the output counts from ${hi} through ${hi + 2}. List [${lists[1]!.label}] uses an output twice, so its function is not a bijection.`,
      ...column(rows, 1),
      ring(1, 1),
    ),
    cue(
      `List [${lists[2]!.label}] uses every input and every output once. That makes a bijection. Enter ${lists.map((l) => l.label).join("")}.`,
      band(2),
    ),
  );
}

export function proof(
  intersection: boolean,
  labels: number[],
  formulas: string[],
  answer: number,
) {
  const left = Number(intersection),
    right = 1 - left;
  const rows = [true, false].flatMap((p) =>
    [true, false].map((q) =>
      row(
        `${mark(p)},${mark(q)}`,
        mark(!(intersection ? p && q : p || q)),
        mark(intersection ? !p || !q : !p && !q),
      ),
    ),
  );
  return grid(
    "Compare the two membership tests in every possible case",
    {
      corner: "A,B",
      columns: [`[${labels[left]}]`, `[${labels[2 + right]}]`],
      rows,
      highlight: { rows: [1, 2] },
    },
    cue(
      `The row labels say whether $x$ belongs to $A$ and $B$, in that order. Card [${labels[left]}] tests ${formulas[left]}.`,
      ...column(rows, 0),
    ),
    cue(
      `Card [${labels[2 + right]}] tests ${formulas[2 + right]}. When exactly one membership holds, both cards say ${intersection ? "yes" : "no"}.`,
      ...column(rows, 1),
      band(1),
      band(2),
    ),
    cue(
      `Every row agrees. Translating the second test gives card [${labels[4 + right]}], ${formulas[4 + right]}. The sets agree for every $x$. Enter ${answer}.`,
      highlight("t.column.0"),
      highlight("t.column.1"),
    ),
  );
}

export function twoDraws(
  draws: { a: number; b: number; label: number }[],
  first: number,
  second: number,
  neither: boolean,
  answer: number,
) {
  const rows = draws.map(({ a, b, label }) => row(`[${label}]`, a, b));
  const hits = draws.flatMap(({ a, b }, i) =>
    (a === first || b === second) !== neither ? [i] : [],
  );
  const one = draws.flatMap(({ a }, i) => (a === first ? [i] : []));
  const two = draws.flatMap(({ b }, i) => (b === second ? [i] : []));
  return grid(
    "Check each draw in its own column",
    {
      corner: "Row",
      columns: ["First", "Second"],
      rows,
      highlight: {
        rows: hits,
        cells: [
          ...one.map((i) => [i, 0] as [number, number]),
          ...two.map((i) => [i, 1] as [number, number]),
        ],
      },
    },
    cue(
      `Mark each row that starts with ${first}. The second draw can be either remaining card.`,
      ...one.map((i) => ring(i, 0)),
    ),
    cue(
      `Mark each row ending in ${second}. ${first === second ? "No row can use the same card twice." : "One row passes both tests. Count that row only once when forming the union."}`,
      ...two.map((i) => ring(i, 1)),
    ),
    cue(
      `Keep rows with ${neither ? "no marks" : "at least one mark"}. Read the selected row labels from top to bottom. Enter ${answer}.`,
      ...hits.map(band),
    ),
  );
}
