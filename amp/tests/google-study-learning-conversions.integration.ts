import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { assertTestDatabaseTarget } from "../scripts/test-database-preflight.js";
import {
  completeSignup,
  createSignupIntent,
  markSignupVerified,
} from "../src/parent-followup/repository.js";
import { signupNotice } from "../src/parent-followup/contracts.js";
import {
  eraseAccountAdClicks,
  retainAdClick,
} from "../src/advertising/click-evidence.js";
import { FamilyRepository } from "../src/family/repository.js";
import {
  googleMilestoneRequest,
  type GoogleMilestoneEvent,
} from "../src/advertising/google-data-manager.js";
import {
  collectMilestoneConversions,
  deliverMilestoneConversion,
  milestoneDryRun,
  milestoneMeasurementConfig,
  runMilestoneMeasurement,
} from "../src/advertising/milestone-measurement.js";
import {
  joinStudy,
  stopSharing,
  stopSharingUnder18,
} from "../src/research/join.js";
import { registerResearchJoinRoutes } from "../src/research/join-routes.js";
import { barDataUse } from "../src/research/data-use.js";
import {
  researchConsent,
  type JoinApplication,
} from "../src/research/join-terms.js";

/* The three conversions of docs/signup-conversions.md#google-milestone-conversions
   that the privacy notice named last: the account's first answer, 20 answers
   within 30 days of signup, and a study join bound to the Google click it
   came from. And the three after them, in those same 30 days: a family
   account's learners practice on a second day, five of them have practiced,
   and a teacher's account makes its first class.
   Real database, intercepted transport: nothing reaches Google. */

const enabled = { skip: !process.env.AMP_TEST_DATABASE_URL };
const ids = {
  first_answer: "7946676390",
  answers_20: "7946676384",
  study_joined: "7946676387",
  // Made up: the day, learner and class steps' actions are named only in
  // the deployment's own configuration.
  second_day: "9000000001",
  learners_5: "9000000002",
  class_made: "9000000003",
  learner_added: "9000000004",
  invoice_started: "9000000005",
};
const destination = (milestone: keyof typeof ids) => ({
  conversionCustomerId: "2275567942",
  conversionActionId: ids[milestone],
});
const accepted = {
  kind: "accepted" as const,
  requestId: "synthetic",
  destinationFingerprint: "synthetic",
  submittedRecords: 1 as const,
  fieldWarningCount: 0,
};
const educator: JoinApplication = {
  role: "educator",
  learners: 24,
  bands: ["6-8"],
  setting: "public",
  place: "GA",
  tests: [],
};
const join = { application: educator, consent: { version: researchConsent.version, agreed: true as const } };
/** A start a day ago: the notice went public before these fixtures. */
const start = new Date(Date.now() - 86400_000)
  .toISOString()
  .replace(/\.\d{3}Z$/, "Z");
const config = (notBefore = start) =>
  milestoneMeasurementConfig.parse({
    notBefore: "2026-12-06T22:45:00Z",
    first_answer: { ...destination("first_answer"), notBefore },
    answers_20: { ...destination("answers_20"), notBefore },
    study_joined: { ...destination("study_joined"), notBefore },
  });

async function inSchema(run: (pool: Pool) => Promise<void>) {
  const url = process.env.AMP_TEST_DATABASE_URL!;
  assertTestDatabaseTarget(url);
  const schema = `studyconv_${randomUUID().replaceAll("-", "")}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  const scoped = new URL(url);
  scoped.searchParams.set("options", `-c search_path=${schema}`);
  const pool = new Pool({ connectionString: scoped.href, max: 5 });
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(scoped.href);
    await run(pool);
  } finally {
    await pool.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }
}

/** A Google ad click landing on `page`; the browser's acquisition token. */
async function click(pool: Pool, gclid: string, page = "/research/pilot", token?: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const kept = await retainAdClick(
      client,
      { provider: "google", identifiers: { gclid } },
      token,
      undefined,
      undefined,
      `https://amp.corpora.inc${page}`,
    );
    await client.query("COMMIT");
    return kept.token;
  } finally {
    client.release();
  }
}

/** A new parent account; with `token`, signed up in the browser that holds
 * that ad click. */
