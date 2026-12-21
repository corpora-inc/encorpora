import {
  act,
  around,
  lessonStep,
  numberLine,
  scene,
  table,
} from "./scene/author";
import type { Element, Point, Scene, Table } from "./scene/spec";
import type { Step } from "./scene/timeline";

// Values stay attached to their row and column as the learner steps forward
// or backward. Only the final cue rings the quantity the question asks for.
type Entry = [string | number, ...(string | number)[]];
const list = <T>(n: number, f: (i: number) => T) =>
  Array.from({ length: n }, (_, i) => f(i));
const reveal = (i: number, j?: number) =>
  act.appear(j === undefined ? `t.cell.${i}` : `t.cell.${i}.${j}`);
const focus = (i: number, j?: number) =>
  act.highlight(j === undefined ? `t.cell.${i}` : `t.cell.${i}.${j}`);
const arrow = (i: number) => act.appear(`t.change.0.${i}`);
function ledger(
  title: string,
  corner: string,
  columns: string[],
  rows: Entry[],
  answer: [number, number],
  steps: Step[],
  changes?: Table["changes"],
): Scene {
  steps.at(-1)!.actions.push(act.appear("t.mark"));
  return table({
    id: "t",
    corner,
    columns,
    rows: rows.map(([label, ...cells]) => ({
      label: String(label),
      cells: cells.map((c) =>
        typeof c === "number" && c > 1e6 ? String(c) : c,
      ),
    })),
    highlight: { cells: [answer] },
    ...(changes ? { changes } : {}),
  }).scene({ title, steps, maxHeight: 440 });
}

export function order(
  n: number,
  a: number,
  b: number,
  y: number,
  budget: number,
  alt: boolean,
) {
  const price = (i: number) => n * a + (b - a) * i;
  return ledger(
    "How many upgrades fit the budget?",
    "Plan",
    ["Basic", "Deluxe", "Dollars"],
    [
      ["Start", n, 0, price(0)],
      ["Limit", n - y, y, price(y)],
      ["Over", n - y - 1, y + 1, price(y + 1)],
    ],
    [1, alt ? 0 : 1],
    [
      lessonStep(
        `Start with all ${n} basic kits. That leaves $${budget}-${price(0)}=${budget - price(0)}$ dollars for upgrades.`,
        focus(0, 2),
      ),
      lessonStep(
        `Each swap adds $${b}-${a}=${b - a}$ dollars. The money left buys ${y} whole upgrades.`,
        reveal(1),
      ),
      lessonStep(
        `One more swap keeps the count at ${n} but costs ${price(y + 1) - budget} dollars over budget.`,
        reveal(2),
        focus(2, 2),
      ),
      lessonStep(
        alt
          ? `Subtract the most upgrades from ${n}. At least ${n - y} kits must be basic.`
          : `The last affordable plan has ${y} deluxe kits.`,
        focus(1, alt ? 0 : 1),
      ),
    ],
  );
}

export function loads(
  x: number,
  a: number,
  b: number,
  low: number,
  high: number,
  max: number,
  alt: boolean,
) {
  const line = numberLine({
    min: low - 1,
    max: high + 1,
    step: 1,
    labels: "none",
  }).id("loads");
  line.mark(low).mark(high);
  for (let i = low + 1; i < high; i++) line.mark(i, { label: false });
  return line.scene({
    title: "Possible numbers of heavy crates",
    steps: [
      lessonStep(
        `The count requires at least $${x + low}-${x}=${low}$ heavy crates.`,
        act.appear("loads.mark.0"),
      ),
      lessonStep(
        `The van has $${max}-${a * x}=${max - a * x}$ kg of capacity left. At ${b} kg each, at most ${high} more crates fit.`,
        act.appear("loads.mark.1"),
      ),
      lessonStep(
        alt
          ? `Every dot meets both limits. The rightmost dot gives the maximum of ${high} heavy crates.`
          : `Include both endpoints. Count the dots to get $${high}-${low}+1=${high - low + 1}$ choices.`,
        ...list(high - low - 1, (i) => act.appear(`loads.mark.${i + 2}`)),
        act.highlight(alt ? "loads.mark.1" : "loads.mark"),
      ),
    ],
  });
}

