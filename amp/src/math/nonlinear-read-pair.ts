import type { TemplateMetadata } from "./contracts";
import { assemble, seeded, type Random } from "./algebra-one-kit";
import { f, graph } from "./scene/author";
import { defineAxis } from "./variation/axes";
import {
  q,
  qAbs,
  qAdd,
  qCmp,
  qDiv,
  qEq,
  qMul,
  qNum,
  qSub,
  texQ,
  type Q,
} from "./nonlinear-rational";

/** Reading one coordinate stays the legacy task. Ordered pairs are new at version 2. */
export const readTaskAxes = {
  task: defineAxis("task", ["coordinate", "ordered-pair"] as const, {
    legacy: "coordinate",
    silentLegacy: true,
    since: 2,
    weights: [2, 3],
  }),
};

type CurveKind = "parabola" | "absolute";
type Pt = { x: Q; y: Q; why: string };

const slopes = [q(1), q(-1), q(2), q(-2), q(1, 2), q(-1, 2)];
const halfGrid = (v: Q) => v.d === 1 || v.d === 2;
const pair = (x: Q, y: Q) =>
  `$\\left(${texQ(x)}, ${texQ(y)}\\right)$`;
const same = (a: Pt, b: { x: Q; y: Q }) => qEq(a.x, b.x) && qEq(a.y, b.y);
const bothDiffer = (a: { x: Q; y: Q }, b: { x: Q; y: Q }) =>
  !qEq(a.x, b.x) && !qEq(a.y, b.y);
const hasHalf = (p: { x: Q; y: Q }) => p.x.d !== 1 || p.y.d !== 1;
const integerPoint = (p: { x: Q; y: Q }) => p.x.d === 1 && p.y.d === 1;

function lineY(m: Q, b: number, x: Q): Q {
  return qAdd(qMul(m, x), q(b));
}
function parabolaY(a: Q, h: Q, k: Q, x: Q): Q {
  const d = qSub(x, h);
  return qAdd(qMul(a, qMul(d, d)), k);
}
function absY(s: Q, h: Q, k: Q, x: Q): Q {
  const d = qSub(x, h);
  return qAdd(qMul(s, qAbs(d)), k);
}

type Model = {
  curve: CurveKind;
  m: Q;
  b: number;
  h: Q;
  k: Q;
  a: Q;
  points: { x: Q; y: Q }[];
};

function onCurve(model: Model, x: Q, y: Q) {
  const at =
    model.curve === "parabola"
      ? parabolaY(model.a, model.h, model.k, x)
      : absY(model.a, model.h, model.k, x);
  return qEq(at, y) && qEq(lineY(model.m, model.b, x), y);
}

function tryParabola(r: Random): Model | null {
  const aChoices = [q(1), q(-1), q(1, 2), q(-1, 2)];
  const a = aChoices[r(0, aChoices.length - 1)]!;
  const m = slopes[r(0, slopes.length - 1)]!;
  if (a.d === 1 && m.d === 2) return null;
  const halves = r(0, 1) === 0;
  const tangent = r(0, 3) === 0;
  const pick = () => (halves ? q(2 * r(-6, 5) + 1, 2) : q(r(-6, 6)));
  const x1 = pick();
  const x2 = tangent ? x1 : pick();
  if (!tangent && qEq(x1, x2)) return null;
  if (!tangent && qCmp(qAbs(qSub(x1, x2)), q(2)) < 0) return null;
  const h = qSub(qDiv(qAdd(x1, x2), q(2)), qDiv(m, qMul(q(2), a)));
  if (!halfGrid(h) || qCmp(qAbs(h), q(5)) > 0) return null;
  const b = r(-6, 6);
  const k = qAdd(qMul(a, qSub(qMul(x1, x2), qMul(h, h))), q(b));
  if (!halfGrid(k) || qCmp(qAbs(k), q(5)) > 0) return null;
  const ys = [lineY(m, b, x1), lineY(m, b, x2)];
  if (ys.some((y) => !halfGrid(y) || qCmp(qAbs(y), q(10)) > 0)) return null;
  if (halves) {
    if (integerPoint({ x: x1, y: ys[0]! }) && integerPoint({ x: x2, y: ys[1]! }))
      return null;
  } else if (ys.some((y) => y.d !== 1)) return null;
  const points = tangent
    ? [{ x: x1, y: ys[0]! }]
    : [
        { x: x1, y: ys[0]! },
        { x: x2, y: ys[1]! },
      ].sort((p, u) => qCmp(p.x, u.x));
  for (const pt of points)
    if (!qEq(parabolaY(a, h, k, pt.x), pt.y)) return null;
  return { curve: "parabola", m, b, h, k, a, points };
}

function rayX(
  s: Q,
  h: Q,
  k: Q,
  m: Q,
  b: number,
  side: "left" | "right",
): Q | "infinite" | null {
  if (side === "right") {
    const denom = qSub(s, m);
    const rhs = qAdd(qSub(q(b), k), qMul(s, h));
    if (denom.n === 0) return rhs.n === 0 ? "infinite" : null;
    const x = qDiv(rhs, denom);
    return qCmp(x, h) < 0 ? null : x;
  }
  const denom = qAdd(s, m);
  const rhs = qSub(qAdd(qMul(s, h), k), q(b));
  if (denom.n === 0) return rhs.n === 0 ? "infinite" : null;
  const x = qDiv(rhs, denom);
  return qCmp(x, h) > 0 ? null : x;
}

