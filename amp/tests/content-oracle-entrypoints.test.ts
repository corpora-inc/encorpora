import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));

function python(args: string[]) {
  return spawnSync("python3", args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
}

const lastJson = (stdout: string) =>
  JSON.parse(stdout.trim().split("\n").at(-1)!);

test("linear-system content accepts standard-link facets and rejects untruthful ones", () => {
  // Through the central review, exactly as review:math runs it.
  const checked = python([
    "-c",
    `import json, runpy, sys
sys.path.insert(0, 'scripts')
runpy.run_path('scripts/independent-math-review.py')
import linear_system_math_oracle as o
print(json.dumps(o.review_linear_system_content()))`,
  ]);
  assert.equal(checked.status, 0, checked.stderr || checked.stdout);
  const report = lastJson(checked.stdout);
  // Two narrow facets plus each template's 8.EE.C.8 link.
  assert.ok(report.partialFacetBindings >= 4, checked.stdout);
  assert.ok(report.rejectedContentMutations >= 10, checked.stdout);
});

test("the rational content oracle's own entry point reviews clause variants", () => {
  const checked = python(["scripts/rational_content_oracle.py"]);
  assert.equal(checked.status, 0, checked.stderr || checked.stdout);
  const report = lastJson(checked.stdout);
  const variants = Object.values(report.clauseVariants as object);
  assert.ok(
    variants.some((count) => count > 0),
    checked.stdout,
  );
});
