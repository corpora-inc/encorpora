import type { ShownLook } from "../../../learning/look";
import { figureCapabilities, type ProblemHint } from "../../../math/contracts";
import type { Step } from "../../../math/scene/timeline";
import type { Lesson } from "../../../content/lessons";
import type { ProblemLessonView } from "../../../content/problem-lessons";
import { FILM_CAPABILITY } from "../../../content/lesson-film-schema";
import type { Outcome } from "../../../server/repository";
import type { ExplainAnswer } from "../../../ai/explain/contracts";
import type { ExplainActions } from "../../ExplainSheet";
import { ALREADY_REPORTED } from "../../../feedback/problem-flags";
import {
  batchWithCapabilityFallback,
  clientResponseCapabilities,
  validationPaths,
} from "../../lib/batch-capability-fallback";
import type { AuthSession } from "../../auth";
import { learnerFrontierOptions } from "../../lib/frontier-query";
import { queryClient } from "../../lib/query";
import { learningRequest } from "../../learning-transport";
import { forgetHelp, helpUsedBefore } from "../../lib/help-events";
import { withProblemHints, type HintedProblem } from "../../lib/problem-hints";
import { nativeRuntime } from "../../native-runtime";
import { withMoneyArt } from "../../scene/money-art";
import { rememberOpenProblem } from "./open-problem";

/**
 * Practice's requests about one problem, in one place, so every surface that
 * shows a practice problem asks for it, answers it and opens its help the
 * same way: the practice screen (app/LegacyApp.tsx) and a problem over a
 * paused game (features/practice-overlay).
 */

/** A refused learning request: its status, the server's code, and which
 * fields an invalid request named (lib/batch-capability-fallback.ts). */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public validationPaths:
      readonly (readonly (string | number)[])[] | null = null,
  ) {
    super(message);
  }
  get code() {
    return this.message;
  }
}

/** The learner's free problems are used (402 from a batch, answer or skip). */
export const allowanceEnded = (error: unknown) =>
  error instanceof HttpError &&
  error.status === 402 &&
  error.message === "free-allowance-complete";

/** A learning request as the practice host sends it (`learningRequest`,
 * with its sign-in): the JSON reply, or an `HttpError`. */
export type LearningApi = <T>(
  path: string,
  body?: unknown,
  read?: (response: Response) => Promise<unknown>,
) => Promise<T>;

/** Learning requests under a sign-in read at each request. The practice
 * screen keeps its own (it also drops a reply that arrives for a sign-in
 * since changed); a problem over a paused game uses this one. */
export function learningApi(token: () => string | null): LearningApi {
  return async <T>(
    path: string,
    body?: unknown,
    read?: (response: Response) => Promise<unknown>,
  ): Promise<T> => {
    const result = await learningRequest(path, token(), body, read);
    const data = await result.json();
    if (!result.ok)
      throw new HttpError(
        result.status,
        data?.error ?? "Request failed",
        data?.error === "Invalid request"
          ? validationPaths(data.details)
          : null,
      );
    return data as T;
  };
}

/** After an answer or a skip: the learner's frontier, as Pathways and the
 * level read it, is out of date (read again where it is next shown). */
export function frontierMoved(session: AuthSession, learnerId: string) {
  void queryClient.invalidateQueries({
    queryKey: learnerFrontierOptions(session, learnerId).queryKey,
    refetchType: "none",
  });
}

/** A batch of problems as practice draws them: each with its hint, its
 * money pictures decoded. */
export type ProblemBatch = {
  problems: HintedProblem[];
  lesson: Lesson | null;
  hints?: Record<string, ProblemHint>;
};

/** What the problem is asked for with: the formats this client draws. */
const drawable = () => ({
  responseCapabilities: [...clientResponseCapabilities],
  figureCapabilities: [...figureCapabilities],
});

/** Practice's next problem: one, held to a problem type or an area when
 * given, the open one again when its id is given and it is unanswered. A
 * money problem shows once its coins and bills can paint whole. */
export function requestProblems(
  api: LearningApi,
  learnerId: string,
  choice: {
    templateId?: string;
    recoveryStrand?: string;
    resumeProblemId?: string | null;
  },
  canRetry: () => boolean,
) {
  return batchWithCapabilityFallback(
    {
      ...(choice.templateId ? { templateId: choice.templateId } : {}),
      ...(choice.recoveryStrand
        ? { recoveryStrand: choice.recoveryStrand }
        : {}),
      ...(choice.resumeProblemId
        ? { resumeProblemId: choice.resumeProblemId }
        : {}),
      count: 1,
      ...drawable(),
    },
    (body) => api<ProblemBatch>(`/learners/${learnerId}/batches`, body),
    canRetry,
  )
    .then(withProblemHints)
    .then(withMoneyArt);
}

/** Where a game asked for a problem (docs/rewards.md, "A problem inside a
 * game"). */
export type GameContext = { kind: "game"; gameId: string; sessionId: string };

