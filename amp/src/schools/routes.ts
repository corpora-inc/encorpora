import type { AccountMail } from "../email/email.js";
import {
  defineCurriculumRoutes,
  registerCurriculumCatalog,
} from "./curriculum-routes.js";
import { recordStaffCheckin } from "../learning/checkins.js";
import { classPracticeGate, inSnapshot } from "./pilot-access.js";
import { joinTeacherPilot } from "./pilots.js";
import { adultNameSql } from "../account/profile.js";
import { forgedPost } from "./request-origin.js";
import { definePilotRoutes, registerBuyerHandoff } from "./pilot-routes.js";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { randomBytes } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import type { Authenticator } from "../server/auth.js";
import {
  actorPerson,
  can,
  loadActor,
  rosterScope,
  type Actor,
  type SchoolTarget,
} from "./authz.js";
import { pageSchema, SchoolError, type SchoolAction } from "./contracts.js";
import { classesQuerySchema, studentsQuerySchema } from "./org-contracts.js";
import { readPlaces } from "./places.js";
import { SchoolRepository } from "./repository.js";
import { defineSignInRoutes, registerJoinRoutes } from "./sign-in-routes.js";
import { defineTeacherRoutes } from "./teacher-routes.js";
import { defineLmsRoutes } from "./lms-routes.js";
import { defineOrgRoutes } from "./org-routes.js";
import {
  defineGoogleClassroomRoutes,
  registerClassroomCallback,
  type ClassroomImport,
} from "./google-classroom.js";
import { defineStandingRoutes } from "./standing-routes.js";
import { defineLiveRoutes } from "./live/routes.js";
import { LiveHub, type LiveHubOptions } from "./live/hub.js";
import {
  defineLiveStreamRoutes,
  registerStudentLiveRoutes,
} from "./live/stream-routes.js";
import {
  defineSignalRoutes,
  registerStudentSignalRoutes,
} from "./live/signal-routes.js";
import { registerOidcRoutes, type OidcProviders } from "./oidc.js";
import { syncSsoCredentials } from "./sso-credentials.js";
import {
  defineShareRoutes,
  registerCurriculumRoutes,
  registerInquiryRoute,
  registerShareExchange,
} from "./share-routes.js";
import {
  defineClassroomRoutes,
  registerStudentStandings,
} from "./classroom-routes.js";
import type { Repository } from "../server/repository.js";
import { defineRewardClassRoutes } from "../rewards/class-routes.js";
import type { RewardsAvailability } from "../rewards/availability.js";
import type { RewardsStart } from "../rewards/settings.js";
import type { WorkbookRenderer } from "../workbook/pdf.js";
import {
  canList,
  defineSetupRoutes,
  registerInvitePreview,
} from "./setup-routes.js";
import { activeToday, studentBearer } from "./principal.js";
import { registerDemoRoutes, defineDemoRoutes } from "./demo/routes.js";
import { touchDemo } from "./demo/remove.js";
import { followDemo, movedDemoPath } from "./demo/shared.js";
import {
  classRoster,
  levels,
  levelsQuerySchema,
  perDay,
  perSkill,
  rangeSchema,
  HEARTBEAT_BODY_LIMIT,
  recordHeartbeat,
  studentRoster,
  totals,
} from "./evidence.js";

type TargetInput = { params: Record<string, string>; body: unknown };
/** Which thing a request is about, before it is looked up. */
type TargetRef =
  | { kind: "self" }
  | { kind: "org"; orgId: string }
  | { kind: "class"; orgId?: string; classId: string }
  | { kind: "student"; personId: string };
