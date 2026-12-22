import test from "node:test";
import assert from "node:assert/strict";
import {
  breakouts,
  indiana,
  releasedParts,
  sources,
} from "../src/curriculum/aqr-audit";
import { investigationGroups } from "../src/curriculum/aqr-evidence";
import { guide } from "../src/curriculum/aqr";

test("AQR breakout references resolve to a practice task or a specific classroom product", () => {
  const counts = [
    3, 2, 7, 16, 6, 2, 6, 4, 6, 1, 5, 1, 4, 2, 2, 5, 2, 3, 1, 1, 3, 3, 24, 2, 2,
    8, 2, 2, 3, 1, 2, 2, 2, 10, 3, 3, 1, 2, 12, 2, 3, 2, 4,
  ];
  assert.deepEqual(
    guide.benchmarks.map(
      (b) => breakouts.filter((r) => r.benchmarkId === b.id).length,
    ),
    counts,
  );
  assert.equal(new Set(breakouts.map((r) => r.id)).size, 177);
  assert.equal(new Set(breakouts.map((r) => r.demand)).size, 177);
  assert.deepEqual(
    new Set(breakouts.map((r) => r.page)),
    new Set(Array.from({ length: 99 }, (_, i) => i + 2)),
  );
  assert.equal(breakouts.find((r) => r.id === "3H(xxiv)")?.page, 54);
  assert.equal(breakouts.at(-1)?.id, "4T(iv)");
  for (const { benchmarkId, templateIds, id, teacher } of breakouts) {
    const benchmark = guide.benchmarks.find((b) => b.id === benchmarkId)!;
    assert.ok(teacher || templateIds.length, id);
    for (const t of templateIds)
      assert.ok(benchmark.templateIds.includes(t), id + " " + t);
    if (teacher) assert.ok(benchmark.teacherEvidence, id);
  }
  for (const b of guide.benchmarks)
    assert.deepEqual(
      new Set(
        breakouts
          .filter((r) => r.benchmarkId === b.id)
          .flatMap((r) => r.templateIds),
      ),
      new Set(b.templateIds),
      b.id,
    );
  assert.equal(sources.teks.url, guide.sourceUrl.split("#")[0]);
  for (const s of Object.values(sources))
    assert.match(s.sha256, /^[0-9a-f]{64}$/);
});

test("AQR reviews only supported public free-response components, grouped once per task", () => {
  assert.deepEqual(
    releasedParts.map((r) => r.part),
    "1A 1B 1C 2A 2B 2C 3A 3B 3C 4 5A 5B 5C 6A 6B 6C 6D".split(" "),
  );
  const course = new Set(guide.units.flatMap((u) => u.templateIds));
  assert.equal(investigationGroups.length, 4);
  for (const [i, templates] of investigationGroups.entries()) {
    const rows = releasedParts.filter((r) => r.group === i);
    assert.deepEqual(
      new Set(rows.map((r) => r.question)),
      new Set([[1, 2, 3, 5][i]]),
    );
    assert.deepEqual(
      new Set(rows.flatMap((r) => r.templateIds)),
      new Set(templates),
    );
    for (const t of templates) assert.ok(course.has(t), t);
  }
  for (const part of releasedParts)
    if (part.group === undefined) assert.deepEqual(part.templateIds, []);
});
test("AQR comparison identifies the complete 2026 Indiana content outline and leaves extensions outside the Texas mix", () => {
  const outline = { N: 7, RP: 6, M: 6, P: 4, S: 10 };
  assert.deepEqual(
    indiana.map((r) => r.id),
    Object.entries(outline).flatMap(([section, n]) =>
      Array.from({ length: n }, (_, i) => `QR.${section}.${i + 1}`),
    ),
  );
  assert.deepEqual(
    indiana.filter((i) => !i.benchmarks.length).map((i) => i.id),
    ["QR.N.7", "QR.P.2", "QR.S.9"],
  );
  for (const row of indiana)
    for (const id of row.benchmarks)
      assert.ok(
        guide.benchmarks.some((b) => b.id === id),
        id,
      );
});
