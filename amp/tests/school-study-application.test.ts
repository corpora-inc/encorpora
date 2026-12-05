import assert from "node:assert/strict";
import { test } from "node:test";
import type { FastifyRequest } from "fastify";
import type { Pool } from "pg";
import {
  pipelineCommandSchema,
  templateApprovalSchema,
} from "../src/acquisition/pipeline.js";
import { linkedEmail, type LinkedMessage } from "../src/email/email.js";
import {
  APPLICANT_MAILS_PER_HOUR,
  APPLICATIONS_PER_ADDRESS,
  registerSchoolApplicationRoutes,
  studyApplicantMail,
} from "../src/research/school-application-routes.js";
import {
  STUDY_MAIL_TEMPLATE,
  studyApplicationSchema,
  studyLabels,
  studyPage,
} from "../src/research/school-application.js";
import { INQUIRY_MAILBOX } from "../src/schools/share-routes.js";
import { buildApp } from "../src/server/app.js";
import type { Repository } from "../src/server/repository.js";

type Mail = { to: string; subject: string; text: string };
const ORIGIN = "https://amp.example";

/** The route with the database and mail captured. `approved`: the
 * confirmation's template has the founder's go; `recently`: this address had
 * a confirmation in the last day. */
async function app(
  options: {
    mail?: boolean;
    failMail?: boolean;
    approved?: boolean;
    recently?: boolean;
    account?: string | null;
  } = {},
) {
  const queries: { sql: string; values: unknown[] }[] = [];
  const sent: Mail[] = [];
  const server = buildApp({
    repository: {} as Repository,
    authenticate: async () => {
      throw Object.assign(new Error("unused"), { statusCode: 401 });
    },
  });
  await registerSchoolApplicationRoutes(server, {
    pool: {
      query: async (sql: string, values: unknown[]) => {
        queries.push({ sql, values });
        return {
          rows: [
            {
              id: "00000000-0000-4000-8000-0000000000a1",
              returning: false,
              mailed_recently: options.recently ?? false,
              approved: options.approved ?? false,
            },
          ],
        };
      },
    } as unknown as Pool,
    origins: [ORIGIN],
    origin: ORIGIN,
    authenticate: async (request: FastifyRequest) => {
      if (options.account === undefined || options.account === null)
        throw Object.assign(new Error("signed out"), { statusCode: 401 });
      assert.equal(request.headers.authorization, "Bearer fixture");
      return options.account;
    },
    ...(options.mail === false
      ? {}
      : {
          mail: async (to: string, { subject, text }: LinkedMessage) => {
            if (options.failMail) throw new Error("mail down");
            sent.push({ to, subject, text });
          },
        }),
  });
  return { server, queries, sent };
}

const application = {
  name: "Fixture Leader",
  role: "school-leader",
  email: "leader@fixture.example",
  phone: "+1 202 555 0100",
  applyingFor: "school",
  institution: "Fixture Middle School",
  state: "GA",
  sector: "public",
  bands: ["6-8", "3-5", "6-8"],
  students: 240,
  teachers: 4,
  program: "A fixture textbook",
  minutes: "60-90",
  devices: "one-each",
  tests: ["state", "map"],
  frequency: "three-plus",
  shareScores: "yes",
  startLater: "maybe",
  canSign: false,
  signer: "Our principal",
  start: "2027-01",
  why: "Our students arrive years apart.\n\nWe want each at their own level.",
};
const post = (
  server: Awaited<ReturnType<typeof app>>["server"],
  body: unknown,
  {
    ip = "198.51.100.7",
    origin = ORIGIN,
    authorization,
  }: { ip?: string; origin?: string; authorization?: string } = {},
) =>
  server.inject({
    method: "POST",
    url: "/api/v1/research/school-application",
    payload: body as object,
    remoteAddress: ip,
    headers: { origin, ...(authorization ? { authorization } : {}) },
  });
const saves = (queries: { sql: string; values: unknown[] }[]) =>
  queries.filter((query) =>
    query.sql.includes("INSERT INTO amp_school_study_applications"),
  );

