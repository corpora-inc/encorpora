import { z } from "zod";
import { isEarned } from "../../../learning/earned";
import { learnerWhere } from "../../lib/learner-where";
import {
  areaIds,
  areaOf,
  areas,
  easiestFirst,
  strandAreas,
  type AreaId,
} from "../../../curriculum/areas";
export { areas, type AreaId };

export const catalogSchema = z.object({
  trial: z.object({ free: z.number().int().positive() }).optional(),
  skills: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      description: z.string(),
      gradeBand: z.string(),
      strand: z.string(),
      /** The skill's content area (curriculum/areas.ts), from the server. */
      area: z.enum(areaIds as [AreaId, ...AreaId[]]).optional(),
      /** The engine's calibrated difficulty: orders a grade's skills. */
      difficulty: z.number().optional(),
      /** A workbook can be held to it: it has a problem type that prints.
       * Absent from a server that makes no such workbook. */
      printable: z.boolean().optional(),
      prerequisites: z.array(z.string()),
      connections: z
        .array(
          z.object({
            skillId: z.string(),
            kind: z.enum(["extension", "application", "related"]),
            direction: z.enum(["forward", "backward"]),
            explanation: z.string(),
            templateIds: z.array(z.string()),
          }),
        )
        .optional(),
    }),
  ),
  templates: z.array(
    z.object({
      id: z.string(),
      skillId: z.string(),
      title: z.string().optional(),
    }),
  ),
});
export const progressSchema = z.object({
  asOf: z.string(),
  skills: z.array(
    z.object({
      skillId: z.string(),
      attempts: z.number().nonnegative(),
      independentCorrect: z.number().nonnegative(),
      independentOccasions: z.number().nonnegative(),
      status: z.enum(["new", "practicing", "review-ready"]),
      reviewDueAt: z.string().nullable(),
    }),
  ),
});
export type MapSkill = z.infer<typeof catalogSchema>["skills"][number];
export function connectionLabel(
  connection: Pick<
    NonNullable<MapSkill["connections"]>[number],
    "kind" | "direction"
  >,
) {
  if (connection.kind === "related") return "Related idea";
  if (connection.kind === "extension")
    return connection.direction === "forward"
      ? "Extend the idea"
      : "Earlier idea";
  return connection.direction === "forward" ? "See it applied" : "Useful idea";
}
export type Evidence = z.infer<typeof progressSchema>["skills"][number];
export const bands = [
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
];
/** Display choices only. Coordinates and learner levels use bands. */
export const courseChoices = [...bands, "discrete", "financial-algebra", "aqr"];
export function bandLabel(band: string) {
  return (
    (
      {
        K: "Kindergarten",
        "algebra-1": "Algebra 1",
        geometry: "Geometry",
        "algebra-2": "Algebra 2",
        precalculus: "Precalculus",
        discrete: "Discrete mathematics",
        "financial-algebra": "Financial algebra",
        aqr: "Advanced quantitative reasoning",
      } as Record<string, string>
    )[band] ?? `Grade ${band}`
  );
}
export const illuminationPolicy = {
  version: "illumination-v1",
  stageSuccesses: [1, 5, 15],
  maximum: 10,
  independentSuccessesForFull: 20,
} as const;
export function illumination(evidence?: Pick<Evidence, "independentCorrect">) {
  return Math.min(
    illuminationPolicy.maximum,
    ((evidence?.independentCorrect ?? 0) /
      illuminationPolicy.independentSuccessesForFull) *
      illuminationPolicy.maximum,
  );
}
/** Earned successes persist; recent strength changes independently. No mastery percentage. */
export function skillLight(evidence?: Evidence) {
  const successes = evidence?.independentCorrect ?? 0;
  const score = illumination(evidence),
    strong = evidence?.status === "review-ready";
  return {
    intensity: successes ? 0.25 + score * 0.04 + (strong ? 0.45 : 0) : 0.07,
    glow: successes ? 0.25 + score * 0.035 + (strong ? 0.2 : 0) : 0.12,
    stage: illuminationPolicy.stageSuccesses.filter(
      (threshold) => successes >= threshold,
    ).length,
    strong,
    score,
  };
}
/** A skill's content area: the server's word for it, else the shared
 * table's (curriculum/areas.ts). A skill neither knows (a catalog newer than
 * this page) is logged and drawn with the first area. */
