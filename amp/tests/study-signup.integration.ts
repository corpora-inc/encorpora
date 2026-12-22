import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { assertTestDatabaseTarget } from "../scripts/test-database-preflight.js";
import { retainAdClick } from "../src/advertising/click-evidence.js";
import {
  collectMilestoneConversions,
  milestoneMeasurementConfig,
} from "../src/advertising/milestone-measurement.js";
import { collectSignupConversions } from "../src/advertising/signup-measurement.js";
import { FamilyRepository } from "../src/family/repository.js";
import {
  completeSignup,
  ensureAccountFollowup,
  markSignupVerified,
} from "../src/parent-followup/repository.js";
import { registerParentFollowupRoutes } from "../src/parent-followup/routes.js";
import { joinStudy } from "../src/research/join.js";
import { researchConsent } from "../src/research/join-terms.js";

/* A person who follows an ad to the study's page and creates an account on
   the way (docs/signup-conversions.md, "Which sign-ups are recorded"): the
   sign-up is recorded through the real route, its ad journey becomes the
   account's, and the signup, 20 answers and the join each count once. Real
   database; nothing is sent. */

const enabled = { skip: !process.env.AMP_TEST_DATABASE_URL };
const origin = "https://amp.example.test";
const signup = {
  enabled: true,
  destination: {
    conversionCustomerId: "1234567890",
    conversionActionId: "1",
  },
};
const start = new Date(Date.now() - 86400_000)
  .toISOString()
  .replace(/\.\d{3}Z$/, "Z");
const milestones = milestoneMeasurementConfig.parse({
  answers_20: {
    conversionCustomerId: "1234567890",
    conversionActionId: "2",
    notBefore: start,
  },
  study_joined: {
    conversionCustomerId: "1234567890",
    conversionActionId: "3",
    notBefore: start,
  },
});
/** What the sign-up screen sends from the study: no email line was shown. */
const record = { notice: "account-signup-v1", newsletter: false };

test(
  "a sign-up on the way to the study counts once as a signup, once as engaged and once as a join; a sign-in, GPC and a withdrawal never do",
  enabled,
  async () => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    assertTestDatabaseTarget(url);
    const schema = `studysignup_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    const pool = new Pool({ connectionString: scoped.href, max: 4 });
    const app = Fastify();
    try {
      await admin.query(`CREATE SCHEMA ${schema}`);
      await migrate(scoped.href);
      await registerParentFollowupRoutes(app, {
        pool,
        origin,
        authenticate: async () => "amp|nobody",
        enabled: true,
      });
      const click = async (gclid: string) => {
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const kept = await retainAdClick(
            client,
            { provider: "google", identifiers: { gclid } },
            undefined,
            undefined,
            undefined,
            "https://amp.corpora.inc/research/pilot",
          );
          await client.query("COMMIT");
          return kept.token;
        } finally {
          client.release();
        }
      };
      /** The browser's intent, by the route; the cookie it sets. */
      const intend = async (
        token: string,
        headers: Record<string, string> = {},
      ) => {
        const answer = await app.inject({
          method: "POST",
          url: "/api/v1/parent-followup/intent",
          headers: {
            origin,
            cookie: `__Host-amp-acquisition=${token}`,
            ...headers,
          },
          payload: record,
        });
        assert.equal(answer.statusCode, 200, answer.body);
        return String(answer.headers["set-cookie"]).split(";")[0]!;
      };
      const account = (id: string) =>
        pool.query(
          'INSERT INTO amp_auth_users(id,name,email,"emailVerified") VALUES ($1,$2,$3,true)',
          [id, "Person", `${id}@example.test`],
        );
      const followup = async (id: string) =>
        (
          await pool.query(
            "SELECT newsletter,notice_version,new_account,acquisition_journey_id IS NOT NULL AS journey FROM amp_parent_followups WHERE user_id=$1",
            [id],
          )
        ).rows[0];

      // Without a recorded sign-up the click is never the account's: the
      // fault this covers.
      await click("unrecorded");
      await account("unrecorded");
      await completeSignup(pool, null, "unrecorded");
      await markSignupVerified(pool, "unrecorded");
      assert.equal((await followup("unrecorded")).journey, false);
      assert.equal(await collectSignupConversions(pool, signup), 0);

      // The study path: intent, account, confirmation, join, 20 answers.
      const token = await click("study-click");
      const cookie = await intend(token);
      await account("joiner");
      await completeSignup(pool, cookie, "joiner");
      await markSignupVerified(pool, "joiner");
      assert.deepEqual(await followup("joiner"), {
        newsletter: false,
        notice_version: "account-signup-v1",
        new_account: true,
        journey: true,
      });
      await joinStudy(
        new FamilyRepository(pool, false),
        "amp|joiner",
        {
          application: {
            role: "parent",
            learners: 1,
            bands: ["3-5"],
            setting: "home",
            place: "AZ",
            tests: [],
          },
          consent: { version: researchConsent.version, agreed: true },
        },
        token,
      );
      await pool.query(
        "INSERT INTO amp_activation_milestones(account_id,step,persona,first_at) VALUES ('amp|joiner','answers_20','parent',date_trunc('milliseconds',now()))",
      );
      assert.equal(await collectSignupConversions(pool, signup), 1);
      assert.deepEqual(await collectMilestoneConversions(pool, milestones), {
        answers_20: 1,
        study_joined: 1,
      });

      // Signing in again, through the same screen: nothing more, and the
      // record stays the first one's.
      await completeSignup(pool, await intend(token), "joiner");
      assert.equal(await collectSignupConversions(pool, signup), 0);
      assert.deepEqual(await collectMilestoneConversions(pool, milestones), {
        answers_20: 0,
        study_joined: 0,
      });

      // A returning account that chooses its provider on the sign-up screen:
      // its record, its opt-in and the ad's journey are left alone.
      await account("returning");
      await pool.query(
        `UPDATE amp_auth_users SET "createdAt"=now()-interval '9 days' WHERE id='returning'`,
      );
      await ensureAccountFollowup(pool, "returning");
      const later = await intend(await click("returning-click"));
      await completeSignup(pool, later, "returning");
      await markSignupVerified(pool, "returning");
      assert.deepEqual(await followup("returning"), {
        newsletter: true,
        notice_version: "account-default-v1",
        new_account: true,
        journey: false,
      });

      // Global Privacy Control: the click is not bound.
      const gpc = await intend(await click("gpc-click"), { "sec-gpc": "1" });
      await account("gpc");
      await completeSignup(pool, gpc, "gpc", { "sec-gpc": "1" });
      await markSignupVerified(pool, "gpc");
      assert.equal((await followup("gpc")).journey, false);

      // Google collection withdrawn: the click goes, nothing is queued.
      const withdrawn = await intend(await click("withdrawn-click"));
      await account("withdrawn");
      await pool.query(
        "INSERT INTO amp_ad_collection_withdrawals(account_id,provider) VALUES ('amp|withdrawn','google')",
      );
      await completeSignup(pool, withdrawn, "withdrawn");
      await markSignupVerified(pool, "withdrawn");
      assert.equal(await collectSignupConversions(pool, signup), 0);

      // An opt-in without the line that says so is refused.
      const refused = await app.inject({
        method: "POST",
        url: "/api/v1/parent-followup/intent",
        headers: { origin },
        payload: { ...record, newsletter: true },
      });
      assert.equal(refused.statusCode, 400);
    } finally {
      await app.close();
      await pool.end();
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await admin.end();
    }
  },
);
