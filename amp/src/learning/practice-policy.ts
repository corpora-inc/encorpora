import { createHash } from "node:crypto";
import { z } from "zod";
import { skills } from "../curriculum/catalog.js";
import { templates } from "../math/engine.js";
import { visitStarts, type VisitStart } from "./visit-start.js";
import {
  selectionObjectives,
  objectiveExposureWeights,
  skillEmphasis,
  familyEmphasis,
} from "../curriculum/selection.js";

/** The share of a grade's skills that covers it (learning/coverage.ts): two
 * thirds, so a learner practices and masters most of a grade before much is
 * asked beyond it (founder, 2026-11-24). 12 of kindergarten's 17 skills, 18
 * of grade 3's 27, 22 of Algebra 1's 32, 26 of Geometry's 39. Half and a
 * third were measured beside it in `scripts/simulate-placement-pace.ts`. */
export const COVERAGE_SHARE = 2 / 3;

// Bounds below protect computation/configuration. They are not learning targets.
const points = z.number().finite().min(0).max(10000);
const grades = z.number().finite().min(0).max(20);
const count = z.number().int().min(0).max(1000);
const weight = z.number().finite().positive().max(100);
const weights = z.record(z.string().min(1).max(200), weight);
const supportScore = z.object({ floor: points, bonus: points }).strict();
/** Curriculum emphasis applies only to the ordinary mixed draw. The limit
 * leaves some probability for every eligible alternative. Five corresponds
 * to the evidence projection's retained outcomes, not a mastery criterion. */
const share = z.number().finite().min(0).max(1);
const curriculumPolicySchema = z
  .object({
    version: z.string().min(1).max(100),
    share: share.lt(1),
    roles: z
      .object({
        target: share,
        prerequisite: share,
        related: share,
        extension: share,
      })
      .strict(),
    distanceDecay: share,
    fadeWindow: z.number().int().min(1).max(5),
  })
  .strict();

/** The three phases apply to new mixed practice. Extension is drawn from
 * the non-lesson share after the learner demonstrates the targets. */
