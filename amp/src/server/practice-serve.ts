/*
 * Serving practice: the next problems, an answer's grading and a problem's
 * lesson, over any `LearnerTransaction`. A signed-in learner's routes
 * (server/app.ts) run them on the learner's database transaction; a visitor's
 * (server/visit/routes.ts) on the answers their browser holds. One planner,
 * one grader: what a visitor answers is what a learner answers.
 */
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Frontier } from "../learning/frontier";
import { lessonFilmFor } from "../content/lesson-films";
import {
  diagnoseLinePlotBuild,
  normalizeLinePlotBuild,
} from "../math/line-plot-build";
import { DEFAULT_FRONTIER_POLICY } from "../learning/frontier-policy";
import { shownLookSchema } from "../learning/look";
import { satPracticeConfiguration } from "../learning/assessment-profile.js";
import {
  DEFAULT_PRACTICE_POLICY,
  type PracticePolicy,
} from "../learning/practice-policy.js";
import { workbookTemplateIds } from "../workbook/results.js";
import {
  clientCanDraw,
  figureCapabilities,
  responseCapabilities,
  type PublicProblem,
  type ProblemHint,
  type GeneratedProblem,
} from "../math/contracts";
import {
  generateProblemFor,
  gradeAnswer,
  isValidResponse,
  templates,
} from "../math/engine";
import { skills } from "../curriculum/catalog";
import { gameContextSchema } from "../rewards/game-context.js";
import { servableChoice } from "./servable-problem";
import {
  ApiError,
  type LearnerTransaction,
  type Outcome,
  type SavedProblem,
} from "./repository";
import { answerHelpKinds, type AnswerHelp } from "../schools/help-events.js";
import { problemGuessChance } from "../math/guess-chance";
import { stepsAfter } from "../math/worked-steps";
import { mixedCurriculumGoals, planMixedPractice } from "./mixed-practice";
import {
  hasProblemLesson,
  lessonGlossaryContext,
  problemLesson,
  screenBand,
} from "../content/problem-lessons";
import { glossaryPayload } from "../glossary/resolve";
import { lessons } from "../content/lessons";
import {
  canonicalSelection,
  normalizeSelection,
} from "../math/selection-response";
import { canonicalPointSet, normalizePointPlot } from "../math/point-plot";
import { normalizeTrendLine, trendLineFeedback } from "../math/trend-line-fit";
import {
  canonicalMultiPart,
  multiPartFeedback,
  multiPartMarks,
  normalizeMultiPart,
  responseForClient,
} from "../math/multi-part-choice";
import {
  markStructuredWork,
  normalizeStructuredWork,
  structuredWorkFeedback,
} from "../math/structured-work";
import { normalizeShapeAnswer, shapeFeedback } from "../math/shape-composer";
import { normalizePegBoard, pegBoardFeedback } from "../math/peg-board";
import {
  normalizeEqualAddends,
  equalAddendsFeedback,
} from "../math/equal-addends";
import {
  normalizeCounterBuilder,
  counterBuilderFeedback,
} from "../math/counter-builder";

export const attemptSchema = z
  .object({
    problemId: z.string().min(1).max(160),
    requestId: z.string().uuid(),
    response: z.string().trim().min(1).max(4000),
    hintViewed: z.boolean().optional(),
    /** Help the learner opened for this problem before answering, as the
     * client saw it. Adds to what the server recorded; never clears it. */
    help: z
      .array(z.enum(["hint", "lesson", "video", "example"]))
      .max(4)
      .optional(),
    /** The look on screen as the client drew it (`learning/look.ts`). Older
     * and native clients omit it. */
    look: shownLookSchema.optional(),
    /** Answered over a paused game (docs/rewards.md, "A problem inside a
     * game"): kept only when the problem was offered there. */
    context: gameContextSchema.optional(),
  })
  .strict();
export type AttemptInput = z.infer<typeof attemptSchema>;
/** What a request for the next problems may say. */
export const batchInputSchema = z
  .object({
    templateId: z.string().max(100).optional(),
    recoveryStrand: z.string().min(1).max(100).optional(),
    /** The problem that was open when the page reloaded: served again,
     * unchanged, while it is unanswered and practice is unchanged. */
    resumeProblemId: z.string().min(1).max(160).optional(),
    count: z.number().int().min(1).max(5).default(3),
    responseCapabilities: z
      .array(z.enum(responseCapabilities))
      .max(responseCapabilities.length)
      .default([]),
    figureCapabilities: z
      .array(z.enum(figureCapabilities))
      .max(figureCapabilities.length)
      .default([]),
  })
  .strict();
