import {
  collectSignupConversions,
  deliverSignupConversion,
} from "../src/advertising/signup-measurement.js";
import { googleSignupRequest } from "../src/advertising/google-data-manager.js";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import {
  createSignupIntent,
  completeSignup,
  markSignupVerified,
  unsubscribe,
} from "../src/parent-followup/repository.js";
import {
  explicitNewsletterNotice,
  signupNotice,
} from "../src/parent-followup/contracts.js";
import { retainAdClick } from "../src/advertising/click-evidence.js";
import { redactUrl } from "../src/server/app.js";

test(
  "parent follow-up retains attribution; sign-up and sign-in queue no mail and never override an unsubscribe",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async () => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    const schema = `followup_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    const pool = new Pool({ connectionString: scoped.href, max: 5 });
    try {
      await admin.query(`CREATE SCHEMA ${schema}`);
      await migrate(scoped.href);
      async function parent(id: string, verified = true, newsletter = false) {
        await pool.query(
          "INSERT INTO amp_auth_users(id,name,email,\"emailVerified\",\"createdAt\") VALUES ($1,'Parent',$2,$3,now()-interval '1 day')",
          [id, `${id}@example.com`, verified],
        );
        const token = await createSignupIntent(pool, {
          program: "nh-efa",
          newsletter,
          notice: signupNotice,
        });
        await completeSignup(pool, `amp.parent-signup=${token}`, id);
        await markSignupVerified(pool, id);
        return (
          await pool.query(
            "SELECT * FROM amp_parent_followups WHERE user_id=$1",
            [id],
          )
        ).rows[0];
      }
      // Signing up, and signing in again, queues no mail: the follow-up
      // job's planner queues it once the account is ready
      // (tests/automatic-mail.integration.ts).
      const first = await parent("parent");
      const intent = await createSignupIntent(pool, {
        program: "az-esa",
        newsletter: true,
        notice: explicitNewsletterNotice,
      });
      await completeSignup(pool, `amp.parent-signup=${intent}`, "parent");
      assert.equal(
        (
          await pool.query(
            "SELECT newsletter FROM amp_parent_followups WHERE user_id='parent'",
          )
        ).rows[0].newsletter,
        true,
      );
      await unsubscribe(pool, first.unsubscribe_token);
      assert.equal(
        (
          await pool.query(
            "SELECT newsletter FROM amp_parent_followups WHERE user_id='parent'",
          )
        ).rows[0].newsletter,
        false,
      );
      // The default opt-in on a later sign-in never overrides an unsubscribe.
      const again = await createSignupIntent(pool, {
        newsletter: true,
        notice: signupNotice,
      });
      await completeSignup(pool, `amp.parent-signup=${again}`, "parent");
      assert.deepEqual(
        (
          await pool.query(
            "SELECT newsletter, unsubscribed_at IS NOT NULL AS unsubscribed FROM amp_parent_followups WHERE user_id='parent'",
          )
        ).rows[0],
        { newsletter: false, unsubscribed: true },
      );
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM amp_parent_followup_outbox",
          )
        ).rows[0].n,
        0,
        "sign-up and sign-in queue no mail",
      );

      const client = await pool.connect();
      let click;
      try {
        await client.query("BEGIN");
        click = await retainAdClick(
          client,
          { provider: "google", identifiers: { gclid: "test-click" } },
          undefined,
          { campaign: "ar-efa-launch", source: "google", medium: "cpc" },
          undefined,
          "https://amp.corpora.inc/sign-up",
        );
        await client.query("COMMIT");
      } finally {
        client.release();
      }
      const captured = await createSignupIntent(
        pool,
        { program: "ar-efa", newsletter: false, notice: signupNotice },
        `__Host-amp-acquisition=${click.token}`,
      );
      await pool.query(
        "INSERT INTO amp_auth_users(id,name,email,\"emailVerified\") VALUES ('attributed','Parent','attributed@example.com',true)",
      );
      await completeSignup(pool, `amp.parent-signup=${captured}`, "attributed");
      const linked = (
        await pool.query(
          "SELECT j.account_id FROM amp_parent_followups p JOIN amp_ad_click_journeys j ON j.id=p.acquisition_journey_id WHERE p.user_id='attributed'",
        )
      ).rows[0];
      assert.equal(linked.account_id, "amp|attributed");
      await markSignupVerified(pool, "attributed");
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int n FROM amp_acquisition_contacts WHERE user_id='attributed'",
          )
        ).rows[0].n,
        1,
      );
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int n FROM amp_parent_followup_outbox WHERE user_id='attributed'",
          )
        ).rows[0].n,
        0,
      );
      const measurement = {
        enabled: true,
        destination: {
          conversionCustomerId: "1234567890",
          conversionActionId: "1234",
        },
      };
      assert.equal(await collectSignupConversions(pool, measurement), 1);
      assert.equal(
        await collectSignupConversions(pool, measurement),
        0,
        "one signup per account/destination",
      );
      let transmitted: unknown;
      await deliverSignupConversion(pool, measurement, {
        signup: async (input) => {
          transmitted = googleSignupRequest(
            measurement.destination,
            input,
            "ingest",
          );
          return {
            kind: "accepted",
            requestId: "synthetic",
            destinationFingerprint: "synthetic",
            submittedRecords: 1,
            fieldWarningCount: 0,
          };
        },
      });
      const text = JSON.stringify(transmitted);
      assert.match(text, /test-click/);
      assert.doesNotMatch(
        text,
        /example.com|conversionValue|currency|learner|attributed/,
      );
      assert.equal(
        await deliverSignupConversion(pool, measurement, {
          signup: async () => assert.fail("duplicate signup"),
        }),
        false,
      );

      await pool.query(
        "DELETE FROM amp_ad_click_evidence WHERE journey_id IN (SELECT id FROM amp_ad_click_journeys WHERE account_id='amp|attributed')",
      );
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM amp_google_signup_exports",
          )
        ).rows[0].n,
        0,
        "expired or withdrawn evidence removes its copied export payload",
      );
      assert.equal(
        await collectSignupConversions(pool, measurement),
        0,
        "removed evidence cannot be collected again",
      );

      assert.equal(
        redactUrl(
          `/api/v1/parent-followup/unsubscribe/${first.unsubscribe_token}`,
        ),
        "/api/v1/parent-followup/unsubscribe/[redacted]",
      );
    } finally {
      await pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    }
  },
);

test(
  "each pitch path records its signup entry",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async () => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    const schema = `followup_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    const pool = new Pool({ connectionString: scoped.href, max: 2 });
    try {
      await admin.query(`CREATE SCHEMA ${schema}`);
      await migrate(scoped.href);
      for (const entry of [
        "pitch-try",
        "pitch-workbook",
        "pitch-buy",
        "pitch-arcade",
      ] as const) {
        await pool.query(
          'INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt") VALUES ($1,\'Parent\',$2,true,now())',
          [entry, `${entry}@example.com`],
        );
        const token = await createSignupIntent(pool, {
          newsletter: true,
          notice: signupNotice,
          entry,
        });
        await completeSignup(pool, `amp.parent-signup=${token}`, entry);
      }
      assert.deepEqual(
        (
          await pool.query(
            "SELECT user_id,entry_label FROM amp_parent_followups ORDER BY user_id",
          )
        ).rows,
        [
          { user_id: "pitch-arcade", entry_label: "pitch-arcade" },
          { user_id: "pitch-buy", entry_label: "pitch-buy" },
          { user_id: "pitch-try", entry_label: "pitch-try" },
          { user_id: "pitch-workbook", entry_label: "pitch-workbook" },
        ],
      );
    } finally {
      await pool.end();
      await admin.query(`DROP SCHEMA ${schema} CASCADE`);
      await admin.end();
    }
  },
);

