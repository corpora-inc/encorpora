import type { AutomaticStage } from "./contracts.js";

/*
 * One message at a time (docs/parent-signup.md, "One message at a time").
 * A person gets at most one message from us in any `MAIL_GAP_HOURS`, whatever
 * sent it: the automatic welcome, nudge, first-result note, progress note
 * and free-start-finished note, a hand welcome, the weekly, a hand reply. A
 * message that comes due inside the window waits; it is never sent early and
 * never doubled.
 *
 * The ledger is `amp_acquisition_messages`: every automatic send is a row
 * there from its lease (`sending`, then `sent` or `cancelled`), and every hand
 * send is a row from its reservation (`reserve-send`) or its import
 * (`import-sent`). Four automatic welcomes from before that record existed
 * live only in the outbox, so its `accepted_at` is read too.
 */

/** The window: one message per person in any this many hours. */
export const MAIL_GAP_HOURS = 4;
export const MAIL_GAP = `interval '${MAIL_GAP_HOURS} hours'`;
/** How soon a message held back by one still in flight, or by an earlier
 * stage due at the same moment, asks again. */
export const MAIL_RECHECK_MINUTES = 10;

/** When two automatic messages for one person are due at once, the first in
 * this order goes and the others wait. A finished free start goes before
 * the progress note, which it then stops (worker.ts `stopReason`). The
 * milestones go before the reminders, and the reminders after the nudge, so
 * no live stage ever waits for one. */
export const STAGE_ORDER: readonly AutomaticStage[] = [
  "welcome",
  "first_result",
  "trial_end",
  "progress",
  "nudge",
  "after_trial",
  "come_back",
  "quiet_workbook",
];

/** The reminders' cap: a reminder (contracts.ts `REMINDER_STAGES`) stops
 * `mail-cap` when the person already had this many messages from us in the
 * last `MAIL_CAP_DAYS` days, whatever sent them. The milestone notes and the
 * welcome are not held by it. */
export const MAIL_CAP = 5;
export const MAIL_CAP_DAYS = 14;
/** The stages that go before `stage` when both are due. */
export const stagesBefore = (stage: string): AutomaticStage[] => {
  const at = STAGE_ORDER.indexOf(stage as AutomaticStage);
  return at < 0 ? [] : STAGE_ORDER.slice(0, at);
};

/** The advisory lock every sender takes, under its own transaction, before it
 * reads the ledger and records a send to this address: the worker's claim and
 * the pipeline's commands (`outreach:<address>`), so two senders cannot both
 * read "nothing recent" and both send. */
export const mailLockKey = (address: string) =>
  `outreach:${address.toLowerCase()}`;

/**
 * The last mail to a person: an account and the address the mail goes to
 * (SQL expressions). One row: `last_at`, the latest message sent in the
 * window or still unresolved, and `in_flight`, whether one is unresolved (an
 * automatic send leased but not yet answered, a hand send reserved but not
 * yet confirmed): it may go out at any moment, so it holds the person like a
 * sent one. Cancelled, draft and approved records never count.
 *
 * Keyed by both: every message the account had, at any address, and every
 * message to this address, from any account. `exceptOutbox` names the send
 * asking (an outbox row's id), `exceptMessage` a ledger row's id, so a retry
 * never holds itself; both must be non-null when given. Used after JOIN
 * LATERAL, so a source guard can read the query around it.
 */
export const lastMail = (
  user: string,
  address: string,
  {
    exceptOutbox,
    exceptMessage,
    recent,
  }: {
    exceptOutbox?: string;
    exceptMessage?: string;
    /** Also `recent`: the messages sent to the person in the last
     * `MAIL_CAP_DAYS` days, for the reminders' cap. */
    recent?: boolean;
  } = {},
) => `(SELECT max(t.at) AS last_at,COALESCE(bool_or(t.open),false) AS in_flight${recent ? `,${sentRecently(user, address)} AS recent` : ""} FROM (
    SELECT CASE WHEN m.status='sent' THEN m.sent_at ELSE m.claimed_at END AS at,m.status='sending' AS open
    FROM amp_acquisition_messages m
    WHERE (m.user_id=${user} OR m.recipient=lower(${address}))
      AND (m.status='sending' OR (m.status='sent' AND m.sent_at>now()-${MAIL_GAP}))
      ${exceptOutbox ? `AND (m.outbox_id IS NULL OR m.outbox_id<>${exceptOutbox})` : ""}
      ${exceptMessage ? `AND m.id<>${exceptMessage}` : ""}
    UNION ALL
    SELECT o.accepted_at,false FROM amp_parent_followup_outbox o
    WHERE (o.user_id=${user} OR lower(o.payload->>'to')=lower(${address}))
      AND o.accepted_at>now()-${MAIL_GAP}
      ${exceptOutbox ? `AND o.id<>${exceptOutbox}` : ""}
  ) t)`;

/** How many messages the person was sent in the last `MAIL_CAP_DAYS` days:
 * every sent record in the ledger, by account or address, and an automatic
 * send the ledger never recorded (the four early welcomes), counted once. */
const sentRecently = (user: string, address: string) => `(SELECT
    (SELECT count(*) FROM amp_acquisition_messages m
      WHERE (m.user_id=${user} OR m.recipient=lower(${address}))
        AND m.status='sent' AND m.sent_at>now()-interval '${MAIL_CAP_DAYS} days')
    +(SELECT count(*) FROM amp_parent_followup_outbox o
      WHERE (o.user_id=${user} OR lower(o.payload->>'to')=lower(${address}))
        AND o.accepted_at>now()-interval '${MAIL_CAP_DAYS} days'
        AND NOT EXISTS(SELECT 1 FROM amp_acquisition_messages r WHERE r.outbox_id=o.id)))::int`;

export type MailWait = {
  reason: "message-in-flight" | "recent-message" | "earlier-stage-due";
  until: Date;
};

/** Whether a message due now waits, why, and until when. A message still in
 * flight is asked about again soon: it may yet be refused. A sent one holds
 * the person until the window after it has passed. */
export function mailWait({
  lastAt,
  inFlight,
  earlierDue,
  now,
}: {
  lastAt: Date | null;
  inFlight: boolean;
  earlierDue: boolean;
  now: Date;
}): MailWait | null {
  const soon = new Date(now.getTime() + MAIL_RECHECK_MINUTES * 60_000);
  if (inFlight) return { reason: "message-in-flight", until: soon };
  if (lastAt) {
    const until = new Date(lastAt.getTime() + MAIL_GAP_HOURS * 3600_000);
    if (until > now) return { reason: "recent-message", until };
  }
  if (earlierDue) return { reason: "earlier-stage-due", until: soon };
  return null;
}