type Loaded<R extends TargetRef> = Extract<SchoolTarget, { kind: R["kind"] }>;
export type SchoolRouteContext<T extends SchoolTarget = SchoolTarget> = {
  request: FastifyRequest;
  reply: FastifyReply;
  actor: Actor;
  target: T;
  repository: SchoolRepository;
  pool: Pool;
  /** Where this request reads: the pool, or for a `snapshot` route the one
   * snapshot its reader was authorized in. */
  db: Pick<PoolClient, "query">;
  services: SchoolServices;
  /** This process's live hub: the streams (src/schools/live/hub.ts). */
  live: LiveHub;
};
/** What school routes need from the server around them. */
export type SchoolServices = {
  /** A teacher's ready-made tasks. */
  classInsights?: import("../ai/insights/class.js").ClassInsights;
  /** A teacher's own questions, over the class's records. */
  insights?: import("../ai/insights/service.js").InsightService;
  /** Derives invitation links; never leaves the server. */
  secret: string;
  /** Where links in mail and on screen point. */
  origin: string;
  /** Every origin AMP's pages are served from, for the forged-post guard.
   * Absent: `origin` alone. */
  origins?: readonly string[];
  /** The account mail path. Absent: invitations rely on their copied link. */
  mail?: AccountMail;
  /** Public OAuth client IDs, for the IT handoff page. */
  signIn?: { google?: string; microsoft?: string };
  /** Student sign-in through an outside provider. Absent: cards and codes only. */
  oidc?: OidcProviders;
  /** Google Classroom roster import. Absent: the feature flag is off. */
  classroom?: ClassroomImport;
  /** The learning store and PDF renderer behind a teacher's workbook stack. */
  learning?: Repository;
  renderer?: WorkbookRenderer | null;
  /** The clock school reads count "today" and "this week" from. Absent: the
   * wall clock. A test or a local preview pins it (main.ts, never in
   * production), so a rule that depends on the weekday can be shown on any
   * day. */
  now?: () => Date;
  /** Clever LMS Connect, once enabled for the app
   * (`AMP_CLEVER_LMS_CONNECT=enabled`). Absent: no LMS screens or routes. */
  lms?: { environment: "sandbox" | "production" };
  /** Where a class's adults may see and turn on rewards (`AMP_REWARDS`,
   * rewards/availability.ts). Absent: nowhere. */
  rewards?: RewardsAvailability;
  /** Whether a family's rewards start on (rewards/settings.ts). Absent: the
   * product's. */
  rewardsStart?: RewardsStart;
};
export type SchoolRoute = {
  method: "GET" | "POST" | "PUT";
  url: string;
  action: SchoolAction;
  target: (input: TargetInput) => TargetRef;
  handler: (context: SchoolRouteContext) => Promise<unknown>;
  bodyLimit?: number;
  snapshot?: boolean;
};
/** Every school route, so a test can walk them all against a cross-tenant
 * matrix. `registerSchoolRoutes` binds exactly this table. */
export const schoolRoutes: SchoolRoute[] = [];

/** The only way to add a school route. The request authenticates with the
 * parent authenticator, then `can` decides; anything else answers 404, so a
 * caller can't learn what exists in another school. */
export function defineSchoolRoute<R extends TargetRef>(route: {
  method: SchoolRoute["method"];
  url: string;
  action: SchoolAction;
  target: (input: TargetInput) => R;
  handler: (context: SchoolRouteContext<Loaded<R>>) => Promise<unknown>;
  bodyLimit?: number;
  /** Load the reader, authorize them and run the handler in one read-only
   * snapshot (`inSnapshot`): what the answer says they may do and what it
   * says of the place are true at the same instant (CP-3 r6). Reads only. */
  snapshot?: boolean;
}): void {
  schoolRoutes.push(route as unknown as SchoolRoute);
}

