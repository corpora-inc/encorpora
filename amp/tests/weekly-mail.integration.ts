/** AMP Weekly against a database (docs/weekly-mail.md): who gets an issue,
 * never twice, the stop in the middle of a send, and the provider's limits. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { Pool } from "pg";
import { runPipelineCommand } from "../src/acquisition/pipeline.js";
import type { FollowupMail } from "../src/parent-followup/mail.js";
import {
  planFollowups,
  planReminders,
} from "../src/parent-followup/planner.js";
import {
  abandonRow,
  leaseRow,
  type Transport,
} from "../src/parent-followup/worker.js";
import { unsubscribe } from "../src/parent-followup/repository.js";
import { weeklyCount } from "../src/parent-followup/weekly/audience.js";
import {
  FREE_PLAN_DAILY,
  FREE_PLAN_RESERVE,
  runWeekly,
  type WeeklyOptions,
} from "../src/parent-followup/weekly/delivery.js";
import {
  weeklyIssue,
  type WeeklyIssue,
} from "../src/parent-followup/weekly/issue.js";
import { SAMPLE_ISSUE } from "../scripts/weekly-previews.js";
import {
  answer,
  approveAll,
  backdateSends,
  config,
  drain,
  learner,
  options,
  persona,
  signup,
  withSchema,
} from "./helpers/automatic-mail.js";

const KEY = "weekly-2026-01-06";
/** The sample issue, due this long ago (a minute, unless said). */
const due = (minutesAgo = 1): WeeklyIssue => ({
  ...weeklyIssue(SAMPLE_ISSUE),
  sendAt: new Date(Date.now() - minutesAgo * 60_000),
});
const accept: Transport = async () => ({ accepted: `re_${randomUUID()}` });

/** One run of the weekly with the picture served, no pause between copies,
 * and what it sent. */
async function run(
  pool: Pool,
  over: Partial<WeeklyOptions> = {},
  answers: Transport = accept,
) {
  const sent: FollowupMail[] = [];
  const keys: string[] = [];
  const logged: string[] = [];
  const result = await runWeekly(
    pool,
    config,
    async (mail, key) => {
      sent.push(mail);
      keys.push(key);
      return answers(mail, key);
    },
    {
      on: true,
      issues: () => [due()],
      served: async () => true,
      spacingMs: 0,
      log: (line) => logged.push(line),
      ...over,
    },
  );
  return {
    ...result,
    to: sent.map(({ to }) => to).sort(),
    mail: sent,
    keys,
    logged,
  };
}
const address = (id: string) => `${id}@example.com`;

/** Accounts made long enough ago that the welcome is behind them. */
async function readers(pool: Pool, ...ids: string[]) {
  for (const id of ids) await signup(pool, id);
  await pool.query(
    "UPDATE amp_parent_followups SET verified_at=now()-interval '30 days'",
  );
}
const command = (pool: Pool, action: string, reason = "test") =>
  runPipelineCommand(pool, { action, reason });
/** Everything queued may be claimed now: past any lease or wait. */
const later = (pool: Pool) =>
  pool.query(
    "UPDATE amp_parent_followup_outbox SET available_at=now(),lease_until=NULL WHERE accepted_at IS NULL AND stopped_at IS NULL",
  );
const rows = async (pool: Pool) =>
  Object.fromEntries(
    (
      await pool.query(
        "SELECT user_id,accepted_at IS NOT NULL AS sent,stopped_reason,attempts FROM amp_parent_followup_outbox WHERE stage=$1",
        [KEY],
      )
    ).rows.map((r) => [
      r.user_id,
      r.stopped_reason ?? (r.sent ? "sent" : "queued"),
    ]),
  );
const record = async (pool: Pool, id: string) =>
  (
    await pool.query(
      "SELECT purpose,status,channel,approval_reference FROM amp_acquisition_messages WHERE user_id=$1 AND intent_key=$2",
      [id, KEY],
    )
  ).rows;
/** The Mac's hand send of the same issue: reserved, and confirmed or not. */
async function handSend(pool: Pool, id: string, confirmed = true) {
  const { result } = (await runPipelineCommand(pool, {
    action: "reserve-send",
    email: address(id),
    eventKey: randomUUID(),
    purpose: "followup",
    intentKey: KEY,
    sender: "founder@example.com",
    recipient: address(id),
    subject: "AMP Weekly",
    body: "By hand",
    reference: "test",
  })) as { result: { id: string; claimId: string } };
  if (confirmed)
    await pool.query(
      `UPDATE amp_acquisition_messages SET status='sent',sent_at=now()-interval '5 hours',
         provider_message_id=id::text,provider_thread_id=id::text WHERE id=$1`,
      [result.id],
    );
}

