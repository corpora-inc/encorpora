import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { registerFamilyRoutes } from "../src/family/routes.js";
import { FamilyRepository } from "../src/family/repository.js";
import { registerSchoolRoutes } from "../src/schools/routes.js";
import { SchoolRepository } from "../src/schools/repository.js";
import {
  startSchool,
  startSchoolClass,
  startTeacherPilots,
} from "../src/schools/pilots.js";
import { AGREEMENT_VERSION } from "../src/schools/agreement.js";
import { finishSetup } from "../src/schools/setup.js";
import { schoolAccountId } from "../src/schools/principal.js";
import { buildApp } from "../src/server/app.js";
import { ApiError, PostgresRepository } from "../src/server/repository.js";
import { generateProblem } from "../src/math/engine.js";
import {
  PERSONA_STEPS,
  recordActivation,
  recordClassActivation,
  recordClassMade,
  recordLearnerActivation,
} from "../src/analytics/activation.js";
import { GOOGLE_MILESTONES } from "../src/advertising/google-data-manager.js";
import { purgeFunnelEvents } from "../src/analytics/retention.js";

/* Activation milestones (docs/engagement-measurement.md#activation-milestones):
   the server records the first time each account reaches a first-run step,
   once, never in a demo, and the weekly report reads them. Names are made up. */
const database = { skip: !process.env.AMP_TEST_DATABASE_URL };
const year = new Date().getUTCFullYear();

