import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { PgTransaction, PostgresRepository } from "../src/server/repository.js";
import { buildApp } from "../src/server/app.js";
import { registerSchoolRoutes } from "../src/schools/routes.js";
import { SchoolRepository } from "../src/schools/repository.js";
import { learnerCurriculumGoals } from "../src/schools/curriculum.js";

test(
  "curriculum follows active classes, school defaults and explicit overrides",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const scoped = new URL(process.env.AMP_TEST_DATABASE_URL!);
    const pool = new Pool({ connectionString: scoped.href });
    const schema = "curriculum_" + randomUUID().replaceAll("-", "");
    await pool.query("CREATE SCHEMA " + schema);
    t.after(async () => {
      await pool.query("DROP SCHEMA " + schema + " CASCADE");
      await pool.end();
    });
    scoped.searchParams.set("options", "-c search_path=" + schema);
    await migrate(scoped.href);
    const learning = new PostgresRepository(scoped.href);
    const db = learning.pool;
    const repo = new SchoolRepository(db);
    const app = buildApp({
      repository: learning,
      authenticate: async (req) => req.headers.authorization!.slice(7),
    });
    await registerSchoolRoutes(app, {
      pool: db,
      authenticate: async (req) => req.headers.authorization!.slice(7),
      services: { origin: "https://amp.example", secret: "s".repeat(32) },
    });
    await app.ready();
    const previous = { ...process.env };
    t.after(async () => {
      process.env = previous;
      await app.close();
      await learning.close?.();
    });
    process.env.NODE_ENV = "test";
    process.env.AMP_CURRICULUM_PREVIEW = "1";
    const district = await repo.createOrg(
      { name: "District", kind: "district", timezone: "America/New_York" },
      { version: "fixture-1", signerName: "Test", signerTitle: "Principal" },
    );
    const school = await repo.createOrg({
      name: "School",
      kind: "school",
      parentId: district.id,
    });
    await repo.issueLicense({
      orgId: district.id,
      seats: 25,
      endsAt: new Date(Date.now() + 365 * 86_400_000).toISOString(),
    });
    const admin = "amp|admin",
      teacher = "amp|teacher",
      aide = "amp|aide";
    const a = await repo.createClass(school.id, { name: "Class A" });
    const b = await repo.createClass(school.id, { name: "Class B" });
    await repo.addStaff({
      orgId: district.id,
      accountId: admin,
      role: "admin",
      givenName: "Administrator",
    });
    await repo.addStaff({
      orgId: school.id,
      accountId: teacher,
      role: "teacher",
      givenName: "Teacher",
      classId: a.id,
    });
    await repo.addStaff({
      orgId: school.id,
      accountId: aide,
      role: "aide",
      givenName: "Aide",
      classId: a.id,
    });
    const child = await repo.provisionStudent(school.id, {
      givenName: "Learner",
      gradeLevel: 5,
      classId: a.id,
    });
    await repo.transaction((db) =>
      repo.enroll(db, b.id, child.personId, "student", "2020-01-01"),
    );
    const raw = (who: string, path: string, body?: object) =>
      app.inject({
        method: body ? "PUT" : "GET",
        headers: { authorization: "Bearer " + who },
        url: "/api/v1/school/" + path + "/curriculum",
        ...(body ? { payload: body } : {}),
      });
    const settings = async (who: string, path: string, body?: object) =>
      body
        ? raw(who, path, {
            version: (await raw(who, path)).json().version,
            ...body,
          })
        : raw(who, path);
    const org = "orgs/" + district.id,
      first = "classes/" + a.id,
      second = "classes/" + b.id;
    const edition = "eureka-original-2015",
      focus = { edition, course: "g5", node: "5-3-3", paused: false };
    const save = { edition: "inherit", focus };
    const goals = () => learnerCurriculumGoals(db, child.learnerId);
    const manifest = await app.inject("/api/v1/curricula");
    assert.equal(manifest.statusCode, 200, manifest.body);
    assert(
      manifest.json().editions.some((e: { id: string }) => e.id === edition),
    );
    assert.equal(
      (
        await app.inject(
          "/api/v1/curricula/" + edition + "/nodes/no-such-lesson",
        )
      ).statusCode,
      404,
    );
    assert.equal(
      (await settings(teacher, first)).json().effectiveEdition,
      null,
    );
    assert.equal(
      (await settings(teacher, org, { edition, focus: null })).statusCode,
      404,
    );
    assert.equal(
      (await settings(admin, org, { edition, focus: null })).statusCode,
      200,
    );
    assert.equal(
      (await settings(teacher, first)).json().effectiveEdition,
      edition,
    );
    assert.equal((await settings(aide, first)).json().canWrite, false);
    assert.equal((await settings(aide, first, save)).statusCode, 404);
    assert.equal((await settings(teacher, second, save)).statusCode, 404);
    assert.equal(
      (
        await settings(teacher, first, {
          edition,
          focus: { ...focus, course: "g4" },
        })
      ).statusCode,
      409,
    );
    assert.equal(
      (await settings(teacher, first, { ...save, weight: 5 })).statusCode,
      400,
    );
    const forged = await app.inject({
      method: "PUT",
      url: "/api/v1/school/" + first + "/curriculum",
      headers: { cookie: "example=yes", origin: "https://other.example" },
      payload: save,
    });
    assert.equal(forged.statusCode, 403);
    const set = await settings(teacher, first, save);
    assert.equal(set.statusCode, 200, set.body);
    assert.deepEqual(set.json().focus, focus);
    assert.deepEqual((await goals()).length, 1);
    const client = await db.connect();
    try {
      const tx = new PgTransaction(client, child.learnerId);
      const templateId = (await goals())[0]!.links.find(
        (l) => l.templateIds?.length,
      )!.templateIds![0]!;
      for (let i = 0; i < 8; i++) {
        const problem = randomUUID();
        await client.query(
          "INSERT INTO amp_instances(id,learner_id,content) VALUES($1,$2,$3)",
          [problem, child.learnerId, { practiceEpoch: i === 7 ? 1 : 0 }],
        );
        await client.query(
          "INSERT INTO amp_attempts(id,learner_id,problem_id,request_id,outcome) VALUES($1,$2,$1,$1,$3)",
          [
            problem,
            child.learnerId,
            {
              id: problem,
              skillId: "math",
              createdAt: new Date().toISOString(),
              templateId: i === 6 ? "other" : templateId,
              correct: i !== 1,
              assisted: i === 3,
              evidenceWeight: i === 4 ? 0.5 : 1,
            },
          ],
        );
      }
      const [personal] = await tx.curriculumGoals();
      assert.deepEqual(personal?.familyOutcomes?.get(templateId), [
        false,
        true,
        false,
        false,
        true,
      ]);
      assert.equal((await goals())[0]?.familyOutcomes, undefined);
    } finally {
      client.release();
    }

    assert.equal(
      (
        await raw(teacher, first, { ...save, version: set.json().version })
      ).json().updatedAt,
      set.json().updatedAt,
    );
    assert.equal((await settings(admin, second, save)).statusCode, 200);
    assert.equal((await goals()).length, 1);
    await settings(admin, second, {
      edition,
      focus: { ...focus, node: "5-3" },
    });
    assert.equal((await goals()).length, 2);
    await settings(teacher, first, {
      edition: "inherit",
      focus: { ...focus, paused: true },
    });
    assert.equal((await goals()).length, 1);
    await settings(teacher, first, save);
    const stale = (await settings(teacher, first)).json().version;
    await settings(admin, org, { edition: null, focus: null });
    assert.equal((await goals()).length, 1);
    await settings(admin, org, { edition, focus: null });
    assert.equal(
      (await raw(teacher, first, { ...save, version: stale })).statusCode,
      409,
    );
    assert.equal((await settings(teacher, first)).json().focus, null);
    assert.equal((await goals()).length, 1);
    await settings(teacher, first, { edition: null, focus: null });
    assert.equal(
      (await settings(teacher, first)).json().effectiveEdition,
      null,
    );
    await db.query("UPDATE amp_classes SET archived_at=now() WHERE id=$1", [
      b.id,
    ]);
    assert.equal((await goals()).length, 0);
    await settings(teacher, first, save);
    await db.query(
      "UPDATE amp_enrollments SET end_on=begin_on WHERE person_id=$1",
      [child.personId],
    );
    assert.equal((await goals()).length, 0);
    const events = await db.query(
      "SELECT * FROM amp_school_events WHERE action='curriculum.changed'",
    );
    assert(events.rows.length > 0);
    assert(!JSON.stringify(events.rows).includes(child.learnerId));
    process.env.NODE_ENV = "production";
    assert.equal((await settings(teacher, first)).json().canWrite, false);
    assert.deepEqual((await app.inject("/api/v1/curricula")).json(), {
      editions: [],
    });
  },
);
