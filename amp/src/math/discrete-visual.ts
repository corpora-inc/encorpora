import { act, lessonStep as step, scene, table } from "./scene/author";
import type { Point, Element, Scene, FillRole, InkRole } from "./scene/spec";
import type { Step } from "./scene/timeline";

const total = (n: number[]) => n.reduce((a, b) => a + b, 0);
export const dot = (
  center: Point,
  r: number,
  fill: FillRole = "paper",
  stroke: InkRole = "accent",
  id?: string,
): Element => ({
  type: "circle",
  center,
  r,
  fill,
  stroke,
  width: 2.5,
  ...(id ? { id } : {}),
});
export const mark = (
  at: Point,
  text: string,
  color: InkRole = "ink",
  id?: string,
): Element => ({
  type: "text",
  at,
  text,
  color,
  bold: true,
  font: "sans",
  align: [0, 0],
  ...(id ? { id } : {}),
});
export const line = (
  from: Point,
  to: Point,
  id: string,
  stroke: InkRole = "axis",
  width = 2,
  dotted = false,
): Element => ({
  type: "segment",
  from,
  to,
  id,
  stroke,
  width,
  dash: dotted ? "dash" : "solid",
});
export const ring = (n: number, r = 100, center: Point = [0, 0]) =>
  Array.from({ length: n }, (_, i): Point => [
    center[0] + r * Math.sin((2 * Math.PI * i) / n),
    center[1] + r * Math.cos((2 * Math.PI * i) / n),
  ]);
export function drawing(
  title: string,
  parts: Element[],
  steps: Step[],
  note?: string,
): Scene {
  return scene(...parts).build({
    title,
    width: 360,
    maxHeight: 292,
    steps,
    ...(note ? { note } : {}),
  });
}

// Reveal each derived column only when it is explained.
export function ledger(
  title: string,
  corner: string,
  columns: string[],
  entries: [string, ...(number | string)[]][],
  captions: string[],
) {
  const rows = entries.map(([label, ...cells]) => ({ label, cells }));
  const steps = captions.map((c, i) =>
    step(
      c,
      ...rows.map((_, j) =>
        i === 0
          ? act.highlight(`grid.cell.${j}.0`)
          : act.appear(`grid.cell.${j}.${i}`),
      ),
    ),
  );
  return table({ id: "grid", columns, corner, rows }).scene({
    title,
    steps,
    width: 360,
    maxHeight: 330,
  });
}

// Each row uses the same unit. Labels sit outside short bars.
export function bars(
  title: string,
  rows: [string, number][],
  captions: string[],
  threshold?: number,
) {
  const max = Math.max(...rows.map((r) => r[1]), threshold ?? 0, 1);
  const x = (n: number) => (182 * n) / max;
  const parts: Element[] = [];
  const steps: Step[] = [];
  rows.forEach(([label, value], i) => {
    const y = -i * 48;
    parts.push(
      mark([-52, y], label),
      line([0, y], [182, y], "base" + i, "grid", 10),
    );
    if (value)
      parts.push(
        line([0, y], [x(value), y], "bar" + i, i % 2 ? "warm" : "accent", 10),
      );
    parts.push(mark([214, y], String(value), "ink", "num" + i));
    steps.push(
      step(
        captions[i]!,
        ...(value ? [act.trace("bar" + i)] : []),
        act.appear("num" + i),
      ),
    );
  });
  if (threshold !== undefined) {
    parts.push(
      line(
        [x(threshold), -48 * (rows.length - 1) - 15],
        [x(threshold), 20],
        "cut",
        "ink",
        2,
        true,
      ),
      mark([x(threshold), 38], String(threshold)),
    );
  }
  if (captions.length > rows.length)
    steps.push(
      step(
        captions[rows.length]!,
        ...rows.map((_, i) => act.highlight("num" + i)),
      ),
    );
  return drawing(
    title,
    parts,
    steps,
    rows.map(([name, v]) => name + " " + v).join(", "),
  );
}

