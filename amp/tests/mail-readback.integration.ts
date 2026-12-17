/**
 * Bounces and complaints read back from the provider (docs/parent-signup.md,
 * "Bounces and complaints"): a hard bounce or a complaint stops the account's
 * automatic mail and holds it in the founder's pipeline; delivered is
 * recorded; a soft bounce changes nothing; a key that cannot read turns
 * read-back off for the run and sending goes on.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migrate } from "../scripts/migrate.js";
import { runPipelineCommand } from "../src/acquisition/pipeline.js";
import { acquisitionPipelineReport } from "../src/acquisition/report.js";
import {
  completeSignup,
  createSignupIntent,
  markSignupVerified,
} from "../src/parent-followup/repository.js";
import { signupNotice } from "../src/parent-followup/contracts.js";
import { planFollowups } from "../src/parent-followup/planner.js";
import {
  deliverDue,
  deliverParentFollowup,
  type Transport,
} from "../src/parent-followup/worker.js";
import {
  READBACK_LIMIT,
  readBack,
  type Lookup,
  type LookupAnswer,
} from "../src/parent-followup/readback.js";

const config = {
  origin: "https://amp.example.com",
  sender: "AMP <hello@example.com>",
  postalAddress: "Example Company, 123 Main St, Example, NY 10001",
  apiKey: "test",
};
const options = { skip: !process.env.AMP_TEST_DATABASE_URL };

async function withSchema(run: (pool: Pool) => Promise<void>) {
  const url = process.env.AMP_TEST_DATABASE_URL!;
  const schema = `readback_${randomUUID().replaceAll("-", "")}`;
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
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.end();
  }
}

async function signup(pool: Pool, id: string) {
  const token = await createSignupIntent(pool, {
    newsletter: true,
    notice: signupNotice,
  });
  await pool.query(
    `INSERT INTO amp_auth_users(id,name,email,"emailVerified","createdAt") VALUES ($1,'Reader',$2,true,clock_timestamp())`,
    [id, `${id}@example.com`],
  );
  await completeSignup(pool, `amp.parent-signup=${token}`, id);
  await markSignupVerified(pool, id);
  await pool.query(
    "INSERT INTO amp_activation_milestones(account_id,step,persona) VALUES ($1,'persona_chosen','parent')",
    [`amp|${id}`],
  );
  await pool.query(
    "INSERT INTO amp_first_runs(account_id,persona,done_at,updated_at) VALUES ($1,'parent',now(),now())",
    [`amp|${id}`],
  );
}
const approveAll = async (pool: Pool) => {
  for (const templateVersion of ["welcome-v2", "nudge-v2", "first-result-v2"])
    await runPipelineCommand(pool, {
      action: "approve-template",
      templateVersion,
      reference: "founder read the rendered previews, test",
    });
};
/** Sends every due row; the provider id is `re-<account>-<stage>`. */
async function drain(pool: Pool) {
  const sent: string[] = [];
  const send: Transport = async (mail) => {
    sent.push(mail.to);
    return { accepted: `re-${mail.to.split("@")[0]}-${randomUUID()}` };
  };
  while (await deliverParentFollowup(pool, config, send));
  return sent;
}
/** Answers by account, from the provider id. */
const lookupBy =
  (answers: Record<string, LookupAnswer>, asked: string[] = []): Lookup =>
  async (id) => {
    const account = id.split("-")[1]!;
    asked.push(account);
    return answers[account] ?? { lastEvent: "sent" };
  };
/** Makes every accepted message due for a lookup now. */
const due = (pool: Pool) =>
  pool.query(
    "UPDATE amp_parent_followup_outbox SET accepted_at=accepted_at-interval '10 minutes',delivery_check_at=NULL WHERE accepted_at IS NOT NULL",
  );
const row = async (pool: Pool, id: string, stage = "welcome") =>
  (
    await pool.query(
      `SELECT o.delivery_status,o.delivery_status_at IS NOT NULL AS status_known,o.delivery_checks,o.stopped_reason,
         c.suppressed_at IS NOT NULL AS suppressed,c.suppression_reason,p.unsubscribed_at IS NOT NULL AS unsubscribed,p.newsletter
       FROM amp_parent_followup_outbox o JOIN amp_parent_followups p USING(user_id) JOIN amp_acquisition_contacts c USING(user_id)
       WHERE o.user_id=$1 AND o.stage=$2`,
      [id, stage],
    )
  ).rows[0];
