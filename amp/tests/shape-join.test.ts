import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  ShapeComposerResponse,
  ShapePlacement,
} from "../src/math/shape-composer";
import { shapePieces } from "../src/math/shape-composer-practice";
import {
  ShapeComposerAnswer,
  ShapeComposerInput,
} from "../src/web/ShapeComposerInput";

/** "Join pieces" joins: only the last step's Check hands the answer in. */
const stage = {
  prompt: "Fill the outline.",
  target: [{ x: 2, y: 1, fill: "full" as const }],
  tray: [{ ...shapePieces.T1, copies: 2 }],
};
const response: ShapeComposerResponse = {
  kind: "shape-composer",
  label: "Make a square",
  lattice: { w: 5, h: 4 },
  guessChance: 0.001,
  stages: [stage, stage],
};
const at = (copy: number, x: number, rot: ShapePlacement["rot"] = 0) => ({
  pieceId: "T1",
  copy,
  x,
  y: 1,
  rot,
  flip: false,
});
const fits = [at(0, 2), at(1, 2, 180)];
const sticksOut = [at(0, 2), at(1, 3, 180)];

function press(value: unknown, stageIndex: number) {
  const calls: string[] = [];
  const form = ShapeComposerAnswer({
    response,
    value: JSON.stringify(value),
    onChange: () => calls.push("change"),
    locked: false,
    sending: false,
    submit: () => calls.push("submit"),
    stageIndex,
    setStage: (n) => calls.push(`stage ${n}`),
    misfit: () => calls.push("misfit"),
  });
  form.props.onSubmit({ preventDefault() {} });
  return calls;
}

test("pieces that do not fit are not handed in by Join pieces", () => {
  assert.deepEqual(press([sticksOut, []], 0), ["misfit"]);
  assert.deepEqual(press([[at(0, 2)], []], 0), ["misfit"]);
});
test("pieces that fit join, and the last step's Check marks", () => {
  assert.deepEqual(press([fits, []], 0), ["stage 1"]);
  assert.deepEqual(press([fits, sticksOut], 1), ["submit"]);
  assert.deepEqual(press([fits, fits], 1), ["submit"]);
});
test("the board says what to move, in the instruction's own place", () => {
  const draw = (first: unknown, misfit: boolean) =>
    renderToStaticMarkup(
      createElement(ShapeComposerInput, {
        response,
        value: JSON.stringify([first, []]),
        onChange() {},
        locked: false,
        resolved: false,
        stageIndex: 0,
        setStage() {},
        misfit,
      }),
    );
  const line = (html: string) =>
    /<p class="shape-instruction"[^>]*>(.*?)<\/p>/.exec(html)![1];
  assert.equal(line(draw(sticksOut, false)), "Fill the outline.");
  assert.equal(
    line(draw(sticksOut, true)),
    "A piece sticks out. Move it inside the outline.",
  );
  assert.equal(
    line(draw([at(0, 2)], true)),
    "Part of the outline is still empty. Fill it, then join.",
  );
  assert.equal(
    line(draw([at(0, 2), at(1, 2)], true)),
    "Two pieces overlap. Move one of them.",
  );
});
