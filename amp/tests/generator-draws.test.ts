import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { generatedProblemSchema } from "../src/math/contracts";
import { generateProblem, templates } from "../src/math/engine";

/**
 * Serving draws a problem, checks it against the problem contract and draws
 * again when the contract refuses it (src/server/servable-problem.ts). It
 * does not draw again when the generator throws: the learner gets an error.
 * A draw that fails once in a few thousand seeds is never seen by a test of
 * three seeds a type.
 *
 * A sweep of every type over 2,000 seeds (`sweep-0` to `sweep-1999`,
 * 2026-12-22) found two throws and one contract failure. This file holds
 * those seeds and a smaller sweep of every type.
 */
const SEEDS = 100;

type Failure = { type: string; seed: string; kind: string; message: string };

function failureOf(type: string, seed: string): Failure | null {
  try {
    const parsed = generatedProblemSchema.safeParse(
      generateProblem(type, seed),
    );
    if (parsed.success) return null;
    return {
      type,
      seed,
      kind: "contract",
      message: parsed.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; "),
    };
  } catch (error) {
    return {
      type,
      seed,
      kind: "throw",
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

// The versions these types had when the sweep ran, and the one that followed
// for digit-value-ratio. Each test below names its version, so a later
// version of a type does not touch it.
const labels = (type: string, seed: string, version: number) => {
  const response = generateProblem(type, seed, version).public.response;
  assert.ok(response.kind === "choice", `${type} ${seed}`);
  return response.options.map((option) => option.label);
};

test("the draws the 2,000-seed sweep found broken now print", () => {
  // A cost of 50 dollars marked up 50%: four wrong amounts were two.
  assert.equal(failureOf("percent-applications", "sweep-1172"), null);
  assert.deepEqual(labels("percent-applications", "sweep-1172", 1).sort(), [
    "100 dollars",
    "25 dollars",
    "50 dollars",
    "75 dollars",
  ]);
  // Four squares shaded on four rows: two wrong sums were one sum.
  assert.equal(failureOf("fraction-decompositions-select", "sweep-433"), null);
  assert.equal(
    new Set(labels("fraction-decompositions-select", "sweep-433", 3)).size,
    4,
  );
  // The hundred thousands and ten thousands places: a choice ran past 120
  // characters.
  for (const seed of ["sweep-283", "sweep-1479", "sweep-1691"]) {
    assert.equal(failureOf("digit-value-ratio", seed), null);
    for (const label of labels("digit-value-ratio", seed, 4))
      assert.match(
        label,
        /^The \$\d\$ in the (hundred|ten) thousands place has .+ the value of the \$\d\$ in the (hundred|ten) thousands place\.$/,
      );
  }
});

test("digit-value-ratio version 3 reprints what it printed", () => {
  // The digest of main's 2,000 version 3 draws before version 4 existed.
  const hash = createHash("sha256");
  for (let i = 0; i < 2000; i++)
    hash.update(
      JSON.stringify(generateProblem("digit-value-ratio", `sweep-${i}`, 3)),
    );
  assert.equal(
    hash.digest("hex"),
    "0def4363eb398fa1910906f2e5e276e12cefa6255e057e363ef067cd93461335",
  );
  // Version 4 changes only the sentence that did not fit.
  let changed = 0;
  for (let i = 0; i < 2000; i++) {
    const old = generateProblem("digit-value-ratio", `sweep-${i}`, 3);
    const now = generateProblem("digit-value-ratio", `sweep-${i}`, 4);
    const same =
      JSON.stringify({ ...old.public, templateVersion: 0 }) ===
      JSON.stringify({ ...now.public, templateVersion: 0 });
    if (!same) changed++;
  }
  assert.equal(changed, 3);
});

test("the repaired draws left every other seed's problem as it was", () => {
  // The digests of main's draws over the same 2,000 seeds, less the one
  // seed that threw there. Neither type took a new version: no problem that
  // printed has changed.
  for (const [type, version, thrown, digest] of [
    [
      "percent-applications",
      1,
      "sweep-1172",
      "9b68834cb41e9f7bed8344a0023cdf4178969ca78d866127714afa2df93607a3",
    ],
    [
      "fraction-decompositions-select",
      3,
      "sweep-433",
      "6ab9fe2f35d843539892013f603457eb04a7f00e90d472ce12cf4cdbe755c144",
    ],
  ] as const) {
    const hash = createHash("sha256");
    for (let i = 0; i < 2000; i++) {
      const seed = `sweep-${i}`;
      if (seed !== thrown)
        hash.update(JSON.stringify(generateProblem(type, seed, version)));
    }
    assert.equal(hash.digest("hex"), digest, type);
  }
});

test(`every problem type draws ${SEEDS} seeds with no throw and no contract failure`, () => {
  const failures: Failure[] = [];
  for (const template of templates)
    for (let i = 0; i < SEEDS; i++) {
      const failure = failureOf(template.id, `sweep-${i}`);
      if (failure) failures.push(failure);
    }
  assert.deepEqual(
    failures.slice(0, 20),
    [],
    `${failures.length} of ${templates.length * SEEDS} draws failed`,
  );
});
