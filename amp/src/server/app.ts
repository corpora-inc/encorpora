import { optionalChildName } from "../learning/nickname.js";
import { lessonFilmFor } from "../content/lesson-films";
import { reportFrontier } from "../learning/frontier-report";
import { CHECKPOINTS, type Checkpoint } from "../learning/checkpoints";
import { practiceChangeSchema } from "../learning/practice-settings";
import { changePractice, practiceState } from "./practice-settings";
import { explainAskSchema, explainReportSchema } from "../ai/explain/contracts";
import type { ExplainService } from "../ai/explain/service";
import {
  assertPracticePolicy,
  type PracticePolicy,
} from "../learning/practice-policy.js";
import fp from "fastify-plugin";
import { registerBookRoutes } from "../books/routes.js";
import { registerRewardRoutes } from "../rewards/routes.js";
import type { Pool } from "pg";
import { publicShelf, registerPublicArcade } from "../public-arcade/routes.js";
import { registerGameFiles } from "../rewards/game-files.js";
import type { Shelf } from "../rewards/shelf.js";
import {
  registerGameProblemRoute,
  type GameProblemGate,
} from "../rewards/game-problems.js";
import {
  printableSkills,
  registerWorkbookRoutes,
  trialWorkbooks,
} from "../workbook/routes.js";
import type { WorkbookRenderer } from "../workbook/pdf.js";
import { readFile } from "node:fs/promises";
import Fastify, { type FastifyInstance } from "fastify";
import { registerRateLimits } from "./rate-limits";
import { z, ZodError } from "zod";
import { createHash } from "node:crypto";
import { templates } from "../math/engine";
import { skills } from "../curriculum/catalog";
import { areaOf } from "../curriculum/areas";
import { auditCurriculum } from "../curriculum/audit";
import {
  ApiError,
  type LearnerTransaction,
  type Outcome,
  type Repository,
} from "./repository";
import { HEARTBEAT_BODY_LIMIT } from "../schools/evidence.js";
import type { Authenticator } from "./auth";
import { skillDifficulty } from "./mixed-practice";
import { SKIP_USES_FREE_PROBLEM } from "../learning/skip";
import { isTrialAccount, trialLimits } from "./trials";
import { isSchoolAccount, studentBearer } from "../schools/principal.js";
import { investigationsFor } from "../curriculum/course-investigations";
import { hasProblemLesson, problemLesson } from "../content/problem-lessons";
import { lessons } from "../content/lessons";
import { publicationFile, unpublishedLessonIds } from "./publications";
import { startingBands } from "../learning/starting-point";
import { buildInfo } from "./build-info";
import { brand } from "../brand";
import {
  FLAG_RATE_LIMIT,
  noteAllowed,
  problemFlagSchema,
} from "../feedback/problem-flags";
import { filmFlagSchema } from "../feedback/film-flags";
import {
  recordFilmFlag,
  type FilmReporter,
} from "../feedback/record-film-flag";
import { recordProblemFlag } from "../feedback/record";
import {
  publicJson,
  sendPublicJson,
  type PublicJson,
} from "./public-content-cache";
import { answerStream } from "./answer-stream.js";
import { logSlowRequests } from "./slow-requests.js";
import {
  attemptSchema,
  batchInputSchema,
  hintSupport,
  lessonSupport,
  recordAttempt,
  serveBatch,
  withGlossary,
} from "./practice-serve";
const idSchema = z.string().uuid();
const paramsSchema = z.object({ learnerId: idSchema });
const birthYearSchema = z.number().int().min(1900).max(2100);
/** Strips one-time secrets (password-reset and verification tokens, OAuth
 * codes) from a URL before it is logged. */
export function redactUrl(url: string) {
  const parsed = new URL(url, "http://local");
  const path = parsed.pathname.replace(
    /^((?:\/api\/(?:auth\/reset-password|v1\/parent-followup\/unsubscribe|v1\/school\/buyer)|\/schools\/continue)\/)[^/]+/,
    "$1[redacted]",
  );
  for (const key of [
    "token",
    "code",
    "state",
    "callbackURL",
    "gclid",
    "gbraid",
    "wbraid",
    "fbclid",
    "oppref",
    "fbc",
    "fbp",
  ])
    if (parsed.searchParams.has(key))
      parsed.searchParams.set(key, "[redacted]");
  return path + (parsed.search ? decodeURIComponent(parsed.search) : "");
}