async function signup(
  pool: Pool,
  id: string,
  { token, verified = true }: { token?: string; verified?: boolean } = {},
) {
  const intent = await createSignupIntent(
    pool,
    { program: "ar-efa", newsletter: false, notice: signupNotice },
    token ? `__Host-amp-acquisition=${token}` : undefined,
  );
  await pool.query(
    'INSERT INTO amp_auth_users(id,name,email,"emailVerified") VALUES ($1,$2,$3,$4)',
    [id, "Person Name", `${id}@example.com`, verified],
  );
  await completeSignup(pool, `amp.parent-signup=${intent}`, id);
  await markSignupVerified(pool, id);
}

/** An account that signed in some other way: no signup follow-up record. */
async function existingAccount(pool: Pool, id: string, verified = true) {
  await pool.query(
    'INSERT INTO amp_auth_users(id,name,email,"emailVerified") VALUES ($1,$2,$3,$4)',
    [id, "Teacher Name", `${id}@example.com`, verified],
  );
}

async function milestoneAt(pool: Pool, id: string, step: string, at: string) {
  await pool.query(
    "INSERT INTO amp_activation_milestones(account_id,step,persona,first_at) VALUES ($1,$2,'parent',date_trunc('milliseconds',$3::timestamptz))",
    [`amp|${id}`, step, at],
  );
}

/** A verified signup `verifiedDays` ago in a browser that followed a Google
 * ad half a day before. Returns that browser's acquisition token. */
async function signupFromAd(pool: Pool, id: string, verifiedDays: number) {
  const token = await click(pool, `click-${id}`, "/");
  await signup(pool, id, { token });
  await pool.query(
    `UPDATE amp_ad_click_evidence SET first_observed_at=now()-$2*interval '1 day',observed_at=now()-$2*interval '1 day'
     WHERE journey_id=(SELECT acquisition_journey_id FROM amp_parent_followups WHERE user_id=$1)`,
    [id, verifiedDays + 0.5],
  );
  await pool.query(
    "UPDATE amp_parent_followups SET verified_at=now()-$2*interval '1 day' WHERE user_id=$1",
    [id, verifiedDays],
  );
  return token;
}

/** Deliver everything due for `milestone`, recording what would be sent. */
async function deliverAll(
  pool: Pool,
  milestone: keyof typeof ids,
  notBefore = start,
) {
  const sent: GoogleMilestoneEvent[] = [];
  const bodies: unknown[] = [];
  const client = {
    milestone: async (input: GoogleMilestoneEvent) => {
      sent.push(input);
      bodies.push(
        googleMilestoneRequest(destination(milestone), input, "ingest"),
      );
      return accepted;
    },
  };
  while (
    await deliverMilestoneConversion(
      pool,
      milestone,
      destination(milestone),
      client,
      notBefore,
    )
  );
  return { sent, bodies };
}

const rows = async (pool: Pool, milestone: string) =>
  (
    await pool.query(
      "SELECT user_id,occurrence,stopped_reason FROM amp_google_milestone_exports WHERE milestone=$1 ORDER BY user_id,created_at",
      [milestone],
    )
  ).rows;

