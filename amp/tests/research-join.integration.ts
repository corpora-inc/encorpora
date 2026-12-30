import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { Pool } from "pg";
import { generateIdentity, identityToRecipient } from "age-encryption";
import { migrate } from "../scripts/migrate.js";
import { assertTestDatabaseTarget } from "../scripts/test-database-preflight.js";
import { STUDY_ACCESS_ENDS } from "../src/access-grants/contracts.js";
import {
  AccessGiftRepository,
  STUDY_STOP_GRACE_MS,
} from "../src/access-grants/repository.js";
import { accountAsks } from "../src/account/asks.js";
import {
  accessGrantsFor,
  grantInForce,
  refreshAdultAccess,
} from "../src/account/adult-access.js";
import { changeOwnStart, startAdultPractice } from "../src/account/adult.js";
import { startPlace } from "../src/account/starter.js";
import { FamilyRepository } from "../src/family/repository.js";
import { runResearchExport } from "../src/research/export-cli.js";
import {
  JoinError,
  joinStudy,
  stopSharing,
  studyState,
} from "../src/research/join.js";
import { registerResearchJoinRoutes } from "../src/research/join-routes.js";
import {
  ACCEPTED_CONSENT_VERSIONS,
  JOIN_STUDY,
  STUDY_PLACES,
  joinAnswerSchema,
  researchConsent,
  studyFullSchema,
  studyStateSchema,
  type JoinApplication,
} from "../src/research/join-terms.js";
import { holdsPlace, placesTaken } from "../src/research/places.js";
import { studyIdKeyFrom } from "../src/research/study-id.js";
import {
  LEARNER_LAST_ACTIVE,
  purgeFinancialRecords,
} from "../src/privacy/retention.js";

/* Joining the study (docs/research-join.md) over a real database: the
   data-sharing choice recorded with its words' version, the age rule for
   who may agree, study access granted as a license that does not lapse,
   stopping sharing without losing access, the export's rule for
   children who may be under 13, and the study's places: the cap, who
   holds a place, and what frees one. */

const parent: JoinApplication = {
  role: "parent",
  learners: 2,
  bands: ["3-5"],
  setting: "home",
  place: "AZ",
  tests: [],
};
const agree = { version: researchConsent.version, agreed: true as const };
const thisYear = new Date().getUTCFullYear();

async function fixture(t: test.TestContext) {
  const url = process.env.AMP_TEST_DATABASE_URL!;
  assertTestDatabaseTarget(url);
  const schema = `amp_join_${randomUUID().replaceAll("-", "")}`;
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
  return { pool, families: new FamilyRepository(pool, false) };
}

/** The adult's own access read again, as any account change does. */
async function refreshAccount(pool: Pool, account: string) {
  const adult = (
    await pool.query(
      "SELECT id FROM amp_learners WHERE account_id=$1 AND adult AND deleted_at IS NULL",
      [account],
    )
  ).rows[0];
  if (adult) await refreshAdultAccess(pool, account, adult.id);
}

/** A join that got a place: the outcome, narrowed. */
async function placed(...args: Parameters<typeof joinStudy>) {
  const outcome = await joinStudy(...args);
  if (outcome.full) throw new Error("The study had no place");
  return outcome;
}

/** Accounts that hold a place, made as rows: each a choice in force (made
 * to `version`) and a running research gift, as a join leaves them. */
async function seedHolders(
  pool: Pool,
  count: number,
  version: string = researchConsent.version,
) {
  const tag = randomUUID();
  await pool.query(
    `INSERT INTO amp_research_consents(account_id,study,version,role)
     SELECT 'amp|'||$1||'-'||n,'rr3',$2,'parent' FROM generate_series(1,$3::int) n`,
    [tag, version, count],
  );
  await pool.query(
    `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,campaign,covers,account_id,activated_at,ends_at)
     SELECT gen_random_uuid(),NULL,NULL,'research','rr3:amp|'||$1||'-'||n,'rr3','family','amp|'||$1||'-'||n,now(),$2
     FROM generate_series(1,$3::int) n`,
    [tag, STUDY_ACCESS_ENDS, count],
  );
  return (n: number) => `amp|${tag}-${n}`;
}

const refused = (code: string, status: number) => (error: unknown) =>
  error instanceof JoinError &&
  error.code === code &&
  error.statusCode === status;

