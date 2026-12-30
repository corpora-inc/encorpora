import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { assertTestDatabaseTarget } from "../scripts/test-database-preflight.js";
import { classInsights } from "../src/ai/insights/class.js";
import { skills } from "../src/curriculum/catalog.js";
import { explainService } from "../src/ai/explain/service.js";
import { noUsage } from "../src/ai/models.js";
import { generateProblem } from "../src/math/engine.js";
import { registerSchoolRoutes } from "../src/schools/routes.js";
import { SchoolRepository } from "../src/schools/repository.js";
import { buildApp } from "../src/server/app.js";
import { refuseStudentTokens } from "../src/server/auth.js";
import { ensureFamilyClass } from "../src/family/family-class.js";
import { ApiError, PostgresRepository } from "../src/server/repository.js";

/* A school decides about AI help for its students: district, school, class,
   with a lock from above (docs/ai-help.md). Every name is made up. */
test(
  "AI help is on for students until their district, school or class turns it off",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    assertTestDatabaseTarget(url);
    const schema = `amp_ai_school_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query(`CREATE SCHEMA ${schema}`);
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    await migrate(scoped.href);
    const repository = new PostgresRepository(scoped.href, {
      development: true,
    });
    const db = repository.pool;
    const schools = new SchoolRepository(db);
    const authenticate = refuseStudentTokens(async (request) => {
      const header = request.headers.authorization;
      if (header?.startsWith("Bearer amp|")) return header.slice(7);
      throw new ApiError(401, "Sign in to continue");
    });
    const asked: string[] = [];
    const app = buildApp({
      repository,
      authenticate,
      development: true,
      explain: explainService({
        pool: db,
        repository,
        client: {
          ask: async (request) => {
            asked.push(JSON.stringify(request));
            return {
              ok: true,
              value: { text: "Join both groups.", next: [] } as never,
              costMicros: 500,
              usage: noUsage,
              ms: 10,
            };
          },
        },
        config: {
          audience: "all",
          dailyBudgetMicros: 1_000_000,
          models: {
            explain: "claude-haiku-5-5",
            insights: "claude-sonnet-5-5",
          },
        },
      }),
    });
    const prompts: string[] = [];
    let refuse = false;
    await registerSchoolRoutes(app, {
      pool: db,
      authenticate,
      services: {
        secret: randomUUID(),
        origin: "",
        classInsights: classInsights({
          pool: db,
          config: {
            audience: "all",
            dailyBudgetMicros: 1_000_000,
            models: {
              explain: "claude-sonnet-4-6",
              insights: "claude-sonnet-4-6",
            },
          },
          client: {
            ask: async (request) => {
              prompts.push(JSON.stringify([request.system, request.messages]));
              if (refuse)
                return {
                  ok: false,
                  reason: "refused",
                  costMicros: 12,
                  usage: noUsage,
                  ms: 12,
                };
              return {
                ok: true,
                value: request.schema.parse({
                  try: "Count them.",
                  listen: "One number for each item.",
                }),
                costMicros: 10,
                usage: noUsage,
                ms: 12,
              };
            },
          },
        }),
      },
    });
    await app.ready();
    t.after(async () => {
      await app.close();
      await repository.close();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    });
    const post = async (path: string, token: string, payload: object) => {
      const response = await app.inject({
        method: "POST",
        url: `/api/v1/${path}`,
        headers: { authorization: `Bearer ${token}` },
        payload,
      });
      return { status: response.statusCode, body: response.json() };
    };

    const district = await schools.createOrg(
      {
        kind: "district",
        name: "Riverbend District",
        timezone: "America/New_York",
      },
      {
        version: "fixture-1",
        signerName: "Fixture Signer",
        signerTitle: "Superintendent",
      },
    );
    const school = await schools.createOrg({
      kind: "school",
      name: "Alder Street School",
      parentId: district.id,
    });
    await schools.issueLicense({
      orgId: district.id,
      seats: 50,
      endsAt: new Date(Date.now() + 365 * 86_400_000).toISOString(),
    });
    const period = await schools.createClass(school.id, { name: "Grade 5" });
    const support = await schools.createClass(school.id, { name: "Support" });
    const districtAdmin = `amp|district-${randomUUID()}`;
    await schools.addStaff({
      orgId: district.id,
      role: "admin",
      givenName: "Dana",
      accountId: districtAdmin,
    });
    const teacher = `amp|teacher-${randomUUID()}`;
    await schools.addStaff({
      orgId: school.id,
      role: "teacher",
      givenName: "Grace",
      accountId: teacher,
      classId: period.id,
    });
    const supportTeacher = `amp|teacher-${randomUUID()}`;
    await schools.addStaff({
      orgId: school.id,
      role: "teacher",
      givenName: "Oren",
      accountId: supportTeacher,
      classId: support.id,
    });
    const enroll = async (givenName: string) => {
      const student = await schools.provisionStudent(school.id, {
        givenName,
        familyName: "Quillfeather",
        gradeLevel: 5,
        classId: period.id,
      });
      const { token } = await schools.issueStudentSession({
        personId: student.personId,
        mode: "shared",
      });
      return { ...student, token };
    };
    const ada = await enroll("Zebulon");
    const both = await enroll("Ione");
    await db.query(
      `INSERT INTO amp_enrollments(id,class_id,person_id,role,begin_on)
       SELECT gen_random_uuid(),$1,$2,'student',begin_on FROM amp_enrollments WHERE person_id=$2 LIMIT 1`,
      [support.id, both.personId],
    );

    /** Answers one problem wrong, then taps the question. */
    const tap = async (student: typeof ada) => {
      const made = generateProblem("missing-start-story", "check-1");
      const problemId = randomUUID();
      await db.query(
        "INSERT INTO amp_instances(id,learner_id,content) VALUES($1,$2,$3)",
        [
          problemId,
          student.learnerId,
          { ...made, public: { ...made.public, id: problemId } },
        ],
      );
      const base = `learners/${student.learnerId}`;
      const answered = await post(`${base}/attempts`, student.token, {
        problemId,
        requestId: randomUUID(),
        response: "8",
      });
      assert.equal(answered.status, 200, JSON.stringify(answered.body));
      const told = await post(`${base}/explain`, student.token, {
        problemId,
        ask: { question: "why-wrong" },
      });
      assert.equal(told.status, 200, JSON.stringify(told.body));
      const offered = !!answered.body.explain;
      assert.equal(!!told.body.reply, offered, "offered exactly when it works");
      return offered;
    };
    const set = (place: string, token: string, body: object) =>
      post(`school/${place}/experience`, token, body);
    const inClass = (aiHelp: "on" | "off" | null) =>
      set(`classes/${period.id}`, teacher, { values: { aiHelp } });
    const inDistrict = (body: object) =>
      set(`orgs/${district.id}`, districtAdmin, body);

    assert.equal(await tap(ada), true, "on where nobody has chosen");
    for (const secret of [
      "Zebulon",
      "Quillfeather",
      "Alder",
      ada.learnerId,
      ada.personId,
    ])
      assert.ok(!asked.join().includes(secret), secret);

    const path = `school/classes/${period.id}`;
    const canAsk = async (account: string) =>
      (
        await app.inject({
          method: "GET",
          url: `/api/v1/${path}/today`,
          headers: { authorization: `Bearer ${account}` },
        })
      ).json().canAsk;
    const question = { task: "reteach", skill: skills[0]!.id };
    const ask = (account: string, body: object = question) =>
      post(`${path}/insights`, account, body);
    assert.equal(await canAsk(teacher), true);
    assert.equal(await canAsk(districtAdmin), false);
    assert.equal((await ask(supportTeacher)).status, 404);
    assert.equal((await ask(districtAdmin)).status, 404);
    assert.equal((await ask(ada.token)).status, 401);
    assert.equal(
      (await ask(teacher, { ...question, question: "Zebulon" })).status,
      400,
    );
    assert.equal(
      (await ask(teacher, { ...question, skill: "Zebulon" })).status,
      400,
    );
    const answer = await ask(teacher);
    assert.equal(answer.status, 200, JSON.stringify(answer.body));
    assert.equal(answer.body.idea.try, "Count them.");
    assert.equal(prompts.length, 1);
    assert.ok(prompts[0]!.includes(skills[0]!.title));
    for (const secret of [
      period.id,
      school.id,
      "Zebulon",
      "Quillfeather",
      "Grace",
      teacher,
      "Grade 5",
      "Alder",
      ada.learnerId,
      ada.personId,
    ])
      assert.ok(!prompts[0]!.includes(secret), secret);
    assert.equal(
      (await ask(teacher, { task: "practice", skill: question.skill })).status,
      400,
    );
    for (const body of [
      { task: "check", skill: question.skill },
      { task: "practice" },
      { task: "reflect" },
    ])
      assert.equal((await ask(teacher, body)).body.status, "answered");
    assert.equal(prompts.length, 4);
    assert.equal(new Set(prompts).size, 4);
    assert.ok(prompts[1]!.includes(skills[0]!.title));
    assert.ok(!prompts[2]!.includes(skills[0]!.title));
    assert.ok(!prompts[3]!.includes(skills[0]!.title));
    refuse = true;
    assert.equal((await ask(teacher)).body.status, "unavailable");
    refuse = false;
    const usage = (
      await db.query(
        "SELECT calls, unshown FROM amp_ai_usage WHERE owner=$1 AND surface='class'",
        [teacher],
      )
    ).rows;
    assert.deepEqual(usage, [{ calls: 4, unshown: 1 }]);
    const off = await inClass("off");
    assert.equal(await canAsk(teacher), false);
    assert.equal((await ask(teacher)).status, 404);
    assert.equal(off.status, 200, JSON.stringify(off.body));
    assert.equal(off.body.settings.aiHelp.setBy.name, "Grade 5");
    assert.equal(await tap(ada), false, "a teacher turns it off");
    await inClass(null);
    assert.equal(await tap(ada), true);

    // A tutoring group's teacher has the ready-made tasks, never questions
    // over its records, and nobody else has either.
    const tutor = `amp|tutor-${randomUUID()}`;
    const client = await db.connect();
    const group = (await ensureFamilyClass(client, db, tutor, {
      converting: false,
      withoutChildren: true,
    }).finally(() => client.release()))!;
    const inGroup = async (account: string) =>
      (
        await app.inject({
          method: "GET",
          url: `/api/v1/school/classes/${group.classId}/today`,
          headers: { authorization: `Bearer ${account}` },
        })
      ).json();
    const today = await inGroup(tutor);
    assert.equal(today.canAsk, true, JSON.stringify(today));
    assert.equal(today.canAskRecords, false);
    const before = prompts.length;
    const task = await post(
      `school/classes/${group.classId}/insights`,
      tutor,
      question,
    );
    assert.equal(task.body.status, "answered", JSON.stringify(task.body));
    // The very request a school's teacher sends: public curriculum text.
    assert.equal(prompts.pop(), prompts[0]);
    assert.equal(prompts.length, before);
    assert.equal(
      (
        await post(`school/classes/${group.classId}/questions`, tutor, {
          question: "How is everyone doing?",
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await post(
          `school/classes/${group.classId}/insights`,
          teacher,
          question,
        )
      ).status,
      404,
    );

    // Off for everyone until a teacher chooses it, then held off.
    await inDistrict({ values: { aiHelp: "off" } });
    assert.equal(await tap(ada), false);
    await inClass("on");
    assert.equal(await tap(ada), true, "a class may choose its own");
    const held = await inDistrict({ locks: { aiHelp: true } });
    assert.equal(held.status, 200, JSON.stringify(held.body));
    assert.equal(await tap(ada), false, "a lock above wins");
    assert.equal((await inClass("on")).status, 409);
    assert.equal(await canAsk(teacher), false);
    assert.equal((await ask(teacher)).status, 404);
    assert.equal(prompts.length, 5);
    await inDistrict({ values: { aiHelp: null }, locks: { aiHelp: false } });

    // In two classes, off in either is off.
    assert.equal(await tap(both), true);
    await db.query(
      "UPDATE amp_ai_usage SET calls=99 WHERE owner=$1 AND surface='class'",
      [teacher],
    );
    assert.equal((await ask(teacher)).body.status, "limit");
    assert.equal(prompts.length, 5);
    await set(`classes/${support.id}`, supportTeacher, {
      values: { aiHelp: "off" },
    });
    assert.equal(await tap(both), false);
    assert.equal(await tap(ada), true);
  },
);