test(
  "engaged learner: 20 answers within 30 days of a verified ad signup, once per account, at the 20th answer's time",
  enabled,
  () =>
    inSchema(async (pool) => {
      const now = Date.now();
      const ago = (days: number) => new Date(now - days * 86400_000).toISOString();
      const adSignup = (id: string, verifiedDays: number) =>
        signupFromAd(pool, id, verifiedDays);
      // Engaged: signed up 20 days ago, 20th answer 12 hours ago (19.5 days in).
      await adSignup("engaged", 20);
      await milestoneAt(pool, "engaged", "first_answer", ago(0.9));
      await milestoneAt(pool, "engaged", "answers_20", ago(0.5));
      // 20 answers, but 31 days after signup.
      await adSignup("too-late", 32);
      await milestoneAt(pool, "too-late", "answers_20", ago(1));
      // 20 answers before the notice's start.
      await adSignup("before-start", 10);
      await milestoneAt(pool, "before-start", "answers_20", ago(2));
      // No ad click: a signup that no ad led to.
      await signup(pool, "organic");
      await milestoneAt(pool, "organic", "answers_20", ago(0.5));
      // Withdrew Google collection.
      await adSignup("withdrawn", 5);
      await milestoneAt(pool, "withdrawn", "answers_20", ago(0.5));
      await pool.query(
        "INSERT INTO amp_ad_collection_withdrawals(account_id,provider) VALUES ('amp|withdrawn','google')",
      );
      // Unverified address.
      await signup(pool, "unverified", {
        token: await click(pool, "click-unverified", "/"),
        verified: false,
      });
      await milestoneAt(pool, "unverified", "answers_20", ago(0.5));

      assert.deepEqual((await milestoneDryRun(pool, config())).answers_20, {
        // engaged, too-late, organic, withdrawn, unverified: inside the
        // window and after the start; only one is eligible.
        reached: 5,
        eligible: 1,
      });
      assert.equal(
        (await collectMilestoneConversions(pool, config())).answers_20,
        1,
      );
      assert.equal(
        (await collectMilestoneConversions(pool, config())).answers_20,
        0,
        "one per account",
      );
      assert.deepEqual(await rows(pool, "answers_20"), [
        { user_id: "engaged", occurrence: "", stopped_reason: null },
      ]);
      // First answer: the same account, observed separately.
      assert.deepEqual(await rows(pool, "first_answer"), [
        { user_id: "engaged", occurrence: "", stopped_reason: null },
      ]);

      const { sent, bodies } = await deliverAll(pool, "answers_20");
      assert.equal(sent.length, 1);
      const twentieth = (
        await pool.query(
          "SELECT first_at FROM amp_activation_milestones WHERE account_id='amp|engaged' AND step='answers_20'",
        )
      ).rows[0].first_at.toISOString();
      assert.equal(sent[0]!.occurredAt, twentieth);
      assert.match(sent[0]!.transactionId, /^amp_answers_20_[a-f0-9]{32}$/);
      assert.deepEqual(sent[0]!.adIdentifiers, { gclid: "click-engaged" });
      const text = JSON.stringify(bodies);
      assert.doesNotMatch(
        text,
        /example\.com|amp\||Person Name|"engaged"|learner|answers"|grade|birth/i,
      );
      assert.match(JSON.stringify(bodies), /7946676384/);
      const first = await deliverAll(pool, "first_answer");
      assert.equal(first.sent.length, 1);
      assert.match(first.sent[0]!.transactionId, /^amp_first_answer_[a-f0-9]{32}$/);
    }),
);