const isId = (value: string) => z.uuid().safeParse(value).success;
async function loadTarget(
  pool: Pick<PoolClient, "query">,
  ref: TargetRef,
): Promise<SchoolTarget | null> {
  if (ref.kind === "self") return ref;
  if (ref.kind === "student") return loadStudent(pool, ref.personId);
  if (ref.orgId !== undefined && !isId(ref.orgId)) return null;
  if (ref.kind === "org") {
    const org = (
      await pool.query("SELECT path,demo FROM amp_orgs WHERE id=$1", [
        ref.orgId!,
      ])
    ).rows[0];
    return org
      ? {
          kind: "org",
          orgId: ref.orgId!,
          path: org.path,
          ...(org.demo ? { demo: true } : {}),
        }
      : null;
  }
  if (!isId(ref.classId)) return null;
  const found = (
    await pool.query(
      `SELECT c.org_id,o.path,o.demo FROM amp_classes c JOIN amp_orgs o ON o.id=c.org_id
       WHERE c.id=$1 AND c.archived_at IS NULL AND ($2::uuid IS NULL OR o.path @> ARRAY[$2]::uuid[])`,
      [ref.classId, ref.orgId ?? null],
    )
  ).rows[0];
  return found
    ? {
        kind: "class",
        classId: ref.classId,
        orgId: found.org_id,
        path: found.path,
        ...(found.demo ? { demo: true } : {}),
      }
    : null;
}
/** A student's home org is the one they attend today; their classes are the
 * ones they're in today. A removed or unrostered student isn't found. */
async function loadStudent(
  pool: Pick<PoolClient, "query">,
  personId: string,
): Promise<SchoolTarget | null> {
  if (!isId(personId)) return null;
  const home = (
    await pool.query(
      `SELECT o.id,o.path,o.demo FROM amp_people p
       JOIN amp_org_roles r ON r.person_id=p.id AND r.role='student'
       JOIN amp_orgs o ON o.id=r.org_id
       WHERE p.id=$1 AND p.deleted_at IS NULL AND ${activeToday("r", "o")}
       ORDER BY r.begin_on DESC,o.id LIMIT 1`,
      [personId],
    )
  ).rows[0];
  if (!home) return null;
  const classes = await pool.query(
    `SELECT e.class_id FROM amp_enrollments e JOIN amp_classes c ON c.id=e.class_id
     JOIN amp_orgs o ON o.id=c.org_id
     WHERE e.person_id=$1 AND e.role='student' AND c.archived_at IS NULL AND ${activeToday("e", "o")}`,
    [personId],
  );
  return {
    kind: "student",
    personId,
    orgId: home.id,
    path: home.path,
    classIds: classes.rows.map((row) => row.class_id),
    ...(home.demo ? { demo: true } : {}),
  };
}
const statusOf = (error: unknown) =>
  typeof error === "object" && error !== null && "statusCode" in error
    ? Number(error.statusCode)
    : 500;

