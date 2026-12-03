import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Pool } from "pg";
import { z } from "zod";
import type { AccountMail, LinkedMessage } from "../email/email.js";
import { fixedWindow } from "../server/rate-limits.js";
import { forgedPost } from "../schools/request-origin.js";
import { limited } from "../schools/sign-in-routes.js";
import { INQUIRY_MAILBOX } from "../schools/share-routes.js";
import { stateNames } from "../web/us-states.js";
import {
  applicantRoles,
  applyingFor,
  sectors,
  startWhen,
  STUDY_MAIL_TEMPLATE,
  studyApplicationSchema,
  studyBands,
  studyDevices,
  studyProof,
  studyTests,
  testFrequency,
  weeklyMinutes,
  willingness,
  type StudyApplicationRow,
} from "./school-application.js";

/** Applications per network address per hour: a school applies once, a
 * district for a few of its schools. */
export const APPLICATIONS_PER_ADDRESS = 5;
/** Notices to the mailbox per hour, from everyone. Past it, applications are
 * still saved and only the notices stop. */
export const APPLICATION_NOTICES_PER_HOUR = 60;
/** Applicant confirmations per hour, from everyone. The address is typed, not
 * confirmed, so the mail says nothing anyone typed, goes to one address at
 * most once a day, and stops altogether past this. */
export const APPLICANT_MAILS_PER_HOUR = 60;

/** The applicant's confirmation (`study-application-v1`): fixed words only,
 * so the form can't be used to send anyone a message of someone else's. */
export function studyApplicantMail(origin: string): LinkedMessage {
  return {
    subject: "We have your application",
    text: [
      "Thank you for applying to the AMP study. We read every application and will reply.",
      "Places are limited. We choose schools that can take part fully: rostering students, a data agreement, and de-identified scores from a math test the school already gives. A lottery decides which start first, and which start later.",
      "To add anything, write to support@corpora.inc.",
      // The proof last, with the research it rests on as the one link.
      studyProof,
    ].join("\n\n"),
    url: `${origin}/research`,
    action: "Read the research",
  };
}

const named = <T extends Record<string, string>>(
  choices: T,
  picked: readonly string[],
) => picked.map((key) => choices[key] ?? key).join(", ");

/** The notice to the company mailbox, with every answer: where Talk to us and
 * the pilot list send theirs, so every lead arrives in one place. */
export function studyApplicationNotice(
  application: StudyApplicationRow,
  saved: { id: string; returning: boolean },
  origin: string,
): LinkedMessage {
  const a = application;
  return {
    subject: `${saved.returning ? "Study application updated" : "Study application"}: ${a.institution} (${a.state}), ${a.students.toLocaleString("en-US")} students`,
    text: [
      `${a.name} <${a.email}>${a.phone ? `, ${a.phone}` : ""}, ${applicantRoles[a.role]}, ${saved.returning ? "updated their application" : "applied"} for ${applyingFor[a.applyingFor].toLowerCase()}.`,
      [
        `School or district: ${a.institution}, ${stateNames[a.state] ?? a.state}, ${sectors[a.sector]}`,
        `Grades: ${named(studyBands, a.bands)}`,
        `Students: ${a.students}, math teachers: ${a.teachers}`,
        `Program now: ${a.program}`,
        `Minutes a week: ${weeklyMinutes[a.minutes]}`,
        `Devices: ${studyDevices[a.devices]}`,
        `Tests: ${named(studyTests, a.tests)}, ${testFrequency[a.frequency].toLowerCase()}`,
        `Shares de-identified scores: ${willingness[a.shareScores]}`,
        `Some classes start later: ${willingness[a.startLater]}`,
        `Can sign: ${a.canSign ? "Yes" : `No${a.signer ? `. Who signs: ${a.signer}` : ""}`}`,
        `Could start: ${startWhen[a.start]}`,
      ].join("\n"),
      `Why: ${a.why}`,
      `Application ${saved.id}`,
    ].join("\n\n"),
    url: `${origin}/schools/study`,
    action: "Open the application page",
  };
}

/** Adds or updates one application, by address and school or district. Says
 * whether it was there already, whether this address had a confirmation in
 * the last day, and whether the confirmation's template is approved. */