test(
  "a second day, five learners and a class made: within 30 days of a verified ad signup, only for a signup under the notice that named them, never from before it, and only the steps the configuration names",
  enabled,
  () =>
    inSchema(async (pool) => {
      const ago = (days: number) =>
        new Date(Date.now() - days * 86400_000).toISOString();
      const whole = (at: string) => at.replace(/\.\d{3}Z$/, "Z");
      // The notice named these steps 40 days ago.
      const noticed = whole(ago(40));
      // The configuration before the last step has an entry: two of three.
      const named = (notBefore = noticed) =>
        milestoneMeasurementConfig.parse({
          second_day: { ...destination("second_day"), notBefore },
          learners_5: { ...destination("learners_5"), notBefore },
        });
      // Back on a second day 12 hours ago and a fifth learner 6 hours ago,
      // 10 days after signing up.
      await signupFromAd(pool, "returning", 10);
      await milestoneAt(pool, "returning", "second_day", ago(0.5));
      await milestoneAt(pool, "returning", "learners_5", ago(0.25));
      // A class made 3 hours ago, 2 days after signing up.
      await signupFromAd(pool, "teacher", 2);
      await milestoneAt(pool, "teacher", "class_made", ago(0.125));
      // A second day before the notice named it, by an account verified
      // just after.
      await signupFromAd(pool, "early", 39.8);
      await milestoneAt(pool, "early", "second_day", ago(40.1));
      // Either side of the notice. Signed up a day before it: they were told
      // which steps AMP may report, and these were not among them, so a
      // second day, a class made and 20 answers, all 20 days ago, send only
      // the 20 answers. Signed up a few hours after it: the second day too.
      await signupFromAd(pool, "before", 41);
      for (const step of ["second_day", "class_made", "answers_20"])
        await milestoneAt(pool, "before", step, ago(20));
      await signupFromAd(pool, "after", 39.9);
      await milestoneAt(pool, "after", "second_day", ago(20));
      // Every step an hour ago, 32 days after signing up.
      await signupFromAd(pool, "late", 32);
      for (const step of ["second_day", "learners_5", "class_made"])
        await milestoneAt(pool, "late", step, ago(0.04));
      // A fifth learner 12 hours ago, 20 days after signing up.
      await signupFromAd(pool, "coop", 20);
      await milestoneAt(pool, "coop", "learners_5", ago(0.5));
      // No ad led to this signup, and this teacher signed in another way,
      // as most do: with no stored click, nothing is ever sent.
      await signup(pool, "organic");
      await milestoneAt(pool, "organic", "second_day", ago(0.5));
      await existingAccount(pool, "walkin");
      await milestoneAt(pool, "walkin", "class_made", ago(0.5));

      assert.deepEqual(await milestoneDryRun(pool, named()), {
        second_day: { reached: 5, eligible: 2 },
        learners_5: { reached: 3, eligible: 2 },
      });
      // A step the earlier notice named keeps its own rule: the signup from
      // before this notice still counts for it.
      assert.deepEqual(
        await milestoneDryRun(
          pool,
          milestoneMeasurementConfig.parse({
            answers_20: { ...destination("answers_20"), notBefore: noticed },
          }),
        ),
        { answers_20: { reached: 1, eligible: 1 } },
      );
      // The step with no entry is passed over: not counted, queued or sent.
      assert.deepEqual(await collectMilestoneConversions(pool, named()), {
        second_day: 2,
        learners_5: 2,
      });
      assert.deepEqual(await rows(pool, "class_made"), []);
      assert.deepEqual(
        (await rows(pool, "second_day")).map((row) => row.user_id),
        ["after", "returning"],
      );
      assert.deepEqual(
        (await rows(pool, "learners_5")).map((row) => row.user_id),
        ["coop", "returning"],
      );
      assert.deepEqual(
        await collectMilestoneConversions(pool, named()),
        { second_day: 0, learners_5: 0 },
        "one per account",
      );

      for (const [milestone, notBefore, count] of [
        ["second_day", noticed, 2],
        // A start set later than the co-op's fifth learner, after it was
        // queued: that one is stopped, never sent.
        ["learners_5", whole(ago(0.375)), 1],
      ] as const) {
        const { sent, bodies } = await deliverAll(pool, milestone, notBefore);
        assert.equal(sent.length, count);
        const i = sent.findIndex(
          (event) => event.adIdentifiers.gclid === "click-returning",
        );
        assert.equal(
          sent[i]!.occurredAt,
          (
            await pool.query(
              "SELECT first_at FROM amp_activation_milestones WHERE account_id='amp|returning' AND step=$1",
              [milestone],
            )
          ).rows[0].first_at.toISOString(),
        );
        assert.match(
          sent[i]!.transactionId,
          new RegExp(`^amp_${milestone}_[a-f0-9]{32}$`),
        );
        // The click, a reference that names the step, and the time. No value
        // and nothing else: the reference aside, no word about a learner.
        assert.deepEqual(
          (bodies[i] as { events: object[] }).events.map(Object.keys),
          [
            [
              "transactionId",
              "eventTimestamp",
              "eventSource",
              "adIdentifiers",
              "consent",
            ],
          ],
        );
        assert.doesNotMatch(
          JSON.stringify(bodies[i]).replaceAll(sent[i]!.transactionId, ""),
          /example\.com|amp\||Person Name|"returning"|learner|student|class|answer|value|grade|birth/i,
        );
      }
      assert.deepEqual(
        (await rows(pool, "learners_5")).find((row) => row.user_id === "coop"),
        { user_id: "coop", occurrence: "", stopped_reason: "before-not-before" },
      );

      // The scheduled run, once the last step has its entry: only that step
      // is new, and the configuration without it ran without error above.
      // The teacher from an ad is sent; the one who signed up before the
      // notice, the one past 30 days and the one with no click are not.
      const sentByRun: GoogleMilestoneEvent[] = [];
      const summary = await runMilestoneMeasurement(
        pool,
        milestoneMeasurementConfig.parse({
          ...named(),
          class_made: { ...destination("class_made"), notBefore: noticed },
        }),
        () => ({
          milestone: async (input: GoogleMilestoneEvent) => {
            sentByRun.push(input);
            return accepted;
          },
          status: async () => ({ status: "SUCCESS" }) as never,
        }),
      );
      assert.deepEqual(summary.class_made, {
        collected: 1,
        delivered: 1,
        checked: 1,
      });
      assert.equal(sentByRun.length, 1);
      assert.match(
        sentByRun[0]!.transactionId,
        /^amp_class_made_[a-f0-9]{32}$/,
      );
      assert.deepEqual(sentByRun[0]!.adIdentifiers, { gclid: "click-teacher" });
      assert.equal(
        sentByRun[0]!.occurredAt,
        (
          await pool.query(
            "SELECT first_at FROM amp_activation_milestones WHERE account_id='amp|teacher' AND step='class_made'",
          )
        ).rows[0].first_at.toISOString(),
      );
      assert.deepEqual(await rows(pool, "class_made"), [
        { user_id: "teacher", occurrence: "", stopped_reason: null },
      ]);
    }),
);