export async function registerSchoolRoutes(
  app: FastifyInstance,
  options: {
    pool: Pool;
    authenticate: Authenticator;
    services?: SchoolServices;
    /** The live hub's timing and cap; a test shortens them. */
    live?: LiveHubOptions;
  },
): Promise<{ live: LiveHub }> {
  const repository = new SchoolRepository(options.pool);
  // One hub per process: every live stream shares its one tail of the
  // outbox. Streams end before the server stops (clients reconnect to
  // another pod), and the hub's last tick finishes before the pool closes.
  const live = new LiveHub(options.pool, app.log, options.live);
  app.addHook("preClose", () => live.close());
  const services: SchoolServices = options.services ?? {
    secret: randomBytes(32).toString("hex"),
    origin: "",
  };
  app.register(async (scope) => {
    scope.addHook("onRequest", async (request, reply) => {
      reply.header("X-Request-Id", request.id);
      reply.header("Cache-Control", "no-store");
      reply.header("X-Content-Type-Options", "nosniff");
      if (forgedPost(request, services.origins ?? services.origin)) {
        request.log.warn(
          { origin: request.headers.origin ?? null, url: request.url },
          "School request refused: origin",
        );
        throw new SchoolError(403, "request_origin_invalid");
      }
    });
    scope.setErrorHandler((error, request, reply) => {
      if (error instanceof SchoolError) {
        if (error.retryAfter) reply.header("Retry-After", error.retryAfter);
        return reply.code(error.statusCode).send({
          error: error.code,
          ...(error.retryAfter ? { retryAfter: error.retryAfter } : {}),
          ...(error.path ? { path: error.path } : {}),
          ...(error.conflicts ? { conflicts: error.conflicts } : {}),
        });
      }
      if (error instanceof z.ZodError)
        return reply.code(400).send({ error: "invalid_school_request" });
      const status = statusOf(error);
      if (status === 401)
        return reply.code(401).send({ error: "sign_in_required" });
      if (status === 429)
        return reply.code(429).send({ error: "too_many_requests" });
      if (status >= 400 && status < 500)
        return reply.code(status).send({ error: "invalid_school_request" });
      // The code and constraint only: a database error's detail can quote a
      // whole row, and a row here holds a child's name.
      const failure = error as {
        code?: unknown;
        constraint?: unknown;
        message?: unknown;
      };
      request.log.error(
        {
          route: request.routeOptions.url,
          code: failure.code,
          constraint: failure.constraint,
        },
        String(failure.message ?? "School request failed"),
      );
      return reply.code(503).send({ error: "school_service_unavailable" });
    });
    registerJoinRoutes(scope, repository, services.oidc);
    registerStudentSignalRoutes(scope, repository);
    registerBuyerHandoff(scope, options.pool);
    registerOidcRoutes(scope, repository, services);
    registerClassroomCallback(scope, repository, services);
    registerInvitePreview(scope, repository);
    registerStudentStandings(scope, options.pool);
    registerShareExchange(scope, options.pool);
    registerCurriculumRoutes(scope, services);
    registerInquiryRoute(scope, services);
    registerDemoRoutes(scope, {
      pool: options.pool,
      authenticate: options.authenticate,
      learning: services.learning,
      ...(services.now ? { now: services.now } : {}),
    });
    // Students only: a staff or parent credential is never a student's.
    scope.post(
      "/api/v1/school/student/activity",
      { bodyLimit: HEARTBEAT_BODY_LIMIT },
      async (request, reply) => {
        const token = studentBearer(request);
        if (
          !token ||
          !(await recordHeartbeat(options.pool, token, request.body))
        ) {
          // A refused heartbeat is lost class time: say so.
          request.log.warn(
            { student: !!token },
            "Student activity refused: no live student session",
          );
          throw new SchoolError(401, "sign_in_required");
        }
        return reply.code(204).send();
      },
    );
    registerCurriculumCatalog(scope);
    registerStudentLiveRoutes(scope, { pool: options.pool, live });
    for (const route of schoolRoutes)
      scope.route({
        method: route.method,
        url: route.url,
        ...(route.bodyLimit ? { bodyLimit: route.bodyLimit } : {}),
        handler: async (request, reply) => {
          const accountId = await options.authenticate(request);
          // A demo visitor's place follows the nightly switch first.
          await followDemo(options.pool, accountId, services.now?.().getTime());
          const ref = route.target({
            params: request.params as Record<string, string>,
            body: request.body,
          });
          const respond = async (db: Pick<PoolClient, "query">) => {
            const actor = await loadActor(db, accountId);
            const target = await loadTarget(db, ref);
            if (!target || !can(actor, route.action, target)) {
              // A link into a demo school that has since been replaced
              // opens the visitor's current one instead.
              const moved =
                ref.kind === "self"
                  ? null
                  : await movedDemoPath(options.pool, accountId, ref);
              if (moved)
                throw new SchoolError(409, "demo_moved", undefined, moved);
              throw new SchoolError(404, "not_found");
            }
            // An opened demo stays: idle ones go after 30 days.
            if ("demo" in target && target.demo)
              void touchDemo(options.pool, target.orgId).catch((error) =>
                request.log.error({ code: error?.code }, "Demo visit not kept"),
              );
            return route.handler({
              request,
              reply,
              actor,
              target,
              repository,
              services,
              pool: options.pool,
              db,
              live,
            });
          };
          return route.snapshot
            ? inSnapshot(options.pool, respond)
            : respond(options.pool);
        },
      });
  });
  return { live };
}

const orgParam = ({ params }: TargetInput) =>
  ({ kind: "org", orgId: params.org! }) as const;
