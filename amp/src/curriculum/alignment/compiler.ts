import { createHash } from "node:crypto";
import { georgiaG4Rows } from "../georgia/g4.js";
import type { Skill, Standard } from "../types.js";
import type {
  CatalogLink,
  CourseNode,
  CurriculumCourse,
  CurriculumGoal,
  CurriculumPreview,
  EditionSummary,
  MappedEdition,
  MappedNode,
  PracticeLink,
  StandardRef,
} from "./contracts.js";

export type CatalogMath = {
  skills: readonly Skill[];
  families: readonly { id: string; skillId: string; title: string }[];
  standards: readonly Standard[];
};
const key = (s: string) => /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(s);
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error("Curriculum alignment: " + message);
}
function unique(values: readonly string[], message: string) {
  check(values.every(key) && new Set(values).size === values.length, message);
}
const location = (n: MappedNode): CourseNode => ({
  id: n.id,
  label: n.label,
  kind: n.kind,
  order: n.order,
  parentId: n.parentId,
  instructional: n.instructional,
});
const standardKey = (s: StandardRef) =>
  JSON.stringify([s.framework, s.version, s.id, s.role]);
const edgeKey = (l: CatalogLink) =>
  JSON.stringify([
    l.role,
    l.skillId,
    l.facetId,
    l.templateIds?.slice().sort(),
    l.coverage,
    l.note,
  ]);
function index(map: Map<string, Set<string>>, id: string, node: string) {
  let values = map.get(id);
  if (!values) map.set(id, (values = new Set()));
  values.add(node);
}

/** Prepare ancestry and directed dependencies once. Implicit links help choose
 * practice only. They never count as authored alignment or earned evidence. */