test(
  "an issue reaches each person once, recorded under the key a hand send uses",
  options,
  () =>
    withSchema(async (pool) => {
      await readers(pool, "a", "b", "c");
      await answer(
        pool,
        await learner(pool, "b", { adult: true }),
        3,
        "2 days",
      );
      const first = await run(pool);
      assert.deepEqual(first.to, ["a", "b", "c"].map(address));
      assert.equal(first.queued, 3);
      assert.equal(first.sent, 3);
      assert.equal(first.failed, false);
      assert.match(
        first.mail.find(({ to }) => to === address("b"))!.text,
        /You have answered 3 problems so far\./,
      );
      const [sent] = await record(pool, "a");
      assert.equal(sent.purpose, "followup");
      assert.equal(sent.status, "sent");
      assert.equal(sent.channel, "app");
      assert.match(
        sent.approval_reference,
        /^issue:weekly-2026-01-06:[0-9a-f]{12}$/,
      );
      // The next runs, and someone who joins the list after it went.
      await readers(pool, "late");
      assert.deepEqual((await run(pool)).to, []);
      await later(pool);
      assert.deepEqual((await run(pool)).to, []);
    }),
);

test("two runs at once send no copy twice", options, () =>
  withSchema(async (pool) => {
    const ids = Array.from({ length: 12 }, (_, i) => `r${i}`);
    await readers(pool, ...ids);
    const slow: Transport = async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return { accepted: `re_${randomUUID()}` };
    };
    const both = await Promise.all([run(pool, {}, slow), run(pool, {}, slow)]);
    assert.deepEqual(
      both.flatMap(({ to }) => to).sort(),
      ids.map(address).sort(),
    );
    assert.equal(both[0].queued + both[1].queued, 12);
  }),
);

test(
  "a crash after the provider took it repeats the same key and words, then no more",
  options,
  () =>
    withSchema(async (pool) => {
      await readers(pool, "a");
      const crashed = await run(pool, {}, async () => {
        throw new Error("the pod is gone");
      });
      assert.equal(crashed.unclear, 1);
      assert.equal(crashed.ended, "provider-unclear");
      assert.deepEqual(await rows(pool), { a: "queued" });
      // The name changed meanwhile: the retry is still the first payload.
      await pool.query("UPDATE amp_auth_users SET name='Jordan Example'");
      await later(pool);
      const again = await run(pool);
      assert.equal(again.sent, 1);
      assert.deepEqual(again.keys, crashed.keys);
      assert.deepEqual(again.mail, crashed.mail);
      await later(pool);
      assert.deepEqual((await run(pool)).to, []);
      assert.equal((await record(pool, "a")).length, 1);

      // A day later the provider has forgotten the key: it stays unsent.
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET accepted_at=NULL,receipt=NULL,first_dispatch_at=now()-interval '23 hours',available_at=now()",
      );
      const old = await run(pool);
      assert.deepEqual(old.to, []);
      assert.deepEqual(old.stopped, { "retry-window-ended": 1 });
    }),
);

test("a copy sent by hand is the same issue: no second one", options, () =>
  withSchema(async (pool) => {
    await readers(pool, "sent", "reserved", "neither");
    await handSend(pool, "sent");
    await handSend(pool, "reserved", false);
    assert.deepEqual((await run(pool)).to, [address("neither")]);
    // And the other way: a hand send refuses what the job sent.
    await assert.rejects(handSend(pool, "neither"));
  }),
);

test("one address on two accounts gets one copy", options, () =>
  withSchema(async (pool) => {
    await readers(pool, "one", "two");
    await pool.query(
      `UPDATE amp_auth_users SET email='Shared@example.com' WHERE id='two'`,
    );
    await pool.query(
      `UPDATE amp_parent_followups SET email='Shared@example.com' WHERE user_id='two'`,
    );
    await pool.query(
      `UPDATE amp_auth_users SET email='shared@example.com' WHERE id='one'`,
    );
    await pool.query(
      `UPDATE amp_parent_followups SET email='shared@example.com' WHERE user_id='one'`,
    );
    const first = await run(pool);
    assert.equal(first.sent, 1);
    // Not the 4-hour gap: the issue itself is on record for the address.
    await backdateSends(pool, "5 hours");
    await later(pool);
    assert.equal((await run(pool)).sent, 0);
  }),
);

