import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { assertTestDatabaseTarget } from "../scripts/test-database-preflight.js";
import { STUDY_ACCESS_ENDS } from "../src/access-grants/contracts.js";
import { STUDY_STOP_GRACE_MS } from "../src/access-grants/repository.js";
import { adultPracticeEnd } from "../src/account/adult-access.js";
import { FamilyRepository } from "../src/family/repository.js";
import { joinStudy, stopSharing } from "../src/research/join.js";
import {
  researchConsent,
  type JoinApplication,
} from "../src/research/join-terms.js";
import { AGREEMENT_VERSION } from "../src/schools/agreement.js";
import {
  STUDY_CLASS_GRACE_DAYS,
  classPractice,
  classPracticeGate,
  classRecheckAt,
  schoolPilotAccess,
} from "../src/schools/pilot-access.js";
import {
  acceptClassAuthorization,
  classPilotState,
  extendTeacherPilot,
  startSchool,
  startSchoolClass,
  GRACE_DAYS,
  PILOT_DAYS,
} from "../src/schools/pilots.js";
import { SchoolRepository } from "../src/schools/repository.js";

/* Study access covers a study educator's class (docs/research-join.md, "An
   educator's class"), over a real database: while the account that started
   a school as "Just my class" has study access, its classes' pilots don't
   run out; a teacher outside the study, and a school with several teachers,
   have the pilot's own dates; and when study access ends the class has the
   later of its pilot's end and 14 more days. */

const enabled = { skip: !process.env.AMP_TEST_DATABASE_URL };
const DAY = 86_400_000;
const educator: JoinApplication = {
  role: "educator",
  learners: 20,
  bands: ["3-5"],
  setting: "microschool",
  place: "GA",
  tests: [],
};
const agree = { version: researchConsent.version, agreed: true as const };
const classInput = (className = "Math") => ({
  requestId: randomUUID(),
  schoolName: "Fixture School",
  className,
  timezone: "UTC",
  signerName: "Fixture Teacher",
  agreementVersion: AGREEMENT_VERSION,
  authorized: true as const,
});

async function fixture(t: test.TestContext) {
  const url = new URL(process.env.AMP_TEST_DATABASE_URL!);
  assertTestDatabaseTarget(url.href);
  const admin = new Pool({ connectionString: url.href, max: 1 });
  const schema = `study_class_${randomUUID().replaceAll("-", "")}`;
  await admin.query(`CREATE SCHEMA ${schema}`);
  url.searchParams.set("options", `-c search_path=${schema}`);
  await migrate(url.href);
  const pool = new Pool({ connectionString: url.href, max: 4 });
  t.after(async () => {
    await pool.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  });
  return {
    pool,
    schools: new SchoolRepository(pool),
    families: new FamilyRepository(pool, false),
  };
}

async function mailbox(pool: Pool, email: string) {
  const id = randomUUID();
  await pool.query(
    'INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt") VALUES($1,$2,$3,true,now(),now())',
    [id, "Fixture", email],
  );
  return `amp|${id}`;
}

/** The account's one pilot, as if it began `days` ago. */
const pilotBegan = (pool: Pool, account: string, days: number) =>
  pool.query(
    `UPDATE amp_teacher_pilots SET started_at=now()-make_interval(days=>$2::int),
       ends_at=now()-make_interval(days=>$2::int-$3::int),
       grace_ends_at=now()-make_interval(days=>$2::int-$4::int) WHERE account_id=$1`,
    [account, days, PILOT_DAYS, PILOT_DAYS + GRACE_DAYS],
  );

/** A teacher's solo school, one class and one student in it. */
async function classroom(pool: Pool, schools: SchoolRepository, email: string) {
  const teacher = await mailbox(pool, email);
  const created = await startSchoolClass(schools, teacher, classInput());
  const student = await schools.provisionStudent(created.orgId, {
    givenName: "Ada",
    classId: created.classId,
  });
  return { teacher, ...created, student };
}

async function join(families: FamilyRepository, account: string) {
  const outcome = await joinStudy(families, account, {
    application: educator,
    consent: agree,
  });
  assert.equal(outcome.full, false);
}