export function compileEdition(edition: MappedEdition, math: CatalogMath) {
  const skills = new Map(math.skills.map((s) => [s.id, s]));
  const families = new Map(math.families.map((t) => [t.id, t]));
  const familiesBySkill = new Map<string, Set<string>>();
  for (const f of math.families) index(familiesBySkill, f.skillId, f.id);
  const standards = new Map(math.standards.map((s) => [s.id, s]));
  const bySkill = new Map<string, Set<string>>(),
    byStandard = new Map<string, Set<string>>(),
    byFamily = new Map<string, Set<string>>();
  const successors = new Map<string, Set<string>>();
  for (const s of math.skills)
    for (const id of s.prerequisites) index(successors, id, s.id);
  const georgiaByFamily = new Map<string, Set<string>>();
  for (const [id, , , , status, ids] of georgiaG4Rows)
    if (status === "related")
      for (const family of ids) index(georgiaByFamily, family, id);
  const courses = new Map<string, CurriculumCourse>();
  const nodes = new Map<
    string,
    {
      course: string;
      node: MappedNode;
      links: Map<string, CatalogLink>;
      standards: Map<string, StandardRef>;
    }
  >();
  const pending: string[] = [];
  const expected = new Set(edition.expectedCourses);
  check(
    key(edition.id) &&
      edition.id !== "inherit" &&
      key(edition.revision) &&
      edition.license &&
      edition.source &&
      edition.attribution,
    "invalid edition",
  );
  unique(edition.expectedCourses, "expected course IDs");
  unique(
    edition.courses.map((c) => c.id),
    "course IDs",
  );
  check(expected.size > 0, "missing course inventory");
  for (const course of edition.courses) {
    check(expected.delete(course.id), "unexpected course " + course.id);
    unique(course.expectedLessons, course.id + " expected lessons");
    const lessons = new Set(course.expectedLessons);
    const children = new Map<string | null, MappedNode[]>();
    for (const n of course.nodes) {
      check(
        key(n.id) &&
          !nodes.has(n.id) &&
          n.label.trim() &&
          n.kind.trim() &&
          n.source &&
          Number.isSafeInteger(n.order),
        "invalid or duplicate node " + n.id,
      );
      check(
        n.instructional || !n.links.length,
        "non-instructional practice " + n.id,
      );
      check(
        n.instructional === (n.review !== "non-instructional"),
        "instructional flag " + n.id,
      );
      nodes.set(n.id, {
        course: course.id,
        node: n,
        links: new Map(),
        standards: new Map(),
      });
      const siblings = children.get(n.parentId) ?? [];
      siblings.push(n);
      children.set(n.parentId, siblings);
    }
    const output: CurriculumCourse["nodes"][number][] = [];
    const visit = (parentId: string | null) => {
      const group = children.get(parentId) ?? [];
      check(
        new Set(group.map((n) => n.order)).size === group.length,
        "ambiguous sibling order " + parentId,
      );
      for (const n of group.sort((a, b) => a.order - b.order)) {
        const entry = nodes.get(n.id)!;
        const record = { ...location(n), selectable: false };
        output.push(record);
        visit(n.id);
        const leaf = !children.has(n.id);
        if (leaf && n.instructional) {
          check(lessons.delete(n.id), "unlisted instructional lesson " + n.id);
          if (
            n.review !== "reviewed" ||
            !n.reviewRef ||
            !n.links.some((l) => l.role === "target")
          )
            pending.push(n.id);
        }
        if (
          !leaf &&
          n.links.length &&
          (n.review !== "reviewed" || !n.reviewRef)
        )
          pending.push(n.id);
        for (const ref of n.standards ?? []) {
          check(
            ref.framework && ref.version && ref.id,
            "missing standard identity " + n.id,
          );
          entry.standards.set(standardKey(ref), ref);
        }
        for (const link of n.links) {
          const skill = skills.get(link.skillId);
          check(skill, "unknown skill " + link.skillId + " at " + n.id);
          check(
            !link.facetId || skill.facets.some((f) => f.id === link.facetId),
            "unknown facet " + n.id,
          );
          check(
            link.coverage !== "partial" || link.note?.trim(),
            "missing partial explanation " + n.id,
          );
          if (link.templateIds) {
            check(
              link.templateIds.length,
              "empty template restriction " + n.id,
            );
            unique(link.templateIds, "duplicate or invalid family " + n.id);
            for (const id of link.templateIds)
              check(
                families.get(id)?.skillId === link.skillId,
                "wrong family " + id + " at " + n.id,
              );
          } else
            check(
              familiesBySkill.has(skill.id),
              "no active family " + skill.id,
            );
          entry.links.set(edgeKey(link), link);
          for (const family of link.templateIds ?? []) {
            for (const id of georgiaByFamily.get(family) ?? []) {
              const ref: StandardRef = {
                framework: "Georgia",
                version: "SY2023",
                id,
                role: "related",
              };
              entry.standards.set(standardKey(ref), ref);
            }
          }
          for (const a of skill.alignments) {
            const standard = standards.get(a.standardId);
            if (!standard) continue;
            const ref: StandardRef = {
              framework: standard.framework,
              version:
                standard.framework === "CCSS"
                  ? "2010"
                  : "AMP-catalog-" + standard.sourceReviewedAt,
              id: a.standardId,
              role: link.role,
            };
            entry.standards.set(standardKey(ref), ref);
          }
        }
        for (const child of children.get(n.id) ?? []) {
          const descendant = nodes.get(child.id)!;
          for (const [k, l] of descendant.links) entry.links.set(k, l);
          for (const [k, r] of descendant.standards) entry.standards.set(k, r);
        }
        if (n.targetShares) {
          const targets = [...entry.links.values()].filter(
            (l) => l.role === "target",
          );
          const ids = new Set(targets.flatMap((l) => l.templateIds ?? []));
          check(
            targets.length &&
              targets.every((l) => l.templateIds?.length) &&
              ids.size === Object.keys(n.targetShares).length &&
              [...ids].every(
                (id) =>
                  Number.isFinite(n.targetShares![id]) &&
                  n.targetShares![id]! > 0,
              ),
            "invalid target shares " + n.id,
          );
        }
        record.selectable =
          n.instructional &&
          [...entry.links.values()].some((l) => l.role === "target");
        for (const l of entry.links.values()) {
          index(bySkill, l.skillId, n.id);
          for (const id of l.templateIds ?? familiesBySkill.get(l.skillId)!)
            index(byFamily, id, n.id);
        }
        for (const r of entry.standards.values())
          index(byStandard, [r.framework, r.version, r.id].join("/"), n.id);
      }
    };
    visit(null);
    check(
      output.length === course.nodes.length,
      "unreachable parent or cycle in " + course.id,
    );
    if (!course.expectedLessons.length) pending.push(course.id);
    pending.push(...lessons);
    courses.set(course.id, {
      id: course.id,
      label: course.label,
      gradeBands: course.gradeBands,
      ...(course.group ? { group: course.group } : {}),
      ...(course.editionCheck ? { editionCheck: course.editionCheck } : {}),
      ...(course.lessonNumbering
        ? { lessonNumbering: course.lessonNumbering }
        : {}),
      nodes: output,
    });
  }
  pending.push(...expected);
  const preview = !edition.inventoryVerified || pending.length > 0;
  // Fingerprint the graph used to resolve this edition, including changes
  // to eligible families and standards behind otherwise unchanged links.
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify([
        edition,
        math.skills.map(({ id, prerequisites, connections, alignments }) => [
          id,
          prerequisites,
          connections,
          alignments,
        ]),
        math.families.map(({ id, skillId }) => [id, skillId]),
        [...byStandard.keys()],
      ]),
    )
    .digest("hex")
    .slice(0, 16);
  const revision = edition.id + "@" + edition.revision + "-" + fingerprint;
  const summary: EditionSummary = {
    id: edition.id,
    label: edition.label,
    revision,
    preview,
    attribution: edition.attribution,
    courses: [...courses.values()].map(({ id, label, gradeBands, group }) => ({
      id,
      label,
      gradeBands,
      ...(group ? { group } : {}),
    })),
  };
  function inspect(nodeId: string): CurriculumPreview | undefined {
    const entry = nodes.get(nodeId);
    if (!entry) return;
    return {
      node: location(entry.node),
      ...(entry.node.targetShares
        ? { targetShares: entry.node.targetShares }
        : {}),
      standards: [...entry.standards.values()],
      links: [...entry.links.values()].map((l) => ({
        ...l,
        title: skills.get(l.skillId)!.title,
        examples: (
          l.templateIds ?? [...familiesBySkill.get(l.skillId)!].slice(0, 3)
        ).map((id) => ({ id, title: families.get(id)!.title })),
      })),
    };
  }
  // A new problem family elsewhere in AMP changes the replay fingerprint,
  // but should not silently clear a teacher's saved selection. Invalidate the
  // binding when this location or its explicit practice links change.
  const bindings = new Map<string, string>();
  function focusRevision(nodeId: string) {
    const entry = nodes.get(nodeId);
    if (!entry) return;
    let id = bindings.get(nodeId);
    if (!id) {
      id = createHash("sha256")
        .update(
          JSON.stringify([
            edition.id,
            edition.revision,
            entry.course,
            location(entry.node),
            [...entry.links.keys()].sort(),
            ...(entry.node.targetShares ? [entry.node.targetShares] : []),
          ]),
        )
        .digest("hex");
      bindings.set(nodeId, id);
    }
    return id;
  }
  const cache = new Map<string, CurriculumGoal>();
  function goal(course: string, nodeId: string): CurriculumGoal | undefined {
    const entry = nodes.get(nodeId);
    if (!entry || entry.course !== course || !entry.node.instructional) return;
    if (cache.has(nodeId)) return cache.get(nodeId);
    const explicit = [...entry.links.values()];
    const roots = explicit
      .filter((l) => l.role === "target")
      .map((l) => l.skillId);
    if (!roots.length) return;
    const links: PracticeLink[] = [];
    const found = new Set<string>();
    for (const { role, skillId, templateIds } of explicit) {
      const k = JSON.stringify([role, skillId, templateIds?.slice().sort()]);
      if (found.has(k)) continue;
      found.add(k);
      links.push({
        role,
        skillId,
        ...(templateIds ? { templateIds } : {}),
        distance: 0,
      });
    }
    const seen = new Set(explicit.map((l) => l.skillId));
    const queue = [
      ...new Set(
        explicit
          .filter((l) => l.role === "target" || l.role === "prerequisite")
          .map((l) => l.skillId),
      ),
    ].map((id) => ({ id, depth: 0 }));
    for (const { id, depth } of queue) {
      for (const prereq of skills.get(id)?.prerequisites ?? []) {
        if (seen.has(prereq) || !skills.has(prereq)) continue;
        seen.add(prereq);
        links.push({
          skillId: prereq,
          role: "prerequisite",
          distance: depth + 1,
        });
        queue.push({ id: prereq, depth: depth + 1 });
      }
    }
    for (const id of roots) {
      for (const s of successors.get(id) ?? []) {
        if (seen.has(s)) continue;
        seen.add(s);
        links.push({ skillId: s, role: "extension", distance: 1 });
      }
      for (const c of skills.get(id)?.connections ?? []) {
        if (seen.has(c.skillId) || !skills.has(c.skillId)) continue;
        seen.add(c.skillId);
        links.push({
          skillId: c.skillId,
          role:
            c.kind === "extension" && c.direction === "forward"
              ? "extension"
              : "related",
          distance: 1,
        });
      }
    }
    const value: CurriculumGoal = {
      revision: revision + "/" + nodeId,
      links,
      ...(entry.node.targetShares
        ? { targetShares: entry.node.targetShares }
        : {}),
    };
    cache.set(nodeId, value);
    return value;
  }
  return {
    summary,
    courses,
    inspect,
    goal,
    focusRevision,
    bySkill,
    byFamily,
    byStandard,
    pending,
  };
}
export type CompiledEdition = ReturnType<typeof compileEdition>;