export type BatchInput = z.infer<typeof batchInputSchema>;
/** Trusted service configuration, never accepted from a practice request. */
export type ServeOptions = {
  development?: boolean;
  practicePolicy?: PracticePolicy;
  /** The generator, for a test of a type that throws. Absent, the engine's. */
  generate?: typeof generateProblemFor;
};

/** The next problems for a learner (`learnerKey`: their id, or a visit's),
 * planned from their answers, with each one's hint and the lesson. */
export async function serveBatch(
  tx: LearnerTransaction,
  learnerId: string,
  input: BatchInput,
  options: ServeOptions,
) {
  // A trial practices until its allowance is used, then sees the paywall.
  const trialRemaining = await tx.trialRemaining();
  const freeRemaining =
    trialRemaining === null && !options.development && !(await tx.hasAccess())
      ? (await tx.freeAllowance()).problems.remaining
      : null;
  if (trialRemaining !== null) {
    if (trialRemaining <= 0) throw new ApiError(402, "trial-complete");
  } else if (freeRemaining !== null && freeRemaining <= 0)
    throw new ApiError(402, "free-allowance-complete");
  const focused = input.templateId
    ? templates.find((t) => t.id === input.templateId)
    : undefined;
  if (input.templateId && !focused)
    throw new ApiError(400, "Unknown problem family");
  // Scripted openers come from this list too: an opener the client
  // cannot draw gives way to its slot's next drawable item, or to
  // adaptive selection (learning/placement.ts).
  const supported = templates.filter((template) =>
    clientCanDraw(template, input),
  );
  if (focused && !supported.includes(focused))
    throw new ApiError(
      400,
      "This problem needs an updated app. Refresh the page to try it.",
    );
  const count =
    trialRemaining === null
      ? Math.min(input.count, freeRemaining ?? input.count)
      : Math.min(input.count, trialRemaining);
  const satMathFocus = await tx.satMathFocus();
  const practice = await tx.practiceSettings();
  // A reload (or a phone restoring the tab) returns to the open problem
  // instead of drawing a new one. Only an unanswered, unskipped instance
  // planned under the same practice settings, which this client can draw.
  if (input.resumeProblemId && !focused && !input.recoveryStrand) {
    const open = await tx.problem(input.resumeProblemId);
    const chosen = open?.selection as
      { reason?: string; strand?: string } | undefined;
    if (
      open &&
      !open.skipped &&
      open.practiceEpoch === practice.epoch &&
      open.practiceRevision === practice.revision &&
      supported.some((t) => t.id === open.public.templateId) &&
      !(await tx.attemptByProblem(open.public.id))
    )
      return {
        problems: [open.public],
        hints: { [open.public.id]: hintSupport(open) },
        ...(trialRemaining !== null ? { trialRemaining } : {}),
        selection: [
          {
            problemId: open.public.id,
            reason: chosen?.reason ?? "resume",
            strand: chosen?.strand ?? "math",
          },
        ],
        lesson:
          lessons.find((l) => l.templateIds.includes(open.public.templateId)) ??
          null,
      };
  }
  const focusedPool = practice.focusSkillId
    ? supported.filter((t) => t.skillId === practice.focusSkillId)
    : [];
  const sat =
    satMathFocus && !focused && !focusedPool.length
      ? satPracticeConfiguration(supported, options.practicePolicy)
      : null;
  // A saved web preference must not strand an older client whose drawing
  // capabilities cannot render that skill. Its supported mix stays usable.
  const mixedPool = focusedPool.length
    ? focusedPool
    : sat
      ? sat.templates
      : supported;
  if (sat && !mixedPool.length)
    throw new ApiError(
      409,
      "No supported SAT problems. Refresh or update the app to continue.",
    );
  const recoveryPool = input.recoveryStrand
    ? mixedPool.filter(
        (t) =>
          skills.find((s) => s.id === t.skillId)?.strand ===
          input.recoveryStrand,
      )
    : [];
  const practicePool = recoveryPool.length ? recoveryPool : mixedPool;
  const selectionPolicy =
    sat?.policy ?? options.practicePolicy ?? DEFAULT_PRACTICE_POLICY;
  let levelNow: Frontier | undefined;
  const focusChoice = (template: (typeof templates)[number]) => ({
    template,
    reason: "focus",
    strand:
      skills.find((skill) => skill.id === template.skillId)?.strand ?? "math",
  });
  // Everything the planner reads for this request, apart from the pool, the
  // number of problems and the seed: a type that cannot be served is planned
  // around from the same state (`another`, below).
  const planning: Omit<
    Parameters<typeof planMixedPractice>[0],
    "templates" | "count" | "seed"
  > | null = focused
    ? null
    : {
        policy: selectionPolicy,
        curriculumGoals: input.recoveryStrand
          ? undefined
          : await mixedCurriculumGoals(tx, {
              satMathFocus,
              focusSkillId: practice.focusSkillId,
            }),
        skills,
        attempts: await tx.recentAttempts(),
        evidence: await tx.skillEvidence(),
        frontier: (levelNow = await tx.frontier()),
        skips: await tx.recentSkips(),
        learnerKey: learnerId,
        // A skill someone chose, or SAT practice, is not held to the
        // grades the learner has covered.
        chosen: focusedPool.length > 0 || sat !== null,
        // Coverage sets its bar by what this client can be sent, not by
        // a narrower pool (one area after a skip).
        catalog: supported,
        // Only the full mix holds back today's printed templates; a
        // chosen focus or a recovery pool is small enough that holding
        // back could push practice off level.
        reservedTemplateIds:
          practicePool === supported ||
          (practicePool === mixedPool && !focusedPool.length)
            ? workbookTemplateIds(await tx.recentWorkbooks())
            : undefined,
      };
  const selected: (
    | ReturnType<typeof planMixedPractice>[number]
    | ReturnType<typeof focusChoice>
  )[] = planning
    ? planMixedPractice({
        ...planning,
        templates: practicePool,
        count,
        seed: randomUUID(),
      })
    : Array.from({ length: count }, () => focusChoice(focused!));
  // The frontier was computed for planning; every learner's level for
  // today is stored from it, with no second replay.
  if (levelNow) await tx.saveLevelDay(levelNow);
  const saved: SavedProblem[] = [];
  const problems: PublicProblem[] = [];
  const hints: Record<string, ProblemHint> = {};
  const generate = options.generate ?? generateProblemFor;
  // Types found unservable while filling this request: not drawn again.
  const unservable = new Set<string>();
  for (const [index, planned] of selected.entries()) {
    // A type whose generator throws or breaks the problem contract on every
    // draw gives way to another: the planner's next choice from the same
    // state without it, or for a type someone chose, another of its skill.
    // The learner never sees the fault; the log has the type and the seeds.
    const { choice, problem: drawn } = servableChoice(
      planned,
      (chosen, seed) =>
        generate(
          chosen.template.id,
          seed,
          input.figureCapabilities,
          undefined,
          input.responseCapabilities,
        ),
      (broken) => {
        if (!planning) {
          const sibling = supported.find(
            (t) => t.skillId === planned.template.skillId && !broken.has(t.id),
          );
          return sibling && focusChoice(sibling);
        }
        // The narrowest pool the planner will serve from: this request's
        // (one area after a skip, a held skill), then the learner's mix (SAT
        // practice stays SAT), then everything the client can draw: a held
        // skill may have no other type the planner serves this learner yet.
        // Each pool first without what the batch already holds.
        const taken = new Set(selected.map((entry) => entry.template.id));
        const pools = [practicePool, mixedPool, supported]
          .filter((pool, i, all) => all.indexOf(pool) === i)
          .map((pool) => pool.filter((t) => !broken.has(t.id)));
        for (const pool of pools.flatMap((pool) => [
          pool.filter((t) => !taken.has(t.id)),
          pool,
        ])) {
          const [next] = pool.length
            ? planMixedPractice({
                ...planning,
                templates: pool,
                count: 1,
                seed: randomUUID(),
              })
            : [];
          if (next) return next;
        }
        return undefined;
      },
      undefined,
      unservable,
    );
    selected[index] = choice;
    const problem: SavedProblem = drawn;
    problem.public = responseForClient(
      problem.public,
      input.responseCapabilities,
    );
    problem.practiceEpoch = practice.epoch;
    problem.practiceRevision = practice.revision;
    problem.workingTogether = practice.workingTogether;
    problem.selection = {
      reason: choice.reason,
      strand: choice.strand,
      frontierPolicy: DEFAULT_FRONTIER_POLICY.version,
      practicePolicy: selectionPolicy.version,
      practiceFingerprint: selectionPolicy.fingerprint,
      ...("selection" in choice ? { trace: choice.selection } : {}),
      epoch: practice.epoch,
      // A problem served in place of a broken type from outside the held
      // skill was not chosen by anyone.
      focusSkillId:
        choice !== planned && choice.template.skillId !== practice.focusSkillId
          ? null
          : practice.focusSkillId,
    };
    saved.push(problem);
    problems.push(problem.public);
    hints[problem.public.id] = hintSupport(problem);
  }
  await tx.saveProblems(saved);
  return {
    problems,
    // Keep the public-problem protocol unchanged for installed clients.
    // Downloading help is not evidence that the learner used it.
    hints,
    ...(trialRemaining !== null ? { trialRemaining } : {}),
    selection: selected.map((choice, i) => ({
      problemId: problems[i].id,
      reason: choice.reason,
      strand: choice.strand,
    })),
    lesson:
      lessons.find((l) => l.templateIds.includes(selected[0].template.id)) ??
      null,
  };
}

