import { act, lessonStep as cue, table } from "./scene/author";
import type { Element, Point } from "./scene/spec";
import { bars, drawing, line, mark } from "./discrete-visual";

const { appear, highlight, trace } = act;
const total = (ns: number[]) => ns.reduce((sum, value) => sum + value, 0);
const row = (label: string, ...cells: (number | string)[]) => ({
  label,
  cells,
});
const showColumn = (rows: unknown[], column: number) =>
  rows.map((_, i) => appear(`t.cell.${i}.${column}`));

export function approval(voters: number[], first: boolean) {
  const rankings = [
    ["Oak", "Pine", "Elm"],
    ["Elm", "Oak", "Pine"],
    ["Pine", "Elm", "Oak"],
    ["Oak", "Elm", "Pine"],
  ];
  const rows = rankings.map((rank, i) => row(String(voters[i]), ...rank));
  const cells: [number, number][] = rankings.map((rank, i) => [
    i,
    rank.indexOf("Oak"),
  ]);
  const included = cells.filter(([, j]) => j < (first ? 1 : 2)).map(([i]) => i);
  const counts = included.map((i) => voters[i]!);
  return table({
    corner: "Voters",
    columns: ["First", "Next", "Last"],
    rows,
    highlight: { cells, rows: included },
  })
    .id("t")
    .scene({
      title: "Which groups count for Oak?",
      steps: [
        cue(
          "Each row represents the number of voters on its left. Find Oak in each ranking.",
          appear("t.mark", true),
        ),
        cue(
          first
            ? "For first choices, keep only the rows with Oak in the first column."
            : "Each voter approves two candidates. Keep every row with Oak in the first or second column.",
          ...included.map((i) => appear(`t.band.row.${i}`)),
        ),
        cue(
          `Count the voters in the selected rows. Oak gets $${counts.join("+")}=${total(counts)}$ ${first ? "first choices" : "approvals"}.`,
          ...included.map((i) => highlight(`t.row.${i}.label`)),
        ),
      ],
    });
}

export function cycle(voters: number[], rankings: string[][], last: boolean) {
  const names = ["Oak", "Elm", "Pine"];
  const points: Point[] = [
    [0, 80],
    [108, -70],
    [-108, -70],
  ];
  const labels: Point[] = [
    [85, 15],
    [0, -102],
    [-85, 15],
  ];
  const parts: Element[] = names.map((s, i) => mark(points[i]!, s));
  const comparisons = names.map((winner, i) => {
    const j = (i + 1) % 3;
    const loser = names[j]!;
    const forWinner = rankings.map((r) => r.indexOf(winner) < r.indexOf(loser));
    const votes = voters.filter((_, i) => forWinner[i]),
      against = voters.filter((_, i) => !forWinner[i]);
    const margin = total(votes) - total(against);
    const p = points[i]!,
      q = points[j]!;
    const inset = (a: Point, b: Point): Point => [
      a[0] + (b[0] - a[0]) * 0.19,
      a[1] + (b[1] - a[1]) * 0.19,
    ];
    parts.push(
      {
        type: "segment",
        id: `win${i}`,
        from: inset(p, q),
        to: inset(q, p),
        arrow: "end",
        stroke: "accent",
        width: 3,
      },
      mark(labels[i]!, `+${margin}`, "warm", `margin${i}`),
    );
    return { winner, loser, votes, against, margin };
  });
  const i = last ? 2 : 0;
  const { winner, loser, votes, against, margin } = comparisons[i]!;
  const other = comparisons.flatMap((_, j) => (i === j ? [] : [j]));
  return drawing(
    "Each arrow points from the winner to the loser. Its number is the winning margin.",
    parts,
    [
      cue(
        `Compare ${winner} with ${loser} on each ballot. The groups ranking ${winner} higher give $${votes.join("+")}=${total(votes)}$ votes.`,
        trace(`win${i}`),
      ),
      cue(
        `The other ${total(against)} voters prefer ${loser}. Subtract to find the margin, $${total(votes)}-${total(against)}=${margin}$.`,
        appear(`margin${i}`),
      ),
      cue(
        `Repeat for the remaining pairs. Oak beats Elm, Elm beats Pine and Pine beats Oak. The requested margin for ${winner} over ${loser} is ${margin}.`,
        ...other.flatMap((j) => [trace(`win${j}`), appear(`margin${j}`)]),
        highlight(`margin${i}`),
      ),
    ],
    comparisons
      .map(
        ({ winner, loser, margin }) => `${winner} beats ${loser} by ${margin}.`,
      )
      .join(" "),
  );
}