const lessonFocusSchema = z
  .object({
    version: z.string().min(1).max(100),
    prerequisites: share,
    targets: share,
    review: share,
    extension: share,
    prerequisiteStreak: z.number().int().min(1).max(5),
    // Absent for the staged policy. A half-life is measured in independent
    // successes or unsuccessful attempts on the mapped skill or family.
    readiness: z
      .object({
        halfLife: z.number().finite().positive(),
        reviewWins: z.number().int().min(1).max(5),
        confirmations: z.number().int().positive(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine(
    (r) => r.review + r.extension <= 1,
    "Review and extension exceed one draw",
  );

/** How a learner's first answers open below their estimate (`warmup`). */
const warmupSchema = z
  .object({
    answers: z.number().int().min(0).max(20),
    levelOffset: z.number().finite().min(-6).max(0),
    uncertaintyWeight: z.number().finite().min(-3).max(0),
    missStep: z.number().finite().min(0).max(6),
  })
  .strict();

/** JSON-compatible experiment inputs. Unknown fields fail instead of silently
 * running the wrong hypothesis. Evidence's retained history is five outcomes. */
export const practicePolicySchema = z
  .object({
    schemaVersion: z.literal(1),
    version: z.string().min(1).max(100),
    // Absent in the baseline so its stored parameters and fingerprint
    // are unchanged. A guided draw records its own policy revision too.
    curriculum: curriculumPolicySchema.optional(),
    lessonFocus: lessonFocusSchema.optional(),
    sampling: z
      .object({
        utilityWindow: points,
        temperature: z.number().finite().min(0.01).max(10000),
      })
      .strict(),
    target: z
      .object({
        levelOffset: z.number().finite().min(-20).max(20),
        uncertaintyWeight: grades,
        clampToAvailable: z.boolean(),
      })
      .strict(),
    /** How far below a learner's level practice may still aim in a strand whose
     * material ended there. Measurement ends in grade 5: aimed at its last
     * material, a Precalculus learner's turn at it reads as work at their
     * level. Past this many grades it counts as the easy work it is, and
     * returns by review, by repair, and by foundation turns until the strand
     * has right answers of its own. Absent, as in policies saved before it,
     * the aim is always the strand's last material. */
    endedStrandReach: grades.optional(),
    placement: z
      .object({ assessmentOnlyAttempts: count, scriptedOpeners: z.boolean() })
      .strict(),
    challenge: z
      .object({
        foundationEvery: z.number().int().min(2).max(20),
        probeEvery: z.number().int().min(2).max(20),
        /** While the learner is still climbing (`Frontier.climbing`): a
         * probe this often, and no foundation checks. */
        climbProbeEvery: z.number().int().min(2).max(20),
        probeRise: grades,
        /** A probe aims this many uncertainty widths above the estimate,
         * within `probeRise` of the working ceiling. */
        probeUncertainty: grades,
        workingReach: grades,
      })
      .strict()
      .default({
        foundationEvery: 4,
        probeEvery: 4,
        climbProbeEvery: 2,
        probeRise: 2,
        probeUncertainty: 1,
        workingReach: 0.5,
      }),
    /** A warm start: a learner's first `answers` problems aim below the
     * estimate (`levelOffset` grades plus `uncertaintyWeight` uncertainty
     * widths, both negative), with no probe, so they open on work they very
     * likely know and then climb. After a miss in the warm-up the next warm
     * problem sits at least `missStep` grades below the easiest one missed.
     * Absent, as in policies saved before it, it is off. */
    warmup: warmupSchema.default({
      answers: 0,
      levelOffset: 0,
      uncertaintyWeight: 0,
      missStep: 0,
    }),
    /** The warm start of a visit, before an account (`visitPolicy`), whose
     * start is a band the visitor just chose. A learner with an account
     * never reads it. Absent, as in policies saved before it, a visit opens
     * as `warmup` says. */
    visitWarmup: warmupSchema
      .extend({
        /** A chosen start's own `levelOffset`, where the shared one opens
         * too hard for the band's easy end. */
        startOffsets: z.partialRecord(
          z.enum(visitStarts),
          z.number().finite().min(-6).max(0),
        ),
      })
      .strict()
      .optional(),
    /** Climbing from a grade start by coverage (learning/coverage.ts).
     * Absent, as in policies saved before it, it is off. */
    coverage: z
      .object({
        enabled: z.boolean(),
        share: z.number().finite().min(0).max(1),
        areas: z.number().int().min(1).max(5),
        step: grades,
        probeRise: grades,
      })
      .strict()
      .default({
        enabled: false,
        share: COVERAGE_SHARE,
        areas: 3,
        step: 1,
        probeRise: 1,
      }),
    /** Meet a skill after what it builds on. A skill not yet practiced loses
     * `unmetPenalty` points while one of its prerequisites near the learner's
     * level is unmet: not yet answered right on their own, and no more than
     * `presumedBelow` grades below the target. Earlier ones are presumed. It
     * orders new skills and never closes one. Absent, as in policies saved
     * before it, order is not read. */
    order: z
      .object({ unmetPenalty: points, presumedBelow: grades })
      .strict()
      .optional(),
    support: z
      .object({
        reserveSlot: z.boolean(),
        alternate: z.boolean(),
        minimumSkillGap: count,
        demonstratedSuccesses: z.number().int().min(1).max(5),
        errorWindow: z.number().int().min(1).max(5),
        errorsToRepair: z.number().int().min(1).max(5),
        prerequisiteReach: grades,
        revisitReach: grades,
        reviewReach: grades,
      })
      .strict(),
    scoring: z
      .object({
        base: points,
        distancePenalty: points,
        harderBoundary: grades,
        harderPenalty: points,
        easierBoundary: grades,
        easierPenalty: points,
        prerequisite: supportScore,
        revisit: supportScore,
        review: supportScore,
        notDuePenalty: points,
        nearbyRadius: grades,
        /** The bonuses for nearby work (`unseenBonus`, `uncertaintyWeight`,
         * `ageGapWeight`) fade around `nearbyRadius` and do not stop at it:
         * whole up to `inside` grades short of the radius, nothing from
         * `outside` grades past it, a straight line between. An aim is often
         * a whole grade (a ceiling), so with a hard edge a type exactly one
         * grade from it scored about twenty points over a type a twentieth
         * of a grade further. Absent, as in policies saved before it, the
         * bonuses stop at the radius. */
        nearbyFade: z
          .object({ inside: grades, outside: grades })
          .strict()
          .optional(),
        unseenBonus: points,
        uncertaintyWeight: points,
        ageGapWeight: points,
        ageGapCap: grades,
        sameStrandPenalty: points,
        batchSkillPenalty: points,
        batchStrandPenalty: points,
        poolReach: grades,
      })
      .strict(),
    variety: z
      .object({
        enforceFreshness: z.boolean(),
        templateWindow: z.number().int().min(1).max(1000),
        templateMax: z.number().int().min(1).max(1000),
        minimumTemplateGap: count,
        templateFade: z.number().int().min(1).max(1000),
        templatePenalty: points,
        skillPenalty: z.array(points).min(1).max(1001),
        strandWindow: count,
        strandPenalty: points,
        sessionMs: z
          .number()
          .int()
          .positive()
          .max(365 * 86400000),
        excludeSkipped: z.boolean(),
        skipPenalty: points,
        skipEase: grades,
        skipEaseWeight: points,
        skipEaseProblems: count,
        skipReturnAfter: count,
      })
      .strict(),
    weights: z
      .object({ objectives: weights, skills: weights, families: weights })
      .strict(),
  })
  .strict()
  .superRefine((policy, ctx) => {
    if (policy.curriculum && policy.lessonFocus)
      ctx.addIssue({
        code: "custom",
        path: ["lessonFocus"],
        message: "Choose one curriculum policy",
      });
    if (policy.support.errorsToRepair > policy.support.errorWindow)
      ctx.addIssue({
        code: "custom",
        path: ["support", "errorsToRepair"],
        message: "Repair threshold exceeds available error window",
      });
  });
export type PracticeParameters = z.infer<typeof practicePolicySchema>;
type Frozen<T> = T extends object
  ? { readonly [K in keyof T]: Frozen<T[K]> }
  : T;
export type PracticePolicy = Frozen<PracticeParameters> & {
  readonly fingerprint: string;
};
const compiled = new WeakSet<object>();
function freeze<T>(value: T): Frozen<T> {
  if (value !== null && typeof value === "object") {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value as Frozen<T>;
}
export const DEFAULT_LESSON_FOCUS = freeze(
  lessonFocusSchema.parse({
    version: "lesson-focus-v2",
    prerequisites: 0.8,
    targets: 0.8,
    review: 0.2,
    extension: 0.1,
    prerequisiteStreak: 2,
  }),
);

/** A new policy version for guided draws, leaving ordinary practice unchanged. */
export const DEFAULT_LESSON_READINESS = freeze(
  lessonFocusSchema.parse({
    ...DEFAULT_LESSON_FOCUS,
    version: "lesson-readiness-v3",
    readiness: { halfLife: 2, reviewWins: 4, confirmations: 5 },
  }),
);

/** The first, utility-window-only blend for historical runs. */
export const DEFAULT_CURRICULUM_POLICY = freeze(
  curriculumPolicySchema.parse({
    version: "curriculum-preference-v1",
    share: 0.6,
    roles: { target: 1, prerequisite: 0.8, related: 0.4, extension: 0.2 },
    distanceDecay: 0.5,
    fadeWindow: 5,
  }),
);

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, child]) => [key, canonical(child)]),
    );
  return value;
}
/** Compile once per experiment/service, never mutate global defaults. Persist the
 * source JSON alongside results: a fingerprint identifies, but cannot replay it. */
export type PolicyCatalog = Readonly<
  Record<"objectives" | "skills" | "families", readonly string[]>
>;
const defaultCatalog: PolicyCatalog = {
  objectives: selectionObjectives.map((o) => o.id),
  skills: skills.map((s) => s.id),
  families: templates.map((t) => t.id),
};
export function createPracticePolicy(
  input: unknown,
  catalog: PolicyCatalog = defaultCatalog,
): PracticePolicy {
  const parameters = practicePolicySchema.parse(input);
  for (const kind of ["objectives", "skills", "families"] as const) {
    const known = new Set(catalog[kind]);
    for (const id of Object.keys(parameters.weights[kind]))
      if (!known.has(id)) throw new Error(`Unknown ${kind} weight: ${id}`);
  }
  const fingerprint = createHash("sha256")
    .update(JSON.stringify(canonical(parameters)))
    .digest("hex");
  const policy = freeze({ ...parameters, fingerprint });
  compiled.add(policy);
  return policy;
}
export function assertPracticePolicy(policy: PracticePolicy): void {
  if (!compiled.has(policy))
    throw new Error("Use createPracticePolicy to validate practice parameters");
}

/** The policy before a grade start climbed by coverage (2026-11-24), kept for
 * paired comparisons (`scripts/simulate-placement-pace.ts`). */
const fastClimbParameters = {
  schemaVersion: 1,
  version: "pathways-budget-v4-fast-climb",
  challenge: {
    foundationEvery: 4,
    probeEvery: 4,
    climbProbeEvery: 2,
    probeRise: 2,
    probeUncertainty: 1,
    workingReach: 0.5,
  },
  sampling: { utilityWindow: 24, temperature: 12 },
  target: { levelOffset: -0.5, uncertaintyWeight: 0.3, clampToAvailable: true },
  placement: { assessmentOnlyAttempts: 20, scriptedOpeners: true },
  support: {
    reserveSlot: true,
    alternate: true,
    minimumSkillGap: 2,
    demonstratedSuccesses: 2,
    errorWindow: 2,
    errorsToRepair: 2,
    prerequisiteReach: 1,
    revisitReach: 0.25,
    reviewReach: 0.5,
  },
  scoring: {
    base: 100,
    distancePenalty: 30,
    harderBoundary: 1,
    harderPenalty: 120,
    easierBoundary: 1.5,
    easierPenalty: 40,
    prerequisite: { floor: 85, bonus: 20 },
    revisit: { floor: 70, bonus: 15 },
    review: { floor: 60, bonus: 10 },
    notDuePenalty: 60,
    nearbyRadius: 1,
    unseenBonus: 12,
    uncertaintyWeight: 14,
    ageGapWeight: 10,
    ageGapCap: 2,
    sameStrandPenalty: 45,
    batchSkillPenalty: 150,
    batchStrandPenalty: 120,
    poolReach: 1,
  },
  variety: {
    enforceFreshness: true,
    templateWindow: 10,
    templateMax: 2,
    minimumTemplateGap: 1,
    templateFade: 12,
    templatePenalty: 60,
    skillPenalty: [0, 200, 90, 60, 40, 25, 12],
    strandWindow: 4,
    strandPenalty: 20,
    sessionMs: 3 * 3600000,
    excludeSkipped: true,
    skipPenalty: 150,
    skipEase: 0.75,
    skipEaseWeight: 90,
    skipEaseProblems: 2,
    skipReturnAfter: 4,
  },
  weights: {
    // General learning: equal editorial contributions from instructional importance
    // and assessment emphasis. The resulting map is persisted/fingerprinted.
    objectives: objectiveExposureWeights(0.5),
    skills: { ...skillEmphasis },
    families: { ...familyEmphasis },
  },
  coverage: {
    enabled: false,
    share: COVERAGE_SHARE,
    areas: 3,
    step: 1,
    probeRise: 1,
  },
  warmup: { answers: 0, levelOffset: 0, uncertaintyWeight: 0, missStep: 0 },
} satisfies PracticeParameters;
export const FAST_CLIMB_PRACTICE_POLICY =
  createPracticePolicy(fastClimbParameters);

/** The policy before the warm start (2026-12-02): a learner who starts from
 * their grade (a birth year or a roster) climbs by coverage (`coverage`,
 * learning/coverage.ts). Kept for paired comparisons
 * (`scripts/simulate-warm-start.ts`). */
const gradeCoverageParameters = {
  ...fastClimbParameters,
  version: "pathways-budget-v5-grade-coverage",
  coverage: {
    enabled: true,
    share: COVERAGE_SHARE,
    areas: 3,
    step: 1,
    probeRise: 1,
  },
} satisfies PracticeParameters;
export const GRADE_COVERAGE_PRACTICE_POLICY = createPracticePolicy(
  gradeCoverageParameters,
);

/** Current editorial behavior, expressed as an explicit reproducible parameter
 * set. Changing hypotheses requires a new object, not a global mutation.
 * Every learner's first five problems are a warm start: a grade below the
 * estimate and half its uncertainty further, so they open on work they very
 * likely know (founder, 2026-12-02: "an easier start"). Before, they opened at
 * their start and the first answers were right less than half the time in
 * production. Measured in `scripts/simulate-warm-start.ts`.
 * A strand that ended below the learner no longer takes a turn as work at
 * their level (`endedStrandReach`, 2026-12-22): in simulation, problems four
 * or more grades below the learner fell from 9% of practice to 5%. */
export const DEFAULT_PRACTICE_POLICY = createPracticePolicy({
  ...gradeCoverageParameters,
  version: "pathways-budget-v8-ended-strands",
  endedStrandReach: 1,
  warmup: { answers: 5, levelOffset: -1, uncertaintyWeight: -0.5, missStep: 1 },
  visitWarmup: {
    answers: 5,
    // The band's easy end: one below its middle, whatever the uncertainty.
    levelOffset: -1,
    uncertaintyWeight: 0,
    missStep: 1,
    // "K to 2nd grade" opens on kindergarten work alone. Geometry opens as a
    // new learner would: a nearer first problem left its level less sure
    // after eight answers.
    startOffsets: { "k-2": -1.5, geometry: -2 },
  },
} satisfies PracticeParameters);

const visitPolicies = new WeakMap<
  PracticePolicy,
  Map<VisitStart, PracticePolicy>
>();
/** The policy a visit is planned with: this one, its warm start replaced by
 * `visitWarmup`. Its label and fingerprint are its own, so a visit's draws
 * are told apart from a learner's. */
export function visitPolicy(
  start: VisitStart,
  policy: PracticePolicy = DEFAULT_PRACTICE_POLICY,
): PracticePolicy {
  if (!policy.visitWarmup) return policy;
  let byStart = visitPolicies.get(policy);
  if (!byStart) visitPolicies.set(policy, (byStart = new Map()));
  let visit = byStart.get(start);
  if (!visit) {
    const { visitWarmup, ...parameters } = practiceParameters(policy);
    const { startOffsets, ...warmup } = visitWarmup!;
    visit = createPracticePolicy({
      ...parameters,
      version: `${parameters.version}:visit`,
      warmup: {
        ...warmup,
        levelOffset: startOffsets[start] ?? warmup.levelOffset,
      },
    });
    byStart.set(start, visit);
  }
  return visit;
}

/** A serializable mutable copy for deriving another experiment. */
export function practiceParameters(
  policy: PracticePolicy = DEFAULT_PRACTICE_POLICY,
): PracticeParameters {
  assertPracticePolicy(policy);
  const { fingerprint: _, ...parameters } = policy;
  return structuredClone(parameters) as PracticeParameters;
}