export function skillArea(skill: Pick<MapSkill, "id" | "strand" | "area">) {
  if (skill.area) return skill.area;
  try {
    return areaOf(skill);
  } catch (error) {
    console.error(error);
    return areaIds[0]!;
  }
}
/** The area's place in the five: its hue (`--atlas-area-<n>`) and column. */
export function areaSlot(skill: Pick<MapSkill, "id" | "strand" | "area">) {
  return areaIds.indexOf(skillArea(skill));
}
/** `?area=` on a Pathways address: one area, or all. */
export function areaParam(value: unknown): AreaId | null {
  return areaIds.includes(value as AreaId) ? (value as AreaId) : null;
}
/** Stable per-ID anchors prevent catalog additions from reindexing whole areas. */
function stableFraction(id: string) {
  let hash = 2166136261;
  for (const character of id)
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x7feb352d);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x846ca68b);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 4294967296;
}
export function layout(skills: MapSkill[]) {
  const ordered = [...skills].sort((a, b) => a.id.localeCompare(b.id));
  const points = ordered.map((skill) => {
    const area = areaSlot(skill);
    const grade = Math.max(0, bands.indexOf(skill.gradeBand));
    const angle =
      (area * 2 * Math.PI) / areas.length +
      (stableFraction(`${skill.id}:angle`) - 0.5) * 0.84;
    const radius =
      14 + grade * 5.4 + (stableFraction(`${skill.id}:radius`) - 0.5) * 4;
    return {
      skill,
      position: [
        Math.cos(angle) * radius * 1.18,
        Math.sin(angle) * radius * 0.7 + (grade - 6) * 4.4,
        28 - grade * 4.8 + Math.sin(angle * 3 + grade * 0.6) * 8,
      ] as [number, number, number],
    };
  });
  // Separate dense areas without a live force simulation or a jumping map.
  for (let pass = 0; pass < 36; pass++) {
    for (let i = 0; i < points.length; i++)
      for (let j = i + 1; j < points.length; j++) {
        const a = points[i]!.position,
          b = points[j]!.position;
        const dx = b[0] - a[0],
          dy = b[1] - a[1],
          d = Math.hypot(dx, dy);
        if (d < 3.9 && d > 0) {
          const push = (3.9 - d) * 0.25;
          a[0] -= (dx / d) * push;
          a[1] -= (dy / d) * push;
          b[0] += (dx / d) * push;
          b[1] += (dy / d) * push;
        }
      }
  }
  const byId = new Map(points.map((p) => [p.skill.id, p]));
  return skills.map((s) => byId.get(s.id)!);
}
/** Cycle-safe transitive paths. Edges retain prerequisite → dependent direction. */
export function connections(skills: MapSkill[], id: string) {
  const byId = new Map(skills.map((s) => [s.id, s]));
  const walk = (reverse: boolean) => {
    const found = new Set<string>();
    const pending = [id];
    while (pending.length) {
      const current = pending.pop()!;
      const next = reverse
        ? skills
            .filter((s) => s.prerequisites.includes(current))
            .map((s) => s.id)
        : (byId.get(current)?.prerequisites ?? []);
      for (const key of next)
        if (key !== id && byId.has(key) && !found.has(key)) {
          found.add(key);
          pending.push(key);
        }
    }
    return found;
  };
  return { prerequisites: walk(false), dependents: walk(true) };
}

/** Authored connections come first; shared foundations fill the remaining suggestions. */
export function relatedConnections(skills: MapSkill[], id: string, limit = 5) {
  const selected = skills.find((s) => s.id === id);
  if (!selected) return [];
  const paths = connections(skills, id);
  const grade = bands.indexOf(selected.gradeBand);
  const byId = new Map(skills.map((s) => [s.id, s]));
  const seen = new Set([id]);
  const authored = (selected.connections ?? []).flatMap((connection) => {
    const skill = byId.get(connection.skillId);
    if (!skill || seen.has(skill.id)) return [];
    seen.add(skill.id);
    return [{ skill, connection }];
  });
  const inferred = skills
    .filter(
      (s) =>
        !seen.has(s.id) &&
        !paths.prerequisites.has(s.id) &&
        !paths.dependents.has(s.id) &&
        Math.abs(bands.indexOf(s.gradeBand) - grade) <= 2,
    )
    .map((skill) => ({
      skill,
      shared: skill.prerequisites.filter((id) =>
        selected.prerequisites.includes(id),
      ).length,
    }))
    .filter((s) => s.shared > 0)
    .sort((a, b) => b.shared - a.shared || a.skill.id.localeCompare(b.skill.id))
    .slice(0, Math.max(0, limit - authored.length))
    .map((s) => ({ skill: s.skill, connection: undefined }));
  return [...authored, ...inferred];
}

/** Navigation only; prerequisite traversal and scheduling never consume these edges. */
export function relatedSkills(skills: MapSkill[], id: string, limit = 5) {
  return relatedConnections(skills, id, limit).map((item) => item.skill);
}

const estimateSchema = z.object({
  level: z.number().finite(),
  sd: z.number().nonnegative(),
  answered: z.number().nonnegative(),
  independent: z.number().nonnegative(),
  // The likely range the server reports (`reportEstimate`), which every
  // "where" reads (lib/learner-where.ts).
  low: z.number().finite().optional(),
  high: z.number().finite().optional(),
});
export const frontierSchema = z.object({
  expected: z.number().finite(),
  overall: estimateSchema,
  strands: z.record(z.string(), estimateSchema),
  adaptive: estimateSchema.optional(),
  strandPriorSd: z.number().finite().positive().optional(),
});
export type Frontier = z.infer<typeof frontierSchema>;
/** Where the learner is on the map, in grade bands: the whole grades of
 * the likely range (`lo`…`hi`) and the best guess (`best`), the same answer
 * the child page gives (lib/learner-where.ts). */