// Each segment joins feasible corners on one of the two resource boundaries.
// The minimum-cost region continues upward and rightward beyond this window.
export function corners(
  x: number,
  y: number,
  a: number,
  b: number,
  minimum: boolean,
  alt: boolean,
) {
  const X = minimum ? x + 2 * y : x + y / 2,
    Y = minimum ? 2 * x + y : y + x / 2;
  const origin: Point = [0, 0],
    h: Point = [X, 0],
    v: Point = [0, Y],
    mix: Point = [x, y];
  const cap = 1.15 * Math.max(X, Y);
  const points: Point[] = minimum
    ? [h, [cap, 0], [cap, cap], [0, cap], v, mix]
    : [origin, h, mix, v];
  const values = [a * X, b * Y, a * x + b * y];
  const best = (minimum ? Math.min : Math.max)(...values);
  const winner = values.indexOf(best);
  const axis = minimum
    ? "warm packs across and cool packs up"
    : "stools across and shelves up";
  const labels = [h, v, mix].flatMap<Element>((point, i) => [
    { type: "point", id: `corner${i}`, at: point, r: 4, color: "accent" },
    {
      type: "text",
      id: `price${i}`,
      at: point,
      text: String(values[i]),
      bold: true,
      font: "math",
      color: "ink",
      place: around(9, 19, 28),
      halo: true,
    },
  ]);
  const selected = [h, v, mix][winner]!;
  const answer = minimum
    ? `${selected[1]} cool packs`
    : `${selected[0]} stools`;
  return scene(
    {
      type: "polygon",
      id: "region",
      points,
      stroke: "paper",
      fill: "accent-fill",
      width: 0.5,
    },
    {
      type: "segment",
      from: origin,
      to: [cap, 0],
      stroke: "axis",
      arrow: "end",
    },
    {
      type: "segment",
      from: origin,
      to: [0, cap],
      stroke: "axis",
      arrow: "end",
    },
    {
      type: "text",
      at: [cap, 0],
      offset: [0, 7],
      align: [1, -1],
      text: minimum ? "Warm" : "Stools",
      font: "sans",
      size: "sm",
    },
    {
      type: "text",
      at: [0, cap],
      offset: [-6, 0],
      align: [1, -1],
      text: minimum ? "Cool" : "Shelves",
      font: "sans",
      size: "sm",
    },
    {
      type: "polyline",
      id: "edge",
      points: [h, mix, v],
      stroke: "accent",
      width: 3,
    },
    ...labels,
    {
      type: "point",
      id: "best",
      at: selected,
      r: 8,
      color: "warm",
      shape: "open",
    },
  ).build({
    title: minimum
      ? "Cost at the feasible corners, in dollars"
      : "Profit at the feasible corners, in dollars",
    steps: [
      lessonStep(
        `Plot ${axis}. The shaded region ${minimum ? "extends up and right from the minimum requirements" : "contains the plans within both limits"}. Each label shows ${minimum ? "cost" : "profit"} in dollars.`,
        act.trace("edge"),
      ),
      lessonStep(
        `The horizontal corner uses ${X} ${minimum ? "warm packs" : "stools"} alone. Its ${minimum ? "cost" : "profit"} is $${X}\\times ${a}=${a * X}$ dollars.`,
        act.appear("price0"),
        act.highlight("corner0"),
      ),
      lessonStep(
        `The vertical corner uses ${Y} ${minimum ? "cool packs" : "shelves"} alone. That gives $${Y}\\times ${b}=${b * Y}$ dollars.`,
        act.appear("price1"),
        act.highlight("corner1"),
      ),
      lessonStep(
        `Both boundaries meet at $(${x},${y})$. Price the mix at $${a}\\times ${x}+${b}\\times ${y}=${values[2]}$ dollars.`,
        act.appear("price2"),
        act.highlight("corner2"),
      ),
      lessonStep(
        `${minimum ? "Both prices are positive." : "Making nothing earns zero."} The ${minimum ? "lowest cost" : "highest profit"} is ${best} dollars.${alt ? ` The circled plan uses ${answer}.` : ""}`,
        act.appear("best"),
        act.highlight(`price${winner}`),
      ),
    ],
  });
}

export function seats(
  i: number,
  j: number,
  k: number,
  u: number,
  v: number,
  d: number,
  answer: number,
) {
  const ahead = k > j;
  return ledger(
    "Seat counts at three rows",
    "Row",
    ["Seats", "Steps"],
    [
      [i, u, 0],
      [j, v, j - i],
      [k, answer, k - i],
    ],
    [2, 0],
    [
      lessonStep(
        `Count steps from row ${i}. Reaching row ${j} takes $${j}-${i}=${j - i}$ steps. The seat count rises by $${v}-${u}=${v - u}$.`,
        focus(0, 0),
        focus(1, 0),
      ),
      lessonStep(
        `Divide the change by the number of gaps. Each step forward adds $${v - u}\\div ${j - i}=${d}$ seats.`,
        focus(1, 1),
      ),
      lessonStep(
        `From row ${i}, move ${Math.abs(k - i)} rows ${ahead ? "forward" : "back"}. ${ahead ? "Add" : "Subtract"} ${Math.abs(k - i) * d} seats to get $${u}${ahead ? "+" : "-"}${Math.abs(k - i) * d}=${answer}$.`,
        reveal(2, 0),
        focus(2, 1),
      ),
    ],
  );
}