test("an application is saved and the company mailbox gets every answer", async () => {
  const { server, queries, sent } = await app();
  const response = await post(server, application);
  assert.equal(response.statusCode, 204);
  const [saved] = saves(queries);
  assert.ok(saved);
  // Signed out: no account. Grades and tests once each, in the order offered.
  assert.equal(saved.values[0], null);
  assert.deepEqual(saved.values[9], ["3-5", "6-8"]);
  assert.deepEqual(saved.values[15], ["map", "state"]);
  assert.equal(saved.values[20], "Our principal");
  assert.equal(saved.values[23], STUDY_MAIL_TEMPLATE);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.to, INQUIRY_MAILBOX);
  assert.equal(
    sent[0]!.subject,
    "Study application: Fixture Middle School (GA), 240 students",
  );
  for (const line of [
    /Fixture Leader <leader@fixture\.example>, \+1 202 555 0100, School leader, applied for a school\./,
    /School or district: Fixture Middle School, Georgia, Public/,
    /Grades: 3–5, 6–8/,
    /Tests: MAP Growth, State test only, three or more times/,
    /Shares de-identified scores: Yes/,
    /Some classes could start later: Maybe/,
    /Can sign: No\. Who signs: Our principal/,
    /Could start: January 2027/,
    /Why: Our students arrive years apart\./,
  ])
    assert.match(sent[0]!.text, line);
  // The notice that went is recorded on the application.
  assert.ok(
    queries.some((query) => query.sql.includes("SET notice_sent_at=now()")),
  );
  await server.close();
});

test("the applicant gets no mail until the founder approves its template", async () => {
  const { server, queries, sent } = await app({ approved: false });
  assert.equal((await post(server, application)).statusCode, 204);
  assert.deepEqual(
    sent.map((mail) => mail.to),
    [INQUIRY_MAILBOX],
  );
  assert.ok(
    !queries.some((query) => query.sql.includes("applicant_mail='sent'")),
  );
  await server.close();
});

test("approved, the applicant's confirmation is fixed words, once a day", async () => {
  const { server, queries, sent } = await app({ approved: true });
  assert.equal((await post(server, application)).statusCode, 204);
  const mine = sent.filter((mail) => mail.to === application.email);
  assert.equal(mine.length, 1);
  const fixed = studyApplicantMail(ORIGIN);
  assert.equal(mine[0]!.subject, "We have your application");
  assert.equal(mine[0]!.text, fixed.text);
  // Nothing anyone typed: the form can't carry a message to an address.
  for (const typed of [
    application.name,
    application.institution,
    application.program,
    application.signer,
    "years apart",
  ])
    assert.ok(!mine[0]!.text.includes(typed), typed);
  assert.ok(
    queries.some((query) => query.sql.includes("applicant_mail='sent'")),
  );
  await server.close();

  const again = await app({ approved: true, recently: true });
  assert.equal((await post(again.server, application)).statusCode, 204);
  assert.deepEqual(
    again.sent.map((mail) => mail.to),
    [INQUIRY_MAILBOX],
  );
  await again.server.close();
});

test("past the hourly limit, applicants' confirmations stop", async () => {
  const { server, sent } = await app({ approved: true });
  for (let i = 0; i < APPLICANT_MAILS_PER_HOUR + 2; i++)
    assert.equal(
      (
        await post(
          server,
          { ...application, email: `a${i}@fixture.example` },
          { ip: `198.51.${Math.floor(i / 4)}.${i % 4}` },
        )
      ).statusCode,
      204,
    );
  assert.equal(
    sent.filter((mail) => mail.to !== INQUIRY_MAILBOX).length,
    APPLICANT_MAILS_PER_HOUR,
  );
  await server.close();
});

test("the applicant's mail says what is true, and nothing it may not", () => {
  const text = studyApplicantMail(ORIGIN).text;
  assert.equal(
    text,
    [
      "Thank you for applying to take part in AMP’s research. We’ll get back to you.",
      "To add anything, write to support@corpora.inc.",
      "Meets ESSA Tier 4. Our logic model is published.",
    ].join("\n\n"),
  );
  // Nothing of how the study will work, or when: its design isn't settled.
  for (const page of [
    text,
    JSON.stringify(studyPage),
    JSON.stringify(studyLabels),
  ])
    assert.doesNotMatch(
      page,
      /certif|universit|guarantee|\$\d|lottery|limited|take part fully|rostering|January 2027|begins/i,
    );
  const email = linkedEmail(ORIGIN, studyApplicantMail(ORIGIN));
  assert.match(email.html, /^<!doctype html>/);
  // The proof, then the research it rests on.
  assert.match(email.text, /published\.\n\nhttps:\/\/amp\.example\/research\n/);
  assert.match(email.html, /Read the research/);
});