/* Where AMP knows an account holder is under 18, it reports none of their
   steps to an advertising platform. It knows from the moment a holder gives
   their own birth year for their own practice, or applies to the study as a
   learner under 18; it keeps that, and no age. */
test(
  "an account whose holder AMP knows to be under 18 is no candidate for any step, and a step already queued stops unsent; any other account is unchanged",
  enabled,
  () =>
    inSchema(async (pool) => {
      const families = new FamilyRepository(pool, false);
      const year = new Date().getUTCFullYear();
      const ago = (days: number) =>
        new Date(Date.now() - days * 86400_000).toISOString();
      const noticed = ago(10).replace(/\.\d{3}Z$/, "Z");
      const steps = [
        "learner_added",
        "first_answer",
        "answers_20",
        "second_day",
        "learners_5",
        "class_made",
      ];
      const every = milestoneMeasurementConfig.parse(
        Object.fromEntries(
          (Object.keys(ids) as (keyof typeof ids)[]).map((milestone) => [
            milestone,
            { ...destination(milestone), notBefore: noticed },
          ]),
        ),
      );
      assert.equal(Object.keys(every).length, 8, "every step Google is told");
      /** A signup from an ad five days ago that has since reached every
       * step: the six milestones, an invoice and a study join. */
      const everything = async (id: string) => {
        const browser = await signupFromAd(pool, id, 5);
        for (const step of steps) await milestoneAt(pool, id, step, ago(0.5));
        await pool.query(
          "INSERT INTO amp_learners(id,account_id,name) VALUES ($1,$2,'Child Name')",
          [`learner-of-${id}`, `amp|${id}`],
        );
        await pool.query(
          `INSERT INTO amp_funding_requests(id,account_id,learner_id,idempotency_key,offer_id,offer_revision,offer_snapshot,status,created_at,expires_at)
           VALUES ($1,$2,$3,$4,'fixture-offer','1','{"programId":"ar-efa","jurisdiction":"AR"}','prepared',
             date_trunc('milliseconds',now()-interval '12 hours'),now()+interval '1 day')`,
          [randomUUID(), `amp|${id}`, `learner-of-${id}`, randomUUID()],
        );
        await joinStudy(families, `amp|${id}`, join, browser);
      };
      for (const id of ["grown", "minor", "applicant"]) await everything(id);
      const each = (n: number) =>
        Object.fromEntries(Object.keys(every).map((milestone) => [milestone, n]));
      const eligible = async () =>
        Object.fromEntries(
          Object.entries(await milestoneDryRun(pool, every)).map(
            ([milestone, counts]) => [milestone, counts.eligible],
          ),
        );
      assert.deepEqual(await eligible(), each(3));

      // A birth year for their own practice that is an adult's: unchanged.
      assert.equal(
        await stopSharingUnder18(families, "amp|grown", year - 30),
        false,
      );
      assert.deepEqual(await eligible(), each(3));
      // One that may be under 18: no step of that account, old or new. (It
      // also ends the study join, as it did.)
      await stopSharingUnder18(families, "amp|minor", year - 15);
      assert.deepEqual(await eligible(), each(2));
      // The mark alone is enough: here the join itself is still in force.
      await barDataUse(families, "amp|applicant");
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM amp_research_consents WHERE account_id='amp|applicant' AND study='rr3' AND withdrawn_at IS NULL",
          )
        ).rows[0].n,
        1,
      );
      assert.deepEqual(await eligible(), each(1));
      // What is kept is the mark, never an age: the row has no place for one.
      assert.deepEqual(
        (
          await pool.query(
            "SELECT * FROM amp_research_consents WHERE account_id IN ('amp|minor','amp|applicant') AND basis='barred'",
          )
        ).fields
          .map((field) => field.name)
          .filter((name) => /birth|year|age/.test(name)),
        [],
      );

      assert.deepEqual(await collectMilestoneConversions(pool, every), each(1));
      for (const milestone of Object.keys(every))
        assert.deepEqual(
          (await rows(pool, milestone)).map((row) => row.user_id),
          ["grown"],
          milestone,
        );

      // Queued while nothing was known, then the holder gives their year:
      // the row stops, and nothing is sent.
      await everything("later");
      assert.deepEqual(await collectMilestoneConversions(pool, every), each(1));
      await stopSharingUnder18(families, "amp|later", year - 16);
      for (const milestone of Object.keys(every) as (keyof typeof ids)[]) {
        const { sent } = await deliverAll(pool, milestone, noticed);
        assert.deepEqual(
          sent.map((event) => event.adIdentifiers.gclid),
          ["click-grown"],
          milestone,
        );
        assert.deepEqual(
          (await rows(pool, milestone)).map((row) => [
            row.user_id,
            row.stopped_reason,
          ]),
          [
            ["grown", null],
            ["later", "attribution-withdrawn"],
          ],
          milestone,
        );
      }
    }),
);

