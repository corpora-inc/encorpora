/**
 * One message at a time (docs/parent-signup.md): a person gets at most one
 * message from us in any 4 hours, whatever sent it. A message due inside the
 * window waits, then sends by its own rules; it is never sent early and never
 * doubled, by a hand send in between or by two runs at once.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { runPipelineCommand } from "../src/acquisition/pipeline.js";
import { planFollowups } from "../src/parent-followup/planner.js";
import {
  deliverDue,
  deliverParentFollowup,
  type Transport,
} from "../src/parent-followup/worker.js";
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

const HOURS_4 = 4 * 3600_000;
const founder = "founder@example.com";

/** A hand send recorded after the fact, `ago` milliseconds ago. */
const handSent = (
  pool: Pool,
  email: string,
  {
    intentKey,
    purpose,
    ago,
  }: { intentKey: string; purpose: string; ago: number },
) =>
  runPipelineCommand(pool, {
    action: "import-sent",
    email,
    eventKey: randomUUID(),
    sender: founder,
    recipient: email,
    subject: "From the founder",
    sentAt: new Date(Date.now() - ago).toISOString(),
    messageId: randomUUID(),
    threadId: randomUUID(),
    purpose,
    intentKey,
  });
/** A hand send reserved before it leaves, as the hand tools do. */
const reserveCommand = (email: string, intentKey = "weekly-test") => ({
  action: "reserve-send",
  email,
  eventKey: randomUUID(),
  purpose: "followup",
  intentKey,
  sender: founder,
  recipient: email,
  subject: "AMP Weekly",
  body: "This week in AMP.",
  reference: "founder read the preview and said go, test",
});
const reserve = async (pool: Pool, email: string, intentKey?: string) =>
  (await runPipelineCommand(pool, reserveCommand(email, intentKey))).result as {
    id: string;
    claimId: string;
    status: string;
  };
const row = async (pool: Pool, user: string, stage: string) =>
  (
    await pool.query(
      "SELECT available_at,stopped_reason,accepted_at FROM amp_parent_followup_outbox WHERE user_id=$1 AND stage=$2",
      [user, stage],
    )
  ).rows[0];
const sentAt = async (pool: Pool, user: string, intentKey: string) =>
  (
    await pool.query(
      "SELECT sent_at FROM amp_acquisition_messages WHERE user_id=$1 AND intent_key=$2",
      [user, intentKey],
    )
  ).rows[0].sent_at as Date;
/** The clock reaches a waiting row. */
const due = (pool: Pool, user: string) =>
  pool.query(
    "UPDATE amp_parent_followup_outbox SET available_at=now() WHERE user_id=$1 AND accepted_at IS NULL AND stopped_at IS NULL",
    [user],
  );
const never: Transport = async () => assert.fail("sent inside the window");

test(
  "a hand welcome minutes ago holds an automatic first result, which sends when the window has passed",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await signup(pool, "parent");
      await persona(pool, "parent", "myself");
      const own = await learner(pool, "parent", { adult: true });
      await handSent(pool, "parent@example.com", {
        intentKey: "welcome",
        purpose: "welcome",
        ago: 5 * 60_000,
      });
      await answer(pool, own, 8);
      assert.deepEqual(await planFollowups(pool), {
        welcome: 0,
        nudge: 0,
        firstResult: 1,
        progress: 0,
        trialEnd: 0,
      });
      const hand = await sentAt(pool, "parent", "welcome");
      // Queued for when the window has passed, never stopped.
      let note = await row(pool, "parent", "first_result");
      assert.equal(note.stopped_reason, null);
      assert.equal(note.available_at.getTime(), hand.getTime() + HOURS_4);
      assert.deepEqual(await drain(pool), []);
      // The worker holds the rule itself, whatever the queue says.
      await due(pool, "parent");
      assert.deepEqual(await deliverParentFollowup(pool, config, never), {
        deferred: "recent-message",
      });
      note = await row(pool, "parent", "first_result");
      assert.equal(note.stopped_reason, null);
      assert.equal(note.accepted_at, null);
      assert.equal(note.available_at.getTime(), hand.getTime() + HOURS_4);
      // Four hours on, it goes by its own rules.
      await backdateSends(pool, "4 hours 1 minute");
      await due(pool, "parent");
      const sent = await drain(pool);
      assert.deepEqual(
        sent.map((m) => m.subject),
        ["Your first AMP session"],
      );
    }),
);

