import {
  DEFAULT_PRACTICE_POLICY,
  assertPracticePolicy,
  type PracticePolicy,
} from "./practice-policy.js";
import type { CurriculumPreference } from "./curriculum-preference.js";
import { createHash } from "node:crypto";
import {
  CURRICULUM_MIX_VERSION,
  objectiveForSkill,
} from "../curriculum/selection.js";

/** All values are editorial policy parameters; scores are utility heuristics,
 * not probabilities of correctness or measured learning gains. */
export const SELECTION_POLICY = Object.freeze({
  version: DEFAULT_PRACTICE_POLICY.version,
  ...DEFAULT_PRACTICE_POLICY.sampling,
});
export const SELECTION_ALGORITHM_VERSION = "pathways-hierarchy-v1";
export interface SelectionCandidate {
  template: { id: string; skillId: string };
  score: number;
  /** Representation/family recency affects only the conditional family draw. */
  familyScore?: number;
}
export interface SelectionBudget {
  objectiveId: string;
  importance: number;
  skillWeight: number;
  familyWeight: number;
}
export interface SelectionTrace {
  algorithmVersion: string;
  policyVersion: string;
  policyFingerprint: string;
  curriculumVersion: string;
  objectiveId: string;
  objectiveProbability: number;
  skillProbability: number;
  familyProbability: number;
  /** Conditional on this slot's eligible candidates and support reservation. */
  probability: number;
  utility: number;
  familyUtility: number;
  /** Only present for an eligible draw with an active preference. */
  curriculum?: {
    revisions: readonly string[];
    policyVersion: string;
    share: number;
    weight: number;
    baselineProbability: number;
    preferenceProbability: number;
    /** V2 first allocates the phase budget, then samples within it. */
    stage?: "prerequisites" | "targets" | "review" | "mixed";
    extensionShare?: number;
    otherProbability?: number;
  };
}
export interface WeightedCandidate<T> {
  candidate: T;
  trace: SelectionTrace;
}
/** Unknown IDs are useful in simulations. Production catalog completeness is
 * separately gated by auditSelectionCatalog; no new skill silently ships here. */
export function selectionBudget(
  candidate: SelectionCandidate,
  policy: PracticePolicy = DEFAULT_PRACTICE_POLICY,
): SelectionBudget {
  assertPracticePolicy(policy);
  const { skillId, id } = candidate.template;
  const objective = objectiveForSkill(skillId);
  return {
    objectiveId: objective?.id ?? skillId,
    importance:
      policy.weights.objectives[objective?.id ?? skillId] ??
      objective?.importance ??
      1,
    skillWeight: policy.weights.skills[skillId] ?? 1,
    familyWeight: policy.weights.families[id] ?? 1,
  };
}

/** Allocate objective -> skill -> family. MAX utility is a readiness envelope:
 * duplicate equivalent candidates never add mass to their skill or objective.
 * A genuinely better-fitting difficulty can change that envelope intentionally.
 * O(n) allocation; no prerequisite traversal or learner writes in this kernel. */