export type Link = { edge: string; cost: number };
export type Decision = Link & { take: boolean; why: string };
export function trails(
  places: Record<string, Point>,
  edges: Link[],
  moves: Decision[],
  intro: string,
  end: string,
  units = "",
) {
  const parts: Element[] = [],
    tags: Element[] = [],
    steps = [step(intro)];
  for (const { edge, cost } of edges) {
    const p = places[edge[0]!]!,
      q = places[edge[1]!]!;
    parts.push(line(p, q, "road" + edge, "axis", 2, true));
    if (moves.some((m) => m.edge === edge && m.take))
      parts.push(line(p, q, "keep" + edge, "accent", 6));
    const mid: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    tags.push(
      dot(mid, 15, "paper", "grid", "tag" + edge),
      mark(mid, String(cost), "ink", "cost" + edge),
    );
  }
  for (const { edge, take, why } of moves) {
    steps.push(
      step(
        why,
        ...(take
          ? [act.trace("keep" + edge), act.fill("tag" + edge, "accent-fill")]
          : [
              act.highlight("road" + edge),
              act.fill("tag" + edge, "warm-fill"),
            ]),
        act.highlight("cost" + edge),
      ),
    );
  }
  for (const [name, point] of Object.entries(places))
    tags.push(dot(point, 17, "paper", "ink"), mark(point, name));
  steps.push(
    step(
      end,
      ...moves.filter((m) => m.take).map((m) => act.highlight("cost" + m.edge)),
    ),
  );
  return drawing(
    "Paths and link costs" + units,
    [...parts, ...tags],
    steps,
    edges.map((e) => e.edge + " " + e.cost).join(", ") + ". " + end,
  );
}

export const diamond = {
  A: [-144, 0],
  B: [0, 92],
  C: [0, -92],
  D: [144, 0],
} satisfies Record<string, Point>;
export function trip(edges: Link[], saving: boolean) {
  const choices = [["AB", "BD"], ["AC", "CD"], ["AD"]].map((path) =>
    path.map((k) => edges.find((e) => e.edge === k)!),
  );
  const costs = choices.map((route) => total(route.map((x) => x.cost)));
  const best = Math.min(...costs);
  const chosen = choices[costs.indexOf(best)]!;
  return trails(
    diamond,
    edges,
    chosen.map(({ edge, cost }, i) => ({
      edge,
      cost,
      take: true,
      why: `Follow ${edge} for ${cost} km. The trip so far is ${total(chosen.slice(0, i + 1).map((e) => e.cost))} km.`,
    })),
    `Via B costs ${costs[0]} km. Via C costs ${costs[1]} km. Direct costs ${costs[2]} km.`,
    `A shortest trip takes ${best} km.${saving ? ` It saves ${costs[2]! - best} km.` : " It need not reach every stop."}`,
    " in km",
  );
}

/** Reveal the first links that reach each new layer. */
export function distances(
  names: string[],
  links: string[],
  layers: string[],
  end: string,
) {
  const focus = layers[0]!;
  const { parts } = networkParts(names, links, focus, [], false);
  const steps = [
    step(
      `Start at ${focus}. Its distance from itself is zero.`,
      act.highlight("node" + focus),
    ),
  ];
  for (let i = 1; i < layers.length; i++) {
    const next = layers[i]!.split(", ");
    const previous = layers[i - 1]!;
    const actions = next.flatMap((n) => {
      const edge = links.find(
        (e) => e.includes(n) && previous.includes(e.replace(n, "")),
      )!;
      return [
        { do: "fill" as const, target: "edge" + edge, ink: "accent" as const },
        act.fill("node" + n, "accent-fill"),
      ];
    });
    steps.push(
      step(
        `At distance ${i}, reach ${layers[i]}.${next.includes(end) ? ` This is the first time we reach ${end}.` : ""}`,
        ...actions,
      ),
    );
  }
  return drawing(
    `Fewest links from ${focus} to ${end}`,
    parts,
    steps,
    layers
      .map((l, i) => i + (i === 1 ? " link to " : " links to ") + l)
      .join(". "),
  );
}

function networkParts(
  names: string[],
  links: string[],
  focus: string,
  chosen: string[],
  directed: boolean,
) {
  const spots = ring(names.length);
  const at = (s: string) => spots[names.indexOf(s)]!;
  const parts: Element[] = [],
    active: string[] = [];
  for (const e of links) {
    const p = at(e[0]!),
      q = at(e[1]!);
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    const inset = (a: Point, b: Point): Point => [
      a[0] + ((b[0] - a[0]) * 19) / d,
      a[1] + ((b[1] - a[1]) * 19) / d,
    ];
    const add = (id: string, ink: InkRole, w: number) =>
      parts.push({
        ...(line(inset(p, q), inset(q, p), id, ink, w) as Extract<
          Element,
          { type: "segment" }
        >),
        ...(directed ? { arrow: "end" as const } : {}),
      });
    add("edge" + e, "axis", 1.6);
    if (chosen.includes(e)) {
      add("use" + e, "accent", 4);
      active.push("use" + e);
    }
  }
  names.forEach((name, i) =>
    parts.push(
      dot(
        spots[i]!,
        15,
        name === focus ? "gold-fill" : "paper",
        "ink",
        "node" + name,
      ),
      mark(spots[i]!, name),
    ),
  );
  return { parts, active };
}

