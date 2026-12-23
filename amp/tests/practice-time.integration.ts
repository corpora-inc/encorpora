import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { recomputePracticeWeeks } from "../scripts/recompute-practice-weeks.js";
import { schoolAdmin } from "../scripts/school-admin.js";
import { registerFamilyRoutes } from "../src/family/routes.js";
import {
  ACTIVITY_SURFACES,
  PRACTICE_SURFACES,
  practiceSurfaceSql,
} from "../src/learning/practice-time.js";
import { generateProblem } from "../src/math/engine.js";
import { firstSession } from "../src/parent-followup/summary.js";
import { hashStudentToken } from "../src/schools/principal.js";
import { SchoolRepository } from "../src/schools/repository.js";
import { registerSchoolRoutes } from "../src/schools/routes.js";
import { buildApp } from "../src/server/app.js";
import { refuseStudentTokens } from "../src/server/auth.js";
import { ApiError, PostgresRepository } from "../src/server/repository.js";
import { practiceMinutes } from "../src/web/lib/practice-minutes.js";
import { schoolDay } from "./helpers/school-day.js";
import { config as billingConfig } from "./stripe-fixtures.js";

/*
 * Practice time is time working math (src/learning/practice-time.ts). The
 * case that showed it was not: a child answers five problems in about five
 * minutes and spends twenty-five in the arcade and the market the same day.
 * Their family read "31 min" of practice. Every reader must say 5.
 */
const MINUTE = 60_000;
const PRACTICE_MS = 5 * MINUTE + 20_000;
const GAMES_MS = 25 * MINUTE + 8_000;