async function fixture(t: TestContext) {
  const url = process.env.AMP_TEST_DATABASE_URL!;
  const schema = `amp_activation_${randomUUID().replaceAll("-", "")}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  const scoped = new URL(url);
  scoped.searchParams.set("options", `-c search_path=${schema}`);
  await admin.query(`CREATE SCHEMA ${schema}`);
  await migrate(scoped.href);
  const repository = new PostgresRepository(scoped.href, { development: true });
  const db = repository.pool;
  const accounts = new Set<string>();
  const authenticate = async (request: {
    headers: { authorization?: string };
  }) => {
    const signedIn = request.headers.authorization?.replace(/^Bearer /, "");
    if (!signedIn || !accounts.has(signedIn))
      throw new ApiError(401, "Sign in to continue");
    return signedIn;
  };
  const app = buildApp({ repository, authenticate });
  await registerFamilyRoutes(app, { pool: db, authenticate });
  await registerSchoolRoutes(app, {
    pool: db,
    authenticate,
    services: {
      secret: "0".repeat(64),
      origin: "https://amp.example",
      learning: repository,
      renderer: { render: async () => Buffer.from("%PDF-1.7 fixture") },
    },
  });
  await app.ready();
  t.after(async () => {
    await app.close();
    await repository.close();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  });
  const user = async () => {
    const id = randomUUID();
    await db.query(
      `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt")
       VALUES($1,'Fixture Adult',$2,true,now(),now())`,
      [id, `${id}@activation.example`],
    );
    const account = `amp|${id}`;
    accounts.add(account);
    await recordActivation(db, { accountId: account, step: "account_created" });
    return account;
  };
  const post = async (account: string, url: string, payload: object) => {
    const response = await app.inject({
      method: "POST",
      url,
      payload,
      headers: { authorization: `Bearer ${account}` },
    });
    assert.ok(response.statusCode < 300, response.body);
    return response.body ? response.json() : null;
  };
  const milestones = async (account: string) =>
    Object.fromEntries(
      (
        await db.query<{ step: string; persona: string | null }>(
          "SELECT step,persona FROM amp_activation_milestones WHERE account_id=$1",
          [account],
        )
      ).rows.map((row) => [row.step, row.persona]),
    );
  /** `n` answers by `learnerId`, through the one writer of answers. */
  const answer = async (account: string, learnerId: string, n: number) => {
    for (let i = 0; i < n; i++)
      await repository.transaction(account, learnerId, async (tx) => {
        const problem = generateProblem("count-objects", randomUUID());
        await tx.saveProblem(problem);
        await tx.saveAttempt({
          id: randomUUID(),
          requestId: randomUUID(),
          problemId: problem.public.id,
          skillId: problem.public.skillId,
          templateId: "count-objects",
          response: problem.answer,
          correct: true,
          assisted: false,
          answer: problem.answer,
          explanation: problem.explanation,
          createdAt: new Date().toISOString(),
        } as never);
      });
  };
  return { db, repository, user, post, milestones, answer };
}

test(
  "a parent's first run: persona, child, first answer, 20 answers and a workbook, each once",
  database,
  async (t) => {
    const { db, user, post, milestones, answer } = await fixture(t);
    const parent = await user();
    await post(parent, "/api/v1/start/choice", { answer: "parent" });
    // A later tap changes nothing: the first choice is the persona.
    await post(parent, "/api/v1/start/choice", { answer: "myself" });
    const started = await post(parent, "/api/v1/start", {
      as: "parent",
      children: [{ birthYear: year - 8 }, { birthYear: year - 10 }],
    });
    const child = started.learnerId as string;
    assert.deepEqual(await milestones(parent), {
      account_created: null,
      persona_chosen: "parent",
      learner_added: "parent",
    });
    await answer(parent, child, 1);
    assert.equal((await milestones(parent)).first_answer, "parent");
    assert.equal((await milestones(parent)).answers_20, undefined);
    await answer(parent, child, 18);
    assert.equal((await milestones(parent)).answers_20, undefined);
    await answer(parent, child, 1);
    assert.equal((await milestones(parent)).answers_20, "parent");
    await recordLearnerActivation(db, child, "workbook");
    assert.equal((await milestones(parent)).workbook_opened, "parent");
    const first = (
      await db.query(
        "SELECT step,first_at FROM amp_activation_milestones WHERE account_id=$1 ORDER BY step",
        [parent],
      )
    ).rows;
    await answer(parent, child, 2);
    assert.deepEqual(
      (
        await db.query(
          "SELECT step,first_at FROM amp_activation_milestones WHERE account_id=$1 ORDER BY step",
          [parent],
        )
      ).rows,
      first,
      "a repeat never moves a milestone",
    );
  },
);

test(
  "learning for yourself and a tutor's students count for that account",
  database,
  async (t) => {
    const { user, post, milestones, answer } = await fixture(t);
    const adult = await user();
    const own = await post(adult, "/api/v1/start", {
      as: "myself",
      timezone: "America/New_York",
      birthYear: year - 30,
    });
    await answer(adult, own.learnerId, 1);
    assert.deepEqual(await milestones(adult), {
      account_created: null,
      persona_chosen: "myself",
      first_answer: "myself",
    });

    const tutor = await user();
    await post(tutor, "/api/v1/start", {
      as: "tutor",
      students: [{ birthYear: year - 9, nickname: "AB" }],
    });
    assert.equal((await milestones(tutor)).learner_added, "tutor");
  },
);

test(
  "a teacher's class: created, first student, first answer and 20 answers in it, never in a demo",
  database,
  async (t) => {
    const { db, repository, user, milestones, answer } = await fixture(t);
    const schools = new SchoolRepository(db);
    const teacher = await user();
    const start = (account: string, names: string[]) =>
      startSchoolClass(schools, account, {
        requestId: randomUUID(),
        schoolName: "Fixture school",
        newSchool: true,
        className: "Room 1",
        timezone: "America/New_York",
        signerName: "Fixture Adult",
        signerTitle: "Teacher",
        agreementVersion: AGREEMENT_VERSION,
        authorized: true,
        names,
        gradeLevel: 4,
      });
    const created = await start(teacher, ["Ada Example", "Bea Example"]);
    assert.deepEqual(Object.keys(await milestones(teacher)).sort(), [
      "account_created",
      "class_created",
      "class_made",
      "student_joined",
    ]);
    const students = (
      await db.query(
        `SELECT p.id,p.learner_id FROM amp_enrollments e JOIN amp_people p ON p.id=e.person_id
         WHERE e.class_id=$1 AND e.role='student' ORDER BY p.id`,
        [created.classId],
      )
    ).rows;
    await answer(schoolAccountId(students[0].id), students[0].learner_id, 12);
    assert.equal(
      (await milestones(teacher)).class_first_answer,
      null,
      "recorded, without a persona chosen",
    );
    assert.equal((await milestones(teacher)).class_answers_20, undefined);
    await answer(schoolAccountId(students[1].id), students[1].learner_id, 8);
    assert.ok("class_answers_20" in (await milestones(teacher)));
    // A family's class is never a teacher's.
    assert.equal((await milestones(teacher)).first_answer, undefined);

    // The same work in a demo counts for nobody.
    const visitor = await user();
    const demo = await start(visitor, ["Cy Example"]);
    await db.query(
      "DELETE FROM amp_activation_milestones WHERE account_id=$1 AND step<>'account_created'",
      [visitor],
    );
    await db.query(
      `UPDATE amp_orgs SET demo=true,demo_kind='school',demo_seen_at=now(),created_by=$2
       WHERE id=$1`,
      [demo.orgId, visitor],
    );
    const pupil = (
      await db.query(
        `SELECT p.id,p.learner_id FROM amp_enrollments e JOIN amp_people p ON p.id=e.person_id
         WHERE e.class_id=$1 AND e.role='student'`,
        [demo.classId],
      )
    ).rows[0];
    await answer(schoolAccountId(pupil.id), pupil.learner_id, 1);
    await recordActivation(db, {
      accountId: visitor,
      step: "teacher_added",
      orgId: demo.orgId,
    });
    assert.deepEqual(Object.keys(await milestones(visitor)), [
      "account_created",
    ]);
    void repository;
  },
);

/** A step's time, or undefined before it is reached. */
const stepAt = async (db: Pool, account: string, step: string) =>
  (
    await db.query<{ first_at: Date }>(
      "SELECT first_at FROM amp_activation_milestones WHERE account_id=$1 AND step=$2",
      [account, step],
    )
  ).rows[0]?.first_at.getTime();
/** A learner's answers, oldest first as they were saved. */
const attemptsOf = async (db: Pool, learner: string) =>
  (
    await db.query<{ id: string }>(
      "SELECT id FROM amp_attempts WHERE learner_id=$1 ORDER BY evidence_sequence",
      [learner],
    )
  ).rows.map((row) => row.id);
const moveAttempt = (db: Pool, id: string, at: Date) =>
  db.query("UPDATE amp_attempts SET created_at=$2 WHERE id=$1", [id, at]);
/** `time` on the calendar date `days` before today, in `zone`. */
const localTime = async (db: Pool, zone: string, days: number, time: string) =>
  (
    await db.query<{ at: Date }>(
      "SELECT (((now() AT TIME ZONE $1)::date-$2::int)+$3::time) AT TIME ZONE $1 AS at",
      [zone, days, time],
    )
  ).rows[0]!.at;
const utcDate = (at: Date) => at.toISOString().slice(0, 10);
/** The account was made `days` ago: answers count from then. */
const madeAgo = (db: Pool, account: string, days: number) =>
  db.query(
    `UPDATE amp_auth_users SET "createdAt"=now()-$2::int*interval '1 day' WHERE id=$1`,
    [account.slice(4), days],
  );

test(
  "a second day: one date where the learner is, however many answers, is one day; the first answer on another date is the step, at that answer's time",
  database,
  async (t) => {
    const { db, user, post, answer } = await fixture(t);
    const zone = "America/Los_Angeles";
    const parent = await user();
    await madeAgo(db, parent, 10);
    await post(parent, "/api/v1/start", {
      as: "parent",
      children: [{ birthYear: year - 8 }, { birthYear: year - 10 }],
    });
    const children = (
      await db.query<{ id: string }>(
        "SELECT id FROM amp_learners WHERE account_id=$1 ORDER BY id",
        [parent],
      )
    ).rows.map((row) => row.id);
    assert.equal(children.length, 2);
    const [one, two] = children as [string, string];
    await db.query(
      "UPDATE amp_orgs SET timezone=$2 WHERE id=(SELECT org_id FROM amp_families WHERE account_id=$1)",
      [parent, zone],
    );
    /** Where a child is, as the roster has it. */
    const lives = async (child: string, where: string) => {
      await db.query("UPDATE amp_people SET timezone=$2 WHERE learner_id=$1", [
        child,
        where,
      ]);
      await db.query(
        "UPDATE amp_learners SET timezone=$2 WHERE id=$1 AND timezone IS NOT NULL",
        [child, where],
      );
      assert.equal(
        (await db.query("SELECT amp_learner_zone($1) AS z", [child])).rows[0].z,
        where,
      );
    };
    await lives(one, zone);
    await lives(two, zone);
    const second = () => stepAt(db, parent, "second_day");
    const local = (days: number, time: string) =>
      localTime(db, zone, days, time);

    // Three answers by two children, all today: one day.
    await answer(parent, one, 2);
    await answer(parent, two, 1);
    assert.equal(await second(), undefined);
    const [a1, a2] = (await attemptsOf(db, one)) as [string, string];
    const [b1] = (await attemptsOf(db, two)) as [string];

    // One date where they are, across two UTC dates: still one day.
    const afternoon = await local(3, "15:45");
    const evening = await local(3, "17:15");
    assert.notEqual(utcDate(afternoon), utcDate(evening));
    await moveAttempt(db, a1, afternoon);
    await moveAttempt(db, a2, evening);
    await moveAttempt(db, b1, await local(3, "18:00"));
    await recordLearnerActivation(db, one, "answer");
    assert.equal(await second(), undefined, "two UTC dates, one date there");

    // Two children in two zones, minutes apart on one evening: one day,
    // whichever of them answered first, though it is tomorrow for one.
    await lives(two, "America/New_York");
    await moveAttempt(db, a1, await local(3, "21:30"));
    await moveAttempt(db, a2, await local(3, "21:40"));
    await moveAttempt(db, b1, await local(3, "21:35"));
    await recordLearnerActivation(db, one, "answer");
    assert.equal(await second(), undefined, "the first to answer is behind");
    await moveAttempt(db, b1, await local(3, "21:25"));
    await recordLearnerActivation(db, one, "answer");
    assert.equal(await second(), undefined, "the first to answer is ahead");
    await moveAttempt(db, a1, await local(3, "15:45"));

    // Two dates where they are, inside one UTC date: the second day, at the
    // other child's answer just after their midnight.
    const beforeMidnight = await local(3, "23:50");
    const afterMidnight = await local(2, "00:10");
    assert.equal(utcDate(beforeMidnight), utcDate(afterMidnight));
    await moveAttempt(db, a2, beforeMidnight);
    await moveAttempt(db, b1, afterMidnight);
    await recordLearnerActivation(db, one, "answer");
    assert.equal(await second(), afterMidnight.getTime());

    // Once: later answers never move it.
    await answer(parent, two, 1);
    assert.equal(await second(), afterMidnight.getTime());

    // An account that passed the step before it was measured gets it at its
    // next answer, with the time it happened, not the time it was written.
    const forget = () =>
      db.query(
        "DELETE FROM amp_activation_milestones WHERE account_id=$1 AND step='second_day'",
        [parent],
      );
    await forget();
    await answer(parent, one, 1);
    assert.equal(await second(), afterMidnight.getTime());

    // An answer counts from when the account was made: with the account made
    // a day ago, its first day is today, and there is no second.
    await forget();
    await madeAgo(db, parent, 1);
    await answer(parent, one, 1);
    assert.equal(await second(), undefined);
    await madeAgo(db, parent, 10);

    // Past the days a milestone row lives, nothing is counted, so a row the
    // retention run removed is never written again.
    await forget();
    await db.query(
      `UPDATE amp_auth_users SET "createdAt"=now()-interval '91 days' WHERE id=$1`,
      [parent.slice(4)],
    );
    await answer(parent, one, 1);
    assert.equal(await second(), undefined);
  },
);

test(
  "five learners: a family account's own learners and its class's students, each once, at the fifth learner's first answer",
  database,
  async (t) => {
    const { db, user, post, answer } = await fixture(t);
    // A co-op: the parent's own children are the account's learners and its
    // class's students, and each counts once.
    const tutor = await user();
    await madeAgo(db, tutor, 20);
    await post(tutor, "/api/v1/start", {
      as: "parent",
      children: [8, 9, 10, 11].map((age) => ({ birthYear: year - age })),
    });
    const children = (
      await db.query<{ id: string }>(
        "SELECT id FROM amp_learners WHERE account_id=$1 ORDER BY id",
        [tutor],
      )
    ).rows.map((row) => row.id);
    assert.equal(children.length, 4);
    const step = (name: string) => stepAt(db, tutor, name);
    const forget = (name: string) =>
      db.query(
        "DELETE FROM amp_activation_milestones WHERE account_id=$1 AND step=$2",
        [tutor, name],
      );
    const firstAnswer = async (learner: string) =>
      (
        await db.query<{ at: Date }>(
          "SELECT min(created_at) AS at FROM amp_attempts WHERE learner_id=$1",
          [learner],
        )
      ).rows[0]!.at.getTime();
    for (const child of children) await answer(tutor, child, 1);
    await answer(tutor, children[0]!, 2);
    assert.equal(
      await step("learners_5"),
      undefined,
      "four learners, each both the account's and its class's",
    );

    // The parent's own practice counts for nobody while it is a simulation.
    const own = (
      await post(tutor, "/api/v1/start", {
        as: "myself",
        timezone: "America/New_York",
        birthYear: year - 30,
      })
    ).learnerId as string;
    await db.query("UPDATE amp_learners SET simulation=true WHERE id=$1", [
      own,
    ]);
    await answer(tutor, own, 1);
    await answer(tutor, children[0]!, 1);
    assert.equal(await step("learners_5"), undefined, "four real learners");
    await db.query("UPDATE amp_learners SET deleted_at=now() WHERE id=$1", [
      own,
    ]);

    // A student from another family, in the co-op's class: the fifth.
    const guest = (
      await post(tutor, "/api/v1/family/class/students", {
        birthYear: year - 14,
        nickname: "KL",
      })
    ).learnerId as string;
    const guestAccount = (
      await db.query<{ account_id: string }>(
        "SELECT account_id FROM amp_learners WHERE id=$1",
        [guest],
      )
    ).rows[0]!.account_id;
    assert.match(guestAccount, /^school:/, "owned by their roster person");
    await answer(guestAccount, guest, 1);
    assert.equal(await step("learners_5"), await firstAnswer(guest));
    await answer(tutor, children[1]!, 1);
    assert.equal(await step("learners_5"), await firstAnswer(guest), "once");

    // A class student's answers count from when they joined the class: one
    // from before it is no learner, and no day.
    const [early] = (await attemptsOf(db, guest)) as [string];
    await moveAttempt(
      db,
      early,
      await localTime(db, "America/New_York", 2, "12:00"),
    );
    await forget("learners_5");
    await recordLearnerActivation(db, guest, "answer");
    assert.equal(await step("learners_5"), undefined, "before they joined");
    assert.equal(await step("second_day"), undefined, "before they joined");
    await db.query(
      `UPDATE amp_enrollments SET created_at=now()-interval '10 days'
       WHERE person_id=(SELECT id FROM amp_people WHERE learner_id=$1)`,
      [guest],
    );
    await recordLearnerActivation(db, guest, "answer");
    // The guest answered first, two days ago: the fifth learner is the last
    // of the children, and the second day is the first of them today.
    const today = await Promise.all(children.map(firstAnswer));
    assert.equal(await step("learners_5"), Math.max(...today));
    assert.equal(await step("second_day"), Math.min(...today));

    // Their own parent approved: the student is that parent's learner now,
    // and still counts for the co-op while enrolled in its class.
    const mother = await user();
    await db.query("UPDATE amp_learners SET account_id=$2 WHERE id=$1", [
      guest,
      mother,
    ]);
    await forget("learners_5");
    await answer(mother, guest, 1);
    assert.equal(await step("learners_5"), Math.max(...today));
    assert.equal(await stepAt(db, mother, "learners_5"), undefined);
    assert.ok(await stepAt(db, mother, "first_answer"));
    // The step holds no learner: a time and the account's persona only.
    assert.deepEqual(
      (
        await db.query(
          "SELECT * FROM amp_activation_milestones WHERE account_id=$1 AND step='learners_5'",
          [tutor],
        )
      ).fields.map((field) => field.name),
      ["account_id", "step", "persona", "first_at"],
    );
  },
);

test(
  "an answer runs the later-steps statement only for an account that can still reach one",
  database,
  async (t) => {
    const { db, user, post, answer } = await fixture(t);
    /** Whether saving an answer of `learner` runs the second statement. */
    const runsLater = async (learner: string) => {
      const statements: string[] = [];
      await recordLearnerActivation(
        {
          query: ((text: string, values?: unknown[]) => {
            statements.push(text);
            return db.query(text, values);
          }) as Pool["query"],
        },
        learner,
        "answer",
      );
      return statements.some((text) => text.includes("day_one"));
    };
    const family = async (ages: number[]) => {
      const account = await user();
      await madeAgo(db, account, 10);
      await post(account, "/api/v1/start", {
        as: "parent",
        children: ages.map((age) => ({ birthYear: year - age })),
      });
      const children = (
        await db.query<{ id: string }>(
          "SELECT id FROM amp_learners WHERE account_id=$1 ORDER BY id",
          [account],
        )
      ).rows.map((row) => row.id);
      return { account, children };
    };
    const yesterday = async (learner: string) => {
      const [first] = (await attemptsOf(db, learner)) as [string];
      await moveAttempt(
        db,
        first,
        await localTime(db, "America/New_York", 2, "12:00"),
      );
    };

    // A family of two on its first day of practice: it can still reach its
    // second day, so the statement runs.
    const two = await family([8, 10]);
    await answer(two.account, two.children[0]!, 1);
    assert.equal(await runsLater(two.children[0]!), true, "first day");
    // From its second day on, with fewer than five learners, nothing more
    // can be reached: no statement, however many answers follow.
    await yesterday(two.children[0]!);
    await answer(two.account, two.children[1]!, 1);
    assert.ok(await stepAt(db, two.account, "second_day"));
    assert.equal(await runsLater(two.children[0]!), false, "two learners");
    assert.equal(await runsLater(two.children[1]!), false, "two learners");

    // Five learners, two of whom have answered: the fifth is still to come.
    const five = await family([7, 8, 9, 10, 11]);
    await answer(five.account, five.children[0]!, 1);
    await yesterday(five.children[0]!);
    await answer(five.account, five.children[1]!, 1);
    assert.ok(await stepAt(db, five.account, "second_day"));
    assert.equal(await runsLater(five.children[0]!), true, "five learners");
    // Four, with their second day: nothing to look for.
    const four = await family([7, 8, 9, 10]);
    await answer(four.account, four.children[0]!, 1);
    await yesterday(four.children[0]!);
    await answer(four.account, four.children[1]!, 1);
    assert.ok(await stepAt(db, four.account, "second_day"));
    assert.equal(await runsLater(four.children[0]!), false, "four learners");
    // With both steps, nothing.
    for (const child of five.children.slice(2))
      await answer(five.account, child, 1);
    assert.ok(await stepAt(db, five.account, "learners_5"));
    assert.equal(await runsLater(five.children[0]!), false, "both steps");

    // Past the days a milestone row lives, nothing, whatever is missing.
    const old = await family([8]);
    await answer(old.account, old.children[0]!, 1);
    assert.equal(await runsLater(old.children[0]!), true);
    await madeAgo(db, old.account, 91);
    assert.equal(await runsLater(old.children[0]!), false, "past 90 days");
  },
);

/* The Student data agreement (src/schools/agreement.ts, section 2): "Corpora
   does not use student data for targeted or behavioral advertising, or for
   any other advertising." So no step Google may be told reads a student of a
   school's class. */
test(
  "a school's class: its students' answers reach none of the steps Google is told, in a teacher's own school as in any other",
  database,
  async (t) => {
    const { db, user, post, answer, milestones } = await fixture(t);
    const schools = new SchoolRepository(db);
    const teacher = await user();
    await madeAgo(db, teacher, 20);
    // The teacher's own school, "just my class".
    const created = await startSchoolClass(schools, teacher, {
      requestId: randomUUID(),
      schoolName: "Fixture school",
      newSchool: true,
      className: "Room 1",
      timezone: "America/New_York",
      signerName: "Fixture Adult",
      signerTitle: "Teacher",
      agreementVersion: AGREEMENT_VERSION,
      authorized: true,
      names: ["Ada", "Bea", "Cy", "Dee", "Eli", "Fay"].map(
        (name) => `${name} Example`,
      ),
      gradeLevel: 4,
    });
    assert.equal(
      (
        await db.query(
          "SELECT solo FROM amp_orgs WHERE id=$1 AND kind='school'",
          [created.orgId],
        )
      ).rows[0]?.solo,
      true,
    );
    await db.query(
      "UPDATE amp_enrollments SET created_at=now()-interval '10 days' WHERE class_id=$1",
      [created.classId],
    );
    const students = (
      await db.query<{ id: string; learner_id: string }>(
        `SELECT p.id,p.learner_id FROM amp_enrollments e JOIN amp_people p ON p.id=e.person_id
         WHERE e.class_id=$1 AND e.role='student' ORDER BY p.id`,
        [created.classId],
      )
    ).rows;
    assert.equal(students.length, 6);
    /** The steps of `account` that Google may be told. */
    const told = async (account: string) =>
      Object.keys(await milestones(account))
        .filter((step) =>
          (GOOGLE_MILESTONES as readonly string[]).includes(step),
        )
        .sort();

    // Six students, 24 answers, on two days.
    for (const student of students)
      await answer(schoolAccountId(student.id), student.learner_id, 4);
    const [first] = (await attemptsOf(db, students[0]!.learner_id)) as [string];
    await moveAttempt(
      db,
      first,
      await localTime(db, "America/New_York", 2, "12:00"),
    );
    for (const student of students)
      await recordLearnerActivation(db, student.learner_id, "answer");
    const steps = await milestones(teacher);
    assert.ok("class_first_answer" in steps && "class_answers_20" in steps);
    for (const step of [
      "second_day",
      "learners_5",
      "first_answer",
      "answers_20",
    ])
      assert.ok(!(step in steps), `${step}, from a school class's students`);
    // What Google may be told of this teacher: that they made a class.
    assert.deepEqual(await told(teacher), ["class_made"]);

    // The teacher's own practice is theirs, not a student's: it counts, as
    // one learner.
    const own = (
      await post(teacher, "/api/v1/start", {
        as: "myself",
        timezone: "America/New_York",
        birthYear: year - 30,
      })
    ).learnerId as string;
    await answer(teacher, own, 1);
    assert.deepEqual(await told(teacher), ["class_made", "first_answer"]);

    // A family with five children who have all answered, one of them on a
    // school's roster and in its class: that child is left out.
    const parent = await user();
    await post(parent, "/api/v1/start", {
      as: "parent",
      children: [7, 8, 9, 10, 11].map((age) => ({ birthYear: year - age })),
    });
    const children = (
      await db.query<{ id: string }>(
        "SELECT id FROM amp_learners WHERE account_id=$1 ORDER BY id",
        [parent],
      )
    ).rows.map((row) => row.id);
    assert.equal(children.length, 5);
    const pupil = children[4]!;
    const place = (tenant: string, classId: string) =>
      db.query(
        `WITH person AS (
           UPDATE amp_people SET tenant_id=(SELECT path[1] FROM amp_orgs WHERE id=$2)
           WHERE learner_id=$1 RETURNING id)
         UPDATE amp_enrollments e SET class_id=$3 FROM person WHERE e.person_id=person.id`,
        [pupil, tenant, classId],
      );
    const home = (
      await db.query<{ org_id: string; class_id: string }>(
        "SELECT org_id,class_id FROM amp_families WHERE account_id=$1",
        [parent],
      )
    ).rows[0]!;
    await place(created.orgId, created.classId);
    // Only that child answers, 20 times: nothing of it reaches the parent's
    // account, the steps sent before this one included.
    await answer(parent, pupil, 20);
    assert.deepEqual(await told(parent), ["learner_added"]);
    // The other four answer once each: a first answer, and 4 answers, not 24.
    for (const child of children.slice(0, 4)) await answer(parent, child, 1);
    assert.deepEqual(await told(parent), ["first_answer", "learner_added"]);
    assert.equal(await stepAt(db, teacher, "learners_5"), undefined);
    // Back in the family's own class, the same answers make five learners
    // and 20 answers.
    await place(home.org_id, home.class_id);
    await answer(parent, children[0]!, 1);
    assert.deepEqual(await told(parent), [
      "answers_20",
      "first_answer",
      "learner_added",
      "learners_5",
    ]);
  },
);

