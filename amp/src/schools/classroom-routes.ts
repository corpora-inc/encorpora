import { workbookFilename, workbookDisposition } from "../workbook/filename.js";
import { recordStaffCheckin } from "../learning/checkins.js";
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import { rewardsAvailableFor } from "../rewards/availability.js";
import { actorPerson, can, type SchoolTarget } from "./authz.js";
import { recordEvent } from "./events.js";
import { REWARDS_START } from "../rewards/settings.js";
import { REWARDS_START_ON_SQL } from "../rewards/start-switch.js";
import {
  type Experience,
  marksQuerySchema,
  orgExperienceWriteSchema,
  saveMarksSchema,
  stackQuerySchema,
  stackWorkbookSchema,
} from "./classroom-contracts.js";
import {
  experienceView,
  orgGamesView,
  orgWeeklyTargetView,
  writeOrgWeeklyTarget,
  setLeftOff,
  setTeacherShown,
  writeExperience,
} from "./classroom-settings.js";
import {
  makeStudentWorkbook,
  marksView,
  saveStudentMarks,
  stackView,
  studentWorkbookPdf,
} from "./classroom-workbooks.js";
import { SchoolError } from "./contracts.js";
import { resolveStudentSession, studentBearer } from "./principal.js";
import type { defineSchoolRoute, SchoolServices } from "./routes.js";
import { studentBoard, studentBoards } from "./standings.js";

const CLASS = "/api/v1/school/classes/:class";
const orgParam = ({ params }: { params: Record<string, string> }) =>
  ({ kind: "org", orgId: params.org! }) as const;
const classParam = ({ params }: { params: Record<string, string> }) =>
  ({ kind: "class", classId: params.class! }) as const;
const studentOf = (request: { params: unknown }) =>
  (request.params as { student: string }).student;
const isId = (value: string) => z.uuid().safeParse(value).success;
function learningFrom(services: SchoolServices) {
  if (!services.learning)
    throw new SchoolError(503, "school_service_unavailable");
  return services.learning;
}

/** A class's experience, saying `rewards: true` where rewards are open to the
 * class (docs/rewards.md, "The adult's screens"). Every answer that replaces
 * the class's experience on screen carries it, so a change there never drops
 * it. */
async function withRewards(
  services: SchoolServices,
  target: SchoolTarget,
  experience: Promise<Experience>,
): Promise<Experience> {
  const view = await experience;
  return target.kind === "class" &&
    rewardsAvailableFor(services.rewards, target)
    ? { ...view, rewards: true }
    : view;
}

type OrgTarget = Extract<SchoolTarget, { kind: "org" }>;
/** Whether games are this place's to choose: rewards are open to it, and it
 * is a school or a district. A family's switch is its class's alone, so
 * nothing here speaks for a child from another family. Not before starts are
 * turned on: a server of the release before knows no school's word. */
async function gamesOffered(
  pool: Pool,
  services: SchoolServices,
  target: OrgTarget,
) {
  if (!rewardsAvailableFor(services.rewards, { classId: "", ...target }))
    return false;
  const { rows } = await pool.query(
    `SELECT kind<>'family' AND ${REWARDS_START_ON_SQL} AS offered FROM amp_orgs WHERE id=$1`,
    [target.orgId],
  );
  return rows[0]?.offered === true;
}
async function withGames(
  pool: Pool,
  services: SchoolServices,
  target: OrgTarget,
  offered: boolean,
  view: Experience,
): Promise<Experience> {
  if (!offered) return view;
  const { school } = services.rewardsStart ?? REWARDS_START;
  return { ...view, games: await orgGamesView(pool, target, school) };
}

