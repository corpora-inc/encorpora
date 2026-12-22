import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import { questionsFor } from "../../ai/explain/request.js";
import { finishSetup } from "../../account/first-run.js";
import { startPlace } from "../../account/starter.js";
import { areaOf } from "../../curriculum/areas.js";
import { skills } from "../../curriculum/catalog.js";
import { FamilyRepository } from "../../family/repository.js";
import { reportFrontier } from "../../learning/frontier-report.js";
import {
  visitPolicy,
  type PracticePolicy,
} from "../../learning/practice-policy.js";
import {
  visitStarts,
  VISIT_ANSWERS,
  type VisitStart,
} from "../../learning/visit-start.js";
import {
  figureCapabilities,
  responseCapabilities,
} from "../../math/contracts.js";
import type { Authenticator } from "../auth.js";
import {
  attemptSchema,
  lessonSupport,
  recordAttempt,
  serveBatch,
} from "../practice-serve.js";
import { fixedWindow } from "../rate-limits.js";
import {
  ApiError,
  type Outcome,
  type Repository,
  type SavedProblem,
} from "../repository.js";
import {
  digestOf,
  isVisitNonce,
  newVisitNonce,
  seal,
  signEntry,
  unseal,
  verifyEntries,
  visitExpired,
  type VisitKeys,
} from "./seal.js";
import { VisitTransaction } from "./transaction.js";

/*
 * Answering before an account (docs/parent-signup.md, "Answering before an
 * account"). A visitor answers the first session a new learner answers: the
 * same planner, grader, hints, lessons and level (server/practice-serve.ts),
 * over their own answers, which their browser holds and sends back signed.
 * These routes write nothing: no account, no learner, no row of any kind,
 * until the visitor makes an account and keeps the visit (`/start/keep`).
 *
 * Their cost is bounded by address, never by anything a visitor presents:
 * a classroom behind one address finishes its visits, a script doesn't
 * farm problems, and every pod has a ceiling. Films, workbooks and the rest
 * of an account's practice stay behind the account.
 */

/** Visit requests from one address in ten minutes: about fifty whole
 * visits (each is about eighteen requests), a classroom starting at once. */
export const VISIT_ADDRESS_LIMIT = 900;
const ADDRESS_WINDOW_MS = 10 * 60_000;
/** Visit requests to one pod in a minute, from everyone. */
export const VISIT_POD_LIMIT = 1500;
const POD_WINDOW_MS = 60_000;

/** The browser's copy of a visit's answers, as sent between answers. */
const sentEntry = z.strictObject({
  digest: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  record: z.string().min(2).max(24_000),
  mac: z.string().min(1).max(200),
});
/** The same, with each problem, as sent to keep the visit. */
const keptEntry = z.strictObject({
  problem: z.string().min(1).max(400_000),
  record: z.string().min(2).max(24_000),
  mac: z.string().min(1).max(200),
});
const visitSchema = z.strictObject({
  start: z.enum(visitStarts),
  nonce: z.string().max(64),
  entries: z.array(sentEntry).max(VISIT_ANSWERS),
});
const sealedProblem = z.string().min(1).max(400_000);
/** The problem planned after a visit's last answer, sealed at its place
 * there: the result names its skill, and the kept learner's practice opens
 * on it. */
const nextProblem = sealedProblem.optional();
const capabilities = {
  responseCapabilities: z
    .array(z.enum(responseCapabilities))
    .max(responseCapabilities.length)
    .default([]),
  figureCapabilities: z
    .array(z.enum(figureCapabilities))
    .max(figureCapabilities.length)
    .default([]),
};
/** An outcome as signed: what the grader recorded, never more. */
const recordSchema = z
  .object({
    id: z.string().min(1).max(100),
    problemId: z.string().min(1).max(160),
    requestId: z.string().uuid(),
    skillId: z.string().min(1).max(200),
    templateId: z.string().min(1).max(200),
    correct: z.boolean(),
    assisted: z.boolean(),
    createdAt: z.string().min(1).max(40),
  })
  .passthrough();

