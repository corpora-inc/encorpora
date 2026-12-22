import { chainFamily, dispatch, gcd, pick } from "./chain-kit";
import type { TemplateMetadata } from "./contracts";
import { cardSurface, need, type Card } from "./curriculum-gap-kit";
import { graph } from "./scene/author";
import { defineAxis, type Random } from "./variation/axes";

/**
 * Choose the shaded graph of a linear inequality or of a system of two
 * (HSA.REI.D.12). The four graphs cross two mistakes, so no graph is the one
 * the others have most in common with:
 * - one inequality: the right or the wrong side, each with the right or the
 *   wrong line style;
 * - a system: the overlap or a wrong region (both sides together, or one
 *   side flipped), each with the right or the swapped line styles.
 */
export const inequalityGraphChoiceTemplate: TemplateMetadata = {
  id: "inequality-graph-choice",
  version: 1,
  title: "Choose the graph of an inequality or a system",
  skillId: "inequality-regions",
  gradeBand: "9–12",
  requiredResponseCapability: "figure-choice-v1",
  requiredFigureCapability: "scenes-v1",
  description:
    "Choose the shaded graph of a linear inequality in two variables, or of a system of two, among graphs with the wrong side, the wrong line style, or both sides shaded instead of the overlap.",
  glossaryNoLink: ["side", "sides", "point", "points", "line", "lines"],
};

type Op = "<" | "<=" | ">" | ">=";
const OPS = ["<", "<=", ">", ">="] as const;
const texOp: Record<Op, string> = {
  "<": "<",
  "<=": "\\le",
  ">": ">",
  ">=": "\\ge",
};
const flip: Record<Op, Op> = { "<": ">", "<=": ">=", ">": "<", ">=": "<=" };
const restyle: Record<Op, Op> = { "<": "<=", "<=": "<", ">": ">=", ">=": ">" };
/** The points left out by an inequality, for shading a union in pieces. */
const outside: Record<Op, Op> = { "<": ">=", "<=": ">", ">": "<=", ">=": "<" };
const strict = (op: Op) => op === "<" || op === ">";
const styleOf = (op: Op) => (strict(op) ? "dashed" : "solid");

/** a·x + b·y (op) c, with the text it is printed as. */
interface Half {
  a: number;
  b: number;
  c: number;
  op: Op;
  tex: string;
  lineTex: string;
}
const holds = (h: Half, x: number, y: number) => {
  const left = h.a * x + h.b * y;
  return h.op === "<"
    ? left < h.c
    : h.op === "<="
      ? left <= h.c
      : h.op === ">"
        ? left > h.c
        : left >= h.c;
};
const say = (v: number) => (v < 0 ? `−${-v}` : `${v}`);
const pair = (x: number, y: number) => `(${say(x)}, ${say(y)})`;
const term = (c: number, v: string) =>
  c === 1 ? v : c === -1 ? `-${v}` : `${c}${v}`;
const plus = (text: string) =>
  text.startsWith("-") ? ` - ${text.slice(1)}` : ` + ${text}`;

const WINDOW = 6;
/** y (op) (num/den)x + k */
function slopeHalf(r: Random): Half {
  const [num, den] = pick(r, [
    [1, 1],
    [2, 1],
    [3, 1],
    [1, 2],
    [3, 2],
    [-1, 1],
    [-2, 1],
    [-3, 1],
    [-1, 2],
    [-3, 2],
  ] as const);
  const k = pick(r, [-4, -3, -2, -1, 1, 2, 3, 4]);
  const op = pick(r, OPS);
  const slope =
    den === 1
      ? term(num, "x")
      : `${num < 0 ? "-" : ""}\\frac{${Math.abs(num)}}{${den}}x`;
  const right = `${slope}${plus(String(k))}`;
  return {
    a: -num,
    b: den,
    c: k * den,
    op,
    tex: `y ${texOp[op]} ${right}`,
    lineTex: `y = ${right}`,
  };
}
/** Standard form with whole-number intercepts; b may be negative, where
 * "less than" is not "below". */
function standardHalf(r: Random): Half {
  const p = pick(r, [-5, -4, -3, -2, 2, 3, 4, 5]);
  const q = pick(r, [-5, -4, -3, -2, 2, 3, 4, 5]);
  // x/p + y/q = 1, cleared of fractions with a positive x coefficient.
  const g = gcd(p, q) * (q < 0 ? -1 : 1);
  const [a, b, c] = [q / g, p / g, (p * q) / g];
  const op = pick(r, OPS);
  const left = `${term(a, "x")}${plus(term(b, "y"))}`;
  return {
    a,
    b,
    c,
    op,
    tex: `${left} ${texOp[op]} ${c}`,
    lineTex: `${left} = ${c}`,
  };
}
function axisHalf(r: Random): Half {
  const v = pick(r, ["x", "y"] as const);
  const c = pick(r, [-3, -2, -1, 1, 2, 3]);
  const op = pick(r, OPS);
  return {
    a: v === "x" ? 1 : 0,
    b: v === "y" ? 1 : 0,
    c,
    op,
    tex: `${v} ${texOp[op]} ${c}`,
    lineTex: `${v} = ${c}`,
  };
}