/** A problem's own lesson, with its film when the client can play one. */
export async function lessonSupport(
  tx: LearnerTransaction,
  problemId: string,
  filmCapability: unknown,
) {
  const problem = await tx.problem(problemId);
  if (!problem) throw new ApiError(404, "Problem not found");
  if (!hasProblemLesson(problem.public.templateId))
    throw new ApiError(404, "Lesson not found");
  // Reading the lesson before answering counts as assistance.
  if (!(await tx.attemptByProblem(problemId))) {
    problem.lessonViewed = true;
    await tx.saveProblem(problem);
  }
  const film = lessonFilmFor(problem.public.templateId, filmCapability);
  return {
    recorded: true,
    lesson: {
      ...problemLesson(
        problem.public.templateId,
        problem.public.seed,
        problem.public.prompt,
        problem.public.response,
        problem,
      ),
      ...(film ? { film } : {}),
    },
  };
}

/** Grades an answer and records it, once: a retry returns the same outcome. */
export async function recordAttempt(
  tx: LearnerTransaction,
  input: AttemptInput,
  options: ServeOptions,
) {
  const duplicate = await tx.attemptByRequest(input.requestId);
  if (duplicate) {
    // A complete stored selection has already passed validation. Compare
    // sets on retries without depending on instance retention or option order.
    const selected = canonicalSelection(duplicate.response);
    const plotted = canonicalPointSet(duplicate.response);
    // An ordered answer that happens to be stored in sorted order is
    // indistinguishable from a set, so ask the problem whether order counts.
    const stored =
      plotted !== null && plotted === duplicate.response
        ? await tx.problem(duplicate.problemId)
        : null;
    const orderedPlot =
      stored?.public.response.kind === "point-plot" &&
      stored.public.response.ordered;
    const parts = canonicalMultiPart(duplicate.response);
    // Structured work is stored in its canonical form; a retry is the same
    // when the problem normalizes it to that form (spacing, ≤ or <=).
    const workProblem =
      duplicate.response !== input.response &&
      duplicate.response.startsWith("[")
        ? await tx.problem(duplicate.problemId)
        : null;
    const sameWork =
      workProblem?.public.response.kind === "structured-work" &&
      normalizeStructuredWork(workProblem.public.response, input.response) ===
        duplicate.response;
    const counterProblem =
      duplicate.response !== input.response &&
      duplicate.response.startsWith("{")
        ? await tx.problem(duplicate.problemId)
        : null;
    const sameCounters =
      counterProblem?.public.response.kind === "counter-builder" &&
      normalizeCounterBuilder(
        counterProblem.public.response,
        input.response,
      ) === duplicate.response;
    const sameResponse =
      duplicate.response === input.response ||
      (duplicate.response.startsWith('{"counts":') &&
        (await (async () => {
          const prior = await tx.problem(duplicate.problemId);
          return (
            prior?.public.response.kind === "line-plot-build" &&
            normalizeLinePlotBuild(prior.public.response, input.response) ===
              duplicate.response
          );
        })())) ||
      (selected !== null && canonicalSelection(input.response) === selected) ||
      // Sets are stored sorted; an ordered answer keeps its slots, so a
      // reordered retry of labeled images is a different submission.
      (plotted !== null &&
        !orderedPlot &&
        plotted === duplicate.response &&
        canonicalPointSet(input.response) === plotted) ||
      // Multi-part answers are keyed by blank, so key order is not a change.
      (parts !== null && canonicalMultiPart(input.response) === parts) ||
      sameWork ||
      sameCounters ||
      (counterProblem?.public.response.kind === "equal-addends" &&
        normalizeEqualAddends(
          counterProblem.public.response,
          input.response,
        ) === duplicate.response) ||
      (counterProblem?.public.response.kind === "peg-board" &&
        normalizePegBoard(counterProblem.public.response, input.response) ===
          duplicate.response) ||
      (workProblem?.public.response.kind === "shape-composer" &&
        normalizeShapeAnswer(workProblem.public.response, input.response) ===
          duplicate.response);
    if (duplicate.problemId !== input.problemId || !sameResponse)
      throw new ApiError(409, "This submission identifier was already used");
    return withGlossary(duplicate);
  }
  // Problems fetched in advance cannot extend a trial's allowance.
  const trialRemaining = await tx.trialRemaining();
  if (trialRemaining !== null && trialRemaining <= 0)
    throw new ApiError(402, "trial-complete");
  if (
    trialRemaining === null &&
    !options.development &&
    !(await tx.hasAccess()) &&
    (await tx.freeAllowance()).problems.remaining <= 0
  )
    throw new ApiError(402, "free-allowance-complete");
  const problem = await tx.problem(input.problemId);
  if (!problem) throw new ApiError(404, "Problem not found");
  if (!isValidResponse(problem.public, input.response, problem.entryPolicy))
    throw new ApiError(
      400,
      problem.public.response.kind === "trend-line-fit"
        ? "Place the two handles at different horizontal values on the grid"
        : problem.public.response.kind === "line-plot-build"
          ? `Place whole counts of Xs only above the displayed numbers, up to ${problem.public.response.maxPerValue} per number`
          : problem.public.response.kind === "equal-addends"
            ? "Complete the addends and total using whole numbers"
            : problem.public.response.kind === "counter-builder"
              ? "Complete the number sentence with number and sign tiles"
              : problem.public.response.kind === "choice"
                ? "Choose one of the displayed answers"
                : problem.public.response.kind === "shape-composer"
                  ? "Place pieces from the tray on the grid"
                  : problem.public.response.kind === "unit-square-marking"
                    ? "Enter a whole number of square units, such as 12"
                    : problem.public.response.kind === "multi-select"
                      ? `Choose ${problem.public.response.selectionCount} of the displayed answers`
                      : problem.public.response.kind === "point-plot"
                        ? `Place ${problem.public.response.pointCount} different ${problem.public.response.pointCount === 1 ? "point" : "points"} on the grid`
                        : problem.public.response.kind === "multi-part-choice"
                          ? `Choose one of the displayed options for each of the ${problem.public.response.blanks.length} parts`
                          : problem.public.response.kind === "figure-choice"
                            ? `Choose one of the displayed ${problem.public.response.noun === "Graph" ? "graphs" : problem.public.response.noun === "Picture" ? "pictures" : "number lines"}`
                            : problem.public.response.kind === "structured-work"
                              ? problem.public.response.mode === "order"
                                ? "Place every step once, in an order"
                                : "Complete every step with a valid entry"
                              : "Enter a number, decimal, or fraction such as 3/4",
    );
  const response =
    problem.public.response.kind === "peg-board"
      ? normalizePegBoard(problem.public.response, input.response)!
      : problem.public.response.kind === "trend-line-fit"
        ? normalizeTrendLine(problem.public.response, input.response)!
        : problem.public.response.kind === "equal-addends"
          ? normalizeEqualAddends(problem.public.response, input.response)!
          : problem.public.response.kind === "line-plot-build"
            ? normalizeLinePlotBuild(problem.public.response, input.response)!
            : problem.public.response.kind === "counter-builder"
              ? normalizeCounterBuilder(
                  problem.public.response,
                  input.response,
                )!
              : problem.public.response.kind === "shape-composer"
                ? normalizeShapeAnswer(problem.public.response, input.response)!
                : problem.public.response.kind === "multi-select"
                  ? normalizeSelection(problem.public.response, input.response)!
                  : problem.public.response.kind === "point-plot"
                    ? normalizePointPlot(
                        problem.public.response,
                        input.response,
                      )!
                    : problem.public.response.kind === "multi-part-choice"
                      ? normalizeMultiPart(
                          problem.public.response,
                          input.response,
                        )!
                      : problem.public.response.kind === "structured-work"
                        ? normalizeStructuredWork(
                            problem.public.response,
                            input.response,
                          )!
                        : input.response;
  const answered = await tx.attemptByProblem(input.problemId);
  if (answered)
    throw new ApiError(409, "This problem has already been answered");
  // A skip showed the answer: it can no longer be answered for credit.
  if (problem.skipped)
    throw new ApiError(
      409,
      "This problem was skipped and its answer shown. Continue to the next problem.",
    );
  // An answer given over a game names the game and session that asked for
  // this problem last (rewards/game-problems.ts); any other is refused, so
  // a game's pay goes only to a problem that game offered.
  if (
    input.context &&
    (problem.gameOffer?.gameId !== input.context.gameId ||
      problem.gameOffer.sessionId !== input.context.sessionId)
  )
    throw new ApiError(409, "This problem was not offered in this game");
  // Persist locally revealed help with the answer, in this transaction.
  // A false or missing client flag can never clear server-recorded help: a
  // page loaded again, or another device, has forgotten the hint it opened,
  // and the heartbeat that counted it has not.
  const opened = [
    ...(input.help ?? []),
    ...((await tx.helpOpened?.(input.problemId)) ?? []),
  ];
  const claimedHint = input.hintViewed || opened.includes("hint");
  const claimedLesson = opened.includes("lesson");
  if (
    (claimedHint && !problem.hintViewed) ||
    (claimedLesson && !problem.lessonViewed)
  ) {
    if (claimedHint) problem.hintViewed = true;
    if (claimedLesson) problem.lessonViewed = true;
    await tx.saveProblem(problem);
  }
  // A multi-part answer earns credit only when every part is right; the
  // attempt records which parts were wrong in its first feedback line.
  const multiPart =
    problem.public.response.kind === "multi-part-choice"
      ? problem.public.response
      : null;
  const partFeedback = multiPart
    ? multiPartFeedback(multiPart, problem.answer, response)
    : null;
  // Structured work is marked row by row on the server; credit needs
  // every row, and the first feedback lines name the rows to recheck.
  const work =
    problem.public.response.kind === "structured-work" && problem.workGrading
      ? {
          response: problem.public.response,
          grading: problem.workGrading,
        }
      : null;
  const workFeedback = work
    ? structuredWorkFeedback(work.response, work.grading, response)
    : [];
  const equalFeedback =
    problem.public.response.kind === "equal-addends"
      ? equalAddendsFeedback(problem.public.response, problem.answer, response)
      : [];
  const counterFeedback =
    problem.public.response.kind === "counter-builder"
      ? counterBuilderFeedback(
          problem.public.response,
          problem.answer,
          response,
        )
      : [];
  // Which kinds of help: assisted stays one flag for the engine; these
  // let a report tell a hint from a lesson from working with someone.
  const togetherNow =
    !!problem.workingTogether || (await tx.practiceSettings()).workingTogether;
  const help = answerHelp(problem, opened, togetherNow);
  const outcome: Outcome = {
    id: randomUUID(),
    problemId: input.problemId,
    requestId: input.requestId,
    skillId: problem.public.skillId,
    templateId: problem.public.templateId,
    response,
    correct: gradeAnswer(problem, response),
    assisted: !!problem.hintViewed || !!problem.lessonViewed || togetherNow,
    ...(help.length ? { help } : {}),
    ...(input.look ? { look: input.look } : {}),
    ...(input.context ? { context: input.context } : {}),
    explanation:
      problem.public.response.kind === "line-plot-build" &&
      !gradeAnswer(problem, response)
        ? [
            diagnoseLinePlotBuild(
              problem.public.response,
              problem.answer,
              response,
              problem.linePlotContext,
            )!.message,
            ...problem.explanation,
          ].slice(0, 20)
        : problem.choiceFeedback?.[response]
          ? stepsAfter(problem.choiceFeedback[response]!, problem.explanation)
          : partFeedback
            ? stepsAfter(partFeedback, problem.explanation)
            : workFeedback.length
              ? [...workFeedback, ...problem.explanation].slice(0, 20)
              : [
                  ...counterFeedback,
                  ...equalFeedback,
                  ...(problem.public.response.kind === "peg-board"
                    ? [
                        pegBoardFeedback(problem.public.response, response),
                      ].filter((s): s is string => s !== null)
                    : []),
                  ...(problem.public.response.kind === "trend-line-fit"
                    ? trendLineFeedback(problem.public.response, response)
                    : problem.public.response.kind === "shape-composer"
                      ? shapeFeedback(problem.public.response, response)
                      : []),
                  ...problem.explanation,
                ],
    answer: problem.answer,
    createdAt: new Date().toISOString(),
    ...(multiPart
      ? {
          parts: multiPartMarks(multiPart, problem.answer, response).map(
            (mark) => mark.correct,
          ),
        }
      : {}),
    ...(work
      ? {
          parts: markStructuredWork(work.response, work.grading, response).rows,
        }
      : {}),
    ...(problem.variant ? { variant: problem.variant } : {}),
    guessChance: problemGuessChance(problem),
  };
  const before = await tx.masteredSkills();
  await tx.saveAttempt(outcome);
  // Points for the answer, in this transaction (docs/rewards.md). Off for
  // the learner: nothing is written and the response is unchanged.
  const credit = await tx.rewards?.().creditAnswer({
    attemptId: outcome.id,
    answeredAt: outcome.createdAt,
    problemId: outcome.problemId,
    skillId: outcome.skillId,
    correct: outcome.correct,
    help: outcome.help,
    source: "app",
    ...(outcome.context ? { game: outcome.context.gameId } : {}),
  });
  const reward = credit ? { reward: credit } : {};
  // A mastery moment: this answer made a previously missed skill
  // review-ready. Shown once, with the answer; never stored.
  const mastered =
    !before.includes(outcome.skillId) &&
    (await tx.masteredSkills()).includes(outcome.skillId);
  return mastered
    ? {
        ...withGlossary(outcome),
        ...reward,
        mastered: {
          skillId: outcome.skillId,
          title:
            skills.find((skill) => skill.id === outcome.skillId)?.title ??
            outcome.skillId,
        },
      }
    : { ...withGlossary(outcome), ...reward };
}