export type VisitRouteOptions = {
  /** The limits, for tests: per address in ten minutes, per pod a minute. */
  limits?: { address: number; pod: number };
  /** Null: no secret to derive the keys from; visits are unavailable. */
  keys: VisitKeys | null;
  repository: Repository;
  pool: Pool;
  authenticate: Authenticator;
  practicePolicy?: PracticePolicy;
  development?: boolean;
  /** A new account here has AI help, so an answer names what signing in
   * would let them ask (docs/ai-help.md, "Before an account"). */
  aiHelp?: boolean;
};

export async function registerVisitRoutes(
  app: FastifyInstance,
  options: VisitRouteOptions,
) {
  const families = new FamilyRepository(options.pool, options.development);
  const addresses = fixedWindow(ADDRESS_WINDOW_MS);
  const pod = fixedWindow(POD_WINDOW_MS);
  /** The visit routes' own limits, by the request's address alone: a
   * header a script makes up never buys another window. */
  const limited = (request: FastifyRequest, reply: FastifyReply) => {
    if (
      addresses.consume(
        request.ip,
        options.limits?.address ?? VISIT_ADDRESS_LIMIT,
      ) &&
      pod.consume("pod", options.limits?.pod ?? VISIT_POD_LIMIT)
    )
      return false;
    request.log.warn("visit limit reached");
    void reply.code(429).send({ error: "visit_busy" });
    return true;
  };
  const available = () => {
    if (!options.keys) throw new ApiError(503, "visit_unavailable");
    return options.keys;
  };
  /** A visit's answers so far, checked: signed here, in this visit, in
   * order, and not past their days. */
  function checked(keys: VisitKeys, visit: z.infer<typeof visitSchema>) {
    if (!isVisitNonce(visit.nonce)) throw new ApiError(400, "visit_invalid");
    if (visitExpired(visit.nonce)) throw new ApiError(410, "visit_expired");
    if (!verifyEntries(keys, visit, visit.entries))
      throw new ApiError(400, "visit_invalid");
    return visit.entries.map((entry) => outcomeOf(entry.record));
  }
  const routeOptions = (bodyLimit: number) => ({ bodyLimit });

  /** Whether a visitor can answer before an account here. */
  app.get("/api/v1/visit", async () => {
    available();
    return { available: true, answers: VISIT_ANSWERS };
  });

  /** The visit's next problem: the first (a new visit) or the one after
   * its answers so far. */
  app.post(
    "/api/v1/visit/batch",
    routeOptions(96 * 1024),
    async (request, reply) => {
      const keys = available();
      if (limited(request, reply)) return reply;
      const input = z
        .strictObject({
          start: z.enum(visitStarts),
          nonce: z.string().max(64).optional(),
          entries: z.array(sentEntry).max(VISIT_ANSWERS).default([]),
          ...capabilities,
        })
        .parse(request.body ?? {});
      const visit = {
        start: input.start,
        nonce: input.nonce ?? newVisitNonce(),
        entries: input.entries,
      };
      if (!input.nonce && input.entries.length)
        throw new ApiError(400, "visit_invalid");
      const outcomes = checked(keys, visit);
      if (outcomes.length >= VISIT_ANSWERS)
        throw new ApiError(409, "visit_complete");
      const tx = new VisitTransaction(visit.start, outcomes);
      const batch = await serveBatch(
        tx,
        visit.nonce,
        {
          count: 1,
          responseCapabilities: input.responseCapabilities,
          figureCapabilities: input.figureCapabilities,
        },
        { practicePolicy: visitPolicy(visit.start, options.practicePolicy) },
      ).catch(visitEnded);
      const served = tx.served[0];
      if (!served) throw new ApiError(500, "No problem was served");
      return {
        ...batch,
        visit: {
          nonce: visit.nonce,
          index: outcomes.length,
          problem: seal(
            keys,
            { nonce: visit.nonce, start: visit.start, index: outcomes.length },
            served,
          ),
        },
      };
    },
  );

  /** An answer to the visit's open problem: graded as a learner's is, and
   * signed into the visit. */
  app.post(
    "/api/v1/visit/attempt",
    routeOptions(512 * 1024),
    async (request, reply) => {
      const keys = available();
      if (limited(request, reply)) return reply;
      const input = z
        .strictObject({
          visit: visitSchema,
          problem: sealedProblem,
          attempt: attemptSchema,
        })
        .parse(request.body);
      const { visit } = input;
      const outcomes = checked(keys, visit);
      const index = outcomes.length;
      const place = { nonce: visit.nonce, start: visit.start, index };
      const problem = unseal<SavedProblem>(keys, place, input.problem);
      if (!problem || problem.public.id !== input.attempt.problemId)
        throw new ApiError(400, "visit_invalid");
      const tx = new VisitTransaction(visit.start, outcomes, problem);
      const outcome = await recordAttempt(tx, input.attempt, {}).catch(
        visitEnded,
      );
      const recorded = tx.recorded;
      const explain = options.aiHelp && {
        explain: questionsFor({
          response: outcome.response,
          correct: outcome.correct,
        }),
      };
      // A retry of an answer already in the visit: the same outcome, and
      // nothing new to sign.
      if (!recorded)
        return { outcome, ...explain, entry: null, answered: index };
      const answered = await tx.problem(problem.public.id);
      const sealed = seal(keys, place, answered ?? problem);
      const record = JSON.stringify(recorded);
      const digest = digestOf(sealed);
      const after = new VisitTransaction(visit.start, [...outcomes, recorded]);
      return {
        outcome,
        ...explain,
        entry: {
          problem: sealed,
          digest,
          record,
          mac: signEntry(
            keys,
            visit,
            index,
            digest,
            record,
            visit.entries.at(-1)?.mac ?? "",
          ),
        },
        answered: index + 1,
        // As `/learners/<id>/progress?skill=` answers, for the feedback.
        progress: {
          asOf: new Date().toISOString(),
          skills: await after.progress([recorded.skillId]),
        },
      };
    },
  );

  /** The open problem's own lesson, written: films stay behind an account. */
  app.post(
    "/api/v1/visit/lesson",
    routeOptions(512 * 1024),
    async (request, reply) => {
      const keys = available();
      if (limited(request, reply)) return reply;
      const input = z
        .strictObject({
          start: z.enum(visitStarts),
          nonce: z.string().max(64),
          index: z
            .number()
            .int()
            .min(0)
            .max(VISIT_ANSWERS - 1),
          problem: sealedProblem,
        })
        .parse(request.body);
      if (!isVisitNonce(input.nonce)) throw new ApiError(400, "visit_invalid");
      if (visitExpired(input.nonce)) throw new ApiError(410, "visit_expired");
      const place = {
        nonce: input.nonce,
        start: input.start,
        index: input.index,
      };
      const problem = unseal<SavedProblem>(keys, place, input.problem);
      if (!problem) throw new ApiError(400, "visit_invalid");
      const tx = new VisitTransaction(input.start, [], problem);
      const { lesson } = await lessonSupport(tx, problem.public.id, undefined);
      // Read before answering, the lesson is help the answer counts: the
      // problem comes back sealed with that noted.
      return {
        lesson,
        problem: seal(keys, place, tx.served.at(-1) ?? problem),
      };
    },
  );

  /** The visit's result: the level by area as a learner's first result
   * reads it, and what comes next: the problem planned when the result was
   * first read, sent back, or one planned now. */
  app.post(
    "/api/v1/visit/result",
    routeOptions(512 * 1024),
    async (request, reply) => {
      const keys = available();
      if (limited(request, reply)) return reply;
      const { next, responseCapabilities, figureCapabilities, ...visit } =
        visitSchema
          .extend({ next: nextProblem, ...capabilities })
          .parse(request.body);
      const outcomes = checked(keys, visit);
      return visitResult(
        keys,
        visit,
        outcomes,
        { next, responseCapabilities, figureCapabilities },
        options,
      );
    },
  );

  /**
   * Keeps a visit: the new account's learner, made from "Who answered
   * these?" as "What brings you to AMP?" would make it (the account's own
   * practice, or the family's first child), starts with the visit's answers.
   * Only an account with no learner yet keeps one; a retry returns the
   * learner it made.
   */
  app.post(
    "/api/v1/start/keep",
    {
      bodyLimit: 4 * 1024 * 1024,
      config: { rateLimit: { max: 30, timeWindow: "1 hour" } },
    },
    async (request) => {
      const account = await options.authenticate(request);
      if (!account) throw new ApiError(401, "Sign in to continue");
      const keys = available();
      const input = z
        .strictObject({
          who: z.discriminatedUnion("as", [
            z.strictObject({
              as: z.literal("myself"),
              timezone: z.string().min(1).max(100),
              birthYear: z.number().int().min(1900).max(2100),
            }),
            z.strictObject({
              as: z.literal("parent"),
              birthYear: z.number().int().min(1900).max(2100),
              name: z.string().max(60).optional(),
            }),
          ]),
          visit: z.strictObject({
            start: z.enum(visitStarts),
            nonce: z.string().max(64),
            entries: z.array(keptEntry).min(1).max(VISIT_ANSWERS),
            next: nextProblem,
          }),
        })
        .parse(request.body);
      const { visit, who } = input;
      const sent = visit.entries.map((entry) => ({
        digest: digestOf(entry.problem),
        record: entry.record,
        mac: entry.mac,
      }));
      const outcomes = checked(keys, { ...visit, entries: sent });
      const problems = visit.entries.map((entry, index) => {
        const problem = unseal<SavedProblem>(
          keys,
          { nonce: visit.nonce, start: visit.start, index },
          entry.problem,
        );
        if (!problem || problem.public.id !== outcomes[index]!.problemId)
          throw new ApiError(400, "visit_invalid");
        return problem;
      });
      const next = openedNext(keys, visit, outcomes.length, visit.next);
      // The visit's name never leaves this request; its hash names it.
      const digest = digestOf(`amp-visit\n${visit.nonce}`);
      const made = await options.pool.query<{
        id: string;
        account_id: string;
        deleted: boolean;
      }>(
        "SELECT id,account_id,deleted_at IS NOT NULL AS deleted FROM amp_learners WHERE visit_digest=$1",
        [digest],
      );
      // One visit makes one learner: another account's, or one deleted
      // since, keeps it.
      if (
        made.rows[0] &&
        (made.rows[0].account_id !== account || made.rows[0].deleted)
      )
        throw new ApiError(409, "visit_not_kept");
      let learnerId: string | undefined = made.rows[0]?.id;
      let home: string | undefined;
      if (!learnerId) {
        const live = await options.pool.query(
          "SELECT 1 FROM amp_learners WHERE account_id=$1 AND deleted_at IS NULL AND NOT simulation LIMIT 1",
          [account],
        );
        if (live.rowCount) throw new ApiError(409, "visit_not_kept");
        const started = await startPlace(
          families,
          account,
          who.as === "myself"
            ? { as: "myself", timezone: who.timezone, birthYear: who.birthYear }
            : {
                as: "parent",
                children: [
                  {
                    birthYear: who.birthYear,
                    ...(who.name?.trim() ? { name: who.name.trim() } : {}),
                  },
                ],
              },
        );
        learnerId = started.learnerId;
        home = started.home;
        if (!learnerId) throw new ApiError(409, "visit_not_kept");
        // "Who answered these?" is this path's first run, answered.
        if (who.as === "parent")
          await finishSetup(options.pool, account, "parent");
      }
      if (!learnerId) throw new ApiError(409, "visit_not_kept");
      const kept = learnerId;
      const adopted = await options.repository.transaction(
        account,
        kept,
        async (tx) => {
          if (!tx.adoptVisit) throw new ApiError(503, "visit_unavailable");
          return tx.adoptVisit({
            start: visit.start,
            digest,
            problems,
            outcomes,
            next,
          });
        },
      );
      if (adopted === "refused") throw new ApiError(409, "visit_not_kept");
      return {
        learnerId: kept,
        home: home ?? null,
        answered: outcomes.length,
        /** The problem practice opens on: the one the result named. */
        next: next?.public.id ?? null,
      };
    },
  );
}