test(
  "joining records the choice with its words' version; only an adult agrees",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const { pool, families } = await fixture(t);
    const account = `amp|${randomUUID()}`;

    // A learner under 18, or who gave no age, never agrees for themselves.
    for (const age of ["under-13", "13-17"] as const)
      await assert.rejects(
        joinStudy(families, account, {
          application: {
            ...parent,
            role: "learner",
            age,
            learners: 1,
            bands: [],
          },
          consent: agree,
        }),
        refused("adult_required", 403),
      );
    await assert.rejects(
      joinStudy(families, account, {
        application: { ...parent, role: "learner", learners: 1, bands: [] },
        consent: agree,
      }),
      (error: Error) => error.name === "ZodError",
    );
    // Words other than those in force, and an unticked box, are refused.
    await assert.rejects(
      joinStudy(families, account, {
        application: parent,
        consent: { version: "rr3-share-older", agreed: true },
      }),
      refused("consent_version_stale", 409),
    );
    await assert.rejects(
      joinStudy(families, account, {
        application: parent,
        consent: { version: researchConsent.version, agreed: false },
      }),
      (error: Error) => error.name === "ZodError",
    );
    // A school's or a trial's account can't join.
    await assert.rejects(
      joinStudy(families, `school:${randomUUID()}`, {
        application: parent,
        consent: agree,
      }),
      refused("join_unavailable", 403),
    );
    const none = await pool.query(
      "SELECT count(*)::int AS n FROM amp_research_consents WHERE study='rr3'",
    );
    assert.equal(none.rows[0].n, 0, "no refused attempt records a choice");

    const before = Date.now();
    const joined = await placed(families, account, {
      application: parent,
      consent: agree,
    });
    assert.equal(joined.joined, true);
    assert.equal(joined.state.sharing, true);
    assert.equal(joined.state.access, true);
    const { rows } = await pool.query(
      "SELECT account_id,study,version,role,consented_at,withdrawn_at FROM amp_research_consents WHERE study='rr3'",
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].account_id, account);
    assert.equal(rows[0].study, "rr3");
    assert.equal(rows[0].version, researchConsent.version);
    assert.equal(rows[0].role, "parent");
    assert.equal(rows[0].withdrawn_at, null);
    assert.ok(rows[0].consented_at.getTime() >= before - 1000);

    // Joining again while sharing changes nothing.
    const again = await placed(families, account, {
      application: { ...parent, learners: 3 },
      consent: agree,
    });
    assert.equal(again.joined, false);
    assert.equal(
      (
        await pool.query(
          "SELECT count(*)::int AS n FROM amp_research_consents WHERE study='rr3'",
        )
      ).rows[0].n,
      1,
    );
    assert.equal(
      (
        await pool.query(
          "SELECT learners FROM amp_research_applications WHERE account_id=$1",
          [account],
        )
      ).rows[0].learners,
      3,
      "the application is the newest one sent",
    );

    // An adult learner agrees for themselves.
    const adult = `amp|${randomUUID()}`;
    const own = await placed(families, adult, {
      application: {
        ...parent,
        role: "learner",
        age: "adult",
        learners: 1,
        bands: [],
      },
      consent: agree,
    });
    assert.equal(own.state.sharing, true);
  },
);

