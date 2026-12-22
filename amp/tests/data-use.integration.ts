import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { strFromU8, unzipSync } from "fflate";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { assertTestDatabaseTarget } from "../scripts/test-database-preflight.js";
import { FamilyRepository } from "../src/family/repository.js";
import { DATA_USE_STUDY, dataUse } from "../src/policy/data-use.js";
import {
  dataUseState,
  RESEARCH_NOTICES,
  setDataUse,
} from "../src/research/data-use.js";
import { researchExtract } from "../src/research/export.js";
import {
  JoinError,
  joinStudy,
  stopSharing,
  stopSharingUnder18,
  studyState,
} from "../src/research/join.js";
import { researchConsent } from "../src/research/join-terms.js";
import { studyId, studyIdKeyFrom } from "../src/research/study-id.js";

/* Research use of practice records (docs/data-use.md) over a real database:
   who is in a standing-study extract, and from when. */

const HOUR = 3_600_000;
const EFFECTIVE = Date.parse("2026-12-22T00:00:00-05:00");
const BEFORE = new Date(EFFECTIVE - 30 * 24 * HOUR);
const AFTER = new Date(EFFECTIVE + HOUR);
const thisYear = new Date().getUTCFullYear();
const TEEN = thisYear - 15;
const CHILD = thisYear - 8;
const YES = { on: true, version: dataUse.version };
const NO = { on: false };
const NOTICE = "fixture-states-research";
const key = studyIdKeyFrom({ AMP_RESEARCH_ID_KEY: "fixture-key-".repeat(4) });

async function fixture(t: test.TestContext) {
  const url = process.env.AMP_TEST_DATABASE_URL!;
  assertTestDatabaseTarget(url);
  const schema = `amp_use_${randomUUID().replaceAll("-", "")}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  await admin.query(`CREATE SCHEMA ${schema}`);
  const scoped = new URL(url);
  scoped.searchParams.set("options", `-c search_path=${schema}`);
  await migrate(scoped.href);
  const pool = new Pool({ connectionString: scoped.href, max: 4 });
  t.after(async () => {
    await pool.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  });
  const account = async (opened: Date) => {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt") VALUES($1,'Fixture',$2,true,$3,$3)`,
      [id, `${id}@fixture.example`, opened],
    );
    return `amp|${id}`;
  };
  const problem = (learner: string, at: Date) => {
    const id = randomUUID();
    return pool.query(
      "INSERT INTO amp_instances(id,learner_id,content,created_at) VALUES($1,$2,$3,$4)",
      [
        id,
        learner,
        { public: { id, skillId: "x", templateId: "x" }, answer: "1" },
        at,
      ],
    );
  };
  /** A learner with one problem an hour after they were added. */
  const learner = async (
    owner: string,
    added: Date,
    birthYear: number | null,
    extra: { adult?: boolean; simulation?: boolean } = {},
  ) => {
    const id = randomUUID();
    await pool.query(
      "INSERT INTO amp_learners(id,account_id,name,birth_year,adult,simulation,created_at) VALUES($1,$2,'Fixture',$3,$4,$5,$6)",
      [
        id,
        owner,
        birthYear,
        extra.adult ?? false,
        extra.simulation ?? false,
        added,
      ],
    );
    await problem(id, new Date(added.getTime() + HOUR));
    return id;
  };
  const consent = (owner: string, version = "fixture-older") =>
    pool.query(
      "INSERT INTO amp_parent_consents(account_id,policy_version,verification_method,evidence_reference) VALUES($1,$2,'manual','fixture')",
      [owner, version],
    );
  /** Problems served per participant of an extract, by study ID. */
  const extract = async (
    study: string = DATA_USE_STUDY,
    researchNotices?: readonly string[],
  ) => {
    const client = await pool.connect();
    try {
      const { chunks } = researchExtract({
        client,
        study,
        key,
        researchNotices,
      });
      const parts: Uint8Array[] = [];
      for await (const chunk of chunks) parts.push(chunk);
      const files = unzipSync(Buffer.concat(parts));
      const ids = (name: string) =>
        strFromU8(files[name]!)
          .trimEnd()
          .split("\r\n")
          .slice(1)
          .map((line) => line.split(",")[0]!);
      const answers = ids("answers.csv");
      const served = new Map(
        ids("participants.csv").map((id) => [
          id,
          answers.filter((other) => other === id).length,
        ]),
      );
      return (learnerId: string) =>
        served.get(studyId(key, study, "learner", learnerId)) ?? null;
    } finally {
      client.release();
    }
  };
  const families = new FamilyRepository(pool, false);
  return { pool, families, account, learner, problem, consent, extract };
}
const run = (
  name: string,
  body: (f: Awaited<ReturnType<typeof fixture>>) => Promise<void>,
) =>
  test(name, { skip: !process.env.AMP_TEST_DATABASE_URL }, async (t) =>
    body(await fixture(t)),
  );

