import type {
  CurriculumGoal,
  PracticeLink,
} from "../curriculum/alignment/contracts.js";
import type { SkillEvidence } from "../server/evidence.js";
import {
  DEFAULT_LESSON_READINESS,
  type PracticePolicy,
} from "./practice-policy.js";
import {
  selectionDistribution,
  type SelectionCandidate,
  type WeightedCandidate,
} from "./selection-policy.js";

import { prepareLesson } from "./lesson-readiness.js";
type Stage = "prerequisites" | "targets" | "review" | "mixed";
type Family = SelectionCandidate["template"];
type Candidate = SelectionCandidate & { fresh: boolean };
type Outcomes = SkillEvidence["recentOutcomes"];
const independent = (o: Outcomes[number]) =>
  o.correct && !o.assisted && (o.evidenceWeight ?? 1) >= 1;

/** Restrict the check to the named family when the mapping is narrower
 * than a skill. Never credit an ancestor for an answer to its descendant. */
function demonstrated(recent: readonly boolean[], count: number) {
  return recent.length >= count && recent.slice(-count).every(Boolean);
}

function contains(links: readonly PracticeLink[]) {
  const skills = new Set<string>(),
    types = new Set<string>();
  for (const l of links) {
    if (l.templateIds) for (const id of l.templateIds) types.add(id);
    else skills.add(l.skillId);
  }
  return (f: Family) => skills.has(f.skillId) || types.has(f.id);
}

/** Prepare evidence once per batch. The closest unfinished prerequisites
 * are used first. Go farther back only when a nearer step is out of reach
 * or the learner is struggling with it. A completed step ends that branch. */
export function lessonFocus(
  goals: readonly CurriculumGoal[],
  stats: ReadonlyMap<string, SkillEvidence>,
  nodes: ReadonlyMap<
    string,
    { prerequisites: readonly string[]; strand?: string }
  >,
  policy: PracticePolicy,
) {
  const rules = policy.lessonFocus ?? DEFAULT_LESSON_READINESS;
  const unique = new Map<string, CurriculumGoal>();
  const revisions = new Set<string>();
  for (const g of goals) {
    const key = JSON.stringify(
      [
        ...new Set(
          g.links.map((l) =>
            JSON.stringify([
              l.role,
              l.skillId,
              l.distance,
              l.templateIds?.slice().sort(),
            ]),
          ),
        ),
      ].sort(),
    );
    unique.set(
      g.targetShares
        ? JSON.stringify([key, Object.entries(g.targetShares).sort()])
        : key,
      g,
    );
    revisions.add(g.revision);
  }
  const distinct = [...unique.keys()].sort().map((k) => unique.get(k)!);
  const settings = rules.readiness;
  const gradual = settings
    ? distinct.map((goal) => prepareLesson(goal, stats, nodes, rules, settings))
    : [];
  const groups = (settings ? [] : distinct).map((goal) => {
    const recent = (l: PracticeLink) =>
      stats.get(l.skillId)?.recentOutcomes ?? [];
    const ready = (l: PracticeLink) =>
      stats.get(l.skillId)?.status === "review-ready";
    const targets = goal.links.filter((l) => l.role === "target");
    function history(l: PracticeLink, id?: string) {
      return id
        ? (goal.familyOutcomes?.get(id) ??
            recent(l)
              .filter((o) => o.templateId === id)
              .map(independent))
        : recent(l).map(independent);
    }
    function incomplete(l: PracticeLink, short: boolean): PracticeLink[] {
      const done = (id?: string) => {
        const results = history(l, id);
        if (short && demonstrated(results, rules.prerequisiteStreak))
          return true;
        return id
          ? results.length >= 5 &&
              results.at(-1) &&
              results.slice(-5).filter(Boolean).length >= 4
          : ready(l);
      };
      if (!l.templateIds) return done() ? [] : [l];
      const ids = l.templateIds.filter((id) => !done(id));
      return ids.length ? [{ ...l, templateIds: ids }] : [];
    }
    const pending = targets.flatMap((l) => incomplete(l, false));
    const extensions = contains(
      goal.links.filter((l) => l.role === "extension"),
    );
    const target = contains(targets),
      unfinished = contains(pending);
    const required = goal.links.filter((l) => l.role === "prerequisite");
    const unresolved = required.flatMap((l) => incomplete(l, true));
    const missing = contains(unresolved);
    const developing = contains(required.flatMap((l) => incomplete(l, false)));
    const blocked = new Set(unresolved.map((l) => l.skillId));
    const struggling = new Set(
      unresolved
        .filter((l) =>
          (l.templateIds ?? [undefined]).some(
            (id) =>
              history(l, id)
                .slice(-policy.support.errorWindow)
                .filter((win) => !win).length >= policy.support.errorsToRepair,
          ),
        )
        .map((l) => l.skillId),
    );
    const first = new Set(
      required.filter((l) => !l.distance).map((l) => l.skillId),
    );
    for (const l of pending)
      for (const parent of nodes.get(l.skillId)?.prerequisites ?? [])
        first.add(parent);
    // A flattened or independently supplied goal may have no graph edges.
    if (!first.size)
      for (const l of required) if (l.distance === 1) first.add(l.skillId);
    return <T extends Candidate>(pool: readonly T[]) => {
      if (!targets.length) return;
      if (!pending.length)
        return { stage: "review" as const, match: target, extensions };
      const reachable = pool.filter(
        (c) => missing(c.template) && !target(c.template),
      );
      const available = new Set(reachable.map((c) => c.template.skillId));
      const seen = new Map<string, boolean>(),
        closest = new Set<string>();
      function visit(skill: string): boolean {
        if (!blocked.has(skill)) return false;
        if (seen.has(skill)) return seen.get(skill)!;
        seen.set(skill, false);
        let found = false;
        if (!available.has(skill) || struggling.has(skill)) {
          for (const parent of nodes.get(skill)?.prerequisites ?? [])
            if (visit(parent)) found = true;
        }
        if (!found && available.has(skill)) {
          closest.add(skill);
          found = true;
        }
        seen.set(skill, found);
        return found;
      }
      for (const id of first) visit(id);
      if (closest.size) {
        return {
          stage: "prerequisites" as const,
          match: (f: Family) =>
            closest.has(f.skillId) && missing(f) && !target(f),
        };
      }
      if (pool.some((c) => unfinished(c.template)))
        return { stage: "targets" as const, match: unfinished };
      // If the next step is above the working ceiling, consolidate the
      // nearest reachable step up to review readiness. Never raise the ceiling.
      const steps = pool.filter(
        (c) => developing(c.template) && !target(c.template),
      );
      const distance = Math.min(
        ...required
          .filter((l) => steps.some((c) => c.template.skillId === l.skillId))
          .map((l) => l.distance),
      );
      if (Number.isFinite(distance)) {
        const nearest = contains(
          required.filter((l) => l.distance === distance),
        );
        return {
          stage: "prerequisites" as const,
          match: (f: Family) => nearest(f) && developing(f) && !target(f),
        };
      }
    };
  });
  return { groups, gradual, revisions: [...revisions].sort(), rules };
}

