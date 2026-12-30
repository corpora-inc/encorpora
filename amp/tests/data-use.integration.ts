import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { assertTestDatabaseTarget } from "../scripts/test-database-preflight.js";
import { FamilyRepository } from "../src/family/repository.js";
import { DATA_USE_STUDY, dataUse } from "../src/policy/data-use.js";
import { changeOwnStart, startAdultPractice } from "../src/account/adult.js";
import { enrollParticipant } from "../src/research/participants.js";
import {
  acceptShownTerms,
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
const EFFECTIVE = Date.parse(`${dataUse.effective}T00:00:00-05:00`);
const BEFORE = new Date(EFFECTIVE - 30 * 24 * HOUR);
const AFTER = new Date(EFFECTIVE + HOUR);
const thisYear = new Date().getUTCFullYear();
const TEEN = thisYear - 15;
const CHILD = thisYear - 8;
const YES = { on: true, version: dataUse.version };
const NO = { on: false };
const NOTICE = "fixture-states-research";
const key = studyIdKeyFrom({ AMP_RESEARCH_ID_KEY: "fixture-key-".repeat(4) });

/** Four characters of a workbook code. */
const codePart = () =>
  Array.from(
    { length: 4 },
    () => "ABCDEFGHJKMNPQRSTVWXYZ"[Math.floor(Math.random() * 22)],
  ).join("");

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
  const families = new FamilyRepository(pool, false);
  /** An account, its sign-up screen having shown the terms unless `shown` is
   * false (an older page, another browser). */
  const account = async (opened: Date, shown = true) => {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt","updatedAt") VALUES($1,'Fixture',$2,true,$3,$3)`,
      [id, `${id}@fixture.example`, opened],
    );
    // Sent as the account opens, as a sign-up does.
    if (shown)
      await acceptShownTerms(
        families,
        `amp|${id}`,
        { version: dataUse.version },
        opened,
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
    // Something in every file, so nobody is missing from one for want of
    // records.
    const at = new Date(added.getTime() + HOUR);
    await problem(id, at);
    await pool.query(
      `INSERT INTO amp_workbooks(id,learner_id,workbook_date,number,minutes,paper,spec,code,created_at)
       VALUES($2,$1,$3::timestamptz::date,9,30,'letter','{"version":2,"sections":[]}',$4,$3)`,
      [id, randomUUID(), at, `${codePart()}-${codePart()}`],
    );
    for (const sql of [
      `INSERT INTO amp_adult_checkins(learner_id,"at",role,kind) VALUES($1,$2,'teacher','view')`,
      `INSERT INTO amp_active_days(learner_id,day,surface,active_ms) VALUES($1,$2::timestamptz::date,'practice',900000)`,
      `INSERT INTO amp_help_days(learner_id,day,kind,opened) VALUES($1,$2::timestamptz::date,'lesson',9)`,
      `INSERT INTO amp_level_days(learner_id,day,frontier,policy_version) VALUES($1,$2::timestamptz::date-1,'{"expected":9,"overall":{"level":9.5,"sd":0.4,"answered":40},"strands":{}}','fixture')`,
    ])
      await pool.query(sql, [id, at]);
    return id;
  };
  const consent = (owner: string, version = "fixture-older") =>
    pool.query(
      "INSERT INTO amp_parent_consents(account_id,policy_version,verification_method,evidence_reference) VALUES($1,$2,'manual','fixture')",
      [owner, version],
    );
  /** Records of every kind before, at and after the first one an extract may
   * hold for this learner, each told apart by its value. */
  const seedAround = async (id: string, study: string = DATA_USE_STUDY) => {
    const floor = `(SELECT COALESCE(records_from,enrolled_at) FROM amp_research_participants WHERE study='${study}' AND learner_id=$1)`;
    const day = `(${floor} AT TIME ZONE amp_learner_zone($1))::date`;
    for (const [i, when, days] of [
      [1, "before", -2],
      [2, "at", 0],
      [3, "after", 2],
    ] as const) {
      const problemId = randomUUID();
      const at = `${floor}+interval '${days} days'`;
      await pool.query(
        `INSERT INTO amp_instances(id,learner_id,content,created_at) VALUES($2,$1,$3,${at})`,
        [
          id,
          problemId,
          { public: { id: problemId, skillId: "x", templateId: when } },
        ],
      );
      await pool.query(
        `INSERT INTO amp_attempts(id,learner_id,problem_id,request_id,outcome,created_at) VALUES($2,$1,$3,$4,$5::jsonb||jsonb_build_object('createdAt',${at}),${at})`,
        [
          id,
          randomUUID(),
          problemId,
          randomUUID(),
          { correct: true, skillId: "x", templateId: when },
        ],
      );
      await pool.query(
        `INSERT INTO amp_workbooks(id,learner_id,workbook_date,number,minutes,paper,spec,code,created_at)
         VALUES($2,$1,${day}+(${days}),${i},30,'letter','{"version":2,"sections":[]}',$3,${at})`,
        [id, randomUUID(), `${codePart()}-${codePart()}`],
      );
      await pool.query(
        `INSERT INTO amp_adult_checkins(learner_id,"at",role,kind) VALUES($1,${at},'parent','${["view", "assign", "score"][i - 1]}')`,
        [id],
      );
      await pool.query(
        `INSERT INTO amp_active_days(learner_id,day,surface,active_ms) VALUES($1,${day}+(${days}),'practice',${i}11000)`,
        [id],
      );
      await pool.query(
        `INSERT INTO amp_help_days(learner_id,day,kind,opened) VALUES($1,${day}+(${days}),'hint',${i})`,
        [id],
      );
      // The last is the day before the last problem: the level it shows.
      await pool.query(
        `INSERT INTO amp_level_days(learner_id,day,frontier,policy_version) VALUES($1,${day}+(${Math.min(days, 1)}),$2,'fixture')`,
        [
          id,
          {
            expected: 3,
            overall: { level: i + 0.25, sd: 0.4, answered: 40 },
            strands: {},
          },
        ],
      );
    }
  };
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
      const rowsOf = (name: string) => {
        const [header, ...lines] = strFromU8(files[name]!)
          .trimEnd()
          .split("\r\n");
        return lines.map(
          (line) =>
            Object.fromEntries(
              line.split(",").map((cell, i) => [header!.split(",")[i], cell]),
            ) as Record<string, string>,
        );
      };
      const ids = (name: string) =>
        rowsOf(name).map((row) => row.study_learner_id!);
      const answers = ids("answers.csv");
      const served = new Map(
        ids("participants.csv").map((id) => [
          id,
          answers.filter((other) => other === id).length,
        ]),
      );
      const idOf = (learnerId: string) =>
        studyId(key, study, "learner", learnerId);
      return Object.assign(
        (learnerId: string) => {
          const id = idOf(learnerId);
          // Whoever is not a participant is in no file at all.
          if (!served.has(id))
            for (const [name, data] of Object.entries(files))
              assert.ok(!strFromU8(data).includes(id), `${name} holds them`);
          return served.get(id) ?? null;
        },
        {
          /** What each file holds of one learner's `seedAround` records. */
          held: (learnerId: string) => {
            const mine = (name: string) =>
              rowsOf(name).filter(
                (row) => row.study_learner_id === idOf(learnerId),
              );
            const total = (column: string) =>
              mine("weekly_activity.csv").reduce(
                (sum, row) => sum + Number(row[column]),
                0,
              );
            return {
              answers: mine("answers.csv")
                .filter((row) => row.template_id !== "x")
                .map((row) => [row.template_id, row.learner_level]),
              workbooks: mine("workbooks.csv").map((row) => row.number),
              checkins: mine("adult_checkins.csv").map((row) => row.kind),
              answered: total("answers"),
              seconds: total("active_seconds"),
              hints: total("hints_opened"),
            };
          },
        },
      );
    } finally {
      client.release();
    }
  };
  return {
    pool,
    families,
    account,
    learner,
    problem,
    consent,
    extract,
    seedAround,
  };
}
/** From the floor on in every file. A day's time and help start the first
 * whole day after it, and a level only from such a day. */