export function savings(
  base: number,
  d: number,
  k: number,
  final: number,
  target: number,
  alt: boolean,
) {
  return ledger(
    "The first week at or above the goal",
    "Check",
    ["Week", "Balance", "Excess"],
    [
      ["Start", 0, base, base - target],
      ["Before", k - 1, final - d, final - d - target],
      ["Goal", k, final, final - target],
    ],
    [2, alt ? 2 : 0],
    [
      lessonStep(
        `Subtract the goal from each balance. The negative sign means the saver starts ${target - base} dollars short.`,
        focus(0, 2),
      ),
      lessonStep(
        `Try whole deposits of ${d} dollars. After ${k - 1} deposits the balance is ${final - d} dollars, still below ${target}.`,
        reveal(1),
      ),
      lessonStep(
        `Add one more deposit. Week ${k} is the first with enough money.${alt ? ` The excess is $${final}-${target}=${final - target}$ dollars.` : ""}`,
        reveal(2),
      ),
    ],
  );
}

export function growth(
  a: number,
  q: number,
  n: number,
  target: number,
  alt: boolean,
) {
  if (alt)
    return ledger(
      "The ratio between successive counts",
      "Stage",
      ["Marks", "Factor"],
      [
        [0, a, "—"],
        [1, a * q, q],
      ],
      [1, 1],
      [
        lessonStep(
          `The first stage change takes ${a} marks to ${a * q}. How many groups of ${a} fit?`,
          focus(0, 0),
          focus(1, 0),
        ),
        lessonStep(
          `Divide the new count by the old count. The factor is $${a * q}\\div ${a}=${q}$.`,
          reveal(1, 1),
        ),
      ],
    );
  const values = list(n + 1, (i) => a * q ** i);
  return ledger(
    "The first stage that reaches the target",
    "Step",
    ["Stage", "Marks"],
    values.map((v, i) => [i ? "×" + q : "Start", i, v]),
    [n, 0],
    [
      lessonStep(
        `Divide $${a * q}\\div ${a}=${q}$ to find the factor at every step.`,
        focus(0, 1),
        focus(1, 1),
      ),
      ...values
        .slice(2)
        .map((v, i) =>
          lessonStep(
            `$${values[i + 1]}\\times ${q}=${v}$. ${v < target ? `That is below ${target}.` : `Stage ${n} is the first with at least ${target} marks.`}`,
            reveal(i + 2),
            act.appear(`t.row.${i + 2}.label`),
          ),
        ),
    ],
  );
}

export function contest(start: number, q: number, n: number, alt: boolean) {
  const indices = list(n + 1, (i) => (alt ? n - i : i));
  const value = (i: number) => start / q ** i;
  return ledger(
    "Contestants at each round",
    "Round",
    ["Contestants"],
    indices.map((i) => [i, value(i)]),
    [n, 0],
    [
      lessonStep(
        alt
          ? `Start from the final ${value(n)}. Each survivor represents ${q} contestants in the previous round.`
          : `Each group of ${q} contestants sends one person to the next round.`,
        focus(0),
      ),
      ...indices
        .slice(1)
        .map((i, j) =>
          lessonStep(
            `${i === 0 ? "At the start" : `After round ${i}`}, there are $${value(indices[j]!)}${alt ? "\\times" : "\\div"} ${q}=${value(i)}$ contestants.`,
            arrow(j),
            reveal(j + 1),
          ),
        ),
    ],
    [{ column: 0, labels: list(n, () => `${alt ? "×" : "÷"}${q}`) }],
  );
}

export function trays(
  a: number,
  d: number,
  k: number,
  v: number,
  alt: boolean,
) {
  const rows: Entry[] = [
    ["1", a, "—"],
    [k, v, v - a],
    alt ? ["2", a + d, d] : ["0", a - d, -d],
  ];
  return ledger(
    "Roll counts relative to tray 1",
    "Index",
    ["Rolls", "Change"],
    rows,
    [2, alt ? 1 : 0],
    [
      lessonStep(
        `From tray 1 to tray ${k}, count ${k - 1} steps. The number of rolls rises by ${v - a}.`,
        focus(1),
      ),
      lessonStep(
        `Each step adds $${v - a}\\div ${k - 1}=${d}$ rolls.`,
        focus(0, 0),
        focus(1, 0),
      ),
      lessonStep(
        alt
          ? `Check tray 2 by adding ${d} to ${a}. The amount added each time is $d=${d}$.`
          : `Extend the line back one step. Index zero gives $b=${a}-${d}=${a - d}$, even though tray 1 is the first real tray.`,
        reveal(2),
      ),
    ],
  );
}

