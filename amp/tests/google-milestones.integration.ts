import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import {
  createSignupIntent,
  completeSignup,
  markSignupVerified,
} from "../src/parent-followup/repository.js";
import { signupNotice } from "../src/parent-followup/contracts.js";
import { retainAdClick } from "../src/advertising/click-evidence.js";
import { FamilyRepository } from "../src/family/repository.js";
import {
  googleConversionDestinationKey,
  googleMilestoneRequest,
  type GoogleMilestoneEvent,
} from "../src/advertising/google-data-manager.js";
import {
  collectMilestoneConversions,
  deliverMilestoneConversion,
  diagnoseMilestoneConversions,
  milestoneDryRun,
  milestoneMeasurementConfig,
  milestoneReport,
  runMilestoneMeasurement,
} from "../src/advertising/milestone-measurement.js";
import {
  collectSignupConversions,
  deliverSignupConversion,
} from "../src/advertising/signup-measurement.js";

const learnerAdded = {
  conversionCustomerId: "1234567890",
  conversionActionId: "111",
};
const invoiceStarted = {
  conversionCustomerId: "1234567890",
  conversionActionId: "222",
};
const accepted = {
  kind: "accepted" as const,
  requestId: "synthetic",
  destinationFingerprint: "synthetic",
  submittedRecords: 1 as const,
  fieldWarningCount: 0,
};