test(
  "a class made: the account's first class, made by itself in a real school, at the class's creation; reading no student",
  database,
  async (t) => {
    const { db, user, post, milestones } = await fixture(t);
    const schools = new SchoolRepository(db);
    const room = (account: string, className: string, orgId?: string) =>
      startSchoolClass(schools, account, {
        requestId: randomUUID(),
        schoolName: "Fixture school",
        ...(orgId ? { orgId } : { newSchool: true }),
        className,
        timezone: "America/New_York",
        signerName: "Fixture Adult",
        signerTitle: "Teacher",
        agreementVersion: AGREEMENT_VERSION,
        authorized: true,
        // No student at all: the step needs none.
        names: [],
        gradeLevel: 4,
      });
    const classMade = async (id: string) =>
      (
        await db.query<{ created_at: Date }>(
          "SELECT created_at FROM amp_classes WHERE id=$1",
          [id],
        )
      ).rows[0]!.created_at.getTime();
    const forget = (account: string, like = "class_%") =>
      db.query(
        "DELETE FROM amp_activation_milestones WHERE account_id=$1 AND step LIKE $2",
        [account, like],
      );
    const teacher = await user();
    const first = await room(teacher, "Room 1");
    assert.equal(
      await stepAt(db, teacher, "class_made"),
      await classMade(first.classId),
    );
    // Once: a second class never moves it.
    const second = await room(teacher, "Room 2", first.orgId);
    assert.equal(
      await stepAt(db, teacher, "class_made"),
      await classMade(first.classId),
    );
    // Nor does it start again for an account that had a class before: with
    // the step gone and the older class known, a new class is not the first.
    await forget(teacher, "class_made");
    await room(teacher, "Room 3", first.orgId);
    assert.equal(await stepAt(db, teacher, "class_made"), undefined);

    // A class made with "New class" on the school's own screens, by someone
    // who runs the school and teaches in it, is one too.
    await forget(teacher);
    await db.query(
      `INSERT INTO amp_org_roles(id,person_id,org_id,role,begin_on)
       SELECT $1,p.id,$2,'admin',current_date-1 FROM amp_people p WHERE p.account_id=$3`,
      [randomUUID(), first.orgId, teacher],
    );
    const added = (
      await post(teacher, `/api/v1/school/orgs/${first.orgId}/classes`, {
        name: "Room 4",
      })
    ).class.id as string;
    assert.equal(
      await stepAt(db, teacher, "class_made"),
      await classMade(added),
    );

    // A class someone else made, that reached this account from a roster:
    // they have a class (`class_created`), and did not make one. A class
    // they make later is not their first.
    const synced = await user();
    await recordClassActivation(db, synced, second.classId);
    assert.deepEqual(Object.keys(await milestones(synced)).sort(), [
      "account_created",
      "class_created",
    ]);
    await room(synced, "Room 5");
    assert.equal(await stepAt(db, synced, "class_made"), undefined);

    // A lone teacher who finishes a school's setup ends with a class they
    // teach: made by them, at its creation. Someone who runs a school with
    // other teachers gets a class there and teaches none: no step.
    const setUp = async (solo: boolean) => {
      const account = await user();
      const { orgId } = await startSchool(schools, account, {
        requestId: randomUUID(),
        schoolName: "Fixture school",
        timezone: "America/New_York",
        signerName: "Fixture Adult",
        agreementVersion: AGREEMENT_VERSION,
        authorized: true,
      });
      await db.query(
        "UPDATE amp_orgs SET solo=$2,setup_pending=true WHERE id=$1",
        [orgId, solo],
      );
      const person = (
        await db.query<{ id: string }>(
          "SELECT id FROM amp_people WHERE account_id=$1",
          [account],
        )
      ).rows[0]!.id;
      const { classId } = await finishSetup(
        schools,
        orgId,
        { className: "Room 7" },
        person,
      );
      assert.ok(classId);
      return { account, classId: classId as string };
    };
    const lone = await setUp(true);
    assert.equal(
      await stepAt(db, lone.account, "class_made"),
      await classMade(lone.classId),
    );
    const head = await setUp(false);
    assert.equal(await stepAt(db, head.account, "class_made"), undefined);
    assert.equal(await stepAt(db, head.account, "class_created"), undefined);

    // A family's class is not a teacher's class.
    const parent = await user();
    await post(parent, "/api/v1/start", {
      as: "parent",
      children: [{ birthYear: year - 8 }],
    });
    assert.ok("learner_added" in (await milestones(parent)));
    assert.equal(await stepAt(db, parent, "class_made"), undefined);

    // A demo's class counts for nobody.
    const visitor = await user();
    const demo = await room(visitor, "Room 6");
    await forget(visitor);
    await db.query(
      `UPDATE amp_orgs SET demo=true,demo_kind='school',demo_seen_at=now(),created_by=$2
       WHERE id=$1`,
      [demo.orgId, visitor],
    );
    const person = (
      await db.query<{ id: string }>(
        "SELECT id FROM amp_people WHERE account_id=$1",
        [visitor],
      )
    ).rows[0]!.id;
    await recordClassMade(db, demo.classId, person);
    assert.equal(await stepAt(db, visitor, "class_made"), undefined);
    // Outside a demo the same call records it, at the class's creation.
    await db.query(
      "UPDATE amp_orgs SET demo=false,demo_kind=NULL,demo_seen_at=NULL WHERE id=$1",
      [demo.orgId],
    );
    await recordClassMade(db, demo.classId, person);
    assert.equal(
      await stepAt(db, visitor, "class_made"),
      await classMade(demo.classId),
    );
  },
);