const FROM_FLOOR = {
  answers: [
    ["at", ""],
    ["after", "3.25"],
  ],
  workbooks: ["2", "3"],
  checkins: ["assign", "score"],
  answered: 2,
  seconds: 311,
  hints: 3,
};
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
    assert.deepEqual(rows, [
      { study: DATA_USE_STUDY, version: dataUse.version, basis: "terms" },
    ]);
    assert.deepEqual(await dataUseState(f.pool, owner), {
      on: true,
      ask: false,
      childrenWait: false,
    });
    await f.seedAround(trial);
    assert.deepEqual((await f.extract()).held(trial), FROM_FLOOR);
    await setDataUse(f.families, owner, NO);
    assert.equal((await f.extract())(teen), null);
    // On again: still from the day it opened, for a learner here already and
    // for one who arrives later.
    await setDataUse(f.families, owner, YES);
    assert.deepEqual((await f.extract()).held(trial), FROM_FLOOR);
    const late = await f.learner(`trial:${randomUUID()}`, BEFORE, TEEN);
    await f.pool.query("UPDATE amp_learners SET account_id=$1 WHERE id=$2", [
      owner,
      late,
    ]);
    assert.equal((await f.extract())(late), 0);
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

run("the terms basis needs the words its own sign-up showed", async (f) => {
  const owner = await f.account(AFTER, false);
  const teen = await f.learner(owner, AFTER, TEEN);
  const trial = await f.learner(`trial:${randomUUID()}`, BEFORE, TEEN);
  await f.pool.query("UPDATE amp_learners SET account_id=$1 WHERE id=$2", [
    owner,
    trial,
  ]);
  assert.deepEqual(
    await acceptShownTerms(f.families, owner, { version: "older" }),
    { granted: false },
  );
  assert.equal((await f.extract())(teen), null);
  assert.equal((await dataUseState(f.pool, owner))?.ask, true, "asked instead");
  // Its yes reaches back to its opening, no further.
  await setDataUse(f.families, owner, YES);
  const yes = await f.extract();
  assert.equal(yes(teen), 1);
  assert.equal(yes(trial), 0);
  // An answer stands: the terms never replace a no.
  await setDataUse(f.families, owner, NO);
  assert.deepEqual(
    await acceptShownTerms(f.families, owner, {
      version: dataUse.version,
    }),
    { granted: false },
  );
  assert.equal((await f.extract())(teen), null);
});