export function selectionDistribution<T extends SelectionCandidate>(
  candidates: readonly T[],
  budgetOf?: (candidate: T) => SelectionBudget,
  policy: PracticePolicy = DEFAULT_PRACTICE_POLICY,
  preference?: CurriculumPreference,
): WeightedCandidate<T>[] {
  assertPracticePolicy(policy);
  const budgetFor =
    budgetOf ?? ((candidate: T) => selectionBudget(candidate, policy));
  if (!candidates.length) return [];
  const seen = new Set<string>();
  let best = -Infinity;
  for (const candidate of candidates) {
    if (
      !Number.isFinite(candidate.score) ||
      !Number.isFinite(candidate.familyScore ?? candidate.score)
    )
      throw new Error("Invalid selection utility");
    if (seen.has(candidate.template.id))
      throw new Error("Duplicate selection template");
    seen.add(candidate.template.id);
    best = Math.max(best, candidate.score);
  }
  type Entry = { candidate: T; budget: SelectionBudget; mass: number };
  type Skill = {
    weight: number;
    score: number;
    mass: number;
    entries: Entry[];
  };
  type Objective = {
    importance: number;
    score: number;
    mass: number;
    skills: Map<string, Skill>;
  };
  const objectives = new Map<string, Objective>();
  for (const candidate of candidates) {
    if (candidate.score < best - policy.sampling.utilityWindow) continue;
    const budget = budgetFor(candidate);
    if (
      !budget.objectiveId ||
      [budget.importance, budget.skillWeight, budget.familyWeight].some(
        (n) => !Number.isFinite(n) || n <= 0 || n > 100,
      )
    )
      throw new Error("Invalid selection budget");
    let objective = objectives.get(budget.objectiveId);
    if (!objective) {
      objective = {
        importance: budget.importance,
        score: -Infinity,
        mass: 0,
        skills: new Map(),
      };
      objectives.set(budget.objectiveId, objective);
    }
    if (objective.importance !== budget.importance)
      throw new Error("Inconsistent objective importance");
    let skill = objective.skills.get(candidate.template.skillId);
    if (!skill) {
      skill = {
        weight: budget.skillWeight,
        score: -Infinity,
        mass: 0,
        entries: [],
      };
      objective.skills.set(candidate.template.skillId, skill);
    }
    if (skill.weight !== budget.skillWeight)
      throw new Error("Inconsistent skill weight");
    objective.score = Math.max(objective.score, candidate.score);
    skill.score = Math.max(skill.score, candidate.score);
    skill.entries.push({ candidate, budget, mass: 0 });
  }
  const fit = (score: number, ceiling: number) =>
    Math.exp((score - ceiling) / policy.sampling.temperature);
  let total = 0;
  for (const objective of objectives.values()) {
    objective.mass = objective.importance * fit(objective.score, best);
    total += objective.mass;
  }
  const result: WeightedCandidate<T>[] = [];
  for (const [objectiveId, objective] of objectives) {
    let skillTotal = 0;
    for (const skill of objective.skills.values()) {
      skill.mass = skill.weight * fit(skill.score, objective.score);
      skillTotal += skill.mass;
    }
    for (const skill of objective.skills.values()) {
      let familyTotal = 0;
      const bestFamily = Math.max(
        ...skill.entries.map(
          (e) => e.candidate.familyScore ?? e.candidate.score,
        ),
      );
      for (const entry of skill.entries) {
        entry.mass =
          entry.budget.familyWeight *
          fit(entry.candidate.familyScore ?? entry.candidate.score, bestFamily);
        familyTotal += entry.mass;
      }
      for (const entry of skill.entries) {
        const objectiveProbability = objective.mass / total;
        const skillProbability = skill.mass / skillTotal;
        const familyProbability = entry.mass / familyTotal;
        result.push({
          candidate: entry.candidate,
          trace: {
            algorithmVersion: SELECTION_ALGORITHM_VERSION,
            policyVersion: policy.version,
            policyFingerprint: policy.fingerprint,
            curriculumVersion: CURRICULUM_MIX_VERSION,
            objectiveId,
            objectiveProbability,
            skillProbability,
            familyProbability,
            probability:
              objectiveProbability * skillProbability * familyProbability,
            utility: entry.candidate.score,
            familyUtility: entry.candidate.familyScore ?? entry.candidate.score,
          },
        });
      }
    }
  }
  return preference ? blend(result, preference, budgetFor, policy) : result;
}

/** Build one hierarchy per eligible goal inside the baseline utility window.
 * A larger catalog cannot buy a larger objective or skill share. */
function guidedDistribution<T extends SelectionCandidate>(
  base: WeightedCandidate<T>[],
  affinity: CurriculumPreference["weight"],
  budget: (candidate: T) => SelectionBudget,
  policy: PracticePolicy,
) {
  const objectives = new Map<string, number>();
  const skills = new Map<string, number>();
  const matched: T[] = [];
  let strongest = 0;
  for (const { candidate, trace } of base) {
    const weight = affinity(candidate.template);
    if (!weight) continue;
    strongest = Math.max(strongest, weight);
    const { skillId } = candidate.template;
    objectives.set(
      trace.objectiveId,
      Math.max(weight, objectives.get(trace.objectiveId) ?? 0),
    );
    skills.set(skillId, Math.max(weight, skills.get(skillId) ?? 0));
    matched.push(candidate);
  }
  if (!strongest) return;
  const guided = selectionDistribution(
    matched,
    (candidate) => {
      const b = budget(candidate);
      return {
        objectiveId: b.objectiveId,
        importance: b.importance * objectives.get(b.objectiveId)!,
        skillWeight: b.skillWeight * skills.get(candidate.template.skillId)!,
        familyWeight: b.familyWeight * affinity(candidate.template),
      };
    },
    policy,
  );
  return { strongest, guided };
}

/** Give distinct eligible goals equal opportunities, scaled by their strongest
 * remaining match so even a lone link fades. Mix joint probabilities once,
 * then condition them for the three seeded draws. Mixing each level separately
 * would apply the preference three times and misstate the odds. */
