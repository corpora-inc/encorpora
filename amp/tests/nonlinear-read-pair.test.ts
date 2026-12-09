import assert from "node:assert/strict";
import test from "node:test";
import katex from "katex";
import { generateProblem, gradeAnswer } from "../src/math/engine";
import { nonlinearSystemCase } from "../src/math/nonlinear-system-practice";
import {
  fixedHint,
  revealsAnswer,
  sample,
  unnamedGivens,
} from "./fixtures/hint-rules";

function value(tex: string) {
  const s = tex.replaceAll("−", "-").replace(/\s/g, "");
  const frac = s.match(/^(-?)\\frac\{(\d+)\}\{(\d+)\}$/);
  if (frac) {
    const n = Number(frac[2]) / Number(frac[3]);
    return frac[1] ? -n : n;
  }
  return Number(s);
}
function point(label: string) {
  const body = label.replaceAll("$", "").replaceAll("−", "-");
  const m = body.match(/\\left\((.+),(.+)\\right\)/);
  assert.ok(m, label);
  return [value(m[1]!), value(m[2]!)];
}

test("version 1 graph reading still asks for one coordinate with the equations shown", () => {
  for (let i = 0; i < 30; i++) {
    const p = generateProblem("nonlinear-system-read", `replay-snap:${i}`, 1);
    assert.equal(p.public.templateVersion, 1);
    assert.equal(p.variant, undefined);
    assert.match(p.public.prompt, /\$y = /);
    assert.match(p.public.prompt, /\$[xy]\$-coordinate/);
    assert.equal(p.public.response.kind, "number");
    assert.equal(gradeAnswer(p, p.answer), true);
  }
});

test("ordered pairs are read from the graph, with one correct choice", () => {
  const pos = [0, 0, 0, 0];
  let half = 0,
    lattice = 0,
    parabola = 0,
    absolute = 0,
    one = 0,
    two = 0,
    smaller = 0,
    larger = 0,
    low = 0,
    high = 0,
    mid = 0;
  const mistakes = new Map<string, number>();
  for (let i = 0; i < 2500 && pos.reduce((a, b) => a + b, 0) < 200; i++) {
    const built = nonlinearSystemCase("nonlinear-system-read", `read-pair:${i}`);
    if (built.problem.variant?.axes?.task !== "ordered-pair") continue;
    const p = generateProblem("nonlinear-system-read", `read-pair:${i}`);
    assert.equal(p.public.response.kind, "choice");
    assert.equal(p.public.prompt.includes("y ="), false);
    assert.equal(p.public.prompt.includes("equation"), false);
    const title = p.public.figure?.kind === "scene" ? p.public.figure.scene.title ?? "" : "";
    assert.equal(title.includes("="), false);
    const options = p.public.response.kind === "choice" ? p.public.response.options : [];
    assert.equal(options.length, 4);
    assert.equal(new Set(options.map((o) => o.label)).size, 4);
    const at = options.findIndex((o) => o.id === p.answer);
    assert.ok(at >= 0);
    pos[at]!++;
    assert.equal(gradeAnswer(p, p.answer), true);
    for (const option of options)
      if (option.id !== p.answer) assert.equal(gradeAnswer(p, option.id), false);
    const pts = options.map((o) => point(o.label));
    const key = pts[at]!;
    if (options[at]!.label.includes("frac")) half++;
    else lattice++;
    if (p.public.prompt.includes("absolute-value")) absolute++;
    else parabola++;
    if (p.public.prompt.includes("one point")) one++;
    else two++;
    if (p.public.prompt.includes("smaller")) smaller++;
    if (p.public.prompt.includes("larger")) larger++;
    const wrongPts = pts.filter((_, j) => j !== at);
    // One wrong pair at most shares a coordinate with the answer.
    assert.ok(
      wrongPts.filter((pt) => pt[0] === key[0] || pt[1] === key[1]).length <= 1,
      options.map((o) => o.label).join(" "),
    );
    // An answer off both axes is never the only pair without a zero.
    const onAxis = (pt: number[]) => pt[0] === 0 || pt[1] === 0;
    if (!onAxis(key)) assert.ok(wrongPts.some((pt) => !onAxis(pt)));
    for (const why of Object.values(p.choiceFeedback ?? {}))
      mistakes.set(why, (mistakes.get(why) ?? 0) + 1);
    const below = pts.filter((pt) => pt[0]! < key[0]!).length;
    const above = pts.filter((pt) => pt[0]! > key[0]!).length;
    if (below === 0) low++;
    else if (above === 0) high++;
    else mid++;
    if (options[at]!.label.includes("frac")) {
      const others = options.filter((o) => o.id !== p.answer);
      assert.ok(others.some((o) => o.label.includes("frac")));
    } else {
      assert.ok(options.every((o) => !o.label.includes("frac")));
    }
    for (const text of [
      p.public.prompt,
      p.hint,
      ...p.explanation,
      ...options.map((o) => o.label),
    ]) {
      assert.equal((text.match(/\$/g) ?? []).length % 2, 0, text);
      for (const m of text.matchAll(/\$([^$]+)\$/g))
        katex.renderToString(m[1]!, { throwOnError: true });
    }
    const graph = p.public.figure?.kind === "scene"
      ? p.public.figure.scene.elements.find((e) => e.type === "graph")
      : undefined;
    assert.ok(graph && graph.type === "graph");
    if (graph && graph.type === "graph") {
      assert.ok(graph.x[0] < 0 && graph.x[1] > 0);
      assert.ok(graph.y[0] < 0 && graph.y[1] > 0);
      assert.equal(graph.curves?.length, 2);
    }
  }
  const n = pos.reduce((a, b) => a + b, 0);
  assert.equal(n, 200);
  for (const count of pos) assert.ok(count / n < 0.45, pos.join(","));
  assert.ok(half > 40 && lattice > 40, `${half} half, ${lattice} lattice`);
  assert.ok(parabola > 40 && absolute > 40, `${parabola} parabola, ${absolute} absolute`);
  assert.ok(one > 30 && two > 30, `${one} one, ${two} two`);
  assert.ok(smaller > 15 && larger > 15, `${smaller} smaller, ${larger} larger`);
  assert.ok(low / n < 0.6 && high / n < 0.6, `x rank low ${low} high ${high} mid ${mid}`);
  // No one mistake is on offer in nearly every problem.
  for (const [why, count] of mistakes) assert.ok(count / n < 0.8, `${why} ${count}/${n}`);
});

test("reading hints do not name the ordered pair", () => {
  assert.equal(fixedHint("nonlinear-system-read"), false);
  assert.equal(unnamedGivens("nonlinear-system-read"), false);
  for (const p of sample("nonlinear-system-read"))
    assert.equal(revealsAnswer(p, false), false);
});