run(
  "terms shown after an account opened cover nothing before them",
  async (f) => {
    // Made from a page that showed no terms; it signs in later on one that does.
    const owner = await f.account(AFTER, false);
    const teen = await f.learner(owner, AFTER, TEEN);
    const shownAt = new Date(AFTER.getTime() + 2 * HOUR);
    assert.deepEqual(
      await acceptShownTerms(
        f.families,
        owner,
        { version: dataUse.version },
        shownAt,
      ),
      { granted: true },
    );
    const { rows } = await f.pool.query<{ covers_from: Date }>(
      "SELECT covers_from FROM amp_research_consents WHERE account_id=$1 AND withdrawn_at IS NULL",
      [owner],
    );
    assert.equal(rows[0]!.covers_from.getTime(), shownAt.getTime());
    // The problem from an hour after it opened is before the terms were shown.
    assert.equal((await f.extract())(teen), 0);
    // Its own yes reaches back to its opening, as for any account opened since.
    await setDataUse(f.families, owner, YES);
    assert.equal((await f.extract())(teen), 1);
  },
);

run("a yes over the terms, in either order", async (f) => {
  const terms = { version: dataUse.version };
  for (const order of ["terms first", "yes first"]) {
    const owner = await f.account(AFTER, false);
    const child = await f.learner(owner, AFTER, CHILD);
    const trial = await f.learner(`trial:${randomUUID()}`, BEFORE, TEEN);
    await f.pool.query("UPDATE amp_learners SET account_id=$1 WHERE id=$2", [
      owner,
      trial,
    ]);
    await f.consent(owner);
    if (order === "terms first") {
      await acceptShownTerms(f.families, owner, terms);
      assert.equal((await f.extract())(child), null);
      await setDataUse(f.families, owner, YES);
    } else {
      await setDataUse(f.families, owner, YES);
      assert.deepEqual(await acceptShownTerms(f.families, owner, terms), {
        granted: false,
      });
    }
    const { rows } = await f.pool.query(
      "SELECT basis FROM amp_research_consents WHERE account_id=$1 AND withdrawn_at IS NULL",
      [owner],
    );
    assert.deepEqual(rows, [{ basis: "choice" }], order);
    const extract = await f.extract();
    assert.equal(extract(child), 1, order);
    assert.equal(extract(trial), 0, "still from the day it opened");
  }
});

