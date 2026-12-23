import type { CurriculumGoal } from "../curriculum/alignment/contracts.js";
import { lessonFocus, lessonDistribution } from "../learning/lesson-focus.js";
import { curriculumPreference } from "../learning/curriculum-preference.js";
import {
  DEFAULT_PRACTICE_POLICY,
  assertPracticePolicy,
  type PracticePolicy,
} from "../learning/practice-policy.js";
import {
  drawSelection,
  selectionDistribution,
  type SelectionTrace,
} from "../learning/selection-policy.js";
import type { TemplateMetadata } from "../math/contracts";
import type { LearnerTransaction, Outcome } from "./repository";
import type { GradeBand } from "../curriculum/types";
import {
  estimateFrontier,
  gradeNumber,
  initialLevel,
  strandEstimate,
  type Frontier,
} from "../learning/frontier";
import {
  RETRIEVAL_INTERVALS,
  projectSkillEvidence,
  type SkillEvidence,
} from "./evidence.js";
import { guessChance } from "../math/guess-chance";
import {
  openerCandidates,
  templateRole,
  type OpenerSlots,
} from "../learning/placement";
import type { PracticeSkip } from "../learning/skip";
import {
  coverageArea,
  gradeCoverage,
  type Coverage,
} from "../learning/coverage";

/** Read course context only for an ordinary new selection. With no active
 * goals, paper and offline do not need any extra practice-settings reads. */
export async function mixedCurriculumGoals(
  tx: Pick<
    LearnerTransaction,
    "curriculumGoals" | "satMathFocus" | "practiceSettings"
  >,
  known: {
    satMathFocus?: boolean;
    focusSkillId?: string | null;
    includeEvidence?: boolean;
  } = {},
) {
  if (known.satMathFocus || known.focusSkillId) return;
  const goals = await tx.curriculumGoals?.(known.includeEvidence);
  if (!goals?.length) return;
  if (known.satMathFocus === undefined && (await tx.satMathFocus())) return;
  if (
    known.focusSkillId === undefined &&
    (await tx.practiceSettings()).focusSkillId
  )
    return;
  return goals;
}

export type PracticeReason =
  "review" | "revisit" | "prerequisite" | "frontier" | "explore";
export type PracticeChoice = {
  template: TemplateMetadata;
  reason: PracticeReason;
  strand: string;
  /** Internal explanation; absent for scripted placement openers. */
  selection?: SelectionTrace & {
    mode: "adaptive" | "support";
    purpose?: "working" | "foundation" | "probe";
  };
};
type SkillNode = {
  id: string;
  prerequisites: string[];
  strand: string;
  gradeBand?: GradeBand;
};

/** Variety over the served sequence (answered problems, then this batch).
 * In the regular mix a template never repeats back to back and appears at most `templateMax`
 * times in any `templateWindow` problems, unless nothing else is eligible.
 * A skill returns only after other work, with gentler penalties as it ages;
 * a strand that filled the last few problems yields to the others. */
export const VARIETY = DEFAULT_PRACTICE_POLICY.variety;
type Served = {
  templateId: string;
  skillId: string;
  strand: string;
  skip?: true;
};
/** How many problems ago each key was last served (1 = the previous one),
 * and how often within the last `window`. */
function recency(
  history: readonly Served[],
  key: (s: Served) => string,
  window: number,
) {
  const gap = new Map<string, number>();
  const count = new Map<string, number>();
  history.forEach((item, i) => {
    const k = key(item);
    gap.set(k, history.length - i);
    if (history.length - i <= window) count.set(k, (count.get(k) ?? 0) + 1);
  });
  return {
    gap: (k: string) => gap.get(k) ?? Infinity,
    count: (k: string) => count.get(k) ?? 0,
  };
}

/** Scheduling heuristic, not a psychometric mastery estimate. Assistance and
 * errors reset spacing; independently successful retrievals widen it. */
export function reviewDueAt(attempts: readonly Outcome[]): number | null {
  if (!attempts.length) return null;
  const last = attempts.at(-1)!;
  if (!last.correct || last.assisted) return Date.parse(last.createdAt);
  let successes = 0;
  let creditedAt = -Infinity;
  for (const attempt of attempts) {
    const at = Date.parse(attempt.createdAt);
    if (!attempt.correct || attempt.assisted) {
      successes = 0;
      creditedAt = -Infinity;
    } else if (at - creditedAt >= RETRIEVAL_INTERVALS[1]!) {
      successes++;
      creditedAt = at;
    }
  }
  const intervals = RETRIEVAL_INTERVALS;
  return (
    Date.parse(last.createdAt) +
    intervals[Math.min(successes, intervals.length - 1)]
  );
}

