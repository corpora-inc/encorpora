import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import type { MailConfig } from "./mail.js";

/*
 * Bounces and complaints, read back from the provider (docs/parent-signup.md,
 * "Bounces and complaints"). Runs in the follow-up job after delivery, never
 * in a request: a few lookups of recently accepted automatic mail by the id
 * the provider gave on acceptance (Resend `GET /emails/{id}`, its
 * `last_event`). A hard bounce or a complaint stops the account's automatic
 * mail and suppresses its acquisition contact; a complaint is also an
 * unsubscribe. Delivered is recorded but asked again at a slow pace, because a
 * complaint only ever follows delivery. A message is asked about for
 * `READBACK_WINDOW_HOURS` at most.
 */

/** What the provider says became of one accepted message. */
export type DeliveryStatus = "delivered" | "bounced" | "complained" | "failed";

export type LookupAnswer =
  | { lastEvent: unknown }
  | { status: number }
  | { failure: "timeout" | "network" | "unreadable" };
export type Lookup = (providerId: string) => Promise<LookupAnswer>;

/** Lookups per run: one minute's job stays short and far under the
 * provider's 10 requests a second. */
export const READBACK_LIMIT = 10;
/** After this a message is not asked about again. */
export const READBACK_WINDOW_HOURS = 72;
/** And never more than this many times, whatever the answers. */
export const READBACK_MAX_CHECKS = 24;

/**
 * The provider's last event as our status, or null while it means nothing
 * yet (sent, queued, scheduled, delivery_delayed, anything new). Resend:
 * `bounced` is a permanent rejection (a temporary one is `delivery_delayed`,
 * retried for up to 14 hours before it becomes `bounced`); `suppressed` means
 * the address is on its suppression list for past hard bounces or
 * complaints, so it is a hard bounce for us; `opened` and `clicked` follow
 * delivery. `failed` and `canceled` end the message without the recipient's
 * doing: recorded, no action on the account.
 */
export function deliveryStatus(lastEvent: unknown): DeliveryStatus | null {
  switch (lastEvent) {
    case "delivered":
    case "opened":
    case "clicked":
      return "delivered";
    case "bounced":
    case "suppressed":
      return "bounced";
    case "complained":
      return "complained";
    case "failed":
    case "canceled":
      return "failed";
    default:
      return null;
  }
}

/** Minutes until the next lookup, after `checks` lookups: 5, 10, 20 … up to
 * 6 hours while nothing is known, 6 hours once delivered. */
export function nextCheckMinutes(
  checks: number,
  status: DeliveryStatus | null,
): number {
  if (status === "delivered") return 360;
  return Math.min(5 * 2 ** Math.max(0, checks - 1), 360);
}

/** Why a lookup gave no answer, as the run counts it. */
function failureReason(answer: LookupAnswer): string {
  if ("failure" in answer) return answer.failure;
  if (!("status" in answer)) return "unreadable";
  if (answer.status === 404) return "not-found";
  if (answer.status === 429) return "rate-limited";
  return answer.status >= 500 ? "provider-error" : `provider-${answer.status}`;
}

/** Claims the most overdue message for one lookup. The lease (2 minutes)
 * keeps a second runner off it; the answer sets the real next time. */
const CLAIM = `UPDATE amp_parent_followup_outbox SET delivery_check_at=now()+interval '2 minutes'
  WHERE id=(SELECT id FROM amp_parent_followup_outbox
    WHERE receipt IS NOT NULL AND accepted_at>now()-make_interval(hours=>$1)
      AND (delivery_status IS NULL OR delivery_status='delivered')
      AND delivery_checks<$2
      AND COALESCE(delivery_check_at,accepted_at+interval '5 minutes')<=now()
    ORDER BY COALESCE(delivery_check_at,accepted_at+interval '5 minutes'),id
    LIMIT 1 FOR UPDATE SKIP LOCKED)
  RETURNING id,user_id,receipt,delivery_checks,delivery_status`;

type Claimed = {
  id: string;
  user_id: string;
  receipt: string;
  delivery_checks: number;
  delivery_status: DeliveryStatus | null;
};

/** No final answer: count the lookup, keep any status, ask again later. */
async function recordAnswer(
  pool: Pool,
  row: Claimed,
  status: DeliveryStatus | null,
) {
  const known = status ?? row.delivery_status;
  await pool.query(
    `UPDATE amp_parent_followup_outbox SET delivery_checks=delivery_checks+1,
       delivery_status=COALESCE($2::text,delivery_status),
       delivery_status_at=CASE WHEN $2::text IS NULL OR delivery_status IS NOT DISTINCT FROM $2::text
         THEN delivery_status_at ELSE now() END,
       delivery_check_at=now()+make_interval(mins=>$3)
     WHERE id=$1 AND (delivery_status IS NULL OR delivery_status='delivered')`,
    [row.id, status, nextCheckMinutes(row.delivery_checks + 1, known)],
  );
}

/** A hard bounce or a complaint: final for the message, and the account
 * gets no more mail. Every automatic row not yet sent stops (a row in flight
 * is stopped by the worker's own recheck), the acquisition contact is
 * suppressed as the pipeline's `bounce` or `optout` would, and a complaint
 * unsubscribes. */