run("every change of account starts a learner again", async (f) => {
  const [a, b] = [await f.account(BEFORE), await f.account(BEFORE)];
  await f.learner(a, BEFORE, TEEN);
  await f.learner(b, BEFORE, TEEN);
  await setDataUse(f.families, b, YES);
  const move = (id: string, to: string) =>
    f.pool.query("UPDATE amp_learners SET account_id=$1 WHERE id=$2", [to, id]);
  const direct = await f.learner(a, BEFORE, TEEN);
  await move(direct, b);
  const twice = await f.learner(`school:${randomUUID()}`, BEFORE, TEEN);
  await move(twice, a);
  // The first move, made ten days ago, with practice since.
  await f.pool.query(
    "UPDATE amp_learners SET account_since=now()-interval '10 days' WHERE id=$1",
    [twice],
  );
  await f.problem(twice, new Date(Date.now() - 5 * 24 * HOUR));
  await move(twice, b);
  for (const again of [false, true]) {
    if (again) {
      await setDataUse(f.families, b, NO);
      await setDataUse(f.families, b, YES);
    }
    const extract = await f.extract();
    assert.equal(extract(direct), 0);
    assert.equal(extract(twice), 0);
  }
});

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

    // Each is enrolled under a consent in force, so only the export's own
    // rule keeps them out.
    const enrolled = [student, staffOwn, profile, deleted];
    await f.pool.query(
      `INSERT INTO amp_research_consents(account_id,study,version,basis,covers_from)
       SELECT DISTINCT account_id,'amp','fixture','choice','-infinity'::timestamptz FROM amp_learners WHERE id=ANY($1)
       ON CONFLICT DO NOTHING`,
      [enrolled],
    );
    await f.pool.query(
      `INSERT INTO amp_research_participants(study,learner_id,account_id,records_from)
       SELECT 'amp',id,account_id,created_at FROM amp_learners WHERE id=ANY($1)
       ON CONFLICT DO NOTHING`,
      [enrolled],
    );
    const extract = await f.extract();
    for (const id of enrolled) assert.equal(extract(id), null);
    // A school's staff account never records the terms.
    const later = await f.account(AFTER, false);
    await f.learner(later, AFTER, null, { adult: true });
    await role(school, "teacher", { account: later });
    assert.deepEqual(
      await acceptShownTerms(f.families, later, { version: dataUse.version }),
      { granted: false },
    );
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
    // The tutor's class, its approval and its roster are deleted: the day
    // the student joined this account outlives them.
    await f.pool.query("DELETE FROM amp_org_roles WHERE person_id=$1", [
      person,
    ]);
    await f.pool.query("DELETE FROM amp_people WHERE id=$1", [person]);
    await setDataUse(f.families, parent, NO);
    await setDataUse(f.families, parent, YES);
    assert.equal((await f.extract())(moved), 0);
    await f.seedAround(moved);
    assert.deepEqual((await f.extract()).held(moved), FROM_FLOOR);
  },
);

run("the pilot and the standing use never change each other", async (f) => {
  const owner = await f.account(AFTER);
  const teen = await f.learner(owner, BEFORE, TEEN);
  await f.problem(
    teen,
    new Date(Math.max(Date.now(), AFTER.getTime()) + 48 * HOUR),
  );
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
  assert.equal((await f.extract())(teen), 1, "still from the day it opened");
});

run("the pilot's extract on the same records is as it was", async (f) => {
  const owner = await f.account(BEFORE);
  const teen = await f.learner(owner, BEFORE, TEEN);
  await enrollParticipant(f.pool, { study: "rr3", learnerId: teen });
  await f.seedAround(teen, "rr3");
  assert.deepEqual((await f.extract("rr3")).held(teen), {
    ...FROM_FLOOR,
    // The pilot's level is the latest before the problem's day.
    answers: [
      ["at", "1.25"],
      ["after", "3.25"],
    ],
  });
});

