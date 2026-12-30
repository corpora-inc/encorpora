import { expectedHighSchoolStandardIds, skills, standards } from "./catalog.js";
import type { TemplateMetadata } from "../math/contracts.js";
import { gradeNumber } from "./grade-number.js";
import type { Skill, Standard } from "./types.js";

/** Structural validity never certifies pedagogical quality or complete standards coverage. */
export function auditCurriculum(
  skillList: readonly Skill[] = skills,
  standardList: readonly Standard[] = standards,
) {
  const errors: string[] = [];
  const skillById = new Map<string, Skill>();
  const standardById = new Map<string, Standard>();
  const mappedStandards = new Set<string>();
  const facetIds = new Set<string>();
  const gradeBands = new Set([
    "K",
    "1",
    "2",
    "3",
    "4",
    "5",
    "6",
    "7",
    "8",
    "algebra-1",
    "geometry",
    "algebra-2",
    "precalculus",
  ]);
  const statuses = new Set(["planned", "implemented", "verified"]);
  for (const standard of standardList) {
    if (standardById.has(standard.id))
      errors.push(`Duplicate standard: ${standard.id}`);
    standardById.set(standard.id, standard);
    if (!standard.id || !standard.description.trim())
      errors.push(`Incomplete standard: ${standard.id}`);
    try {
      if (new URL(standard.sourceUrl).protocol !== "https:") throw new Error();
    } catch {
      errors.push(`Invalid source URL: ${standard.id}`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(standard.sourceReviewedAt))
      errors.push(`Missing source review date: ${standard.id}`);
  }
  for (const skill of skillList) {
    if (skillById.has(skill.id)) errors.push(`Duplicate skill: ${skill.id}`);
    skillById.set(skill.id, skill);
    if (
      !skill.id ||
      !skill.title.trim() ||
      !skill.description.trim() ||
      !skill.strand ||
      !skill.lessonId
    )
      errors.push(`Incomplete skill: ${skill.id}`);
    if (!gradeBands.has(skill.gradeBand))
      errors.push(`Invalid grade band: ${skill.id}`);
    if (!statuses.has(skill.status)) errors.push(`Invalid status: ${skill.id}`);
    if (skill.prerequisiteBasis !== "editorial")
      errors.push(`Unattributed prerequisite graph: ${skill.id}`);
    if (new Set(skill.prerequisites).size !== skill.prerequisites.length)
      errors.push(`Duplicate prerequisites: ${skill.id}`);
    if (skill.facets.length === 0)
      errors.push(`Missing assessment facets: ${skill.id}`);
    for (const facet of skill.facets) {
      if (facetIds.has(facet.id)) errors.push(`Duplicate facet: ${facet.id}`);
      facetIds.add(facet.id);
      if (!facet.id || !facet.description.trim() || !statuses.has(facet.status))
        errors.push(`Invalid facet: ${skill.id}`);
      if (skill.status === "verified" && facet.status !== "verified")
        errors.push(`Unverified facet in verified skill: ${skill.id}`);
    }
    const aligned = new Set<string>();
    for (const alignment of skill.alignments) {
      if (!standardById.has(alignment.standardId))
        errors.push(`Unknown standard ${alignment.standardId} in ${skill.id}`);
      else mappedStandards.add(alignment.standardId);
      if (aligned.has(alignment.standardId))
        errors.push(
          `Duplicate alignment in ${skill.id}: ${alignment.standardId}`,
        );
      aligned.add(alignment.standardId);
      if (!alignment.facet.trim() || alignment.basis !== "editorial")
        errors.push(`Unqualified alignment: ${skill.id}`);
    }
  }
  for (const skill of skillList)
    for (const parent of skill.prerequisites) {
      if (!skillById.has(parent))
        errors.push(`Unknown prerequisite ${parent} in ${skill.id}`);
    }
  const visiting = new Set<string>();
  const visited = new Set<string>();
  function visit(id: string) {
    if (visiting.has(id)) {
      errors.push(`Prerequisite cycle at ${id}`);
      return;
    }
    if (visited.has(id)) return;
    visiting.add(id);
    for (const parent of skillById.get(id)?.prerequisites ?? [])
      if (skillById.has(parent)) visit(parent);
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of skillById.keys()) visit(id);
  const unmappedStandardIds = standardList
    .filter((s) => !mappedStandards.has(s.id))
    .map((s) => s.id);
  const expectedHighSchoolIds = new Set(expectedHighSchoolStandardIds);
  const highSchoolStandards = standardList.filter(
    (s) => s.scope === "standard" && /^HS[NASFG]\./.test(s.id),
  );
  const missingHighSchoolStandardIds = expectedHighSchoolStandardIds.filter(
    (id) => !standardById.has(id),
  );
  const unexpectedHighSchoolStandardIds = highSchoolStandards
    .filter((s) => !expectedHighSchoolIds.has(s.id))
    .map((s) => s.id);
  return {
    inventoryComplete:
      missingHighSchoolStandardIds.length === 0 &&
      unexpectedHighSchoolStandardIds.length === 0,
    missingHighSchoolStandardIds,
    unexpectedHighSchoolStandardIds,
    valid: errors.length === 0,
    errors,
    counts: {
      skills: skillList.length,
      standards: standardList.length,
      numberedStandards: standardList.filter((s) => s.scope === "standard")
        .length,
      highSchoolStandards: highSchoolStandards.length,
      advancedHighSchoolStandards: highSchoolStandards.filter((s) => s.advanced)
        .length,
      domainReferences: standardList.filter((s) => s.scope === "domain").length,
      mappedStandards: mappedStandards.size,
      plannedSkills: skillList.filter((s) => s.status === "planned").length,
      implementedSkills: skillList.filter((s) => s.status === "implemented")
        .length,
      verifiedSkills: skillList.filter((s) => s.status === "verified").length,
      facets: facetIds.size,
    },
    unmappedSkillIds: skillList
      .filter((s) => s.alignments.length === 0)
      .map((s) => s.id),
    unimplementedSkillIds: skillList
      .filter((s) => s.status === "planned")
      .map((s) => s.id),
    unmappedStandardIds,
    limitations: [
      "A crosswalk identifies an editorially selected facet, not full-standard coverage.",
      "Numbered high-school crosswalks are planned editorial facets; state crosswalks require separate review.",
      "The inventory omits lettered component records; full source requirements must be checked before coverage claims.",
      "Graph validity and catalog inclusion do not establish content availability, instructional efficacy or score outcomes.",
    ],
  };
}

export const productionArtifacts = [
  "template",
  "explanation",
  "lesson",
  "workbook",
  "answer-key",
  "render-validation",
  "instructional-review",
] as const;
export type ProductionArtifact = (typeof productionArtifacts)[number];
export interface ProductionTask {
  id: string;
  skillId: string;
  artifact: ProductionArtifact;
  status: "planned";
  /** Lower priorities are earlier in the default prerequisite-first production order. */
  priority: number;
  prerequisiteSkillIds: string[];
  facetIds: string[];
  dependsOn: string[];
}
/** A production backlog, not a list of published files or successful review results. */
export function buildProductionQueue(
  skillList: readonly Skill[] = skills,
): ProductionTask[] {
  const byId = new Map(skillList.map((skill) => [skill.id, skill]));
  if (byId.size !== skillList.length)
    throw new Error("Production queue requires unique skill IDs.");
  const depths = new Map<string, number>();
  const visiting = new Set<string>();
  function depth(id: string): number {
    if (visiting.has(id))
      throw new Error(`Production queue prerequisite cycle: ${id}`);
    const cached = depths.get(id);
    if (cached !== undefined) return cached;
    const skill = byId.get(id);
    if (!skill) throw new Error(`Production queue unknown prerequisite: ${id}`);
    visiting.add(id);
    const result = skill.prerequisites.length
      ? 1 + Math.max(...skill.prerequisites.map(depth))
      : 0;
    visiting.delete(id);
    depths.set(id, result);
    return result;
  }
  const dependencies: Record<ProductionArtifact, ProductionArtifact[]> = {
    template: [],
    explanation: ["template"],
    lesson: ["explanation"],
    workbook: ["template"],
    "answer-key": ["workbook"],
    "render-validation": ["template", "lesson", "workbook", "answer-key"],
    "instructional-review": [
      "explanation",
      "lesson",
      "workbook",
      "answer-key",
      "render-validation",
    ],
  };
  return skillList
    .flatMap((skill) =>
      productionArtifacts.map((artifact, index) => ({
        id: `production.${skill.id}.${artifact}`,
        skillId: skill.id,
        artifact,
        status: "planned" as const,
        priority: depth(skill.id) * productionArtifacts.length + index,
        prerequisiteSkillIds: [...skill.prerequisites],
        facetIds: skill.facets.map((facet) => facet.id),
        dependsOn: dependencies[artifact].map(
          (required) => `production.${skill.id}.${required}`,
        ),
      })),
    )
    .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
}

/** The faults that make a sound-looking graph teach out of order. Each is a
 * list of plain lines, so a report and a test read the same thing. */
export interface GraphAudit {
  /** A prerequisite filed at a later grade than the skill that needs it. */
  laterPrerequisites: string[];
  /** A skill above kindergarten that builds on nothing. */
  missingPrerequisites: string[];
  /** Repeated misses serve the direct prerequisites with no lower limit, so a
   * skill whose nearest one is `farGrades` below sends a learner far back. */
  farPrerequisites: string[];
  /** Below precalculus, no later skill needs it: neither end of a course nor
   * a step to one. */
  unusedSkills: string[];
  /** A relation between a skill and one it already builds on directly. */
  relationsRepeatingPrerequisites: string[];
  /** A relation listed at one end only. */
  oneWayRelations: string[];
  /** Two problem types of one skill with the same title. */
  duplicateTypeTitles: string[];
  /** A type whose own grade tag is more than a grade from the level it is
   * served at. */
  misplacedTypes: string[];
  /** A numbered K–8 standard on a skill more than two grades below it: work
   * served years before its grade. */
  earlyStandards: string[];
  /** A numbered K–8 standard on skills more than two grades apart, for
   * review. A later skill may practice an earlier standard on purpose. */
  spreadStandards: string[];
  /** Types that name no archetype, so no released item can reach them. */
  typesWithoutArchetype: string[];
  /** Archetypes that share a summary: one task under two names. */
  duplicateArchetypes: string[];
}
type GraphTemplate = Pick<
  TemplateMetadata,
  "id" | "title" | "skillId" | "gradeBand" | "difficultyOffset"
>;
const tagRange = {
  "K–2": [0, 2],
  "3–5": [3, 5],
  "6–8": [6, 8],
  "9–12": [9, 12],
} as const satisfies Record<TemplateMetadata["gradeBand"], readonly number[]>;

export function auditGraph(input: {
  skills?: readonly Skill[];
  templates: readonly GraphTemplate[];
  archetypes?: readonly { id: string; summary: string }[];
  templateArchetypes?: Readonly<Record<string, readonly string[]>>;
  farGrades?: number;
}): GraphAudit {
  const skillList = input.skills ?? skills;
  const farGrades = input.farGrades ?? 3;
  const byId = new Map(skillList.map((skill) => [skill.id, skill]));
  const grade = (id: string) => gradeNumber[byId.get(id)!.gradeBand];
  const label = (id: string) => `${id} (${byId.get(id)!.gradeBand})`;
  const needed = new Set(skillList.flatMap((skill) => skill.prerequisites));
  const known = (skill: Skill) =>
    skill.prerequisites.filter((id) => byId.has(id));

  const oneWay: string[] = [];
  const repeated = new Set<string>();
  for (const skill of skillList)
    for (const relation of skill.connections ?? []) {
      const other = byId.get(relation.skillId);
      const back = other?.connections?.some(
        (c) =>
          c.skillId === skill.id &&
          c.kind === relation.kind &&
          c.direction !== relation.direction,
      );
      if (!back)
        oneWay.push(`${skill.id} ${relation.kind} ${relation.skillId}`);
      if (
        skill.prerequisites.includes(relation.skillId) ||
        other?.prerequisites.includes(skill.id)
      )
        repeated.add([skill.id, relation.skillId].sort().join(" + "));
    }

  const titles = new Map<string, string[]>();
  const misplaced: string[] = [];
  for (const template of input.templates) {
    const key = `${template.skillId}: ${template.title.trim().toLowerCase()}`;
    titles.set(key, [...(titles.get(key) ?? []), template.id]);
    if (!byId.has(template.skillId)) continue;
    const level = grade(template.skillId) + (template.difficultyOffset ?? 0);
    const [low, high] = tagRange[template.gradeBand];
    if (level < low - 1 || level > high + 1)
      misplaced.push(
        `${template.id} is tagged ${template.gradeBand} and served at ${level.toFixed(2)} in ${label(template.skillId)}`,
      );
  }

  const aligned = new Map<string, string[]>();
  for (const skill of skillList)
    for (const { standardId } of skill.alignments)
      aligned.set(standardId, [...(aligned.get(standardId) ?? []), skill.id]);
  const early: string[] = [];
  const spread: string[] = [];
  for (const [standardId, ids] of aligned) {
    // High-school standards name a category, not a grade.
    const own = /^(K|[1-8])\./.exec(standardId)?.[1];
    if (!own) continue;
    const grades = ids.map(grade);
    const at = own === "K" ? 0 : Number(own);
    for (const id of ids)
      if (at - grade(id) > 2) early.push(`${standardId} on ${label(id)}`);
    if (Math.max(...grades) - Math.min(...grades) > 2)
      spread.push(`${standardId}: ${ids.map(label).join(", ")}`);
  }

  const summaries = new Map<string, string[]>();
  for (const { id, summary } of input.archetypes ?? []) {
    const key = summary.trim().toLowerCase();
    summaries.set(key, [...(summaries.get(key) ?? []), id]);
  }
  const links = input.templateArchetypes;
  return {
    laterPrerequisites: skillList.flatMap((skill) =>
      known(skill)
        .filter((id) => grade(id) > grade(skill.id))
        .map((id) => `${label(skill.id)} needs ${label(id)}`),
    ),
    missingPrerequisites: skillList
      .filter((s) => grade(s.id) > 0 && s.prerequisites.length === 0)
      .map((s) => label(s.id)),
    farPrerequisites: skillList
      .filter(
        (s) =>
          known(s).length > 0 &&
          grade(s.id) - Math.max(...known(s).map(grade)) >= farGrades,
      )
      .map(
        (s) => `${label(s.id)} needs only ${known(s).map(label).join(", ")}`,
      ),
    unusedSkills: skillList
      .filter((s) => grade(s.id) < 12 && !needed.has(s.id))
      .map((s) => label(s.id)),
    relationsRepeatingPrerequisites: [...repeated],
    oneWayRelations: oneWay,
    duplicateTypeTitles: [...titles]
      .filter(([, ids]) => ids.length > 1)
      .map(([key, ids]) => `${key} (${ids.join(", ")})`),
    misplacedTypes: misplaced,
    earlyStandards: early,
    spreadStandards: spread,
    typesWithoutArchetype: links
      ? input.templates.filter((t) => !links[t.id]?.length).map((t) => t.id)
      : [],
    duplicateArchetypes: [...summaries.values()]
      .filter((ids) => ids.length > 1)
      .map((ids) => ids.join(" = ")),
  };
}
