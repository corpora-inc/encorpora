import { z } from "zod";
import type { ProblemLessonView } from "../../../content/problem-lessons";
import type { Lesson } from "../../../content/lessons";
import {
  figureCapabilities,
  type ProblemHint,
  type PublicProblem,
} from "../../../math/contracts";
import type { ProgressSnapshot } from "../../../server/progress";
import type { Outcome } from "../../../server/repository";
import type { VisitStart } from "../../../learning/visit-start";
import { areaIds, type AreaId } from "../../../curriculum/areas";
import { request } from "../../lib/api";
import { AppError } from "../../lib/AppError";
import {
  clientResponseCapabilities,
  withFieldFallback,
} from "../../lib/batch-capability-fallback";
import { withProblemHints, type HintedProblem } from "../../lib/problem-hints";
import { withMoneyArt } from "../../scene/money-art";
import { frontierSchema } from "../pathways/model";
import type { HeldVisit, VisitEntry } from "./visit-store";

/* The visit's requests (server/visit/routes.ts). None carries a credential:
   the browser sends the answers it holds, signed, and the server checks them. */

/** The answers so far as each request sends them: the problems' digests,
   never the problems themselves. */
export const sentVisit = (
  visit: Pick<HeldVisit, "start" | "nonce" | "entries">,
) => ({
  start: visit.start,
  nonce: visit.nonce,
  entries: visit.entries.map(({ digest, record, mac }) => ({
    digest,
    record,
    mac,
  })),
});

const anything = z.custom<unknown>(() => true);
const servedSchema = z
  .object({
    problems: z.array(anything).min(1),
    lesson: anything.optional(),
    hints: z.record(z.string(), anything).optional(),
    visit: z.object({
      nonce: z.string(),
      index: z.number().int().min(0),
      problem: z.string(),
    }),
  })
  .passthrough();
export type Served = {
  problem: HintedProblem;
  lesson: Lesson | null;
  nonce: string;
  index: number;
  sealed: string;
};

/** The visit's next problem: its first when it has no name yet. */
export async function nextProblem(visit: {
  start: VisitStart;
  nonce?: string;
  entries: VisitEntry[];
}): Promise<{ served: Served; raw: unknown }> {
  const served = await request("/visit/batch", servedSchema, {
    body: {
      start: visit.start,
      ...(visit.nonce ? { nonce: visit.nonce } : {}),
      entries: sentVisit({ ...visit, nonce: visit.nonce ?? "" }).entries,
      responseCapabilities: [...clientResponseCapabilities],
      figureCapabilities: [...figureCapabilities],
    },
  });
  // As served, for this browser to show again after a reload.
  return { served: await readServed(served), raw: served };
}

/** A batch as served (or as stored for a reload), ready to show. */
export async function readServed(served: unknown): Promise<Served> {
  const batch = servedSchema.parse(served);
  const hinted = withProblemHints({
    problems: batch.problems as PublicProblem[],
    hints: batch.hints as Record<string, ProblemHint> | undefined,
  });
  const problem = await withMoneyArt(hinted.problems[0]!);
  return {
    problem,
    lesson: (batch.lesson as Lesson | null | undefined) ?? null,
    nonce: batch.visit.nonce,
    index: batch.visit.index,
    sealed: batch.visit.problem,
  };
}

const answeredSchema = z.object({
  outcome: anything,
  /** What signing in would let them ask; absent where there is no AI help. */
  explain: z.array(anything).optional(),
  entry: z
    .object({
      problem: z.string(),
      digest: z.string(),
      record: z.string(),
      mac: z.string(),
    })
    .nullable(),
  answered: z.number().int().min(0),
  progress: anything.optional(),
});

/** Grades an answer to the open problem and signs it into the visit. */
export async function answer(
  visit: HeldVisit,
  sealed: string,
  attempt: {
    problemId: string;
    requestId: string;
    response: string;
    hintViewed?: true;
    help?: string[];
  },
) {
  const answered = await request("/visit/attempt", answeredSchema, {
    body: { visit: sentVisit(visit), problem: sealed, attempt },
  });
  return {
    outcome: {
      ...(answered.outcome as Outcome),
      explain: answered.explain as Outcome["explain"],
    },
    entry: answered.entry,
    answered: answered.answered,
    progress: answered.progress as ProgressSnapshot | undefined,
  };
}

/** The open problem's written lesson; reading it before answering counts as
 * help, so the problem comes back sealed with that noted. */
export async function lessonFor(
  visit: HeldVisit,
  index: number,
  sealed: string,
) {
  const read = await request(
    "/visit/lesson",
    z.object({ lesson: anything, problem: z.string() }),
    {
      body: {
        start: visit.start,
        nonce: visit.nonce,
        index,
        problem: sealed,
      },
    },
  );
  return { lesson: read.lesson as ProblemLessonView, sealed: read.problem };
}

const area = z.enum(areaIds as [AreaId, ...AreaId[]]);
const resultSchema = z.object({
  frontier: frontierSchema,
  /** The problem it names, sealed, to send back (`HeldVisit.next`). */
  next: z.string().nullable().default(null),
  upNext: z.string().nullable(),
  // A server from before these were sent has neither: the result then
  // shows the levels and what comes next without them.
  upNextArea: area.nullable().default(null),
  answers: z
    .array(
      z.object({
        skill: z.string().nullable(),
        area: area.nullable(),
        correct: z.boolean(),
      }),
    )
    .default([]),
  answered: z.number().int().min(0),
});
export type VisitResultData = z.infer<typeof resultSchema>;

/** The visit's level by area and what comes next: the problem this browser
 * already holds for it, else one planned now that it can draw. */
export function visitResult(visit: HeldVisit) {
  const send = (added: object) =>
    request("/visit/result", resultSchema, {
      body: { ...sentVisit(visit), ...added },
    });
  return withFieldFallback(
    () =>
      send({
        ...(visit.next ? { next: visit.next } : {}),
        responseCapabilities: [...clientResponseCapabilities],
        figureCapabilities: [...figureCapabilities],
      }),
    [],
    () => send({}),
  );
}

/** Why a visit can't go on here, if that is what failed: no visits on this
 * server ("unavailable"), too many from this address ("busy"), all its
 * answers given ("complete": its result is next), or the visit's own
 * answers no longer stand ("ended": too old, or changed). */
export function visitRefusal(
  error: unknown,
): "unavailable" | "busy" | "complete" | "ended" | null {
  if (!(error instanceof AppError)) return null;
  if (error.code === "visit_unavailable" || error.status === 503)
    return "unavailable";
  if (error.code === "visit_busy" || error.status === 429) return "busy";
  if (error.code === "visit_complete") return "complete";
  if (error.code === "visit_expired" || error.code === "visit_invalid")
    return "ended";
  return null;
}