export function network(
  names: string[],
  links: string[],
  focus: string,
  chosen: string[],
  caption: string,
  finish: string,
  directed = false,
) {
  const { parts, active } = networkParts(names, links, focus, chosen, directed);
  return drawing(
    directed ? "One-way links" : "Links between stops",
    parts,
    [
      step(caption, act.highlight("node" + focus)),
      step(
        finish,
        ...(active.length
          ? active.map((k) => act.trace(k))
          : [act.highlight("node" + focus)]),
      ),
    ],
    links.join(", ") + ". " + finish,
  );
}

// Both rings have one break. The bridge always stays.
export function twin(a: number, b: number, required: boolean) {
  const pieces: Element[] = [];
  const steps: Step[] = [];
  for (const [j, n] of [a, b].entries()) {
    const cx = j ? 106 : -106;
    const points = ring(n, 79, [cx, 0]);
    const index = points.reduce(
      (best, pt, k) =>
        Math.abs(pt[0]) < Math.abs(points[best]![0]) ? k : best,
      0,
    );
    const cut = (index + Math.floor(n / 2)) % n;
    points.forEach((p, i) =>
      pieces.push(
        line(
          p,
          points[(i + 1) % n]!,
          "loop" + j + "e" + i,
          i === cut ? "warm" : !j && required && i === index ? "accent" : "ink",
          i === cut ? 2 : !j && required && i === index ? 6 : 2,
          i === cut,
        ),
      ),
    );
    for (const p of points) pieces.push(dot(p, 5, "paper", "ink"));
    pieces.push(mark([cx, 0], String(n), "ink", "count" + j));
    if (j === 0) {
      const other = ring(b, 79, [106, 0]).sort((p, q) => p[0] - q[0])[0]!;
      pieces.unshift(line(points[index]!, other, "bridge", "accent", 5));
    }
    steps.push(
      step(
        `Break the ${j ? "second" : "first"} ring in one place. ${!j && required ? "Keep the thick edge. " : ""}There are ${n - Number(required && !j)} choices.`,
        act.highlight("loop" + j + "e" + cut),
      ),
    );
  }
  return drawing("One possible pair of cuts", pieces, [
    step(
      "The bridge is the only connection between rings. Keep it.",
      act.highlight("bridge"),
    ),
    ...steps,
    step(
      `The dashed edges show one choice. Multiply to count them all. ${a - Number(required)} × ${b} = ${(a - Number(required)) * b}.`,
      act.highlight("count0"),
      act.highlight("count1"),
    ),
  ]);
}
export function cycle(n: number, hub: boolean, clubs: boolean) {
  const pts = ring(n, 118);
  const pieces: Element[] = [];
  const unit = clubs ? "time slots" : "colors";
  const k = 2 + (n % 2);
  if (hub)
    pieces.push({
      type: "path",
      id: "spokes",
      stroke: "grid",
      width: 1.8,
      d: pts.flatMap(([x, y]) => [
        ["M", 0, 0] as ["M", number, number],
        ["L", x, y] as ["L", number, number],
      ]),
    });
  pieces.push({
    type: "polyline",
    id: "ring",
    points: pts,
    closed: true,
    stroke: "axis",
    width: 2.5,
  });
  const draws = [...pts, ...(hub ? [[0, 0] as Point] : [])];
  draws.forEach((p, i) => {
    const c = i === n ? k : i === n - 1 && n % 2 ? 2 : i % 2;
    pieces.push(
      dot(
        p,
        n > 16 ? 13 : 16,
        (["accent-fill", "gold-fill", "warm-fill", "paper"] as const)[c]!,
        "axis",
        "v" + i,
      ),
      mark(p, String(c + 1), "ink", "c" + i),
    );
  });
  const steps = [
    step(
      `Use 1 and 2 in turn around the ring of ${n}.`,
      act.highlight("v0"),
      act.highlight("v1"),
    ),
    step(
      n % 2
        ? "The last position touches both 1 and 2. Use 3."
        : "The last position uses 2, so it can sit beside the first 1.",
      act.highlight("v" + (n - 1)),
      act.appear("c" + (n - 1)),
    ),
  ];
  if (hub)
    steps.push(
      step(
        `The center touches every position. It needs a new number, giving ${k + 1} ${unit}.`,
        act.appear("spokes"),
        act.appear("v" + n),
        act.appear("c" + n),
      ),
    );
  return drawing(
    "Neighbors use different numbers",
    pieces,
    steps,
    `The minimum is ${k + Number(hub)} ${unit}.`,
  );
}
export function planar(n: number, f: number) {
  const vs = ring(n);
  const pieces: Element[] = [
    { type: "polyline", id: "tree", points: vs, stroke: "ink", width: 2.5 },
    line(vs[n - 1]!, vs[0]!, "close", "accent", 3),
  ];
  if (f > 1)
    pieces.push({
      type: "path",
      id: "fan",
      stroke: "accent",
      width: 2.4,
      d: vs
        .slice(2, f + 1)
        .flatMap(([x, y]) => [
          ["M", ...vs[0]!] as ["M", number, number],
          ["L", x, y] as ["L", number, number],
        ]),
    });
  pieces.push(...vs.map((p) => dot(p, 4, "paper", "ink")));
  return drawing("One map with these counts", pieces, [
    step(
      `A chain reaches ${n} towns with ${n - 1} roads. It has no region inside.`,
      act.trace("tree"),
    ),
    step("Closing the chain encloses the first region.", act.trace("close")),
    ...(f > 1
      ? [
          step(
            `Add ${f - 1} more inside. Each road splits one region into two.`,
            act.appear("fan"),
          ),
        ]
      : []),
    step(
      `Count only the inside. ${n - 1} + ${f} = ${n - 1 + f} roads.`,
      act.highlight("close"),
    ),
  ]);
}
export function agenda(
  a: number,
  b: number,
  c: number,
  d: number,
  f: number,
  slack = false,
  unit = "hours",
  delay = 0,
) {
  const t = Math.max(a + b, c + d);
  const k = 245 / (t + f);
  const parts: Element[] = [];
  const steps: Step[] = [];
  const blocks = [
    [delay ? "First" : "B", a, b],
    [delay ? "Other" : "C", c, d],
    ["Test", t, f],
  ] as const;
  blocks.forEach(([name, start, duration], i) => {
    const y = 120 - 60 * i;
    parts.push(
      mark([-38, y], name),
      line([0, y], [(t + f) * k, y], "base" + i, "grid", 1.5),
      {
        type: "rect",
        id: "job" + i,
        at: [k * start, y - 10],
        size: [duration * k, 20],
        fill: i === 2 ? "gold-fill" : "accent-fill",
        stroke: i === 2 ? "gold" : "accent",
        radius: 3,
      },
      mark(
        [k * (start + duration / 2), y + 24],
        start + "–" + (start + duration),
        "ink",
        "time" + i,
      ),
    );
    steps.push(
      step(
        i === 2
          ? `Both jobs are done at ${t}. Testing ends at ${t + duration}.`
          : `${i === 0 ? (delay ? `The delay moves the start from hour ${a - delay} to ${a}. ` : `Setup takes the first ${a} days. `) : ""}${delay ? (i === 0 ? "The first task" : "The other task") : name} starts at ${start} and ends at ${start + duration}.`,
        act.appear("job" + i),
        act.appear("time" + i),
      ),
    );
  });
  parts.push(line([t * k, -20], [t * k, 133], "wait", "warm", 2, true));
  if (slack)
    steps.push(
      step(
        `Job B can move ${t - a - b} days later before it holds up testing.`,
        act.highlight("job0"),
        act.highlight("wait"),
      ),
    );
  return drawing("Start and finish in " + unit, parts, steps);
}
export function segments(
  title: string,
  labels: string[],
  amounts: number[][],
  captions: string[],
) {
  const max = Math.max(...amounts.map(total));
  const parts: Element[] = [];
  const steps: Step[] = [];
  amounts.forEach((row, i) => {
    const y = -i * 72;
    const ids: string[] = [];
    parts.push(mark([0, y + 26], labels[i]!, "ink"));
    let x = -130;
    row.forEach((count, j) => {
      const w = (260 * count) / max,
        id = "seg" + i + "x" + j;
      if (w <= 0) return;
      parts.push({
        type: "rect",
        id,
        at: [x, y - 11],
        size: [w, 22],
        stroke: j % 2 ? "warm" : "accent",
        fill: j % 2 ? "warm-fill" : "accent-fill",
      });
      ids.push(id);
      x += w;
    });
    steps.push(
      step(captions[i]!, ...ids.slice(0, 12).map((id) => act.appear(id))),
    );
    if (ids.length > 12)
      steps.push(
        step(
          "Count the remaining single units too.",
          ...ids.slice(12).map((id) => act.appear(id)),
        ),
      );
  });
  return drawing(title, parts, steps);
}