export { GLOBAL_RATE_LIMIT } from "./rate-limits";
type AppOptions = {
  /** Trusted service configuration, never accepted from a practice request. */
  practicePolicy?: PracticePolicy;
  repository: Repository;
  authenticate: Authenticator;
  development?: boolean;
  logger?: boolean;
  bookPublicationDirectory?: string;
  /** Load-balancer addresses (CIDRs) whose X-Forwarded-For is believed, so
   * rate limits apply per visitor rather than per proxy. Empty: none. */
  trustedProxies?: readonly string[];
  /** Renders workbook PDFs (src/workbook/pdf.ts); null: none configured. */
  workbookRenderer?: WorkbookRenderer | null;
  /** AI explanations after an answer (docs/ai-help.md); absent: off. */
  explain?: ExplainService;
  /** Public https origin, for links printed on paper (workbook QR codes). */
  publicUrl?: string;
  /** The arcade (docs/rewards.md, "Games"), where rewards are offered: its
   * shelf, read at start, if one is configured, and the origins AMP is
   * served at, which a game's policy names. Absent (rewards offered
   * nowhere): no arcade route exists. No shelf: the arcade's shelf is
   * empty, and no game's file is served. */
  arcade?: { shelf?: Shelf; origins: readonly string[] };
  /** The games anyone may play on the web with no account
   * (docs/public-arcade.md): the shelf, whether an account made now earns
   * play (rewards offered to every family, and on to start), and where its counts are kept.
   * Absent: no such route exists. Where rewards are offered nowhere, only
   * the public games' files are served. */
  publicArcade?: {
    shelf: Shelf;
    origins: readonly string[];
    earns: boolean;
    pool?: Pool;
  };
  /** Whether a game may ask for a problem now (rewards/game-problems.ts);
   * absent: no game may. */
  gameProblems?: GameProblemGate;
};
export function buildApp(options: AppOptions) {
  if (options.practicePolicy) assertPracticePolicy(options.practicePolicy);
  if (options.development && process.env.NODE_ENV === "production")
    throw new Error("Development mode is forbidden in production");
  const app = Fastify({
    logger: options.logger
      ? {
          serializers: {
            req: (request) => ({
              method: request.method,
              url: redactUrl(request.url),
              remoteAddress: request.ip,
            }),
          },
        }
      : false,
    bodyLimit: 32 * 1024,
    // Router errors occur before hooks; mark them private too.
    frameworkErrors: (error, _request, reply) => {
      const status = error.statusCode ?? 500;
      const body = JSON.stringify({
        error: status < 500 ? "Bad Request" : "Internal Server Error",
        code: error.code,
        message:
          status < 500 ? error.message : "Unable to complete the request",
        statusCode: status,
      });
      reply.raw.writeHead(status, {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      reply.raw.end(body);
    },
    trustProxy: options.trustedProxies?.length
      ? [...options.trustedProxies]
      : false,
  });
  // Apply this before the rate limiter so even an early 429 cannot be cached.
  // Only the two successful public-content routes override it.
  logSlowRequests(app);
  app.addHook("onRequest", async (_request, reply) => {
    reply.header("Cache-Control", "no-store");
    reply.header("X-Content-Type-Options", "nosniff");
  });
  app.addHook("onSend", async (_request, reply, payload) => {
    if (reply.statusCode >= 400) {
      reply.header("Cache-Control", "no-store");
      reply.removeHeader("ETag");
      reply.removeHeader("Content-Encoding");
      reply.removeHeader("Vary");
    }
    return payload;
  });
  registerRateLimits(app);
  // Routes load after the limiter so its per-route hook sees every route;
  // fastify-plugin keeps hooks and the error handler on the root instance.
  app.register(fp(async (app) => routes(app, options)));
  return app;
}

function routes(app: FastifyInstance, options: AppOptions) {
  // Fastify's default 404 logs the raw URL; this one logs it redacted.
  app.setNotFoundHandler((request, reply) => {
    request.log.info(
      `Route ${request.method}:${redactUrl(request.url)} not found`,
    );
    return reply.code(404).send({ error: "Not found" });
  });
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError)
      return reply.code(400).send({
        error: "Invalid request",
        details: error.issues.map((i) => ({
          path: i.path,
          message: i.message,
        })),
      });
    if (error instanceof ApiError)
      return reply.code(error.statusCode).send({ error: error.message });
    if (
      error instanceof Error &&
      "statusCode" in error &&
      typeof error.statusCode === "number" &&
      error.statusCode < 500
    )
      return reply.code(error.statusCode).send({ error: error.message });
    app.log.error(error);
    return reply
      .code(500)
      .send({ error: "Unable to complete the request. Please try again." });
  });
  // Free practice requires a parent session plus the device trial capability. Family, billing,
  // consent and export routes are registered with the parent authenticator
  // alone, so a trial token can never reach them.
  /** The one learner each student request may reach. */
  const boundLearners = new WeakMap<object, string>();
  async function learningAccount(request: Parameters<Authenticator>[0]) {
    const student = studentBearer(request);
    if (student) {
      const session = await options.repository.studentAccount?.(student);
      if (!session) throw new ApiError(401, "Sign in to continue");
      // A student session reaches its own learner and no other. A family
      // student acts as the parent who owns their learner, so their siblings
      // share that owner: this is what keeps them apart, for every route.
      for (const learnerId of requestLearnerIds(request))
        if (learnerId !== session.learnerId)
          throw new ApiError(404, "Learner not found");
      boundLearners.set(request, session.learnerId);
      return session.accountId;
    }
    const trial = request.headers.authorization?.match(
      /^Trial ([A-Za-z0-9_-]{20,100})$/,
    )?.[1];
    if (!trial) {
      const account = await options.authenticate(request);
      // A family's second parent reads its children's progress as their
      // account holder would; every decision about them is the holder's.
      const learnerId = (request as { params?: { learnerId?: unknown } }).params
        ?.learnerId;
      if (
        typeof learnerId !== "string" ||
        !options.repository.secondParentOwner
      )
        return account;
      const holder = await options.repository.secondParentOwner(
        account,
        learnerId,
      );
      if (!holder) return account;
      if (
        request.method === "GET" &&
        SECOND_PARENT_READS.has(request.routeOptions.url ?? "")
      )
        return holder;
      throw new ApiError(403, "The family’s account holder manages this.");
    }
    const owner = !options.development
      ? await options.authenticate(request)
      : undefined;
    const account = await options.repository.trialAccount(trial, owner);
    if (!account) throw new ApiError(401, "This free trial has ended");
    return account;
  }
  async function parent(request: Parameters<Authenticator>[0]) {
    const account = await learningAccount(request);
    // A route about one learner asks about that learner: the account's adult
    // learner learns on the account's own terms (docs/families.md).
    const learnerId = (request as { params?: { learnerId?: unknown } }).params
      ?.learnerId;
    if (
      !options.development &&
      !(await options.repository.hasConsent(
        account,
        typeof learnerId === "string" ? learnerId : undefined,
      ))
    )
      throw new ApiError(
        403,
        studentBearer(request)
          ? "Ask your teacher about your access."
          : "Verified parent consent is required. Open Family → Privacy → Learning consent to review enrollment.",
      );
    return account;
  }
  /** A school or a family's teacher decides these for its students, so a
   * student token can't. */
  function assertFamilyManaged(
    account: string,
    request: Parameters<Authenticator>[0],
  ) {
    if (isSchoolAccount(account))
      throw new ApiError(403, "Your school manages this.");
    if (studentBearer(request))
      throw new ApiError(403, "Your teacher manages this.");
  }
  async function familyManaged(request: Parameters<Authenticator>[0]) {
    const account = await parent(request);
    assertFamilyManaged(account, request);
    return account;
  }
  // `commit` and `builtAt` name the running release (null in a local build).
  const build = buildInfo();
  app.get("/api/v1/health", async () => ({
    ok: true,
    product: brand.name,
    version: 1,
    ...build,
  }));
  // Identity binding precedes learning consent; this endpoint grants no access.
  app.get("/api/v1/session", async (request) => ({
    accountId: await options.authenticate(request),
  }));
  const lessonCache = new Map<string, PublicJson>();
  app.get("/api/v1/problem-lessons/:templateId", async (request, reply) => {
    const { templateId } = z
      .object({ templateId: z.string().max(100) })
      .parse(request.params);
    if (!hasProblemLesson(templateId))
      throw new ApiError(404, "Lesson not found");
    const capability = (request.query as Record<string, unknown>).film;
    const film = lessonFilmFor(templateId, capability);
    // Each capability gets its own answer (v1 drops editions; v1 and v2 never get a v3 film), so they cannot share a cache entry.
    const cacheKey = `${templateId}:${String(capability ?? "")}:${film?.version ?? "written"}`;
    let cached = lessonCache.get(cacheKey);
    if (!cached) {
      cached = publicJson({
        investigations: investigationsFor(templateId),
        lesson: {
          ...problemLesson(templateId, "library"),
          ...(film ? { film } : {}),
        },
      });
      lessonCache.set(cacheKey, cached);
    }
    return sendPublicJson(request, reply, cached);
  });
  let catalogCache: PublicJson | undefined;
  const catalogSkills = () => {
    const nodes = new Map(skills.map((skill) => [skill.id, skill]));
    return skills.map((skill) => ({
      ...skill,
      area: areaOf(skill),
      difficulty: skillDifficulty(skill.id, templates, nodes),
      // Whether a workbook can be held to it: it has a problem type that
      // prints (workbook/routes.ts `printableSkills`).
      printable: printableSkills.has(skill.id),
    }));
  };
  app.get("/api/v1/catalog", async (request, reply) => {
    // The image ships every lesson's PDFs (scripts/build-pdf-release.ts); a
    // lesson listed here has none on this server, so it offers no print.
    const unpublishedLessons = catalogCache
      ? []
      : await unpublishedLessonIds((message, error) =>
          app.log.warn({ err: error }, message),
        );
    catalogCache ??= publicJson({
      templates,
      lessons,
      unpublishedLessons,
      // Each skill's content area and difficulty: how every screen groups
      // and orders the curriculum (curriculum/areas.ts).
      skills: catalogSkills(),
      coverage: auditCurriculum(),
      mode: options.development ? "development" : "hosted",
      // The free practice a visitor gets before the paywall.
      trial: options.repository.limits ?? trialLimits(),
    });
    return sendPublicJson(request, reply, catalogCache);
  });
  // The curriculum as the map reads it (web/features/pathways/model.ts
  // `catalogSchema`): skills with their links, and each problem type's
  // skill and title. Pathways, the skill and area layers and the inventory
  // need nothing else, and the full catalog above carries every lesson's
  // text (1.17 MB compressed): a phone waited seconds for it before the map.
  let mapCache: PublicJson | undefined;
  app.get("/api/v1/catalog/map", async (request, reply) => {
    mapCache ??= publicJson({
      trial: options.repository.limits ?? trialLimits(),
      skills: catalogSkills(),
      templates: templates.map(({ id, skillId, title }) => ({
        id,
        skillId,
        title,
      })),
    });
    return sendPublicJson(request, reply, mapCache);
  });
  app.get("/api/v1/learners", async (request) => {
    const learners = await options.repository.list(
      await learningAccount(request),
    );
    const bound = boundLearners.get(request);
    return {
      learners: bound ? learners.filter((l) => l.id === bound) : learners,
    };
  });
  app.post("/api/v1/learners", async (request, reply) => {
    const account = await learningAccount(request);
    assertFamilyManaged(account, request);
    if (isTrialAccount(account))
      throw new ApiError(403, "Create an account to add learners");
    const { name, birthYear } = z
      .object({
        // The parent's name for their own child; blank is "Child 2".
        name: optionalChildName,
        birthYear: birthYearSchema.optional(),
      })
      .strict()
      .parse(request.body);
    return reply
      .code(201)
      .send(await options.repository.create(account, name, birthYear));
  });
  app.get("/api/v1/learners/:learnerId/progress", async (request) => {
    const account = await parent(request);
    const { learnerId } = paramsSchema.parse(request.params);
    const { skill } = z
      .object({ skill: z.string().min(1).max(100).optional() })
      .parse(request.query);
    const available = [...new Set(templates.map((t) => t.skillId))];
    return options.repository.transaction(account, learnerId, async (tx) => ({
      asOf: new Date().toISOString(),
      // Answer feedback needs one skill, not the full learning inventory.
      skills: await tx.progress(
        skill ? available.filter((id) => id === skill) : available,
      ),
    }));
  });
  // One skill, for the skill layer over Pathways: this learner's counts and
  // latest answers on it, the same shape a teacher reads for a student.
  app.get("/api/v1/learners/:learnerId/skills/:skillId", async (request) => {
    const account = await parent(request);
    const { learnerId } = paramsSchema.parse(request.params);
    const { skillId } = z
      .object({ skillId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,119}$/) })
      .parse(request.params);
    return options.repository.transaction(account, learnerId, (tx) =>
      tx.skillWork(skillId),
    );
  });
  app.get("/api/v1/learners/:learnerId/frontier", async (request) => {
    const account = await parent(request);
    const { learnerId } = paramsSchema.parse(request.params);
    return options.repository.transaction(account, learnerId, async (tx) => {
      // Estimates, reported uncertainty and evidence counts per strand.
      // Selection reads the posterior from tx.frontier() itself, not this copy.
      return reportFrontier(await tx.frontier());
    });
  });
  /** How the overall estimate moved as answers came in: the best guess and
   * its likely range from the start, then at even steps to the latest answer
   * (at most `LEVEL_TREND_POINTS`), for the Overview's level view. */
  app.get("/api/v1/learners/:learnerId/level-trend", async (request) => {
    const account = await parent(request);
    const { learnerId } = paramsSchema.parse(request.params);
    return options.repository.transaction(account, learnerId, async (tx) => ({
      trend: await tx.frontierTrend(LEVEL_TREND_POINTS),
    }));
  });
  /** What moved from the checkpoint before `at` to `at` on the free meter
   * (learning/checkpoints.ts): the areas that rose, the skills that became
   * strong and what was practiced, for the checkpoint over practice and the
   * card on a parent's Today. */
  app.get("/api/v1/learners/:learnerId/checkpoints/:at", async (request) => {
    const account = await parent(request);
    const { learnerId, at } = paramsSchema
      .extend({
        at: z.coerce
          .number()
          .refine((value): value is Checkpoint =>
            (CHECKPOINTS as readonly number[]).includes(value),
          ),
      })
      .parse(request.params);
    return options.repository.transaction(account, learnerId, (tx) =>
      tx.checkpoint(at as Checkpoint),
    );
  });
  app.post("/api/v1/learners/:learnerId/practice-settings", async (request) => {
    const account = await parent(request);
    const { learnerId } = paramsSchema.parse(request.params);
    const { satMathFocus } = z
      .object({ satMathFocus: z.boolean() })
      .strict()
      .parse(request.body);
    return options.repository.transaction(account, learnerId, async (tx) => {
      await tx.setSatMathFocus(satMathFocus);
      return { satMathFocus };
    });
  });
  app.get("/api/v1/learners/:learnerId/starting-point", async (request) => {
    const account = await parent(request);
    const { learnerId } = paramsSchema.parse(request.params);
    return options.repository.transaction(account, learnerId, async (tx) => {
      const { band, policyVersion } = await tx.startingPoint();
      return { band, policyVersion };
    });
  });
  app.post("/api/v1/learners/:learnerId/starting-point", async (request) => {
    const account = await familyManaged(request);
    const { learnerId } = paramsSchema.parse(request.params);
    const { band } = z
      .object({ band: z.enum(startingBands) })
      .strict()
      .parse(request.body);
    return options.repository.transaction(account, learnerId, async (tx) => {
      await tx.setStartingPoint(band);
      const { policyVersion } = await tx.startingPoint();
      return { band, policyVersion };
    });
  });
  // The separate free trial is retired; old clients get a clear answer.
  app.post("/api/v1/trials", async (_request, reply) =>
    reply.code(410).send({ error: "trial_retired" }),
  );
  app.get("/api/v1/learners/:learnerId/practice-state", async (request) => {
    const account = await parent(request);
    const { learnerId } = paramsSchema.parse(request.params);
    return options.repository.transaction(account, learnerId, async (tx) =>
      practiceState(tx, await tx.practiceSettings()),
    );
  });
  app.post("/api/v1/learners/:learnerId/practice-state", async (request) => {
    const account = await parent(request);
    const { learnerId } = paramsSchema.parse(request.params);
    const change = practiceChangeSchema.parse(request.body);
    // A grown-up's choices: never the learner's own session's, nor a
    // school account's.
    if (
      change.kind === "reset" ||
      change.kind === "gradeLevel" ||
      change.kind === "allowColorful" ||
      change.kind === "allowAiHelp"
    )
      assertFamilyManaged(account, request);
    const madeIn =
      studentBearer(request) || isSchoolAccount(account)
        ? "student"
        : "account";
    return options.repository.transaction(account, learnerId, async (tx) =>
      practiceState(tx, await changePractice(tx, change, madeIn)),
    );
  });
  app.post("/api/v1/learners/:learnerId/birth-year", async (request) => {
    const account = await familyManaged(request);
    const { learnerId } = paramsSchema.parse(request.params);
    const { birthYear } = z
      .object({ birthYear: birthYearSchema })
      .strict()
      .parse(request.body);
    return options.repository.transaction(account, learnerId, async (tx) => {
      // An adult begins where they choose; their learner has no birth year.
      if (await tx.isAdult())
        throw new ApiError(409, "Your own practice has no birth year.");
      await tx.setBirthYear(birthYear);
      return { birthYear };
    });
  });
  /** The free run: phase, totals, skills mastered, the map before and
   * after practice, and the overall level over the run. Only an anonymous
   * trial has one. */
  app.get("/api/v1/learners/:learnerId/trial-progress", async (request) => {
    const account = await parent(request);
    const { learnerId } = paramsSchema.parse(request.params);
    return options.repository.transaction(account, learnerId, async (tx) => {
      const progress = await tx.trialProgress();
      if (!progress) throw new ApiError(404, "Trial not found");
      const placed = progress.totals.answered >= progress.placement;
      return {
        ...progress,
        mastered: await tx.masteredSkills(),
        frontier: {
          placement: placed
            ? reportFrontier(await tx.frontierAfter(progress.placement))
            : null,
          current: reportFrontier(await tx.frontier()),
        },
        trend: await tx.frontierTrend(),
        workbooks: await trialWorkbooks(
          tx,
          progress,
          !!options.workbookRenderer,
        ),
      };
    });
  });
  app.post("/api/v1/learners/:learnerId/batches", async (request) => {
    const account = await parent(request);
    const { learnerId } = paramsSchema.parse(request.params);
    const input = batchInputSchema.parse(request.body ?? {});
    return options.repository.transaction(account, learnerId, (tx) =>
      serveBatch(tx, learnerId, input, options),
    );
  });
  app.get(
    "/api/v1/learners/:learnerId/publications/:lessonId/:kind",
    async (request, reply) => {
      const account = await parent(request);
      const { learnerId, lessonId, kind } = z
        .object({
          learnerId: idSchema,
          lessonId: z.string().max(100),
          kind: z.enum(["lesson", "workbook", "solutions"]),
        })
        .parse(request.params);
      const { format } = z
        .object({ format: z.enum(["Letter", "A4"]).default("Letter") })
        .parse(request.query);
      if (!lessons.some((l) => l.id === lessonId))
        throw new ApiError(404, "Lesson not found");
      await options.repository.transaction(account, learnerId, async (tx) => {
        if (
          !options.development &&
          !(await tx.hasAccess()) &&
          (await tx.freeAllowance()).problems.remaining <= 0
        )
          throw new ApiError(402, "free-allowance-complete");
      });
      const filename = `${lessonId}-${kind}-${format}.pdf`;
      try {
        const pdf = await readFile(publicationFile(filename));
        await options.repository
          .recordPrint?.(learnerId, lessonId, kind)
          .catch((error) =>
            request.log.error({ err: error }, "Print not recorded"),
          );
        return reply
          .type("application/pdf")
          .header("Content-Disposition", `attachment; filename="${filename}"`)
          .send(pdf);
      } catch (error) {
        if (
          error instanceof Error &&
          "code" in error &&
          error.code === "ENOENT"
        )
          throw new ApiError(
            503,
            "This publication is being prepared. Please try again later.",
          );
        throw error;
      }
    },
  );
  /** Skip: a neutral pass. The worked answer is shown; no attempt is written,
   * so the frontier, evidence and mastery never see it (learning/skip.ts). */
  app.post("/api/v1/learners/:learnerId/skips", async (request) => {
    const account = await parent(request);
    const { learnerId } = paramsSchema.parse(request.params);
    const { problemId } = z
      .object({ problemId: z.string().min(1).max(160) })
      .strict()
      .parse(request.body);
    return withExplain(account, learnerId, async (tx) => {
      const problem = await tx.problem(problemId);
      if (!problem) throw new ApiError(404, "Problem not found");
      if (await tx.attemptByProblem(problemId))
        throw new ApiError(409, "This problem has already been answered");
      if (!problem.skipped) {
        const trialRemaining = await tx.trialRemaining();
        if (
          SKIP_USES_FREE_PROBLEM &&
          trialRemaining !== null &&
          trialRemaining <= 0
        )
          throw new ApiError(402, "trial-complete");
        if (
          trialRemaining === null &&
          !options.development &&
          !(await tx.hasAccess()) &&
          (await tx.freeAllowance()).problems.remaining <= 0
        )
          throw new ApiError(402, "free-allowance-complete");
        problem.skipped = true;
        problem.skippedAt = new Date().toISOString();
        await tx.saveSkip(problem);
      }
      // A retried skip returns the same reveal.
      const reveal: Outcome = {
        id: `skip:${problem.public.id}`,
        problemId: problem.public.id,
        requestId: `skip:${problem.public.id}`,
        skillId: problem.public.skillId,
        templateId: problem.public.templateId,
        response: "",
        correct: false,
        assisted: false,
        explanation: problem.explanation,
        answer: problem.answer,
        createdAt: problem.skippedAt!,
        skipped: true,
      };
      return withGlossary(reveal);
    });
  });
  // Active time and help for any learner an account practices as: its
  // children, its adult, its practice profiles. A school or family-class
  // student's session sends to its own route (`/school/student/activity`),
  // whose clock is the session's, so a student token is refused here rather
  // than credited twice.
  app.post(
    "/api/v1/learners/:learnerId/activity",
    { bodyLimit: HEARTBEAT_BODY_LIMIT },
    async (request, reply) => {
      if (studentBearer(request))
        throw new ApiError(403, "A student’s time goes to their class.");
      const account = await parent(request);
      const { learnerId } = paramsSchema.parse(request.params);
      if (
        !(await options.repository.recordActivity?.(
          account,
          learnerId,
          request.body,
        ))
      )
        throw new ApiError(404, "Learner not found");
      return reply.code(204).send();
    },
  );
  app.post("/api/v1/learners/:learnerId/hints", async (request) => {
    const account = await parent(request);
    const { learnerId } = paramsSchema.parse(request.params);
    const { problemId } = z
      .object({ problemId: z.string().max(160) })
      .strict()
      .parse(request.body);
    return options.repository.transaction(account, learnerId, async (tx) => {
      const problem = await tx.problem(problemId);
      if (!problem) throw new ApiError(404, "Problem not found");
      problem.hintViewed = true;
      await tx.saveProblem(problem);
      return hintSupport(problem);
    });
  });
  app.post("/api/v1/learners/:learnerId/lesson-support", async (request) => {
    const account = await parent(request);
    const { learnerId } = paramsSchema.parse(request.params);
    const { problemId } = z
      .object({ problemId: z.string().min(1).max(160) })
      .strict()
      .parse(request.body);
    return options.repository.transaction(account, learnerId, (tx) =>
      lessonSupport(
        tx,
        problemId,
        (request.query as Record<string, unknown>).film,
      ),
    );
  });
  app.post("/api/v1/learners/:learnerId/attempts", async (request) => {
    const account = await parent(request);
    const { learnerId } = paramsSchema.parse(request.params);
    const input = attemptSchema.parse(request.body);
    return withExplain(account, learnerId, (tx) =>
      recordAttempt(tx, input, options),
    );
  });
  /** An answer's or skip's response, with the AI questions it can be asked.
   * Read once the answer is saved, so it can never cost the answer. */
  async function withExplain(
    account: string,
    learnerId: string,
    run: (tx: LearnerTransaction) => Promise<Outcome>,
  ): Promise<Outcome> {
    const { outcome, settings } = await options.repository.transaction(
      account,
      learnerId,
      async (tx) => ({
        outcome: await run(tx),
        settings: await tx.practiceSettings(),
      }),
    );
    const explain = await options.explain
      ?.offer(account, learnerId, settings, outcome)
      .catch((error: unknown) => {
        app.log.error({ err: error }, "AI help was not offered");
        return [];
      });
    return explain?.length ? { ...outcome, explain } : outcome;
  }
  if (options.explain) {
    const explain = options.explain;
    app.post("/api/v1/learners/:learnerId/explain", async (request, reply) => {
      const account = await parent(request);
      const { learnerId } = paramsSchema.parse(request.params);
      const ask = explainAskSchema.parse(request.body);
      return answerStream(request, reply, (show) =>
        explain.answer(account, learnerId, ask, show),
      );
    });
    app.post("/api/v1/learners/:learnerId/explain-reports", async (request) => {
      await parent(request);
      paramsSchema.parse(request.params);
      await explain.report(explainReportSchema.parse(request.body));
      return { reported: true };
    });
  }
  /** "Report a problem" on a resolved problem. First-party only. */
  app.post(
    "/api/v1/learners/:learnerId/problem-flags",
    { config: { rateLimit: { max: FLAG_RATE_LIMIT, timeWindow: "1 hour" } } },
    async (request, reply) => {
      const account = await parent(request);
      const { learnerId } = paramsSchema.parse(request.params);
      const input = problemFlagSchema.parse(request.body);
      const saved = await options.repository.transaction(
        account,
        learnerId,
        (tx) =>
          recordProblemFlag(tx, input, {
            trial: isTrialAccount(account),
            school: isSchoolAccount(account),
            apiCommit: build.commit,
          }),
      );
      return reply.code(201).send(saved);
    },
  );
  /** Who is reporting a film, from the credential alone. A learner's own
   * session (a school or family student's token) is that learner, and
   * `noteAllowed` decides their note (COPPA, 16 CFR 312.2, as for "Report a
   * problem"); a trial is reasons only; an adult's own sign-in is the adult,
   * whatever learner their screens show (lib/student-activity.ts: an adult's
   * tab is never the child); a visitor who is not signed in is reasons
   * only. */
  async function filmReporter(
    request: Parameters<Authenticator>[0],
  ): Promise<FilmReporter> {
    const nobody: FilmReporter = {
      viewer: "signed-out",
      learnerId: null,
      accountId: null,
      noteAllowed: false,
    };
    const account = await learningAccount(request).catch((error: unknown) => {
      // No sign-in at all, or only a cookie that no longer signs anyone in:
      // a visitor. A presented token that fails is still a failure.
      if (
        !request.headers.authorization &&
        (error as { statusCode?: unknown } | null)?.statusCode === 401
      )
        return null;
      throw error;
    });
    if (account === null) return nobody;
    const learnerId = boundLearners.get(request);
    if (learnerId) {
      // Linked to the learner only where their learning is permitted, as
      // every learner route requires (`parent`); otherwise a report about
      // the film alone.
      if (
        !options.development &&
        !(await options.repository.hasConsent(account, learnerId))
      )
        return { ...nobody, viewer: "learner" };
      return {
        viewer: "learner",
        learnerId,
        accountId: null,
        noteAllowed: await options.repository.transaction(
          account,
          learnerId,
          async (tx) =>
            noteAllowed({
              trial: false,
              schoolRestricted:
                isSchoolAccount(account) && (await tx.namePending()),
              birthYear: await tx.birthYear(),
            }),
        ),
      };
    }
    if (isTrialAccount(account)) {
      const [learner] = await options.repository.list(account);
      return { ...nobody, viewer: "trial", learnerId: learner?.id ?? null };
    }
    return {
      viewer: "adult",
      learnerId: null,
      accountId: account,
      noteAllowed: true,
    };
  }
  /** "Report this film" at a moment of a lesson film. First-party only.
   * Anyone watching may send one: the same limit as "Report a problem". */
  app.post(
    "/api/v1/film-flags",
    { config: { rateLimit: { max: FLAG_RATE_LIMIT, timeWindow: "1 hour" } } },
    async (request, reply) => {
      const input = filmFlagSchema.parse(request.body);
      const save = options.repository.saveFilmFlag?.bind(options.repository);
      if (!save) throw new ApiError(404, "Not found");
      const saved = await recordFilmFlag(
        save,
        input,
        await filmReporter(request),
        build.commit,
      );
      return reply.code(201).send(saved);
    },
  );
  registerBookRoutes(app, {
    repository: options.repository,
    parent,
    development: options.development,
    publicationDirectory: options.bookPublicationDirectory,
  });
  registerWorkbookRoutes(app, {
    repository: options.repository,
    parent,
    development: options.development,
    renderer: options.workbookRenderer,
    publicUrl: options.publicUrl,
  });
  registerRewardRoutes(app, {
    repository: options.repository,
    parent,
    arcade: !!options.arcade,
  });
  if (options.publicArcade) registerPublicArcade(app, options.publicArcade);
  if (options.arcade?.shelf)
    registerGameFiles(app, {
      shelf: options.arcade.shelf,
      origins: options.arcade.origins,
    });
  else if (options.publicArcade)
    registerGameFiles(app, {
      shelf: publicShelf(options.publicArcade.shelf),
      origins: options.publicArcade.origins,
    });
  registerGameProblemRoute(app, {
    repository: options.repository,
    parent,
    serve: {
      development: options.development,
      practicePolicy: options.practicePolicy,
    },
    gate: options.gameProblems,
  });
}

