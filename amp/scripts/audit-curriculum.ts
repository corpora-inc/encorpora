import { parseArgs } from "node:util";
import { archetypes } from "../src/curriculum/archetypes";
import { auditCurriculum, auditGraph } from "../src/curriculum/audit";
import { templateArchetypes } from "../src/curriculum/template-archetypes";
import { editionSources } from "../src/curriculum/alignment/catalog";
import { skills, standards } from "../src/curriculum/catalog";
import { templates } from "../src/math/engine";

const { values } = parseArgs({
  options: {
    edition: { type: "string" },
    /** The skill graph itself, without the editions built on it. */
    graph: { type: "boolean" },
    json: { type: "boolean" },
    "require-ready": { type: "boolean" },
  },
});
if (values.graph) {
  const report = {
    errors: auditCurriculum().errors,
    ...auditGraph({ templates, archetypes, templateArchetypes }),
  };
  if (values.json) console.log(JSON.stringify(report, null, 1));
  else
    for (const [check, faults] of Object.entries(report)) {
      console.log(`\n${check}: ${faults.length}`);
      for (const fault of faults) console.log(`  ${fault}`);
    }
  process.exit(0);
}
const sources = (await editionSources()).filter(
  ({ edition: e }) => !values.edition || e.id === values.edition,
);
if (!sources.length) throw new Error("Unknown edition " + values.edition);
const reports = sources.map(({ edition: e, compile }) => {
  const built = compile();
  const inventory = e.courses.flatMap((c) => {
    const lookup = new Map(c.nodes.map((n) => [n.id, n]));
    return c.expectedLessons.map((id) => {
      const n = lookup.get(id);
      const targets = n?.links.filter((l) => l.role === "target") ?? [];
      return {
        course: c.id,
        id,
        source: n?.source ?? c.source,
        review: n?.review ?? "missing",
        reviewRef: n?.reviewRef,
        match: targets.some((l) => l.coverage === "direct")
          ? "direct"
          : targets.length
            ? "partial"
            : "none",
        ...(values.json && n
          ? { links: n.links, standards: built.inspect(id)?.standards }
          : {}),
      };
    });
  });
  const keys = new Set(
    [...built.byStandard.keys()].map((k) => k.split("/").at(-1)),
  );
  const summary = {
    edition: e.id,
    ready: !built.summary.preview,
    verifiedInventory: e.inventoryVerified,
    courses: e.courses.length,
    listed: inventory.length,
    reviewed: inventory.filter(
      (n) => n.review === "reviewed" && n.reviewRef && n.match !== "none",
    ).length,
    candidates: inventory.filter(
      (n) => n.review === "candidate" && n.match !== "none",
    ).length,
    rangeSuggestions: inventory.filter(
      (n) => n.review === "range" && n.match !== "none",
    ).length,
    gaps: inventory.filter((n) => n.match === "none").length,
    skills: built.bySkill.size,
    families: built.byFamily.size,
  };
  return {
    summary,
    revision: built.summary.revision,
    pending: built.pending,
    inventory,
    unmapped: {
      skills: skills.filter((s) => !built.bySkill.has(s.id)).map((s) => s.id),
      families: templates
        .filter((f) => !built.byFamily.has(f.id))
        .map((f) => f.id),
      standards: standards.filter((s) => !keys.has(s.id)).map((s) => s.id),
    },
    nodesBySkill: Object.fromEntries(
      [...built.bySkill].map(([k, v]) => [k, [...v]]),
    ),
    nodesByStandard: Object.fromEntries(
      [...built.byStandard].map(([k, v]) => [k, [...v]]),
    ),
    nodesByFamily: Object.fromEntries(
      [...built.byFamily].map(([k, v]) => [k, [...v]]),
    ),
  };
});
if (values.json) console.log(JSON.stringify(reports));
else {
  console.table(reports.map((r) => r.summary));
  console.log(
    "Listed lessons exclude unknown locations. Skills and families include every proposed link. Use --json for sources, unresolved lessons and reverse indexes.",
  );
}
if (values["require-ready"] && reports.some((r) => !r.summary.ready))
  process.exitCode = 1;
