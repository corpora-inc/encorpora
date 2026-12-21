import type {
  CurriculumGoal,
  PracticeLink,
} from "../curriculum/alignment/contracts.js";
import type { SkillEvidence } from "../server/evidence.js";
import { DEFAULT_FRONTIER_POLICY } from "./frontier-policy.js";
import type { PracticePolicy } from "./practice-policy.js";
import type {
  SelectionCandidate,
  WeightedCandidate,
} from "./selection-policy.js";

type Rules = NonNullable<PracticePolicy["lessonFocus"]>;
type Settings = NonNullable<Rules["readiness"]>;
type Candidate = SelectionCandidate & { fresh: boolean; strand?: string };
type Part = {
  skill: string;
  family?: string;
  history: readonly boolean[];
  evidence: number;
  parents: Part[];
  target: boolean;
};
type Node = { prerequisites: readonly string[]; strand?: string };
const matches = (part: Part, t: SelectionCandidate["template"]) =>
  part.skill === t.skillId && (!part.family || part.family === t.id);

// The order matters. One family cannot confirm another, and an answer that
// qualifies several overlapping targets advances review only once.
function reviewFraction(
  targets: Part[],
  history: CurriculumGoal["targetOutcomes"],
  settings: Settings,
) {
  if (!targets.length || !history?.length) return 0;
  const bySkill = new Map<string, Part[]>();
  const recent = new Map<Part, boolean[]>();
  for (const part of targets) {
    const list = bySkill.get(part.skill) ?? [];
    list.push(part);
    bySkill.set(part.skill, list);
  }
  const qualified = new Set<Part>();
  let established = false,
    steps = 0;
  for (const a of history) {
    let relevant = false;
    for (const part of bySkill.get(a.skillId) ?? []) {
      if (part.family && part.family !== a.templateId) continue;
      relevant = true;
      const window = [...(recent.get(part) ?? []), a.independent].slice(-5);
      recent.set(part, window);
      if (
        a.independent &&
        window.length === 5 &&
        window.filter(Boolean).length >= settings.reviewWins
      )
        qualified.add(part);
      else qualified.delete(part);
    }
    if (!relevant) continue;
    const ready = qualified.size === targets.length;
    if (!a.independent) steps = Math.max(0, steps - 1);
    else if (ready && established)
      steps = Math.min(settings.confirmations, steps + 1);
    established = ready || steps > 0;
  }
  return steps / settings.confirmations;
}

/** Schedule a lesson without awarding mastery or modifying the learner's
 * placement. Compile the incoming branches and evidence once per batch. */