/** The help an answer had, in a fixed order: what the server recorded (a
 * hint, the lesson, working together) and what the client adds (a video, a
 * worked explanation). */
export function answerHelp(
  problem: Pick<SavedProblem, "hintViewed" | "lessonViewed">,
  claimed: readonly string[] | undefined,
  together: boolean,
): AnswerHelp[] {
  const used = new Set<string>(claimed ?? []);
  if (problem.hintViewed) used.add("hint");
  if (problem.lessonViewed) used.add("lesson");
  if (together) used.add("person");
  return answerHelpKinds.filter((kind) => used.has(kind));
}
/** A problem's hint, with the term cards its words open. */
export function hintSupport(problem: GeneratedProblem): ProblemHint {
  return {
    hint: problem.hint,
    ...(problem.hintCue ? { cue: problem.hintCue } : {}),
    ...glossaryPayload(
      [problem.hint],
      lessonGlossaryContext(problem.public.templateId),
      [],
      screenBand(problem.public.templateId),
    ),
  };
}

/** An answer's or skip's response, with the term cards its explanation's
 * words open (choice feedback included). Never stored with the attempt. */
export function withGlossary(outcome: Outcome): Outcome {
  return {
    ...outcome,
    ...glossaryPayload(
      outcome.explanation,
      lessonGlossaryContext(outcome.templateId),
      [],
      screenBand(outcome.templateId),
    ),
  };
}