for (const [name, opened, age] of [
  ["an older account", BEFORE, 15],
  ["an account under the terms", AFTER, 15],
  ["an older account, under 13", BEFORE, 11],
] as const)
  run(`${name}: its holder's own age stops it for good`, async (f) => {
    const owner = await f.account(opened);
    const own = await f.learner(owner, opened, null, { adult: true });
    if (opened === BEFORE) await setDataUse(f.families, owner, YES);
    assert.equal((await f.extract())(own), 1);
    const birthYear = thisYear - age;
    const change = changeOwnStart(f.families, owner, { birthYear });
    if (age < 13) await assert.rejects(change);
    else await change;
    const barred = async () => {
      assert.equal((await f.extract())(own), null);
      assert.equal(await dataUseState(f.pool, owner), null, "no ask or switch");
      await assert.rejects(
        setDataUse(f.families, owner, YES),
        (e: unknown) => e instanceof JoinError && e.statusCode === 403,
      );
    };
    await barred();
    // Kept once, with no age, and no later year undoes it.
    await stopSharingUnder18(f.families, owner, birthYear);
    await stopSharingUnder18(f.families, owner, thisYear - 40);
    await barred();
    const { rows } = await f.pool.query(
      "SELECT to_jsonb(c)::text AS row FROM amp_research_consents c WHERE account_id=$1 AND basis='barred'",
      [owner],
    );
    assert.equal(rows.length, 1);
    assert.ok(!rows[0].row.includes(String(birthYear)));
  });

run(
  "a pilot application by a learner under 18 stops it for good",
  async (f) => {
    for (const age of ["under-13", "13-17"]) {
      const owner = await f.account(AFTER);
      const own = await f.learner(owner, AFTER, null, { adult: true });
      assert.equal((await f.extract())(own), 1);
      await assert.rejects(
        joinStudy(f.families, owner, {
          application: {
            role: "learner",
            age,
            learners: 1,
            bands: [],
            setting: "home",
            place: "AZ",
            tests: [],
          },
          consent: { version: researchConsent.version, agreed: true },
        }),
        (e: unknown) => e instanceof JoinError && e.code === "adult_required",
      );
      assert.equal((await f.extract())(own), null);
      assert.equal(await dataUseState(f.pool, owner), null);
    }
  },
);

run(
  "an older account's holder who gives a minor's year is never asked",
  async (f) => {
    const owner = await f.account(BEFORE);
    await startAdultPractice(f.families, owner, {
      birthYear: thisYear - 15,
      timezone: "UTC",
    });
    assert.equal(await dataUseState(f.pool, owner), null);
  },
);

run("the migration dates transfers made before it", async (f) => {
  const parent = await f.account(BEFORE);
  const approved = await f.learner(parent, BEFORE, TEEN);
  const untraced = await f.learner(parent, BEFORE, TEEN);
  const always = await f.learner(parent, BEFORE, TEEN);
  const personId = randomUUID();
  const client = await f.pool.connect();
  try {
    // The rows alone, without the tutor's class around them.
    await client.query("SET session_replication_role=replica");
    await client.query(
      "INSERT INTO amp_people(id,tenant_id,given_name,handle,learner_id,timezone) VALUES($1,$1,'Fixture','fixture',$2,'UTC')",
      [personId, approved],
    );
    await client.query(
      `INSERT INTO amp_family_approvals(id,family_account_id,class_id,lookup_hash,secret_hash,expires_at,account_id,approved_at,person_id)
       VALUES($1,'amp|tutor',$1,'x','x',now(),$2,$3,$4)`,
      [randomUUID(), parent, new Date(BEFORE.getTime() + 24 * HOUR), personId],
    );
    await client.query("SET session_replication_role=DEFAULT");
  } finally {
    client.release();
  }
  // Its class is gone; the learner's label still says a school made it.
  await f.pool.query(
    "UPDATE amp_learners SET identity_scope='school:gone' WHERE id=$1",
    [untraced],
  );
  const sql = await readFile(
    new URL("../migrations/0197-data-use.sql", import.meta.url),
    "utf8",
  );
  const backfill = sql.match(/UPDATE amp_learners l[^;]*;/)![0];
  const before = Date.now() - 60_000;
  await f.pool.query(backfill);
  const since = async (id: string) =>
    (
      await f.pool.query<{ at: Date | null }>(
        "SELECT account_since AS at FROM amp_learners WHERE id=$1",
        [id],
      )
    ).rows[0]!.at;
  assert.equal(
    (await since(approved))?.getTime(),
    BEFORE.getTime() + 24 * HOUR,
  );
  assert.ok((await since(untraced))!.getTime() > before);
  assert.equal(await since(always), null);
  await setDataUse(f.families, parent, YES);
  const extract = await f.extract();
  assert.equal(extract(approved), 0);
  assert.equal(extract(untraced), 0);
  assert.equal(extract(always), 1);
});
