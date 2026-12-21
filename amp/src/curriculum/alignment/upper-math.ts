import { courses } from "../courses.js";
import type { CourseBenchmark } from "../course-types.js";
import { moneyGroups } from "../financial-evidence.js";
import { investigationGroups } from "../aqr-evidence.js";
import { frqPoints } from "../precalculus-evidence.js";
import { discreteSkillWeights } from "../selection.js";
import type { CatalogMath } from "./compiler.js";
import type {
  MappedEdition,
  MappedNode,
  StandardRef,
  TargetShares,
} from "./contracts.js";

type Share = Record<string, number>;
function distribute(weights: Share, ids: readonly string[], amount: number) {
  const unique = new Set(ids);
  if (!unique.size) throw new Error("Empty assessment group");
  for (const id of unique)
    weights[id] = (weights[id] ?? 0) + amount / unique.size;
}
// College Board publishes intervals for the multiple-choice section. Their
// midpoints sum to 100%. Each FRQ group drills constituent operations only.
export const apUnits = [0.35, 0.325, 0.325] as const;
export function apReview(
  rows: readonly CourseBenchmark[],
  groups: readonly (readonly string[])[] = frqPoints.map((p) => p.templateIds),
) {
  const mc: Share = {},
    written: Share = {};
  for (const [i, weight] of apUnits.entries()) {
    const topics = rows.filter((r) => r.id.startsWith(String(i + 1) + "."));
    if (!topics.length) throw new Error("Missing exam unit");
    for (const t of topics)
      distribute(mc, t.templateIds, weight / topics.length);
  }
  if (groups.length !== 72) throw new Error("Expected 72 response points");
  for (const ids of groups) distribute(written, ids, 1 / groups.length);
  const combined: Share = {};
  for (const id of Object.keys(mc)) combined[id] = 0.625 * mc[id]!;
  for (const [id, weight] of Object.entries(written)) {
    if (!mc[id]) throw new Error("Outside assessed AP topics: " + id);
    combined[id]! += 0.375 * weight;
  }
  return { mc, written, combined };
}

type Course = keyof typeof courses;
const references: Record<Course, [string, string]> = {
  aqr: ["Texas TEKS §111.44(c)", "2012"],
  discrete: ["Florida Discrete Mathematics Honors", "1212300"],
  "financial-algebra": ["Florida B.E.S.T.", "2025"],
  precalculus: ["AP Precalculus", "2026"],
};
function standards(
  course: Course,
  rows: readonly CourseBenchmark[],
): StandardRef[] {
  const [framework, version] = references[course];
  return rows.map(({ id }) => ({
    framework: id.startsWith("AMP.") ? "AMP" : framework,
    version,
    id,
    role: "related",
  }));
}
// One share per content expectation. More generators for one expectation
// split its share. An unlinked enrichment family shares a separate slot.
function emphasis(
  course: Course,
  ids: readonly string[],
  owner: (id: string) => string,
) {
  const result: Share = {};
  if (course === "discrete") {
    const bySkill = new Map<string, string[]>();
    for (const id of ids) {
      const skill = owner(id);
      if (!bySkill.has(skill)) bySkill.set(skill, []);
      bySkill.get(skill)!.push(id);
    }
    for (const [skill, group] of bySkill)
      distribute(result, group, discreteSkillWeights[skill] ?? 1);
    return result;
  }
  const included = new Set(ids);
  for (const row of courses[course].benchmarks) {
    if (course === "aqr" && row.id.startsWith("1")) continue;
    const group = row.templateIds.filter((id) => included.has(id));
    if (group.length) distribute(result, group, 1);
  }
  const extra = ids.filter((id) => !result[id]);
  if (extra.length) distribute(result, extra, 1);
  return result;
}