async function fixture(t: test.TestContext, name: string) {
  const url = process.env.AMP_TEST_DATABASE_URL!;
  const schema = `amp_${name}_${randomUUID().replaceAll("-", "")}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  const scoped = new URL(url);
  scoped.searchParams.set("options", `-c search_path=${schema}`);
  await admin.query(`CREATE SCHEMA ${schema}`);
  await migrate(scoped.href);
  const learning = new PostgresRepository(scoped.href);
  const authenticate = refuseStudentTokens(async (request) => {
    const header = request.headers.authorization;
    if (header?.startsWith("Bearer amp|")) return header.slice(7);
    throw new ApiError(401, "Sign in to continue");
  });
  const app = buildApp({ repository: learning, authenticate });
  t.after(async () => {
    await app.close();
    await learning.close();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  });
  return { learning, db: learning.pool, app, authenticate };
}
const weekMs = async (db: Pool, learner: string) =>
  Number(
    (
      await db.query(
        "SELECT COALESCE(sum(active_ms),0) AS ms FROM amp_learner_weeks WHERE learner_id=$1",
        [learner],
      )
    ).rows[0].ms,
  );

test(
  "a family reads practice time, never game or market time: the chart, Today, the record, the mail and the week",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const { learning, db, app, authenticate } = await fixture(t, "practice");
    await registerFamilyRoutes(app, {
      renderer: { render: async () => Buffer.from("%PDF-fixture") },
      billingConfig,
      pool: db,
      authenticate,
      approvals: {
        secret: "fixture-secret-for-practice-time-tests",
        origin: "https://amp.example.test",
      },
    });
    await app.ready();
    const get = async (path: string, account: string) => {
      const response = await app.inject({
        method: "GET",
        url: path,
        headers: { authorization: `Bearer ${account}` },
      });
      assert.equal(response.statusCode, 200, response.body);
      return response.json();
    };

    const id = randomUUID();
    await db.query(
      `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt") VALUES($1,'Parent',$2,true,now(),now())`,
      [id, `${id}@example.test`],
    );
    const account = `amp|${id}`;
    await db.query(
      "INSERT INTO amp_parent_consents(account_id,policy_version,verification_method,evidence_reference) VALUES($1,'fixture','verified','fixture')",
      [account],
    );
    const created = await app.inject({
      method: "POST",
      url: "/api/v1/learners",
      headers: { authorization: `Bearer ${account}` },
      payload: { name: "Maya", birthYear: 2016 },
    });
    assert.equal(created.statusCode, 201, created.body);
    const child = created.json().id as string;
    const family = (
      await db.query("SELECT org_id FROM amp_families WHERE account_id=$1", [
        account,
      ])
    ).rows[0].org_id as string;

    // Five problems today.
    const now = Date.now();
    await learning.transaction(account, child, async (tx) => {
      for (let index = 0; index < 5; index++) {
        const problem = generateProblem("multiply-facts", randomUUID());
        await tx.saveProblem(problem);
        await tx.saveAttempt({
          id: randomUUID(),
          requestId: randomUUID(),
          problemId: problem.public.id,
          skillId: problem.public.skillId,
          templateId: "multiply-facts",
          response: problem.answer,
          correct: true,
          assisted: false,
          answer: problem.answer,
          explanation: problem.explanation,
          createdAt: new Date(now - (5 - index) * 1000).toISOString(),
        });
      }
      await tx.saveLevelDay(await tx.frontier());
    });
    // The day as the heartbeat stores it: each surface apart. Five minutes
    // and twenty seconds on problems and their help, twenty-five minutes in
    // the arcade, the market and the studio (`other`), a look at Pathways.
    const today = schoolDay();
    await db.query(
      `INSERT INTO amp_active_days(learner_id,day,surface,skill_id,active_ms) VALUES
         ($1,$2,'practice','multiply-facts',$3),($1,$2,'hint','multiply-facts',15000),
         ($1,$2,'example','multiply-facts',5000),($1,$2,'other','',$4),($1,$2,'map','',40000)`,
      [child, today, PRACTICE_MS - 20_000, GAMES_MS],
    );

    const projection = await get(`/api/v1/families/${family}`, account);
    await t.test("the child's daily chart", async () => {
      const time = await get(
        `/api/v1/families/${family}/children/${child}/time?period=week&from=${projection.today.week.from}`,
        account,
      );
      const day = time.days.find(
        (entry: { day: string }) => entry.day === today,
      );
      assert.equal(day.minutes, 5.3);
      assert.equal(day.problems, 5);
      assert.equal(practiceMinutes(day.minutes, day.problems), "5 min");
      assert.equal(time.minutes, 5);
    });
    await t.test("Today's card and the family's week", () => {
      const card = projection.children.find(
        (entry: { id: string }) => entry.id === child,
      ).week;
      assert.equal(card.minutes, 5.3);
      assert.equal(projection.today.week.minutes, 5.3);
    });
    await t.test("the child's record, week by week", async () => {
      const record = await get(
        `/api/v1/families/${family}/children/${child}/progress`,
        account,
      );
      const minutes = record.weeks.reduce(
        (sum: number, week: { minutes: number }) => sum + week.minutes,
        0,
      );
      assert.ok(Math.abs(minutes - 5.3) < 0.051, String(minutes));
    });
    await t.test("the mail's first session", async () => {
      const first = await firstSession(db, child);
      assert.equal(first.answers, 5);
      assert.ok(Math.abs(first.minutes - PRACTICE_MS / MINUTE) < 1e-9);
    });
    await t.test(
      "the stored week, as the heartbeat's trigger adds it",
      async () => {
        assert.equal(await weekMs(db, child), PRACTICE_MS);
      },
    );
    await t.test(
      "nothing stored is lost: the days keep every surface",
      async () => {
        const stored = await db.query(
          "SELECT sum(active_ms)::int AS ms FROM amp_active_days WHERE learner_id=$1",
          [child],
        );
        assert.equal(stored.rows[0].ms, PRACTICE_MS + GAMES_MS + 40_000);
      },
    );

    await t.test("a day of games alone is not a day of practice", async () => {
      const sibling = (
        await app.inject({
          method: "POST",
          url: "/api/v1/learners",
          headers: { authorization: `Bearer ${account}` },
          payload: { name: "Noor", birthYear: 2015 },
        })
      ).json().id as string;
      await db.query(
        "INSERT INTO amp_active_days(learner_id,day,surface,active_ms) VALUES($1,$2,'other',1200000)",
        [sibling, today],
      );
      const time = await get(
        `/api/v1/families/${family}/children/${sibling}/time?period=week&from=${projection.today.week.from}`,
        account,
      );
      assert.equal(time.minutes, 0);
      assert.deepEqual(
        time.days.filter((entry: { minutes: number }) => entry.minutes > 0),
        [],
      );
      assert.equal(await weekMs(db, sibling), 0);
      const again = await get(`/api/v1/families/${family}`, account);
      const row = again.children.find(
        (entry: { id: string }) => entry.id === sibling,
      );
      assert.equal(row.week.minutes, 0);
      assert.equal(row.week.lastPracticed, null);
    });

    await t.test(
      "the week's trigger and the one definition name the same surfaces",
      async () => {
        const each = (
          await app.inject({
            method: "POST",
            url: "/api/v1/learners",
            headers: { authorization: `Bearer ${account}` },
            payload: { name: "Ines", birthYear: 2014 },
          })
        ).json().id as string;
        for (const surface of ACTIVITY_SURFACES) {
          const before = await weekMs(db, each);
          await db.query(
            "INSERT INTO amp_active_days(learner_id,day,surface,active_ms) VALUES($1,$2,$3,1000)",
            [each, today, surface],
          );
          await db.query(
            "UPDATE amp_active_days SET active_ms=active_ms+59000 WHERE learner_id=$1 AND surface=$2",
            [each, surface],
          );
          assert.equal(
            (await weekMs(db, each)) - before,
            (PRACTICE_SURFACES as readonly string[]).includes(surface)
              ? MINUTE
              : 0,
            surface,
          );
        }
        const read = await db.query(
          `SELECT sum(active_ms)::int AS ms FROM amp_active_days a WHERE learner_id=$1 AND ${practiceSurfaceSql("a.surface")}`,
          [each],
        );
        assert.equal(read.rows[0].ms, await weekMs(db, each));
      },
    );

    await t.test(
      "weeks stored before the fix are recomputed exactly from the days: a dry run first",
      async () => {
        // As the old trigger left them: every surface in the week.
        await db.query(
          `INSERT INTO amp_learner_weeks(learner_id,week,active_ms)
         SELECT learner_id,date_trunc('week',day)::date,sum(active_ms) FROM amp_active_days GROUP BY 1,2
         ON CONFLICT(learner_id,week) DO UPDATE SET active_ms=EXCLUDED.active_ms`,
        );
        const stored = await weekMs(db, child);
        assert.equal(stored, PRACTICE_MS + GAMES_MS + 40_000);
        const other = await db.query(
          "SELECT attempts,hint_ms,example_ms FROM amp_learner_weeks WHERE learner_id=$1",
          [child],
        );

        const dry = await recomputePracticeWeeks(db);
        assert.equal(dry.written, 0);
        assert.equal(await weekMs(db, child), stored);
        assert.equal(dry.weeks.length, 1);
        // Three children's weeks: one of five minutes, one of games alone,
        // one with a minute on each of the eight surfaces.
        const plan = dry.weeks[0]!;
        assert.equal(plan.changing, 3);
        assert.equal(plan.rising, 0);
        assert.equal(plan.unexplained, 0);
        const before =
          (PRACTICE_MS + GAMES_MS + 40_000 + 1_200_000 + 8 * MINUTE) / MINUTE;
        const after = (PRACTICE_MS + 6 * MINUTE) / MINUTE;
        assert.ok(
          Math.abs(plan.minutes_before - before) < 0.051,
          String(plan.minutes_before),
        );
        assert.ok(
          Math.abs(plan.minutes_after - after) < 0.051,
          String(plan.minutes_after),
        );

        const applied = await recomputePracticeWeeks(db, { apply: true });
        assert.equal(applied.written, 3);
        assert.equal(await weekMs(db, child), PRACTICE_MS);
        assert.deepEqual(
          (
            await db.query(
              "SELECT attempts,hint_ms,example_ms FROM amp_learner_weeks WHERE learner_id=$1",
              [child],
            )
          ).rows,
          other.rows,
        );
        // Again: nothing left to write.
        const again = await recomputePracticeWeeks(db, { apply: true });
        assert.deepEqual(again, { weeks: [], written: 0 });
      },
    );
  },
);