export function batches(
  s: number,
  b: number,
  k: number,
  rem: number,
  alt: boolean,
) {
  const rows: Entry[] = [
    ["Start", 0, s, 1],
    ["Last", k, rem, k + 1],
    ["Next", k + 1, rem - b, "—"],
  ];
  return ledger(
    "Where the batch count must stop",
    "Check",
    ["Input", "Blanks", "Readings"],
    rows,
    [1, alt ? 2 : 0],
    [
      lessonStep(`The initial reading of ${s} belongs to input 0.`, focus(0)),
      lessonStep(
        `Divide ${s} into groups of ${b}. After ${k} full batches, ${rem} blanks are left.`,
        reveal(1, 0),
        reveal(1, 1),
        ...(alt ? [] : [reveal(1, 2)]),
      ),
      lessonStep(
        `Batch ${k + 1} would give a negative count, so the last allowed input is ${k}.`,
        reveal(2),
      ),
      ...(alt
        ? [
            lessonStep(
              `Count inputs from 0 through ${k}. There are $${k}+1=${k + 1}$ readings.`,
              reveal(1, 2),
            ),
          ]
        : []),
    ],
  );
}

const polar = (turns: number, r = 10): Point => [
  r * Math.sin(2 * Math.PI * turns),
  r * Math.cos(2 * Math.PI * turns),
];
const regular = (n: number): Element => ({
  type: "polygon",
  id: "outline",
  points: list(n, (i) => polar(i / n)),
  fill: "accent-fill",
  stroke: "accent",
  width: 2.5,
});
const dot = (id: string, at: Point): Element => ({
  type: "point",
  id,
  at,
  r: 4,
  color: "warm",
});

export function symmetry(n: number, angle: number, alt: boolean) {
  const corners = list<Element>(n, (i) => ({
    type: "point",
    at: polar(i / n),
    color: "accent",
    r: 3,
  }));
  const start = lessonStep(
    `One trip around the polygon turns through 360 degrees. With ${angle} degrees per corner, there are $360\\div ${angle}=${n}$ corners.`,
    act.highlight("outline"),
  );
  if (alt) {
    const axis: Element = {
      type: "segment",
      from: polar(0, 11),
      to: polar(0.5, 11),
      id: "axis0",
      stroke: "warm",
      width: 2.5,
    };
    const mirrors: Element[] = [axis];
    const rest = list(n - 1, (i) => i + 1);
    const steps = [
      start,
      lessonStep(
        n % 2
          ? "Fold through the top vertex and the midpoint of the opposite side. The two halves match."
          : "Fold through two opposite vertices. The two halves match.",
        act.trace("axis0"),
      ),
    ];
    const groups =
      n % 2
        ? [rest]
        : [rest.filter((i) => i % 2 === 0), rest.filter((i) => i % 2 === 1)];
    // A half-turn repeats each line. Show just one representative of each pair.
    for (const group of groups) {
      for (let start = 0; start < group.length; start += 10) {
        const ids = group.slice(start, start + 10);
        const count = ids.length + start;
        const caption =
          n % 2
            ? `Each vertex gives a different mirror. So far, ${count + 1} of the ${n} mirrors are drawn.`
            : group === groups[0]
              ? `Count each pair of opposite vertices once. The solid lines show ${count + 1} of the ${n / 2} pairs.`
              : `Opposite side midpoints add another family of mirrors. The dashed lines show ${count} of the ${n / 2} pairs.`;
        const id = `mirrors${mirrors.length}`;
        mirrors.push({
          type: "path",
          id,
          d: ids.flatMap<["M" | "L", number, number]>((i) => [
            ["M", ...polar(i / (2 * n), 11)],
            ["L", ...polar(i / (2 * n) + 0.5, 11)],
          ]),
          stroke: "accent",
          width: 1.25,
          dash: group === groups[1] ? "dash" : "solid",
        });
        steps.push(lessonStep(caption, act.appear(id)));
      }
    }
    steps.push(
      lessonStep(
        n % 2
          ? `Each of the ${n} vertices has one opposite midpoint, giving ${n} reflection lines.`
          : `Combine the two families. There are $${n / 2}+${n / 2}=${n}$ reflection lines.`,
        act.highlight("axis0"),
      ),
    );
    return scene(regular(n), ...mirrors, ...corners).build({
      title: "Lines of reflection in a regular polygon",
      steps,
    });
  }
  return scene(
    regular(n),
    ...corners,
    {
      type: "polygon",
      id: "slice",
      points: [[0, 0], polar(0), polar(1 / n)],
      fill: "gold-strong",
      stroke: "warm",
    },
    dot("start", polar(0)),
    dot("next", polar(1 / n)),
    {
      type: "arc",
      id: "rotation",
      center: [0, 0],
      r: 11.5,
      from: 90,
      to: 90 - angle,
      stroke: "warm",
      arrow: "end",
    },
  ).build({
    title: "One corner step and the rotations it generates",
    steps: [
      start,
      lessonStep(
        `Mark the top vertex. The zero-degree rotation leaves it there and counts as the first match.`,
        act.appear("start"),
      ),
      lessonStep(
        `One corner step turns the polygon ${angle} degrees about its center. Each vertex lands on its neighbor.`,
        act.appear("slice"),
        act.trace("rotation"),
        act.appear("next"),
      ),
      lessonStep(
        `The mark has ${n} possible landing points. Count from 0 through ${360 - angle} degrees in steps of ${angle}. A full turn repeats zero, so there are ${n} matches.`,
        act.highlight("outline"),
      ),
    ],
  });
}

