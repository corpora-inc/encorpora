import type { Frontier } from "../learning/frontier";
import { optionalChildName } from "../learning/nickname.js";
import { lessonFilmFor } from "../content/lesson-films";
import {
  diagnoseLinePlotBuild,
  normalizeLinePlotBuild,
} from "../math/line-plot-build";
import { DEFAULT_FRONTIER_POLICY } from "../learning/frontier-policy";
import { reportFrontier } from "../learning/frontier-report";
import { CHECKPOINTS, type Checkpoint } from "../learning/checkpoints";
import { practiceChangeSchema } from "../learning/practice-settings";
import { shownLookSchema } from "../learning/look";
import { changePractice, practiceState } from "./practice-settings";
import { satPracticeConfiguration } from "../learning/assessment-profile.js";
import {
  assertPracticePolicy,
  DEFAULT_PRACTICE_POLICY,
  type PracticePolicy,
} from "../learning/practice-policy.js";
import fp from "fastify-plugin";
import { registerBookRoutes } from "../books/routes.js";
import {
  printableSkills,
  registerWorkbookRoutes,
  trialWorkbooks,
} from "../workbook/routes.js";
import { workbookTemplateIds } from "../workbook/results.js";
import type { WorkbookRenderer } from "../workbook/pdf.js";
import { readFile } from "node:fs/promises";
import Fastify, { type FastifyInstance } from "fastify";
import { registerRateLimits } from "./rate-limits";
import { z, ZodError } from "zod";
import { createHash, randomUUID } from "node:crypto";
import {
  clientCanDraw,
  figureCapabilities,
  responseCapabilities,
  generatedProblemSchema,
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
import { areaOf } from "../curriculum/areas";
import { auditCurriculum } from "../curriculum/audit";
import {
  ApiError,
  type Outcome,
  type Repository,
  type SavedProblem,
} from "./repository";
import { answerHelpKinds, type AnswerHelp } from "../schools/help-events.js";
import { HEARTBEAT_BODY_LIMIT } from "../schools/evidence.js";
import type { Authenticator } from "./auth";
import { planMixedPractice, skillDifficulty } from "./mixed-practice";
import { SKIP_USES_FREE_PROBLEM } from "../learning/skip";
import { isTrialAccount, trialLimits } from "./trials";
import { isSchoolAccount, studentBearer } from "../schools/principal.js";
import {
  hasProblemLesson,
  lessonGlossaryContext,
  problemLesson,
  screenBand,
} from "../content/problem-lessons";
import { glossaryPayload } from "../glossary/resolve";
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
import { recordProblemFlag } from "../feedback/record";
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
import {
  publicJson,
  sendPublicJson,
  type PublicJson,
} from "./public-content-cache";
import { logSlowRequests } from "./slow-requests.js";
const idSchema = z.string().uuid();
const paramsSchema = z.object({ learnerId: idSchema });
const birthYearSchema = z.number().int().min(1900).max(2100);
const attemptSchema = z
  .object({
    problemId: z.string().min(1).max(160),
    requestId: idSchema,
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
  })
  .strict();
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
  /** Public https origin, for links printed on paper (workbook QR codes). */
  publicUrl?: string;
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
      change.kind === "allowColorful"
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
    const input = z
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
      .strict()
      .parse(request.body ?? {});
    return options.repository.transaction(account, learnerId, async (tx) => {
      // A trial practices until its allowance is used, then sees the paywall.
      const trialRemaining = await tx.trialRemaining();
      const freeRemaining =
        trialRemaining === null &&
        !options.development &&
        !(await tx.hasAccess())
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
              lessons.find((l) =>
                l.templateIds.includes(open.public.templateId),
              ) ?? null,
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
      const selected = focused
        ? Array.from({ length: count }, () => ({
            template: focused,
            reason: "focus",
            strand:
              skills.find((skill) => skill.id === focused.skillId)?.strand ??
              "math",
          }))
        : planMixedPractice({
            policy: selectionPolicy,
            templates: practicePool,
            skills,
            attempts: await tx.recentAttempts(),
            evidence: await tx.skillEvidence(),
            frontier: (levelNow = await tx.frontier()),
            skips: await tx.recentSkips(),
            count,
            seed: randomUUID(),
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
          });
      // The frontier was computed for planning; every learner's level for
      // today is stored from it, with no second replay.
      if (levelNow) await tx.saveLevelDay(levelNow);
      const saved: SavedProblem[] = [];
      const problems: PublicProblem[] = [];
      const hints: Record<string, ProblemHint> = {};
      for (const choice of selected) {
        const problem: SavedProblem = generatedProblemSchema.parse(
          generateProblemFor(
            choice.template.id,
            randomUUID(),
            input.figureCapabilities,
            undefined,
            input.responseCapabilities,
          ),
        );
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
          focusSkillId: practice.focusSkillId,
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
          lessons.find((l) =>
            l.templateIds.includes(selected[0].template.id),
          ) ?? null,
      };
    });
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
    return options.repository.transaction(account, learnerId, async (tx) => {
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
    return options.repository.transaction(account, learnerId, async (tx) => {
      const problem = await tx.problem(problemId);
      if (!problem) throw new ApiError(404, "Problem not found");
      if (!hasProblemLesson(problem.public.templateId))
        throw new ApiError(404, "Lesson not found");
      // Reading the lesson before answering counts as assistance.
      if (!(await tx.attemptByProblem(problemId))) {
        problem.lessonViewed = true;
        await tx.saveProblem(problem);
      }
      const film = lessonFilmFor(
        problem.public.templateId,
        (request.query as Record<string, unknown>).film,
      );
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
    });
  });
  app.post("/api/v1/learners/:learnerId/attempts", async (request) => {
    const account = await parent(request);
    const { learnerId } = paramsSchema.parse(request.params);
    const input = attemptSchema.parse(request.body);
    return options.repository.transaction(account, learnerId, async (tx) => {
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
          normalizeStructuredWork(
            workProblem.public.response,
            input.response,
          ) === duplicate.response;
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
                normalizeLinePlotBuild(
                  prior.public.response,
                  input.response,
                ) === duplicate.response
              );
            })())) ||
          (selected !== null &&
            canonicalSelection(input.response) === selected) ||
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
            normalizePegBoard(
              counterProblem.public.response,
              input.response,
            ) === duplicate.response) ||
          (workProblem?.public.response.kind === "shape-composer" &&
            normalizeShapeAnswer(
              workProblem.public.response,
              input.response,
            ) === duplicate.response);
        if (duplicate.problemId !== input.problemId || !sameResponse)
          throw new ApiError(
            409,
            "This submission identifier was already used",
          );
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
      if (!isValidResponse(problem.public, input.response))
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
                            : problem.public.response.kind ===
                                "multi-part-choice"
                              ? `Choose one of the displayed options for each of the ${problem.public.response.blanks.length} parts`
                              : problem.public.response.kind === "figure-choice"
                                ? `Choose one of the displayed ${problem.public.response.noun === "Graph" ? "graphs" : problem.public.response.noun === "Picture" ? "pictures" : "number lines"}`
                                : problem.public.response.kind ===
                                    "structured-work"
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
                ? normalizeLinePlotBuild(
                    problem.public.response,
                    input.response,
                  )!
                : problem.public.response.kind === "counter-builder"
                  ? normalizeCounterBuilder(
                      problem.public.response,
                      input.response,
                    )!
                  : problem.public.response.kind === "shape-composer"
                    ? normalizeShapeAnswer(
                        problem.public.response,
                        input.response,
                      )!
                    : problem.public.response.kind === "multi-select"
                      ? normalizeSelection(
                          problem.public.response,
                          input.response,
                        )!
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
      // Persist locally revealed help with the answer, in this transaction.
      // A false or missing client flag can never clear server-recorded help.
      const claimedHint = input.hintViewed || !!input.help?.includes("hint");
      const claimedLesson = !!input.help?.includes("lesson");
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
        problem.public.response.kind === "structured-work" &&
        problem.workGrading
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
          ? equalAddendsFeedback(
              problem.public.response,
              problem.answer,
              response,
            )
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
        !!problem.workingTogether ||
        (await tx.practiceSettings()).workingTogether;
      const help = answerHelp(problem, input.help, togetherNow);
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
              ? [problem.choiceFeedback[response]!, ...problem.explanation]
              : partFeedback
                ? [partFeedback, ...problem.explanation]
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
              parts: markStructuredWork(work.response, work.grading, response)
                .rows,
            }
          : {}),
        ...(problem.variant ? { variant: problem.variant } : {}),
      };
      const before = await tx.masteredSkills();
      await tx.saveAttempt(outcome);
      // A mastery moment: this answer made a previously missed skill
      // review-ready. Shown once, with the answer; never stored.
      const mastered =
        !before.includes(outcome.skillId) &&
        (await tx.masteredSkills()).includes(outcome.skillId);
      return mastered
        ? {
            ...withGlossary(outcome),
            mastered: {
              skillId: outcome.skillId,
              title:
                skills.find((skill) => skill.id === outcome.skillId)?.title ??
                outcome.skillId,
            },
          }
        : withGlossary(outcome);
    });
  });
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

/** Every learner id a request names, wherever it names one: the path, the
 * query or the body. */
/** What a family's second parent reads of its children (docs/families.md):
 * their progress, the same Overview, Pathways and Inventory the account
 * holder sees. */
const SECOND_PARENT_READS = new Set([
  "/api/v1/learners/:learnerId/progress",
  "/api/v1/learners/:learnerId/skills/:skillId",
  "/api/v1/learners/:learnerId/frontier",
  "/api/v1/learners/:learnerId/level-trend",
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