test(
  "a student's heartbeat: games are not practice, a stretch of thought counts, two devices share one clock",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const { db, app, authenticate } = await fixture(t, "beat");
    const schools = new SchoolRepository(db);
    await registerSchoolRoutes(app, { pool: db, authenticate });
    await app.ready();
    const post = (token: string, payload: object) =>
      app.inject({
        method: "POST",
        url: "/api/v1/school/student/activity",
        headers: { authorization: `Bearer ${token}` },
        payload,
      });
    const org = (await schoolAdmin(schools, "create-org", {
      kind: "school",
      name: "Practice Time School",
      timezone: "America/New_York",
      agreement: {
        version: "fixture-1",
        signerName: "Fixture Signer",
        signerTitle: "Head of School",
      },
    })) as { id: string };
    await schoolAdmin(schools, "issue-license", {
      orgId: org.id,
      seats: 30,
      endsAt: new Date(Date.now() + 365 * 86_400_000).toISOString(),
    });
    const period = await schools.createClass(org.id, { name: "Period 1" });
    const teacher = `amp|teacher-${randomUUID()}`;
    await schools.addStaff({
      orgId: org.id,
      role: "teacher",
      givenName: "Fixture",
      accountId: teacher,
      classId: period.id,
    });
    async function enrolled() {
      const student = await schools.provisionStudent(org.id, {
        givenName: "Fixture",
        gradeLevel: 4,
        classId: period.id,
      });
      const device = async () =>
        (
          await schools.issueStudentSession({
            personId: student.personId,
            mode: "personal",
          })
        ).token;
      return { ...student, token: await device(), device };
    }
    /** The student's sign-ins were all last credited `seconds` ago. */
    const age = (personId: string, seconds: number) =>
      db.query(
        "UPDATE amp_student_sessions SET last_seen_at=now()-make_interval(secs=>$2),credited_at=now()-make_interval(secs=>$2) WHERE person_id=$1",
        [personId, seconds],
      );
    const stored = async (learnerId: string, surface?: string) =>
      Number(
        (
          await db.query(
            "SELECT COALESCE(sum(active_ms),0) AS ms FROM amp_active_days WHERE learner_id=$1 AND ($2::text IS NULL OR surface=$2)",
            [learnerId, surface ?? null],
          )
        ).rows[0].ms,
      );
    const today = schoolDay();

    await t.test(
      "five minutes of problems and twenty-five in the arcade and the market read as five",
      async () => {
        const student = await enrolled();
        const beat = async (surface: string, activeMs: number) => {
          await age(student.personId, 120);
          const response = await post(student.token, {
            deltas: [{ surface, activeMs }],
          });
          assert.equal(response.statusCode, 204, response.body);
        };
        // Two problems, the market, a game, three more problems, a game.
        for (const ms of [90_000, 40_000]) await beat("practice", ms);
        for (let sent = 0; sent < 5 * MINUTE; sent += 60_000)
          await beat("other", 60_000);
        for (let sent = 0; sent < 10 * MINUTE; sent += 60_000)
          await beat("other", 60_000);
        for (const ms of [90_000, 60_000, 40_000]) await beat("practice", ms);
        for (let sent = 0; sent < 10 * MINUTE; sent += 60_000)
          await beat("other", 60_000);
        assert.equal(await stored(student.learnerId, "practice"), PRACTICE_MS);
        assert.equal(await stored(student.learnerId, "other"), 25 * MINUTE);

        const activity = await app.inject({
          method: "GET",
          url: `/api/v1/school/classes/${period.id}/activity?from=${today}&to=${today}`,
          headers: { authorization: `Bearer ${teacher}` },
        });
        assert.equal(activity.statusCode, 200, activity.body);
        const row = activity
          .json()
          .students.find(
            (s: { personId: string }) => s.personId === student.personId,
          );
        assert.equal(row.activeMinutes, 5.3);
        assert.equal(row.daysActive, 1);
        assert.equal(await weekMs(db, student.learnerId), PRACTICE_MS);
      },
    );

    await t.test(
      "a stretch of thought is credited: four quiet minutes, then the answer",
      async () => {
        const student = await enrolled();
        // The page sends a long stretch as deltas of 90 s at most.
        assert.equal(
          (
            await post(student.token, {
              deltas: [{ surface: "practice", activeMs: 90_001 }],
            })
          ).statusCode,
          400,
        );
        await age(student.personId, 4 * 60);
        const thought = await post(student.token, {
          deltas: [
            { surface: "practice", activeMs: 90_000 },
            { surface: "practice", activeMs: 90_000 },
            { surface: "practice", activeMs: 60_000 },
          ],
        });
        assert.equal(thought.statusCode, 204, thought.body);
        assert.equal(await stored(student.learnerId), 4 * MINUTE);
        // Straight after, only the slack: wall time is the bound.
        await post(student.token, {
          deltas: [{ surface: "practice", activeMs: 90_000 }],
        });
        const gained = (await stored(student.learnerId)) - 4 * MINUTE;
        assert.ok(gained > 0 && gained <= 6_000, String(gained));
        // However long the gap, one heartbeat is a stretch of thought and
        // the half minute between heartbeats at most.
        await age(student.personId, 3_600);
        const before = await stored(student.learnerId);
        await post(student.token, {
          deltas: Array.from({ length: 5 }, () => ({
            surface: "practice",
            activeMs: 90_000,
          })),
        });
        // Each delta is scaled and rounded down: a millisecond apiece.
        const capped = (await stored(student.learnerId)) - before;
        assert.ok(capped > 329_990 && capped <= 330_000, String(capped));
      },
    );

    await t.test(
      "two devices at once: one learner, one clock, no minute twice",
      async () => {
        const student = await enrolled();
        const second = await student.device();
        await age(student.personId, 60);
        const first = await post(student.token, {
          deltas: [{ surface: "practice", activeMs: 60_000 }],
        });
        assert.equal(first.statusCode, 204, first.body);
        assert.equal(await stored(student.learnerId), 60_000);
        // The other device claims the same minute: only the slack is left.
        const twice = await post(second, {
          deltas: [{ surface: "practice", activeMs: 60_000 }],
        });
        assert.equal(twice.statusCode, 204, twice.body);
        const gained = (await stored(student.learnerId)) - 60_000;
        assert.ok(gained >= 0 && gained <= 6_000, String(gained));
        // One after the other, each minute once: both are credited.
        await age(student.personId, 30);
        await post(second, {
          deltas: [{ surface: "practice", activeMs: 30_000 }],
        });
        await age(student.personId, 30);
        await post(student.token, {
          deltas: [{ surface: "practice", activeMs: 30_000 }],
        });
        assert.equal(
          (await stored(student.learnerId)) - 60_000 - gained,
          60_000,
        );
      },
    );

    await t.test(
      "another sign-in that is only open takes nothing from the one at work",
      async () => {
        const student = await enrolled();
        const open = await student.device();
        await age(student.personId, 210);
        // The other device's page asked for something ten seconds ago: it
        // was seen, and credited nothing.
        await db.query(
          "UPDATE amp_student_sessions SET last_seen_at=now()-interval '10 seconds' WHERE token_hash=$1",
          [hashStudentToken(open)],
        );
        const thought = await post(student.token, {
          deltas: [
            { surface: "practice", activeMs: 90_000 },
            { surface: "practice", activeMs: 90_000 },
            { surface: "practice", activeMs: 30_000 },
          ],
        });
        assert.equal(thought.statusCode, 204, thought.body);
        assert.equal(await stored(student.learnerId), 210_000);
      },
    );

    await t.test(
      "two devices in the same instant: the heartbeats take turns, the minute counts once",
      async () => {
        const student = await enrolled();
        const second = await student.device();
        await age(student.personId, 60);
        // Both arrive while the student's sign-ins are held, so both have
        // started before either can be credited.
        const holder = await db.connect();
        try {
          await holder.query("BEGIN");
          const holding = (await holder.query("SELECT pg_backend_pid() AS pid"))
            .rows[0].pid as number;
          await holder.query(
            "SELECT 1 FROM amp_student_sessions WHERE person_id=$1 FOR UPDATE",
            [student.personId],
          );
          // `inject` starts on `then`.
          const both = [student.token, second].map((token) =>
            post(token, {
              deltas: [{ surface: "practice", activeMs: 60_000 }],
            }).then((response) => response),
          );
          const waiting = async () =>
            (
              await db.query(
                // Behind the holder, or behind the heartbeat that is.
                `SELECT count(*)::int AS n FROM pg_stat_activity a
                 WHERE $1=ANY(pg_blocking_pids(a.pid)) OR EXISTS(
                   SELECT 1 FROM unnest(pg_blocking_pids(a.pid)) b(pid)
                   WHERE $1=ANY(pg_blocking_pids(b.pid)))`,
                [holding],
              )
            ).rows[0].n as number;
          for (let tries = 0; tries < 200 && (await waiting()) < 2; tries++)
            await new Promise((resolve) => setTimeout(resolve, 25));
          assert.equal(await waiting(), 2, "both heartbeats wait their turn");
          await holder.query("COMMIT");
          for (const response of await Promise.all(both))
            assert.equal(response.statusCode, 204, response.body);
        } finally {
          await holder.query("ROLLBACK").catch(() => {});
          holder.release();
        }
        // The first is credited its minute; the second, the slack at most.
        const total = await stored(student.learnerId);
        assert.ok(total >= 60_000 && total <= 66_000, String(total));
      },
    );
  },
);