export function joins(
  rows: { edge: string; cost: number; joined: boolean; group: string }[],
) {
  const steps = rows.map(({ edge, cost, joined, group }, i) =>
    step(
      `${edge} costs ${cost}. ${joined ? "Both ends are already in " + group + ". Skip it." : "Join the groups to get " + group + "."}`,
      act.appear(`g.cell.${i}.1`),
      act.appear(`g.cell.${i}.2`),
      act.highlight(`g.cell.${i}.0`),
    ),
  );
  return table({
    id: "g",
    corner: "Link",
    columns: ["Cost", "Group", "Action"],
    rows: rows.map((r) => ({
      label: r.edge,
      cells: [r.cost, r.group, r.joined ? "Skip" : "Join"],
    })),
  }).scene({ title: "Test one link at a time", steps });
}
export function circuit(n: number, all: boolean) {
  const pts = ring(n, 114),
    count = (n * (n - 1)) / 2;
  const parts: Element[] = [
    {
      type: "path",
      id: "edges",
      stroke: "grid",
      width: 1.15,
      d: pts.flatMap(([x, y], i) =>
        pts
          .slice(i + 1)
          .flatMap(([u, v]) => [
            ["M", x, y] as ["M", number, number],
            ["L", u, v] as ["L", number, number],
          ]),
      ),
    },
    {
      type: "polyline",
      id: "tour",
      points: pts,
      closed: true,
      stroke: "accent",
      width: 4,
    },
    ...pts.map((p) => dot(p, 6, "paper", "ink")),
  ];
  return drawing("Visiting stops and using links", parts, [
    step(
      `Around the rim, leave each stop once. Returning to the start uses ${n} links.`,
      act.trace("tour"),
    ),
    step(
      `Including the inside links, each of ${n} stops has ${n - 1} neighbors. Count each link just once to get ${count}.`,
      act.appear("edges"),
    ),
    step(
      all
        ? `Use all ${count} links. Every stop has even degree, so a closed tour exists.`
        : `The question asks for stops. The ${n} outer links suffice.`,
      act.highlight(all ? "edges" : "tour"),
    ),
  ]);
}
export function split(d: number, k: number, questions: boolean) {
  const n = 2 ** d;
  return drawing(
    "One leaf becomes a question with two leaves",
    [
      dot([0, 52], 14, "paper", "ink", "root"),
      line([0, 38], [-63, -21], "no"),
      line([0, 38], [63, -21], "yes"),
      dot([-73, -31], 14, "gold-fill", "ink", "left"),
      dot([73, -31], 14, "gold-fill", "ink", "right"),
      mark([-73, -58], "No", "ink", "nl"),
      mark([73, -58], "Yes", "ink", "yl"),
      mark([0, 52], "?", "ink", "ask"),
    ],
    [
      step(
        `After ${d} levels there are ${n} leaves. Follow one of them.`,
        act.highlight("root"),
      ),
      step(
        "Replace that leaf with a question. Lose one leaf and add two.",
        act.appear("ask"),
        act.trace("no"),
        act.trace("yes"),
        ...["left", "right", "nl", "yl"].map((id) => act.appear(id)),
      ),
      step(
        `Each split adds one question and one leaf. After ${k} ${k === 1 ? "split" : "splits"}, ${questions ? "questions" : "leaves"} total ${n - Number(questions)} + ${k} = ${n + k - Number(questions)}.`,
        act.highlight(questions ? "root" : "left"),
        ...(questions ? [] : [act.highlight("right")]),
      ),
    ],
  );
}