run(
  "an account opened earlier: nothing without a yes, everything with one",
  async (f) => {
    const owner = await f.account(BEFORE);
    const teen = await f.learner(owner, BEFORE, TEEN);
    assert.equal((await f.extract())(teen), null);
    assert.deepEqual(await dataUseState(f.pool, owner), {
      on: false,
      ask: true,
      childrenWait: false,
    });
    // Older words, and a school's account, are refused.
    await assert.rejects(
      setDataUse(f.families, owner, { on: true, version: "older" }),
      (e: unknown) => e instanceof JoinError && e.statusCode === 409,
    );
    await assert.rejects(
      setDataUse(f.families, `school:${randomUUID()}`, YES),
      (e: unknown) => e instanceof JoinError && e.statusCode === 403,
    );
    await setDataUse(f.families, owner, YES);
    await setDataUse(f.families, owner, YES);
    assert.equal((await f.extract())(teen), 1, "the earlier problem is in");
    const { rows } = await f.pool.query(
      "SELECT version,basis,role FROM amp_research_consents WHERE account_id=$1",
      [owner],
    );
    assert.deepEqual(rows, [
      { version: dataUse.version, basis: "choice", role: null },
    ]);
    // A learner added after the yes is in too.
    const later = await f.learner(owner, new Date(), TEEN);
    assert.equal((await f.extract())(later), 1);
    // Off: absent, and not asked again. On again: earlier records return.
    await setDataUse(f.families, owner, NO);
    assert.equal((await f.extract())(teen), null);
    assert.equal((await dataUseState(f.pool, owner))?.ask, false);
    await setDataUse(f.families, owner, YES);
    assert.equal((await f.extract())(teen), 1);
  },
);

run("a no is kept, and can be changed", async (f) => {
  const owner = await f.account(BEFORE);
  const teen = await f.learner(owner, BEFORE, TEEN);
  await setDataUse(f.families, owner, NO);
  await setDataUse(f.families, owner, NO);
  const { rows } = await f.pool.query(
    "SELECT basis,withdrawn_at IS NULL AS live FROM amp_research_consents WHERE account_id=$1",
    [owner],
  );
  assert.deepEqual(rows, [{ basis: "declined", live: false }]);
  assert.deepEqual(await dataUseState(f.pool, owner), {
    on: false,
    ask: false,
    childrenWait: false,
  });
  assert.equal((await f.extract())(teen), null);
  await setDataUse(f.families, owner, YES);
  assert.equal((await f.extract())(teen), 1);
});

run(
  "an account opened on or after the date: in, from the day it opened",
  async (f) => {
    const owner = await f.account(AFTER);
    const teen = await f.learner(owner, AFTER, TEEN);
    // A trial's answers from before the account opened stay out.
    const trial = await f.learner(`trial:${randomUUID()}`, BEFORE, TEEN);
    await f.problem(trial, new Date(AFTER.getTime() + 2 * HOUR));
    await f.pool.query("UPDATE amp_learners SET account_id=$1 WHERE id=$2", [
      owner,
      trial,
    ]);
    const extract = await f.extract();
    assert.equal(extract(teen), 1);
    assert.equal(extract(trial), 1);
    const { rows } = await f.pool.query(
      "SELECT study,version,basis FROM amp_research_consents WHERE account_id=$1",
      [owner],
    );
    // The migration's words and date are the module's.
    assert.deepEqual(rows, [
      { study: DATA_USE_STUDY, version: dataUse.version, basis: "terms" },
    ]);
    assert.deepEqual(await dataUseState(f.pool, owner), {
      on: true,
      ask: false,
      childrenWait: false,
    });
    await setDataUse(f.families, owner, NO);
    assert.equal((await f.extract())(teen), null);
    // The date itself.
    for (const [at, granted] of [
      [EFFECTIVE - 1, 0],
      [EFFECTIVE, 1],
    ] as const)
      assert.equal(
        (
          await f.pool.query(
            "SELECT 1 FROM amp_research_consents WHERE account_id=$1",
            [await f.account(new Date(at))],
          )
        ).rowCount,
        granted,
      );
  },
);