/** A fresh migrated schema, its pool, and fixtures in it. */
async function inSchema(
  run: (pool: Pool, fixtures: ReturnType<typeof fixturesFor>) => Promise<void>,
) {
  const url = process.env.AMP_TEST_DATABASE_URL!;
  const schema = `milestones_${randomUUID().replaceAll("-", "")}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  const scoped = new URL(url);
  scoped.searchParams.set("options", `-c search_path=${schema}`);
  const pool = new Pool({ connectionString: scoped.href, max: 5 });
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(scoped.href);
    await run(pool, fixturesFor(pool));
  } finally {
    await pool.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }
}

function fixturesFor(pool: Pool) {
  /** A new parent account; `clickDaysAgo` gives it a Google ad click. */
  async function parent(
    id: string,
    {
      clickDaysAgo,
      verified = true,
    }: { clickDaysAgo?: number; verified?: boolean },
  ) {
    let cookie: string | undefined;
    if (clickDaysAgo !== undefined) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const click = await retainAdClick(
          client,
          { provider: "google", identifiers: { gclid: `click-${id}` } },
          undefined,
          { campaign: "ar-efa-launch", source: "google", medium: "cpc" },
          undefined,
          "https://amp.corpora.inc/sign-up",
        );
        await client.query("COMMIT");
        cookie = `__Host-amp-acquisition=${click.token}`;
      } finally {
        client.release();
      }
    }
    const token = await createSignupIntent(
      pool,
      { program: "ar-efa", newsletter: false, notice: signupNotice },
      cookie,
    );
    await pool.query(
      "INSERT INTO amp_auth_users(id,name,email,\"emailVerified\") VALUES ($1,'Parent',$2,$3)",
      [id, `${id}@example.com`, verified],
    );
    await completeSignup(pool, `amp.parent-signup=${token}`, id);
    await markSignupVerified(pool, id);
    if (clickDaysAgo !== undefined)
      await pool.query(
        `UPDATE amp_ad_click_evidence SET first_observed_at=now()-$2*interval '1 day',observed_at=now()-$2*interval '1 day'
         WHERE journey_id=(SELECT acquisition_journey_id FROM amp_parent_followups WHERE user_id=$1)`,
        [id, clickDaysAgo],
      );
  }
  async function milestone(id: string, step: string, daysAgo: number) {
    await pool.query(
      "INSERT INTO amp_activation_milestones(account_id,step,persona,first_at) VALUES ($1,$2,'parent',date_trunc('milliseconds',now()-$3*interval '1 day'))",
      [`amp|${id}`, step, daysAgo],
    );
  }
  async function invoice(id: string, daysAgo: number) {
    const learner = `learner-of-${id}`;
    await pool.query(
      "INSERT INTO amp_learners(id,account_id,name) VALUES ($1,$2,'Child Name') ON CONFLICT DO NOTHING",
      [learner, `amp|${id}`],
    );
    await pool.query(
      `INSERT INTO amp_funding_requests(id,account_id,learner_id,idempotency_key,offer_id,offer_revision,offer_snapshot,status,created_at,expires_at)
       VALUES ($1,$2,$3,$4,'fixture-offer','1','{"programId":"ar-efa","jurisdiction":"AR"}','prepared',
         date_trunc('milliseconds',now()-$5*interval '1 day'),now()+interval '1 day')`,
      [randomUUID(), `amp|${id}`, learner, randomUUID(), daysAgo],
    );
  }
  return { parent, milestone, invoice };
}

test(
  "Google milestone conversions: eligible ad-attributed account holders only, once each, at the milestone's time, nothing about a learner",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  () =>
    inSchema(async (pool, { parent, milestone, invoice }) => {
      const count = async (sql: string) =>
        (await pool.query(sql)).rows[0].n as number;
      // The engine retries a failed send, so a throwing stub alone proves
      // nothing: record any call that must not happen.
      const unexpected: string[] = [];
      const never = (why: string) => ({
        milestone: async (): Promise<typeof accepted> => {
          unexpected.push(why);
          throw new Error(why);
        },
      });
      const firstAt = async (id: string, step: string) =>
        (
          await pool.query(
            "SELECT first_at FROM amp_activation_milestones WHERE account_id=$1 AND step=$2",
            [`amp|${id}`, step],
          )
        ).rows[0].first_at.toISOString();

      // Eligible: a Google click 40 days ago, a learner 30 days ago (inside
      // the click window: a backfill), invoices 10 and 5 days ago.
      await parent("eligible", { clickDaysAgo: 40 });
      await milestone("eligible", "account_created", 40);
      await milestone("eligible", "learner_added", 30);
      await milestone("eligible", "first_answer", 30);
      await milestone("eligible", "answers_20", 29);
      await invoice("eligible", 10);
      await invoice("eligible", 5);
      // Ineligible, each for one reason.
      await parent("unverified", { clickDaysAgo: 3, verified: false });
      await milestone("unverified", "learner_added", 1);
      await parent("organic", {});
      await milestone("organic", "learner_added", 1);
      await invoice("organic", 1);
      await parent("before-click", { clickDaysAgo: 5 });
      await milestone("before-click", "learner_added", 6);
      await parent("stale", { clickDaysAgo: 92 });
      await milestone("stale", "learner_added", 89.5);
      await parent("withdrawn", { clickDaysAgo: 3 });
      await milestone("withdrawn", "learner_added", 1);
      await pool.query(
        "INSERT INTO amp_ad_collection_withdrawals(account_id,provider) VALUES ('amp|withdrawn','google')",
      );
      // Learning milestones alone are never sent.
      await parent("learning", { clickDaysAgo: 3 });
      await milestone("learning", "first_answer", 1);
      await milestone("learning", "answers_20", 1);
      // Eligible when collected, withdrawn before delivery.
      await parent("late-withdrawal", { clickDaysAgo: 3 });
      await milestone("late-withdrawal", "learner_added", 1);

      // Off by default: no destination, nothing collected.
      const off = milestoneMeasurementConfig.parse({});
      assert.deepEqual(await collectMilestoneConversions(pool, off), {});
      assert.equal(
        await count("SELECT count(*)::int n FROM amp_google_milestone_exports"),
        0,
      );

      // A dry run counts, writes nothing and sends nothing.
      const both = milestoneMeasurementConfig.parse({
        learner_added: learnerAdded,
        invoice_started: invoiceStarted,
      });
      assert.deepEqual(await milestoneDryRun(pool, both), {
        learner_added: { reached: 6, eligible: 2 },
        invoice_started: { reached: 2, eligible: 1 },
      });
      assert.equal(
        await count("SELECT count(*)::int n FROM amp_google_milestone_exports"),
        0,
      );

      // One destination configured: only that milestone is collected.
      const learnerOnly = milestoneMeasurementConfig.parse({
        learner_added: learnerAdded,
      });
      assert.deepEqual(await collectMilestoneConversions(pool, learnerOnly), {
        learner_added: 2,
      });
      assert.deepEqual(
        (
          await pool.query(
            "SELECT user_id FROM amp_google_milestone_exports WHERE milestone='learner_added' ORDER BY user_id",
          )
        ).rows.map((r) => r.user_id),
        ["eligible", "late-withdrawal"],
      );
      assert.equal(
        await count(
          "SELECT count(*)::int n FROM amp_google_milestone_exports WHERE milestone<>'learner_added'",
        ),
        0,
        "an unconfigured milestone is not collected",
      );
      // Adding the second destination is configuration only.
      assert.deepEqual(await collectMilestoneConversions(pool, both), {
        learner_added: 0,
        invoice_started: 1,
      });
      assert.deepEqual(
        await collectMilestoneConversions(pool, both),
        { learner_added: 0, invoice_started: 0 },
        "one conversion per account and milestone",
      );

      // Withdrawal after collection stops delivery; nothing is sent for it.
      await pool.query(
        "INSERT INTO amp_ad_collection_withdrawals(account_id,provider) VALUES ('amp|late-withdrawal','google')",
      );
      const sent: Record<string, GoogleMilestoneEvent[]> = {
        learner_added: [],
        invoice_started: [],
      };
      const bodies: unknown[] = [];
      for (const [name, destination] of [
        ["learner_added", learnerAdded],
        ["invoice_started", invoiceStarted],
      ] as const) {
        const client = {
          milestone: async (input: GoogleMilestoneEvent, mode?: string) => {
            assert.equal(mode, "ingest");
            sent[name]!.push(input);
            bodies.push(googleMilestoneRequest(destination, input, "ingest"));
            return accepted;
          },
        };
        while (
          await deliverMilestoneConversion(pool, name, destination, client)
        );
        assert.equal(
          await deliverMilestoneConversion(
            pool,
            name,
            destination,
            never("duplicate milestone"),
          ),
          false,
        );
      }
      assert.equal(sent.learner_added!.length, 1);
      assert.equal(sent.invoice_started!.length, 1);
      assert.deepEqual(
        (
          await pool.query(
            "SELECT user_id,milestone,stopped_reason,processing FROM amp_google_milestone_exports ORDER BY user_id,milestone",
          )
        ).rows,
        [
          {
            user_id: "eligible",
            milestone: "invoice_started",
            stopped_reason: null,
            processing: "PROCESSING",
          },
          {
            user_id: "eligible",
            milestone: "learner_added",
            stopped_reason: null,
            processing: "PROCESSING",
          },
          {
            user_id: "late-withdrawal",
            milestone: "learner_added",
            stopped_reason: "attribution-withdrawn",
            processing: null,
          },
        ],
      );

      // Event time is the milestone's own time, not the export's; the
      // invoice milestone is the account's first invoice.
      assert.equal(
        sent.learner_added![0]!.occurredAt,
        await firstAt("eligible", "learner_added"),
      );
      const firstInvoice = (
        await pool.query(
          "SELECT min(created_at) AS at FROM amp_funding_requests WHERE account_id='amp|eligible'",
        )
      ).rows[0].at.toISOString();
      assert.equal(sent.invoice_started![0]!.occurredAt, firstInvoice);
      assert.match(
        sent.learner_added![0]!.transactionId,
        /^amp_learner_added_[a-f0-9]{32}$/,
      );
      assert.match(
        sent.invoice_started![0]!.transactionId,
        /^amp_invoice_started_[a-f0-9]{32}$/,
      );
      // Only the click, a random reference and the time leave AMP.
      const text = JSON.stringify(bodies);
      assert.match(text, /click-eligible/);
      assert.doesNotMatch(
        text,
        /eligible@|example\.com|amp\||learner-of|Child Name|"eligible"|ar-efa|conversionValue|currency|birth|grade|answer/i,
      );
      for (const body of bodies as Array<{ events: object[] }>)
        assert.deepEqual(Object.keys(body.events[0]!).sort(), [
          "adIdentifiers",
          "consent",
          "eventSource",
          "eventTimestamp",
          "transactionId",
        ]);

      // Diagnostics read the receipt only.
      const diagnosed = await diagnoseMilestoneConversions(
        pool,
        "learner_added",
        learnerAdded,
        {
          status: async () => ({
            status: "SUCCESS" as const,
            recordCount: "1",
            warnings: [],
            errors: [],
            fieldWarningCount: 0,
          }),
        },
      );
      assert.equal(diagnosed, 1);
      assert.deepEqual(await milestoneReport(pool), [
        { milestone: "invoice_started", state: "PROCESSING", count: 1 },
        { milestone: "learner_added", state: "SUCCESS", count: 1 },
        {
          milestone: "learner_added",
          state: "stopped:attribution-withdrawn",
          count: 1,
        },
      ]);

      // The parent's data export shows what was shared, and when.
      const exported = [];
      for await (const line of new FamilyRepository(pool).export(
        "amp|eligible",
      ))
        exported.push(JSON.parse(line));
      assert.deepEqual(
        exported
          .filter((x) => x.type === "milestone-ad-measurement")
          .map((x) => [x.data.milestone, x.data.processing])
          .sort(),
        [
          ["invoice_started", "PROCESSING"],
          ["learner_added", "SUCCESS"],
        ],
      );

      // Expiry: a queued milestone older than Google's window stops unsent.
      await parent("expiring", { clickDaysAgo: 3 });
      await milestone("expiring", "learner_added", 1);
      assert.deepEqual(await collectMilestoneConversions(pool, learnerOnly), {
        learner_added: 1,
      });
      // Queued in time, delivered too late: age the milestone and its row.
      await pool.query(
        "UPDATE amp_activation_milestones SET first_at=date_trunc('milliseconds',now()-interval '89 days 1 hour') WHERE account_id='amp|expiring'",
      );
      await pool.query(
        `UPDATE amp_google_milestone_exports e SET payload=jsonb_set(payload,'{occurredAt}',to_jsonb(to_char(m.first_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))
         FROM amp_activation_milestones m WHERE e.user_id='expiring' AND m.account_id='amp|expiring' AND m.step='learner_added'`,
      );
      assert.equal(
        await deliverMilestoneConversion(
          pool,
          "learner_added",
          learnerAdded,
          never("expired milestone sent"),
        ),
        true,
      );
      assert.equal(
        await count(
          "SELECT count(*)::int n FROM amp_google_milestone_exports WHERE user_id='expiring' AND stopped_reason='event-expired'",
        ),
        1,
      );

      // A provider failure retries the same event later; Google deduplicates
      // its transaction reference.
      await parent("retry", { clickDaysAgo: 3 });
      await milestone("retry", "learner_added", 1);
      await collectMilestoneConversions(pool, learnerOnly);
      const tried: string[] = [];
      assert.equal(
        await deliverMilestoneConversion(pool, "learner_added", learnerAdded, {
          milestone: async (input: GoogleMilestoneEvent) => {
            tried.push(input.transactionId);
            throw new Error("synthetic transport failure");
          },
        }),
        true,
      );
      await pool.query(
        "UPDATE amp_google_milestone_exports SET available_at=now() WHERE user_id='retry'",
      );
      await deliverMilestoneConversion(pool, "learner_added", learnerAdded, {
        milestone: async (input: GoogleMilestoneEvent) => {
          tried.push(input.transactionId);
          return accepted;
        },
      });
      assert.equal(tried.length, 2);
      assert.equal(tried[0], tried[1]);

      // Learning-data deletion of the milestone stops an unsent export.
      await parent("erased", { clickDaysAgo: 3 });
      await milestone("erased", "learner_added", 1);
      await collectMilestoneConversions(pool, learnerOnly);
      await pool.query(
        "DELETE FROM amp_activation_milestones WHERE account_id='amp|erased'",
      );
      await deliverMilestoneConversion(
        pool,
        "learner_added",
        learnerAdded,
        never("erased milestone sent"),
      );
      assert.equal(
        await count(
          "SELECT count(*)::int n FROM amp_google_milestone_exports WHERE user_id='erased' AND stopped_reason='milestone-removed'",
        ),
        1,
      );

      // The record at the exported time must still exist: a later invoice
      // does not stand in for an erased first one.
      await parent("invoice-erased", { clickDaysAgo: 3 });
      await invoice("invoice-erased", 2);
      await invoice("invoice-erased", 1);
      await collectMilestoneConversions(pool, both);
      await pool.query(
        "DELETE FROM amp_funding_requests WHERE account_id='amp|invoice-erased' AND created_at<now()-interval '36 hours'",
      );
      while (
        await deliverMilestoneConversion(
          pool,
          "invoice_started",
          invoiceStarted,
          never("erased invoice sent"),
        )
      );
      assert.equal(
        await count(
          "SELECT count(*)::int n FROM amp_google_milestone_exports WHERE user_id='invoice-erased' AND stopped_reason='milestone-removed'",
        ),
        1,
      );

      // Removing the click evidence removes the copied payloads.
      await pool.query(
        "DELETE FROM amp_ad_click_evidence WHERE journey_id IN (SELECT id FROM amp_ad_click_journeys WHERE account_id='amp|eligible')",
      );
      assert.equal(
        await count(
          "SELECT count(*)::int n FROM amp_google_milestone_exports WHERE user_id='eligible'",
        ),
        0,
      );

      // The signup export keeps its own queue and behavior.
      const signup = {
        enabled: true,
        destination: { ...learnerAdded, conversionActionId: "333" },
      };
      assert.equal(await collectSignupConversions(pool, signup), 7);
      let signups = 0;
      while (
        await deliverSignupConversion(pool, signup, {
          signup: async () => {
            signups++;
            return accepted;
          },
        })
      );
      assert.equal(signups, 7);
      assert.deepEqual(unexpected, [], "nothing was sent that must not be");
    }),
);

test(
  "notBefore: an event earlier than it is never queued, sent or counted, by any path",
  { skip: !process.env.AMP_TEST_DATABASE_URL },
  () =>
    inSchema(async (pool, { parent, milestone, invoice }) => {
      const notBefore: string = (
        await pool.query(
          `SELECT to_char(date_trunc('second',now()-interval '10 days') AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS at`,
        )
      ).rows[0].at;
      const queued = async (
        milestoneName: string,
        destination: typeof learnerAdded,
      ) =>
        (
          await pool.query(
            "SELECT user_id,stopped_reason FROM amp_google_milestone_exports WHERE milestone=$1 AND destination_key=$2 ORDER BY user_id",
            [milestoneName, googleConversionDestinationKey(destination)],
          )
        ).rows;
      /** Deliver everything due; the clicks of what was sent. */
      async function deliverAll(
        name: "learner_added" | "invoice_started",
        destination: typeof learnerAdded,
        start?: string,
      ) {
        const clicks: string[] = [];
        const client = {
          milestone: async (input: GoogleMilestoneEvent) => {
            clicks.push(input.adIdentifiers.gclid!);
            return accepted;
          },
        };
        while (
          await deliverMilestoneConversion(
            pool,
            name,
            destination,
            client,
            start,
          )
        );
        return clicks.sort();
      }

      // Each account clicked 40 days ago; notBefore is 10 days ago.
      await parent("before", { clickDaysAgo: 40 });
      await milestone("before", "learner_added", 20);
      await invoice("before", 15);
      await parent("after", { clickDaysAgo: 40 });
      await milestone("after", "learner_added", 5);
      await invoice("after", 3);
      // Exactly at notBefore counts.
      await parent("boundary", { clickDaysAgo: 40 });
      await pool.query(
        "INSERT INTO amp_activation_milestones(account_id,step,persona,first_at) VALUES ('amp|boundary','learner_added','parent',$1)",
        [notBefore],
      );
      // The first invoice is the milestone: a later one does not move it.
      await parent("straddle", { clickDaysAgo: 40 });
      await invoice("straddle", 12);
      await invoice("straddle", 2);

      const both = (start?: string) =>
        milestoneMeasurementConfig.parse({
          ...(start ? { notBefore: start } : {}),
          learner_added: learnerAdded,
          invoice_started: invoiceStarted,
        });

      // Dry run: unset, Google's window alone; set, only from notBefore on.
      assert.deepEqual(await milestoneDryRun(pool, both()), {
        learner_added: { reached: 3, eligible: 3 },
        invoice_started: { reached: 3, eligible: 3 },
      });
      assert.deepEqual(await milestoneDryRun(pool, both(notBefore)), {
        learner_added: { reached: 2, eligible: 2 },
        invoice_started: { reached: 1, eligible: 1 },
      });

      // Collection, one event key first and the other added later: both
      // stay forward-only, and re-collection adds nothing.
      assert.deepEqual(
        await collectMilestoneConversions(
          pool,
          milestoneMeasurementConfig.parse({
            notBefore,
            learner_added: learnerAdded,
          }),
        ),
        { learner_added: 2 },
      );
      assert.deepEqual(
        await collectMilestoneConversions(pool, both(notBefore)),
        {
          learner_added: 0,
          invoice_started: 1,
        },
      );
      assert.deepEqual(
        await collectMilestoneConversions(pool, both(notBefore)),
        {
          learner_added: 0,
          invoice_started: 0,
        },
      );
      assert.deepEqual(await queued("learner_added", learnerAdded), [
        { user_id: "after", stopped_reason: null },
        { user_id: "boundary", stopped_reason: null },
      ]);
      assert.deepEqual(await queued("invoice_started", invoiceStarted), [
        { user_id: "after", stopped_reason: null },
      ]);
      assert.deepEqual(await milestoneDryRun(pool, both(notBefore)), {
        learner_added: { reached: 2, eligible: 0 },
        invoice_started: { reached: 1, eligible: 0 },
      });
      assert.deepEqual(
        await deliverAll("learner_added", learnerAdded, notBefore),
        ["click-after", "click-boundary"],
      );
      assert.deepEqual(
        await deliverAll("invoice_started", invoiceStarted, notBefore),
        ["click-after"],
      );

      // Rows queued before notBefore was set: delivery stops the earlier
      // event unsent, and nothing queues it again for that destination.
      const legacy = { ...learnerAdded, conversionActionId: "333" };
      assert.deepEqual(
        await collectMilestoneConversions(
          pool,
          milestoneMeasurementConfig.parse({ learner_added: legacy }),
        ),
        { learner_added: 3 },
      );
      // The scheduled path: runMilestoneMeasurement with notBefore set.
      const sentByRun: string[] = [];
      assert.deepEqual(
        await runMilestoneMeasurement(
          pool,
          milestoneMeasurementConfig.parse({
            notBefore,
            learner_added: legacy,
          }),
          () => ({
            milestone: async (input: GoogleMilestoneEvent) => {
              sentByRun.push(input.adIdentifiers.gclid!);
              return accepted;
            },
            status: async () => ({
              status: "SUCCESS" as const,
              recordCount: "1",
              warnings: [],
              errors: [],
              fieldWarningCount: 0,
            }),
          }),
        ),
        { learner_added: { collected: 0, delivered: 3, checked: 2 } },
      );
      assert.deepEqual(sentByRun.sort(), ["click-after", "click-boundary"]);
      assert.deepEqual(await queued("learner_added", legacy), [
        { user_id: "after", stopped_reason: null },
        { user_id: "before", stopped_reason: "before-not-before" },
        { user_id: "boundary", stopped_reason: null },
      ]);
      assert.deepEqual(
        await collectMilestoneConversions(
          pool,
          milestoneMeasurementConfig.parse({ learner_added: legacy }),
        ),
        { learner_added: 0 },
      );
      assert.deepEqual(
        (await milestoneReport(pool)).filter(({ state }) =>
          state.startsWith("stopped:"),
        ),
        [
          {
            milestone: "learner_added",
            state: "stopped:before-not-before",
            count: 1,
          },
        ],
      );

      // Moving notBefore earlier admits the never-queued events that are now
      // on or after it, as long as Google's window and eligibility allow.
      const earlier: string = (
        await pool.query(
          `SELECT to_char(date_trunc('second',now()-interval '30 days') AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') AS at`,
        )
      ).rows[0].at;
      assert.deepEqual(await collectMilestoneConversions(pool, both(earlier)), {
        learner_added: 1,
        invoice_started: 2,
      });
    }),
);