/** Select across strands for each problem, reserving variety within a batch.
 * Each strand aims at its own estimated frontier; due reviews, missed skills
 * and unmet prerequisites take reserved slots. Nothing grants ancestor credit. */
export function planMixedPractice(options: {
  /** Compile with createPracticePolicy; immutable and local to this request. */
  policy?: PracticePolicy;
  /** Class context for ordinary mixed work, never a replacement pool. */
  curriculumGoals?: readonly CurriculumGoal[];
  templates: readonly TemplateMetadata[];
  skills: readonly SkillNode[];
  attempts: readonly Outcome[];
  evidence: readonly SkillEvidence[];
  /** Placement estimate; absent one, replay recent attempts from the default prior. */
  frontier?: Frontier;
  count: number;
  seed: string;
  now?: number;
  /** Finite offline pools shrink instead of filling with above-frontier work. */
  strictCeiling?: boolean;
  /** Stable per learner, so siblings start differently but a learner's own
   * scripted openers never change between requests. */
  learnerKey?: string;
  /** This session's skips (learning/skip.ts): neutral passes that change no
   * evidence, but shape what comes next. */
  skips?: readonly PracticeSkip[];
  /** Scripted opener table; defaults to the production `openerSlots`. */
  openers?: OpenerSlots;
  /** Templates printed in today's workbooks (workbook/results.ts): held
   * back so the app does not repeat the paper, unless nothing else is left. */
  reservedTemplateIds?: ReadonlySet<string>;
  /** The pool is someone's own choice (a skill held, a course of study such
   * as SAT practice): coverage of the grade does not hold it back. */
  chosen?: boolean;
  /** Everything this client can be sent, when `templates` is a narrower pool
   * (one area after a skip): coverage sets its bar by what can be asked.
   * Absent, `templates`. */
  catalog?: readonly TemplateMetadata[];
}): PracticeChoice[] {
  const { skills, evidence, seed } = options;
  const reserved = options.reservedTemplateIds;
  const unreserved = reserved?.size
    ? options.templates.filter((t) => !reserved.has(t.id))
    : options.templates;
  const templates = unreserved.length ? unreserved : options.templates;
  const policy = options.policy ?? DEFAULT_PRACTICE_POLICY;
  assertPracticePolicy(policy);
  const { scoring, support, variety } = policy;
  if (!templates.length) throw new Error("No active templates");
  if (
    !Number.isInteger(options.count) ||
    options.count < 1 ||
    options.count > 5
  )
    throw new Error("Invalid practice batch size");
  const now = options.now ?? Date.now();
  const attempts = [...options.attempts];
  const nodes = new Map(skills.map((skill) => [skill.id, skill]));
  const strandOf = (skillId: string) => nodes.get(skillId)?.strand ?? skillId;
  const gradeOfTemplate = new Map(
    templates.map((template) => [template.id, templateGrade(template, nodes)]),
  );
  const frontier =
    options.frontier ??
    estimateFrontier({
      start: initialLevel({}),
      observations: attempts,
      gradeOf: (id) => gradeOfTemplate.get(id),
      strandOf: (id) =>
        strandOf(templates.find((t) => t.id === id)?.skillId ?? id),
      guessOf: (id) => {
        const template = templates.find((t) => t.id === id);
        return template ? guessChance(template) : 0;
      },
    });
  // A strand estimated below its easiest material still offers that material
  // once the learner's overall level reaches it; otherwise one bad run would
  // hide a whole strand for good. A strand estimated above its hardest material
  // aims at that material, so it is still probed instead of losing every slot
  // to strands whose material reaches the learner's level.
  const strandFloor = new Map<string, number>();
  const strandCeiling = new Map<string, number>();
  for (const template of templates) {
    const strand = strandOf(template.skillId);
    const grade = gradeOfTemplate.get(template.id)!;
    strandFloor.set(strand, Math.min(strandFloor.get(strand) ?? grade, grade));
    strandCeiling.set(
      strand,
      Math.max(strandCeiling.get(strand) ?? grade, grade),
    );
  }
  // A learner who starts from their grade climbs by coverage: practice stays
  // at the grade until its skills are broadly earned, then reaches one grade
  // further at a time (learning/coverage.ts). It only lowers the ceiling the
  // answers allow. A guessed start keeps the faster climb.
  const coverage = options.chosen
    ? null
    : workingCoverage({
        frontier,
        skills,
        askable: new Set(
          (options.catalog ?? options.templates).map(
            (template) => template.skillId,
          ),
        ),
        evidence,
        policy,
      });
  let purpose: "working" | "foundation" | "probe" = "working";
  // A warm start (`policy.warmup`): the learner's first answers aim below
  // the estimate, so they open on work they very likely know, then climb.
  const { warmup } = policy;
  const answeredSoFar = frontier.overall.answered;
  let warm = false;
  // After a miss in the warm-up, the next warm problem comes from clearly
  // lower: at least `missStep` below the easiest problem missed so far.
  const warmCap = (() => {
    if (answeredSoFar <= 0 || answeredSoFar >= warmup.answers) return Infinity;
    const gradeOf = new Map(
      (options.catalog ?? options.templates).map((template) => [
        template.id,
        templateGrade(template, nodes),
      ]),
    );
    const missed = attempts
      .slice(-answeredSoFar)
      .filter((attempt) => !attempt.correct || attempt.assisted)
      .map((attempt) => gradeOf.get(attempt.templateId))
      .filter((grade): grade is number => grade !== undefined);
    return missed.length ? Math.min(...missed) - warmup.missStep : Infinity;
  })();
  const warmLevel = (estimate: { level: number; sd: number }) =>
    Math.min(
      estimate.level +
        warmup.levelOffset +
        warmup.uncertaintyWeight * estimate.sd,
      warmCap,
    );
  // An area with no answers of its own starts from the learner's foundation
  // (`Frontier.confirmation`), the start before anything is shown.
  const foundationOf = (strand: string) =>
    frontier.confirmation?.[strand]?.foundationLevel ??
    frontier.foundationLevel ??
    frontier.expected;
  const targetOf = (strand: string, mode = purpose) => {
    const estimate = strandEstimate(frontier, strand);
    let level = warm
      ? warmLevel(estimate)
      : estimate.level +
        policy.target.levelOffset +
        policy.target.uncertaintyWeight * estimate.sd;
    if (frontier.confirmation) {
      const confirmed = frontier.confirmation[strand];
      const working = Math.min(
        level,
        confirmed?.level ?? frontier.unconfirmedCeiling ?? frontier.expected,
        coverage?.ceiling ?? Infinity,
      );
      // A probe reaches past the ceiling toward the estimate. While still
      // climbing it asks where the learner may be, at the upper edge of the
      // likely range.
      level =
        mode === "probe"
          ? Math.min(
              frontier.climbing
                ? Math.max(
                    level,
                    estimate.level +
                      policy.challenge.probeUncertainty * estimate.sd,
                  )
                : level,
              // Under coverage a stretch never reaches further than it
              // would without.
              working +
                (coverage
                  ? Math.min(
                      policy.coverage.probeRise,
                      policy.challenge.probeRise,
                    )
                  : policy.challenge.probeRise),
            )
          : mode === "foundation" && !confirmed?.foundationConfirmed
            ? Math.min(working, foundationOf(strand))
            : working;
    }
    if (!policy.target.clampToAvailable) return level;
    const floor = strandFloor.get(strand)!;
    const ceiling = strandCeiling.get(strand)!;
    // Well above a strand's last material the aim leaves it behind, so that
    // material scores as easy work and not as work at the learner's level. A
    // foundation turn still asks it until the strand has answers of its own:
    // a gap there would otherwise never show.
    if (level > ceiling)
      return policy.endedStrandReach === undefined ||
        (mode === "foundation" &&
          (frontier.strands[strand]?.independent ?? 0) <
            support.demonstratedSuccesses)
        ? ceiling
        : Math.max(ceiling, level - policy.endedStrandReach);
    return level < floor &&
      (frontier.adaptive ?? frontier.overall).level >= floor &&
      (!frontier.confirmation || floor <= level + policy.challenge.workingReach)
      ? floor
      : level;
  };
  // Placement asks whole skill items only; method-step scaffolds return once
  // the learner is placed. The first answers follow the scripted openers.
  const answered = frontier.overall.answered;
  const placing = answered < policy.placement.assessmentOnlyAttempts;
  const assessments = placing
    ? templates.filter((template) => templateRole(template.id) === "assessment")
    : templates;
  // New electives have provisional difficulty estimates. Keep general
  // placement on established items, but honor focused and limited catalogs.
  const anchors =
    placing && !options.chosen
      ? assessments.filter((item) => !/^(aq|fa|pcx)-/.test(item.id))
      : assessments;
  const placementPool = anchors.length ? anchors : assessments;
  const catalogFloor = Math.min(
    ...placementPool.map((template) => gradeOfTemplate.get(template.id)!),
  );
  // Below the available catalog, keep variety within introductory material.
  // An uncertain strand or a freshness penalty must not pull a beginner above
  // that range. Fractional offsets below kindergarten still start at grade 0.
  const belowCatalog =
    (frontier.adaptive ?? frontier.overall).level < catalogFloor;
  const pool = belowCatalog
    ? placementPool.filter(
        (template) =>
          gradeOfTemplate.get(template.id)! <=
          Math.max(0, catalogFloor) + scoring.poolReach,
      )
    : placementPool;
  // A below-kindergarten estimate still needs the introductory range, not
  // just the single easiest family. Keep explicit/offline ceilings strict,
  // and do not extend this allowance to a restricted higher-grade catalog.
  const introductoryCeiling =
    belowCatalog && catalogFloor <= 0 && !options.strictCeiling
      ? scoring.poolReach
      : -Infinity;
  const withinWorkingReach = (grade: number, target: number) =>
    grade <=
    Math.max(target + policy.challenge.workingReach, introductoryCeiling);
  // How much of the bonuses for nearby work a problem this far from the aim
  // earns: all of it within `nearbyRadius`, none beyond, and with
  // `nearbyFade` a straight line across the edge in place of a step.
  const nearness = (distance: number) => {
    const away = Math.abs(distance) - scoring.nearbyRadius;
    const fade = scoring.nearbyFade;
    if (!fade || fade.inside + fade.outside <= 0) return away <= 0 ? 1 : 0;
    return Math.min(
      1,
      Math.max(0, (fade.outside - away) / (fade.inside + fade.outside)),
    );
  };
  const attemptedTemplates = new Set(attempts.map((a) => a.templateId));
  const stats = new Map(
    projectSkillEvidence(attempts).map((entry) => [entry.skillId, entry]),
  );
  for (const entry of evidence) stats.set(entry.skillId, entry);
  const goals = options.chosen || placing ? undefined : options.curriculumGoals;
  const focus =
    goals?.length && !policy.curriculum
      ? lessonFocus(goals, stats, nodes, policy)
      : undefined;
  const preference = policy.curriculum
    ? curriculumPreference(goals, stats, policy.curriculum)
    : undefined;
  const chosen: PracticeChoice[] = [];
  const latest = attempts.at(-1);
  const remediation = new Set<string>();
  const implemented = new Set(templates.map((template) => template.skillId));
  // A configured streak of independent successes demonstrates a prerequisite
  // for this scheduling decision: it leaves remediation (no mastery credit) instead of looping until
  // it is review-ready.
  const demonstrated = (skillId: string) => {
    const recent =
      stats
        .get(skillId)
        ?.recentOutcomes.slice(-support.demonstratedSuccesses) ?? [];
    return (
      recent.length === support.demonstratedSuccesses &&
      // A paper mark without the answer is not a demonstration.
      recent.every(
        (a) => a.correct && !a.assisted && (a.evidenceWeight ?? 1) >= 1,
      )
    );
  };
  // Whether a skill still waits on something it builds on that this client can
  // be asked and that is near the learner's level (`policy.order`).
  const waits = (skillId: string, target: number) => {
    if (!policy.order) return false;
    const from = target - policy.order.presumedBelow;
    return (nodes.get(skillId)?.prerequisites ?? []).some((id) => {
      const band = nodes.get(id)?.gradeBand;
      return (
        implemented.has(id) &&
        band !== undefined &&
        gradeNumber[band] >= from &&
        !stats.get(id)?.independentCorrect
      );
    });
  };
  // Cross catalog gaps to the nearest teachable ancestors on each branch.
  // A visited set also bounds malformed/cyclic input without manufacturing credit.
  function collectPrerequisites(skillId: string, visited = new Set<string>()) {
    if (visited.has(skillId)) return;
    visited.add(skillId);
    for (const prerequisite of nodes.get(skillId)?.prerequisites ?? []) {
      if (
        stats.get(prerequisite)?.status === "review-ready" ||
        demonstrated(prerequisite)
      )
        continue;
      if (implemented.has(prerequisite)) remediation.add(prerequisite);
      else collectPrerequisites(prerequisite, visited);
    }
  }
  // The configured error window and threshold determine prerequisite repair.
  for (const entry of stats.values()) {
    const misses = entry.recentOutcomes
      .slice(-support.errorWindow)
      .filter((attempt) => !attempt.correct || attempt.assisted).length;
    if (misses >= support.errorsToRepair) collectPrerequisites(entry.skillId);
  }
  const inSession = (at: string) => now - Date.parse(at) < variety.sessionMs;
  // Answers and skips in the order they happened.
  const session: (Served & { at: number })[] = [
    ...attempts
      .filter((a) => inSession(a.createdAt))
      .map((a) => ({
        templateId: a.templateId,
        skillId: a.skillId,
        strand: strandOf(a.skillId),
        at: Date.parse(a.createdAt),
      })),
    ...(options.skips ?? [])
      .filter((s) => inSession(s.createdAt))
      .map((s) => ({
        templateId: s.templateId,
        skillId: s.skillId,
        strand: strandOf(s.skillId),
        skip: true as const,
        at: Date.parse(s.createdAt),
      })),
  ].sort((a, b) => a.at - b.at);
  const skippedTemplates = new Set(
    session.filter((s) => s.skip).map((s) => s.templateId),
  );
  // A neutral pass advances the opening sequence without becoming evidence.
  const openingPosition =
    answered + session.filter((entry) => entry.skip).length;
  for (let slot = 0; slot < options.count; slot++) {
    const history: Served[] = [
      ...session,
      ...chosen.map((c) => ({
        templateId: c.template.id,
        skillId: c.template.skillId,
        strand: c.strand,
      })),
    ];
    const lastSkip = history.map((s) => !!s.skip).lastIndexOf(true);
    const recoveringFromSkip =
      lastSkip >= 0 && history.length - lastSkip <= variety.skipEaseProblems;
    const ease = recoveringFromSkip ? variety.skipEase : 0;
    const position = openingPosition + slot;
    warm = answeredSoFar + slot < warmup.answers;
    // While still climbing, every other problem probes and foundation checks
    // wait: a wrong start costs a few problems. Once placed, a foundation
    // check and a probe each take one problem in four.
    const { foundationEvery, probeEvery, climbProbeEvery } = policy.challenge;
    const probeCadence = frontier.climbing ? climbProbeEvery : probeEvery;
    purpose = warm
      ? "working"
      : !frontier.climbing && position % foundationEvery === 0
        ? "foundation"
        : position % probeCadence === Math.floor(probeCadence / 2) &&
            latest?.correct &&
            !latest.assisted &&
            !recoveringFromSkip
          ? "probe"
          : "working";

    // Openers must not bypass the configured variety and easing after a pass.
    const opener = (
      recoveringFromSkip
        ? []
        : openerCandidates({
            // A warm start opens on the scripted items of its lower band.
            expectedGrade: warm
              ? Math.min(
                  frontier.expected,
                  warmLevel(frontier.adaptive ?? frontier.overall),
                )
              : frontier.expected,
            position: openingPosition + slot,
            learnerKey: options.learnerKey ?? seed,
            slots: policy.placement.scriptedOpeners ? options.openers : [],
          })
    )
      .map((id) => pool.find((template) => template.id === id))
      .find(
        (template) =>
          !!template &&
          (!frontier.confirmation ||
            withinWorkingReach(
              gradeOfTemplate.get(template.id)!,
              targetOf(strandOf(template.skillId)),
            )) &&
          (!warm || gradeOfTemplate.get(template.id)! <= warmCap) &&
          !attemptedTemplates.has(template.id) &&
          (!variety.excludeSkipped || !skippedTemplates.has(template.id)) &&
          !chosen.some((entry) => entry.template.id === template.id),
      );
    if (opener) {
      chosen.push({
        template: opener,
        reason: "explore",
        strand: strandOf(opener.skillId),
      });
      continue;
    }
    const lastChoice = chosen.at(-1);
    const lastSkill = lastChoice?.template.skillId ?? latest?.skillId;
    const lastStrand =
      lastChoice?.strand ?? (latest ? strandOf(latest.skillId) : null);
    const byTemplate = recency(
      history,
      (s) => s.templateId,
      variety.templateWindow - 1,
    );
    const bySkill = recency(history, (s) => s.skillId, 0);
    // A skipped skill comes back after other work, through another template.
    const requeued = new Set(
      history
        .map((s, i) => ({ ...s, gap: history.length - i, i }))
        .filter(
          (s) =>
            s.skip &&
            s.gap >= variety.skipReturnAfter &&
            !history
              .slice(s.i + 1)
              .some((later) => later.skillId === s.skillId),
        )
        .map((s) => s.skillId),
    );
    const byStrand = recency(history, (s) => s.strand, variety.strandWindow);
    // With alternation enabled, support (repair/revisit/review) yields the next
    // reservation to new work.
    const previousOutcomes = lastSkill
      ? (stats.get(lastSkill)?.recentOutcomes ?? [])
      : [];
    const lastWasSupport = lastChoice
      ? ["prerequisite", "revisit", "review"].includes(lastChoice.reason)
      : !!lastSkill &&
        (remediation.has(lastSkill) ||
          previousOutcomes
            .slice(0, -1)
            .slice(-1)
            .some((a) => !a.correct || a.assisted));
    const candidates = pool.map((template) => {
      const strand = strandOf(template.skillId);
      const state = stats.get(template.skillId);
      const last = state?.recentOutcomes.at(-1);
      const grade = gradeOfTemplate.get(template.id)!;
      const target = targetOf(strand);
      const due = state?.reviewDueAt ?? null;
      const overdue = due !== null && due <= now;
      const returningError =
        (!!last && (!last.correct || last.assisted)) ||
        requeued.has(template.skillId);
      // Support returns only within reach: a miss above the lowered frontier
      // is evidence about the frontier, not a skill to repeat yet.
      const distance = grade - target;
      const reachable = distance <= support.prerequisiteReach;
      const reason: PracticeReason =
        remediation.has(template.skillId) && reachable
          ? "prerequisite"
          : returningError && distance <= support.revisitReach
            ? "revisit"
            : overdue && distance <= support.reviewReach
              ? "review"
              : state
                ? "frontier"
                : "explore";
      // Aim at the frontier: work far below it teaches little, and work well
      // beyond it cannot be done yet.
      let score =
        scoring.base -
        Math.abs(distance) * scoring.distancePenalty -
        (distance > scoring.harderBoundary
          ? (distance - scoring.harderBoundary) * scoring.harderPenalty
          : 0) -
        (distance < -scoring.easierBoundary
          ? (-distance - scoring.easierBoundary) * scoring.easierPenalty
          : 0);
      if (reason === "prerequisite")
        score =
          Math.max(score, scoring.prerequisite.floor) +
          scoring.prerequisite.bonus;
      if (reason === "revisit")
        score = Math.max(score, scoring.revisit.floor) + scoring.revisit.bonus;
      if (reason === "review")
        score = Math.max(score, scoring.review.floor) + scoring.review.bonus;
      if (state?.status === "review-ready" && !overdue)
        score -= scoring.notDuePenalty;
      const near = nearness(distance);
      if (!state) score += near * scoring.unseenBonus;
      if (policy.order && !state && waits(template.skillId, target))
        score -= policy.order.unmetPenalty;
      // Seek information where the estimate is least certain, and lean into
      // strands below the level expected for the learner's age.
      const estimate = strandEstimate(frontier, strand);
      if (near > 0) {
        score += near * scoring.uncertaintyWeight * estimate.sd;
        score +=
          near *
          scoring.ageGapWeight *
          Math.max(
            0,
            Math.min(scoring.ageGapCap, frontier.expected - estimate.level),
          );
      }
      // Interleave: a miss returns after other work, never as an instant
      // loop, and a template that was just seen waits longest of all.
      const templateGap = byTemplate.gap(template.id);
      let familyAdjustment = 0;
      if (templateGap <= variety.templateFade)
        familyAdjustment -=
          (variety.templatePenalty * (variety.templateFade + 1 - templateGap)) /
          variety.templateFade;
      score -= variety.skillPenalty[bySkill.gap(template.skillId)] ?? 0;
      if (skippedTemplates.has(template.id))
        familyAdjustment -= variety.skipPenalty;
      // Just after a skip, prefer work a little below the learner's level.
      if (ease) score -= variety.skipEaseWeight * Math.max(0, distance + ease);
      if (strand === lastStrand) score -= scoring.sameStrandPenalty;
      score -= variety.strandPenalty * byStrand.count(strand);
      score -=
        chosen.filter((entry) => entry.template.skillId === template.skillId)
          .length * scoring.batchSkillPenalty;
      score -=
        chosen.filter((entry) => entry.strand === strand).length *
        scoring.batchStrandPenalty;
      return {
        template,
        reason,
        strand,
        score,
        familyScore: score + familyAdjustment,
        poolEligible: frontier.confirmation
          ? withinWorkingReach(grade, target)
          : grade <= target + scoring.poolReach || reason === "prerequisite",
        support: ["prerequisite", "revisit", "review"].includes(reason),
        fresh:
          templateGap > variety.minimumTemplateGap &&
          byTemplate.count(template.id) < variety.templateMax &&
          (!variety.excludeSkipped || !skippedTemplates.has(template.id)),
        skillGap: bySkill.gap(template.skillId),
      };
    });
    // The strand estimate is soft evidence for lesson work. The client's
    // pool, coverage, confirmation, placement and offline ceilings are hard.
    const gap = ({ template, strand }: (typeof candidates)[number]) =>
      gradeOfTemplate.get(template.id)! -
      targetOf(strand, "working") -
      policy.challenge.workingReach;
    const lessonPool =
      focus && !warm && !recoveringFromSkip
        ? candidates.filter((entry) => {
            const { template, strand } = entry;
            if (
              skippedTemplates.has(template.id) ||
              chosen.some((c) => c.template.id === template.id)
            )
              return false;
            const grade = gradeOfTemplate.get(template.id)!;
            if (options.strictCeiling || !focus.rules.readiness)
              return (
                (!options.strictCeiling || entry.poolEligible) &&
                withinWorkingReach(grade, targetOf(strand, "working"))
              );
            const ceiling = frontier.confirmation
              ? Math.min(
                  frontier.confirmation[strand]?.level ??
                    frontier.unconfirmedCeiling ??
                    frontier.expected,
                  coverage?.ceiling ?? Infinity,
                )
              : Math.max(frontier.expected, targetOf(strand, "working"));
            return withinWorkingReach(grade, ceiling);
          })
        : [];
    let ceilinged =
      options.strictCeiling || frontier.confirmation
        ? candidates.filter((entry) => entry.poolEligible)
        : candidates;
    if (!ceilinged.length && !options.strictCeiling) {
      // Explicit skill practice or a restricted client can have no material
      // below the target. Offer only its easiest available family.
      const floor = Math.min(
        ...candidates.map((c) => gradeOfTemplate.get(c.template.id)!),
      );
      ceilinged = candidates.filter(
        (c) => gradeOfTemplate.get(c.template.id)! <= floor,
      );
    }
    if (!ceilinged.length) break;
    // After a warm-up miss nothing at or near the missed grade returns
    // within the warm-up: only work at least `missStep` below it, else the
    // easiest there is.
    if (warm && Number.isFinite(warmCap)) {
      const below = ceilinged.filter(
        (entry) => gradeOfTemplate.get(entry.template.id)! <= warmCap,
      );
      const easiest = Math.min(
        ...candidates.map((entry) => gradeOfTemplate.get(entry.template.id)!),
      );
      ceilinged = below.length
        ? below
        : candidates.filter(
            (entry) => gradeOfTemplate.get(entry.template.id)! <= easiest,
          );
    }
    if (purpose === "foundation" && frontier.confirmation) {
      const foundations = ceilinged.filter(
        (entry) =>
          !frontier.confirmation![entry.strand]?.foundationConfirmed &&
          gradeOfTemplate.get(entry.template.id)! <=
            foundationOf(entry.strand) + policy.challenge.workingReach,
      );
      // Reserve the purpose before support ranking; a due advanced review in
      // a confirmed strand cannot starve unconfirmed foundations elsewhere.
      if (foundations.length) ceilinged = foundations;
    }
    // When enabled, freshness is a rule whenever another problem can be asked.
    const varied = variety.enforceFreshness
      ? ceilinged.filter((entry) => entry.fresh)
      : [];
    const eligible = varied.length ? varied : ceilinged;
    // Reserve one support/retrieval slot per batch so variety cannot starve a
    // gap or a due review; immediate repetitions wait for intervening work.
    const reserved =
      support.reserveSlot &&
      (!support.alternate || !lastWasSupport) &&
      !chosen.some((entry) =>
        ["prerequisite", "revisit", "review"].includes(entry.reason),
      )
        ? eligible.filter(
            (entry) =>
              entry.support &&
              entry.skillGap > support.minimumSkillGap &&
              !chosen.some(
                (choice) => choice.template.skillId === entry.template.skillId,
              ),
          )
        : [];
    const reservedSupport = reserved.length > 0;
    const base = selectionDistribution(
      reservedSupport ? reserved : eligible,
      undefined,
      policy,
      reservedSupport ||
        recoveringFromSkip ||
        warm ||
        (frontier.confirmation && purpose !== "working")
        ? undefined
        : preference,
    );
    const distribution =
      focus && lessonPool.length
        ? lessonDistribution(base, lessonPool, focus, policy, gap)
        : base;
    const { candidate, trace } = drawSelection(distribution, `${seed}:${slot}`);
    const guided = !!trace.curriculum?.stage && trace.curriculum.weight > 0;
    const { template, reason, strand } = candidate;
    chosen.push({
      template,
      reason,
      strand,
      selection: {
        ...trace,
        mode:
          reservedSupport &&
          (!trace.curriculum?.stage || reserved.includes(candidate))
            ? "support"
            : "adaptive",
        ...(frontier.confirmation
          ? { purpose: guided ? "working" : purpose }
          : {}),
      },
    });
  }
  return chosen;
}