test("who is held, and who is not", options, () =>
  withSchema(async (pool) => {
    const held: Record<string, string> = {
      unverified: "email-unverified",
      optout: "unsubscribed",
      nonews: "unsubscribed",
      suppressed: "suppressed",
      bounced: "undeliverable",
      complained: "undeliverable",
      onhold: "held",
      familyhold: "held",
      ours: "internal",
      ourdomain: "internal",
      moved: "email-changed",
      student: "student",
      hand: "already-sent",
      welcomed: "welcomed-recently",
      welcoming: "welcome-first",
      new: "welcome-first",
      stopped: "possibly-a-child",
      switched: "possibly-a-child",
    };
    const reached = [
      "plain",
      "friend",
      "family",
      "teacher",
      "replied",
      "myself",
      "parent",
    ];
    await readers(pool, ...Object.keys(held), ...reached);
    const q = (sql: string, ...values: unknown[]) => pool.query(sql, values);
    const contact = (id: string, set: string) =>
      q(`UPDATE amp_acquisition_contacts SET ${set} WHERE user_id=$1`, id);
    const classify = (id: string, category: string) =>
      runPipelineCommand(pool, {
        action: "classify-account",
        email: address(id),
        category,
        note: "test",
        eventKey: randomUUID(),
      });
    const outbox = (id: string, stage: string, set = "") =>
      q(
        `INSERT INTO amp_parent_followup_outbox(id,user_id,stage,available_at,send_by${set ? ",accepted_at,receipt,delivery_status,delivery_status_at" : ""})
         VALUES (gen_random_uuid(),$1,$2,now()-interval '9 days',now()+interval '9 days'${set ? `,now()-interval '9 days','re_x','${set}',now()` : ""})`,
        id,
        stage,
      );
    await q(
      `UPDATE amp_auth_users SET "emailVerified"=false WHERE id='unverified'`,
    );
    await q(
      "UPDATE amp_parent_followups SET unsubscribed_at=now() WHERE user_id='optout'",
    );
    await q(
      "UPDATE amp_parent_followups SET newsletter=false WHERE user_id='nonews'",
    );
    await contact(
      "suppressed",
      "suppressed_at=now(),suppression_reason='test'",
    );
    await outbox("bounced", "nudge", "bounced");
    await outbox("complained", "nudge", "complained");
    await contact("onhold", "hold_reason='Waiting on an answer'");
    // A family member's hold keeps the automatic notes away; the weekly
    // reaches the one also classified friends_family.
    await contact("familyhold", "hold_reason='Family member, test'");
    await contact("family", "hold_reason='Family member, test'");
    await classify("family", "friends_family");
    await classify("friend", "friends_family");
    await classify("teacher", "school_staff");
    await classify("ours", "internal");
    await q(
      "UPDATE amp_auth_users SET email='someone@corpora.inc' WHERE id='ourdomain'",
    );
    await q(
      "UPDATE amp_parent_followups SET email='someone@corpora.inc' WHERE user_id='ourdomain'",
    );
    await q(
      "UPDATE amp_auth_users SET email='elsewhere@example.com' WHERE id='moved'",
    );
    const [person, org] = [randomUUID(), randomUUID()];
    await q(
      `INSERT INTO amp_orgs(id,kind,path,name,timezone) VALUES ($1,'school',ARRAY[$1::uuid],'School','UTC')`,
      org,
    );
    await q(
      `INSERT INTO amp_people(id,tenant_id,given_name,handle,account_id,timezone)
       VALUES ($1,$2,'Student','student','amp|student','UTC')`,
      person,
      org,
    );
    await q(
      `INSERT INTO amp_org_roles(id,org_id,person_id,role,begin_on)
       VALUES (gen_random_uuid(),$1,$2,'student',current_date)`,
      org,
      person,
    );
    await handSend(pool, "hand");
    await q(
      `INSERT INTO amp_acquisition_messages(id,user_id,purpose,intent_key,sender,recipient,subject,body,content_hash,draft_id,status,sent_at,provider_message_id,provider_thread_id)
       SELECT gen_random_uuid(),'welcomed','welcome','welcome',sender,'welcomed@example.com',subject,body,content_hash,'w',status,now()-interval '2 days','w','w'
       FROM amp_acquisition_messages WHERE user_id='hand'`,
    );
    await outbox("welcoming", "welcome");
    await q(
      "UPDATE amp_parent_followups SET verified_at=now()-interval '1 hour' WHERE user_id='new'",
    );
    await q(
      `INSERT INTO amp_acquisition_contact_events(id,user_id,event_key,kind,occurred_at,details)
       VALUES (gen_random_uuid(),'replied','r','reply',now()-interval '9 days','{}')`,
    );

    // "I'm learning for myself", the birth year asked, and no practice of
    // their own set up: one stopped there, one went on as a parent and added
    // a child. The first choice is the one on record.
    await persona(pool, "stopped", "myself", false);
    await persona(pool, "switched", "myself", false);
    await persona(pool, "switched", "parent");
    await learner(pool, "switched");
    // Learning for themselves, set up; and a parent from the start.
    await persona(pool, "myself", "myself");
    await learner(pool, "myself", { adult: true });
    await persona(pool, "parent", "parent");
    await learner(pool, "parent");

    const count = await weeklyCount(pool, "2026-01-06");
    const expected: Record<string, number> = {};
    for (const reason of Object.values(held))
      expected[reason] = (expected[reason] ?? 0) + 1;
    assert.deepEqual(count.held, expected);
    assert.equal(count.send, reached.length);
    assert.equal(count.replied, 1);
    assert.deepEqual(count.copies, { "no program, no answers yet": 7 });
    assert.doesNotMatch(JSON.stringify(count), /@/, "numbers only");
    assert.deepEqual(await rows(pool), {}, "counting queues nothing");

    const sent = await run(pool);
    assert.deepEqual(sent.to, reached.map(address).sort());
  }),
);