test(
  "a study educator's class past its pilot's last day still practices; a teacher's outside the study does not",
  enabled,
  async (t) => {
    const { pool, schools, families } = await fixture(t);
    const inStudy = await classroom(pool, schools, "in.study@school.example");
    const outside = await classroom(pool, schools, "outside@school.example");
    await join(families, inStudy.teacher);
    // Day 50: past the 30 days and the 14 of grace.
    await pilotBegan(pool, inStudy.teacher, 50);
    await pilotBegan(pool, outside.teacher, 50);

    const held = await schoolPilotAccess(pool, inStudy.student.learnerId);
    assert.equal(held.managed, true);
    assert.equal(held.active, true);
    assert.ok(held.until!.getTime() >= STUDY_ACCESS_ENDS.getTime());
    assert.equal(await classPracticeGate(pool, inStudy.classId), null);
    // The teacher's screens: held by the study, no date decides.
    const state = await classPilotState(pool, inStudy.classId, inStudy.teacher);
    assert.equal(state.study, true);
    assert.equal(state.status, "grace");
    assert.equal(state.eligible, true);
    assert.deepEqual(state.coverage, { students: 1, paid: 0, covered: 1 });
    // The teacher's own practice runs as long as the class's.
    assert.ok(
      (await adultPracticeEnd(pool, inStudy.teacher))!.getTime() >=
        STUDY_ACCESS_ENDS.getTime(),
    );

    const lapsed = await schoolPilotAccess(pool, outside.student.learnerId);
    assert.equal(lapsed.active, false);
    assert.equal(await classPracticeGate(pool, outside.classId), "ended");
    const ended = await classPilotState(pool, outside.classId, outside.teacher);
    assert.equal(ended.study, false);
    assert.equal(ended.status, "expired");

    // A second class the educator starts in the same school is held too.
    const second = await startSchoolClass(schools, inStudy.teacher, {
      ...classInput("Science"),
      orgId: inStudy.orgId,
    });
    const more = await schools.provisionStudent(inStudy.orgId, {
      givenName: "Grace",
      classId: second.classId,
    });
    assert.equal((await schoolPilotAccess(pool, more.learnerId)).active, true);
  },
);

test(
  "a class is held from the day its educator joins, and joining before the class exists holds it too",
  enabled,
  async (t) => {
    const { pool, schools, families } = await fixture(t);
    // Joined first, as a parent's account would; the class comes later.
    const teacher = await mailbox(pool, "joins.first@school.example");
    await join(families, teacher);
    const created = await startSchoolClass(schools, teacher, classInput());
    const student = await schools.provisionStudent(created.orgId, {
      givenName: "Ada",
      classId: created.classId,
    });
    const state = await classPilotState(pool, created.classId, teacher);
    assert.equal(state.study, true);
    // Inside the pilot's own days the dates are the pilot's.
    assert.equal(state.status, "active");
    await pilotBegan(pool, teacher, 60);
    assert.equal(
      (await schoolPilotAccess(pool, student.learnerId)).active,
      true,
    );
  },
);

test(
  "after sharing stops, a class past its pilot keeps practicing 14 more days, then pauses",
  enabled,
  async (t) => {
    const { pool, schools, families } = await fixture(t);
    const { teacher, classId, student } = await classroom(
      pool,
      schools,
      "stops@school.example",
    );
    await join(families, teacher);
    await pilotBegan(pool, teacher, 50);
    const stoppedAt = Date.now();
    await stopSharing(families, teacher);

    const access = await schoolPilotAccess(pool, student.learnerId);
    assert.equal(access.active, true);
    // Study access ends a few minutes after the stop; the class has
    // `STUDY_CLASS_GRACE_DAYS` from there.
    const expected =
      stoppedAt + STUDY_STOP_GRACE_MS + STUDY_CLASS_GRACE_DAYS * DAY;
    assert.ok(Math.abs(access.until!.getTime() - expected) < 60_000);
    assert.equal(STUDY_CLASS_GRACE_DAYS, 14);
    const state = await classPilotState(pool, classId, teacher);
    assert.equal(state.status, "grace");
    assert.equal(Date.parse(state.graceEndsAt!), access.until!.getTime());
    // Once the stop's own minutes have passed the study holds nothing.
    await pool.query(
      "UPDATE amp_access_gifts SET activated_at=now()-interval '40 days',ends_at=now()-interval '1 minute' WHERE account_id=$1 AND source='research'",
      [teacher],
    );
    assert.equal((await classPilotState(pool, classId, teacher)).study, false);
    // The class is asked again when those days end.
    const recheck = (await classRecheckAt(pool, classId, teacher))!;
    assert.ok(
      Math.abs(
        Date.parse(recheck) -
          (Date.now() - 60_000 + STUDY_CLASS_GRACE_DAYS * DAY),
      ) < 60_000,
      recheck,
    );

    // 15 days on: paused, as any class past its pilot.
    await pool.query(
      "UPDATE amp_access_gifts SET ends_at=now()-interval '15 days' WHERE account_id=$1 AND source='research'",
      [teacher],
    );
    assert.equal(
      (await schoolPilotAccess(pool, student.learnerId)).active,
      false,
    );
    assert.equal(await classPracticeGate(pool, classId), "ended");
    assert.equal(
      (await classPilotState(pool, classId, teacher)).status,
      "expired",
    );
    assert.equal((await classPractice(pool, classId, teacher)).gate, "ended");

    // Joining again holds the class again.
    await join(families, teacher);
    assert.equal(
      (await schoolPilotAccess(pool, student.learnerId)).active,
      true,
    );
  },
);