export function hub(n: number) {
  // One radial stroke per leaf. Pairing the consecutive leaves gives
  // paths of length two; a final unpaired edge ends at the center.
  const points = ring(n, 108),
    odd = n % 2;
  const parts: Element[] = [];
  for (const [i, stroke] of (["accent", "warm"] as const).entries()) {
    const set = points.filter(
      (_, j) => j < n - odd && Math.floor(j / 2) % 2 === i,
    );
    if (set.length)
      parts.push({
        type: "path",
        id: "pairs" + i,
        stroke,
        width: 3,
        d: set.flatMap(([x, y]) => [
          ["M", 0, 0] as ["M", number, number],
          ["L", x, y] as ["L", number, number],
        ]),
      });
  }
  if (odd) parts.push(line([0, 0], points[n - 1]!, "spare", "ink", 3, true));
  parts.push(
    ...points.map((p) => dot(p, 5, "paper", "ink")),
    dot([0, 0], 18, "gold-fill", "ink", "hub"),
    mark([0, 0], String(n)),
  );
  return drawing("Trails through a hub", parts, [
    step(
      `All ${n} leaves have one end each. The center has ${n}.`,
      act.highlight("hub"),
    ),
    step(
      `Pair neighboring leaves through the center to make ${Math.floor(n / 2)} two-link trails.`,
      act.highlight("pairs0"),
    ),
    step(
      odd
        ? "One link remains. Its trail ends at the center, which also has odd degree."
        : "All links are paired. Only the leaves have odd degree.",
      act.highlight(odd ? "spare" : "hub"),
    ),
  ]);
}