export function prepareLesson(
  goal: CurriculumGoal,
  stats: ReadonlyMap<string, SkillEvidence>,
  nodes: ReadonlyMap<string, Node>,
  rules: Rules,
  settings: Settings,
) {
  const keep = Math.pow(0.5, 1 / settings.halfLife);
  const update = (prior: number, h: readonly boolean[]) =>
    h.reduce((q, win) => keep * q + (1 - keep) * Number(win), prior);
  const bySkill = new Map<string, Part[]>();
  const explicit = new Set<Part>();
  const targets: Part[] = [];
  const extensions = goal.links.filter((l) => l.role === "extension");
  function include(l: PracticeLink, family?: string) {
    const skill = l.skillId;
    const parts = bySkill.get(skill) ?? [];
    let part = parts.find((p) => p.family === family);
    if (!part) {
      const scoped = family ? goal.familyOutcomes : goal.skillOutcomes;
      const history = scoped
        ? (scoped.get(family ?? skill) ?? [])
        : (stats.get(skill)?.recentOutcomes ?? [])
            .filter((a) => !family || a.templateId === family)
            .map(
              (a) => a.correct && !a.assisted && (a.evidenceWeight ?? 1) >= 1,
            );
      part = {
        skill,
        family,
        history,
        evidence: update(0, history),
        parents: [],
        target: false,
      };
      parts.push(part);
      bySkill.set(skill, parts);
    }
    if (l.role === "target" && !part.target) {
      part.target = true;
      targets.push(part);
    } else if (l.role === "prerequisite" && !l.distance) explicit.add(part);
  }
  for (const l of goal.links)
    if (l.role === "target" || l.role === "prerequisite") {
      if (l.templateIds) for (const id of l.templateIds) include(l, id);
      else include(l);
    }
  const first = goal.links.filter(
    (l) => l.role === "prerequisite" && l.distance === 1,
  );
  // Reverse postorder visits a shared prerequisite just once, after all its
  // children have passed it their unused weight. Ignore cyclic back edges.
  const order: Part[] = [],
    stack = new Set<Part>(),
    done = new Set<Part>();
  function visit(p: Part) {
    if (done.has(p)) return;
    stack.add(p);
    const parents = new Set<Part>(p.target ? explicit : []);
    for (const id of nodes.get(p.skill)?.prerequisites ?? [])
      for (const parent of bySkill.get(id) ?? []) parents.add(parent);
    if (p.target && !parents.size && !nodes.has(p.skill))
      for (const link of first)
        for (const parent of bySkill.get(link.skillId) ?? [])
          parents.add(parent);
    for (const parent of parents) {
      if ((parent.target && !goal.targetShares) || stack.has(parent)) continue;
      visit(parent);
      p.parents.push(parent);
    }
    stack.delete(p);
    done.add(p);
    order.push(p);
  }
  targets.forEach(visit);
  order.reverse();
  // A class studying a broad course can reach review on one lesson while
  // learning another. Preserve the joint qualification rule for single lessons.
  const joint = goal.targetShares
    ? 0
    : reviewFraction(targets, goal.targetOutcomes, settings);
  const progress = new Map<Part, number>();
  if (goal.targetShares) {
    const attempts = new Map<
      string,
      NonNullable<CurriculumGoal["targetOutcomes"]>[number][]
    >();
    for (const a of goal.targetOutcomes ?? []) {
      const list = attempts.get(a.templateId) ?? [];
      list.push(a);
      attempts.set(a.templateId, list);
    }
    for (const p of targets)
      progress.set(p, reviewFraction([p], attempts.get(p.family!), settings));
  }
  const branches = new Map<Part, Part[][]>();
  if (goal.targetShares)
    for (const p of order) {
      const group = new Map<string, Part[]>();
      for (const parent of p.parents) {
        const list = group.get(parent.skill) ?? [];
        list.push(parent);
        group.set(parent.skill, list);
      }
      branches.set(p, [...group.values()]);
    }
  const strands = new Set(targets.map((t) => nodes.get(t.skill)?.strand));
  const extension = (t: Candidate) =>
    extensions.some(
      (l) =>
        l.skillId === t.template.skillId &&
        (!l.templateIds || l.templateIds.includes(t.template.id)) &&
        (!l.distance || strands.has(t.strand)),
    );
  const related = (c: Candidate) =>
    (bySkill.get(c.template.skillId) ?? []).some((p) => matches(p, c.template));
  const other = (c: Candidate) =>
    !related(c) &&
    !extensions.some(
      (l) =>
        l.skillId === c.template.skillId &&
        (!l.templateIds || l.templateIds.includes(c.template.id)),
    );
  const slope = DEFAULT_FRONTIER_POLICY.response.discrimination;
  function readiness(part: Part, gap: number, incoming?: Part[][]) {
    // Relative odds on the frontier response curve. With no direct evidence,
    // share attention with incoming branches. A weak branch matters more
    // under the geometric mean, but never vetoes the entire lesson.
    const n = incoming?.length ?? part.parents.length;
    const prior = Math.exp(-slope * Math.max(0, gap)) / (1 + n);
    // A missed foundational task with no earlier branch remains eligible for
    // repair. A gap above the working level still reduces its share.
    if (goal.targetShares && !n) return prior;
    const estimate = n
      ? Math.exp(
          (incoming
            ? incoming.map(
                (group) =>
                  group.reduce((a, p) => a + p.evidence, 0) / group.length,
              )
            : part.parents.map((p) => p.evidence)
          ).reduce(
            (total, evidence) =>
              total + Math.log(prior + (1 - prior) * evidence),
            0,
          ) / n,
        )
      : prior;
    return update(estimate, part.history);
  }
  return function allocate<T extends Candidate>(
    pool: readonly T[],
    base: WeightedCandidate<T>[],
    rank: (list: readonly T[]) => WeightedCandidate<T>[],
    gap: (c: T) => number,
  ) {
    const available = new Map<Part, T[]>();
    for (const c of pool) {
      const parts = bySkill.get(c.template.skillId);
      if (!parts) continue;
      for (const p of parts) {
        if (
          !matches(p, c.template) ||
          (!p.target && parts.some((t) => t.target && matches(t, c.template)))
        )
          continue;
        const list = available.get(p) ?? [];
        list.push(c);
        available.set(p, list);
      }
    }
    if (!available.size) return;
    // Course plans divide the target share across standards or exam domains.
    // Readiness can pass unused attention back to prerequisites as usual.
    const emphasis = (p: Part) =>
      p.target && p.family ? (goal.targetShares?.[p.family] ?? 1) : 1;
    // Reallocate unreachable shares inside the course. A prerequisite can
    // still be delivered when its target is unavailable on this client.
    const reachable = new Set(available.keys());
    if (goal.targetShares)
      for (let i = order.length - 1; i >= 0; i--) {
        const p = order[i]!;
        if (p.parents.some((q) => reachable.has(q))) reachable.add(p);
      }
    const eligible = goal.targetShares
      ? targets.filter((p) => reachable.has(p))
      : targets;
    const portion = (p: Part) =>
      goal.targetShares
        ? available.has(p)
          ? (progress.get(p) ?? 0)
          : 0
        : joint;
    const sum = eligible.reduce((n, p) => n + emphasis(p), 0);
    const review =
      goal.targetShares && sum
        ? eligible.reduce((n, p) => n + emphasis(p) * portion(p), 0) / sum
        : joint;
    const mass = new Map<Part, number>();
    function pass(parts: Part[], amount: number, initial = false) {
      const need = (p: Part) =>
        initial
          ? emphasis(p) * (1 - p.evidence) * (1 - portion(p))
          : 1 - p.evidence;
      const total = parts.reduce((n, p) => n + need(p), 0);
      if (!total || amount <= 0) return;
      for (const p of parts)
        mass.set(p, (mass.get(p) ?? 0) + (amount * need(p)) / total);
    }
    pass(eligible, 1 - review, true);
    const reviewMass = goal.targetShares
      ? sum
      : targets.filter((t) => available.has(t)).length;
    const guided: { row: WeightedCandidate<T>; weight: number }[] = [];
    let target = 0,
      earlier = 0;
    for (const p of order) {
      const input = mass.get(p) ?? 0;
      let residual = input;
      // A restricted client can lack a whole branch. Use exactly the
      // same branches to estimate readiness and to route repair work.
      const viable = branches
        .get(p)
        ?.map((group) => group.filter((q) => reachable.has(q)))
        .filter((group) => group.length);
      const candidates = available.get(p);
      if (candidates)
        for (const row of rank(candidates)) {
          const probability = row.trace.probability;
          const direct =
            input * probability * readiness(p, gap(row.candidate), viable);
          residual -= direct;
          const weight = p.target
            ? direct * rules.targets +
              (reviewMass
                ? (portion(p) * rules.review * probability * emphasis(p)) /
                  reviewMass
                : 0)
            : direct * rules.prerequisites;
          if (weight > 0) {
            if (p.target) target += weight;
            else earlier += weight;
            guided.push({ row, weight });
          }
        }
      if (viable) {
        const needs = viable.map(
          (group) =>
            group.reduce((a, q) => a + 1 - q.evidence, 0) / group.length,
        );
        const total = needs.reduce((a, b) => a + b, 0);
        if (total)
          viable.forEach((group, i) =>
            pass(group, (residual * needs[i]!) / total),
          );
      } else pass(p.parents, residual);
    }
    if (!guided.length) return;
    const next = review
      ? rank(pool.filter((c) => gap(c) <= 0 && !related(c) && extension(c)))
      : [];
    const extra = next.length ? rules.extension * review : 0;
    let rest = base.filter((e) => other(e.candidate));
    if (!rest.length) rest = rank(pool.filter((c) => gap(c) <= 0 && other(c)));
    // If a restricted client only has mapped content, keep the ordinary
    // distribution for the remainder instead of magnifying a tiny probability.
    if (!rest.length) rest = base;
    const stage =
      review === 1
        ? "review"
        : target && earlier
          ? "mixed"
          : target
            ? "targets"
            : "prerequisites";
    return {
      guided,
      share: Math.min(1, target + earlier + extra),
      next,
      extra,
      rest,
      stage,
    } as const;
  };
}