test(
  "a welcome and a first result due in one run: the welcome now, the note after the window",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await signup(pool, "both");
      const own = await learner(pool, "both", { adult: true });
      await answer(pool, own, 8);
      await persona(pool, "both", "myself");
      assert.deepEqual(await planFollowups(pool), {
        welcome: 1,
        nudge: 0,
        firstResult: 1,
        progress: 0,
        trialEnd: 0,
      });
      // The note's moment came first, so the run claims it first.
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=now()-interval '1 minute' WHERE stage='first_result'",
      );
      const subjects: string[] = [];
      const run = await deliverDue(pool, config, async (mail) => {
        subjects.push(mail.subject);
        return { accepted: `re_${randomUUID()}` };
      });
      assert.deepEqual(subjects, ["Your next step is waiting"]);
      assert.equal(run.sent, 1);
      assert.deepEqual(run.deferred, { "earlier-stage-due": 1 });
      assert.equal(
        (await row(pool, "both", "first_result")).stopped_reason,
        null,
      );
      // Asked again, it waits for the window after the welcome.
      await due(pool, "both");
      assert.deepEqual(await deliverParentFollowup(pool, config, never), {
        deferred: "recent-message",
      });
      const welcome = await sentAt(pool, "both", "welcome");
      assert.equal(
        (await row(pool, "both", "first_result")).available_at.getTime(),
        welcome.getTime() + HOURS_4,
      );
      await backdateSends(pool, "4 hours 1 minute");
      await due(pool, "both");
      assert.deepEqual(
        (await drain(pool)).map((m) => m.subject),
        ["Your first AMP session"],
      );
    }),
);

test(
  "a nudge due inside the window waits, then sends before its deadline or stops at it; after the weekly it stops",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      for (const id of ["soon", "late", "weekly"]) {
        await signup(pool, id);
        await persona(pool, id, "myself");
        await learner(pool, id, { adult: true });
      }
      await planFollowups(pool);
      assert.equal((await drain(pool)).length, 3);
      // The welcomes went 23 hours 30 minutes ago: each nudge came due 30
      // minutes ago and may go for 2 hours 30 minutes more.
      await backdateSends(pool, "23 hours 30 minutes");
      // A hand reply 3 hours 30 minutes ago, one an hour ago, the weekly an
      // hour ago.
      await handSent(pool, "soon@example.com", {
        intentKey: "reply-soon",
        purpose: "reply",
        ago: 3.5 * 3600_000,
      });
      await handSent(pool, "late@example.com", {
        intentKey: "reply-late",
        purpose: "reply",
        ago: 3600_000,
      });
      await handSent(pool, "weekly@example.com", {
        intentKey: "weekly-test",
        purpose: "followup",
        ago: 3600_000,
      });
      assert.equal((await planFollowups(pool)).nudge, 3);
      assert.deepEqual(await drain(pool), [], "every nudge waits");
      for (const id of ["soon", "late"]) {
        await due(pool, id);
        assert.deepEqual(await deliverParentFollowup(pool, config, never), {
          deferred: "recent-message",
        });
      }
      // The weekly is a follow-up: the nudge's own 3-day rule stops it.
      await due(pool, "weekly");
      assert.deepEqual(await deliverParentFollowup(pool, config, never), {
        stopped: "recent-mail",
      });
      // 31 minutes on: the window after "soon"'s reply has passed and its
      // nudge goes.
      await backdateSends(pool, "31 minutes", "soon");
      await due(pool, "soon");
      assert.deepEqual(
        (await drain(pool)).map((m) => m.to),
        ["soon@example.com"],
      );
      // 3 hours on: "late"'s window passes after its nudge's deadline, so it
      // stops there, unsent.
      await backdateSends(pool, "3 hours", "late");
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET send_by=send_by-interval '3 hours' WHERE user_id='late' AND stage='nudge'",
      );
      await due(pool, "late");
      assert.deepEqual(await drain(pool), []);
      assert.equal(
        (await row(pool, "late", "nudge")).stopped_reason,
        "window-ended",
      );
    }),
);