/** Called once by `routes.ts`, which owns the table these join. */
export function defineClassroomRoutes(define: typeof defineSchoolRoute) {
  /* Student experience: one view at any scope, and each scope writes its own. */
  define({
    method: "GET",
    url: "/api/v1/school/orgs/:org/experience",
    action: "settings.read",
    target: orgParam,
    handler: async ({ actor, target, pool, services }) =>
      withGames(
        pool,
        services,
        target,
        await gamesOffered(pool, services, target),
        await experienceView(pool, actor, target),
      ),
  });
  define({
    method: "POST",
    url: "/api/v1/school/orgs/:org/experience",
    action: "settings.write",
    target: orgParam,
    bodyLimit: 1024,
    handler: async ({ request, actor, target, repository, pool, services }) => {
      const offered = await gamesOffered(pool, services, target);
      const { values, locks } = orgExperienceWriteSchema.parse(request.body);
      if (
        !offered &&
        (values?.games !== undefined || locks?.games !== undefined)
      )
        throw new SchoolError(404, "not_found");
      const saved = await writeExperience(
        repository,
        actor,
        target,
        request.body,
        actorPerson(actor, target),
      );
      return withGames(pool, services, target, offered, saved);
    },
  });
  /* A school's weekly practice target, which its classes follow unless they
     set their own (term-grades.ts). */
  define({
    method: "GET",
    url: "/api/v1/school/orgs/:org/weekly-target",
    action: "settings.read",
    target: orgParam,
    handler: ({ actor, target, pool }) =>
      orgWeeklyTargetView(pool, actor, target),
  });
  define({
    method: "POST",
    url: "/api/v1/school/orgs/:org/weekly-target",
    action: "settings.write",
    target: orgParam,
    bodyLimit: 256,
    handler: ({ request, actor, target, repository }) =>
      writeOrgWeeklyTarget(
        repository,
        actor,
        target,
        request.body,
        actorPerson(actor, target),
      ),
  });
  define({
    method: "GET",
    url: `${CLASS}/experience`,
    action: "settings.read",
    target: classParam,
    handler: ({ actor, target, pool, services }) =>
      withRewards(services, target, experienceView(pool, actor, target)),
  });
  define({
    method: "POST",
    url: `${CLASS}/experience`,
    action: "settings.write",
    target: classParam,
    bodyLimit: 1024,
    handler: ({ request, actor, target, repository, services }) =>
      withRewards(
        services,
        target,
        writeExperience(
          repository,
          actor,
          target,
          request.body,
          actorPerson(actor, target),
        ),
      ),
  });
  /* A teacher's own line on the class's map and board. Anyone who reads these
     settings may ask; only a teacher of the class who practices changes it. */
  define({
    method: "POST",
    url: `${CLASS}/experience/me`,
    action: "settings.read",
    target: classParam,
    bodyLimit: 1024,
    handler: ({ request, actor, target, repository, services }) =>
      withRewards(
        services,
        target,
        setTeacherShown(repository, actor, target, request.body),
      ),
  });
  define({
    method: "POST",
    url: `${CLASS}/students/:student/standings`,
    action: "settings.write",
    target: classParam,
    bodyLimit: 1024,
    handler: ({ request, actor, target, repository, services }) =>
      withRewards(
        services,
        target,
        setLeftOff(
          repository,
          actor,
          target,
          studentOf(request),
          request.body,
          actorPerson(actor, target),
        ),
      ),
  });

  /* The workbook stack. */
  define({
    method: "GET",
    url: `${CLASS}/workbooks`,
    action: "workbooks.read",
    target: classParam,
    handler: ({ request, actor, target, pool, services }) =>
      stackView(
        pool,
        target,
        can(actor, "workbooks.write", target) && !!services.learning,
        services.renderer,
        stackQuerySchema.parse(request.query),
      ),
  });
  define({
    method: "GET",
    url: `${CLASS}/workbooks/marks`,
    action: "workbooks.read",
    target: classParam,
    handler: ({ request, actor, target, pool }) =>
      marksView(
        pool,
        target.classId,
        marksQuerySchema.parse(request.query),
        can(actor, "workbooks.write", target),
      ),
  });
  define({
    method: "POST",
    url: `${CLASS}/students/:student/workbooks`,
    action: "workbooks.write",
    target: classParam,
    bodyLimit: 1024,
    handler: async ({ request, reply, actor, target, pool, services }) => {
      const student = studentOf(request);
      const made = await makeStudentWorkbook(
        pool,
        learningFrom(services),
        target,
        student,
        stackWorkbookSchema.parse(request.body),
      );
      // A workbook made for one student is work assigned to them.
      if (made.status === 201)
        await recordStaffCheckin(
          pool,
          request.log,
          actor,
          { ...target, personId: student },
          "assign",
        );
      return reply.code(made.status).send(made.body);
    },
  });
  define({
    method: "GET",
    url: `${CLASS}/students/:student/workbooks/:workbook/pdf`,
    action: "workbooks.read",
    target: classParam,
    handler: async ({ request, reply, target, pool, services }) => {
      const { workbook } = request.params as { workbook: string };
      if (!isId(workbook)) throw new SchoolError(404, "not_found");
      const { format } = z
        .strictObject({ format: z.enum(["Letter", "A4"]).optional() })
        .parse(request.query);
      const {
        pdf,
        record,
        format: used,
        learnerName,
      } = await studentWorkbookPdf(
        pool,
        learningFrom(services),
        services.renderer,
        request.log,
        services.origin,
        target,
        studentOf(request),
        workbook,
        format,
      );
      return reply
        .type("application/pdf")
        .header(
          "Content-Disposition",
          workbookDisposition(
            workbookFilename(record, learnerName, "pdf", used),
          ),
        )
        .send(pdf);
    },
  });
  define({
    method: "POST",
    url: `${CLASS}/students/:student/workbooks/:workbook/marks`,
    action: "workbooks.write",
    target: classParam,
    bodyLimit: 16 * 1024,
    handler: async ({ request, actor, target, pool, services }) => {
      const { workbook } = request.params as { workbook: string };
      if (!isId(workbook)) throw new SchoolError(404, "not_found");
      const { entries } = saveMarksSchema.parse(request.body);
      const student = studentOf(request);
      const saved = await saveStudentMarks(
        pool,
        learningFrom(services),
        target.classId,
        student,
        workbook,
        entries,
      );
      if (saved.recorded)
        await recordStaffCheckin(
          pool,
          request.log,
          actor,
          { ...target, personId: student },
          "score",
        );
      if (saved.recorded)
        await recordEvent(pool, {
          orgId: target.orgId,
          actorPersonId: actorPerson(actor, target),
          action: "workbook.marked",
          targetKind: "person",
          targetId: student,
          detail: { after: { workbookId: workbook, marks: saved.recorded } },
        });
      return saved;
    },
  });
}

/** A student's own boards: their token is the credential, and a staff or parent
 * sign-in is never a student's. */
export function registerStudentStandings(scope: FastifyInstance, pool: Pool) {
  const student = async (request: { headers: { authorization?: string } }) => {
    const token = studentBearer(request);
    const session = token && (await resolveStudentSession(pool, token));
    if (!session) throw new SchoolError(401, "sign_in_required");
    return session.personId;
  };
  scope.get("/api/v1/school/student/standings", async (request) => ({
    boards: await studentBoards(pool, await student(request)),
  }));
  scope.get("/api/v1/school/student/standings/:class", async (request) => {
    const personId = await student(request);
    const { class: classId } = request.params as { class: string };
    if (!isId(classId)) throw new SchoolError(404, "not_found");
    return studentBoard(pool, personId, classId);
  });
}
