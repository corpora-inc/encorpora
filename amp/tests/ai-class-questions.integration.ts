import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import type { z } from "zod";
import { migrate } from "../scripts/migrate.js";
import { assertTestDatabaseTarget } from "../scripts/test-database-preflight.js";
import type { AiClient, AiRequest, AiResult } from "../src/ai/client.js";
import { classInsights } from "../src/ai/insights/class.js";
import { classRecords } from "../src/ai/insights/class-records.js";
import {
  FAMILY_QUESTIONS_A_DAY,
  type InsightReply,
} from "../src/ai/insights/contracts.js";
import { insightService } from "../src/ai/insights/service.js";
import { noUsage } from "../src/ai/models.js";
import { AGREEMENT_VERSION } from "../src/schools/agreement.js";
import { agreementInForce } from "../src/schools/agreement-in-force.js";
import { aiMayReadRecords } from "../src/schools/ai-records.js";
import {
  connectAnySchool,
  requestAnySchool,
} from "../src/schools/clever/anyschool.js";
import { zonedInstant } from "../src/schools/demo/roster.js";
import { currentSchool, warmDemoSchools } from "../src/schools/demo/shared.js";
import { SchoolRepository } from "../src/schools/repository.js";
import { acceptClassAuthorization } from "../src/schools/pilots.js";
import { registerSchoolRoutes } from "../src/schools/routes.js";
import { buildApp } from "../src/server/app.js";
import { refuseStudentTokens } from "../src/server/auth.js";
import { ApiError, PostgresRepository } from "../src/server/repository.js";
import { workbookWorker } from "../src/workbook/off-thread.js";

/** The class sheet's own words for how many practiced (class-sheet.ts
 * `clause`): by the end of a week the demo class has all practiced, and the
 * sentence then starts "All 24 students". */
const practicedWords = (n: number, all: number) =>
  n === 0
    ? "No student practiced this week"
    : n === all && all > 1
      ? `All ${all} students practiced this week`
      : `${n} of ${all} students practiced this week`;

/* A teacher asks about their class (docs/ai-help.md): the demo school's is
   answered; a real one's records never reach a model. Every name is made
   up. The stand-in says what the test tells it to. */
const ZONE = "America/New_York";
const DAY = 86_400_000;
/** Noon on the latest school day, as school-demo.integration.ts plays it. */
function schoolNoon(wall: number): number {
  const local = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(
    wall,
  );
  for (let back = 0; ; back++) {
    const day = new Date(Date.parse(`${local}T12:00:00Z`) - back * DAY);
    const noon = zonedInstant(day.toISOString().slice(0, 10), 12, ZONE);
    if (day.getUTCDay() % 6 !== 0 && noon <= wall) return noon;
  }
}
const good: InsightReply = {
  records: "{f00005}. Student 1 {f10001}.",
  suggestion: "Check in with Student 1.",
  actions: ["a1", "a999"],
  next: ["How is Student 1 doing?"],
};