test(
  "a hand send reserved but not yet confirmed holds automatic mail, and a reservation is refused inside the window",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await signup(pool, "reader");
      await persona(pool, "reader", "parent");
      const held = await reserve(pool, "reader@example.com");
      assert.equal(held.status, "sending");
      await planFollowups(pool);
      await due(pool, "reader");
      assert.deepEqual(await deliverParentFollowup(pool, config, never), {
        deferred: "message-in-flight",
      });
      const waiting = await row(pool, "reader", "welcome");
      assert.equal(waiting.stopped_reason, null);
      assert.ok(waiting.available_at.getTime() > Date.now());
      // Confirmed: the welcome waits for the window after it.
      await runPipelineCommand(pool, {
        action: "confirm-sent",
        email: "reader@example.com",
        eventKey: randomUUID(),
        id: held.id,
        claimId: held.claimId,
        sender: founder,
        recipient: "reader@example.com",
        subject: "AMP Weekly",
        sentAt: new Date().toISOString(),
        messageId: "gmail-weekly",
        threadId: "gmail-weekly",
      });
      await due(pool, "reader");
      assert.deepEqual(await deliverParentFollowup(pool, config, never), {
        deferred: "recent-message",
      });
      assert.equal(
        (await row(pool, "reader", "welcome")).available_at.getTime(),
        (await sentAt(pool, "reader", "weekly-test")).getTime() + HOURS_4,
      );

      // A hand reservation is refused while an automatic send is in flight,
      // and after one went.
      await signup(pool, "auto");
      await persona(pool, "auto", "parent");
      await planFollowups(pool);
      await deliverParentFollowup(pool, config, async () => null);
      await assert.rejects(
        reserve(pool, "auto@example.com"),
        /^Error: Held: another message to this person is unresolved/,
      );
      await due(pool, "auto");
      await drain(pool);
      await assert.rejects(
        reserve(pool, "auto@example.com"),
        /^Error: Held: a message reached this person within 4 hours/,
      );
      // So is a second hand send, reserved or claimed from a reviewed draft.
      await assert.rejects(
        reserve(pool, "reader@example.com", "weekly-other"),
        /Held: a message reached this person/,
      );
      const command = (action: object) =>
        runPipelineCommand(pool, {
          email: "reader@example.com",
          eventKey: randomUUID(),
          ...action,
        });
      const draft = (
        await command({
          action: "save-draft",
          purpose: "followup",
          intentKey: "followup-reader",
          sender: founder,
          recipient: "reader@example.com",
          subject: "A question",
          body: "How is it going?",
          draftId: "draft-reader",
        })
      ).result as { id: string; content_hash: string };
      await command({
        action: "approve",
        id: draft.id,
        contentHash: draft.content_hash,
        reference: "founder approved the draft, test",
      });
      await command({
        action: "record-event",
        kind: "mailbox_checked",
        occurredAt: new Date().toISOString(),
        mailbox: founder,
        complete: true,
      });
      await assert.rejects(
        command({
          action: "claim",
          id: draft.id,
          contentHash: draft.content_hash,
        }),
        /Held: a message reached this person/,
      );
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int n FROM amp_acquisition_messages WHERE intent_key='weekly-other'",
          )
        ).rows[0].n,
        0,
      );
    }),
);

test("released and refused sends never hold anyone", options, () =>
  withSchema(async (pool) => {
    await approveAll(pool);
    // The provider refused a hand send: the reservation is given back,
    // reserved again under the same intent, and given back again.
    await signup(pool, "released");
    await persona(pool, "released", "parent");
    const command = reserveCommand("released@example.com");
    const first = (await runPipelineCommand(pool, command)).result as {
      id: string;
      claimId: string;
    };
    const release = (claimId: string) =>
      runPipelineCommand(pool, {
        action: "release-send",
        email: "released@example.com",
        eventKey: randomUUID(),
        id: first.id,
        claimId,
        reason: "gmail-400",
      });
    await release(first.claimId);
    // Replaying the reservation never hands its claim out again.
    assert.deepEqual((await runPipelineCommand(pool, command)).result, {
      id: first.id,
      status: "cancelled",
    });
    const again = await reserve(pool, "released@example.com");
    assert.equal(again.id, first.id);
    await assert.rejects(release(first.claimId), /Only a held hand/);
    await release(again.claimId);
    // The automatic welcome goes at once.
    assert.equal((await planFollowups(pool)).welcome, 1);
    assert.deepEqual(
      (await drain(pool)).map((m) => m.to),
      ["released@example.com"],
    );

    // The provider refused an automatic welcome: a hand send may go.
    await signup(pool, "refused");
    await persona(pool, "refused", "parent");
    await planFollowups(pool);
    assert.deepEqual(
      await deliverParentFollowup(pool, config, async () => ({
        stopped: "provider-422",
      })),
      { stopped: "provider-422" },
    );
    assert.equal(
      (await reserve(pool, "refused@example.com")).status,
      "sending",
    );
  }),
);

test(
  "two runs at once never send two: one account's two stages, or two accounts at one address",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      // One address, two accounts (it differs only in case).
      await signup(pool, "upper", { email: "Shared@example.com" });
      await signup(pool, "lower", { email: "shared@example.com" });
      await persona(pool, "upper", "parent");
      await persona(pool, "lower", "parent");
      // One account with a welcome and a first result due.
      await signup(pool, "solo");
      const own = await learner(pool, "solo", { adult: true });
      await answer(pool, own, 8);
      await persona(pool, "solo", "myself");
      assert.deepEqual(await planFollowups(pool), {
        welcome: 3,
        nudge: 0,
        firstResult: 1,
        progress: 0,
        trialEnd: 0,
      });
      const to: string[] = [];
      const slow: Transport = async (mail) => {
        to.push(mail.to.toLowerCase());
        await new Promise((r) => setTimeout(r, 150));
        return { accepted: `re_${randomUUID()}` };
      };
      const results = await Promise.all(
        Array.from({ length: 4 }, () =>
          deliverParentFollowup(pool, config, slow),
        ),
      );
      assert.deepEqual(to.sort(), ["shared@example.com", "solo@example.com"]);
      assert.equal(results.filter((r) => r && "sent" in r).length, 2);
      assert.equal(results.filter((r) => r && "deferred" in r).length, 2);
      // Later runs hold them for the window too.
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=now() WHERE accepted_at IS NULL",
      );
      assert.deepEqual(await drain(pool), []);
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int n FROM amp_parent_followup_outbox WHERE stopped_at IS NOT NULL",
          )
        ).rows[0].n,
        0,
      );
    }),
);