test("a signed-in applicant's account is kept with the application", async () => {
  const { server, queries } = await app({ account: "amp|teacher" });
  await post(server, application, { authorization: "Bearer fixture" });
  assert.equal(saves(queries)[0]!.values[0], "amp|teacher");
  await server.close();
  // A sign-in that doesn't hold still applies, as anyone.
  const ended = await app({ account: null });
  assert.equal(
    (await post(ended.server, application, { authorization: "Bearer gone" }))
      .statusCode,
    204,
  );
  assert.equal(saves(ended.queries)[0]!.values[0], null);
  await ended.server.close();
});

test("a filled trap field is thanked and nothing is saved or sent", async () => {
  const { server, queries, sent } = await app({ approved: true });
  const response = await post(server, {
    ...application,
    website: "spam.example",
  });
  assert.equal(response.statusCode, 204);
  assert.equal(queries.length, 0);
  assert.equal(sent.length, 0);
  await server.close();
});

test("an application needs its answers, and only them", async () => {
  const { server, queries } = await app();
  for (const body of [
    { ...application, shareScores: undefined },
    { ...application, email: "not-an-address" },
    { ...application, bands: [] },
    { ...application, tests: [] },
    { ...application, students: 0 },
    { ...application, state: "ZZ" },
    { ...application, sector: "moon" },
    { ...application, phone: "call me" },
    { ...application, name: "two\nlines" },
    { ...application, why: "" },
    { ...application, to: "anyone@example.com" },
  ]) {
    const response = await post(server, body);
    assert.equal(response.statusCode, 400, JSON.stringify(body));
    assert.deepEqual(await response.json(), {
      error: "invalid_study_application",
    });
  }
  assert.equal(queries.length, 0);
  // Who signs is kept only when the applicant can't.
  const { signer: _signer, phone: _phone, ...lean } = application;
  assert.ok(
    studyApplicationSchema.safeParse({ ...lean, canSign: true }).success,
  );
  await server.close();
});

test("another site can't post the application", async () => {
  const { server, queries } = await app();
  const response = await post(server, application, {
    origin: "https://elsewhere.example",
  });
  assert.equal(response.statusCode, 403);
  assert.equal(queries.length, 0);
  await server.close();
});

test("one network address is limited per hour", async () => {
  const { server } = await app();
  for (let i = 0; i < APPLICATIONS_PER_ADDRESS; i++)
    assert.equal(
      (await post(server, { ...application, email: `p${i}@fixture.example` }))
        .statusCode,
      204,
    );
  assert.equal((await post(server, application)).statusCode, 429);
  assert.equal(
    (await post(server, application, { ip: "198.51.100.8" })).statusCode,
    204,
  );
  await server.close();
});

test("the application is kept when mail can't send, or there is none", async () => {
  for (const options of [{ failMail: true, approved: true }, { mail: false }]) {
    const { server, queries } = await app(options);
    assert.equal((await post(server, application)).statusCode, 204);
    assert.equal(saves(queries).length, 1);
    // Nothing is recorded as sent that wasn't.
    assert.ok(
      !queries.some((query) =>
        /notice_sent_at=now\(\)|applicant_mail='sent'/.test(query.sql),
      ),
    );
    await server.close();
  }
});

test("the founder's go for the confirmation is recorded like any template's", () => {
  const command = {
    action: "approve-template",
    templateVersion: STUDY_MAIL_TEMPLATE,
    reference: "Founder, 2026-12-03",
  };
  assert.ok(templateApprovalSchema.safeParse(command).success);
  assert.ok(pipelineCommandSchema.safeParse(command).success);
  assert.ok(
    !templateApprovalSchema.safeParse({
      ...command,
      templateVersion: "study-application-v0",
    }).success,
  );
});
