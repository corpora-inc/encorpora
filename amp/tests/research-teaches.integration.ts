import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { assertTestDatabaseTarget } from "../scripts/test-database-preflight.js";
import { FamilyRepository } from "../src/family/repository.js";
import { joinStudy } from "../src/research/join.js";
import {
  joinApplicationSchema,
  researchConsent,
  type JoinApplication,
} from "../src/research/join-terms.js";

/* "Do you teach math, too?" on the study application (docs/research-join.md):
   the server before its column exists and after, and the family export. */

const parent: JoinApplication = {
  role: "parent",
  learners: 2,
  bands: ["3-5"],
  setting: "home",
  place: "AZ",
  tests: [],
};
const adult: JoinApplication = {
  ...parent,
  role: "learner",
  age: "adult",
  learners: 1,
  bands: [],
};
const consent = { version: researchConsent.version, agreed: true as const };

test("the answer is a parent's or an adult learner's only, and optional", () => {
  const takes = (application: unknown) =>
    joinApplicationSchema.safeParse(application).success;
  for (const application of [parent, adult]) {
    assert.ok(takes(application), "an older page sends none");
    assert.ok(takes({ ...application, teaches: true }));
    assert.ok(takes({ ...application, teaches: false }));
    assert.equal(takes({ ...application, teaches: "yes" }), false);
  }
  assert.equal(takes({ ...parent, role: "educator", teaches: true }), false);
});

test(
  "joining works before the column exists; after it, the answer is kept, unknown stays unknown, and the export has it",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    assertTestDatabaseTarget(url);
    const schema = `amp_teaches_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query(`CREATE SCHEMA ${schema}`);
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    const pool = new Pool({ connectionString: scoped.href, max: 4 });
    t.after(async () => {
      await pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    });
    await migrate(scoped.href);
    const families = new FamilyRepository(pool, false);
    const join = (account: string, application: JoinApplication) =>
      joinStudy(families, account, { application, consent });
    const stored = async (account: string) =>
      (
        await pool.query(
          "SELECT role,teaches FROM amp_research_applications WHERE account_id=$1",
          [account],
        )
      ).rows[0];
    const exported = async (account: string) => {
      let text = "";
      for await (const chunk of families.export(account)) text += chunk;
      return text;
    };

    // As before migration 0199, dropping its check with it: joined, with the same state, and nothing written.
    await pool.query(
      "ALTER TABLE amp_research_applications DROP COLUMN teaches",
    );
    const early = `amp|${randomUUID()}`;
    const joined = await join(early, { ...parent, teaches: true });
    assert.equal(joined.state.sharing, true);
    assert.equal(joined.state.access, true);
    assert.match(await exported(early), /"teaches":null/);

    await pool.query(
      "ALTER TABLE amp_research_applications ADD COLUMN teaches boolean",
    );
    assert.deepEqual(await stored(early), { role: "parent", teaches: null });

    // Yes, No and no answer are three different things.
    const yes = `amp|${randomUUID()}`;
    await join(yes, { ...parent, teaches: true });
    assert.deepEqual(await stored(yes), { role: "parent", teaches: true });
    assert.match(await exported(yes), /"teaches":true/);
    const no = `amp|${randomUUID()}`;
    await join(no, { ...adult, teaches: false });
    assert.deepEqual(await stored(no), { role: "learner", teaches: false });
    const unknown = `amp|${randomUUID()}`;
    await join(unknown, parent);
    assert.deepEqual(await stored(unknown), { role: "parent", teaches: null });

    // Applying again without an answer (an older page) keeps the one given;
    // applying again as an educator clears it.
    await join(yes, parent);
    assert.equal((await stored(yes)).teaches, true);
    await join(yes, { ...parent, role: "educator" });
    assert.deepEqual(await stored(yes), { role: "educator", teaches: null });
  },
);