test(
  "an intent recorded after sign-up (late) still marks a just-made account new; never an old one",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  async () => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    const schema = `followup_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    const pool = new Pool({ connectionString: scoped.href, max: 5 });
    try {
      await admin.query(`CREATE SCHEMA ${schema}`);
      await migrate(scoped.href);
      async function signUp(id: string, age: string, late: boolean) {
        await pool.query(
          `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt") VALUES ($1,'Parent',$2,true,now()-$3::interval)`,
          [id, `${id}@example.com`, age],
        );
        const token = await createSignupIntent(pool, {
          newsletter: true,
          notice: signupNotice,
          entry: "pitch-try",
          ...(late ? { late: true as const } : {}),
        });
        await completeSignup(pool, `amp.parent-signup=${token}`, id);
        return (
          await pool.query(
            "SELECT new_account, entry_label FROM amp_parent_followups WHERE user_id=$1",
            [id],
          )
        ).rows[0];
      }
      assert.deepEqual(await signUp("late-new", "5 minutes", true), {
        new_account: true,
        entry_label: "pitch-try",
      });
      assert.equal(
        (await signUp("on-time-old", "5 minutes", false)).new_account,
        false,
        "an intent made after the account, not marked late, is a sign-in",
      );
      assert.equal(
        (await signUp("late-old", "2 days", true)).new_account,
        false,
        "a late intent never makes an old account new",
      );
    } finally {
      await pool.end();
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await admin.end();
    }
  },
);