/** The problem planned after `answered` answers, opened; null when none was
 * sent, or when it no longer opens here (a retired key): one is planned
 * then, as for any learner. */
function openedNext(
  keys: VisitKeys,
  visit: { start: VisitStart; nonce: string },
  answered: number,
  sealed: string | undefined,
) {
  if (!sealed) return null;
  const place = { nonce: visit.nonce, start: visit.start, index: answered };
  const problem = unseal<SavedProblem>(keys, place, sealed);
  if (!problem) console.warn("A visit's next problem didn't open here");
  return problem;
}

/** A visit's level and what comes next, as its result shows them. The next
 * problem is planned once: it goes back sealed, the browser returns it with
 * each later read and when the visit is kept, and practice opens on it, so
 * what the result named is what the learner gets. */
async function visitResult(
  keys: VisitKeys,
  visit: { start: VisitStart; nonce: string },
  outcomes: readonly Outcome[],
  ask: {
    next: string | undefined;
    responseCapabilities: (typeof responseCapabilities)[number][];
    figureCapabilities: (typeof figureCapabilities)[number][];
  },
  options: Pick<VisitRouteOptions, "practicePolicy">,
) {
  const { start, nonce } = visit;
  const tx = new VisitTransaction(start, outcomes);
  const frontier = reportFrontier(await tx.frontier());
  let next = openedNext(keys, visit, outcomes.length, ask.next);
  let sealed = next ? ask.next! : null;
  if (!next) {
    const plan = new VisitTransaction(start, outcomes, null, { preview: true });
    await serveBatch(
      plan,
      nonce,
      {
        count: 1,
        responseCapabilities: ask.responseCapabilities,
        figureCapabilities: ask.figureCapabilities,
      },
      { practicePolicy: visitPolicy(start, options.practicePolicy) },
    ).catch((error: unknown) => {
      console.warn("A visit's next problem wasn't planned", error);
    });
    next = plan.served[0] ?? null;
    if (next)
      sealed = seal(keys, { nonce, start, index: outcomes.length }, next);
  }
  const upNext = skills.find((skill) => skill.id === next?.public.skillId);
  return {
    frontier,
    /** The planned problem, for this browser to send back. */
    next: sealed,
    upNext: upNext?.title ?? null,
    /** The area the next problem is in, so the result shows it there. */
    upNextArea: upNext ? areaOf(upNext) : null,
    /** Each answer's skill and area, in order, and whether it was right:
     * what the result shows of the answers themselves, never a grade. */
    answers: outcomes.map((outcome) => {
      const skill = skills.find((entry) => entry.id === outcome.skillId);
      return {
        skill: skill?.title ?? null,
        area: skill ? areaOf(skill) : null,
        correct: outcome.correct,
      };
    }),
    answered: outcomes.length,
  };
}

/** A visit past its answers: its result is next, not another problem. */
function visitEnded(error: unknown): never {
  if (
    error instanceof ApiError &&
    error.statusCode === 402 &&
    error.message === "trial-complete"
  )
    throw new ApiError(409, "visit_complete");
  throw error;
}

/** An answer as signed, read back. */
function outcomeOf(record: string): Outcome {
  try {
    return recordSchema.parse(JSON.parse(record)) as unknown as Outcome;
  } catch {
    throw new ApiError(400, "visit_invalid");
  }
}