export function turns(
  n: number,
  k: number,
  m: number,
  revolutions: number,
  alt: boolean,
) {
  const land = (i: number) => (i * k) % n;
  const labels = list<Element>(n, (i) => ({
    type: "text",
    at: polar(i / n, 12),
    text: String(i),
    size: "sm",
    font: "math",
    align: [0, 0],
  }));
  const steps = [
    lessonStep(
      `Number the corners clockwise, starting at 0. A full revolution covers ${n} positions.`,
      act.appear("start"),
    ),
    lessonStep(
      `The first turn advances ${k} positions and ends at corner ${k}.`,
      act.trace("first"),
      act.appear("stop1"),
    ),
  ];
  for (let i = 2; i < m; i += 4) {
    const indices = list(Math.min(4, m - i), (j) => i + j);
    steps.push(
      lessonStep(
        `Advance ${k} each time, wrapping around after ${n - 1}. ${indices.length === 1 ? `Turn ${i} ends at ${land(i)}.` : `Turns ${i} through ${indices.at(-1)} land at ${indices.map(land).join(", ")} in order.`}`,
        ...indices.map((j) => act.appear(`stop${j}`)),
      ),
    );
  }
  steps.push(
    lessonStep(
      `Turn ${m} returns to 0 for the first time. The mark has traveled $${m}\\times ${k}=${m * k}$ positions.${alt ? ` That is $${m * k}\\div ${n}=${revolutions}$ complete revolutions.` : ` All corners therefore return in ${m} turns.`}`,
      act.appear("home"),
    ),
  );
  return scene(
    regular(n),
    ...labels,
    dot("start", polar(0)),
    {
      type: "arc",
      id: "first",
      center: [0, 0],
      r: 7,
      from: 90,
      to: 90 - (360 * k) / n,
      stroke: "warm",
      arrow: "end",
    },
    ...list(m - 1, (i) => dot(`stop${i + 1}`, polar(land(i + 1) / n))),
    {
      type: "point",
      id: "home",
      at: polar(0),
      shape: "open",
      color: "warm",
      r: 8,
    },
  ).build({ title: "Landing corners after equal clockwise turns", steps });
}

export function tiles(
  p: number,
  offset: number,
  width: number,
  rows: number,
  alt: boolean,
) {
  const height = alt ? rows + 1 : 2;
  const tile = (i: number, x: number, id: string): Element => ({
    type: "rect",
    id,
    at: [x, i],
    size: [1, 1],
    fill: "accent",
    stroke: "accent",
  });
  const steps = [
    lessonStep(
      `Track one color. The marked tiles in the bottom row are ${p} spaces apart because all ${p} colors are distinct.`,
      act.appear("next"),
    ),
  ];
  const grid = list<Element>(p + 2, (i) => ({
    type: "segment",
    from: [i, 0],
    to: [i, height],
    stroke: "axis",
    width: 1,
  }));
  for (let j = 0; j <= height; j++)
    grid.push({
      type: "segment",
      from: [0, j],
      to: [p + 1, j],
      stroke: "axis",
      width: 1,
    });
  const top = alt ? rows : 1;
  const repeats = list(top, (i) =>
    tile(i + 1, ((i + 1) * offset) % p, `tile${i + 1}`),
  );
  if (alt) repeats.push(tile(rows, p, "repeat"));
  steps.push(
    lessonStep(
      `One row up shifts that color ${offset} ${offset === 1 ? "space" : "spaces"} to the right. Only this color is shaded.`,
      act.appear("tile1"),
    ),
  );
  if (alt)
    steps.push(
      lessonStep(
        `Keep shifting, wrapping every ${p} spaces. The first return to the starting column takes ${rows} rows because $${rows}\\times ${offset}=${rows * offset}$ is a multiple of ${p}.`,
        ...list(rows - 1, (i) => act.appear(`tile${i + 2}`)),
        act.appear("repeat"),
      ),
    );
  const units = alt ? rows : p;
  steps.push(
    lessonStep(
      `The shortest slide ${alt ? "up" : "right"} covers ${units} tile widths. Multiply by ${width} cm to get $${units}\\times ${width}=${units * width}$ cm.`,
      act.trace("slide"),
    ),
  );
  return scene(...grid, tile(0, 0, "start"), tile(0, p, "next"), ...repeats, {
    type: "segment",
    id: "slide",
    from: alt ? [-0.4, 0.5] : [0.5, -0.4],
    to: alt ? [-0.4, rows + 0.5] : [p + 0.5, -0.4],
    stroke: "warm",
    arrow: "both",
    width: 2.5,
  }).build({ title: "Repeated locations of a single tile color", steps });
}