test(
  "a class that came without a pilot can still be started past the pilot's days, and is held once it is",
  enabled,
  async (t) => {
    const { pool, schools, families } = await fixture(t);
    const inStudy = await classroom(pool, schools, "new.year@school.example");
    const outside = await classroom(pool, schools, "no.study@school.example");
    await join(families, inStudy.teacher);
    await pilotBegan(pool, inStudy.teacher, 50);
    await pilotBegan(pool, outside.teacher, 50);
    // As a new school year or an import makes one: a class and its
    // teacher, and no pilot joined.
    const bare = async (orgId: string, teacher: string) => {
      const person = (
        await pool.query<{ id: string }>(
          "SELECT id FROM amp_people WHERE account_id=$1 AND tenant_id=$2",
          [teacher, orgId],
        )
      ).rows[0]!.id;
      const klass = await schools.transaction(async (client) => {
        const made = await schools.createClassIn(
          client,
          orgId,
          { name: "Next year", gradingKind: "year" },
          person,
        );
        const org = await schools.org(client, orgId);
        await schools.enroll(
          client,
          made.id,
          person,
          "teacher",
          await schools.today(client, org.timezone),
        );
        return made;
      });
      return klass.id as string;
    };
    const held = await bare(inStudy.orgId, inStudy.teacher);
    // Offered to start, with no date: the study will hold it.
    const before = await classPilotState(pool, held, inStudy.teacher);
    assert.equal(before.status, "ready");
    assert.equal(before.eligible, true);
    assert.equal(before.study, true);
    // Start: the teacher accepts the agreement for the class, as the screen
    // asks, and the class joins the account's pilot.
    await acceptClassAuthorization(schools, inStudy.teacher, held, {
      version: AGREEMENT_VERSION,
      signerName: "Fixture Teacher",
      authorized: true,
    });
    const student = await schools.provisionStudent(inStudy.orgId, {
      givenName: "Lin",
      classId: held,
    });
    assert.equal(
      (await schoolPilotAccess(pool, student.learnerId)).active,
      true,
    );
    const after = await classPilotState(pool, held, inStudy.teacher);
    assert.equal(after.study, true);
    assert.equal(after.status, "grace");
    // Outside the study the same class can't be started: the pilot is over.
    const over = await bare(outside.orgId, outside.teacher);
    const ended = await classPilotState(pool, over, outside.teacher);
    assert.equal(ended.eligible, false);
    assert.equal(ended.study, false);
  },
);

