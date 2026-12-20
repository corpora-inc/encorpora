import type {
  CurriculumGoal,
  PracticeLink,
} from "../curriculum/alignment/contracts.js";
import type { SkillEvidence } from "../server/evidence.js";
import { DEFAULT_CURRICULUM_POLICY } from "./practice-policy.js";

type Family = { id: string; skillId: string };
type Affinity = (template: Family) => number;
export type CurriculumPreference = {
  revisions: readonly string[];
  policyVersion: string;
  share: number;
  groups: readonly Affinity[];
  weight: Affinity;
};

/** Read only direct, independent results. A sibling family cannot satisfy a
 * scoped link. A past success on it followed by a miss is not enough either. */
function need(
  link: PracticeLink,
  evidence: SkillEvidence | undefined,
  window: number,
) {
  if (!evidence) return 1;
  const recent = link.templateIds
    ? evidence.recentOutcomes.filter((o) =>
        link.templateIds!.includes(o.templateId),
      )
    : evidence.recentOutcomes;
  const independent = (o: SkillEvidence["recentOutcomes"][number]) =>
    o.correct && !o.assisted && (o.evidenceWeight ?? 1) >= 1;
  if (
    evidence.status === "review-ready" &&
    (!link.templateIds || (recent.length > 0 && independent(recent.at(-1)!)))
  )
    return 0;
  const successes = recent.slice(-window).filter(independent).length;
  return 1 - Math.min(window - 1, successes) / window;
}

/** Compile once per batch. Only explicit targets and prerequisites keep a
 * goal open. Other links fade with them. Retain one copy of each effective
 * goal so that repeated assignments cannot buy a larger share. */
export function curriculumPreference(
  goals: readonly CurriculumGoal[] | undefined,
  evidence: ReadonlyMap<string, SkillEvidence>,
  rules = DEFAULT_CURRICULUM_POLICY,
): CurriculumPreference | undefined {
  if (!goals?.length || !rules.share) return;
  const revisions = new Set<string>();
  const groups = new Map<string, Affinity>();
  for (const goal of goals) {
    const skills = new Map<string, number>();
    const families = new Map<string, Map<string, number>>();
    const links = goal.links.map((link) => ({
      link,
      required:
        link.distance === 0 &&
        (link.role === "target" || link.role === "prerequisite"),
      strength:
        need(link, evidence.get(link.skillId), rules.fadeWindow) *
        rules.roles[link.role] *
        rules.distanceDecay ** link.distance,
    }));
    let remaining = 0;
    for (const { required, strength } of links) {
      if (required) remaining = Math.max(remaining, strength);
    }
    if (!remaining) continue;
    for (const { link, required, strength } of links) {
      const weight = required ? strength : remaining * strength;
      if (!(weight > 0)) continue;
      if (!link.templateIds) {
        skills.set(
          link.skillId,
          Math.max(weight, skills.get(link.skillId) ?? 0),
        );
      } else {
        let byId = families.get(link.skillId);
        if (!byId) families.set(link.skillId, (byId = new Map()));
        for (const id of link.templateIds)
          byId.set(id, Math.max(weight, byId.get(id) ?? 0));
      }
    }
    // Canonicalize by skill and family, independent of publication revision,
    // link order, or the number of paths in the prerequisite graph.
    const key = JSON.stringify([
      [...skills].sort(),
      [...families].map(([id, weights]) => [id, [...weights].sort()]).sort(),
    ]);
    revisions.add(goal.revision);
    groups.set(key, ({ skillId, id }) =>
      Math.max(skills.get(skillId) ?? 0, families.get(skillId)?.get(id) ?? 0),
    );
  }
  if (!groups.size) return;
  const ordered = [...groups.keys()].sort().map((key) => groups.get(key)!);
  return {
    revisions: [...revisions].sort(),
    groups: ordered,
    policyVersion: rules.version,
    share: rules.share,
    weight:
      ordered.length === 1
        ? ordered[0]!
        : (template) => {
            let strongest = 0;
            for (const affinity of ordered)
              strongest = Math.max(strongest, affinity(template));
            return strongest;
          },
  };
}