export function colors(n: number, last: number) {
  const parts: Element[] = [];
  const steps: Step[] = [];
  for (const [i, count] of [n, n - 1, last].entries()) {
    const id = "stripe" + i,
      y = 100 - 50 * i;
    parts.push(
      {
        type: "rect",
        id,
        at: [0, y],
        size: [190, 50],
        fill: (
          [
            "accent-fill",
            "gold-fill",
            last === n - 1 ? "accent-fill" : "warm-fill",
          ] as const
        )[i],
        stroke: "axis",
      },
      mark(
        [95, y + 25],
        count === 1 ? "1 choice" : count + " choices",
        "ink",
        "label" + i,
      ),
    );
    steps.push(
      step(
        [
          `Any of the ${n} colors can start the flag.`,
          "Exclude the top color from the middle.",
          last === n - 1
            ? "The bottom may repeat the top, but never the middle."
            : "Exclude both used colors at the bottom.",
        ][i]!,
        act.appear(id),
        act.appear("label" + i),
      ),
    );
  }
  return drawing("Choices for each stripe", parts, steps);
}

export function searchRanges(n: number, x: number, trace: number[]) {
  let lo = 1,
    hi = n;
  const rows: [string, number, number, number][] = [];
  trace.forEach((mid, i) => {
    rows.push([String(i + 1), lo, hi, mid]);
    if (x > mid) lo = mid + 1;
    else hi = mid - 1;
  });
  const steps = rows.map(([label, start, end, mid], i) =>
    step(
      `From ${start} to ${end}, check ${mid}. ${x === mid ? "Found it on check " + label + "." : x > mid ? "Keep only larger entries." : "Keep only smaller entries."}`,
      ...[0, 1, 2].map((j) => act.appear(`t.cell.${i}.${j}`)),
    ),
  );
  return table({
    id: "t",
    corner: "Check",
    columns: ["Low", "High", "Middle"],
    rows: rows.map(([label, ...cells]) => ({ label, cells })),
  }).scene({ title: "Narrow the search interval", steps });
}
export function multiples(n: number, m: number, a: number) {
  const parts: Element[] = [],
    steps: Step[] = [];
  const excluded: string[] = [];
  for (let i = 1; i <= a; i++) {
    const point: Point = [((i - 1) % 4) * 82, -Math.floor((i - 1) / 4) * 51];
    parts.push(
      {
        type: "rect",
        id: "cell" + i,
        at: [point[0] - 32, point[1] - 20],
        size: [64, 40],
        fill: "paper",
        stroke: "axis",
        radius: 6,
      },
      mark(point, String(n * i)),
    );
    if (i % m === 0) excluded.push("cell" + i);
  }
  steps.push(
    step(
      `List all ${a} positive multiples of ${n} within the limit.`,
      act.highlight("cell1"),
    ),
  );
  steps.push(
    step(
      `Remove every multiple of ${n * m}. Each satisfies both conditions.`,
      ...excluded.map((t) => act.fill(t, "warm-fill")),
    ),
  );
  steps.push(
    step(
      `The ${a - excluded.length} unshaded entries disprove the converse. The first is ${n}.`,
      act.highlight("cell1"),
    ),
  );
  return drawing("Test the converse", parts, steps);
}