const events = async (pool: Pool, id: string) =>
  (
    await pool.query(
      "SELECT kind,details->>'providerEvent' AS provider FROM amp_acquisition_contact_events WHERE user_id=$1 AND kind IN ('bounce','optout') ORDER BY kind",
      [id],
    )
  ).rows;

test(
  "bounce, complaint, delivered, soft bounce: each recorded once, and a bounced account gets no nudge and is held in the pipeline",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const ids = ["bounced", "complained", "delivered", "delayed", "gone"];
      for (const id of ids) await signup(pool, id);
      await planFollowups(pool);
      assert.equal((await drain(pool)).length, 5);

      // Not yet: a message is first asked about 5 minutes after acceptance.
      assert.equal((await readBack(pool, lookupBy({}))).checked, 0);
      await due(pool);
      const asked: string[] = [];
      const run = await readBack(
        pool,
        lookupBy(
          {
            bounced: { lastEvent: "bounced" },
            complained: { lastEvent: "complained" },
            delivered: { lastEvent: "delivered" },
            delayed: { lastEvent: "delivery_delayed" },
            gone: { lastEvent: "suppressed" },
          },
          asked,
        ),
        { log: () => assert.fail("no failure here") },
      );
      assert.deepEqual(
        { ...run, skipped: run.skipped },
        {
          checked: 5,
          delivered: 1,
          bounced: 2,
          complained: 1,
          failed: 0,
          pending: 1,
          skipped: {},
          off: null,
        },
      );
      assert.deepEqual(asked.sort(), [...ids].sort());

      assert.deepEqual(await row(pool, "bounced"), {
        delivery_status: "bounced",
        status_known: true,
        delivery_checks: 1,
        stopped_reason: null,
        suppressed: true,
        suppression_reason: "bounce",
        unsubscribed: false,
        newsletter: true,
      });
      assert.deepEqual(await events(pool, "bounced"), [
        { kind: "bounce", provider: "bounced" },
      ]);
      assert.equal((await row(pool, "gone")).delivery_status, "bounced");
      // A complaint is an unsubscribe and an opt-out in the pipeline.
      assert.deepEqual(await row(pool, "complained"), {
        delivery_status: "complained",
        status_known: true,
        delivery_checks: 1,
        stopped_reason: null,
        suppressed: true,
        suppression_reason: "complaint",
        unsubscribed: true,
        newsletter: false,
      });
      assert.deepEqual(await events(pool, "complained"), [
        { kind: "optout", provider: "complained" },
      ]);
      // Delivered is recorded and touches nothing else; a soft bounce changes nothing.
      const delivered = await row(pool, "delivered");
      assert.equal(delivered.delivery_status, "delivered");
      assert.equal(delivered.suppressed, false);
      assert.deepEqual(await row(pool, "delayed"), {
        delivery_status: null,
        status_known: false,
        delivery_checks: 1,
        stopped_reason: null,
        suppressed: false,
        suppression_reason: null,
        unsubscribed: false,
        newsletter: true,
      });
      assert.deepEqual(await events(pool, "delivered"), []);
      assert.deepEqual(await events(pool, "delayed"), []);

      // The founder's pipeline holds them: do not contact.
      const report = await acquisitionPipelineReport(pool);
      const next = Object.fromEntries(
        report.contacts.map((c) => [c.user_id, c.next_action]),
      );
      assert.equal(next.bounced, "do_not_contact");
      assert.equal(next.complained, "do_not_contact");
      assert.equal(next.gone, "do_not_contact");
      assert.notEqual(next.delivered, "do_not_contact");
      assert.notEqual(next.delayed, "do_not_contact");

      // A final status is never asked about again; delivered is asked again
      // later, slowly (a complaint only follows delivery).
      await due(pool);
      const again: string[] = [];
      await readBack(
        pool,
        lookupBy({ delivered: { lastEvent: "opened" } }, again),
        {
          log: () => {},
        },
      );
      assert.deepEqual(again.sort(), ["delayed", "delivered"]);
      assert.equal((await row(pool, "delivered")).delivery_checks, 2);
      // A complaint after delivery still counts.
      await due(pool);
      await readBack(
        pool,
        lookupBy({ delivered: { lastEvent: "complained" } }),
        { log: () => {} },
      );
      assert.equal(
        (await row(pool, "delivered")).delivery_status,
        "complained",
      );
      assert.equal((await row(pool, "delivered")).unsubscribed, true);

      // A day later: the nudge is due for everyone who did nothing. Only the
      // soft-bounced account gets it; the planner queues none for the others.
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET accepted_at=now()-interval '24 hours'",
      );
      await pool.query(
        "UPDATE amp_acquisition_messages SET sent_at=now()-interval '24 hours'",
      );
      const planned = await planFollowups(pool);
      assert.equal(planned.nudge, 1);
      assert.deepEqual(await drain(pool), ["delayed@example.com"]);

      // A row already queued when the bounce lands is stopped at once with
      // the reason, and one queued after it by any path stops at the worker.
      const queued = randomUUID();
      await pool.query(
        "INSERT INTO amp_parent_followup_outbox(id,user_id,stage,template_version,available_at,send_by) VALUES ($1,'delayed','first_result','first-result-v2',now()+interval '1 hour',now()+interval '1 day')",
        [queued],
      );
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET delivery_check_at=NULL,accepted_at=now()-interval '10 minutes' WHERE user_id='delayed' AND stage='nudge'",
      );
      await readBack(pool, lookupBy({ delayed: { lastEvent: "bounced" } }), {
        log: () => {},
      });
      assert.equal(
        (await row(pool, "delayed", "first_result")).stopped_reason,
        "bounced",
      );
      const late = randomUUID();
      await pool.query(
        "INSERT INTO amp_parent_followup_outbox(id,user_id,stage,template_version,available_at,send_by) VALUES ($1,'bounced','nudge','nudge-v2',now(),now()+interval '1 day')",
        [late],
      );
      assert.deepEqual(await drain(pool), []);
      assert.equal(
        (await row(pool, "bounced", "nudge")).stopped_reason,
        "bounced",
      );
    }),
);