test(
  "a school step never counts in a family's org, and a failure never aborts the caller",
  database,
  async (t) => {
    const { db, user, post, milestones } = await fixture(t);
    const parent = await user();
    const started = await post(parent, "/api/v1/start", {
      as: "parent",
      children: [{ birthYear: year - 8 }],
    });
    const family = (
      await db.query("SELECT org_id FROM amp_families WHERE account_id=$1", [
        parent,
      ])
    ).rows[0].org_id;
    await recordActivation(db, {
      accountId: parent,
      step: "teacher_added",
      orgId: family,
      school: true,
    });
    assert.equal((await milestones(parent)).teacher_added, undefined);

    const client = await db.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "UPDATE amp_learners SET name='Renamed child' WHERE id=$1",
        [started.learnerId],
      );
      const errors = t.mock.method(console, "error", () => {});
      await recordActivation(client, {
        accountId: parent,
        step: "school_created",
        orgId: "not-a-uuid",
      });
      assert.equal(errors.mock.callCount(), 1, "the failure is logged");
      await client.query("COMMIT");
    } finally {
      client.release();
    }
    assert.equal(
      (
        await db.query("SELECT name FROM amp_learners WHERE id=$1", [
          started.learnerId,
        ])
      ).rows[0].name,
      "Renamed child",
    );
    // A client outside any transaction records without a savepoint.
    const loose = await db.connect();
    try {
      await recordActivation(loose, { accountId: parent, step: "demo_opened" });
    } finally {
      loose.release();
    }
    assert.ok("demo_opened" in (await milestones(parent)));
    // Only sign-in accounts are people starting AMP.
    await recordActivation(db, {
      accountId: "trial:abc",
      step: "account_created",
    });
    assert.equal(
      (
        await db.query(
          "SELECT count(*)::int AS n FROM amp_activation_milestones WHERE account_id NOT LIKE 'amp|%'",
        )
      ).rows[0].n,
      0,
    );
  },
);