function tryAbsolute(r: Random): Model | null {
  const arms = [q(1), q(-1), q(2), q(-2)];
  const s = arms[r(0, arms.length - 1)]!;
  const halves = r(0, 1) === 0;
  const h = halves ? q(2 * r(-4, 3) + 1, 2) : q(r(-5, 5));
  const k = halves ? q(2 * r(-4, 3) + 1, 2) : q(r(-5, 5));
  const m = slopes[r(0, slopes.length - 1)]!;
  const b = r(-6, 6);
  const hits: { x: Q; y: Q }[] = [];
  for (const side of ["left", "right"] as const) {
    const x = rayX(s, h, k, m, b, side);
    if (x === "infinite") return null;
    if (!x) continue;
    // A crossing that is not on a tick or halfway between ticks is still
    // visible, so it cannot be left out of a "one point" or "two points" count.
    if (!halfGrid(x)) return null;
    const y = lineY(m, b, x);
    // A far crossing is still a crossing. Hide neither it nor a prompt that
    // would call the other meeting "the" point.
    if (!halfGrid(y) || qCmp(qAbs(y), q(12)) > 0 || qCmp(qAbs(x), q(10)) > 0)
      return null;
    if (!qEq(absY(s, h, k, x), y)) continue;
    if (!hits.some((p) => qEq(p.x, x) && qEq(p.y, y))) hits.push({ x, y });
  }
  if (hits.length < 1 || hits.length > 2) return null;
  if (!halves && hits.some((p) => !integerPoint(p))) return null;
  if (halves && hits.every(integerPoint)) return null;
  hits.sort((p, u) => qCmp(p.x, u.x));
  if (hits.length === 2 && qCmp(qAbs(qSub(hits[0]!.x, hits[1]!.x)), q(1)) < 0)
    return null;
  return { curve: "absolute", m, b, h, k, a: s, points: hits };
}

function candidates(model: Model, target: { x: Q; y: Q }, integer: boolean): Pt[] {
  const out: Pt[] = [];
  const push = (x: Q, y: Q, why: string) => {
    if (!halfGrid(x) || !halfGrid(y)) return;
    if (qCmp(qAbs(x), q(9)) > 0 || qCmp(qAbs(y), q(11)) > 0) return;
    if (integer && (x.d !== 1 || y.d !== 1)) return;
    const pt = { x, y, why };
    if (same(pt, target) || onCurve(model, x, y)) return;
    if (out.some((p) => same(p, pt))) return;
    out.push(pt);
  };
  push(
    model.h,
    model.k,
    model.curve === "parabola"
      ? "This is the turning point of the curve. The line does not go through it."
      : "This is the corner of the V-shaped graph. The line does not go through it.",
  );
  push(q(0), q(model.b), "This is where the line meets the vertical axis.");
  if (model.m.n !== 0) {
    const xInt = qDiv(q(-model.b), model.m);
    if (halfGrid(xInt))
      push(xInt, q(0), "This is where the line meets the horizontal axis.");
  }
  const curveAtZero =
    model.curve === "parabola"
      ? parabolaY(model.a, model.h, model.k, q(0))
      : absY(model.a, model.h, model.k, q(0));
  if (halfGrid(curveAtZero))
    push(q(0), curveAtZero, "This is where the curve meets the vertical axis.");
  if (model.points.length === 2) {
    const [left, right] = model.points;
    push(
      left!.x,
      right!.y,
      "This pairs the horizontal coordinate of one meeting point with the vertical coordinate of the other.",
    );
  }
  if (!qEq(target.x, q(0)))
    push(
      qNeg(target.x),
      target.y,
      "This changes the sign of the horizontal coordinate.",
    );
  return out;
}

function qNeg(v: Q): Q {
  return q(-v.n, v.d);
}

function chooseThree(pool: Pt[], target: { x: Q; y: Q }): Pt[] | null {
  const both = pool.filter((p) => bothDiffer(p, target));
  const rest = pool.filter((p) => !bothDiffer(p, target));
  const ordered = [...both, ...rest];
  if (ordered.length < 3) return null;
  const picked: Pt[] = [];
  const wantHalf = hasHalf(target);
  for (const pt of ordered) {
    if (picked.length === 3) break;
    picked.push(pt);
  }
  if (picked.length < 3) return null;
  if (!picked.some((p) => bothDiffer(p, target))) return null;
  if (wantHalf && !picked.some(hasHalf)) {
    const extra = ordered.find((p) => hasHalf(p) && !picked.some((q) => same(q, p)));
    if (!extra) return null;
    picked[2] = extra;
  }
  if (!wantHalf && picked.some(hasHalf)) return null;
  if (new Set(picked.map((p) => pair(p.x, p.y))).size !== 3) return null;
  return picked;
}