/** Two whole-number points of the boundary that are in the window. */
function marks(h: Half): [[number, number], [number, number]] {
  const found: [number, number][] = [];
  for (let x = -WINDOW; x <= WINDOW; x++)
    for (let y = -WINDOW; y <= WINDOW; y++)
      if (h.a * x + h.b * y === h.c) found.push([x, y]);
  need(found.length >= 2);
  found.sort((s, t) => Math.hypot(...s) - Math.hypot(...t));
  return [found[0]!, found[1]!];
}
/** Which way the region lies from its line, read from the drawing. */
function way(h: Half): string {
  const up = h.op === ">" || h.op === ">=";
  if (h.b === 0) return up === h.a > 0 ? "right of" : "left of";
  return up === h.b > 0 ? "above" : "below";
}
const drawn = (h: Half) =>
  h.b === 0
    ? `${styleOf(h.op)} vertical line at x = ${say(h.c)}`
    : h.a === 0
      ? `${styleOf(h.op)} horizontal line at y = ${say(h.c)}`
      : `${styleOf(h.op)} line through ${marks(h)
          .map((p) => pair(...p))
          .join(" and ")}`;

type Piece = Half[];
const plane = () =>
  graph({
    x: [-WINDOW, WINDOW],
    y: [-WINDOW, WINDOW],
    grid: 1,
    tick: 2,
    aspect: 1,
    axisNames: ["x", "y"],
  });
/** Shade the pieces, then draw every boundary once, on top of the shading. */
function card(
  pieces: Piece[],
  boundaries: Half[],
  description: string,
  feedback?: string,
): Card {
  let plot = plane();
  for (const piece of pieces)
    plot = plot.shade(
      ...piece.map(({ a, b, c, op }) => ({ a, b, c, op, boundary: false })),
    );
  for (const { a, b, c, op } of boundaries)
    plot = plot.line(
      { a, b, c },
      { dash: strict(op) ? "dash" : "solid", color: "accent" },
    );
  return {
    description,
    scene: plot.scene({ width: 264, maxHeight: 280 }),
    ...(feedback ? { feedback } : {}),
  };
}

const oneCard = (h: Half, feedback?: string) =>
  card(
    [[h]],
    [h],
    `A ${drawn(h)}, shaded ${way(h)} the line.`,
    feedback,
  );
function systemCard(
  first: Half,
  second: Half,
  region: "overlap" | "union",
  feedback?: string,
): Card {
  const lines = `A ${drawn(first)} and a ${drawn(second)}`;
  const [one, two] = [
    `${way(first)} the first line`,
    `${way(second)} the second line`,
  ];
  return region === "overlap"
    ? card(
        [[first, second]],
        [first, second],
        `${lines}. Only the part both ${one} and ${two} is shaded.`,
        feedback,
      )
    : card(
        [[first], [second, { ...first, op: outside[first.op] }]],
        [first, second],
        `${lines}. Everything ${one}, and everything ${two}, is shaded.`,
        feedback,
      );
}

/** 0 compared with the constant, in the way the inequality is printed. */
function originSentence(h: Half): string {
  const ok = holds(h, 0, 0);
  const at = h.tex.startsWith("y ") && h.a !== 0
    ? `$0 ${texOp[h.op]} ${h.c / h.b}$`
    : `$0 ${texOp[h.op]} ${h.c}$`;
  return `Test $(0, 0)$ in $${h.tex}$. It gives ${at}, which is ${ok ? "true" : "false"}, so its solutions are on the side ${ok ? "with" : "away from"} $(0, 0)$.`;
}
const styleSentence = (h: Half) =>
  strict(h.op)
    ? `The sign in $${h.tex}$ has no "equal to", so points on the line $${h.lineTex}$ are not solutions. That line is dashed.`
    : `The sign in $${h.tex}$ includes "equal to", so points on the line $${h.lineTex}$ are solutions. That line is solid.`;