test(
  "a study join from a Google ad on /research/pilot: bound at the join, one per join, only the click and the time",
  enabled,
  () =>
    inSchema(async (pool) => {
      const families = new FamilyRepository(pool, false);
      // 1. A new account: the ad click on the study's page, sign-up in the
      //    same browser, then the join.
      const newcomer = await click(pool, "click-newcomer");
      await signup(pool, "newcomer", { token: newcomer });
      await joinStudy(families, "amp|newcomer", join, newcomer);
      // 2. An existing teacher account with no signup record, signed in on
      //    the browser that followed the ad.
      await existingAccount(pool, "teacher");
      const teacherClick = await click(pool, "click-teacher");
      await joinStudy(families, "amp|teacher", join, teacherClick);
      // 3. Global Privacy Control: nothing is bound.
      await existingAccount(pool, "gpc");
      await joinStudy(families, "amp|gpc", join, null);
      // 4. Google collection withdrawn before the join.
      await existingAccount(pool, "withdrawn");
      await pool.query(
        "INSERT INTO amp_ad_collection_withdrawals(account_id,provider) VALUES ('amp|withdrawn','google')",
      );
      await joinStudy(
        families,
        "amp|withdrawn",
        join,
        await click(pool, "click-withdrawn"),
      );
      // 5. Another person's journey: the browser's click is someone else's.
      await existingAccount(pool, "borrower");
      await joinStudy(families, "amp|borrower", join, newcomer);
      // 6. No click at all.
      await existingAccount(pool, "organic");
      await joinStudy(families, "amp|organic", join, undefined);
      // 7. An address never confirmed: bound, never sent.
      await existingAccount(pool, "unconfirmed", false);
      await joinStudy(
        families,
        "amp|unconfirmed",
        join,
        await click(pool, "click-unconfirmed"),
      );

      assert.deepEqual(
        (
          await pool.query(
            "SELECT account_id FROM amp_ad_study_join_attribution ORDER BY account_id",
          )
        ).rows.map((r) => r.account_id),
        ["amp|newcomer", "amp|teacher", "amp|unconfirmed"],
      );
      // The browser's journey now belongs to the joiner, as an order's does.
      assert.equal(
        (
          await pool.query(
            "SELECT j.account_id FROM amp_ad_click_journeys j JOIN amp_ad_click_evidence c ON c.journey_id=j.id WHERE c.identifiers->>'gclid'='click-teacher'",
          )
        ).rows[0].account_id,
        "amp|teacher",
      );
      // Not configured: nothing collected.
      assert.deepEqual(
        await collectMilestoneConversions(
          pool,
          milestoneMeasurementConfig.parse({}),
        ),
        {},
      );
      assert.equal(
        (await collectMilestoneConversions(pool, config())).study_joined,
        2,
      );
      const queued = await rows(pool, "study_joined");
      assert.deepEqual(
        queued.map((r) => r.user_id),
        ["newcomer", "teacher"],
      );
      const consent = async (id: string) =>
        (
          await pool.query(
            "SELECT id,consented_at FROM amp_research_consents WHERE account_id=$1 ORDER BY consented_at DESC LIMIT 1",
            [`amp|${id}`],
          )
        ).rows[0];
      assert.equal(queued[0]!.occurrence, (await consent("newcomer")).id);

      const { sent, bodies } = await deliverAll(pool, "study_joined");
      assert.equal(sent.length, 2);
      const byClick = Object.fromEntries(
        sent.map((event) => [event.adIdentifiers.gclid, event]),
      );
      assert.equal(
        byClick["click-teacher"]!.occurredAt,
        (await consent("teacher")).consented_at.toISOString(),
      );
      assert.match(
        byClick["click-newcomer"]!.transactionId,
        /^amp_study_joined_[a-f0-9]{32}$/,
      );
      const text = JSON.stringify(bodies);
      assert.match(text, /7946676387/);
      assert.doesNotMatch(
        text,
        /example\.com|amp\||Name|"teacher"|"newcomer"|educator|public|GA"|learners|bands|rr3/i,
      );
      for (const body of bodies as Array<{ events: object[] }>)
        assert.deepEqual(Object.keys(body.events[0]!).sort(), [
          "adIdentifiers",
          "consent",
          "eventSource",
          "eventTimestamp",
          "transactionId",
        ]);

      // One per join: stop, follow another ad, join again.
      await stopSharing(families, "amp|teacher");
      const again = await click(pool, "click-teacher-2", "/research/pilot", teacherClick);
      await joinStudy(families, "amp|teacher", join, again);
      assert.equal(
        (await collectMilestoneConversions(pool, config())).study_joined,
        1,
      );
      assert.equal((await deliverAll(pool, "study_joined")).sent[0]!.adIdentifiers.gclid, "click-teacher-2");
      // Joining while already sharing is not another join.
      await joinStudy(families, "amp|teacher", join, again);
      assert.equal(
        (await collectMilestoneConversions(pool, config())).study_joined,
        0,
      );

      // A join before the notice's start is never queued.
      await existingAccount(pool, "early");
      await joinStudy(families, "amp|early", join, await click(pool, "click-early"));
      assert.equal(
        (
          await collectMilestoneConversions(
            pool,
            config(new Date(Date.now() + 3600_000).toISOString().replace(/\.\d{3}Z$/, "Z")),
          )
        ).study_joined,
        0,
      );

      // Withdrawal erases the click; its binding and its rows go with it.
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await eraseAccountAdClicks(client, "amp|teacher", "google");
        await client.query("COMMIT");
      } finally {
        client.release();
      }
      assert.deepEqual(
        (await rows(pool, "study_joined")).map((r) => r.user_id),
        ["newcomer"],
      );
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int n FROM amp_ad_study_join_attribution WHERE account_id='amp|teacher'",
          )
        ).rows[0].n,
        0,
      );
      // Deleting the sign-in account removes the rest.
      await pool.query("DELETE FROM amp_auth_users WHERE id='newcomer'");
      assert.deepEqual(await rows(pool, "study_joined"), []);
    }),
);