export function remainders(first: number, second: number, alt: boolean) {
  const rows: Entry[] = [];
  const steps: Step[] = [];
  while (second) {
    const r = first % second;
    const i = rows.length;
    rows.push([first, i + 1, second, r]);
    steps.push(
      lessonStep(
        `${i ? "Use the previous divisor and remainder. " : ""}$${first}=${Math.floor(first / second)}\\times ${second}+${r}$.`,
        reveal(i),
        act.appear(`t.row.${i}.label`),
        ...(i ? [focus(i - 1, 1), focus(i - 1, 2)] : []),
      ),
    );
    first = second;
    second = r;
  }
  const last = rows.length - 1;
  steps.push(
    lessonStep(
      alt
        ? rows.length === 1
          ? "The first division leaves zero, so only one division is needed."
          : `The last division leaves zero. Include that row when counting all ${rows.length} divisions.`
        : `The remainder is zero. The last divisor, ${first}, divides both starting numbers and is their greatest common divisor.`,
      focus(last, 2),
    ),
  );
  return ledger(
    "Following the remainders down to zero",
    "Input",
    ["Step", "Divisor", "Left"],
    rows,
    [last, alt ? 0 : 1],
    steps,
  );
}

// Snapshots, not simultaneous moves. The pile of smaller disks takes many
// legal single-disk moves to transfer between the pictured configurations.
export function disks(n: number, before: number, alt: boolean) {
  const frames = alt ? 3 : 4;
  const parts: Element[] = [];
  const stack = (i: number, j: number) =>
    i === 0 ? 0 : i === 3 ? 2 : j ? 1 : i === 1 ? 0 : 2;
  for (let i = 0; i < frames; i++) {
    const base = -i * (n + 3);
    for (let peg = 0; peg < 3; peg++)
      parts.push({
        type: "segment",
        from: [peg * 15, base],
        to: [peg * 15, base + n + 1],
        stroke: "axis",
        width: 1.75,
      });
    parts.push({
      type: "segment",
      from: [-7, base],
      to: [37, base],
      stroke: "ink",
      width: 2,
    });
    for (let j = 0; j < n; j++) {
      const half = 6.5 - (4.5 * j) / (n - 1);
      const level = i === 1 || i === 2 ? Math.max(0, j - 1) : j;
      parts.push({
        type: "rect",
        id: `d${i}_${j}`,
        at: [stack(i, j) * 15 - half, base + level + 0.1],
        size: [2 * half, 0.8],
        fill: j ? "accent" : "warm",
        stroke: j ? "accent" : "warm",
        width: 0.5,
      });
    }
  }
  const show = (i: number) => list(n, (j) => act.appear(`d${i}_${j}`));
  const steps = [
    lessonStep(
      `Read the snapshots from top to bottom. At the start, ${n - 1} smaller disks block the largest disk.`,
      act.highlight("d0_0"),
    ),
    lessonStep(
      `Move the top ${n - 1} disks to the middle peg, one at a time. This smaller tower takes $2^{${n - 1}}-1=${before}$ moves.`,
      ...show(1),
    ),
    lessonStep(
      `Move the largest disk onto the empty right peg. This is move $${before}+1=${before + 1}$.`,
      ...show(2),
    ),
  ];
  if (!alt)
    steps.push(
      lessonStep(
        `Transfer the smaller tower again, this time to the right peg. The minimum is $${before}+1+${before}=${2 * before + 1}$ moves.`,
        ...show(3),
      ),
    );
  return scene(...parts).build({
    title: "Three pegs at key stages of the transfer",
    steps,
  });
}