function blend<T extends SelectionCandidate>(
  base: WeightedCandidate<T>[],
  preference: CurriculumPreference,
  budget: (candidate: T) => SelectionBudget,
  policy: PracticePolicy,
): WeightedCandidate<T>[] {
  const objective = new Map<string, number>();
  const jointSkill = new Map<string, number>();
  const family = new Map<string, number>();
  let total = 0;
  let count = 0;
  for (const affinity of preference.groups) {
    const group = guidedDistribution(base, affinity, budget, policy);
    if (!group) continue;
    count++;
    total += group.strongest;
    for (const { candidate, trace } of group.guided) {
      const { skillId, id } = candidate.template;
      const mass = group.strongest * trace.probability;
      objective.set(
        trace.objectiveId,
        (objective.get(trace.objectiveId) ?? 0) + mass,
      );
      jointSkill.set(skillId, (jointSkill.get(skillId) ?? 0) + mass);
      family.set(id, (family.get(id) ?? 0) + mass);
    }
  }
  if (!count) return base;
  const share = preference.share * (total / count);
  const mix = (p: number, q = 0) => (1 - share) * p + share * (q / total);
  for (const { candidate, trace } of base) {
    const { skillId, id } = candidate.template;
    const baselineProbability = trace.probability;
    const preferenceProbability = (family.get(id) ?? 0) / total;
    const both = mix(
      trace.objectiveProbability * trace.skillProbability,
      jointSkill.get(skillId),
    );
    trace.objectiveProbability = mix(
      trace.objectiveProbability,
      objective.get(trace.objectiveId),
    );
    if (trace.objectiveProbability > 0)
      trace.skillProbability = both / trace.objectiveProbability;
    trace.probability = mix(baselineProbability, family.get(id));
    if (both > 0) trace.familyProbability = trace.probability / both;
    trace.curriculum = {
      revisions: preference.revisions,
      policyVersion: preference.policyVersion,
      share,
      weight: preference.weight(candidate.template),
      baselineProbability,
      preferenceProbability,
    };
  }
  return base;
}

function draw<T>(
  entries: readonly T[],
  weight: (entry: T) => number,
  key: (entry: T) => string,
  seed: string,
): T {
  const sorted = [...entries].sort((a, b) => key(a).localeCompare(key(b)));
  const random =
    createHash("sha256").update(seed).digest().readUInt32BE(0) / 0x100000000;
  let remaining =
    random * sorted.reduce((sum, entry) => sum + weight(entry), 0);
  for (const entry of sorted) {
    remaining -= weight(entry);
    if (remaining < 0) return entry;
  }
  return sorted.at(-1)!;
}
/** Separate seeded draws preserve the objective and skill draw when equivalent
 * generators are added. Sorting makes input order irrelevant. */
export function selectNextCandidate<T extends SelectionCandidate>(
  candidates: readonly T[],
  seed: string,
  budgetOf?: (candidate: T) => SelectionBudget,
  policy: PracticePolicy = DEFAULT_PRACTICE_POLICY,
  preference?: CurriculumPreference,
): WeightedCandidate<T> {
  const distribution = selectionDistribution(
    candidates,
    budgetOf,
    policy,
    preference,
  );
  return drawSelection(distribution, seed);
}
export function drawSelection<T extends SelectionCandidate>(
  distribution: readonly WeightedCandidate<T>[],
  seed: string,
): WeightedCandidate<T> {
  if (!distribution.length) throw new Error("No selection candidates");
  const objectives = new Map<string, WeightedCandidate<T>>();
  for (const entry of distribution)
    objectives.set(entry.trace.objectiveId, entry);
  const objective = draw(
    [...objectives.values()],
    (e) => e.trace.objectiveProbability,
    (e) => e.trace.objectiveId,
    `${seed}:objective`,
  ).trace.objectiveId;
  const members = distribution.filter((e) => e.trace.objectiveId === objective);
  const skills = new Map<string, WeightedCandidate<T>>();
  for (const entry of members)
    skills.set(entry.candidate.template.skillId, entry);
  const skill = draw(
    [...skills.values()],
    (e) => e.trace.skillProbability,
    (e) => e.candidate.template.skillId,
    `${seed}:skill:${objective}`,
  ).candidate.template.skillId;
  return draw(
    members.filter((e) => e.candidate.template.skillId === skill),
    (e) => e.trace.familyProbability,
    (e) => e.candidate.template.id,
    `${seed}:family:${objective}:${skill}`,
  );
}
