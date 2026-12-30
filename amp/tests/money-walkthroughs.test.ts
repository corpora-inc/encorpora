import test from "node:test";
import assert from "node:assert/strict";
import { problemLesson } from "../src/content/problem-lessons";
import { generateProblem, generateProblemFor } from "../src/math/engine";
import {
  interestCompareYearsCase,
  loanCompareOptionsCase,
} from "../src/math/finance-credit-practice";
import { layoutScene, sceneCapability, sceneSchema } from "../src/math/scene";
import { missingTargets, visibleSteps } from "../src/math/scene/timeline";

const families = [
  "percent-applications",
  "payroll-property-tax",
  "budget-percent-share",
  "net-worth-statement",
  "financial-terms-classify",
  "credit-cost-concepts",
  "credit-card-balance",
  "incentive-compare",
  "loan-total-cost",
  "loan-compare-options",
  "interest-table-type",
  "compound-growth",
  "interest-compare-years",
  "savings-plan-growth",
  "profit-cost-breakeven",
  "loan-payment-split",
  "first-cheaper-whole-input",
];

test("money lessons use readable scenes and keep worked entries out of practice and hints", () => {
  for (const id of families) {
    for (const seed of ["library", "course-example"]) {
      assert.equal(problemLesson(id, seed).example.figure?.kind, "scene", id);
    }
    const seen = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const p = generateProblem(id, "money-" + i);
      assert.ok(!("walkthrough" in p.public));
      // Some variants ask the learner to read a table of givens. It must stay visible.
      if (!p.walkthrough) {
        assert.ok(
          ["budget-percent-share", "net-worth-statement"].includes(id),
          id,
        );
        assert.equal(p.public.figure?.kind, "scene", id);
        continue;
      }
      const scene = sceneSchema.parse(p.walkthrough);
      assert.equal(sceneCapability(scene), "scenes-v1", id);
      const steps = scene.steps!;
      assert.ok(steps.length >= 2, id);
      assert.deepEqual(visibleSteps(steps, "hint"), [], id);
      const shape = scene.title + ":" + steps.length;
      if (seen.has(shape)) continue;
      seen.add(shape);
      for (const width of [272, 360]) {
        const layout = layoutScene({ ...scene, width }, { reveal: true });
        assert.deepEqual(layout.dropped, [], id);
        assert.deepEqual(missingTargets(layout, steps), [], id);
        const labels = layout.items.filter((item) => item.k === "text");
        for (const [j, item] of labels.entries()) {
          const a = item.box;
          assert.ok(
            a.x0 >= 0 &&
              a.y0 >= 0 &&
              a.x1 <= layout.width &&
              a.y1 <= layout.height,
            id + " clips " + item.id,
          );
          for (const other of labels.slice(j + 1)) {
            const b = other.box;
            assert.ok(
              a.x1 <= b.x0 || a.x0 >= b.x1 || a.y1 <= b.y0 || a.y0 >= b.y1,
              id + " overlaps " + item.id + " and " + other.id,
            );
          }
        }
      }
    }
    assert.ok(seen.size, id);
  }
});

test("older clients get the same payment problem without a scene", () => {
  const id = "loan-payment-split";
  const original = generateProblem(id, "money-0");
  const fallback = generateProblemFor(id, "money-0", []);
  assert.deepEqual(fallback.public, original.public);
  assert.equal(fallback.answer, original.answer);
  assert.equal(fallback.walkthrough, undefined);
});

function rowsOf(id: string, seed: string) {
  const first = generateProblem(id, seed).walkthrough?.elements[0];
  assert.ok(first?.type === "table", id);
  return first.rows;
}

test("the two payment rows conserve each payment and the unpaid balance", () => {
  for (let i = 0; i < 60; i++) {
    const seed = "check-" + i;
    const id = "loan-payment-split";
    const prompt = generateProblem(id, seed).public.prompt;
    const [start, rate, payment] = prompt
      .match(/[\d.]+(?= dollars|%)/g)!
      .map(Number);
    let owed = start * 100;
    const rows = rowsOf(id, seed);
    assert.equal(rows.length, 2);
    for (const row of rows) {
      const [interest, reduction, remaining] = row.cells.map((c) =>
        Math.round(Number(c) * 100),
      );
      assert.equal(interest, Math.round((owed * rate) / 100));
      assert.equal(interest + reduction, payment * 100);
      owed = owed + interest - payment * 100;
      assert.equal(remaining, owed);
    }
  }
});

test("the loan comparison charges a fee exactly once, on the right offer", () => {
  let fees = 0;
  for (let i = 0; i < 80; i++) {
    const seed = "fee-" + i;
    const { given: g } = loanCompareOptionsCase(seed);
    if (g.fee) fees++;
    const rows = rowsOf("loan-compare-options", seed);
    assert.deepEqual(
      rows.map((r) => r.cells),
      [
        [g.n1, g.p1, g.n1 * g.p1],
        [g.n2, g.p2, g.n2 * g.p2 + (g.fee ?? 0)],
      ],
    );
  }
  assert.ok(fees > 0);
});

test("displayed balances follow the given rates and the stated rounding schedule", () => {
  const kinds = new Set<string>();
  for (let i = 0; i < 180; i++) {
    const seed = "accounts-" + i;
    const { given: g } = interestCompareYearsCase(seed);
    const s = g.rateS ?? g.pct ?? g.pctTimes2 / 2;
    const c = g.rateC ?? g.pct ?? g.pctTimes2 / 2;
    const rows = rowsOf("interest-compare-years", seed);
    kinds.add(g.formula ? "once" : "yearly");
    assert.equal(Number(rows.at(-1)!.label), g.t ?? 2);
    for (const { label, cells } of rows) {
      const years = Number(label);
      let compound = g.P * 100;
      for (let year = 0; year < years; year++) {
        compound += (compound * c) / 100;
        if (!g.formula) compound = Math.round(compound);
      }
      assert.deepEqual(
        cells.map((cell) => Math.round(Number(cell) * 100)),
        [Math.round(g.P * (100 + s * years)), Math.round(compound)],
      );
    }
  }
  assert.equal(kinds.size, 2);
});

test("monthly compounding keeps the exact rate through the last power", () => {
  // Rounding 8% / 12 to 0.006667 changes this balance by a whole dollar.
  const id = "compound-growth";
  const seed = "monthly-104";
  const p = generateProblem(id, seed);
  assert.match(p.public.prompt, /8,000 dollars.*8%.*monthly.*10 years/);
  assert.ok(p.explanation.at(-1)!.includes("\\frac{0.08}{12}"));
  const balance = Math.round(8000 * (1 + 0.08 / 12) ** 120);
  assert.equal(balance, 17757);
  assert.equal(rowsOf(id, seed).at(-1)!.cells[1], balance);
  assert.ok(p.public.response.kind === "choice");
  const key = p.public.response.options.find((o) => o.id === p.answer);
  assert.equal(key?.label, "17,757 dollars");
});