test(
  "study access an operator revoked ends the hold from the revocation, with the same days after",
  enabled,
  async (t) => {
    const { pool, schools, families } = await fixture(t);
    const { teacher, classId, student } = await classroom(
      pool,
      schools,
      "revoked@school.example",
    );
    await join(families, teacher);
    await pilotBegan(pool, teacher, 50);
    // Revoked 3 days ago; the gift's own end is untouched.
    await pool.query(
      "UPDATE amp_access_gifts SET revoked_at=now()-interval '3 days' WHERE account_id=$1 AND source='research'",
      [teacher],
    );
    const access = await schoolPilotAccess(pool, student.learnerId);
    assert.equal(access.active, true);
    assert.ok(
      Math.abs(
        access.until!.getTime() -
          (Date.now() + (STUDY_CLASS_GRACE_DAYS - 3) * DAY),
      ) < 60_000,
    );
    assert.equal((await classPilotState(pool, classId, teacher)).study, false);
    await pool.query(
      "UPDATE amp_access_gifts SET revoked_at=now()-interval '15 days' WHERE account_id=$1 AND source='research'",
      [teacher],
    );
    assert.equal(
      (await schoolPilotAccess(pool, student.learnerId)).active,
      false,
    );
  },
);

test(
  "when study access ends inside the pilot, or under an operator's extension, the later date stands",
  enabled,
  async (t) => {
    const { pool, schools, families } = await fixture(t);
    const { teacher, student } = await classroom(
      pool,
      schools,
      "early@school.example",
    );
    await join(families, teacher);
    // Day 5 of the pilot: its own grace ends on day 44, later than 14 days
    // after the stop.
    await pilotBegan(pool, teacher, 5);
    const pilotEnd = (
      await pool.query<{ grace_ends_at: Date }>(
        "SELECT grace_ends_at FROM amp_teacher_pilots WHERE account_id=$1",
        [teacher],
      )
    ).rows[0]!.grace_ends_at;
    await stopSharing(families, teacher);
    assert.equal(
      (await schoolPilotAccess(pool, student.learnerId)).until!.getTime(),
      pilotEnd.getTime(),
    );
    // An extension past both is the end.
    const pilot = (
      await pool.query<{ id: string }>(
        "SELECT id FROM amp_teacher_pilots WHERE account_id=$1",
        [teacher],
      )
    ).rows[0]!.id;
    const until = new Date(Date.now() + 90 * DAY).toISOString();
    await extendTeacherPilot(schools, {
      pilotId: pilot,
      until,
      reason: "Fixture",
      operatorReference: "fixture",
    });
    assert.equal(
      (await schoolPilotAccess(pool, student.learnerId)).until!.toISOString(),
      until,
    );
  },
);

test(
  "a school with several teachers is unchanged: its classes run on the pilot's dates, in the study or not",
  enabled,
  async (t) => {
    const { pool, schools, families } = await fixture(t);
    const leader = await mailbox(pool, "leader@school.example");
    // "I run a school": not "Just my class".
    const school = await startSchool(schools, leader, {
      requestId: randomUUID(),
      schoolName: "Fixture Academy",
      timezone: "UTC",
      signerName: "Fixture Leader",
      agreementVersion: AGREEMENT_VERSION,
      authorized: true,
    });
    const created = await startSchoolClass(schools, leader, {
      ...classInput(),
      orgId: school.orgId,
    });
    const student = await schools.provisionStudent(school.orgId, {
      givenName: "Ada",
      classId: created.classId,
    });
    await join(families, leader);
    assert.equal(
      (await classPilotState(pool, created.classId, leader)).study,
      false,
    );
    // Its end is the pilot's own, to the instant, while the pilot runs.
    const own = (
      await pool.query<{ grace_ends_at: Date }>(
        "SELECT grace_ends_at FROM amp_teacher_pilots WHERE account_id=$1",
        [leader],
      )
    ).rows[0]!.grace_ends_at;
    assert.equal(
      (await schoolPilotAccess(pool, student.learnerId)).until!.getTime(),
      own.getTime(),
    );
    await pilotBegan(pool, leader, 50);
    assert.equal(
      (await schoolPilotAccess(pool, student.learnerId)).active,
      false,
    );
    assert.equal(await classPracticeGate(pool, created.classId), "ended");

    // A solo school made multi-teacher later stops being held.
    const solo = await classroom(pool, schools, "was.solo@school.example");
    await join(families, solo.teacher);
    await pilotBegan(pool, solo.teacher, 50);
    assert.equal(
      (await schoolPilotAccess(pool, solo.student.learnerId)).active,
      true,
    );
    await pool.query("UPDATE amp_orgs SET solo=false WHERE id=$1", [
      solo.orgId,
    ]);
    assert.equal(
      (await schoolPilotAccess(pool, solo.student.learnerId)).active,
      false,
    );
  },
);
