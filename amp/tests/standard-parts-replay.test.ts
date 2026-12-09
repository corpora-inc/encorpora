import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { generateProblem } from "../src/math/engine";

// Captured from the trunk before adding these tasks. Hash includes stored ids.
const baseline: [string, number, string][] = [
  [
    "point-on-signed-grid",
    1,
    "65742ef42dcf543a2ef937a202b9c9a3a62450f79ac6ddbe87a6767f87a5676f",
  ],
  [
    "count-objects",
    1,
    "f606399acaa989aa947e7659aced94187ff37c06ce1740e2980a36165313e00c",
  ],
  [
    "count-objects",
    2,
    "e6946122ccdc633e32ad39f802823d6292a8c611766dc4e5fc2481c197ca0f26",
  ],
  [
    "statistical-question-distribution-answer",
    1,
    "3c88ac84c6bdefc83294cd7d540d3cb8d07b25e23013c2567ec486419a0b7b28",
  ],
  [
    "fraction-equivalence-choice",
    1,
    "856f52bb11e7b9845c9fbfd281239679e3c01dcc6691ecf49fdf4b339ab07456",
  ],
];
test("standard-part variants preserve all five historical versions over 200 seeds, including ids", () => {
  for (const [id, version, expected] of baseline) {
    const cases = Array.from({ length: 200 }, (_, i) =>
      generateProblem(id, `parts-replay-${i}`, version),
    );
    assert.equal(
      createHash("sha256").update(JSON.stringify(cases)).digest("hex"),
      expected,
      `${id} v${version}`,
    );
  }
});