test(
  "milestones are exported, erased with learning data, and expire with funnel analytics",
  database,
  async (t) => {
    const { db, user, post } = await fixture(t);
    const parent = await user();
    await post(parent, "/api/v1/start", {
      as: "parent",
      children: [{ birthYear: year - 8 }],
    });
    const families = new FamilyRepository(db);
    const lines: string[] = [];
    for await (const line of families.export(parent)) lines.push(line);
    const exported = lines
      .map((line) => JSON.parse(line))
      .filter((row) => row.type === "activation-milestone");
    assert.deepEqual(exported.map((row) => row.data.step).sort(), [
      "account_created",
      "learner_added",
      "persona_chosen",
    ]);
    const count = async (account: string) =>
      (
        await db.query(
          "SELECT count(*)::int AS n FROM amp_activation_milestones WHERE account_id=$1",
          [account],
        )
      ).rows[0].n;
    await families.deleteLearning(parent);
    assert.equal(await count(parent), 0);

    const other = await user();
    await db.query(
      "UPDATE amp_activation_milestones SET first_at=now()-interval '91 days' WHERE account_id=$1",
      [other],
    );
    await purgeFunnelEvents(db);
    assert.equal(await count(other), 0);
  },
);

test(
  "the weekly report reads each persona's steps in order, with step-to-step shares",
  database,
  async (t) => {
    const { db, user, post, answer } = await fixture(t);
    const sql = await readFile(
      new URL("../scripts/activation-funnel.sql", import.meta.url),
      "utf8",
    );
    // The report's step lists are the module's.
    for (const [persona, steps] of Object.entries(PERSONA_STEPS))
      assert.deepEqual(
        [
          ...sql.matchAll(
            new RegExp(`\\('${persona}',\\d+,'([a-z0-9_]+)'\\)`, "g"),
          ),
        ].map((match) => match[1]),
        [...steps],
        persona,
      );
    const parent = await user();
    const started = await post(parent, "/api/v1/start", {
      as: "parent",
      children: [{ birthYear: year - 8 }],
    });
    await answer(parent, started.learnerId, 1);
    await user(); // signed up, never chose
    const rows = (await db.query(sql)).rows.filter((row) => row.week === "all");
    const parentRows = rows
      .filter((row) => row.persona === "parent")
      .map((row) => [row.step, row.accounts, row.of_prev]);
    assert.deepEqual(parentRows, [
      ["account_created", 1, null],
      ["persona_chosen", 1, "100.0"],
      ["learner_added", 1, "100.0"],
      ["first_answer", 1, "100.0"],
      ["answers_20", 0, "0.0"],
      ["workbook_opened", 0, null],
    ]);
    assert.deepEqual(
      rows
        .filter((row) => row.persona === "none")
        .map((row) => [row.step, row.accounts]),
      [
        ["account_created", 1],
        ["persona_chosen", 0],
      ],
    );
  },
);