export function runoff(o: number, p: number, k: number, final: boolean) {
  if (!final)
    return bars(
      "First choices before any transfer",
      [
        ["Oak", o],
        ["Pine", p],
        ["Elm", k],
      ],
      [
        `Oak starts with ${o} first choices.`,
        `Pine has ${p} first choices. Compare these two totals before any transfer.`,
        `Elm has ${k}, fewer than Pine. These ballots still count for Elm at this stage.`,
        `Subtract the runner-up’s total from the leader’s. Oak leads by $${o}-${p}=${o - p}$.`,
      ],
    );
  const rows = [
    row("Oak", o, 0, o),
    row("Pine", p, `+${k}`, p + k),
    row("Elm", k, -k, 0),
  ];
  return table({
    id: "t",
    columns: ["Before", "Shift", "After"],
    rows,
    highlight: {
      cells: [
        [1, 1],
        [2, 1],
      ],
      rows: [1],
    },
  }).scene({
    title: "Transfer Elm’s ballots once and check the new leader",
    steps: [
      cue(
        `Oak leads with ${o} first choices. Elm’s ${k} voters all rank Pine next.`,
        highlight("t.cell.2.0"),
      ),
      cue(
        `Subtract ${k} from Elm and add ${k} to Pine. No ballot moves to Oak.`,
        ...showColumn(rows, 1),
        appear("t.mark"),
      ),
      cue(
        `Pine finishes with $${p}+${k}=${p + k}$. Oak stays at ${o}. Pine’s winning margin is $${p + k}-${o}=${p + k - o}$.`,
        ...showColumn(rows, 2),
        appear("t.band.row.1"),
      ),
    ],
  });
}

export function pivotal(
  groups: number[],
  w: number,
  q: number,
  delegate: boolean,
) {
  const member = delegate ? "delegate" : "chair";
  const labels = [
    "Neither",
    "Treasurer",
    delegate ? "Chair" : "Delegate",
    "Both",
  ];
  const rows = groups.map((v, i) => row(labels[i]!, v, v + w));
  const hits = groups.flatMap((v, i) => (v < q && v + w >= q ? [i] : []));
  return table({
    id: "t",
    corner: "Others",
    columns: ["Without", "With"],
    rows,
    highlight: { rows: hits },
  }).scene({
    title: `Which groups need the ${member} to reach ${q} votes?`,
    steps: [
      cue(
        `List all groups of the other two members. Include the empty group. A group already at ${q} can pass the proposal alone.`,
        ...showColumn(rows, 0),
      ),
      cue(
        `Add the ${member}’s ${w} ${w === 1 ? "vote" : "votes"} to every row. Compare each new total with ${q}.`,
        ...showColumn(rows, 1),
      ),
      cue(
        hits.length
          ? `Keep rows that start below ${q} and finish at or above ${q}. Count each row once, even for equal totals. The count is ${hits.length}.`
          : `No row crosses the threshold of ${q}. The ${member} is pivotal in zero winning coalitions.`,
        ...(hits.length
          ? hits.map((i) => appear(`t.band.row.${i}`))
          : [highlight("t.column.0"), highlight("t.column.1")]),
      ),
    ],
  });
}

