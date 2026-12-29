/**
 * Mail that runs itself (docs/parent-signup.md, "Automatic mail"): the
 * planner queues the welcome, the nudge and the first-result note; the
 * worker sends each one once, to the right account, in the founder's record,
 * and never while sending is off.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { runPipelineCommand } from "../src/acquisition/pipeline.js";
import { unsubscribe } from "../src/parent-followup/repository.js";
import { planDue, planFollowups } from "../src/parent-followup/planner.js";
import {
  deliverDue,
  deliverParentFollowup,
  resendTransport,
} from "../src/parent-followup/worker.js";
import type { FollowupMail } from "../src/parent-followup/mail.js";
import {
  answer,
  approveAll,
  backdateSends,
  config,
  drain,
  learner,
  options,
  outbox,
  persona,
  signup,
  withSchema,
} from "./helpers/automatic-mail.js";

test(
  "live: a queued row waits for the worker's gates, the job's default sends it, and the switch still holds",
  options,
  () =>
    withSchema(async (pool) => {
      // Switched off, an acquisition contact's row stops unsent.
      await signup(pool, "held");
      await persona(pool, "held", "parent");
      await approveAll(pool);
      await planFollowups(pool);
      await deliverParentFollowup(
        pool,
        config,
        async () => assert.fail("sent while off"),
        { live: false },
      );
      assert.equal(
        (await outbox(pool, "held"))[0].stopped_reason,
        "founder-managed",
      );
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int n FROM amp_acquisition_messages",
          )
        ).rows[0].n,
        0,
      );

      await signup(pool, "parent", { program: "az-esa" });
      await persona(pool, "parent", "parent");
      assert.deepEqual(
        await outbox(pool, "parent"),
        [],
        "signup queues nothing",
      );
      assert.deepEqual(await planFollowups(pool), {
        welcome: 1,
        nudge: 0,
        firstResult: 0,
        progress: 0,
        trialEnd: 0,
      });
      // Nothing stops the row as it is queued: the 0072 trigger is gone.
      assert.deepEqual(await outbox(pool, "parent"), [
        {
          stage: "welcome",
          stopped_reason: null,
          sent: false,
          template_version: "welcome-v2",
        },
      ]);
      // The default the job runs with is on.
      const sent: string[] = [];
      while (
        await deliverParentFollowup(pool, config, async (mail) => {
          sent.push(mail.to);
          return { accepted: "re_live" };
        })
      );
      assert.deepEqual(sent, ["parent@example.com"]);
      assert.deepEqual(await outbox(pool, "parent"), [
        {
          stage: "welcome",
          stopped_reason: null,
          sent: true,
          template_version: "welcome-v2",
        },
      ]);
    }),
);

test(
  "the welcome: when the account is ready, by persona, recorded once in the founder's record",
  options,
  () =>
    withSchema(async (pool) => {
      // Ready when the first run is done; no approval, no send.
      await signup(pool, "parent", { program: "az-esa" });
      await persona(pool, "parent", "parent");
      await planFollowups(pool);
      assert.deepEqual(await drain(pool), []);
      assert.equal(
        (await outbox(pool, "parent"))[0].stopped_reason,
        "template-not-approved",
      );
      await approveAll(pool);
      // Approval is idempotent and never rewritten.
      assert.equal(
        (
          await runPipelineCommand(pool, {
            action: "approve-template",
            templateVersion: "welcome-v2",
            reference: "founder read the rendered previews, test",
          })
        ).replay,
        true,
      );
      await assert.rejects(
        runPipelineCommand(pool, {
          action: "approve-template",
          templateVersion: "welcome-v2",
          reference: "another",
        }),
        /already approved/,
      );
      // Only the current versions can be approved: never a rejected v1.
      for (const templateVersion of ["welcome-v9", "welcome-v1", "nudge-v1"])
        await assert.rejects(
          runPipelineCommand(pool, {
            action: "approve-template",
            templateVersion,
            reference: "x",
          }),
        );

      await signup(pool, "family", { program: "az-esa" });
      await persona(pool, "family", "parent");
      // Never planned twice, never twice in a row of planning.
      assert.equal((await planFollowups(pool)).welcome, 1);
      assert.equal((await planFollowups(pool)).welcome, 0);
      const [welcome, ...more] = await drain(pool);
      assert.equal(more.length, 0);
      assert.equal(welcome!.to, "family@example.com");
      assert.equal(welcome!.subject, "Your next step is waiting");
      assert.equal(welcome!.reply_to, "support@corpora.inc");
      // Greeted by the account's first name; a prospect who has not answered.
      assert.match(
        welcome!.text,
        /^Hi Reader,\n\nThanks for signing up for Adaptive Math Pathways\./,
      );
      assert.match(
        welcome!.text,
        /\nStart learning:\nhttps:\/\/amp\.example\.com\/\n/,
      );
      assert.match(welcome!.text, /Infinite, personalized workbooks/);
      assert.match(welcome!.text, /print 5 workbooks along the way/);
      assert.match(welcome!.text, /happy to give out scholarships/);
      assert.match(
        welcome!.text,
        /Have Arizona ESA funds\? They can pay for AMP\.\n[^\n]*\/purchase\/arizona-esa\n/,
      );
      const record = (
        await pool.query(
          "SELECT purpose,intent_key,status,channel,sender,recipient,subject,provider_message_id LIKE 're_%' AS receipt,approval_reference FROM amp_acquisition_messages WHERE user_id='family'",
        )
      ).rows;
      assert.deepEqual(record, [
        {
          purpose: "welcome",
          intent_key: "welcome",
          status: "sent",
          channel: "app",
          sender: "hello@example.com",
          recipient: "family@example.com",
          subject: "Your next step is waiting",
          receipt: true,
          approval_reference:
            "template:welcome-v2:founder read the rendered previews, test",
        },
      ]);
      // A hand batch can no longer record a second welcome.
      await assert.rejects(
        runPipelineCommand(pool, {
          action: "import-sent",
          email: "family@example.com",
          eventKey: "hand-welcome",
          sender: "founder@example.com",
          recipient: "family@example.com",
          subject: "Your next step is waiting",
          sentAt: new Date().toISOString(),
          messageId: "gmail-1",
          threadId: "gmail-1",
          purpose: "welcome",
          intentKey: "welcome",
        }),
        /different correspondence/,
      );
      // And a hand welcome first means no automatic one.
      await signup(pool, "handled");
      await persona(pool, "handled", "myself");
      await learner(pool, "handled", { adult: true });
      await runPipelineCommand(pool, {
        action: "import-sent",
        email: "handled@example.com",
        eventKey: "hand-welcome",
        sender: "founder@example.com",
        recipient: "handled@example.com",
        subject: "Your next step is waiting",
        sentAt: new Date().toISOString(),
        messageId: "gmail-2",
        threadId: "gmail-2",
        purpose: "welcome",
        intentKey: "welcome",
      });
      assert.equal((await planFollowups(pool)).welcome, 0);

      // No answer to "What brings you to AMP?": the general welcome, 30
      // minutes after verification, not before.
      await signup(pool, "quiet");
      assert.equal((await planFollowups(pool)).welcome, 0);
      await pool.query(
        "UPDATE amp_parent_followups SET verified_at=now()-interval '31 minutes' WHERE user_id='quiet'",
      );
      // An answer given but setup unfinished: 10 minutes after it.
      await signup(pool, "chose");
      await persona(pool, "chose", "teacher", false);
      assert.equal((await planFollowups(pool)).welcome, 1);
      await pool.query(
        "UPDATE amp_first_runs SET updated_at=now()-interval '11 minutes' WHERE account_id='amp|chose'",
      );
      assert.equal((await planFollowups(pool)).welcome, 1);
      const mails = new Map((await drain(pool)).map((m) => [m.to, m]));
      assert.match(
        mails.get("quiet@example.com")!.text,
        /Tell us who is learning\. Setup takes a minute\./,
      );
      assert.match(mails.get("quiet@example.com")!.text, /Finish setup:\n/);
      assert.doesNotMatch(
        mails.get("quiet@example.com")!.text,
        /funds\? They can pay/,
      );
      assert.match(
        mails.get("chose@example.com")!.text,
        /\nMake your class:\n/,
      );
      assert.match(
        mails.get("chose@example.com")!.text,
        /AMP is a Clever Certified Partner\. Classes roster and students sign in through Clever\./,
      );

      // A moment older than its window is never reached back for.
      await signup(pool, "old");
      await pool.query(
        "UPDATE amp_parent_followups SET verified_at=now()-interval '7 hours' WHERE user_id='old'",
      );
      assert.equal((await planFollowups(pool)).welcome, 0);
      // A queued row past its deadline stops unsent.
      await signup(pool, "late");
      await persona(pool, "late", "parent");
      await planFollowups(pool);
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET send_by=now()-interval '1 minute' WHERE user_id='late'",
      );
      assert.deepEqual(await drain(pool), []);
      assert.equal(
        (await outbox(pool, "late"))[0].stopped_reason,
        "window-ended",
      );
    }),
);

test("who gets no mail, and who gets no sales line", options, () =>
  withSchema(async (pool) => {
    await approveAll(pool);
    // Possibly a child's own: "myself", then the under-13 way to a parent's
    // setup, so no adult learner of its own.
    await signup(pool, "kid", { program: "ar-efa" });
    await persona(pool, "kid", "myself");
    await pool.query(
      "UPDATE amp_first_runs SET persona='parent' WHERE account_id='amp|kid'",
    );
    await learner(pool, "kid");
    // A student who signed up with a school address gets the mail like
    // anyone else (founder, 2026-12-17).
    await signup(pool, "pupil", { email: "pupil@district.k12.example.us" });
    await persona(pool, "pupil", "myself");
    await learner(pool, "pupil", { adult: true });
    // A teacher at a school address is welcome.
    await signup(pool, "teach", { email: "teach@school.example.edu" });
    await persona(pool, "teach", "teacher");
    // Internal: nothing. Family: the mail, no funds line. Paying: the same.
    await signup(pool, "staff", { program: "az-esa" });
    await persona(pool, "staff", "myself");
    await learner(pool, "staff", { adult: true });
    await signup(pool, "aunt", { program: "az-esa" });
    await persona(pool, "aunt", "myself");
    await learner(pool, "aunt", { adult: true });
    await signup(pool, "payer", { program: "az-esa" });
    await persona(pool, "payer", "parent");
    await pool.query(
      `INSERT INTO amp_account_classifications(user_id,category,note) VALUES
         ('staff','internal','test'),('aunt','friends_family','test')`,
    );
    await pool.query(
      `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,activated_at,ends_at,account_id)
         VALUES ($1,'payer@example.com',12,'scholarship','automail-test',now(),now()+interval '1 year','amp|payer')`,
      [randomUUID()],
    );
    // Unsubscribed before the welcome went.
    await signup(pool, "gone");
    await persona(pool, "gone", "parent");
    await planFollowups(pool);
    const token = (
      await pool.query(
        "SELECT unsubscribe_token FROM amp_parent_followups WHERE user_id='gone'",
      )
    ).rows[0].unsubscribe_token;
    await unsubscribe(pool, token);
    const sent = new Map((await drain(pool)).map((m) => [m.to, m.text]));
    const reasons = Object.fromEntries(
      (
        await pool.query(
          "SELECT user_id,stopped_reason FROM amp_parent_followup_outbox WHERE accepted_at IS NULL",
        )
      ).rows.map((r) => [r.user_id, r.stopped_reason]),
    );
    assert.deepEqual(reasons, {
      kid: "possibly-a-child",
      staff: "not-a-prospect",
      gone: "unsubscribed",
    });
    assert.deepEqual([...sent.keys()].sort(), [
      "aunt@example.com",
      "payer@example.com",
      "pupil@district.k12.example.us",
      "teach@school.example.edu",
    ]);
    for (const text of sent.values())
      assert.doesNotMatch(text, /funds\? They can pay/);
  }),
);

test(
  "the nudge: once, 23 hours after the last answer, only before a first result",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      for (const id of ["none", "some", "enough", "mailed"]) {
        await signup(pool, id);
        await persona(pool, id, "myself");
        await learner(pool, id, { adult: true });
      }
      await planFollowups(pool);
      assert.equal((await drain(pool)).length, 4);
      // A day later: "some" answered 3 a day ago, "enough" answered 5, and
      // the founder mailed "mailed" by hand yesterday.
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET accepted_at=now()-interval '24 hours'",
      );
      await pool.query(
        "UPDATE amp_acquisition_messages SET sent_at=now()-interval '24 hours' WHERE channel='app'",
      );
      const learnerOf = async (id: string) =>
        (
          await pool.query("SELECT id FROM amp_learners WHERE account_id=$1", [
            `amp|${id}`,
          ])
        ).rows[0].id;
      await answer(pool, await learnerOf("some"), 3, "23 hours 30 minutes");
      await answer(pool, await learnerOf("enough"), 5, "25 hours");
      await runPipelineCommand(pool, {
        action: "import-sent",
        email: "mailed@example.com",
        eventKey: "weekly",
        sender: "founder@example.com",
        recipient: "mailed@example.com",
        subject: "AMP Weekly",
        sentAt: new Date(Date.now() - 86_400_000).toISOString(),
        messageId: "gmail-weekly",
        threadId: "gmail-weekly",
        purpose: "followup",
        intentKey: "weekly-test",
      });
      const planned = await planFollowups(pool);
      // "some" is due 23 hours after its last answer: 30 minutes ago. "enough"
      // reached a first result instead.
      assert.equal(planned.nudge, 3);
      const sent = new Map((await drain(pool)).map((m) => [m.to, m]));
      assert.equal(
        sent.get("none@example.com")!.subject,
        "Your first session is ready",
      );
      assert.equal(
        sent.get("some@example.com")!.subject,
        "Pick up where you left off",
      );
      assert.match(
        sent.get("some@example.com")!.text,
        /\n\nThe first session is eight answers\. It ends with a starting level and a workbook to print\./,
      );
      assert.equal(sent.size, 2);
      assert.equal(
        (await outbox(pool, "mailed")).find((r) => r.stage === "nudge")
          .stopped_reason,
        "recent-mail",
      );
      // One nudge only.
      assert.equal((await planFollowups(pool)).nudge, 0);
      const recorded = (
        await pool.query(
          "SELECT purpose,status FROM amp_acquisition_messages WHERE intent_key='nudge' AND user_id='none'",
        )
      ).rows;
      assert.deepEqual(recorded, [{ purpose: "followup", status: "sent" }]);
    }),
);

test(
  "the first-result note: at the 8th answer or a quiet session of 5, once, numbers only where they may go",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await signup(pool, "adult");
      await persona(pool, "adult", "myself");
      const own = await learner(pool, "adult", { adult: true });
      await signup(pool, "family");
      await persona(pool, "family", "parent");
      const child = await learner(pool, "family");
      await signup(pool, "short");
      await persona(pool, "short", "parent");
      const brief = await learner(pool, "short", { workbooksUsed: 5 });
      await planFollowups(pool);
      await drain(pool);
      // The welcomes went hours ago: one message at a time.
      await backdateSends(pool, "5 hours");

      // 7 answers: not yet. The 8th: the note.
      await answer(pool, own, 7);
      assert.equal((await planFollowups(pool)).firstResult, 0);
      await answer(pool, own, 1);
      await pool.query(
        `INSERT INTO amp_level_days(learner_id,day,frontier,policy_version) VALUES
         ($1,current_date,'{"overall":{"level":3.1},"strands":{"fractions":{"level":3.2},"geometry":{"level":4}}}','test')`,
        [own],
      );
      await pool.query(
        "INSERT INTO amp_active_days(learner_id,day,surface,active_ms) VALUES ($1,current_date,'practice',275000)",
        [own],
      );
      // A child's 5 answers, still going: not yet. Quiet for 30 minutes: due.
      await answer(pool, child, 5);
      await answer(pool, brief, 5, "31 minutes");
      assert.equal((await planFollowups(pool)).firstResult, 2);
      const sent = new Map((await drain(pool)).map((m) => [m.to, m]));
      const adult = sent.get("adult@example.com")!;
      assert.equal(adult.subject, "Your first AMP session");
      // 7 answers then 1: one in four of each batch missed.
      for (const line of [
        "First session done.",
        "- 8 answers, 7 right",
        "- 5 minutes",
        "- Fractions: Grade 3",
        "From 8 answers. It sharpens with practice.",
        `/learners/${own}/workbooks`,
      ])
        assert.ok(adult.text.includes(line), `${line}\n${adult.text}`);
      assert.doesNotMatch(adult.text, /Geometry/, "only the areas answered");
      // A child's note while no consent notice names the provider: no
      // numbers, no workbook link once the free workbooks are used.
      const shortNote = sent.get("short@example.com")!;
      assert.equal(shortNote.subject, "Your child’s first AMP session");
      assert.doesNotMatch(
        shortNote.text,
        /\d+ answers?|\d+ minutes?|Grade \d|workbook/,
      );

      // With the provider named in the notice, a child's numbers go.
      await pool.query(
        `INSERT INTO amp_consent_policy(singleton,generation,digest,notice_digest,policy,enabled,reviewed_until)
         VALUES (true,$1,'test','test','{"notice":{"processors":[{"name":"Resend"}]}}',true,'infinity')`,
        [randomUUID()],
      );
      await pool.query(
        "UPDATE amp_attempts SET created_at=created_at-interval '31 minutes' WHERE learner_id=$1",
        [child],
      );
      assert.equal((await planFollowups(pool)).firstResult, 1);
      const [childNote] = await drain(pool);
      assert.equal(childNote!.subject, "Your child’s first AMP session");
      assert.match(childNote!.text, /- 5 answers, 4 right/);
      // Once per account.
      await answer(pool, own, 10);
      await answer(pool, child, 10);
      assert.equal((await planFollowups(pool)).firstResult, 0);
      // A first result means no nudge, ever.
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET accepted_at=now()-interval '30 hours' WHERE stage='welcome'",
      );
      assert.equal((await planFollowups(pool)).nudge, 0);
    }),
);

test(
  "delivery is retry-safe and the record follows it; unsubscribe stops every stage; old rows retire",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await signup(pool, "retry");
      await persona(pool, "retry", "parent");
      await planFollowups(pool);
      const calls: { mail: FollowupMail; id: string }[] = [];
      // An ambiguous result: the same bytes and key next time; the record
      // stays "sending", which holds any hand send.
      await deliverParentFollowup(pool, config, async (mail, id) => {
        calls.push({ mail, id });
        return null;
      });
      assert.equal(
        (
          await pool.query(
            "SELECT status FROM amp_acquisition_messages WHERE user_id='retry'",
          )
        ).rows[0].status,
        "sending",
      );
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=now() WHERE user_id='retry'",
      );
      await deliverParentFollowup(pool, config, async (mail, id) => {
        calls.push({ mail, id });
        return { accepted: "re_receipt" };
      });
      assert.deepEqual(calls[0], calls[1]);
      assert.deepEqual(
        (
          await pool.query(
            "SELECT status,provider_message_id FROM amp_acquisition_messages WHERE user_id='retry'",
          )
        ).rows,
        [{ status: "sent", provider_message_id: "re_receipt" }],
      );
      // A stale worker cannot erase a newer worker's success.
      await signup(pool, "race");
      await persona(pool, "race", "parent");
      await planFollowups(pool);
      let finish!: () => void;
      let started!: () => void;
      const entered = new Promise<void>((r) => {
        started = r;
      });
      const firstSend = deliverParentFollowup(pool, config, async () => {
        started();
        await new Promise<void>((r) => {
          finish = r;
        });
        return null;
      });
      await entered;
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET lease_until=now()-interval '1 second' WHERE user_id='race'",
      );
      await deliverParentFollowup(pool, config, async () => ({
        accepted: "race-receipt",
      }));
      finish();
      await firstSend;
      assert.deepEqual(
        (
          await pool.query(
            "SELECT o.receipt,m.status FROM amp_parent_followup_outbox o JOIN amp_acquisition_messages m ON m.outbox_id=o.id WHERE o.user_id='race'",
          )
        ).rows,
        [{ receipt: "race-receipt", status: "sent" }],
      );
      // A provider refusal: never sent, and the record says so.
      await signup(pool, "refused");
      await persona(pool, "refused", "parent");
      await planFollowups(pool);
      await deliverParentFollowup(pool, config, async () => ({
        stopped: "provider-422",
      }));
      assert.equal(
        (
          await pool.query(
            "SELECT status FROM amp_acquisition_messages WHERE user_id='refused'",
          )
        ).rows[0].status,
        "cancelled",
      );
      // Unsubscribe stops what is queued, whatever its stage.
      await signup(pool, "stop");
      await persona(pool, "stop", "myself");
      const own = await learner(pool, "stop", { adult: true });
      await planFollowups(pool);
      await answer(pool, own, 8);
      await pool.query(
        "INSERT INTO amp_parent_followup_outbox(id,user_id,stage,template_version,available_at,send_by,learner_id) VALUES ($1,'stop','first_result','first-result-v3',now(),now()+interval '1 day',$2)",
        [randomUUID(), own],
      );
      const token = (
        await pool.query(
          "SELECT unsubscribe_token FROM amp_parent_followups WHERE user_id='stop'",
        )
      ).rows[0].unsubscribe_token;
      await unsubscribe(pool, token);
      assert.deepEqual(
        (await outbox(pool, "stop")).map((r) => r.stopped_reason),
        ["unsubscribed", "unsubscribed"],
      );
      // A row queued by the retired sequence never sends.
      await pool.query(
        "INSERT INTO amp_parent_followup_outbox(id,user_id,stage) VALUES ($1,'retry','reminder')",
        [randomUUID()],
      );
      assert.deepEqual(await drain(pool), []);
      assert.equal(
        (await outbox(pool, "retry")).find((r) => r.stage === "reminder")
          .stopped_reason,
        "retired",
      );
    }),
);

test(
  "a 401 or 403 is our setup, not a refusal: the row waits, the run ends loudly; 400, 409 and 422 stop the row",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      for (const id of ["one", "two", "three"]) {
        await signup(pool, id);
        await persona(pool, id, "parent");
      }
      await planFollowups(pool);
      const keyed = { ...config, apiKey: "re_synthetic_never_logged" };
      const answers: number[] = [];
      let calls = 0;
      const realFetch = globalThis.fetch;
      globalThis.fetch = async () => {
        calls++;
        return new Response("{}", { status: answers.shift()! });
      };
      const messages = async () =>
        Object.fromEntries(
          (
            await pool.query(
              "SELECT status,count(*)::int n FROM amp_acquisition_messages GROUP BY status",
            )
          ).rows.map((r) => [r.status, r.n]),
        );
      try {
        for (const status of [401, 403]) {
          answers.push(status);
          calls = 0;
          const logged: string[] = [];
          const run = await deliverDue(pool, keyed, resendTransport(keyed), {
            log: (line: string) => logged.push(line),
          });
          assert.equal(calls, 1, `the run ends at the first ${status}`);
          assert.deepEqual(run, {
            processed: 1,
            sent: 0,
            unclear: 1,
            stopped: {},
            deferred: {},
            halted: status,
          });
          assert.equal(logged.length, 1);
          assert.match(logged[0]!, new RegExp(`"status":${status}`));
          assert.doesNotMatch(logged[0]!, /re_synthetic_never_logged/);
        }
        // Neither row stopped; their messages wait, uncancelled, for a retry.
        assert.deepEqual(
          (
            await pool.query(
              "SELECT count(*)::int n FROM amp_parent_followup_outbox WHERE stopped_at IS NOT NULL",
            )
          ).rows[0].n,
          0,
        );
        assert.deepEqual(await messages(), { sending: 2 });

        // A real refusal still stops the row, and the run counts each reason.
        await pool.query(
          "UPDATE amp_parent_followup_outbox SET available_at=now()",
        );
        answers.push(400, 409, 422);
        const run = await deliverDue(pool, keyed, resendTransport(keyed), {
          log: () => assert.fail("a refusal is not a setup fault"),
        });
        assert.deepEqual(run, {
          processed: 3,
          sent: 0,
          unclear: 0,
          stopped: { "provider-400": 1, "provider-409": 1, "provider-422": 1 },
          deferred: {},
          halted: null,
        });
        assert.deepEqual(await messages(), { cancelled: 3 });
      } finally {
        globalThis.fetch = realFetch;
      }
    }),
);

test(
  "a version change moves never-dispatched first-result, come-back and study-welcome rows forward, and no other row",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const queue = async (
        id: string,
        stage: string,
        version: string,
        state = "attempts=0",
      ) => {
        await signup(pool, id);
        await persona(pool, id, "parent");
        await pool.query(
          "INSERT INTO amp_parent_followup_outbox(id,user_id,stage,template_version,available_at,send_by,moment_at) VALUES ($1,$2,$3,$4,now(),now()+interval '1 day',now())",
          [randomUUID(), id, stage, version],
        );
        await pool.query(
          `UPDATE amp_parent_followup_outbox SET ${state} WHERE user_id=$1`,
          [id],
        );
      };
      await queue("first", "first_result", "first-result-v2");
      await queue("quiet", "come_back", "come-back-v1");
      await queue(
        "stopped",
        "first_result",
        "first-result-v2",
        "stopped_at=now(),stopped_reason='retired'",
      );
      await queue("accepted", "come_back", "come-back-v1", "accepted_at=now()");
      await queue(
        "leased",
        "first_result",
        "first-result-v2",
        `attempts=1,payload='{}'`,
      );
      await queue("welcome", "welcome", "welcome-v2");
      await queue("study", "welcome", "welcome-study-v1");
      await queue(
        "study-leased",
        "welcome",
        "welcome-study-v1",
        `attempts=1,payload='{}'`,
      );
      await queue(
        "study-stopped",
        "welcome",
        "welcome-study-v1",
        "stopped_at=now(),stopped_reason='not-in-study'",
      );
      await queue("next", "nudge", "next-day-v1");
      // The seeded rows carry a moment; the welcomes planDue queues do not.
      const versions = async () =>
        Object.fromEntries(
          (
            await pool.query(
              "SELECT user_id,template_version FROM amp_parent_followup_outbox WHERE user_id=ANY($1::text[]) AND moment_at IS NOT NULL",
              [
                [
                  "first",
                  "quiet",
                  "stopped",
                  "accepted",
                  "leased",
                  "welcome",
                  "study",
                  "study-leased",
                  "study-stopped",
                  "next",
                ],
              ],
            )
          ).rows.map((row) => [row.user_id, row.template_version]),
        );
      await planDue(pool);
      assert.deepEqual(await versions(), {
        first: "first-result-v3",
        quiet: "come-back-v2",
        stopped: "first-result-v2",
        accepted: "come-back-v1",
        leased: "first-result-v2",
        welcome: "welcome-v2",
        study: "welcome-study-v2",
        "study-leased": "welcome-study-v1",
        "study-stopped": "welcome-study-v1",
        next: "next-day-v1",
      });
      // Only the moved first result is left to deliver: it sends under v3.
      await pool.query(
        "DELETE FROM amp_parent_followup_outbox WHERE user_id<>'first' OR stage<>'first_result'",
      );
      const child = await learner(pool, "first");
      await answer(pool, child, 8);
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET learner_id=$1 WHERE user_id='first'",
        [child],
      );
      assert.equal((await drain(pool)).length, 1);
      assert.deepEqual(await outbox(pool, "first"), [
        {
          stage: "first_result",
          stopped_reason: null,
          sent: true,
          template_version: "first-result-v3",
        },
      ]);
    }),
);