run(
  "a child who may be under 13: verified consent, and told of the use",
  async (f) => {
    assert.deepEqual(RESEARCH_NOTICES, [], "no notice states the use yet");
    const stated = [NOTICE];
    const opened = async (at: Date) => {
      const owner = await f.account(at);
      return {
        owner,
        child: await f.learner(owner, at, CHILD),
        unknown: await f.learner(owner, at, null),
      };
    };
    const terms = await opened(AFTER);
    const termsConsent = await opened(AFTER);
    await f.consent(termsConsent.owner);
    const termsStated = await opened(AFTER);
    await f.consent(termsStated.owner, NOTICE);
    const yes = await opened(BEFORE);
    await setDataUse(f.families, yes.owner, YES);
    const yesConsent = await opened(BEFORE);
    await f.consent(yesConsent.owner);
    await setDataUse(f.families, yesConsent.owner, YES);
    const silent = await opened(BEFORE);
    await f.consent(silent.owner, NOTICE);

    const today = await f.extract();
    const later = await f.extract(DATA_USE_STUDY, stated);
    for (const [family, now, then, name] of [
      [terms, null, null, "terms, no consent"],
      [termsConsent, null, null, "terms, consent under an older notice"],
      [termsStated, null, 1, "terms, consent under a notice that states it"],
      [yes, null, null, "a yes, no consent"],
      [yesConsent, 1, 1, "a yes and consent"],
      [silent, null, null, "an older account that never said yes"],
    ] as const)
      for (const id of [family.child, family.unknown]) {
        assert.equal(today(id), now, name);
        assert.equal(later(id), then, `${name}, notice listed`);
      }
    assert.equal((await dataUseState(f.pool, yes.owner))?.childrenWait, true);
    assert.equal(
      (await dataUseState(f.pool, yesConsent.owner))?.childrenWait,
      false,
    );
    // Consent withdrawn: out.
    await f.pool.query(
      "UPDATE amp_parent_consents SET withdrawn_at=now() WHERE account_id=$1",
      [yesConsent.owner],
    );
    assert.equal((await f.extract())(yesConsent.child), null);
  },
);