/** The coverage ceiling for a learner who starts from their grade
 * (`Frontier.gradeStart`), from the same per-skill evidence the planner
 * reads; null for a guessed start or a policy without coverage. */
export function workingCoverage(options: {
  frontier: Frontier;
  /** The whole catalog, whatever pool is being planned from. */
  skills: readonly Pick<SkillNode, "id" | "strand" | "gradeBand">[];
  /** The skills this learner's client can be sent; absent, all of them. */
  askable?: ReadonlySet<string>;
  evidence: readonly { skillId: string; independentCorrect?: number }[];
  policy?: PracticePolicy;
}): Coverage | null {
  const policy = options.policy ?? DEFAULT_PRACTICE_POLICY;
  const { frontier } = options;
  if (
    !policy.coverage.enabled ||
    !frontier.gradeStart ||
    !frontier.confirmation
  )
    return null;
  return gradeCoverage({
    start: frontier.expected,
    skills: options.skills
      .filter((skill) => skill.gradeBand !== undefined)
      .map((skill) => ({
        id: skill.id,
        grade: gradeNumber[skill.gradeBand!],
        area: coverageArea(skill),
      })),
    askable: options.askable,
    evidence: options.evidence,
    rules: policy.coverage,
  });
}

export function templateGrade(
  template: TemplateMetadata,
  nodes: ReadonlyMap<string, { gradeBand?: GradeBand }>,
): number {
  const band = nodes.get(template.skillId)?.gradeBand;
  const offset = template.difficultyOffset ?? 0;
  if (!Number.isFinite(offset) || Math.abs(offset) > 1)
    throw new Error("Invalid template difficulty offset");
  return (band ? gradeNumber[band] : coarse[template.gradeBand]) + offset;
}
/** How hard a skill is on the engine's own scale: the mean grade of its
 * problem types as the frontier reads them (`templateGrade`: the skill's
 * grade plus each type's editorial difficulty offset), or its grade with no
 * problem type yet. Orders a grade's skills (curriculum/areas.ts
 * `easiestFirst`); never a level or a learner estimate. */
export function skillDifficulty(
  skillId: string,
  templates: readonly TemplateMetadata[],
  nodes: ReadonlyMap<string, { gradeBand?: GradeBand }>,
): number | undefined {
  const own = templates.filter((template) => template.skillId === skillId);
  if (own.length)
    return (
      own.reduce((sum, template) => sum + templateGrade(template, nodes), 0) /
      own.length
    );
  const band = nodes.get(skillId)?.gradeBand;
  return band === undefined ? undefined : gradeNumber[band];
}
const coarse: Record<TemplateMetadata["gradeBand"], number> = {
  "K–2": 1,
  "3–5": 4,
  "6–8": 7,
  "9–12": 10,
};