test(
  "the invoice funnel counts each program's browsers by step, without staff or automation",
  database,
  async (t) => {
    const { db } = await fixture(t);
    const sql = await readFile(
      new URL("../scripts/invoice-funnel.sql", import.meta.url),
      "utf8",
    );
    const visit = async (
      traffic: string,
      steps: { step: string; error?: string }[],
    ) => {
      const visitor = randomUUID();
      await db.query(
        `INSERT INTO amp_funnel_visitors(visitor_id,first_seen,last_seen,traffic_kind)
         VALUES($1,current_date,current_date,$2)`,
        [visitor, traffic],
      );
      for (const props of steps)
        await db.query(
          `INSERT INTO amp_funnel_events(visitor_id,event,props,occurred_on)
           VALUES($1,'invoice_step',$2,current_date)`,
          [visitor, { program: "az-esa", ...props }],
        );
    };
    await visit("external", [
      { step: "view" },
      { step: "email" },
      { step: "student" },
      { step: "submit" },
      { step: "success" },
    ]);
    await visit("external", [
      { step: "view" },
      { step: "email" },
      { step: "submit" },
      { step: "error", error: "network" },
    ]);
    await visit("automated", [{ step: "view" }]);
    const rows = (await db.query(sql)).rows.filter(
      (row) => row.program === "az-esa",
    );
    assert.deepEqual(
      rows.map((row) => [row.step, row.count, row.of_prev]),
      [
        ["view", 2, null],
        ["term", 0, "0.0"],
        ["email", 2, "100.0"],
        ["student", 1, "50.0"],
        ["submit", 2, "200.0"],
        ["error", 1, "50.0"],
        ["success", 1, "50.0"],
        ["invoice created", 0, "0.0"],
        ["claimed by an account", 0, null],
        ["payment received", 0, null],
      ],
    );
  },
);

