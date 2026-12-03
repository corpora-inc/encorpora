import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate";
import { saveStudyApplication } from "../src/research/school-application-routes";
import {
  STUDY_MAIL_TEMPLATE,
  studyApplicationSchema,
} from "../src/research/school-application";

test(
  "a study application is kept once per address and school, and knows when its applicant may be mailed",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async () => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    const schema = `school_study_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url });
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    const pool = new Pool({ connectionString: scoped.href });
    const {
      website: _website,
      understood: _understood,
      ...application
    } = studyApplicationSchema.parse({
      name: "Fixture Leader",
      role: "school-leader",
      email: "Leader@Fixture.example",
      applyingFor: "school",
      institution: "Fixture Middle School",
      state: "GA",
      sector: "public",
      bands: ["6-8"],
      students: 240,
      teachers: 4,
      program: "A fixture textbook",
      minutes: "60-90",
      devices: "shared",
      tests: ["map"],
      frequency: "fall-spring",
      shareScores: "yes",
      startLater: "yes",
      canSign: true,
      start: "unsure",
      why: "We want each student at their own level.",
      understood: true,
    });
    try {
      await admin.query(`CREATE SCHEMA ${schema}`);
      await migrate(scoped.href);
      const first = await saveStudyApplication(pool, application, null);
      assert.equal(first.returning, false);
      assert.equal(first.mailed_recently, false);
      assert.equal(first.approved, false);
      // The same address and school, in other letters, updates the one row,
      // and a signed-in second try keeps its account.
      const again = await saveStudyApplication(
        pool,
        {
          ...application,
          email: "leader@fixture.example",
          institution: "FIXTURE MIDDLE SCHOOL",
          students: 260,
        },
        "amp|leader",
      );
      assert.equal(again.returning, true);
      assert.equal(again.id, first.id);
      // Another school from the same address is its own application.
      const other = await saveStudyApplication(
        pool,
        { ...application, institution: "Fixture Elementary" },
        null,
      );
      assert.notEqual(other.id, first.id);
      const { rows } = await pool.query(
        "SELECT account_id,students,status,applicant_mail,notice_sent_at FROM amp_school_study_applications WHERE id=$1",
        [first.id],
      );
      assert.deepEqual(rows, [
        {
          account_id: "amp|leader",
          students: 260,
          status: "new",
          applicant_mail: "held",
          notice_sent_at: null,
        },
      ]);
      // The founder's go, and a confirmation already sent to this address
      // today: the next save says both.
      await pool.query(
        "INSERT INTO amp_mail_template_approvals(template_version,reference) VALUES($1,'fixture')",
        [STUDY_MAIL_TEMPLATE],
      );
      await pool.query(
        "UPDATE amp_school_study_applications SET applicant_mail='sent',applicant_mailed_at=now() WHERE id=$1",
        [other.id],
      );
      const third = await saveStudyApplication(pool, application, null);
      assert.equal(third.approved, true);
      assert.equal(third.mailed_recently, true);
      // The table holds only its choices.
      await assert.rejects(
        pool.query(
          "UPDATE amp_school_study_applications SET status='enrolled' WHERE id=$1",
          [first.id],
        ),
      );
    } finally {
      await pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    }
  },
);