export function upperMath(math: CatalogMath): MappedEdition {
  const families = new Map(math.families.map((t) => [t.id, t]));
  function family(id: string) {
    const item = families.get(id);
    if (!item) throw new Error("Missing upper mathematics problem " + id);
    return item;
  }
  const owner = (id: string) => family(id).skillId;
  const courseIds: Course[] = [
    "financial-algebra",
    "aqr",
    "discrete",
    "precalculus",
  ];
  return {
    id: "amp-upper-math",
    label: "AMP · Upper-level mathematics",
    revision: "1",
    curriculumId: "amp-upper-math",
    year: 2026,
    source: "https://amp.corpora.inc/pathways",
    license: "AMP original lessons and mappings",
    language: "en",
    jurisdiction: "US",
    publisher: "Corpora",
    attribution:
      "AMP course guides. Choose a course review, a unit or an individual lesson. Written reasoning and investigations need teacher assessment.",
    inventoryVerified: true,
    expectedCourses: courseIds,
    courses: courseIds.map((course) => {
      const guide = courses[course];
      const nodes: MappedNode[] = [];
      const ids = new Set(guide.units.flatMap((u) => u.templateIds));
      const common = {
        instructional: true,
        review: "reviewed" as const,
        reviewRef: "amp/docs/upper-math-studies.md",
        source: guide.sourceUrl,
      };
      const link = (id: string) => ({
        role: "target" as const,
        skillId: owner(id),
        templateIds: [id],
        coverage: "direct" as const,
      });
      const head = (suffix: string, label: string, shares: TargetShares) => {
        const included = Object.keys(shares);
        if (included.some((id) => !ids.has(id)))
          throw new Error("Missing course lesson in " + course);
        nodes.push({
          ...common,
          id: course + "-" + suffix,
          parentId: null,
          kind: "unit",
          label,
          order: nodes.length,
          links: included.map(link),
          targetShares: shares,
          standards: standards(
            course,
            guide.benchmarks.filter(
              (r) =>
                (suffix !== "exam" || /^[123]\./.test(r.id)) &&
                r.templateIds.some((id) => shares[id]),
            ),
          ),
        });
      };
      head(
        "review",
        "Whole course · mixed review",
        emphasis(course, [...ids], owner),
      );
      if (course === "precalculus")
        head(
          "exam",
          "AP exam practice · Units 1–3",
          apReview(guide.benchmarks).combined,
        );
      if (course === "financial-algebra") {
        const weights: Share = {};
        moneyGroups.forEach((ids, i) =>
          distribute(weights, ids, [0.3, 0.25, 0.25, 0.2][i]!),
        );
        head("decisions", "Financial decisions · PISA topic mix", weights);
      }
      if (course === "aqr") {
        const weights: Share = {};
        for (const ids of investigationGroups)
          distribute(weights, ids, 1 / investigationGroups.length);
        head(
          "investigations",
          "Statistics · four investigation skills",
          weights,
        );
      }
      const expectedLessons = nodes.map((n) => n.id);
      const firstUnitOrder = nodes.length;
      const seen = new Set<string>();
      for (const [index, unit] of guide.units.entries()) {
        const parentId = course + "-unit-" + (index + 1);
        nodes.push({
          ...common,
          id: parentId,
          label: index + 1 + ". " + unit.title,
          kind: "unit",
          parentId: null,
          order: firstUnitOrder + index,
          targetShares: emphasis(course, unit.templateIds, owner),
          links: [],
        });
        for (const [order, id] of unit.templateIds.entries()) {
          const nodeId = course + "-lesson-" + id;
          if (seen.has(id)) throw new Error("Repeated course lesson " + id);
          seen.add(id);
          expectedLessons.push(nodeId);
          nodes.push({
            ...common,
            id: nodeId,
            label: family(id).title,
            kind: "lesson",
            parentId,
            order: order + 1,
            links: [link(id)],
            standards: standards(
              course,
              guide.benchmarks.filter((b) => b.templateIds.includes(id)),
            ),
          });
        }
      }
      return {
        id: course,
        label: guide.title,
        source: guide.sourceUrl,
        gradeBands: ["9–12"],
        nodes,
        expectedLessons,
      };
    }),
  };
}