test(
  "the join route binds the browser's click, and binds nothing under Global Privacy Control",
  enabled,
  () =>
    inSchema(async (pool) => {
      const families = new FamilyRepository(pool, false);
      for (const id of ["routed", "private"]) await existingAccount(pool, id);
      const app = Fastify();
      let who = "";
      await registerResearchJoinRoutes(app, {
        pool,
        families,
        authenticate: async () => who,
        origin: "https://amp.corpora.inc",
      });
      try {
        for (const [id, headers] of [
          ["routed", {}],
          ["private", { "sec-gpc": "1" }],
        ] as const) {
          who = `amp|${id}`;
          const token = await click(pool, `click-${id}`);
          const response = await app.inject({
            method: "POST",
            url: "/api/v1/research/join",
            headers: { cookie: `__Host-amp-acquisition=${token}`, ...headers },
            payload: join,
          });
          assert.equal(response.statusCode, 200, response.body);
        }
      } finally {
        await app.close();
      }
      assert.deepEqual(
        (
          await pool.query(
            "SELECT account_id FROM amp_ad_study_join_attribution",
          )
        ).rows,
        [{ account_id: "amp|routed" }],
      );
    }),
);

test(
  "a failed binding never fails the join",
  enabled,
  () =>
    inSchema(async (pool) => {
      const families = new FamilyRepository(pool, false);
      await existingAccount(pool, "joiner");
      const token = await click(pool, "click-joiner");
      // Break the binding table: the join still records its choice.
      await pool.query("ALTER TABLE amp_ad_study_join_attribution RENAME TO broken_attribution");
      const warned: unknown[][] = [];
      const warn = console.warn;
      console.warn = (...args: unknown[]) => void warned.push(args);
      let joined;
      try {
        joined = await joinStudy(families, "amp|joiner", join, token);
      } finally {
        console.warn = warn;
      }
      assert.ok(!joined.full);
      assert.equal(joined.joined, true);
      assert.equal(joined.state.sharing, true);
      // The binding was tried, failed, and said so.
      assert.ok(
        warned.some((args) => args[0] === "Study join ad click not bound."),
        "the failed binding is logged",
      );
    }),
);