test(
  "a school leader's own school counts as the school persona's, and a synced teacher's class counts at sign-in",
  database,
  async (t) => {
    const { db, user, milestones } = await fixture(t);
    const schools = new SchoolRepository(db);
    const leader = await user();
    const { orgId } = await startSchool(schools, leader, {
      requestId: randomUUID(),
      schoolName: "Fixture school",
      timezone: "America/New_York",
      signerName: "Fixture Adult",
      agreementVersion: AGREEMENT_VERSION,
      authorized: true,
    });
    assert.deepEqual(await milestones(leader), {
      account_created: null,
      school_created: "school",
    });

    // A teacher synced from a roster before they ever sign in: their class
    // and its student arrive with no account to count them for.
    const teacher = await user();
    const person = randomUUID();
    const classId = await schools.transaction(async (client) => {
      await client.query(
        `INSERT INTO amp_people(id,tenant_id,given_name,handle,timezone)
         VALUES($1,$2,'Fixture','fixture-teacher-handle','America/New_York')`,
        [person, orgId],
      );
      const klass = await schools.createClassIn(client, orgId, {
        name: "Room 2",
        gradingKind: "year",
      });
      const today = await schools.today(client, "America/New_York");
      await schools.enroll(client, klass.id, person, "teacher", today);
      await schools.provisionStudentIn(
        client,
        orgId,
        { givenName: "Ada", familyName: "Example", classId: klass.id },
        null,
      );
      return klass.id;
    });
    await db.query("UPDATE amp_people SET account_id=$2 WHERE id=$1", [
      person,
      teacher,
    ]);
    assert.deepEqual(Object.keys(await milestones(teacher)), [
      "account_created",
    ]);
    // Signing in starts the class's pilot, and counts the class and its
    // first student for its teacher.
    assert.equal((await startTeacherPilots(schools, teacher)).started, 1);
    assert.deepEqual(Object.keys(await milestones(teacher)).sort(), [
      "account_created",
      "class_created",
      "student_joined",
    ]);
    void classId;
  },
);