export async function saveStudyApplication(
  pool: Pick<Pool, "query">,
  application: StudyApplicationRow,
  accountId: string | null,
) {
  const a = application;
  const { rows } = await pool.query<{
    id: string;
    returning: boolean;
    mailed_recently: boolean;
    approved: boolean;
  }>(
    `WITH saved AS (
       INSERT INTO amp_school_study_applications
         (account_id,name,role,email,phone,applying_for,institution,state,sector,bands,
          students,teachers,program,minutes,devices,tests,test_frequency,share_scores,
          start_later,can_sign,signer,start_when,why)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
       ON CONFLICT ((lower(email)),(lower(institution))) DO UPDATE SET
         account_id=COALESCE(EXCLUDED.account_id,amp_school_study_applications.account_id),
         name=EXCLUDED.name, role=EXCLUDED.role, email=EXCLUDED.email, phone=EXCLUDED.phone,
         applying_for=EXCLUDED.applying_for, institution=EXCLUDED.institution,
         state=EXCLUDED.state, sector=EXCLUDED.sector, bands=EXCLUDED.bands,
         students=EXCLUDED.students, teachers=EXCLUDED.teachers, program=EXCLUDED.program,
         minutes=EXCLUDED.minutes, devices=EXCLUDED.devices, tests=EXCLUDED.tests,
         test_frequency=EXCLUDED.test_frequency, share_scores=EXCLUDED.share_scores,
         start_later=EXCLUDED.start_later, can_sign=EXCLUDED.can_sign, signer=EXCLUDED.signer,
         start_when=EXCLUDED.start_when, why=EXCLUDED.why, updated_at=now()
       RETURNING id,(xmax <> 0) AS returning
     )
     SELECT saved.id,saved.returning,
       EXISTS(SELECT 1 FROM amp_school_study_applications m
         WHERE lower(m.email)=lower($4) AND m.applicant_mailed_at>now()-interval '1 day') AS mailed_recently,
       EXISTS(SELECT 1 FROM amp_mail_template_approvals t
         WHERE t.template_version=$24) AS approved
     FROM saved`,
    [
      accountId,
      a.name,
      a.role,
      a.email,
      a.phone ?? null,
      a.applyingFor,
      a.institution,
      a.state,
      a.sector,
      a.bands,
      a.students,
      a.teachers,
      a.program,
      a.minutes,
      a.devices,
      a.tests,
      a.frequency,
      a.shareScores,
      a.startLater,
      a.canSign,
      a.canSign ? null : (a.signer ?? null),
      a.start,
      a.why,
      STUDY_MAIL_TEMPLATE,
    ],
  );
  return rows[0]!;
}

/** The signed-in account that applied, or null: a visitor signed out, a
 * student's token or a session that ended all apply as anyone. */
async function applicantAccount(
  request: FastifyRequest,
  authenticate: ((request: FastifyRequest) => Promise<string>) | undefined,
) {
  if (!authenticate || !request.headers.authorization) return null;
  try {
    return await authenticate(request);
  } catch {
    // Applying needs no sign-in: an answer without an account is still one.
    return null;
  }
}

/** Public: the application on `/schools/study`. */
export async function registerSchoolApplicationRoutes(
  app: FastifyInstance,
  options: {
    pool: Pick<Pool, "query">;
    /** Every origin AMP's pages are served from (request-origin.ts). */
    origins: readonly string[];
    origin: string;
    mail?: AccountMail;
    authenticate?: (request: FastifyRequest) => Promise<string>;
  },
) {
  const hourly = fixedWindow(60 * 60_000);
  await app.register(async (scope) => {
    scope.addHook("onRequest", async (request, reply) => {
      reply
        .header("Cache-Control", "no-store")
        .header("X-Content-Type-Options", "nosniff");
      if (forgedPost(request, options.origins, true))
        return reply.code(403).send({ error: "request_origin_invalid" });
    });
    scope.setErrorHandler((error, request, reply) => {
      if (error instanceof z.ZodError)
        return reply.code(400).send({ error: "invalid_study_application" });
      const status = (error as { statusCode?: number }).statusCode ?? 500;
      if (status === 429)
        return reply.code(429).send({ error: "too_many_requests" });
      if (status >= 400 && status < 500)
        return reply.code(status).send({ error: "invalid_study_application" });
      // The code only: a database error's detail can quote the row.
      request.log.error(
        { code: (error as { code?: string }).code ?? null },
        "Study application not saved",
      );
      return reply.code(503).send({ error: "study_application_unavailable" });
    });
    scope.post(
      "/api/v1/research/school-application",
      { ...limited, bodyLimit: 16384 },
      async (request, reply) => {
        const {
          website,
          understood: _understood,
          ...application
        } = studyApplicationSchema.parse(request.body);
        if (website) return reply.code(204).send();
        if (
          !hourly.consume(`address:${request.ip}`, APPLICATIONS_PER_ADDRESS)
        ) {
          reply.header("Retry-After", 3600);
          return reply.code(429).send({ error: "too_many_requests" });
        }
        const accountId = await applicantAccount(request, options.authenticate);
        const saved = await saveStudyApplication(
          options.pool,
          application,
          accountId,
        );
        // The application is saved; a mail that doesn't send loses nothing.
        // Each one sent is recorded on it, so the read shows any that didn't.
        const deliver = async (
          to: string,
          message: LinkedMessage,
          what: string,
          record: () => Promise<unknown>,
        ) => {
          try {
            await options.mail!(to, message);
          } catch (error) {
            console.error(`[research] study ${what} not sent`, {
              id: saved.id,
              message: (error as Error).message,
            });
            return;
          }
          await record().catch((error: Error) =>
            console.error(`[research] study ${what} sent, not recorded`, {
              id: saved.id,
              message: error.message,
            }),
          );
        };
        if (
          options.mail &&
          hourly.consume("notices", APPLICATION_NOTICES_PER_HOUR)
        )
          await deliver(
            INQUIRY_MAILBOX,
            studyApplicationNotice(application, saved, options.origin),
            "application notice",
            () =>
              options.pool.query(
                "UPDATE amp_school_study_applications SET notice_sent_at=now() WHERE id=$1",
                [saved.id],
              ),
          );
        if (
          options.mail &&
          saved.approved &&
          !saved.mailed_recently &&
          hourly.consume("applicant-mails", APPLICANT_MAILS_PER_HOUR)
        )
          await deliver(
            application.email,
            studyApplicantMail(options.origin),
            "applicant mail",
            () =>
              options.pool.query(
                "UPDATE amp_school_study_applications SET applicant_mail='sent',applicant_mailed_at=now() WHERE id=$1",
                [saved.id],
              ),
          );
        return reply.code(204).send();
      },
    );
  });
}