test(
  "a queued study join whose click expired, or whose address is no longer confirmed, stops unsent",
  enabled,
  () =>
    inSchema(async (pool) => {
      const families = new FamilyRepository(pool, false);
      for (const id of ["expired", "unconfirmed-later"]) {
        await existingAccount(pool, id);
        await joinStudy(families, `amp|${id}`, join, await click(pool, `click-${id}`));
      }
      assert.equal(
        (await collectMilestoneConversions(pool, config())).study_joined,
        2,
      );
      await pool.query(
        "UPDATE amp_ad_click_journeys SET created_at=now()-interval '2 days',expires_at=now()-interval '1 second' WHERE account_id='amp|expired'",
      );
      await pool.query(
        `UPDATE amp_auth_users SET "emailVerified"=false WHERE id='unconfirmed-later'`,
      );
      assert.deepEqual((await deliverAll(pool, "study_joined")).sent, []);
      assert.deepEqual(
        (await rows(pool, "study_joined")).map((r) => [r.user_id, r.stopped_reason]),
        [
          ["expired", "attribution-withdrawn"],
          ["unconfirmed-later", "attribution-withdrawn"],
        ],
      );
    }),
);

test(
  "a stopped study join is never sent: stopped before it is queued, or after, the under-18 stop included",
  enabled,
  () =>
    inSchema(async (pool) => {
      const families = new FamilyRepository(pool, false);
      for (const id of ["stopped-early", "stopped-late", "under-18"]) {
        await existingAccount(pool, id);
        await joinStudy(families, `amp|${id}`, join, await click(pool, `click-${id}`));
      }
      // Stopped before the worker ran: never queued.
      await stopSharing(families, "amp|stopped-early");
      assert.equal(
        (await collectMilestoneConversions(pool, config())).study_joined,
        2,
      );
      // Queued, then stopped: an ordinary stop, and the stop for a birth
      // year under 18 given for the adult's own practice.
      await stopSharing(families, "amp|stopped-late");
      const warn = console.warn;
      console.warn = () => {};
      try {
        assert.equal(
          await stopSharingUnder18(families, "amp|under-18", new Date().getUTCFullYear() - 15),
          true,
        );
      } finally {
        console.warn = warn;
      }
      assert.deepEqual((await deliverAll(pool, "study_joined")).sent, []);
      assert.deepEqual(
        (await rows(pool, "study_joined")).map((r) => [r.user_id, r.stopped_reason]),
        [
          ["stopped-late", "attribution-withdrawn"],
          ["under-18", "attribution-withdrawn"],
        ],
      );
    }),
);