test(
  "study access: every learner on the account, now and later, with no end and no ask",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const { pool, families } = await fixture(t);
    const account = `amp|${randomUUID()}`;
    // A child before joining.
    await startPlace(families, account, {
      as: "parent",
      children: [{ birthYear: thisYear - 9 }],
    });
    assert.equal(await accountAsks(pool, account), undefined);
    await joinStudy(families, account, { application: parent, consent: agree });

    // The gift says it is research, belongs to the account, and has no term.
    const gift = (
      await pool.query(
        "SELECT id,source,reference,campaign,covers,months,recipient_email,account_id,ends_at FROM amp_access_gifts",
      )
    ).rows;
    assert.equal(gift.length, 1);
    assert.equal(gift[0].source, "research");
    assert.equal(gift[0].reference, `rr3:${account}`);
    assert.equal(gift[0].campaign, "rr3");
    assert.equal(gift[0].covers, "family");
    assert.equal(gift[0].months, null);
    assert.equal(gift[0].recipient_email, null);
    assert.equal(gift[0].account_id, account);
    assert.equal(gift[0].ends_at.getTime(), STUDY_ACCESS_ENDS.getTime());

    // A second child, added through the starter after joining, and the
    // parent's own practice.
    await startPlace(families, account, {
      as: "parent",
      children: [{ birthYear: thisYear - 9 }, { birthYear: thisYear - 7 }],
    });
    await startPlace(families, account, {
      as: "myself",
      timezone: "America/Phoenix",
      birthYear: thisYear - 40,
    });
    const learners = (
      await pool.query<{ id: string; adult: boolean }>(
        "SELECT id,adult FROM amp_learners WHERE account_id=$1 ORDER BY created_at,id",
        [account],
      )
    ).rows;
    assert.equal(learners.length, 3);
    // A year from now, and ten: access is in force for every learner.
    const access = await accessGrantsFor(
      pool as never,
      learners.map((l) => l.id),
    );
    for (const at of [
      access.now,
      new Date(access.now.getTime() + 366 * 86_400_000),
      new Date(access.now.getTime() + 3650 * 86_400_000),
    ])
      for (const learner of learners)
        assert.ok(
          access.grants.some(
            (g) => g.learner_id === learner.id && grantInForce(g, at),
          ),
          `${learner.adult ? "the adult" : "a child"} has access at ${at.toISOString()}`,
        );
    // Each is enrolled, the later child and the adult from when they joined.
    const enrolled = await pool.query(
      "SELECT learner_id,consent_ref FROM amp_research_participants WHERE study='rr3' AND withdrawn_at IS NULL",
    );
    assert.deepEqual(
      enrolled.rows.map((r) => r.learner_id).sort(),
      learners.map((l) => l.id).sort(),
    );
    for (const row of enrolled.rows)
      assert.match(row.consent_ref, /^research-consent:[0-9a-f-]{36}$/);
    // No ask to buy, and the summary marks the access as the study's.
    assert.equal(await accountAsks(pool, account), "none");
    const summary = await families.summary(account);
    for (const learner of summary.learners)
      assert.ok(
        learner.access.some((entry) => entry.study === true),
        "Billing shows study access, never its stored end",
      );
    // Study access keeps nobody's data longer: a learner's retention clock
    // reads their practice, not the study's far end.
    const clock = await pool.query<{ at: Date }>(
      `SELECT ${LEARNER_LAST_ACTIVE} AS at FROM amp_learners l WHERE l.id=$1`,
      [learners[0]!.id],
    );
    assert.ok(clock.rows[0]!.at.getTime() < Date.now() + 60_000);
    // A deleted child's study grant is no financial record: the purge
    // takes it, and then the "Deleted learner" tombstone.
    const gone = learners.find((l) => !l.adult)!.id;
    await families.deleteLearning(account, gone);
    await purgeFinancialRecords(pool);
    const left = await pool.query(
      "SELECT (SELECT count(*)::int FROM amp_grants WHERE learner_id=$1) AS grants,(SELECT count(*)::int FROM amp_learners WHERE id=$1) AS tombstones",
      [gone],
    );
    assert.deepEqual(left.rows[0], { grants: 0, tombstones: 0 });
    const kept = await pool.query(
      "SELECT count(*)::int AS n FROM amp_grants g JOIN amp_learners l ON l.id=g.learner_id WHERE l.account_id=$1 AND l.deleted_at IS NULL",
      [account],
    );
    assert.ok(kept.rows[0].n >= 2, "the others keep theirs");
  },
);

