import { count } from "./agreement";
import { chainFamily, dispatch, pick } from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { cardSurface, need, type Card } from "./curriculum-gap-kit";
import { shuffle } from "./distribution-practice";
import { lineTable, scene } from "./scene/author";
import type { Element, Scene } from "./scene/spec";
import { defineAxis, type Random } from "./variation/axes";

/**
 * Choose the graph that shows a data set: one symbol or one gridline for
 * each thing in grade 2 (2.MD.D.10), a scale in grade 3 (3.MD.B.3).
 */
const base = {
  version: 1,
  requiredResponseCapability: "figure-choice-v1" as const,
  requiredFigureCapability: "scenes-v1" as const,
};
export const graphFromTableTemplates: readonly TemplateMetadata[] = [
  {
    ...base,
    id: "graph-from-table",
    title: "Choose the graph that shows a table",
    skillId: "picture-bar-graphs",
    gradeBand: "K–2",
    description:
      "Match a table of up to four groups to its picture graph or bar graph, where each symbol or gridline stands for 1.",
  },
  {
    ...base,
    id: "scaled-graph-from-table",
    title: "Choose the scaled graph that shows the data",
    skillId: "scaled-graphs",
    gradeBand: "3–5",
    difficultyOffset: 0.1,
    description:
      "Match a table, or a picture graph with a key, to the picture graph or bar graph that shows the same data on a scale of 2, 4, 5 or 10, including half symbols.",
  },
];

const topics = [
  {
    head: "Pet",
    unit: "students",
    say: "the favorite pet of some students",
    labels: ["Cat", "Dog", "Fish", "Bird", "Rabbit"],
  },
  {
    head: "Fruit",
    unit: "students",
    say: "the favorite fruit of some students",
    labels: ["Apple", "Banana", "Grape", "Pear", "Plum"],
  },
  {
    head: "Day",
    unit: "books",
    say: "how many books a class read each day",
    labels: ["Mon", "Tue", "Wed", "Thu", "Fri"],
  },
  {
    head: "Tree",
    unit: "trees",
    say: "how many trees of each kind grow in a park",
    labels: ["Oak", "Pine", "Maple", "Birch", "Elm"],
  },
  {
    head: "Color",
    unit: "cars",
    say: "how many cars of each color are in a parking lot",
    labels: ["Red", "Blue", "White", "Black", "Green"],
  },
] as const;

type Row = { label: string; value: number };
type Kind = "bar" | "picture";
const CARD = { width: 280, maxHeight: 220 } as const;