async function recordUndeliverable(
  pool: Pool,
  row: Claimed,
  status: "bounced" | "complained",
  lastEvent: string,
) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const marked = await db.query(
      `UPDATE amp_parent_followup_outbox SET delivery_checks=delivery_checks+1,delivery_status=$2,
         delivery_status_at=now(),delivery_check_at=NULL
       WHERE id=$1 AND (delivery_status IS NULL OR delivery_status='delivered')`,
      [row.id, status],
    );
    if (!marked.rowCount) {
      await db.query("COMMIT");
      return;
    }
    await db.query(
      `WITH stopped AS (UPDATE amp_parent_followup_outbox SET stopped_at=now(),stopped_reason=$2,lease_until=NULL
         WHERE user_id=$1 AND accepted_at IS NULL AND stopped_at IS NULL AND (lease_until IS NULL OR lease_until<=now())
         RETURNING id)
       UPDATE amp_acquisition_messages SET status='cancelled' WHERE outbox_id IN (SELECT id FROM stopped) AND status='sending'`,
      [row.user_id, status],
    );
    await db.query(
      "UPDATE amp_acquisition_contacts SET suppressed_at=COALESCE(suppressed_at,now()),suppression_reason=COALESCE(suppression_reason,$2) WHERE user_id=$1",
      [row.user_id, status === "bounced" ? "bounce" : "complaint"],
    );
    await db.query(
      `INSERT INTO amp_acquisition_contact_events(id,user_id,event_key,kind,occurred_at,details)
       SELECT $1,$2,$3,$4,now(),$5::jsonb WHERE EXISTS(SELECT 1 FROM amp_acquisition_contacts WHERE user_id=$2)
       ON CONFLICT(user_id,event_key) DO NOTHING`,
      [
        randomUUID(),
        row.user_id,
        `app-${status}-${row.id}`,
        status === "bounced" ? "bounce" : "optout",
        {
          channel: "app",
          source: "provider-readback",
          outboxId: row.id,
          providerEvent: lastEvent,
        },
      ],
    );
    if (status === "complained")
      await db.query(
        "UPDATE amp_parent_followups SET unsubscribed_at=COALESCE(unsubscribed_at,now()),newsletter=false WHERE user_id=$1",
        [row.user_id],
      );
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}

/** One run of read-back: at most `limit` lookups. A 401 or 403 means the key
 * cannot read (a sending-only key): one warning line and read-back stops for
 * the run. A 429, 5xx, timeout or network fault backs the message off and
 * ends the run's lookups; a 404 or other 4xx backs off that message only. Logs carry
 * statuses and reasons, never an address, id or key. */
export async function readBack(
  pool: Pool,
  lookup: Lookup,
  {
    limit = READBACK_LIMIT,
    log = (line: string) => console.error(line),
  }: { limit?: number; log?: (line: string) => void } = {},
) {
  const run = {
    checked: 0,
    delivered: 0,
    bounced: 0,
    complained: 0,
    failed: 0,
    pending: 0,
    skipped: {} as Record<string, number>,
    off: null as number | null,
  };
  const skip = (reason: string) =>
    (run.skipped[reason] = (run.skipped[reason] ?? 0) + 1);
  while (run.checked < limit) {
    const row = (
      await pool.query<Claimed>(CLAIM, [
        READBACK_WINDOW_HOURS,
        READBACK_MAX_CHECKS,
      ])
    ).rows[0];
    if (!row) break;
    run.checked++;
    let answer: LookupAnswer;
    try {
      answer = await lookup(row.receipt);
    } catch (error) {
      log(
        JSON.stringify({
          event: "parent-followup-readback-error",
          severity: "WARNING",
          error: error instanceof Error ? error.name : "unknown",
        }),
      );
      answer = { failure: "network" };
    }
    if (
      "status" in answer &&
      (answer.status === 401 || answer.status === 403)
    ) {
      skip("key-cannot-read");
      run.off = answer.status;
      log(
        JSON.stringify({
          event: "parent-followup-readback-off",
          severity: "WARNING",
          status: answer.status,
          message: `The mail provider key cannot read sent mail (HTTP ${answer.status}): bounce and complaint read-back is off for this run; sending goes on. Read-back needs a full-access key.`,
        }),
      );
      break;
    }
    if (!("lastEvent" in answer)) {
      const reason = failureReason(answer);
      skip(reason);
      await recordAnswer(pool, row, null);
      log(
        JSON.stringify({
          event: "parent-followup-readback-retry",
          severity: "WARNING",
          reason,
          ...("status" in answer ? { status: answer.status } : {}),
        }),
      );
      // A 404 or another 4xx is about this message; the rest is the
      // provider's trouble, so the run asks no more.
      if (reason === "not-found" || /^provider-4/.test(reason)) continue;
      break;
    }
    const status = deliveryStatus(answer.lastEvent);
    if (status === "bounced" || status === "complained")
      await recordUndeliverable(pool, row, status, String(answer.lastEvent));
    else await recordAnswer(pool, row, status);
    if (status) run[status]++;
    else run.pending++;
  }
  return run;
}

/** Resend's retrieve-email endpoint. A short timeout: read-back waits on
 * nothing that matters. */
export function resendLookup(config: MailConfig): Lookup {
  return async (providerId) => {
    let response: Response;
    try {
      response = await fetch(
        `https://api.resend.com/emails/${encodeURIComponent(providerId)}`,
        {
          method: "GET",
          redirect: "error",
          signal: AbortSignal.timeout(4_000),
          headers: { Authorization: `Bearer ${config.apiKey}` },
        },
      );
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "parent-followup-readback-fetch",
          severity: "WARNING",
          error: error instanceof Error ? error.name : "unknown",
        }),
      );
      return {
        failure:
          error instanceof Error && error.name === "TimeoutError"
            ? "timeout"
            : "network",
      };
    }
    if (!response.ok) {
      await response.body?.cancel();
      return { status: response.status };
    }
    try {
      const body = (await response.json()) as { last_event?: unknown };
      return { lastEvent: body.last_event ?? null };
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "parent-followup-readback-unreadable",
          severity: "WARNING",
          error: error instanceof Error ? error.name : "unknown",
        }),
      );
      return { failure: "unreadable" };
    }
  };
}