test(
  "a copy already queued is held by an answer given before it leaves",
  options,
  () =>
    withSchema(async (pool) => {
      await readers(pool, "a", "b");
      await run(pool, { limit: 1 });
      const [[id]] = Object.entries(await rows(pool)).filter(
        ([, state]) => state === "queued",
      ) as [[string, string]];
      await persona(pool, id, "myself", false);
      const rest = await run(pool);
      assert.deepEqual(rest.to, []);
      assert.deepEqual(rest.stopped, { "possibly-a-child": 1 });
    }),
);

test("a hold that comes after the issue is queued still holds", options, () =>
  withSchema(async (pool) => {
    await readers(pool, "a", "b", "c", "d");
    // The first copy is out when the others change their minds.
    await run(pool, { limit: 1 });
    const waiting = Object.entries(await rows(pool))
      .filter(([, state]) => state === "queued")
      .map(([id]) => id);
    assert.equal(waiting.length, 3);
    await pool.query(
      "UPDATE amp_parent_followups SET unsubscribed_at=now() WHERE user_id=$1",
      [waiting[0]],
    );
    await pool.query(
      "UPDATE amp_acquisition_contacts SET suppressed_at=now(),suppression_reason='test' WHERE user_id=$1",
      [waiting[1]],
    );
    const rest = await run(pool);
    assert.deepEqual(rest.to, [address(waiting[2]!)]);
    assert.deepEqual(rest.stopped, { unsubscribed: 1, suppressed: 1 });
  }),
);

test(
  "the stop works in the middle of an issue, and lets it go on",
  options,
  () =>
    withSchema(async (pool) => {
      const ids = ["a", "b", "c", "d", "e"];
      await readers(pool, ...ids);
      let n = 0;
      const stopped = await run(pool, {}, async () => {
        if (++n === 2) await command(pool, "hold-weekly");
        return { accepted: `re_${randomUUID()}` };
      });
      assert.equal(stopped.sent, 2, "the one in flight, then nothing");
      assert.equal((await run(pool)).state, "held");
      await later(pool);
      assert.deepEqual((await run(pool)).to, []);
      assert.deepEqual(await command(pool, "hold-weekly", "again"), {
        replay: true,
        result: { weekly: "held" },
      });

      await command(pool, "release-weekly");
      const rest = await run(pool);
      assert.deepEqual([...stopped.to, ...rest.to].sort(), ids.map(address));
      assert.equal(
        ((await command(pool, "release-weekly")) as { replay: boolean }).replay,
        true,
      );
    }),
);

test(
  "a stop between the claim and the send gives the copy back whole",
  options,
  () =>
    withSchema(async (pool) => {
      await readers(pool, "a");
      // The hold lands after the claim commits: the ledger insert fires it.
      await pool.query(`CREATE FUNCTION hold_now() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN INSERT INTO amp_weekly_holds(id,reason) VALUES (gen_random_uuid(),'test'); RETURN NEW; END $$`);
      await pool.query(
        "CREATE TRIGGER hold_now AFTER INSERT ON amp_acquisition_messages FOR EACH ROW EXECUTE FUNCTION hold_now()",
      );
      const held = await run(pool);
      assert.deepEqual(held.to, []);
      assert.equal(held.ended, "weekly-held");
      assert.equal((await record(pool, "a"))[0].status, "cancelled");
      const { rows: row } = await pool.query(
        "SELECT attempts,first_dispatch_at FROM amp_parent_followup_outbox",
      );
      assert.deepEqual(row, [{ attempts: 0, first_dispatch_at: null }]);
      await pool.query("DROP TRIGGER hold_now ON amp_acquisition_messages");
      await command(pool, "release-weekly");
      await later(pool);
      assert.deepEqual((await run(pool)).to, [address("a")]);
      assert.equal((await record(pool, "a"))[0].status, "sent");
    }),
);