export const inequalityGraphChoice = chainFamily({
  template: inequalityGraphChoiceTemplate,
  axes: {
    task: defineAxis("task", ["one", "system"] as const),
    form: defineAxis("form", ["slope", "standard"] as const),
    /** What the wrong region of a system shows. */
    slip: defineAxis("slip", ["union", "side"] as const),
  },
  model: (r, axes) => {
    const make = axes.form === "slope" ? slopeHalf : standardHalf;
    const first = make(r);
    if (axes.task === "one") return { task: axes.task, first, second: null };
    const second = pick(r, [axisHalf, slopeHalf, standardHalf])(r);
    // One dashed and one solid line, crossing well inside the window.
    need(strict(first.op) !== strict(second.op));
    const det = first.a * second.b - second.a * first.b;
    need(det !== 0);
    const x = (first.c * second.b - second.c * first.b) / det;
    const y = (first.a * second.c - second.a * first.c) / det;
    need(Math.abs(x) <= 4 && Math.abs(y) <= 4);
    // Every region of the four is wide enough to see.
    for (const f of [first, { ...first, op: flip[first.op] }])
      for (const s of [second, { ...second, op: flip[second.op] }]) {
        let seen = 0;
        for (let i = -5; i <= 5; i++)
          for (let j = -5; j <= 5; j++)
            if (holds(f, i, j) && holds(s, i, j)) seen++;
        need(seen >= 8);
      }
    return { task: axes.task, first, second };
  },
  variant: (m) => m.task,
  render: (m, axes, r) => {
    const { first, second } = m;
    if (!second) {
      const other = { ...first, op: flip[first.op] };
      const side = `Test $(0, 0)$ in $${first.tex}$: it is ${holds(first, 0, 0) ? "a solution, so its side is shaded" : "not a solution, so the other side is shaded"}.`;
      const style = strict(first.op)
        ? `Points on the line do not make $${first.tex}$ true, so the line is dashed.`
        : `Points on the line make $${first.tex}$ true, so the line is solid.`;
      return cardSurface(r, {
        prompt: `Which graph shows the solutions of $${first.tex}$?`,
        label: "Choose the graph",
        noun: "Graph",
        correct: oneCard(first),
        wrong: [
          oneCard(other, `This graph shades the wrong side. ${side}`),
          oneCard(
            { ...first, op: restyle[first.op] },
            `The side is right, but the line style is wrong. ${style}`,
          ),
          oneCard(
            { ...other, op: restyle[other.op] },
            `Both the side and the line style are wrong. ${side} ${style}`,
          ),
        ],
        hint: `Decide first whether points on the line $${first.lineTex}$ are solutions. Then put $x = 0$ and $y = 0$ into $${first.tex}$ and see whether it is true.`,
        explanation: (name) => [
          `The line $${first.lineTex}$ is the boundary: it splits the plane into two sides. All the solutions off the line are on one side.`,
          styleSentence(first),
          originSentence(first),
          `${name} has ${strict(first.op) ? "a dashed" : "a solid"} line and shades that side.`,
        ],
      });
    }
    const swap = (h: Half): Half => ({ ...h, op: restyle[h.op] });
    const wrongSide = r(0, 1);
    const bent: [Half, Half] = wrongSide
      ? [first, { ...second, op: flip[second.op] }]
      : [{ ...first, op: flip[first.op] }, second];
    const good = wrongSide ? second : first;
    const styles = `Match each line with its own sign: $${first.lineTex}$ is ${styleOf(first.op)} and $${second.lineTex}$ is ${styleOf(second.op)}.`;
    const union = axes.slip === "union";
    const region = union
      ? "This graph shades every point that makes at least one inequality true. A solution of a system makes both true, so only the overlap is shaded."
      : `This graph is on the wrong side of $${good.lineTex}$. ${originSentence(good)}`;
    const wrongCard = (a: Half, b: Half, feedback: string) =>
      systemCard(a, b, union ? "union" : "overlap", feedback);
    const [w1, w2] = union ? [first, second] : bent;
    return cardSurface(r, {
      prompt: `Which graph shows the solutions of the system $${first.tex}$ and $${second.tex}$?`,
      label: "Choose the graph",
      noun: "Graph",
      correct: systemCard(first, second, "overlap"),
      wrong: [
        wrongCard(w1, w2, region),
        systemCard(
          swap(first),
          swap(second),
          "overlap",
          `The region is right, but the line styles are switched. ${styles}`,
        ),
        wrongCard(swap(w1), swap(w2), `${region} ${styles}`),
      ],
      hint: `Take one inequality at a time. For $${first.tex}$, decide whether its line is dashed or solid, then test $(0, 0)$ to find its side. Do the same for $${second.tex}$ and ask which points pass both.`,
      explanation: (name) => [
        "Each inequality has a boundary line and one side of solutions. Find the line style and the side for each one.",
        styleSentence(first),
        originSentence(first),
        styleSentence(second),
        originSentence(second),
        `A solution of the system makes both inequalities true, so only the overlap of the two sides is shaded. That is ${name}.`,
      ],
    });
  },
});

export const inequalityGraphChoiceTemplates = [
  inequalityGraphChoiceTemplate,
] as const;
export const generateInequalityGraphChoice = dispatch(
  inequalityGraphChoiceTemplates,
  {
    "inequality-graph-choice": (seed) =>
      inequalityGraphChoice.generate(seed).problem,
  },
);