export { answerHelp, hintSupport, withGlossary } from "./practice-serve";

/** Every learner id a request names, wherever it names one: the path, the
 * query or the body. */
/** What a family's second parent reads of its children (docs/families.md):
 * their progress, the same Overview, Pathways and Inventory the account
 * holder sees, and their rewards (docs/rewards.md). Spending, like
 * answering, is the child's own: refused, and so is opening or checking in
 * a market session, which spends the child's time. The class's reward controls are
 * hers as a co-teacher's, through the school routes. */
const SECOND_PARENT_READS = new Set([
  "/api/v1/learners/:learnerId/progress",
  "/api/v1/learners/:learnerId/skills/:skillId",
  "/api/v1/learners/:learnerId/frontier",
  "/api/v1/learners/:learnerId/level-trend",
  "/api/v1/learners/:learnerId/rewards",
  "/api/v1/learners/:learnerId/rewards/catalog",
]);
/** Enough points to draw the level's path, however long the record. */
const LEVEL_TREND_POINTS = 48;
function requestLearnerIds(request: {
  params?: unknown;
  query?: unknown;
  body?: unknown;
}): string[] {
  const ids: string[] = [];
  for (const part of [request.params, request.query, request.body]) {
    if (!part || typeof part !== "object") continue;
    const { learnerId, learnerIds } = part as Record<string, unknown>;
    if (learnerId !== undefined) ids.push(String(learnerId));
    if (Array.isArray(learnerIds)) ids.push(...learnerIds.map(String));
  }
  return ids;
}