test(
  "off, nothing is queued, and what was queued stops for good",
  options,
  () =>
    withSchema(async (pool) => {
      await readers(pool, "a", "b");
      const off = await run(pool, { on: false });
      assert.equal(off.state, "off");
      assert.deepEqual(await rows(pool), {});
      await run(pool, { limit: 1 });
      const stopped = await run(pool, { on: false });
      assert.deepEqual(stopped.stopped, { "stage-off": 1 });
      await later(pool);
      assert.deepEqual((await run(pool)).to, []);
    }),
);

test(
  "someone who just had another message waits out the 4 hours",
  options,
  () =>
    withSchema(async (pool) => {
      await readers(pool, "a", "b");
      await runPipelineCommand(pool, {
        action: "import-sent",
        email: address("a"),
        eventKey: randomUUID(),
        sender: "founder@example.com",
        recipient: address("a"),
        subject: "A note",
        sentAt: new Date(Date.now() - 3600_000).toISOString(),
        messageId: randomUUID(),
        threadId: randomUUID(),
        purpose: "followup",
        intentKey: "a-note",
      });
      assert.equal((await weeklyCount(pool, "2026-01-06")).waiting, 1);
      assert.deepEqual((await run(pool)).to, [address("b")]);
      const { rows: wait } = await pool.query(
        "SELECT available_at>now()+interval '2 hours 50 minutes' AS later FROM amp_parent_followup_outbox WHERE user_id='a'",
      );
      assert.deepEqual(wait, [{ later: true }]);
      await pool.query(
        "UPDATE amp_acquisition_messages SET sent_at=now()-interval '5 hours' WHERE intent_key='a-note'",
      );
      await later(pool);
      assert.deepEqual((await run(pool)).to, [address("a")]);
    }),
);

test(
  "the automatic notes never send an issue's rows, and still go beside it",
  options,
  () =>
    withSchema(async (pool) => {
      await readers(pool, "a", "b");
      await approveAll(pool);
      await run(pool, { limit: 1 });
      await signup(pool, "new");
      await persona(pool, "new", "parent");
      await planFollowups(pool);
      const notes = await drain(pool);
      assert.deepEqual(
        notes.map(({ to, subject }) => [to, /weekly/i.test(subject)]),
        [[address("new"), false]],
      );
      assert.equal((await run(pool)).sent, 1);
    }),
);

test(
  "a reminder keeps its distance from an issue the job sent, as from one sent by hand",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      for (const id of ["near", "far"]) {
        await signup(pool, id);
        await persona(pool, id, "myself");
      }
      await planFollowups(pool);
      await drain(pool);
      await backdateSends(pool, "10 days");
      // Each has their own practice set up, so the issue reaches them.
      const learners = {
        near: await learner(pool, "near", { adult: true }),
        far: await learner(pool, "far", { adult: true }),
      };
      assert.equal((await run(pool)).sent, 2);
      // One had it 5 hours ago, the other 4 days ago; both quiet since.
      await backdateSends(pool, "5 hours", "near");
      await backdateSends(pool, "4 days", "far");
      for (const learnerId of Object.values(learners)) {
        await answer(pool, learnerId, 10, "73 hours");
        await pool.query(
          "UPDATE amp_learners SET free_online_used=10 WHERE id=$1",
          [learnerId],
        );
      }
      const stages = ["welcome", "nudge", "first_result", "come_back"] as const;
      assert.equal((await planReminders(pool, { stages })).comeBack, 2);
      const notes = await drain(pool, { stages });
      assert.deepEqual(
        notes.map(({ to }) => to),
        [address("far")],
      );
      const { rows: near } = await pool.query(
        "SELECT stopped_reason FROM amp_parent_followup_outbox WHERE user_id='near' AND stage='come_back'",
      );
      assert.deepEqual(near, [{ stopped_reason: "recent-mail" }]);
    }),
);

test("an issue goes at its time, not before and not long after", options, () =>
  withSchema(async (pool) => {
    await readers(pool, "a");
    for (const minutes of [-10, 6 * 60 + 1, 8 * 24 * 60])
      assert.equal(
        (await run(pool, { issues: () => [due(minutes)] })).queued,
        0,
        `${minutes} minutes after`,
      );
    assert.equal((await run(pool, { issues: () => [due(5 * 60)] })).sent, 1);
  }),
);