export function blocs(
  n: number,
  v: number,
  a: number,
  q: number,
  need: number,
  gap: number,
  short: boolean,
) {
  if (short)
    return bars(
      "Votes needed and votes available without the first group",
      [
        ["Needed", q],
        ["Others", n * v],
      ],
      [
        `The motion needs ${q} votes. Set aside the first group’s ${a} votes.`,
        `The other ${n} groups can supply $${n}\\times ${v}=${n * v}$ votes together.`,
        gap
          ? `Their shortfall is $${q}-${n * v}=${gap}$ votes.`
          : `The others already reach ${q}. The shortfall is zero.`,
      ],
      q,
    );
  const justBelow = a + (need - 1) * v;
  return bars(
    "Find the first group count to reach the dashed line",
    [
      [`+${need - 1}`, justBelow],
      [`+${need}`, justBelow + v],
    ],
    [
      `The first group needs $${q}-${a}=${q - a}$ more votes. Divide by ${v} and round up. Try one fewer group first. Adding ${need - 1} whole ${need === 2 ? "group" : "groups"} gives just ${justBelow} votes.`,
      `One more whole group adds ${v} votes, bringing the total to $${justBelow}+${v}=${justBelow + v}$.`,
      `The dashed line marks ${q}. The first total falls short and the second passes. The minimum number of additional groups is ${need}.`,
    ],
    q,
  );
}

// A single scale across all rows. Keep values outside the bars so a small
// remainder or cash payment can be represented at its true width.
const strip = (
  id: string,
  x: number,
  y: number,
  width: number,
  fill: "accent" | "warm" | "gold",
): Element => ({
  type: "rect",
  id,
  at: [x, y - 8],
  size: [width, 16],
  fill,
  stroke: fill,
  width: 0.5,
});

export function inheritance(
  big: number,
  small: number,
  x: number,
  net: boolean,
) {
  const fair = small + x;
  const scale = (v: number) => (174 * v) / big;
  const parts: Element[] = [
    mark([-56, 66], "Bicycle"),
    mark([-56, 26], "Camera"),
    mark([-56, -26], "Owner 1"),
    mark([-56, -66], "Owner 2"),
    mark([214, 66], String(big)),
    mark([214, 26], String(small)),
    mark([214, -26], String(fair), "ink", "share1"),
    mark([214, -66], String(fair), "ink", "share2"),
    strip("bike", 0, 66, scale(fair), "accent"),
    strip("payment", scale(fair), 66, scale(x), "gold"),
    strip("camera", 0, 26, scale(small), "warm"),
    strip("afterBike", 0, -26, scale(fair), "accent"),
    strip("afterCamera", 0, -66, scale(small), "warm"),
    strip("received", scale(small), -66, scale(x), "gold"),
    line([scale(fair), -84], [scale(fair), 86], "half", "ink", 1.5, true),
  ];
  return drawing(
    "Divide the value equally in dollars",
    parts,
    [
      cue(
        `The bicycle and camera together are worth $${big}+${small}=${big + small}$ dollars. Owner 1 keeps the bicycle. Owner 2 keeps the camera.`,
        highlight("bike"),
        highlight("camera"),
      ),
      cue(
        `The line marks half the estate, $${big + small}\\div 2=${fair}$ dollars. The bicycle exceeds it by $${big}-${fair}=${x}$.`,
        appear("half"),
        highlight("payment"),
      ),
      cue(
        `Owner 1 pays ${x} dollars to owner 2. Now $${big}-${x}=${small}+${x}=${fair}$. ${net ? `Each net share is ${fair} dollars.` : `The payment is ${x} dollars.`}`,
        appear("afterBike"),
        appear("afterCamera"),
        appear("received"),
        appear("share1"),
        appear("share2"),
        highlight("received"),
      ),
    ],
    `Before payment the values are ${big} and ${small} dollars. After the transfer of ${x} dollars each owner has ${fair} dollars.`,
  );
}