test(
  "stopping sharing withdraws every learner, is recorded, and ends study access; agreeing again restores it",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const { pool, families } = await fixture(t);
    const account = `amp|${randomUUID()}`;
    await startPlace(families, account, {
      as: "parent",
      children: [{ birthYear: thisYear - 9 }],
    });
    await startAdultPractice(families, account, {
      timezone: "America/Phoenix",
    });
    await joinStudy(families, account, { application: parent, consent: agree });
    const learners = async () =>
      (
        await pool.query<{ id: string }>(
          "SELECT id FROM amp_learners WHERE account_id=$1 AND deleted_at IS NULL ORDER BY created_at,id",
          [account],
        )
      ).rows.map((row) => row.id);
    /** Whether every learner on the account has access at `at` (ms ahead). */
    const inForce = async (ahead: number) => {
      const access = await accessGrantsFor(pool as never, await learners());
      const at = new Date(access.now.getTime() + ahead);
      return (await learners()).map((id) =>
        access.grants.some((g) => g.learner_id === id && grantInForce(g, at)),
      );
    };
    assert.deepEqual(await inForce(STUDY_STOP_GRACE_MS * 10), [true, true]);

    const stopped = await stopSharing(families, account);
    assert.equal(stopped.sharing, false);
    assert.ok(stopped.stoppedAt);
    const consent = await pool.query(
      "SELECT version,withdrawn_at FROM amp_research_consents WHERE account_id=$1",
      [account],
    );
    assert.equal(consent.rows.length, 1);
    assert.ok(consent.rows[0].withdrawn_at, "the withdrawal is recorded");
    assert.equal(consent.rows[0].version, researchConsent.version);
    const left = await pool.query(
      "SELECT count(*)::int AS n FROM amp_research_participants WHERE withdrawn_at IS NULL",
    );
    assert.equal(left.rows[0].n, 0);
    // Study access ends with it, the child's and the adult's own, except that
    // a problem already open may still be answered.
    assert.deepEqual(await inForce(0), [true, true], "an answer in flight");
    assert.deepEqual(
      await inForce(STUDY_STOP_GRACE_MS + 1_000),
      [false, false],
      "then nothing",
    );
    const gift = await pool.query(
      "SELECT ends_at,revoked_at FROM amp_access_gifts WHERE account_id=$1 AND source='research'",
      [account],
    );
    assert.equal(gift.rows[0].revoked_at, null, "ended, not revoked");
    assert.ok(
      gift.rows[0].ends_at.getTime() <= Date.now() + STUDY_STOP_GRACE_MS,
    );
    // Once the minutes pass: the account is as any without a license, with
    // the ask to buy back.
    await pool.query(
      "UPDATE amp_access_gifts SET activated_at=activated_at-interval '1 hour',ends_at=now()-interval '1 second' WHERE account_id=$1 AND source='research'",
      [account],
    );
    await pool.query(
      "UPDATE amp_grants SET starts_at=starts_at-interval '1 hour',ends_at=now()-interval '1 second' WHERE id LIKE 'email-gift:%' AND learner_id=ANY($1)",
      [await learners()],
    );
    await refreshAccount(pool, account);
    assert.deepEqual(await inForce(0), [false, false]);
    assert.notEqual(await accountAsks(pool, account), "none");
    assert.equal((await studyState(pool, account))?.access, false);
    // A child added after stopping is neither enrolled nor covered.
    await startPlace(families, account, {
      as: "parent",
      children: [{ birthYear: thisYear - 9 }, { birthYear: thisYear - 6 }],
    });
    const later = (await learners()).at(-1)!;
    assert.equal(
      (
        await pool.query(
          "SELECT count(*)::int AS n FROM amp_research_participants WHERE learner_id=$1",
          [later],
        )
      ).rows[0].n,
      0,
    );
    assert.deepEqual(await inForce(0), [false, false, false]);
    // Stopping twice keeps the first time.
    const twice = await stopSharing(families, account);
    assert.equal(twice.stoppedAt, stopped.stoppedAt);
    // Agreeing again is a new choice: every learner is enrolled and has
    // study access again, with no end.
    await joinStudy(families, account, { application: parent, consent: agree });
    const state = await studyState(pool, account);
    assert.equal(state?.sharing, true);
    assert.equal(state?.access, true);
    assert.equal(
      (
        await pool.query(
          "SELECT count(*)::int AS n FROM amp_research_consents WHERE account_id=$1",
          [account],
        )
      ).rows[0].n,
      2,
    );
    assert.equal(
      (
        await pool.query(
          "SELECT count(*)::int AS n FROM amp_research_participants WHERE withdrawn_at IS NULL",
        )
      ).rows[0].n,
      3,
    );
    assert.deepEqual(await inForce(STUDY_STOP_GRACE_MS * 10), [
      true,
      true,
      true,
    ]);
    assert.equal(await accountAsks(pool, account), "none");
  },
);

test(
  "an operator's revocation stays: agreeing again grants nothing",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const { pool, families } = await fixture(t);
    const account = `amp|${randomUUID()}`;
    await startPlace(families, account, {
      as: "parent",
      children: [{ birthYear: thisYear - 9 }],
    });
    await joinStudy(families, account, { application: parent, consent: agree });
    const { id } = (
      await pool.query(
        "SELECT id FROM amp_access_gifts WHERE account_id=$1 AND source='research'",
        [account],
      )
    ).rows[0];
    await new AccessGiftRepository(pool).revoke(id);
    await stopSharing(families, account);
    await joinStudy(families, account, { application: parent, consent: agree });
    assert.equal((await studyState(pool, account))?.sharing, true);
    assert.equal((await studyState(pool, account))?.access, false);
  },
);