test("a copy unsent at the end of its window stays unsent", options, () =>
  withSchema(async (pool) => {
    await readers(pool, "a", "b");
    await run(pool, { limit: 1 });
    await pool.query("UPDATE amp_parent_followup_outbox SET send_by=now()");
    assert.deepEqual((await run(pool)).stopped, { "window-ended": 1 });
  }),
);

test("no issue goes out before its picture is served", options, () =>
  withSchema(async (pool) => {
    await readers(pool, "a");
    const asked: string[] = [];
    const missing = await run(pool, {
      served: async (url) => (asked.push(url), false),
    });
    assert.deepEqual(asked, [
      "https://amp.example.com/email/weekly/2026-01-06/sample.png",
    ]);
    assert.equal(missing.failed, true);
    assert.match(missing.logged[0]!, /weekly-picture-missing/);
    assert.deepEqual(await rows(pool), {});
    assert.equal((await run(pool)).sent, 1);
  }),
);

test(
  "the provider's limits: each refusal costs no copy and no attempt",
  options,
  () =>
    withSchema(async (pool) => {
      await readers(pool, "a", "b", "c");
      const rate = await run(pool, {}, async () => ({ limited: "rate" }));
      assert.equal(rate.to.length, 1, "the run ends at the first refusal");
      assert.equal(rate.ended, "provider-rate-limit");
      assert.equal(rate.failed, false);
      await later(pool);

      const quota = await run(pool, {}, async () => ({ limited: "quota" }));
      assert.equal(quota.ended, "provider-quota");
      assert.equal(quota.failed, true);
      const { rows: left } = await pool.query(
        `SELECT DISTINCT attempts,available_at=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'+interval '1 day' AS midnight
       FROM amp_parent_followup_outbox`,
      );
      assert.deepEqual(left, [{ attempts: 0, midnight: true }]);
      assert.deepEqual((await run(pool)).to, []);

      // On the free plan the weekly stops short of the day's last mails.
      await later(pool);
      const free = await run(pool, {}, async () => ({
        accepted: `re_${randomUUID()}`,
        dailyUsed: FREE_PLAN_DAILY - FREE_PLAN_RESERVE,
      }));
      assert.equal(free.sent, 1);
      assert.equal(free.ended, "free-plan-reserve");
      assert.equal(free.failed, false);
      await later(pool);
      assert.equal((await run(pool)).sent, 2);
    }),
);

test("a run sends its share and stops at its deadline", options, () =>
  withSchema(async (pool) => {
    await readers(pool, "a", "b", "c");
    const share = await run(pool, { limit: 2 });
    assert.equal(share.sent, 2);
    assert.equal(share.ended, "run-full");
    const lateRun = await run(pool, { until: Date.now() - 1 });
    assert.deepEqual(lateRun.to, []);
    assert.equal(lateRun.ended, "out-of-time");
    const refused = await run(pool, {}, async () => ({ setup: 401 }));
    assert.equal(refused.failed, true);
    assert.equal(refused.ended, "provider-401");
  }),
);

test(
  "a child's number of answers goes only when the consent notice names the mail provider",
  options,
  () =>
    withSchema(async (pool) => {
      await readers(pool, "a", "b");
      for (const id of ["a", "b"])
        await answer(pool, await learner(pool, id), 3, "2 days");
      const before = await run(pool, { limit: 1 });
      assert.match(before.mail[0]!.text, /Pick up where you left off/);
      assert.doesNotMatch(before.mail[0]!.text, /You have answered/);
      await pool.query(
        `INSERT INTO amp_consent_policy(singleton,generation,digest,notice_digest,policy,enabled,reviewed_until)
         VALUES (true,$1,'test','test','{"notice":{"processors":[{"name":"Resend"}]}}',true,'infinity')`,
        [randomUUID()],
      );
      assert.match(
        (await run(pool)).mail[0]!.text,
        /You have answered 3 problems so far\./,
      );
    }),
);

/** Two accounts whose addresses differ only in case. */
async function shared(pool: Pool) {
  await readers(pool, "one", "two");
  for (const [id, email] of [
    ["one", "shared@example.com"],
    ["two", "Shared@example.com"],
  ]) {
    await pool.query("UPDATE amp_auth_users SET email=$2 WHERE id=$1", [
      id,
      email,
    ]);
    await pool.query(
      "UPDATE amp_parent_followups SET email=$2 WHERE user_id=$1",
      [id, email],
    );
  }
}