export function frontierRange(frontier: Frontier, strand?: string) {
  const where = learnerWhere(
    strand ? frontier.strands[strand] : frontier.overall,
  );
  if (!where) return null;
  return {
    level: where.level,
    lo: where.range.from,
    hi: where.range.to,
    best: where.best,
  };
}

/**
 * The skills that make up "my level" on the map: the estimated range the map
 * outlines (lib/learner-where.ts, as the child page states it), in the areas
 * the learner has worked in (`wide`), and in the one area with the most work
 * (`close`, for when `wide` spans the whole map). Skills earned below the
 * range light the map, but "Where you are" never flies to them. Null until
 * there is an estimate from answers.
 */
export function levelRegion(skills: MapSkill[], frontier?: Frontier) {
  const range = frontier ? frontierRange(frontier) : null;
  if (!frontier || !range) return null;
  const inRange = skills.filter((s) => {
    const grade = bands.indexOf(s.gradeBand);
    return grade >= range.lo && grade <= range.hi;
  });
  // An estimate past either end of the curriculum: its nearest band.
  const nearest = Math.min(bands.length - 1, Math.max(0, range.best));
  const region = inRange.length
    ? inRange
    : skills.filter((s) => bands.indexOf(s.gradeBand) === nearest);
  const work = areas.map(() => 0);
  for (const [strand, estimate] of Object.entries(frontier.strands)) {
    const area = areaIds.indexOf(strandAreas[strand]!);
    if (area >= 0) work[area]! += estimate.answered;
  }
  const top = work.indexOf(Math.max(...work));
  const unique = (list: MapSkill[]) => [...new Set(list.map((s) => s.id))];
  const worked = region.filter((s) => work[areaSlot(s)]! > 0);
  const wide = unique(worked.length ? worked : region);
  const close = unique(region.filter((s) => areaSlot(s) === top));
  if (!wide.length) return null;
  return { wide, close: work[top]! > 0 && close.length ? close : wide };
}

/** One grade band of the flat pathway (PathwayPlan): its skills by area, a
 * list per area in the five-area order, each easiest to hardest. */
export type PlanRow = { band: string; index: number; areas: MapSkill[][] };
/**
 * The curriculum as a flat pathway: a row per grade band, first steps to
 * precalculus, each holding its skills by area, each area's list in
 * prerequisite order, easiest first (curriculum/areas.ts `easiestFirst`). A
 * band with no skills has no row; a skill of an unknown band sits with the
 * first, as the 3D layout places it. With `only`, the other areas' lists
 * are empty and a band with none of it has no row.
 */
export function planRows(
  skills: readonly MapSkill[],
  only: AreaId | null = null,
): PlanRow[] {
  const rows = bands.map((band, index) => ({
    band,
    index,
    areas: areas.map((): MapSkill[] => []),
  }));
  for (const skill of skills) {
    const area = areaSlot(skill);
    if (only && areaIds[area] !== only) continue;
    rows[Math.max(0, bands.indexOf(skill.gradeBand))]!.areas[area]!.push(skill);
  }
  for (const row of rows)
    row.areas = row.areas.map((list) =>
      easiestFirst(list, skills, (skill) => skill.difficulty ?? Infinity),
    );
  return rows.filter((row) => row.areas.some((area) => area.length));
}
/**
 * The bands "Where you are" covers on the flat pathway: those inside the
 * estimated range, else the one nearest the estimate (past either end of
 * the curriculum). Only bands that have a row count.
 */
export function bandsHere(
  range: { lo: number; hi: number; level: number },
  rows: readonly Pick<PlanRow, "index">[],
): Set<number> {
  const inside = rows
    .map((row) => row.index)
    .filter((index) => index >= range.lo && index <= range.hi);
  if (inside.length || !rows.length) return new Set(inside);
  const nearest = rows.reduce((best, row) =>
    Math.abs(row.index - range.level) < Math.abs(best.index - range.level)
      ? row
      : best,
  );
  return new Set([nearest.index]);
}

/** The band "Where you are" names on the flat pathway: the best guess, as
 * the child page names it (lib/learner-where.ts), when it has a row; else
 * the first band of the likely range. */
export function hereBand(
  here: { best?: number } | null,
  rows: readonly Pick<PlanRow, "index" | "band">[],
  inRange: ReadonlySet<number>,
): string | undefined {
  return (
    rows.find((row) => row.index === here?.best && inRange.has(row.index)) ??
    rows.find((row) => inRange.has(row.index))
  )?.band;
}

/** A skill on the grades view, in the summary's own words: earned (an
 * independent success), in progress (answered, not yet on its own), or not
 * started. */
export type SkillState = "earned" | "progress" | "new";
export function skillState(evidence?: Evidence): SkillState {
  if (isEarned(evidence)) return "earned";
  return evidence?.attempts ? "progress" : "new";
}