export function payroll(
  n: number,
  fixed: number,
  cap: number,
  q: number,
  gap: number,
  left: boolean,
) {
  const room = cap - fixed;
  const scale = (v: number) => (174 * v) / room;
  const parts: Element[] = [
    mark([-56, 50], "Room"),
    mark([-56, 0], "Offers"),
    mark([-56, -50], "Unused"),
    mark([214, 50], String(room), "ink", "room"),
    mark([214, 0], String(n * q), "ink", "outlay"),
    mark([214, -50], String(gap), "ink", "rest"),
    strip("available", 0, 50, 174, "accent"),
    ...Array.from({ length: n }, (_, i) =>
      strip(`offer${i}`, scale(i * q), 0, scale(q), i % 2 ? "warm" : "accent"),
    ),
    ...(gap ? [strip("remainder", 0, -50, scale(gap), "gold")] : []),
  ];
  return drawing(
    "Equal offers in millions of dollars",
    parts,
    [
      cue(
        `After existing commitments, $${cap}-${fixed}=${room}$ million is available for ${n} players.`,
        appear("room"),
        appear("available"),
      ),
      cue(
        `Divide by ${n} and keep whole millions. Each block is ${q} million. Show one block for each player.`,
        ...Array.from({ length: n }, (_, i) => appear(`offer${i}`)),
      ),
      cue(
        `Together the offers use $${n}\\times ${q}=${n * q}$ million. The remainder is $${room}-${n * q}=${gap}$ million.`,
        appear("outlay"),
        appear("rest"),
        ...(gap ? [appear("remainder")] : []),
      ),
      cue(
        `A raise of one million each needs ${n} million. ${left ? `The unused amount is ${gap} million.` : `The largest equal offer is ${q} million per player.`}`,
        highlight(left ? "rest" : "outlay"),
      ),
    ],
    `The available ${room} million covers ${n} equal blocks of ${q} million. The unused amount is ${gap} million.`,
  );
}

export function power(
  weights: number[],
  names: string[],
  quota: number,
  swings: number[],
  who: number,
  answer: number,
) {
  // Each row is a winning coalition. A column removes one member at a time,
  // so counting marked cells by column independently recovers every swing.
  const coalitions = Array.from({ length: 7 }, (_, i) => i + 1).map((mask) =>
    weights.flatMap((_, i) => (mask & (1 << i) ? [i] : [])),
  );
  const cells: [number, number][] = [];
  const rows = coalitions
    .flatMap((group) => {
      const count = total(group.map((i) => weights[i]!));
      if (count < quota) return [];
      return [
        {
          label:
            group.length === 3 ? "All" : group.map((i) => names[i]).join("+"),
          count,
          group,
        },
      ];
    })
    .map(({ label, count, group }, r) =>
      row(
        label,
        ...weights.map((w, i) => {
          if (!group.includes(i)) return "—";
          if (count - w < quota) cells.push([r, i]);
          return count - w;
        }),
      ),
    );
  const all = total(swings);
  return table({
    id: "t",
    corner: "Group",
    columns: names,
    rows,
    highlight: { cells, columns: [who] },
  }).scene({
    title: "Votes left after removing the named member from a winning group",
    steps: [
      cue(
        `Each row starts with at least ${quota} votes. Each column removes the person named above it. A dash means that person was absent.`,
        appear("t.cell", true),
      ),
      cue(
        `Circle every remaining total below ${quota}. Each circle marks a swing. The three columns contain $${swings.join("+")}=${all}$ swings.`,
        appear("t.mark", true),
      ),
      cue(
        `${names[who]} has ${swings[who]} of the ${all} swings. That gives $100\\times ${swings[who]}/${all}=${answer}$ percent.`,
        appear(`t.band.column.${who}`),
        highlight(`t.column.${who}`),
      ),
    ],
  });
}
