import assert from "node:assert/strict";
import test from "node:test";
import { skills, standards } from "../src/curriculum/catalog";
import { buildGapLedger } from "../src/curriculum/gap-ledger";

/**
 * Skill-to-standard links that no problem type practises yet. Each one is
 * right for its skill and is reported as a gap. Close one by mapping a
 * template to the facet `<skill>.<standard>`, then delete its line here.
 */
const knownGaps: readonly string[] = [
  "fraction-line-plots 3.MD.B.4",
  "independent-events HSS.CP.B.7",
  "name-shapes K.G.A.1",
  "polynomial-behavior HSF.IF.B.4",
  "rational-function-behavior HSF.IF.B.4",
  "similarity-theorems HSG.SRT.B.4",
];

test("every link to a numbered standard is a facet of its skill", () => {
  const numbered = new Set(
    standards.filter((s) => s.scope === "standard").map((s) => s.id),
  );
  for (const skill of skills)
    for (const { standardId } of skill.alignments)
      if (numbered.has(standardId))
        assert.ok(
          skill.facets.some((f) => f.id === `${skill.id}.${standardId}`),
          `${skill.id} ${standardId}`,
        );
});

test("every link names the problem types that practise it, or is a known gap", () => {
  const report = buildGapLedger();
  assert.equal(report.valid, true, report.errors.join("\n"));
  const unpractised = report.linksWithoutPractice.map(
    (link) => `${link.skillId} ${link.standardId}`,
  );
  assert.deepEqual(
    unpractised.filter((link) => !knownGaps.includes(link)),
    [],
    "A link with no problem type: map a template to it, or remove the link if it is wrong.",
  );
  assert.deepEqual(
    knownGaps.filter((link) => !unpractised.includes(link)),
    [],
    "A known gap is practised now or no longer linked: delete its line.",
  );
  assert.equal(
    report.summary.standardLinks,
    report.summary.standardLinksWithPractice + knownGaps.length,
  );
});