test(
  "a child who may be under 13 is exported only with verified parental consent",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const { pool, families } = await fixture(t);
    const account = `amp|${randomUUID()}`;
    await startPlace(families, account, {
      as: "parent",
      children: [
        { birthYear: thisYear - 9 },
        // Turning 13 this year: may still be 12.
        { birthYear: thisYear - 13 },
        { birthYear: thisYear - 15 },
      ],
    });
    await startPlace(families, account, {
      as: "myself",
      timezone: "America/Phoenix",
      birthYear: thisYear - 40,
    });
    await joinStudy(families, account, { application: parent, consent: agree });
    const key = studyIdKeyFrom({
      AMP_RESEARCH_ID_KEY: "fixture-key-".repeat(4),
    });
    const recipients = [await identityToRecipient(await generateIdentity())];
    const exported = async () =>
      (
        await runResearchExport({
          pool,
          study: "rr3",
          key,
          recipients,
          sink: async (ciphertext) => {
            for await (const _chunk of ciphertext);
          },
        })
      ).manifest.participants;
    // The adult and the 15-year-old on the choice alone; the two who may be
    // under 13 wait for verified consent.
    assert.equal(await exported(), 2);
    await pool.query(
      "INSERT INTO amp_parent_consents(account_id,policy_version,verification_method,evidence_reference) VALUES($1,'fixture','manual','fixture')",
      [account],
    );
    assert.equal(await exported(), 4);
    // Someone who ticked "I'm 18 or older" and then gave a birth year that
    // makes them 15: their sharing stops, recorded, and they still practise.
    const teen = `amp|${randomUUID()}`;
    await joinStudy(families, teen, {
      application: {
        ...parent,
        role: "learner",
        age: "adult",
        learners: 1,
        bands: [],
      },
      consent: agree,
    });
    await startPlace(families, teen, {
      as: "myself",
      timezone: "America/Phoenix",
      birthYear: thisYear - 15,
    });
    const teenEnrolled = await pool.query(
      `SELECT count(*)::int AS n FROM amp_research_participants p
       JOIN amp_learners l ON l.id=p.learner_id
       WHERE l.account_id=$1 AND p.withdrawn_at IS NULL`,
      [teen],
    );
    assert.equal(teenEnrolled.rows[0].n, 0);
    const teenState = await studyState(pool, teen);
    assert.equal(teenState?.sharing, false);
    assert.ok(teenState?.stoppedAt);
    assert.equal(teenState?.access, true);
    assert.equal(await exported(), 4);
    // Withdrawn learning consent takes them out again.
    await pool.query(
      "UPDATE amp_parent_consents SET withdrawn_at=now() WHERE account_id=$1",
      [account],
    );
    assert.equal(await exported(), 2);
  },
);

test(
  "every own-practice route stops sharing for a birth year under 18",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const { families } = await fixture(t);
    const adultApplication = {
      application: {
        ...parent,
        role: "learner" as const,
        age: "adult" as const,
        learners: 1,
        bands: [],
      },
      consent: agree,
    };
    // `/me/start` (POST /me/practice) with a year that makes them 16.
    const direct = `amp|${randomUUID()}`;
    await joinStudy(families, direct, adultApplication);
    await startAdultPractice(families, direct, {
      timezone: "America/Phoenix",
      birthYear: thisYear - 16,
    });
    assert.equal((await studyState(families.pool, direct))?.sharing, false);
    // A parent with a child, begun as an adult, then their own year changed
    // to one that makes them 17: the account's sharing stops, and its study
    // access ends for everyone on it, the child included, as any stop does.
    const changed = `amp|${randomUUID()}`;
    await startPlace(families, changed, {
      as: "parent",
      children: [{ birthYear: thisYear - 9 }],
    });
    await joinStudy(families, changed, { application: parent, consent: agree });
    await startAdultPractice(families, changed, {
      timezone: "America/Phoenix",
      birthYear: thisYear - 30,
    });
    assert.equal((await studyState(families.pool, changed))?.sharing, true);
    await changeOwnStart(families, changed, { birthYear: thisYear - 17 });
    const state = await studyState(families.pool, changed);
    assert.equal(state?.sharing, false);
    const ids = (
      await families.pool.query<{ id: string }>(
        "SELECT id FROM amp_learners WHERE account_id=$1 AND deleted_at IS NULL",
        [changed],
      )
    ).rows.map((row) => row.id);
    assert.equal(ids.length, 2);
    const access = await accessGrantsFor(families.pool as never, ids);
    const after = new Date(access.now.getTime() + STUDY_STOP_GRACE_MS + 1_000);
    for (const id of ids)
      assert.ok(
        !access.grants.some(
          (g) => g.learner_id === id && grantInForce(g, after),
        ),
        "study access ends for every learner on the account",
      );
    // A year under 13 is refused, and stops sharing all the same, by either
    // route.
    for (const route of ["start", "change"] as const) {
      const young = `amp|${randomUUID()}`;
      await joinStudy(families, young, adultApplication);
      if (route === "change")
        await startAdultPractice(families, young, {
          timezone: "America/Phoenix",
        });
      await assert.rejects(
        route === "start"
          ? startAdultPractice(families, young, {
              timezone: "America/Phoenix",
              birthYear: thisYear - 10,
            })
          : changeOwnStart(families, young, { birthYear: thisYear - 10 }),
        (error: Error & { code?: string }) =>
          error.code === "own_practice_too_young",
      );
      assert.equal(
        (await studyState(families.pool, young))?.sharing,
        false,
        route,
      );
    }
    // 19 years ago: surely 18. Sharing stays.
    const grown = `amp|${randomUUID()}`;
    await joinStudy(families, grown, adultApplication);
    await startAdultPractice(families, grown, {
      timezone: "America/Phoenix",
      birthYear: thisYear - 19,
    });
    assert.equal((await studyState(families.pool, grown))?.sharing, true);
  },
);