type Focus = ReturnType<typeof lessonFocus>;

/** Keep the ordinary draw (including reserved support) as the comparison.
 * Normalize the lesson, next steps and remaining practice separately so
 * abundance of unrelated families cannot dilute the requested shares. */
export function lessonDistribution<T extends Candidate>(
  base: WeightedCandidate<T>[],
  pool: readonly T[],
  focus: Focus,
  policy: PracticePolicy,
  gap: (candidate: T) => number = () => 0,
): WeightedCandidate<T>[] {
  const { rules } = focus;
  type Row = WeightedCandidate<T>;
  const mass = new Map<string, { row: Row; lesson: number; other: number }>();
  const original = new Map(
    base.map((e) => [e.candidate.template.id, e.trace.probability]),
  );
  const stages = new Set<Stage>();
  let count = 0,
    extensionShare = 0,
    guidedShare = 0;
  function add(entries: Row[], amount: number, kind: "lesson" | "other") {
    if (!amount || !entries.length) return;
    const total = entries.reduce((sum, e) => sum + e.trace.probability, 0);
    for (const row of entries) {
      const id = row.candidate.template.id;
      let entry = mass.get(id);
      if (!entry) mass.set(id, (entry = { row, lesson: 0, other: 0 }));
      entry[kind] += (amount * row.trace.probability) / total;
    }
  }
  function rank(list: readonly T[]) {
    const fresh = list.filter((c) => c.fresh);
    return selectionDistribution(
      fresh.length ? fresh : list,
      undefined,
      policy,
    );
  }
  for (const allocate of focus.gradual) {
    const group = allocate(pool, base, rank, gap);
    if (!group) continue;
    for (const { row, weight } of group.guided) add([row], weight, "lesson");
    add(group.next, group.extra, "lesson");
    add(group.rest, 1 - group.share, "other");
    stages.add(group.stage);
    guidedShare += group.share;
    extensionShare += group.extra;
    count++;
  }
  for (const resolve of focus.groups) {
    const group = resolve(pool);
    if (!group || !rules[group.stage]) continue;
    const primary = rank(pool.filter((c) => group.match(c.template)));
    if (!primary.length) continue;
    const outside = (t: Family) => !group.match(t);
    let rest = base.filter((e) => outside(e.candidate.template));
    if (!rest.length) rest = rank(pool.filter((e) => outside(e.template)));
    const share = rest.length ? rules[group.stage] : 1;
    const next =
      group.extensions && rules.extension && share < 1
        ? rank(
            pool.filter(
              (c) => outside(c.template) && group.extensions!(c.template),
            ),
          )
        : [];
    const extension = next.length ? rules.extension : 0;
    add(primary, share, "lesson");
    add(next, extension, "lesson");
    add(rest, 1 - share - extension, "other");
    stages.add(group.stage);
    guidedShare += share + extension;
    extensionShare += extension;
    count++;
  }
  if (!count) return base;
  // Rebuild the hierarchy from the final joint probabilities, including
  // families that were absent from the unfocused utility window.
  const objectives = new Map<string, number>(),
    skills = new Map<string, number>();
  for (const { row, lesson, other } of mass.values()) {
    const { objectiveId } = row.trace,
      { skillId } = row.candidate.template;
    const p = (lesson + other) / count;
    objectives.set(objectiveId, (objectives.get(objectiveId) ?? 0) + p);
    skills.set(skillId, (skills.get(skillId) ?? 0) + p);
  }
  const share = guidedShare / count;
  const stage = stages.size === 1 ? [...stages][0]! : "mixed";
  return [...mass.values()].map(({ row, lesson, other }) => {
    const { candidate, trace } = row;
    const probability = (lesson + other) / count;
    const objectiveProbability = objectives.get(trace.objectiveId)!;
    const skill = skills.get(candidate.template.skillId)!;
    return {
      candidate,
      trace: {
        ...trace,
        probability,
        objectiveProbability,
        skillProbability: skill / objectiveProbability,
        familyProbability: probability / skill,
        curriculum: {
          revisions: focus.revisions,
          policyVersion: rules.version,
          stage,
          share,
          extensionShare: extensionShare / count,
          weight: lesson / (lesson + other),
          baselineProbability: original.get(candidate.template.id) ?? 0,
          preferenceProbability: lesson / guidedShare,
          otherProbability: share < 1 ? other / (count - guidedShare) : 0,
        },
      },
    };
  });
}
