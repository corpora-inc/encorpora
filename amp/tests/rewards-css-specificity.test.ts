/**
 * Rewards step practice's points chip aside without touching its rules for
 * anyone else (docs/rewards.md, "Practice"): where a live rule of Colorful's
 * skin is skipped while the rewards badge shows, the condition is wrapped in
 * `:where()`, so the rule's specificity is exactly what it was before
 * rewards existed and it wins and loses the same cascade.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const skin = readFileSync(
  new URL("../src/web/features/practice/celebration/skin.css", import.meta.url),
  "utf8",
);

test("the rewards condition on Colorful's live rules adds no specificity", () => {
  const conditions = [...skin.matchAll(/(:where\()?:not\(\[data-rewards-points\]\)/g)];
  assert.ok(conditions.length > 0, "skin.css names the rewards condition");
  for (const [condition] of conditions)
    assert.ok(
      condition.startsWith(":where("),
      `${condition} raises its rule's specificity: write :where(:not([data-rewards-points]))`,
    );
});