function buildModel(r: Random): { model: Model; ask: "only" | "smaller" | "larger"; wrong: Pt[] } | null {
  const model = r(0, 1) === 0 ? tryParabola(r) : tryAbsolute(r);
  if (!model) return null;
  const ask =
    model.points.length === 1 ? "only" : r(0, 1) === 0 ? "smaller" : "larger";
  const target =
    ask === "larger" ? model.points[model.points.length - 1]! : model.points[0]!;
  const integer = integerPoint(target);
  const wrong = chooseThree(candidates(model, target, integer), target);
  if (!wrong) return null;
  return { model, ask, wrong };
}

function windowFor(model: Model, wrong: Pt[]) {
  // Two units past the vertex on each side, so a V or a parabola does not
  // look like a straight line when the crossing sits on only one arm.
  const xs = [
    q(0),
    qSub(model.h, q(2)),
    qAdd(model.h, q(2)),
    ...model.points.map((p) => p.x),
    ...wrong.map((p) => p.x),
  ];
  const ys = [
    q(0),
    qSub(model.k, q(2)),
    qAdd(model.k, q(2)),
    ...model.points.map((p) => p.y),
    ...wrong.map((p) => p.y),
  ];
  const nums = (vs: Q[]) => vs.map(qNum);
  const lo = (vs: Q[]) => Math.floor(Math.min(-1, ...nums(vs))) - 1;
  const hi = (vs: Q[]) => Math.ceil(Math.max(1, ...nums(vs))) + 1;
  const x: [number, number] = [lo(xs), hi(xs)];
  const y: [number, number] = [lo(ys), hi(ys)];
  if (x[1] - x[0] > 22 || y[1] - y[0] > 24) return null;
  if (x[0] >= 0 || y[0] >= 0 || x[1] <= 0 || y[1] <= 0) return null;
  return { x, y };
}

export function buildReadPair(meta: TemplateMetadata, seed: string) {
  const r = seeded(`${meta.id}:read-pair`, seed);
  let drawn: ReturnType<typeof buildModel> = null;
  let frame: { x: [number, number]; y: [number, number] } | null = null;
  for (let attempt = 0; attempt < 500 && !frame; attempt++) {
    drawn = buildModel(r);
    if (!drawn) continue;
    frame = windowFor(drawn.model, drawn.wrong);
  }
  if (!drawn || !frame) throw new Error("No graph-reading system");
  const { model, ask, wrong } = drawn;
  const target =
    ask === "larger" ? model.points[model.points.length - 1]! : model.points[0]!;
  const curveName =
    model.curve === "parabola" ? "a parabola" : "an absolute-value graph";
  const meet =
    model.points.length === 1
      ? "They meet at one point."
      : "They meet at two points.";
  const question =
    ask === "only"
      ? "Which ordered pair is that point?"
      : `Which ordered pair is the meeting point with the ${ask} $x$-coordinate?`;
  const prompt = `The graph shows a straight line and ${curveName}. ${meet} ${question}`;
  const side = ask === "larger" ? "farther right" : "farther left";
  const explanation = [
    model.points.length === 1
      ? `The two graphs meet at one point. Read across to the horizontal axis first, then up or down to the vertical axis: ${pair(target.x, target.y)}.`
      : `The two graphs meet at two points. The meeting point ${side} has the ${ask} horizontal coordinate. That point is ${pair(target.x, target.y)}.`,
    wrong
      .map((pt) => `${pair(pt.x, pt.y)} is not that point. ${pt.why}`)
      .join(" "),
  ];
  const hint =
    ask === "only"
      ? `Find the one place the straight line and ${curveName} meet. Read the horizontal coordinate before the vertical one.`
      : `${curveName[0]!.toUpperCase()}${curveName.slice(1)} and the straight line meet twice. The ${ask} $x$-coordinate is the meeting point ${side}.`;
  const curveFn =
    model.curve === "parabola"
      ? f.vertex(qNum(model.a), qNum(model.h), qNum(model.k))
      : f.abs(qNum(model.a), qNum(model.h), qNum(model.k));
  const scene = graph({
    id: "g",
    x: frame.x,
    y: frame.y,
    grid: 1,
    tick: 1,
    aspect: 1,
  })
    .curve(curveFn, { color: "accent" })
    .curve(f.poly(qNum(model.m), model.b), { color: "warm", dash: "dash" })
    .scene({
      title: "A straight line and a curve on a coordinate plane.",
    });
  const built = assemble(
    meta,
    seed,
    {
      prompt,
      choices: [
        { label: pair(target.x, target.y), correct: true },
        ...wrong.map((pt) => ({ label: pair(pt.x, pt.y), feedback: pt.why })),
      ],
      hint,
      explanation,
      scene,
      tags: [
        "ordered-pair",
        model.curve,
        ask,
        hasHalf(target) ? "half" : "lattice",
      ],
    },
    r,
    "Solution",
  );
  built.problem.variant = {
    id: "ordered-pair",
    axes: { task: "ordered-pair", curve: model.curve },
  };
  return built;
}
