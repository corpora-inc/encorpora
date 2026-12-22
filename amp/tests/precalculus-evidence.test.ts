import assert from "node:assert/strict";
import test from "node:test";
import { labs } from "../src/curriculum/precalculus-labs";
import { objectives, stateChecks } from "../src/curriculum/precalculus-audit";
import {
  examBlueprint,
  frqGroups,
  frqPoints,
} from "../src/curriculum/precalculus-evidence";
import { guide } from "../src/curriculum/precalculus-extension";
import { floridaHsRows } from "../src/curriculum/florida/hs";
import { texasHighSchoolInventories } from "../src/curriculum/texas/hs";
import { apPrecalculus2024 } from "../src/curriculum/released-items/ap-precalculus-2024";
import { apPrecalculus2025 } from "../src/curriculum/released-items/ap-precalculus-2025";
import { apPrecalculus2026 } from "../src/curriculum/released-items/ap-precalculus-2026";
import { apPrecalculusCedSample } from "../src/curriculum/released-items/ap-precalculus-ced-sample";
import { family } from "../src/families/precalculus-extension";

const all = new Set(guide.units.flatMap((u) => u.templateIds));
const examined = new Set(
  guide.benchmarks
    .filter((b) => /^[123]\./.test(b.id))
    .flatMap((b) => b.templateIds),
);

test("Learning objectives match the CED letter inventory including the unexamined unit", () => {
  // Number of lettered objectives per numbered topic, in printed order.
  const expected = [
    "22212111113123",
    "221122321111212",
    "211111131113111",
    "11112124112132",
  ].flatMap((row, u) =>
    Array.from(row, (count, t) =>
      Array.from(
        "ABCD".slice(0, Number(count)),
        (letter) => `${u + 1}.${t + 1}.${letter}`,
      ),
    ).flat(),
  );
  assert.deepEqual(
    objectives.map((x) => x.id),
    expected,
  );
  for (const row of objectives) {
    assert.ok(
      row.check &&
        row.templateIds.length &&
        guide.benchmarks.some((b) => b.id === row.topic),
      row.id,
    );
    for (const t of row.templateIds)
      assert.ok((row.id.startsWith("4.") ? all : examined).has(t), t);
  }
  for (const sample of apPrecalculusCedSample.items)
    for (const code of sample.standards)
      assert.ok(expected.includes(code.replace(/^ap\./, "")), code);
});

test("Every state identifier appears once, including the seven Texas process expectations", () => {
  const fl = floridaHsRows
    .filter(([, locator]) => locator.includes("Precalculus"))
    .map(([id]) => id);
  const tx = texasHighSchoolInventories
    .find((course) => course.grade === "Precalculus")!
    .expectedRequirementIds.flatMap((id) =>
      id === "TX.PC.1"
        ? Array.from("ABCDEFG", (letter) => id + "." + letter)
        : [id],
    );
  assert.equal(fl.length, 65);
  assert.equal(tx.length, 57);
  assert.deepEqual(stateChecks.flatMap((row) => row.florida).sort(), fl.sort());
  assert.deepEqual(stateChecks.flatMap((row) => row.texas).sort(), tx.sort());
  for (const row of stateChecks) {
    assert.ok(row.prompt && row.key);
    for (const t of row.templateIds) assert.ok(all.has(t), t);
  }
});

test("All released scoring points join a single source part and preserve its review limits", () => {
  const releases = [apPrecalculus2024, apPrecalculus2025, apPrecalculus2026];
  const { frq, mc } = examBlueprint;
  assert.equal(frq.share + mc.share, 1);
  assert.equal(
    frqPoints.length,
    frq.questions * frq.pointsPerQuestion * releases.length,
  );
  for (const ledger of releases) {
    const points = frqPoints.filter((p) => p.sourceId === ledger.source.id);
    assert.equal(ledger.items.length, 12);
    assert.equal(new Set(points.map((p) => p.question + p.point)).size, 24);
    for (const item of ledger.items) {
      const rows = points.filter((p) => p.part === item.item.number);
      assert.equal(
        rows.length,
        item.item.number === "2B" ? 3 : item.item.number === "2C" ? 1 : 2,
        item.item.number,
      );
      assert.equal(item.status, "partial");
      assert.deepEqual(
        new Set(item.templateIds),
        new Set(rows.flatMap((p) => p.templateIds)),
      );
      for (const row of rows) {
        assert.ok(
          row.rehearsal &&
            row.evidence &&
            item.limitations.includes(row.evidence),
        );
        assert.equal(
          item.calculator,
          row.question <= 2 ? "permitted" : "not-permitted",
        );
        for (const id of row.templateIds)
          assert.ok(
            examined.has(id) && frqGroups[row.question - 1]!.includes(id),
            id,
          );
      }
    }
  }
});

test("Sign chart totals retain excluded holes and isolated points", () => {
  for (const id of ["pcx-polynomial-signs", "pcx-rational-signs"]) {
    const rational = id === "pcx-rational-signs";
    const seen = new Set<string>();
    for (let i = 0; i < 48; i++) {
      const p = family.practice.generate(id, "chart-" + i);
      const t = p.walkthrough!.elements[0];
      assert.ok(t?.type === "table" && t.rows.length === 7);
      const total = t.rows.reduce((sum, row) => sum + Number(row.cells[2]), 0);
      assert.equal(total, Number(p.answer));
      const inclusive = /\\(le|ge)/.test(p.public.prompt);
      const outside = />|\\ge/.test(p.public.prompt);
      seen.add(String(inclusive) + outside);
      const counts = t.rows.map((r) => Number(r.cells[2]));
      assert.equal(counts[1], Number(inclusive));
      assert.equal(counts[3], Number(!rational && inclusive));
      assert.equal(counts[5], Number(!rational && inclusive));
      assert.equal(counts[0]! > 0, outside);
      assert.equal(counts[2]! > 0, !outside);
    }
    assert.equal(seen.size, 4);
  }
});

test("The secant endpoints, observed values and signed gap agree with the readings", () => {
  for (let i = 0; i < 48; i++) {
    const p = family.practice.generate("pcx-secant", "interpolate-" + i);
    const f = p.public.figure;
    assert.ok(f?.kind === "scene");
    const t = f.scene.elements[0],
      g = p.walkthrough!.elements[0];
    assert.ok(t?.type === "table" && g?.type === "graph");
    const line = g.segments![0]!;
    const [[a, h], [b, k]] = [line.from, line.to] as const;
    assert.deepEqual([a, h], [Number(t.rows[0]!.label), t.rows[0]!.cells[0]]);
    assert.deepEqual(
      [b, k],
      [Number(t.rows.at(-1)!.label), t.rows.at(-1)!.cells[0]],
    );
    const estimate = g.points![2]!;
    assert.equal((estimate.y - h) * (b - a), (estimate.x - a) * (k - h));
    if (t.rows.length === 3) {
      const observed = g.points![3]!;
      assert.deepEqual(
        [observed.x, observed.y],
        [Number(t.rows[1]!.label), t.rows[1]!.cells[0]],
      );
      assert.equal(observed.x, estimate.x);
      assert.equal(estimate.y - observed.y, Number(p.answer));
    } else assert.equal(estimate.y, Number(p.answer));
  }
});

test("every preparatory link has an independent task and a worked key in the companion", () => {
  assert.deepEqual(
    labs.map((l) => l.id),
    objectives.filter((o) => o.level === "preparation").map((o) => o.id),
  );
  for (const l of labs)
    for (const t of [l.prompt, l.key, l.check])
      assert.ok(t.trim() && t.split("$").length % 2 === 1, l.id);
});