run(
  "never a school's student or staff, a practice profile or a deleted learner",
  async (f) => {
    const org = async (demo: boolean) => {
      const id = randomUUID();
      await f.pool.query(
        `INSERT INTO amp_orgs(id,kind,path,name,timezone) VALUES($1,'school',ARRAY[$1::uuid],'Fixture School','UTC')`,
        [id],
      );
      // A demo's other columns are the demo builder's business.
      if (demo) {
        await f.pool.query(
          "ALTER TABLE amp_orgs DROP CONSTRAINT IF EXISTS amp_orgs_demo_shape",
        );
        await f.pool.query("UPDATE amp_orgs SET demo=true WHERE id=$1", [id]);
      }
      return id;
    };
    const role = async (
      orgId: string,
      as: string,
      who: { account?: string; learner?: string },
    ) => {
      const id = randomUUID();
      await f.pool.query(
        "INSERT INTO amp_people(id,tenant_id,given_name,handle,account_id,learner_id,timezone) VALUES($1,$2,'Fixture',$3,$4,$5,'UTC')",
        [id, orgId, id.slice(0, 8), who.account ?? null, who.learner ?? null],
      );
      await f.pool.query(
        "INSERT INTO amp_org_roles(id,person_id,org_id,role,begin_on) VALUES($1,$2,$3,$4,current_date)",
        [randomUUID(), id, orgId, as],
      );
      return id;
    };
    const school = await org(false);
    const student = await f.learner(`school:${randomUUID()}`, AFTER, TEEN);
    await role(school, "student", { learner: student });

    const staff = await f.account(AFTER);
    const staffOwn = await f.learner(staff, AFTER, null, { adult: true });
    await role(school, "teacher", { account: staff });
    const teacherParent = await f.account(AFTER);
    const theirChild = await f.learner(teacherParent, AFTER, TEEN);
    await role(school, "teacher", { account: teacherParent });
    const explorer = await f.account(AFTER);
    const explorerOwn = await f.learner(explorer, AFTER, null, { adult: true });
    await role(await org(true), "admin", { account: explorer });

    const family = await f.account(AFTER);
    const profile = await f.learner(family, AFTER, null, {
      adult: true,
      simulation: true,
    });
    const deleted = await f.learner(family, AFTER, TEEN);
    await f.pool.query("UPDATE amp_learners SET deleted_at=now() WHERE id=$1", [
      deleted,
    ]);

    const extract = await f.extract();
    for (const id of [student, staffOwn, profile, deleted])
      assert.equal(extract(id), null);
    assert.equal(extract(theirChild), 1, "a teacher who is a parent");
    assert.equal(extract(explorerOwn), 1, "a demo school is no school's");
    assert.equal(await dataUseState(f.pool, staff), null, "no ask, no switch");

    // A student handed to their parent: nothing from before that day, on
    // joining and on a later yes alike.
    const parent = await f.account(BEFORE);
    await f.learner(parent, BEFORE, TEEN);
    await setDataUse(f.families, parent, YES);
    const moved = await f.learner(`school:${randomUUID()}`, BEFORE, TEEN);
    const person = await role(school, "student", { learner: moved });
    await f.pool.query("UPDATE amp_learners SET account_id=$1 WHERE id=$2", [
      parent,
      moved,
    ]);
    assert.equal((await f.extract())(moved), 0);
    const classId = randomUUID();
    const client = await f.pool.connect();
    try {
      // The approval alone, without the tutor's family around it.
      await client.query("SET session_replication_role=replica");
      await client.query(
        `INSERT INTO amp_family_approvals(id,family_account_id,class_id,lookup_hash,secret_hash,expires_at,account_id,approved_at,person_id)
       VALUES($1,'amp|tutor',$2,$3,'x',now(),$4,now(),$5)`,
        [randomUUID(), classId, randomUUID(), parent, person],
      );
      await client.query("SET session_replication_role=DEFAULT");
    } finally {
      client.release();
    }
    await setDataUse(f.families, parent, NO);
    await setDataUse(f.families, parent, YES);
    assert.equal((await f.extract())(moved), 0);
    await f.problem(moved, new Date(Date.now() + HOUR));
    assert.equal((await f.extract())(moved), 1);
  },
);

run("the pilot and the standing use never change each other", async (f) => {
  const owner = await f.account(AFTER);
  const teen = await f.learner(owner, BEFORE, TEEN);
  await f.problem(teen, new Date(Date.now() + 48 * HOUR));
  const join = () =>
    joinStudy(f.families, owner, {
      application: {
        role: "parent",
        learners: 1,
        bands: ["6-8"],
        setting: "home",
        place: "AZ",
        tests: [],
      },
      consent: { version: researchConsent.version, agreed: true },
    });
  await join();
  assert.equal((await f.extract("rr3"))(teen), 1, "from joining on, as before");
  await setDataUse(f.families, owner, NO);
  assert.equal((await f.extract())(teen), null);
  assert.equal((await f.extract("rr3"))(teen), 1);
  assert.equal((await studyState(f.pool, owner))?.access, true);
  await setDataUse(f.families, owner, YES);
  await stopSharing(f.families, owner);
  assert.equal((await f.extract("rr3"))(teen), null);
  assert.equal((await f.extract())(teen), 2);
  // A holder who may be under 18 is not the adult either rests on.
  await stopSharingUnder18(f.families, owner, thisYear - 15);
  assert.equal((await f.extract())(teen), null);
});