test(
  "an opt-out, a suppression, a bounce and a welcome are the address's",
  options,
  () =>
    withSchema(async (pool) => {
      await shared(pool);
      const holds = async () =>
        (await weeklyCount(pool, "2026-01-06")).held as Record<string, number>;
      assert.deepEqual(await holds(), {});
      const during = async (set: string, unset: string, reason: string) => {
        await pool.query(set);
        assert.deepEqual(await holds(), { [reason]: 2 });
        await pool.query(unset);
      };
      await during(
        "UPDATE amp_parent_followups SET unsubscribed_at=now() WHERE user_id='one'",
        "UPDATE amp_parent_followups SET unsubscribed_at=NULL",
        "unsubscribed",
      );
      await during(
        "UPDATE amp_acquisition_contacts SET suppressed_at=now(),suppression_reason='test' WHERE user_id='one'",
        "UPDATE amp_acquisition_contacts SET suppressed_at=NULL,suppression_reason=NULL",
        "suppressed",
      );
      await during(
        `INSERT INTO amp_parent_followup_outbox(id,user_id,stage,available_at,send_by,accepted_at,receipt,delivery_status,delivery_status_at)
       VALUES (gen_random_uuid(),'one','nudge',now()-interval '9 days',now(),now()-interval '9 days','re_x','complained',now())`,
        "DELETE FROM amp_parent_followup_outbox",
        "undeliverable",
      );
      await during(
        `INSERT INTO amp_acquisition_messages(id,user_id,purpose,intent_key,sender,recipient,subject,status,sent_at,provider_message_id,provider_thread_id)
       VALUES (gen_random_uuid(),'one','welcome','welcome','founder@example.com','shared@example.com','Welcome','sent',now()-interval '2 days','w','w')`,
        "DELETE FROM amp_acquisition_messages",
        "welcomed-recently",
      );
      assert.deepEqual(await holds(), {});
    }),
);

test(
  "a copy whose answer was never known still counts for its address",
  options,
  () =>
    withSchema(async (pool) => {
      await shared(pool);
      const lost = await run(pool, {}, async () => null);
      assert.equal(lost.unclear, 1);
      // Its retry window ends: it stops, and its record no longer holds
      // other mail. The other account still gets no second copy.
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET first_dispatch_at=first_dispatch_at-interval '23 hours'",
      );
      await backdateSends(pool, "23 hours");
      await later(pool);
      const after = await run(pool);
      assert.deepEqual(after.to, []);
      assert.deepEqual(after.stopped, {
        "retry-window-ended": 1,
        "already-sent": 1,
      });
    }),
);

test("a run that stalled past its lease changes nothing", options, () =>
  withSchema(async (pool) => {
    await readers(pool, "a");
    await run(pool, {}, async () => ({ limited: "rate" }));
    const db = await pool.connect();
    const row = (
      await db.query(
        "SELECT id,user_id,payload FROM amp_parent_followup_outbox",
      )
    ).rows[0];
    const record = {
      purpose: "followup",
      intentKey: KEY,
      approvedAt: new Date(),
      approval: "test",
    } as const;
    const stalled = await leaseRow(db, row, row.payload, record);
    await leaseRow(db, row, row.payload, record);
    db.release();
    assert.deepEqual(await abandonRow(pool, stalled), {
      unclear: "superseded",
    });
    const { rows: states } = await pool.query(
      `SELECT o.stopped_at,m.status FROM amp_parent_followup_outbox o JOIN amp_acquisition_messages m ON m.outbox_id=o.id`,
    );
    assert.deepEqual(states, [{ stopped_at: null, status: "sending" }]);
  }),
);

test(
  "a crash while the answer is written leaves nothing half done",
  options,
  () =>
    withSchema(async (pool) => {
      await readers(pool, "a");
      await pool.query(`CREATE FUNCTION crash() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'the pod is gone'; END $$`);
      await pool.query(
        "CREATE TRIGGER crash BEFORE INSERT ON amp_acquisition_contact_events FOR EACH ROW EXECUTE FUNCTION crash()",
      );
      const keys: string[] = [];
      const note: Transport = async (_mail, key) => {
        keys.push(key);
        return { accepted: "re_same" };
      };
      await assert.rejects(run(pool, {}, note), /the pod is gone/);
      assert.deepEqual(await rows(pool), { a: "queued" });
      // While its lease lasts nobody else takes it.
      assert.deepEqual((await run(pool, {}, note)).to, []);
      await pool.query("DROP TRIGGER crash ON amp_acquisition_contact_events");
      await later(pool);
      assert.equal((await run(pool, {}, note)).sent, 1);
      assert.equal(new Set(keys).size, 1, "the provider's one key");
      assert.equal(keys.length, 2);
      assert.equal((await record(pool, "a"))[0].status, "sent");
    }),
);