test(
  "the first words' choices stay in force; this release takes a new choice to either version and records the one sent",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const { pool, families } = await fixture(t);
    const first = "rr3-share-2026-12-v1";
    assert.notEqual(researchConsent.version, first);
    assert.deepEqual(ACCEPTED_CONSENT_VERSIONS, [
      researchConsent.version,
      first,
    ]);
    const recorded = async (account: string) =>
      (
        await pool.query<{ version: string }>(
          "SELECT version FROM amp_research_consents WHERE account_id=$1 AND study='rr3' ORDER BY consented_at,id",
          [account],
        )
      ).rows.map((row) => row.version);
    // A page loaded before this release sends the first words: joined, and
    // the choice records the words that person was shown.
    const early = `amp|${randomUUID()}`;
    const shownFirst = await placed(families, early, {
      application: parent,
      consent: { version: first, agreed: true },
    });
    assert.equal(shownFirst.joined, true);
    assert.equal(shownFirst.state.access, true);
    assert.deepEqual(await recorded(early), [first]);
    // The page as it is now sends the current words: recorded as those.
    const current = `amp|${randomUUID()}`;
    await placed(families, current, { application: parent, consent: agree });
    assert.deepEqual(await recorded(current), [researchConsent.version]);
    // Any other words are refused, and record nothing.
    const late = `amp|${randomUUID()}`;
    for (const version of [
      "rr3-share-2026-12-v3",
      "rr3-share-2026-12-v0",
      "rr3-share-older",
      `${first} `,
    ])
      await assert.rejects(
        joinStudy(families, late, {
          application: parent,
          consent: { version, agreed: true },
        }),
        refused("consent_version_stale", 409),
        version,
      );
    assert.equal(await studyState(pool, late), null);
    assert.deepEqual(await recorded(late), []);
    // A member who agreed to the first words, with a child.
    const member = `amp|${randomUUID()}`;
    await startPlace(families, member, {
      as: "parent",
      children: [{ birthYear: thisYear - 15 }],
    });
    await placed(families, member, {
      application: parent,
      consent: { version: first, agreed: true },
    });
    // In force as before: sharing, with access, holding a place, exported.
    const state = await studyState(pool, member);
    assert.equal(state?.sharing, true);
    assert.equal(state?.access, true);
    assert.equal(await holdsPlace(pool, member, JOIN_STUDY), true);
    assert.equal(await placesTaken(pool, JOIN_STUDY), 3);
    assert.equal(await accountAsks(pool, member), "none");
    const exported = await runResearchExport({
      pool,
      study: "rr3",
      key: studyIdKeyFrom({ AMP_RESEARCH_ID_KEY: "fixture-key-".repeat(4) }),
      recipients: [await identityToRecipient(await generateIdentity())],
      sink: async (ciphertext) => {
        for await (const _chunk of ciphertext);
      },
    });
    assert.equal(exported.manifest.participants, 1);
    // Sending the choice again, to today's words, changes nothing: no new
    // row, and the choice in force is still the one made to the first.
    const again = await placed(families, member, {
      application: parent,
      consent: agree,
    });
    assert.equal(again.joined, false);
    const rows = await pool.query(
      "SELECT version,withdrawn_at FROM amp_research_consents WHERE account_id=$1",
      [member],
    );
    assert.deepEqual(rows.rows, [{ version: first, withdrawn_at: null }]);
    // A child added now is enrolled and covered under it.
    await startPlace(families, member, {
      as: "parent",
      children: [{ birthYear: thisYear - 15 }, { birthYear: thisYear - 14 }],
    });
    assert.equal(
      (
        await pool.query(
          "SELECT count(*)::int AS n FROM amp_research_participants WHERE account_id=$1 AND withdrawn_at IS NULL",
          [member],
        )
      ).rows[0].n,
      2,
    );
    // It stops like any other, and the family's export names its version.
    const stopped = await stopSharing(families, member);
    assert.equal(stopped.sharing, false);
    // Agreeing again is a new choice, to the current words.
    await placed(families, member, { application: parent, consent: agree });
    const versions = await pool.query(
      "SELECT version FROM amp_research_consents WHERE account_id=$1 ORDER BY consented_at,id",
      [member],
    );
    assert.deepEqual(
      versions.rows.map((row) => row.version),
      [first, researchConsent.version],
    );
  },
);