/** The orgs above this one that this person can open, for a breadcrumb. */
async function openableAncestors(
  repository: SchoolRepository,
  actor: Actor,
  target: Extract<SchoolTarget, { kind: "org" }>,
) {
  const above = target.path.filter(
    (id, index) =>
      id !== target.orgId &&
      can(actor, "org.read", {
        kind: "org",
        orgId: id,
        path: target.path.slice(0, index + 1),
      }),
  );
  if (!above.length) return [];
  const { rows } = await repository.pool.query(
    "SELECT id,name FROM amp_orgs WHERE id=ANY($1::uuid[])",
    [above],
  );
  return above.flatMap((id) => rows.filter((row) => row.id === id));
}
const nextOffset = (
  rows: unknown[],
  page: { limit: number; offset: number },
) => (rows.length === page.limit ? page.offset + page.limit : null);

defineSchoolRoute({
  method: "GET",
  url: "/api/v1/school/orgs",
  action: "orgs.list",
  target: () => ({ kind: "self" }) as const,
  handler: async ({ actor, repository }) => ({
    orgs: await repository.myOrgs(actor.accountId),
  }),
});
/** The place switcher's one bounded read (docs/architecture/spaces.md). */
defineSchoolRoute({
  method: "GET",
  url: "/api/v1/school/places",
  action: "orgs.list",
  target: () => ({ kind: "self" }) as const,
  handler: async ({ actor, repository }) => readPlaces(repository, actor),
});
defineSchoolRoute({
  method: "GET",
  url: "/api/v1/school/orgs/:org",
  action: "org.read",
  target: orgParam,
  handler: async ({ actor, target, repository, pool }) => {
    const org = await repository.orgFor(actor.accountId, target.orgId);
    const person = actorPerson(actor, target);
    return {
      org: org && {
        ...org,
        // The caller's own name here, so a list of teachers can say "You".
        personName: person
          ? (((
              await pool.query(
                `SELECT ${adultNameSql()} AS name FROM amp_people p WHERE p.id=$1`,
                [person],
              )
            ).rows[0]?.name as string | undefined) ?? null)
          : null,
        can: canList({ actor, target }),
        teaches: actor.classes
          .filter((c) => c.role === "teacher" && c.path.includes(target.orgId))
          .map((c) => c.classId),
        ancestors: await openableAncestors(repository, actor, target),
      },
    };
  },
});
defineSchoolRoute({
  method: "GET",
  url: "/api/v1/school/orgs/:org/classes",
  action: "classes.read",
  target: orgParam,
  handler: async ({ request, actor, target, repository }) => {
    const page = pageSchema.parse(request.query);
    const { year } = classesQuerySchema.parse(request.query);
    const classes = await repository.classes(
      target.orgId,
      rosterScope(actor, target),
      page,
      year ?? null,
      actor.accountId,
    );
    return { classes, nextOffset: nextOffset(classes, page) };
  },
});
defineSchoolRoute({
  method: "POST",
  url: "/api/v1/school/orgs/:org/classes",
  action: "classes.create",
  target: orgParam,
  bodyLimit: 4096,
  handler: async ({ request, reply, actor, target, repository }) => {
    const person = actorPerson(actor, target);
    const created = await repository.createClass(
      target.orgId,
      request.body,
      person,
      // Someone who teaches here teaches the class they just made.
      actor.roles.find(
        (role) => role.role === "teacher" && target.path.includes(role.orgId),
      )?.personId,
      // Its pilot starts with it, on the pilot of whoever made it: no Start
      // to press (founder ruling 2026-11-15). A licensed school has none.
      async (client, klass) => {
        if (!person) return;
        await client.query(
          "SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
          [actor.accountId],
        );
        await joinTeacherPilot(client, actor.accountId, klass.id, person);
      },
    );
    // Its code, like every read's, only while its students can practice
    // (SPEC R14): a new class of an unlicensed school has none to give yet.
    const gate = await classPracticeGate(repository.pool, created.id);
    return reply.code(201).send({
      class: gate
        ? { ...created, joinCode: "", codeAvailable: false }
        : { ...created, codeAvailable: true },
    });
  },
});
defineSchoolRoute({
  method: "GET",
  url: "/api/v1/school/orgs/:org/students",
  action: "students.read",
  target: orgParam,
  handler: async ({ request, actor, target, repository }) => {
    const page = pageSchema.parse(request.query);
    const { status } = studentsQuerySchema.parse(request.query);
    const rows = await repository.students(
      target.orgId,
      rosterScope(actor, target),
      page,
      status ?? null,
    );
    const total = rows[0]?.total ?? 0;
    const students = rows.map(({ total: _total, ...student }) => student);
    return { students, total, nextOffset: nextOffset(rows, page) };
  },
});
defineSchoolRoute({
  method: "POST",
  url: "/api/v1/school/orgs/:org/students",
  action: "students.add",
  // A teacher adds to a class they teach; a whole-school add needs an admin.
  target: ({ params, body }) => {
    const classId = (body as { classId?: unknown } | null)?.classId;
    return typeof classId === "string"
      ? ({ kind: "class", orgId: params.org!, classId } as const)
      : ({ kind: "org", orgId: params.org! } as const);
  },
  bodyLimit: 4096,
  handler: async ({ request, reply, actor, target, repository }) => {
    const student = await repository.provisionStudent(
      target.orgId,
      request.body,
      actorPerson(actor, target),
    );
    // An address on a new student reaches any outside sign-in that's on.
    if ((request.body as { email?: unknown }).email)
      await repository.transaction((client) =>
        syncSsoCredentials(client, target.path[0]!),
      );
    return reply.code(201).send({ student });
  },
});