test("an issue taken out of the release leaves nothing open", options, () =>
  withSchema(async (pool) => {
    await readers(pool, "a", "b");
    await run(pool, {}, async () => null);
    assert.equal(
      (
        await pool.query(
          "SELECT 1 FROM amp_acquisition_messages WHERE status='sending'",
        )
      ).rowCount,
      1,
    );
    await pool.query(
      "UPDATE amp_parent_followup_outbox SET send_by=now(),lease_until=NULL",
    );
    // Held or not, whatever files are there.
    await command(pool, "hold-weekly");
    const swept = await run(pool, { issues: () => [] });
    assert.deepEqual(swept.stopped, { "window-ended": 2 });
    assert.equal(
      (
        await pool.query(
          "SELECT 1 FROM amp_acquisition_messages WHERE status='sending'",
        )
      ).rowCount,
      0,
    );
  }),
);

test(
  "an issue whose picture goes missing on the way waits for it",
  options,
  () =>
    withSchema(async (pool) => {
      await readers(pool, "a", "b");
      await run(pool, { limit: 1 });
      const missing = await run(pool, { served: async () => false });
      assert.deepEqual(missing.to, []);
      assert.equal(missing.failed, true);
      assert.equal((await run(pool)).sent, 1);
      // Nothing left to send: nothing left to ask.
      const done = await run(pool, {
        served: async () => assert.fail("asked for the picture"),
      });
      assert.equal(done.failed, false);
    }),
);

test(
  "an unsubscribe during a send closes its record: nothing holds the person's later mail",
  options,
  () =>
    withSchema(async (pool) => {
      await readers(pool, "a", "b", "c");
      const optOut = async (email: string) =>
        unsubscribe(
          pool,
          (
            await pool.query(
              "SELECT unsubscribe_token FROM amp_parent_followups WHERE email=$1",
              [email],
            )
          ).rows[0].unsubscribe_token,
        );
      const states = async () =>
        (
          await pool.query(
            `SELECT m.recipient,m.status,o.stopped_reason FROM amp_acquisition_messages m
           JOIN amp_parent_followup_outbox o ON o.id=m.outbox_id ORDER BY m.created_at`,
          )
        ).rows;
      // While the request is out: accepted, then lost.
      const accepted = await run(pool, { limit: 1 }, async (mail) => {
        await optOut(mail.to);
        return { accepted: "re_1" };
      });
      assert.equal(accepted.sent, 1);
      const lost = await run(pool, { limit: 1 }, async (mail) => {
        await optOut(mail.to);
        return null;
      });
      assert.equal(lost.sent, 0);
      // Between the claim and the last look: never offered.
      await pool.query(`CREATE FUNCTION optout() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN UPDATE amp_parent_followup_outbox SET stopped_at=now(),stopped_reason='unsubscribed',lease_until=NULL WHERE id=NEW.outbox_id;
      UPDATE amp_parent_followups SET unsubscribed_at=now(),newsletter=false WHERE user_id=NEW.user_id; RETURN NEW; END $$`);
      await pool.query(
        "CREATE TRIGGER optout AFTER INSERT ON amp_acquisition_messages FOR EACH ROW EXECUTE FUNCTION optout()",
      );
      const never = await run(pool, { limit: 1 });
      assert.deepEqual(never.to, []);
      assert.deepEqual(await states(), [
        {
          recipient: accepted.to[0],
          status: "sent",
          stopped_reason: "unsubscribed",
        },
        {
          recipient: lost.to[0],
          status: "cancelled",
          stopped_reason: "unsubscribed",
        },
        {
          recipient: ["a", "b", "c"]
            .map(address)
            .find((to) => to !== accepted.to[0] && to !== lost.to[0]),
          status: "cancelled",
          stopped_reason: "preferences-changed",
        },
      ]);
      const { rows: last } = await pool.query(
        "SELECT first_dispatch_at FROM amp_parent_followup_outbox WHERE stopped_reason='preferences-changed'",
      );
      assert.deepEqual(last, [{ first_dispatch_at: null }]);
    }),
);

test(
  "an issue that is re-dated after it began reaches only the rest",
  options,
  () =>
    withSchema(async (pool) => {
      await readers(pool, "a", "b", "c");
      const first = await run(pool, { limit: 1 });
      await backdateSends(pool, "5 hours");
      const redated: WeeklyIssue = {
        ...weeklyIssue({ ...SAMPLE_ISSUE, date: "2026-01-07" }),
        sendAt: new Date(Date.now() - 60_000),
      };
      const rest = await run(pool, { issues: () => [redated] });
      assert.deepEqual(
        [...first.to, ...rest.to].sort(),
        ["a", "b", "c"].map(address),
      );
    }),
);