const list = (parts: string[]) =>
  `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
function symbols(value: number, key: number) {
  const whole = Math.floor(value / key);
  const half = value % key !== 0;
  if (!half) return count(whole, "symbol");
  return whole ? `${whole} and a half symbols` : "half a symbol";
}
function graphOf(
  kind: Kind,
  rows: readonly Row[],
  key: number,
  unit: string,
  max: number,
): { element: Element; description: string } {
  if (kind === "bar")
    return {
      element: {
        type: "barChart",
        bars: rows.map((r) => ({ label: r.label, value: r.value })),
        max,
        step: key,
        unit,
      },
      description: `A bar graph with bars at ${list(rows.map((r) => `${r.value} for ${r.label}`))}.`,
    };
  return {
    element: {
      type: "pictureGraph",
      rows: rows.map((r) => ({ label: r.label, count: r.value })),
      key,
      unit,
    },
    description: `A picture graph where each symbol stands for ${key}, with ${list(rows.map((r) => `${symbols(r.value, key)} for ${r.label}`))}.`,
  };
}

const oneAxes = { kind: defineAxis("kind", ["picture", "bar"]) };
const scaledAxes = {
  kind: defineAxis("kind", ["picture", "bar"]),
  /** What shows the data first. A picture graph is redrawn as a bar graph. */
  source: defineAxis("source", ["table", "picture-graph"], {
    weights: [3, 1],
  }),
};

function build<A extends typeof oneAxes | typeof scaledAxes>(
  template: TemplateMetadata,
  axes: A,
  scaled: boolean,
) {
  return chainFamily({
    template,
    axes,
    model: (r: Random, ax) => {
      const convert = "source" in ax && ax.source === "picture-graph";
      const kind: Kind = convert ? "bar" : (ax.kind as Kind);
      const key = scaled
        ? pick(r, kind === "picture" || convert ? [2, 4, 5, 10] : [2, 5, 10])
        : 1;
      const topic = pick(r, topics);
      const n = scaled ? 4 : r(3, 4);
      const chosen = shuffle(r, [...topic.labels]).slice(0, n);
      const labels = topic.labels.filter((l) => chosen.includes(l));
      // Half steps only where half a symbol is a whole number of things.
      const halves = scaled && key % 2 === 0;
      const values = labels.map(
        () =>
          r(1, scaled ? 6 : 9) * key + (halves && r(0, 2) === 0 ? key / 2 : 0),
      );
      need(new Set(values).size === n);
      if (halves) need(values.some((v) => v % key !== 0));
      const rows = labels.map((label, i) => ({ label, value: values[i]! }));

      // Two groups trade places.
      const i = r(0, n - 1);
      const j = (i + r(1, n - 1)) % n;
      const swapped = rows.map((row, at) => ({
        ...row,
        value: at === i ? values[j]! : at === j ? values[i]! : row.value,
      }));
      // One group is off by one symbol or gridline, or by the half.
      const k = halves ? values.findIndex((v) => v % key !== 0) : r(0, n - 1);
      const by = halves
        ? key / 2
        : (values[k]! > key && r(0, 1) ? -1 : 1) * key;
      const missed = rows.map((row, at) =>
        at === k ? { ...row, value: row.value + by } : row,
      );
      // A second kind of slip: another group off, or the key misread.
      const l = (k + r(1, n - 1)) % n;
      const step = values[l]! > key ? -key : key;
      const other = rows.map((row, at) =>
        at === l ? { ...row, value: row.value + step } : row,
      );
      return {
        convert,
        kind,
        key,
        topic,
        rows,
        swapped,
        i,
        j,
        missed,
        k,
        other,
        l,
      };
    },
    variant: (m) => `${m.convert ? "picture-to-" : ""}${m.kind}-${m.key}`,
    render: (m, _ax, r) => {
      const { rows, key, kind, topic } = m;
      const top =
        Math.max(
          ...[rows, m.swapped, m.missed, m.other].flat().map((x) => x.value),
        ) + key;
      const max = Math.ceil(top / key) * key;
      const wrongKey = key === 4 ? 2 : 4;
      const card = (data: readonly Row[], feedback?: string, k = key): Card => {
        const g = graphOf(kind, data, k, topic.unit, max);
        return {
          description: g.description,
          scene: scene(g.element).build(CARD),
          ...(feedback ? { feedback } : {}),
        };
      };
      const mark = kind === "bar" ? "bar" : "row";
      const slip = (data: readonly Row[], at: number) =>
        `The ${mark} for ${rows[at]!.label} shows ${data[at]!.value}, but the data say ${rows[at]!.value}.`;
      const [x, y] = [rows[m.i]!, rows[m.j]!];
      const wrong = [
        card(
          m.swapped,
          `The ${mark}s for ${x.label} and ${y.label} are switched. ${x.label} should show ${x.value}, not ${y.value}.`,
        ),
        card(m.missed, slip(m.missed, m.k)),
        scaled && kind === "picture" && key !== 5
          ? card(
              rows.map((row) => ({
                ...row,
                value: (row.value / key) * wrongKey,
              })),
              `The rows have the right number of symbols, but here each symbol stands for ${wrongKey}. Then ${rows[0]!.label} would be ${(rows[0]!.value / key) * wrongKey}, not ${rows[0]!.value}.`,
              wrongKey,
            )
          : card(m.other, slip(m.other, m.l)),
      ];
      const what = kind === "bar" ? "bar graph" : "picture graph";
      const table = lineTable(
        [
          [topic.head, topic.unit[0]!.toUpperCase() + topic.unit.slice(1)],
          ...rows.map((row) => [row.label, String(row.value)]),
        ],
        { header: "row" },
      );
      const start = rows[m.k]!;
      const given = graphOf("picture", rows, key, topic.unit, max);
      const figure: Scene = m.convert
        ? scene(given.element).build({ width: 340, maxHeight: 260 })
        : table.scene({ width: 300, maxHeight: 260 });
      const wholes = Math.floor(start.value / key);
      const reading =
        kind === "picture"
          ? `Each symbol stands for ${key}${key === 1 ? "" : `, so ${start.value} needs ${symbols(start.value, key)}`}.`
          : key === 1
            ? `Each gridline is 1 more, so a bar's top tells its number.`
            : start.value % key === 0
              ? `The gridlines go up by ${key}. A bar for ${start.value} stops on a gridline.`
              : `The gridlines go up by ${key}. A bar for ${start.value} stops halfway between ${wholes * key} and ${(wholes + 1) * key}.`;
      return cardSurface(r, {
        prompt: m.convert
          ? `The picture graph shows ${topic.say}. Each symbol stands for ${key} ${topic.unit}. Which bar graph shows the same data?`
          : `The table shows ${topic.say}. Which ${what} shows the same data?`,
        label: "Choose the graph",
        noun: "Graph",
        figure: { kind: "scene", scene: figure },
        correct: card(rows),
        wrong,
        hint: m.convert
          ? `Find how many ${start.label} stands for: count its symbols by ${key}s, with half a symbol for half of ${key}. Look for that bar, then check the other groups.`
          : `Start with one group: ${start.label} has ${start.value}. Look at the ${mark} for ${start.label} in each graph${key === 1 ? "" : `, and use the ${kind === "bar" ? "scale" : "key"}`}. Then check the other groups.`,
        explanation: (name) => [
          m.convert
            ? `Read the picture graph first. Each symbol stands for ${key}: ${list(rows.map((row) => `${row.label} is ${row.value}`))}.`
            : `The table gives a number for each group: ${list(rows.map((row) => `${row.label} has ${row.value}`))}.`,
          reading,
          `Every group must match. One wrong ${mark} makes the graph wrong.`,
          `${name} shows ${list(rows.map((row) => `${row.value} for ${row.label}`))}, so it shows the same data.`,
        ],
      });
    },
  });
}

export const graphFromTable = build(
  graphFromTableTemplates[0]!,
  oneAxes,
  false,
);
export const scaledGraphFromTable = build(
  graphFromTableTemplates[1]!,
  scaledAxes,
  true,
);
export const generateGraphFromTable = dispatch(graphFromTableTemplates, {
  "graph-from-table": (seed) => graphFromTable.generate(seed).problem,
  "scaled-graph-from-table": (seed) =>
    scaledGraphFromTable.generate(seed).problem,
});