const classParam = ({ params }: TargetInput) =>
  ({ kind: "class", classId: params.class! }) as const;
defineSchoolRoute({
  method: "GET",
  url: "/api/v1/school/classes/:class/activity",
  action: "students.read",
  target: classParam,
  handler: async ({ request, target, pool }) => {
    const range = rangeSchema.parse(request.query);
    const roster = await classRoster(pool, target.classId);
    return { range, students: await totals(pool, roster, range) };
  },
});
defineSchoolRoute({
  method: "GET",
  url: "/api/v1/school/classes/:class/levels",
  action: "students.read",
  target: classParam,
  handler: async ({ request, target, pool }) => {
    const { on } = levelsQuerySchema.parse(request.query);
    const roster = await classRoster(pool, target.classId);
    return { on: on ?? null, students: await levels(pool, roster, on) };
  },
});
defineSchoolRoute({
  method: "GET",
  url: "/api/v1/school/students/:student/activity",
  action: "students.read",
  target: ({ params }) =>
    ({ kind: "student", personId: params.student! }) as const,
  handler: async ({ request, actor, target, pool }) => {
    const range = rangeSchema.parse(request.query);
    const roster = await studentRoster(pool, target.personId);
    const read = {
      range,
      totals: (await totals(pool, roster, range))[0] ?? null,
      days: await perDay(pool, roster, range),
      skills: await perSkill(pool, roster, range),
    };
    await recordStaffCheckin(pool, request.log, actor, target, "view");
    return read;
  },
});
defineSignInRoutes(defineSchoolRoute);
definePilotRoutes(defineSchoolRoute);

defineSetupRoutes(defineSchoolRoute);
defineTeacherRoutes(defineSchoolRoute);
defineLmsRoutes(defineSchoolRoute);
defineOrgRoutes(defineSchoolRoute);
defineStandingRoutes(defineSchoolRoute);
defineClassroomRoutes(defineSchoolRoute);
defineCurriculumRoutes(defineSchoolRoute);
defineGoogleClassroomRoutes(defineSchoolRoute);
defineRewardClassRoutes(defineSchoolRoute);
defineShareRoutes(defineSchoolRoute);
defineDemoRoutes(defineSchoolRoute);
defineLiveRoutes(defineSchoolRoute);
defineLiveStreamRoutes(defineSchoolRoute);
defineSignalRoutes(defineSchoolRoute);