export function fractal(
  length: number,
  p: number,
  k: number,
  n: number,
  piece: number,
  count: number,
  alt: boolean,
) {
  const parts: Element[] = [];
  let starts = [0];
  const span = 100;
  for (let i = 0; i <= 2; i++) {
    const y = -i * 13;
    const size = span / p ** i;
    parts.push({
      type: "text",
      text: i ? `${i}` : "Start",
      font: "sans",
      at: [0, y],
      align: [1, 0],
      offset: [-10, 0],
      size: "sm",
    });
    parts.push({
      type: "path",
      id: `stage${i}`,
      stroke: i ? "accent" : "axis",
      width: 6,
      d: starts.flatMap<["M" | "L", number, number]>((x) => [
        ["M", x, y],
        ["L", x + size, y],
      ]),
    });
    if (i === 0)
      for (let j = 1; j < p; j++)
        parts.push({
          type: "segment",
          id: `cut${j}`,
          from: [(j * size) / p, y - 3],
          to: [(j * size) / p, y + 3],
          stroke: "ink",
          width: 1,
        });
    starts = starts.flatMap((x) => list(k, (j) => x + (2 * j * size) / p));
  }
  return scene(...parts).build({
    title: "Surviving segments through the first two rounds",
    steps: [
      lessonStep(
        `Split the ${length} mm segment into ${p} equal parts, each ${length / p} mm long.`,
        ...list(p - 1, (i) => act.appear(`cut${i + 1}`)),
      ),
      lessonStep(
        `Keep the first part and every other part after it. Round 1 leaves ${k} pieces.`,
        act.appear("stage1"),
      ),
      lessonStep(
        `Repeat inside every surviving piece. Round 2 leaves $${k}\\times ${k}=${k * k}$ pieces, each ${length / (p * p)} mm long.`,
        act.appear("stage2"),
      ),
      lessonStep(
        `The number of pieces multiplies by ${k} each round. After ${n} rounds there are $${k}^{${n}}=${count}$ pieces.${alt ? ` Each measures $${length}\\div ${p}^{${n}}=${piece}$ mm, so the total is $${count}\\times ${piece}=${count * piece}$ mm.` : ""}`,
        act.highlight("stage2"),
      ),
    ],
  });
}

export function fibonacci(values: number[], alt: boolean) {
  const n = values.length;
  const order = alt ? values.slice().reverse() : values;
  const rows = list<Entry>(n - 2, (i) => [
    alt ? n - i - 2 : i + 3,
    order[i]!,
    order[i + 1]!,
    order[i + 2]!,
  ]);
  const steps = rows.map(([index, a, b, value], i) =>
    lessonStep(
      `${i === 0 ? (alt ? "Subtract to undo the sum. " : "Add the two given terms. ") : "Use the last two values. "}Term ${index} is $${a}${alt ? "-" : "+"}${b}=${value}$.`,
      ...(i
        ? [reveal(i), focus(i - 1, 1), focus(i - 1, 2)]
        : [reveal(0, 2), focus(0, 0), focus(0, 1)]),
    ),
  );
  return ledger(
    "Using each new term in the next step",
    "Term",
    alt ? ["Later", "Minus", "Value"] : ["Earlier", "Plus", "Value"],
    rows,
    [n - 3, 2],
    steps,
  );
}

export function differences(
  a: number,
  d: number,
  c: number,
  n: number,
  v: number,
  alt: boolean,
) {
  const rows: Entry[] = [
    [0, a, "—", "—"],
    [1, a + d, d, "—"],
    [2, a + 2 * d + c, d + c, c],
    [3, a + 3 * d + 3 * c, d + 2 * c, c],
  ];
  const steps = [
    lessonStep(
      `Subtract adjacent terms to find the jumps. The first jump is $${a + d}-${a}=${d}$.`,
      reveal(1, 1),
      focus(0, 0),
      focus(1, 0),
    ),
    lessonStep(
      `The next jumps are ${d + c} and ${d + 2 * c}.`,
      reveal(2, 1),
      reveal(3, 1),
    ),
    lessonStep(
      `Compare jumps. Both $${d + c}-${d}$ and $${d + 2 * c}-${d + c}$ give the same increase, ${c}.`,
      reveal(2, 2),
      reveal(3, 2),
    ),
  ];
  if (alt) {
    rows.push([n, v, d + (n - 1) * c, c]);
    steps.push(
      lessonStep(
        `Jump ${n} is $${d}+${n - 1}\\times ${c}=${d + (n - 1) * c}$. The jumps grow evenly, so their average is halfway between the first and last jumps.`,
        reveal(4, 1),
        reveal(4, 2),
        focus(1, 1),
      ),
      lessonStep(
        `The average jump is $(${d}+${d + (n - 1) * c})\\div2=${d + ((n - 1) * c) / 2}$. Add ${n} jumps to the starting term to get $${a}+${n}\\times ${d + ((n - 1) * c) / 2}=${v}$.`,
        reveal(4, 0),
      ),
    );
  }
  return ledger(
    "How the jumps change",
    "Index",
    ["Term", "Jump", "Increase"],
    rows,
    alt ? [4, 0] : [3, 2],
    steps,
  );
}

export function deposits(terms: number[], q: number, b: number, alt: boolean) {
  const n = terms.length - 1;
  const order = alt ? terms.slice().reverse() : terms;
  const rows = list<Entry>(n, (i) => [
    alt ? n - i - 1 : i + 1,
    order[i]!,
    alt ? order[i]! - b : order[i]! * q,
    order[i + 1]!,
  ]);
  const steps = rows.map(([index, a, mid, end], i) =>
    lessonStep(
      alt
        ? `Undo the bonus first, $${a}-${b}=${mid}$. Divide by ${q} to recover ${end} points ${index === 0 ? "at the start" : `after round ${index}`}.`
        : `Round ${index} multiplies first, $${a}\\times ${q}=${mid}$. Add ${b} to finish with ${end} points.`,
      ...(i ? [reveal(i), focus(i - 1, 2)] : [reveal(i, 1), reveal(i, 2)]),
    ),
  );
  return ledger(
    alt ? "Reversing each round" : "Two operations in every round",
    "Round",
    alt ? ["Later", `−${b}`, `÷${q}`] : ["Start", `×${q}`, `+${b}`],
    rows,
    [n - 1, 2],
    steps,
  );
}

