/**
 * One message at a time (docs/parent-signup.md): the wait a message due now
 * gets from the last mail to its person, and the order of two automatic
 * messages due at once.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  MAIL_GAP_HOURS,
  MAIL_RECHECK_MINUTES,
  STAGE_ORDER,
  lastMail,
  mailLockKey,
  mailWait,
  stagesBefore,
} from "../src/parent-followup/ledger.js";

const now = new Date("2026-12-06T12:00:00Z");
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
const wait = (
  lastAt: Date | null,
  { inFlight = false, earlierDue = false } = {},
) => mailWait({ lastAt, inFlight, earlierDue, now });

test("the window is four hours", () => {
  assert.equal(MAIL_GAP_HOURS, 4);
});

test("nothing sent in the window: the message goes", () => {
  assert.equal(wait(null), null);
  assert.equal(wait(ago(4 * 60)), null, "exactly four hours ago");
  assert.equal(wait(ago(9 * 60)), null);
});

test("a message sent inside the window holds the next until four hours after it", () => {
  assert.deepEqual(wait(ago(5)), {
    reason: "recent-message",
    until: new Date(ago(5).getTime() + 4 * 3600_000),
  });
  assert.deepEqual(wait(ago(239)), {
    reason: "recent-message",
    until: new Date(now.getTime() + 60_000),
  });
});

test("a message still in flight holds the next, which asks again soon", () => {
  const soon = new Date(now.getTime() + MAIL_RECHECK_MINUTES * 60_000);
  assert.deepEqual(wait(ago(600), { inFlight: true }), {
    reason: "message-in-flight",
    until: soon,
  });
  // In flight wins over a sent one: it may still be refused.
  assert.deepEqual(wait(ago(5), { inFlight: true }), {
    reason: "message-in-flight",
    until: soon,
  });
});

test("an earlier stage due at the same moment goes first", () => {
  assert.deepEqual(wait(null, { earlierDue: true }), {
    reason: "earlier-stage-due",
    until: new Date(now.getTime() + MAIL_RECHECK_MINUTES * 60_000),
  });
  // A recent message is the longer wait.
  assert.equal(wait(ago(5), { earlierDue: true })!.reason, "recent-message");
});

test("welcome before first result before the free start's end before progress before nudge, then the reminders", () => {
  // The reminders (#2757) follow the nudge, so no live stage waits for one
  // (ledger.ts STAGE_ORDER).
  assert.deepEqual(STAGE_ORDER, [
    "welcome",
    "first_result",
    "trial_end",
    "progress",
    "nudge",
    "after_trial",
    "come_back",
    "quiet_workbook",
  ]);
  assert.deepEqual(stagesBefore("welcome"), []);
  assert.deepEqual(stagesBefore("first_result"), ["welcome"]);
  assert.deepEqual(stagesBefore("progress"), [
    "welcome",
    "first_result",
    "trial_end",
  ]);
  assert.deepEqual(stagesBefore("nudge"), [
    "welcome",
    "first_result",
    "trial_end",
    "progress",
  ]);
  assert.deepEqual(
    stagesBefore("reminder"),
    [],
    "a retired stage waits for none",
  );
});

test("one lock per address, whatever its case, shared with the pipeline", () => {
  assert.equal(
    mailLockKey("Parent@Example.com"),
    "outreach:parent@example.com",
  );
});

test("the lookup reads sent and unresolved records by account and by address, never cancelled ones", () => {
  const sql = lastMail("o.user_id", "p.email", { exceptOutbox: "o.id" });
  assert.match(sql, /m\.user_id=o\.user_id OR m\.recipient=lower\(p\.email\)/);
  assert.match(sql, /m\.status='sending' OR \(m\.status='sent'/);
  assert.doesNotMatch(sql, /cancelled|draft|approved/);
  assert.match(sql, /m\.outbox_id IS NULL OR m\.outbox_id<>o\.id/);
  assert.match(sql, /o\.accepted_at>now\(\)-interval '4 hours'/);
  assert.match(sql, /lower\(o\.payload->>'to'\)=lower\(p\.email\)/);
});

test("with no send to leave out, the lookup leaves none out", () => {
  // A comparison with NULL would drop every hand record.
  assert.doesNotMatch(lastMail("$1", "$2"), /<>|DISTINCT FROM/);
});