test(
  "the study's places: the last is taken, the next account waits, a holder is never turned away, and a stop frees a place",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const { pool, families } = await fixture(t);
    assert.equal(STUDY_PLACES, 1000);
    // All but one place held, half of them by choices made to the first
    // words: a place is a place whatever words it was agreed to.
    const old = await seedHolders(pool, 500, "rr3-share-2026-12-v1");
    await seedHolders(pool, STUDY_PLACES - 501);
    assert.equal(await placesTaken(pool, JOIN_STUDY), STUDY_PLACES - 1);

    // The 1,000th account takes the last place.
    const last = `amp|${randomUUID()}`;
    await startPlace(families, last, {
      as: "parent",
      children: [{ birthYear: thisYear - 9 }],
    });
    const taken = await placed(families, last, {
      application: parent,
      consent: agree,
    });
    assert.equal(taken.joined, true);
    assert.equal(taken.state.access, true);
    assert.equal(await placesTaken(pool, JOIN_STUDY), STUDY_PLACES);

    // The 1,001st is not joined: an answer, not an error. No choice, no
    // enrolment, no gift; its application is kept, with when it first waited.
    const next = `amp|${randomUUID()}`;
    await startPlace(families, next, {
      as: "parent",
      children: [{ birthYear: thisYear - 9 }],
    });
    const full = await joinStudy(families, next, {
      application: parent,
      consent: agree,
    });
    assert.deepEqual(full, { full: true, places: STUDY_PLACES });
    assert.equal(await studyState(pool, next), null);
    assert.equal(await holdsPlace(pool, next, JOIN_STUDY), false);
    const nothing = await pool.query(
      `SELECT (SELECT count(*)::int FROM amp_research_consents WHERE account_id=$1) AS choices,
         (SELECT count(*)::int FROM amp_research_participants WHERE account_id=$1) AS enrolled,
         (SELECT count(*)::int FROM amp_access_gifts WHERE account_id=$1) AS gifts`,
      [next],
    );
    assert.deepEqual(nothing.rows[0], { choices: 0, enrolled: 0, gifts: 0 });
    assert.notEqual(await accountAsks(pool, next), "none");
    const waiting = async () =>
      (
        await pool.query<{ learners: number; waiting_since: Date | null }>(
          "SELECT learners,waiting_since FROM amp_research_applications WHERE account_id=$1",
          [next],
        )
      ).rows[0]!;
    const since = (await waiting()).waiting_since;
    assert.ok(since, "the application waits for a place");
    // Asking again keeps its place in the line and the newest answers.
    assert.deepEqual(
      await joinStudy(families, next, {
        application: { ...parent, learners: 4 },
        consent: agree,
      }),
      { full: true, places: STUDY_PLACES },
    );
    assert.equal((await waiting()).learners, 4);
    assert.equal((await waiting()).waiting_since!.getTime(), since.getTime());
    assert.equal(await placesTaken(pool, JOIN_STUDY), STUDY_PLACES);

    // An account that holds a place is never turned away: sending the
    // choice again, and adding a learner, with every place taken.
    const again = await placed(families, last, {
      application: parent,
      consent: agree,
    });
    assert.equal(again.joined, false);
    assert.equal(again.state.access, true);
    await startPlace(families, last, {
      as: "parent",
      children: [{ birthYear: thisYear - 9 }, { birthYear: thisYear - 7 }],
    });
    const covered = await pool.query(
      `SELECT count(*)::int AS n FROM amp_grants g JOIN amp_learners l ON l.id=g.learner_id
       WHERE l.account_id=$1 AND g.status='active' AND g.ends_at>now()`,
      [last],
    );
    assert.equal(covered.rows[0].n, 2, "the later child is covered too");
    assert.equal(await placesTaken(pool, JOIN_STUDY), STUDY_PLACES);

    // A holder stops sharing: the place is free at once, though the access
    // it had runs a few minutes more.
    await stopSharing(families, last);
    assert.equal((await studyState(pool, last))?.access, true);
    assert.equal(await holdsPlace(pool, last, JOIN_STUDY), false);
    assert.equal(await placesTaken(pool, JOIN_STUDY), STUDY_PLACES - 1);
    // The account that waited takes it, and waits no longer.
    const joined = await placed(families, next, {
      application: parent,
      consent: agree,
    });
    assert.equal(joined.joined, true);
    assert.equal(joined.state.access, true);
    assert.equal((await waiting()).waiting_since, null);
    assert.equal(await placesTaken(pool, JOIN_STUDY), STUDY_PLACES);
    // The one that stopped can't come back while every place is taken.
    assert.deepEqual(
      await joinStudy(families, last, { application: parent, consent: agree }),
      { full: true, places: STUDY_PLACES },
    );
    assert.equal((await studyState(pool, last))?.sharing, false);

    // Study access that ended, or was revoked, holds no place either: a
    // choice in force alone is not one.
    await pool.query(
      "UPDATE amp_access_gifts SET ends_at=now()-interval '1 second' WHERE account_id=$1",
      [old(1)],
    );
    await pool.query(
      "UPDATE amp_access_gifts SET revoked_at=now() WHERE account_id=$1",
      [old(2)],
    );
    assert.equal(await holdsPlace(pool, old(1), JOIN_STUDY), false);
    assert.equal(await holdsPlace(pool, old(2), JOIN_STUDY), false);
    assert.equal(await holdsPlace(pool, old(3), JOIN_STUDY), true);
    assert.equal(await placesTaken(pool, JOIN_STUDY), STUDY_PLACES - 2);

    // Two accounts ask for the last two places and a third with them: the
    // count is taken under the study's lock, so exactly two get one.
    const rivals = [0, 1, 2].map(() => `amp|${randomUUID()}`);
    const outcomes = await Promise.all(
      rivals.map((account) =>
        joinStudy(families, account, { application: parent, consent: agree }),
      ),
    );
    assert.equal(outcomes.filter((outcome) => outcome.full).length, 1);
    assert.equal(await placesTaken(pool, JOIN_STUDY), STUDY_PLACES);
  },
);

