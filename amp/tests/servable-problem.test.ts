import test from "node:test";
import assert from "node:assert/strict";
import { ZodError } from "zod";
import type { GeneratedProblem } from "../src/math/contracts";
import { generateProblem } from "../src/math/engine";
import { servableProblem } from "../src/server/servable-problem";

/** The server never serves a choice with nothing to choose: a draw that
 * breaks the problem contract is logged loudly and drawn again. */

const good = generateProblem("prism-volume-select", "servable:0");
const withOptions = (
  options: { id: string; label: string }[],
): GeneratedProblem => {
  const response = good.public.response;
  assert.equal(response.kind, "multi-select");
  return {
    ...good,
    public: { ...good.public, response: { ...response, options } },
  } as GeneratedProblem;
};
const broken = [
  withOptions([]),
  withOptions([
    { id: "option-a", label: " " },
    { id: "option-b", label: "Prism $B$" },
    { id: "option-c", label: "Prism $C$" },
  ]),
  withOptions([
    { id: "option-a", label: "Prism $A$" },
    { id: "option-b", label: "Prism $B$" },
  ]),
];

function logged<T>(run: () => T) {
  const lines: unknown[][] = [];
  const error = console.error;
  console.error = (...args: unknown[]) => void lines.push(args);
  try {
    return { result: run(), lines };
  } catch (failure) {
    return { failure, lines };
  } finally {
    console.error = error;
  }
}

test("a draw with no, blank or too few options is logged and drawn again", () => {
  for (const bad of broken) {
    const draws = [bad, good];
    let seeds = 0;
    const { result, lines } = logged(() =>
      servableProblem(
        "prism-volume-select",
        () => draws.shift()!,
        () => `seed-${seeds++}`,
      ),
    );
    assert.equal(result?.public.id, good.public.id);
    assert.equal(lines.length, 1);
    assert.match(String(lines[0]![0]), /prism-volume-select seed seed-0/);
  }
});

test("a template that never keeps the contract is a logged server error", () => {
  const { failure, lines } = logged(() =>
    servableProblem("prism-volume-select", () => broken[0]!),
  );
  assert.ok(failure instanceof Error);
  assert.ok(!(failure instanceof ZodError), "not read as a bad request");
  assert.match(failure.message, /prism-volume-select/);
  assert.equal(lines.length, 3);
});

test("a good draw is served as drawn", () => {
  const { result, lines } = logged(() =>
    servableProblem("prism-volume-select", () => good),
  );
  assert.deepEqual(result, good);
  assert.equal(lines.length, 0);
});