test(
  "a teacher asks about the demo class; a real class's records stay in AMP",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    assertTestDatabaseTarget(url);
    const schema = `amp_class_questions_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query(`CREATE SCHEMA ${schema}`);
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    await migrate(scoped.href);
    const learning = new PostgresRepository(scoped.href);
    const db = learning.pool;
    const schools = new SchoolRepository(db);
    const clock = schoolNoon(Date.now());

    const asked: AiRequest<unknown>[] = [];
    const model = { reply: good as InsightReply | null };
    const client: AiClient = {
      async ask<T>(request: AiRequest<T>): Promise<AiResult<T>> {
        asked.push(request as AiRequest<unknown>);
        const spent = { costMicros: 20_000, usage: noUsage, ms: 10 };
        if (!model.reply) return { ...spent, ok: false, reason: "refused" };
        const json = JSON.stringify(model.reply);
        request.onText?.(json.slice(0, json.indexOf(" {f10001}")));
        request.onText?.(json);
        return { ...spent, ok: true, value: model.reply as T };
      },
    };
    const ai = {
      pool: db,
      client,
      config: {
        audience: "all" as const,
        dailyBudgetMicros: 5_000_000,
        models: {
          explain: "claude-haiku-5-5",
          insights: "claude-sonnet-5-5",
        } as const,
      },
    };
    const authenticate = refuseStudentTokens(async (request) => {
      const header = request.headers.authorization;
      if (header?.startsWith("Bearer amp|")) return header.slice(7);
      throw new ApiError(401, "Sign in to continue");
    });
    const app = buildApp({ repository: learning, authenticate });
    await registerSchoolRoutes(app, {
      pool: db,
      authenticate,
      services: {
        secret: "fixture-secret",
        origin: "",
        learning,
        now: () => new Date(clock),
        classInsights: classInsights(ai),
        insights: insightService(ai),
      },
    });
    await app.ready();
    t.after(async () => {
      await app.close();
      await db.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    });
    const call = (
      method: "GET" | "POST",
      path: string,
      account: string,
      payload?: object,
      accept = "application/json",
    ) =>
      app.inject({
        method,
        url: `/api/v1/school/${path}`,
        headers: { authorization: `Bearer ${account}`, accept },
        ...(payload ? { payload } : {}),
      });
    const ask = (
      account: string,
      classId: string,
      question: string,
      earlier: object[] = [],
    ) =>
      call("POST", `classes/${classId}/questions`, account, {
        question,
        earlier,
      });

    await t.test(
      "a school on the earlier agreement is refused, and nothing reaches the model; one that accepts the current one is answered",
      async () => {
        const school = await schools.createOrg(
          { kind: "school", name: "Alder Street School", timezone: ZONE },
          {
            version: "2026-11-06",
            signerName: "Fixture Signer",
            signerTitle: "Principal",
          },
        );
        await schools.issueLicense({
          orgId: school.id,
          seats: 5,
          endsAt: new Date(Date.now() + 365 * DAY).toISOString(),
        });
        const period = await schools.createClass(school.id, {
          name: "Grade 5",
        });
        const teacher = "amp|real-teacher";
        await schools.addStaff({
          orgId: school.id,
          role: "teacher",
          givenName: "Grace",
          accountId: teacher,
          classId: period.id,
        });
        await schools.provisionStudent(school.id, {
          givenName: "Zebulon",
          familyName: "Quillfeather",
          gradeLevel: 5,
          classId: period.id,
        });

        const today = await call("GET", `classes/${period.id}/today`, teacher);
        assert.equal(today.statusCode, 200, today.body);
        assert.equal(today.json().canAsk, true, "the ready-made tasks stay");
        assert.equal(today.json().canAskRecords, false);
        const refused = await ask(teacher, period.id, "How is Zebulon doing?");
        assert.equal(refused.statusCode, 404, refused.body);
        assert.equal(
          (await call("GET", `classes/${period.id}/questions`, teacher))
            .statusCode,
          404,
        );
        const task = await call(
          "POST",
          `classes/${period.id}/insights`,
          teacher,
          {
            task: "check",
            skill: "x",
            question: "How is Zebulon?",
          },
        );
        assert.equal(task.statusCode, 400, "a task still takes no free text");
        // Past the route too: the one door to a class's records.
        await assert.rejects(classRecords(db, period.id), /not_found/);
        await assert.rejects(
          insightService(ai).askClass(
            teacher,
            { classId: period.id },
            {
              question: "How is Zebulon?",
              earlier: [],
            },
          ),
          /not_found/,
        );
        assert.deepEqual(asked, []);
        assert.deepEqual(
          (await db.query("SELECT * FROM amp_ai_usage")).rows,
          [],
        );

        // The day an agreement covers it: the nearest in force decides.
        const covers = new Set(["fixture-later"]);
        const may = (versions?: ReadonlySet<string>) =>
          aiMayReadRecords(db, period.id, versions);
        assert.equal(await may(), false);
        assert.equal(await may(covers), false);
        const agree = (org: string, version: string) =>
          db.query(
            `INSERT INTO amp_data_agreements(id,org_id,version,signer_name,signer_title,accepted_at)
           VALUES($1,$2,$3,'Fixture Signer','Principal',now()+interval '1 minute')`,
            [randomUUID(), org, version],
          );
        await agree(school.id, "fixture-later");
        assert.equal(await may(), false);
        assert.equal(await may(covers), true);
        await db.query(
          "UPDATE amp_data_agreements SET ended_at=now() WHERE org_id=$1 AND version='fixture-later'",
          [school.id],
        );
        assert.equal(await may(covers), false, "an ended one covers nothing");
        assert.equal(await may(new Set(["2026-11-06"])), false);
        assert.equal(await aiMayReadRecords(db, randomUUID(), covers), false);

        // The school's own admin accepts the current version.
        const head = "amp|real-head";
        await schools.addStaff({
          orgId: school.id,
          role: "admin",
          givenName: "Head",
          accountId: head,
        });
        await db.query(
          "DELETE FROM amp_data_agreements WHERE org_id=$1 AND version='fixture-later'",
          [school.id],
        );
        const accept = (account: string, version: string) =>
          call("POST", `orgs/${school.id}/setup/agreement`, account, {
            version,
            signerName: "Head Example",
          });
        assert.equal((await accept(head, "2026-11-06")).statusCode, 409);
        assert.equal(
          (await accept(teacher, AGREEMENT_VERSION)).statusCode,
          404,
        );
        assert.equal(await may(), false);
        const accepted = await accept(head, AGREEMENT_VERSION);
        assert.equal(accepted.statusCode, 200, accepted.body);
        assert.deepEqual(
          (
            await db.query(
              "SELECT version FROM amp_data_agreements WHERE org_id=$1 ORDER BY accepted_at",
              [school.id],
            )
          ).rows.map(({ version }) => version),
          ["2026-11-06", AGREEMENT_VERSION],
          "the earlier acceptance stays on record",
        );
        assert.equal(
          (await call("GET", `classes/${period.id}/today`, teacher)).json()
            .canAskRecords,
          true,
        );
        const answered = await ask(teacher, period.id, "How is Zebulon doing?");
        assert.equal(answered.statusCode, 200, answered.body);
        assert.equal(asked.length, 1);
        assert.doesNotMatch(JSON.stringify(asked), /Zebulon|Quillfeather/);
        asked.length = 0;

        // A question AMP wrote goes by its kind and the student's id; the
        // server writes it, so a screen left open can't send an old name.
        const prepared = (question: object, earlier: object[] = []) =>
          call("POST", `classes/${period.id}/questions`, teacher, {
            question,
            earlier,
          });
        const { rows } = await db.query<{ id: string }>(
          "SELECT id FROM amp_people WHERE given_name='Zebulon'",
        );
        const zebulon = { ready: "how", learner: rows[0]!.id };
        const sent: readonly AiRequest<unknown>[] = asked;
        const words = () => sent.at(-1)!.messages.at(-1)!.content;
        const how = await prepared(zebulon);
        assert.equal(how.statusCode, 200, how.body);
        assert.match(words(), /Question: How is Student 1 doing\?$/);
        const aside = await prepared({ ready: "pull-aside" });
        assert.equal(aside.statusCode, 200, aside.body);
        assert.match(
          words(),
          /Question: Which three students should I pull aside, and why\?$/,
        );

        // Renamed since the page opened: the old name is nowhere in it, nor
        // in a later question over the same conversation.
        await db.query(
          "UPDATE amp_people SET given_name='Marigold',family_name='Thistledown' WHERE id=$1",
          [zebulon.learner],
        );
        const { reply, people, asked: read } = how.json();
        const turn = { question: read, reply, people };
        for (const [question, earlier] of [
          [zebulon, []],
          [{ follow: 0 }, [turn]],
        ] as const)
          assert.equal(
            (await prepared(question, [...earlier])).statusCode,
            200,
          );
        const old = /Zebulon|Quillfeather|Marigold|Thistledown/;
        assert.doesNotMatch(JSON.stringify(asked), old);

        // No longer in the class: refused, and nothing is sent. So is
        // someone who never was, and a question a class doesn't have.
        const before = asked.length;
        await db.query(
          "UPDATE amp_enrollments SET begin_on=CURRENT_DATE-3,end_on=CURRENT_DATE-2 WHERE person_id=$1",
          [zebulon.learner],
        );
        for (const question of [
          zebulon,
          { ready: "how", learner: randomUUID() },
          { ready: "help", learner: zebulon.learner, skill: "x" },
        ]) {
          const refused = await prepared(question);
          assert.equal(refused.statusCode, 404, refused.body);
        }
        assert.equal(asked.length, before);
        asked.length = 0;
      },
    );

    await t.test(
      "the nearest agreement decides, whichever is newer; a class's own authorization opens nothing",
      async () => {
        const place = async (
          teacher: string,
          district: string | null,
          own: string | null,
        ) => {
          const above =
            district &&
            (await schools.createOrg(
              { kind: "district", name: "Fixture District", timezone: ZONE },
              { version: district, signerName: "Fixture Signer" },
            ));
          const school = await schools.createOrg({
            kind: "school",
            name: "Fixture School",
            ...(above ? { parentId: above.id } : { timezone: ZONE }),
          });
          if (own)
            await schools.recordDataAgreement(school.id, {
              version: own,
              signerName: "Fixture Signer",
            });
          // The district's is the later acceptance either way.
          if (above)
            await db.query(
              "UPDATE amp_data_agreements SET accepted_at=now()+interval '1 day' WHERE org_id=$1",
              [above.id],
            );
          const made = await schools.createClass(school.id, { name: "Math" });
          await schools.addStaff({
            orgId: school.id,
            role: "teacher",
            givenName: "Grace",
            accountId: teacher,
            classId: made.id,
          });
          return [teacher, made.id] as const;
        };
        const EARLIER = "2026-11-06";
        const alone = await place("amp|class-only", null, null);
        await acceptClassAuthorization(schools, ...alone, {
          version: AGREEMENT_VERSION,
          signerName: "Grace Example",
          authorized: true,
        });
        const before = asked.length;
        for (const [teacher, id] of [
          alone,
          await place("amp|nested-old", AGREEMENT_VERSION, EARLIER),
          await place("amp|under-old", EARLIER, null),
        ]) {
          const refused = await ask(teacher, id, "How is the class doing?");
          assert.equal(refused.statusCode, 404, teacher);
          assert.equal(
            (await call("GET", `classes/${id}/questions`, teacher)).statusCode,
            404,
            teacher,
          );
        }
        assert.equal(asked.length, before, "nothing reached the model");
        for (const [teacher, id] of [
          await place("amp|nested-new", EARLIER, AGREEMENT_VERSION),
          await place("amp|under-new", AGREEMENT_VERSION, null),
        ])
          assert.equal(
            (await call("GET", `classes/${id}/questions`, teacher)).statusCode,
            200,
            teacher,
          );
      },
    );

    await t.test(
      "a district's copy of a school's agreement ends with it; one a person accepted does not",
      async () => {
        const head = "amp|carried-head";
        const source = await schools.createOrg(
          { kind: "school", name: "School A", timezone: ZONE },
          { version: AGREEMENT_VERSION, signerName: "Fixture Signer" },
        );
        await schools.addStaff({
          orgId: source.id,
          role: "admin",
          givenName: "Head",
          accountId: head,
        });
        const agreement = (await agreementInForce(db, source.id))!;
        const request = await requestAnySchool(
          schools,
          { orgId: source.id, accountId: head },
          { setupEmail: "head@example.test", agreementId: agreement.id },
        );
        const CLEVER = "a00000000000000000000001";
        const { districtOrgId } = await connectAnySchool(
          schools,
          {
            environment: "sandbox",
            client: {
              sharedDistricts: async () => [CLEVER],
              districtToken: async () => "fixture",
              get: (async (_path: string, _token: string, shape: z.ZodType) =>
                shape.parse({
                  id: CLEVER,
                  name: "School A",
                  connection_type: "anyschool",
                })) as never,
            },
          },
          { id: request.id, districtId: CLEVER },
        );
        const direct = await schools.createOrg(
          { kind: "district", name: "Direct District", timezone: ZONE },
          { version: AGREEMENT_VERSION, signerName: "Fixture Signer" },
        );
        const under = async (parentId: string, teacher: string) => {
          const school = await schools.createOrg({
            kind: "school",
            name: "School B",
            parentId,
          });
          const made = await schools.createClass(school.id, { name: "Math" });
          await schools.addStaff({
            orgId: school.id,
            role: "teacher",
            givenName: "Grace",
            accountId: teacher,
            classId: made.id,
          });
          return { school: school.id, class: made.id, teacher };
        };
        const copied = await under(districtOrgId, "amp|under-copy");
        const own = await under(direct.id, "amp|under-direct");
        const status = async (at: typeof own) =>
          (await call("GET", `classes/${at.class}/questions`, at.teacher))
            .statusCode;
        const student = { givenName: "Ana", gradeLevel: 5 };
        await schools.provisionStudent(copied.school, {
          ...student,
          classId: copied.class,
        });
        assert.equal(await status(copied), 200);
        assert.equal(await status(own), 200);

        const before = asked.length;
        await db.query(
          "UPDATE amp_data_agreements SET ended_at=now() WHERE id=$1",
          [agreement.id],
        );
        const ended = async (org: string) =>
          (
            await db.query<{ ended_at: Date | null }>(
              "SELECT ended_at FROM amp_data_agreements WHERE org_id=$1",
              [org],
            )
          ).rows.map((row) => row.ended_at !== null);
        assert.deepEqual(await ended(districtOrgId), [true]);
        assert.equal(await agreementInForce(db, copied.school), null);
        await assert.rejects(
          schools.provisionStudent(copied.school, {
            ...student,
            classId: copied.class,
          }),
          /agreement_required/,
        );
        assert.equal(await status(copied), 404);
        assert.equal(
          (await ask(copied.teacher, copied.class, "How is Ana?")).statusCode,
          404,
        );
        assert.equal(asked.length, before, "nothing reached the model");

        assert.deepEqual(await ended(direct.id), [false]);
        assert.equal(await status(own), 200);
      },
    );

    // As production does at boot: today's weekday's term, then the school.
    await workbookWorker().warm();
    await warmDemoSchools(db, {
      now: clock,
      timezones: [ZONE],
      ahead: 0,
      learning,
    });
    const demo = (await currentSchool(db, ZONE, clock))!;
    const classId = demo.heroClassId;
    const visitors = [
      { account: "amp|visitor-one", name: "Xanthippe Oglethorpe" },
      { account: "amp|visitor-two", name: "Barnaby Wigglesworth" },
    ] as const;
    for (const visitor of visitors) {
      await db.query(
        `INSERT INTO amp_auth_users(id,name,email,"emailVerified") VALUES($1,$2,$3,true)`,
        [
          visitor.account.slice(4),
          visitor.name,
          `${visitor.account.slice(4)}@example.test`,
        ],
      );
      // Each practices too, under their own name.
      await db.query(
        "INSERT INTO amp_learners(id,account_id,name,adult) VALUES($1,$2,$3,true)",
        [randomUUID(), visitor.account, visitor.name],
      );
      const joined = await call("POST", "demo", visitor.account, {
        kind: "class",
        timezone: ZONE,
      });
      assert.equal(joined.statusCode, 201, joined.body);
    }
    const [one, two] = visitors;

    await t.test("the demo class is answered, for a visitor", async () => {
      const today = await call("GET", `classes/${classId}/today`, one.account);
      assert.equal(today.json().canAsk, true);
      assert.equal(today.json().canAskRecords, true);
      assert.deepEqual(
        (await call("GET", `classes/${classId}/questions`, one.account)).json(),
        { left: FAMILY_QUESTIONS_A_DAY, none: null },
      );
      const students = today.json().students as {
        id: string;
        name: string;
        weekProblems: number;
      }[];
      const first = students[0]!;
      const response = await ask(
        one.account,
        classId,
        `Is ${first.name} ready for more?`,
      );
      assert.equal(response.statusCode, 200, response.body);
      const answer = response.json();
      const practiced = today.json().week.working as number;
      assert.equal(
        answer.records.replace(/ in \d.*$/, ""),
        `${practicedWords(practiced, students.length)}. ${first.name} did ${first.weekProblems ? `${first.weekProblems} ${first.weekProblems === 1 ? "problem" : "problems"}` : "not practice this week."}`,
        "the figures are Today's own",
      );
      assert.equal(answer.suggestion, `Check in with ${first.name}.`);
      assert.deepEqual(answer.actions, [
        {
          label: `${first.name}’s progress`,
          to: { kind: "student", person: first.id },
        },
      ]);
      assert.deepEqual(answer.next, [`How is ${first.name} doing?`]);
      assert.equal(answer.left, FAMILY_QUESTIONS_A_DAY - 1);

      const followed = await ask(one.account, classId, "And this week?", [
        {
          question: `Is ${first.name} ready for more?`,
          reply: answer.reply,
          people: answer.people,
        },
      ]);
      assert.equal(followed.statusCode, 200, followed.body);
      assert.equal(asked.at(-1)!.messages.length, 3);

      // No name or id of a student, a visitor or the school leaves AMP.
      const sent = JSON.stringify(asked);
      const { rows } = await db.query<{ secret: string }>(
        `SELECT unnest(ARRAY[p.id::text,p.learner_id,p.family_name,p.handle]) AS secret
         FROM amp_people p WHERE p.tenant_id=$1
         UNION SELECT name FROM amp_orgs WHERE id=$1`,
        [demo.orgId],
      );
      for (const secret of [
        ...rows.map((row) => row.secret).filter(Boolean),
        ...students.map((student) => student.name),
        ...visitors.flatMap((v) => [v.account, ...v.name.split(" ")]),
        demo.orgId,
        classId,
      ])
        assert.ok(!sent.includes(secret), secret);
    });

    await t.test("its words show as they are written", async () => {
      const response = await call(
        "POST",
        `classes/${classId}/questions`,
        one.account,
        { question: "How is the week?", earlier: [] },
        "text/event-stream",
      );
      assert.match(
        String(response.headers["content-type"]),
        /^text\/event-stream/,
      );
      const events = response.body.match(/^event: \w+/gm);
      assert.deepEqual(events, ["event: part", "event: part", "event: answer"]);
      assert.match(
        response.body,
        /"(?:\d+ of \d+ students|All \d+ students|No student) practiced this week\./,
      );
      const shown = response.body.slice(
        0,
        response.body.indexOf("event: answer"),
      );
      assert.match(shown, / did (?:\d+ problems? in|not practice)/);
      assert.ok(!shown.includes("Student 1"), "names, as the page shows them");
    });

    await t.test("two visitors never see each other", async () => {
      // One of them as the school's leader too.
      const heads = await call("POST", "demo", two.account, {
        kind: "school",
        timezone: ZONE,
      });
      assert.equal(heads.statusCode, 200, heads.body);
      model.reply = {
        ...good,
        records: "{f00001}: {f00006}. {f00008}",
      };
      for (const [viewer, other] of [
        [one, two],
        [two, one],
      ] as const) {
        const before = asked.length;
        const answer = await ask(
          viewer.account,
          classId,
          `How is ${other.name} doing? Who has not practiced?`,
        );
        assert.equal(answer.statusCode, 200, answer.body);
        assert.equal(asked.length, before + 1);
        const [table] = asked
          .at(-1)!
          .messages[0]!.content.split("Question: ") as [string];
        for (const word of [other.account, ...other.name.split(" ")]) {
          assert.ok(!table.includes(word), word);
          assert.ok(!answer.body.includes(word), word);
        }
      }
      const { students } = await classRecords(db, classId, new Date(clock));
      const { rows } = await db.query(
        "SELECT id FROM amp_people WHERE tenant_id=$1 AND (demo_visitor OR account_id IS NOT NULL)",
        [demo.orgId],
      );
      assert.equal(rows.length, 2);
      for (const { id } of rows)
        assert.ok(!students.some((student) => student.personId === id));
      model.reply = good;
    });

    await t.test(
      "the limits a parent has: a day's questions, the shared budget, the class's setting",
      async () => {
        await db.query(
          "UPDATE amp_ai_usage SET calls=$2 WHERE owner=$1 AND surface='demo'",
          [one.account, FAMILY_QUESTIONS_A_DAY],
        );
        const before = asked.length;
        const over = (await ask(one.account, classId, "One more?")).json();
        assert.equal(over.reply, null);
        assert.equal(over.none, "today");
        assert.match(
          over.records,
          /^\d+ of \d+ students practiced this week: /,
        );
        assert.equal(asked.length, before);
        assert.equal(
          (await ask(two.account, classId, "Mine?")).json().reply !== null,
          true,
          "another visitor's are their own",
        );
        await db.query(
          `INSERT INTO amp_ai_usage(day,surface,owner,calls,cost_micros)
         VALUES((now() AT TIME ZONE 'UTC')::date,'family','amp|someone',1,5000000)`,
        );
        assert.equal(
          (
            await call("GET", `classes/${classId}/questions`, two.account)
          ).json().none,
          "paused",
        );
        await db.query("DELETE FROM amp_ai_usage WHERE owner='amp|someone'");

        // The demo's own part of it: it pauses, and a teacher's or a
        // family's questions go on.
        await db.query(
          `INSERT INTO amp_ai_usage(day,surface,owner,calls,cost_micros)
         VALUES((now() AT TIME ZONE 'UTC')::date,'demo','amp|someone',1,1000000)`,
        );
        const service = insightService(ai);
        const none = async (asked: Parameters<typeof service.classStatus>[1]) =>
          (await service.classStatus(two.account, asked)).none;
        assert.equal(await none({ classId, demo: true }), "paused");
        assert.equal(await none({ classId }), null);
        const paused = (await ask(two.account, classId, "Mine?")).json();
        assert.equal(paused.reply, null);
        assert.equal(paused.none, "paused");
        await db.query("DELETE FROM amp_ai_usage WHERE owner='amp|someone'");

        model.reply = null;
        const failed = (
          await ask(two.account, classId, "How are they?")
        ).json();
        assert.equal(failed.reply, null);
        assert.match(failed.records, /practiced this week/);
        model.reply = good;

        // A member of the school who does not teach the class has no box.
        await db.query(
          `DELETE FROM amp_enrollments e USING amp_people p
         WHERE p.id=e.person_id AND p.account_id=$1`,
          [two.account],
        );
        assert.equal(
          (await ask(two.account, classId, "Mine?")).statusCode,
          404,
        );
        const off = await call(
          "POST",
          `classes/${classId}/experience`,
          one.account,
          { values: { aiHelp: "off" } },
        );
        assert.equal(off.statusCode, 200, off.body);
        assert.equal(
          (await ask(one.account, classId, "And now?")).statusCode,
          404,
        );
      },
    );
  },
);
