import { test } from "node:test";
import assert from "node:assert/strict";
import { generateProblem } from "../src/math/engine";
import type { PublicProblem } from "../src/math/contracts";

/* What a graph problem says about its grid is read against the grid drawn. */

const said = (text: string) => {
  const m =
    /Each grid square is (\d+) ([a-z]+?)s? wide and (\d+) ([a-z]+?)s? tall\./.exec(
      text,
    );
  return m && { x: Number(m[1]), xUnit: m[2]!, y: Number(m[3]), yUnit: m[4]! };
};

test("a line on scaled axes: the squares and the start are counted as drawn", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 200; i++) {
    const p = generateProblem("graph-linear-equation", `grid-${i}`);
    if (p.variant?.id !== "scaled-context") continue;
    const r = p.public.response;
    assert.ok(r.kind === "point-plot");
    const grid = said(p.public.prompt);
    assert.ok(grid, p.public.prompt);
    assert.equal(grid.x, r.grid.step);
    assert.equal(grid.y, r.grid.step);
    assert.ok(r.grid.xLabel.startsWith(grid.xUnit), r.grid.xLabel);
    const all = [p.public.prompt, p.hint, ...p.explanation].join(" ");
    assert.doesNotMatch(all, /gridline/);
    const start = Number(/= (\d+) [+-]/.exec(p.public.prompt)![1]);
    const up =
      /Each grid square is (\d+) [a-z]+ tall, so (\d+) [a-z]+ is (\d+) squares? up\./.exec(
        p.explanation.join(" "),
      );
    assert.ok(up, p.explanation.join(" "));
    assert.equal(Number(up[1]), r.grid.step);
    assert.equal(Number(up[2]), start);
    assert.equal(Number(up[3]) * r.grid.step, start);
    seen.add(`${start}/${r.grid.step}`);
  }
  assert.equal(seen.size, 4);
});

test("a rate read from a graph: across is x and up is y", () => {
  let checked = 0;
  const scan = (p: PublicProblem) => {
    if (p.figure?.kind !== "function-display" || !p.figure.graph) return;
    const grid = said(p.prompt);
    if (!grid) {
      assert.doesNotMatch(p.prompt, /gridline/);
      return;
    }
    const g = p.figure.graph;
    assert.equal(grid.x, g.xStep);
    assert.equal(grid.y, g.yStep);
    assert.ok(g.xLabel.startsWith(grid.xUnit), p.prompt);
    assert.ok(g.yLabel.startsWith(grid.yUnit), p.prompt);
    checked++;
  };
  for (let i = 0; i < 200; i++)
    scan(generateProblem("compare-function-rates", `grid-${i}`).public);
  assert.ok(checked >= 10, `${checked}`);
});

test("stored versions keep their words and answers", () => {
  for (const id of ["graph-linear-equation", "compare-function-rates"])
    for (let i = 0; i < 60; i++) {
      const old = generateProblem(id, `grid-${i}`, 2);
      const now = generateProblem(id, `grid-${i}`);
      assert.equal(now.public.templateVersion, 3, id);
      assert.equal(old.public.templateVersion, 2, id);
      assert.doesNotMatch(JSON.stringify(old), /Each grid square/);
      assert.equal(old.answer, now.answer);
      assert.deepEqual(old.public.response, now.public.response);
      assert.deepEqual(old.public.figure, now.public.figure);
    }
});