test(
  "a key that cannot read: one line, read-back off, rows untouched and sending goes on; 429 and 5xx retry later; the bound holds",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const ids = Array.from({ length: READBACK_LIMIT + 3 }, (_, i) => `p${i}`);
      for (const id of ids) await signup(pool, id);
      await planFollowups(pool);
      assert.equal((await drain(pool)).length, ids.length);
      await due(pool);

      for (const status of [401, 403]) {
        const logged: string[] = [];
        let asked = 0;
        const run = await readBack(
          pool,
          async () => {
            asked++;
            return { status };
          },
          { log: (line) => logged.push(line) },
        );
        assert.equal(asked, 1);
        assert.equal(run.off, status);
        assert.deepEqual(run.skipped, { "key-cannot-read": 1 });
        assert.equal(logged.length, 1);
        assert.match(logged[0]!, /parent-followup-readback-off/);
        assert.doesNotMatch(logged[0]!, /example\.com|re-p/);
      }
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int n FROM amp_parent_followup_outbox WHERE delivery_checks>0 OR delivery_status IS NOT NULL",
          )
        ).rows[0].n,
        0,
      );
      // Sending is not touched by read-back: a new account still gets its welcome.
      await signup(pool, "later");
      await planFollowups(pool);
      const sent = await deliverDue(pool, config, async () => ({
        accepted: `re-later-${randomUUID()}`,
      }));
      assert.equal(sent.sent, 1);

      // 429 and 5xx: counted on the row, asked again on a later run.
      await due(pool);
      for (const [status, reason] of [
        [429, "rate-limited"],
        [503, "provider-error"],
      ] as const) {
        const logged: string[] = [];
        const run = await readBack(pool, async () => ({ status }), {
          log: (line) => logged.push(line),
        });
        assert.equal(run.checked, 1);
        assert.deepEqual(run.skipped, { [reason]: 1 });
        assert.equal(logged.length, 1);
      }
      const retried = (
        await pool.query(
          "SELECT delivery_checks,delivery_check_at>now() AS later,delivery_status FROM amp_parent_followup_outbox WHERE delivery_checks>0",
        )
      ).rows;
      assert.deepEqual(retried, [
        { delivery_checks: 1, later: true, delivery_status: null },
        { delivery_checks: 1, later: true, delivery_status: null },
      ]);

      // The bound: one run, at most READBACK_LIMIT lookups, the rest wait.
      await due(pool);
      let asked = 0;
      const run = await readBack(pool, async () => {
        asked++;
        return { lastEvent: "delivered" };
      });
      assert.equal(asked, READBACK_LIMIT);
      assert.equal(run.delivered, READBACK_LIMIT);
      const rest = await readBack(pool, async () => ({
        lastEvent: "delivered",
      }));
      assert.equal(rest.checked, ids.length + 1 - READBACK_LIMIT);

      // Too old: never asked again.
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET accepted_at=now()-interval '73 hours',delivery_check_at=NULL",
      );
      assert.equal(
        (await readBack(pool, async () => assert.fail())).checked,
        0,
      );
    }),
);