/** The problem practice would give next, asked for by a paused game: the
 * open one again when its id is given, or why there is none. */
export function requestGameProblem(
  api: LearningApi,
  learnerId: string,
  ask: { context: GameContext; resumeProblemId: string | null },
  canRetry: () => boolean,
): Promise<(ProblemBatch & { game: GameContext }) | { unavailable: string }> {
  return batchWithCapabilityFallback(
    {
      gameId: ask.context.gameId,
      sessionId: ask.context.sessionId,
      ...(ask.resumeProblemId ? { resumeProblemId: ask.resumeProblemId } : {}),
      ...drawable(),
    },
    (body) =>
      api<(ProblemBatch & { game: GameContext }) | { unavailable: string }>(
        `/learners/${learnerId}/rewards/game-problem`,
        body,
      ),
    canRetry,
  ).then(async (reply) =>
    "unavailable" in reply ? reply : withMoneyArt(withProblemHints(reply)),
  );
}

/** What an answer was given with: the kinds of help opened before it (a
 * native shell's older attempt contract has no field for it), the hint
 * shown, the look on screen (older servers ignore it), and, over a game,
 * the game. */
export type Attempt = {
  requestId: string;
  response: string;
  hintViewed?: boolean;
  help?: ("hint" | "lesson" | "video" | "example")[];
  look?: ShownLook;
  context?: GameContext;
};
export function attemptFor(
  problem: HintedProblem,
  answer: {
    response: string;
    hint: string;
    look: ShownLook | null;
    context?: GameContext;
  },
): Attempt {
  const help = nativeRuntime ? [] : helpUsedBefore(problem.id);
  return {
    requestId: crypto.randomUUID(),
    response: answer.response,
    ...(problem.hintSupport && answer.hint ? { hintViewed: true } : {}),
    ...(help.length ? { help } : {}),
    ...(answer.look ? { look: answer.look } : {}),
    ...(answer.context ? { context: answer.context } : {}),
  };
}

/** Sends an answer, once (a retry sends the same request id). Once it is
 * recorded the problem is no longer open, and help opened later is about
 * the result. */
export async function sendAttempt(
  api: LearningApi,
  learnerId: string,
  problemId: string,
  attempt: Attempt,
) {
  const outcome = await api<Outcome>(`/learners/${learnerId}/attempts`, {
    problemId,
    ...attempt,
  });
  rememberOpenProblem(learnerId, null);
  forgetHelp(problemId);
  return outcome;
}

/** Skip: a neutral pass that shows the worked answer. It records no
 * attempt, and the problem is no longer open. */
export async function sendSkip(
  api: LearningApi,
  learnerId: string,
  problemId: string,
) {
  const outcome = await api<Outcome>(`/learners/${learnerId}/skips`, {
    problemId,
  });
  rememberOpenProblem(learnerId, null);
  return outcome;
}

/** A hint as practice shows it: the words, and its cue for this problem's
 * scene. */
export type ShownHint = {
  hint: string;
  cue: { problemId: string; steps: Step[] } | null;
};
const shownHint = (
  problemId: string,
  data: { hint: string; cue?: Step[] },
): ShownHint => ({
  hint: data.hint,
  cue: data.cue ? { problemId, steps: data.cue } : null,
});
/** The hint the problem's batch carried: shown in the same frame as the
 * press, with no wait. */
export const carriedHint = (problem: HintedProblem): ShownHint | null =>
  problem.hintSupport ? shownHint(problem.id, problem.hintSupport) : null;
/** The hint asked for, where the batch carried none. */
export async function requestHint(
  api: LearningApi,
  learnerId: string,
  problemId: string,
): Promise<ShownHint> {
  return shownHint(
    problemId,
    await api<{ hint: string; cue?: Step[] }>(`/learners/${learnerId}/hints`, {
      problemId,
    }),
  );
}

/** The problem's own lesson, with its film where this client plays one. */
export async function problemLesson(
  api: LearningApi,
  learnerId: string,
  problemId: string,
) {
  return (
    await api<{ lesson: ProblemLessonView }>(
      `/learners/${learnerId}/lesson-support?film=${FILM_CAPABILITY}`,
      { problemId },
    )
  ).lesson;
}

/** "Report a problem": sent, or already reported. */
export async function reportProblem(
  api: LearningApi,
  learnerId: string,
  body: unknown,
): Promise<"sent" | "already"> {
  try {
    await api(`/learners/${learnerId}/problem-flags`, body);
    return "sent";
  } catch (failure) {
    if (failure instanceof HttpError && failure.message === ALREADY_REPORTED)
      return "already";
    throw failure;
  }
}

/** Asking the AI about an answer, and reporting what it said. */
export const explainActions = (
  api: LearningApi,
  learnerId: string,
  problemId: string,
): ExplainActions => ({
  ask: (ask, read) =>
    api<ExplainAnswer>(
      `/learners/${learnerId}/explain`,
      { problemId, ask },
      read,
    ),
  report: (report) => api(`/learners/${learnerId}/explain-reports`, report),
});