test(
  "the route's answers, joined and full, are the ones the page's schema reads",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async (t) => {
    const { pool, families } = await fixture(t);
    let account = "";
    const app = Fastify();
    await registerResearchJoinRoutes(app, {
      pool,
      families,
      authenticate: async () => account,
      origin: "https://amp.example",
    });
    t.after(() => app.close());
    const post = (version: string) =>
      app.inject({
        method: "POST",
        url: "/api/v1/research/join",
        // No ad click to bind (Global Privacy Control).
        headers: { "sec-gpc": "1" },
        payload: { application: parent, consent: { version, agreed: true } },
      });
    // The page reads every answer with `joinAnswerSchema`
    // (web features/research/api.ts). Joined, to each accepted version:
    for (const version of ACCEPTED_CONSENT_VERSIONS) {
      account = `amp|${randomUUID()}`;
      const answer = await post(version);
      assert.equal(answer.statusCode, 200, version);
      const body = answer.json();
      assert.deepEqual(joinAnswerSchema.parse(body), body, version);
      const state = studyStateSchema.parse(body);
      assert.equal(state.sharing, true);
      assert.equal(state.access, true);
      assert.equal(studyFullSchema.safeParse(body).success, false);
      assert.equal(
        (
          await pool.query(
            "SELECT version FROM amp_research_consents WHERE account_id=$1 AND study='rr3'",
            [account],
          )
        ).rows[0].version,
        version,
        "the choice records the version sent",
      );
    }
    // Words the server does not accept: refused as before.
    account = `amp|${randomUUID()}`;
    const stale = await post("rr3-share-2026-12-v3");
    assert.equal(stale.statusCode, 409);
    assert.deepEqual(stale.json(), { error: "consent_version_stale" });
    // Every place taken: 200, and the page's schema reads it as full, whole.
    await seedHolders(pool, STUDY_PLACES - 2);
    assert.equal(await placesTaken(pool, JOIN_STUDY), STUDY_PLACES);
    const full = await post(researchConsent.version);
    assert.equal(full.statusCode, 200);
    const body = full.json();
    assert.deepEqual(body, { study: "rr3", full: true, places: STUDY_PLACES });
    assert.deepEqual(joinAnswerSchema.parse(body), body);
    assert.deepEqual(studyFullSchema.parse(body), body);
    assert.equal(studyStateSchema.safeParse(body).success, false);
    assert.equal(await studyState(pool, account), null);
  },
);