export function pond(
  value: (i: number) => number,
  n: number,
  goal: number,
  factor: number,
  fall: boolean,
) {
  const rows = list<Entry>(n + 1, (i) => [
    i ? "×" + factor : "Start",
    i,
    value(i),
  ]);
  return ledger(
    "Checking each day against the target",
    "Step",
    ["Day", "Liters"],
    rows,
    [n, 0],
    [
      lessonStep(
        `Start at day zero. Multiply by ${factor} each day to ${fall ? "decrease" : "increase"} the volume by the same percentage.`,
        focus(0),
      ),
      ...rows
        .slice(1)
        .map(([_, index, v], j) =>
          lessonStep(
            `$${value(j)}\\times ${factor}=${v}$ liters. ${index === n ? `Day ${n} is the first day with at ${fall ? "most" : "least"} ${goal} liters.` : `The pond is ${fall ? "above" : "below"} ${goal} liters.`}`,
            reveal(j + 1),
            act.appear(`t.row.${j + 1}.label`),
          ),
        ),
    ],
  );
}

export function readings(
  times: number[],
  gap: number,
  stop: number,
  missing: boolean,
) {
  const first = times[0]!,
    last = times.at(-1)!;
  const line = numberLine({
    min: first,
    max: last + gap,
    step: 1,
    labels: "none",
  }).id("time");
  times.forEach((t) =>
    line.mark(t, { color: "accent", label: t === first || t === last }),
  );
  line.mark(last + gap, { open: true, color: "warm", label: true });
  return line.scene({
    title: "Recorded minutes and the first excluded reading",
    steps: [
      lessonStep(
        `The first dot is minute ${first}. Each tick is a minute. Advance ${gap} ticks between readings.`,
        act.highlight("time.mark.0"),
      ),
      lessonStep(
        `Every solid dot is an input. There are ${times.length} readings through minute ${stop}.`,
        ...list(times.length - 1, (i) => act.appear(`time.mark.${i + 1}`)),
      ),
      lessonStep(
        `The open circle at ${last + gap} falls after the stop at ${stop}. The last recorded minute is ${last}.`,
        act.appear(`time.mark.${times.length}`),
        act.highlight(`time.mark.${times.length - 1}`),
      ),
      ...(missing
        ? [
            lessonStep(
              `Counting both ends gives $${stop}-${first}+1=${stop - first + 1}$ whole minutes. Remove the ${times.length} recorded minutes. That leaves ${stop - first + 1 - times.length} missing minutes.`,
              ...list(times.length, (i) => act.highlight(`time.mark.${i}`)),
            ),
          ]
        : []),
    ],
  });
}

export function copies(
  start: number,
  ratio: number,
  second: number,
  fourth: number,
  multiplier: boolean,
) {
  const rows: Entry[] = [
    [2, second, "—"],
    [3, second * ratio, ratio],
    [4, fourth, ratio],
  ];
  const steps = [
    lessonStep(
      `Rounds 2 and 4 are two steps apart. Their ratio $${fourth}\\div ${second}=${ratio ** 2}$ covers both steps.`,
      focus(0, 0),
      focus(2, 0),
    ),
    lessonStep(
      `Use the same positive factor twice. Since $${ratio}\\times ${ratio}=${ratio ** 2}$, multiply by ${ratio} per round. Check the middle count, $${second}\\times ${ratio}=${second * ratio}$.`,
      reveal(1),
      reveal(2, 1),
    ),
  ];
  if (!multiplier) {
    rows.unshift([0, start, "—"], [1, start * ratio, ratio]);
    rows[2]![2] = ratio;
    steps[0] = lessonStep(steps[0]!.caption, focus(2, 0), focus(4, 0));
    steps[1] = lessonStep(steps[1]!.caption, reveal(3), reveal(4, 1));
    steps.push(
      lessonStep(
        `Work back two rounds. Divide ${second} by ${ratio} to get ${start * ratio}, then divide again to get the starting count of ${start}.`,
        reveal(2, 1),
        reveal(1),
        reveal(0),
      ),
    );
  }
  return ledger(
    "Finding the one-round factor",
    "Round",
    ["Designs", "Factor"],
    rows,
    multiplier ? [1, 1] : [0, 0],
    steps,
  );
}
