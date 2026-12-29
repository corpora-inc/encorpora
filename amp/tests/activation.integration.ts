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
import { schoolAccountId } from "../src/schools/principal.js";
import { buildApp } from "../src/server/app.js";
import { ApiError, PostgresRepository } from "../src/server/repository.js";
import { generateProblem } from "../src/math/engine.js";
import {
  PERSONA_STEPS,
  recordActivation,
  recordLearnerActivation,
} from "../src/analytics/activation.js";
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
  "5, 25 and 100 learners: a class's students count for its teacher, each learner once, and each step is the answer that brought the count there",
  database,
  async (t) => {
    const { db, user, post, answer } = await fixture(t);
    const schools = new SchoolRepository(db);
    const teacher = await user();
    await madeAgo(db, teacher, 20);
    const letters = (n: number) =>
      [...String(n).padStart(3, "0")]
        .map((digit) => "abcdefghij"[Number(digit)])
        .join("");
    const room = (className: string, names: string[], orgId?: string) =>
      startSchoolClass(schools, teacher, {
        requestId: randomUUID(),
        schoolName: "Fixture school",
        ...(orgId ? { orgId } : { newSchool: true }),
        className,
        timezone: "America/New_York",
        signerName: "Fixture Adult",
        signerTitle: "Teacher",
        agreementVersion: AGREEMENT_VERSION,
        authorized: true,
        names,
        gradeLevel: 4,
      });
    // The teacher's own school, "just my class": the students are the
    // school's people, and none is a learner of the teacher's account.
    const created = await room(
      "Room 1",
      Array.from({ length: 100 }, (_, i) => `Pupil ${letters(i)}`),
    );
    assert.equal(
      (
        await db.query(
          "SELECT count(*)::int AS n FROM amp_learners WHERE account_id=$1",
          [teacher],
        )
      ).rows[0].n,
      0,
    );
    const students = (
      await db.query<{ id: string; learner_id: string }>(
        `SELECT p.id,p.learner_id FROM amp_enrollments e JOIN amp_people p ON p.id=e.person_id
         WHERE e.class_id=$1 AND e.role='student' ORDER BY p.id`,
        [created.classId],
      )
    ).rows;
    assert.equal(students.length, 100);
    const says = (i: number) =>
      answer(schoolAccountId(students[i]!.id), students[i]!.learner_id, 1);
    const step = (name: string) => stepAt(db, teacher, name);
    const firstAnswer = async (i: number) =>
      (
        await db.query<{ at: Date }>(
          "SELECT min(created_at) AS at FROM amp_attempts WHERE learner_id=$1",
          [students[i]!.learner_id],
        )
      ).rows[0]!.at.getTime();

    // A class's answers count from when each student joined it, and a day is
    // the student's own: an answer from before the class counts for nothing.
    await says(0);
    await says(1);
    assert.equal(await step("second_day"), undefined, "both today");
    const [earliest] = (await attemptsOf(db, students[0]!.learner_id)) as [
      string,
    ];
    await moveAttempt(
      db,
      earliest,
      await localTime(db, "America/New_York", 2, "12:00"),
    );
    await recordLearnerActivation(db, students[1]!.learner_id, "answer");
    assert.equal(await step("second_day"), undefined, "before they joined");
    await db.query(
      "UPDATE amp_enrollments SET created_at=now()-interval '10 days' WHERE class_id=$1",
      [created.classId],
    );
    await recordLearnerActivation(db, students[1]!.learner_id, "answer");
    assert.equal(await step("second_day"), await firstAnswer(1));

    // Four learners, one of them answering again and sitting in a second
    // class of the same teacher: still four.
    await says(2);
    await says(3);
    const other = await room("Room 2", [], created.orgId);
    await db.query(
      `INSERT INTO amp_enrollments(id,class_id,person_id,role,begin_on,created_at)
       VALUES($1,$2,$3,'student',current_date,now()-interval '10 days')`,
      [randomUUID(), other.classId, students[0]!.id],
    );
    await says(0);
    assert.equal(await step("learners_5"), undefined);
    // The teacher's own practice is a learner of the account: the fifth,
    // with the four students. While it is a simulation it counts for nobody.
    const own = (
      await post(teacher, "/api/v1/start", {
        as: "myself",
        timezone: "America/New_York",
        birthYear: year - 30,
      })
    ).learnerId as string;
    const simulated = (on: boolean) =>
      db.query("UPDATE amp_learners SET simulation=$2 WHERE id=$1", [own, on]);
    await simulated(true);
    await answer(teacher, own, 1);
    await says(0);
    assert.equal(await step("learners_5"), undefined, "four real learners");
    await simulated(false);
    await says(0);
    const ownFirst = (
      await db.query<{ at: Date }>(
        "SELECT min(created_at) AS at FROM amp_attempts WHERE learner_id=$1",
        [own],
      )
    ).rows[0]!.at.getTime();
    assert.equal(await step("learners_5"), ownFirst);
    await says(4);
    await says(5);
    assert.equal(await step("learners_5"), ownFirst, "once");

    // With the teacher's own practice, the 25th learner is student 23 and the
    // 100th is student 98.
    for (let i = 6; i < 23; i++) await says(i);
    assert.equal(await step("learners_25"), undefined, "24 learners");
    await says(23);
    assert.equal(await step("learners_25"), await firstAnswer(23));
    for (let i = 24; i < 98; i++) await says(i);
    assert.equal(await step("learners_100"), undefined, "99 learners");
    await says(98);
    assert.equal(await step("learners_100"), await firstAnswer(98));
    await says(99);
    assert.equal(await step("learners_100"), await firstAnswer(98), "once");
    assert.equal(await step("learners_25"), await firstAnswer(23), "once");
    // The steps hold no learner: a time and the account's persona only.
    assert.deepEqual(
      (
        await db.query(
          "SELECT * FROM amp_activation_milestones WHERE account_id=$1 AND step='learners_100'",
          [teacher],
        )
      ).fields.map((field) => field.name),
      ["account_id", "step", "persona", "first_at"],
    );

    // A co-op: the parent's own children are the account's learners and its
    // class's students, and each counts once. A student from another family
    // whose parent approved is that parent's learner now, and still counts
    // for the teacher of the class they are in.
    const tutor = await user();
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
    for (const child of children) await answer(tutor, child, 1);
    assert.equal(
      await stepAt(db, tutor, "learners_5"),
      undefined,
      "four learners, each both the account's and its class's",
    );
    const guest = await post(tutor, "/api/v1/family/class/students", {
      birthYear: year - 14,
      nickname: "KL",
    });
    const mother = await user();
    await db.query("UPDATE amp_learners SET account_id=$2 WHERE id=$1", [
      guest.learnerId,
      mother,
    ]);
    await answer(mother, guest.learnerId, 1);
    assert.equal(
      await stepAt(db, tutor, "learners_5"),
      (
        await db.query<{ at: Date }>(
          "SELECT min(created_at) AS at FROM amp_attempts WHERE learner_id=$1",
          [guest.learnerId],
        )
      ).rows[0]!.at.getTime(),
    );
    assert.equal(await stepAt(db, mother, "learners_5"), undefined);
    assert.ok(await stepAt(db, mother, "first_answer"));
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
