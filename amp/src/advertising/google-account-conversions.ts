import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import type {
  GoogleDataManager,
  GoogleIngestionReceipt,
  GoogleValidationReceipt,
} from "./google-data-manager.js";
import { failureShape } from "../server/failure-shape.js";

/*
 * The durable outbox behind Google's account conversions: the verified signup
 * (`amp_google_signup_exports`) and the account holder's later milestones
 * (`amp_google_milestone_exports`). One row per account, conversion and
 * destination; a random transaction reference that every retry repeats;
 * leased delivery under the account's privacy lock; eligibility rechecked
 * before each send; stop reasons instead of deletion; expiry with Google's
 * window. Nothing here logs a payload, an email, an account or a click id.
 */

/** Where a conversion's queue lives. The table is a closed set: it is
 * interpolated into SQL. A milestone queue shares its table with the other
 * milestones and is scoped by its name. */
export interface AccountConversionQueue {
  table: "amp_google_signup_exports" | "amp_google_milestone_exports";
  milestone?: string;
  /** The transaction reference's prefix, e.g. `amp_signup_`. */
  prefix: string;
  /** Rows (user_id, occurred_at, identifiers, evidence_id, and for a
   * milestone `occurrence`: '' when one per account, else which one) not
   * yet queued.
   * `$1` is the destination key, then a milestone's name, then `notBefore`
   * when set; the query leaves out events earlier than it. */
  candidates: string;
  /** An ISO instant: an event earlier than this is never sent. Rows queued
   * before it was set stop as `before-not-before`. */
  notBefore?: string;
  /** A row while the account is still eligible to share. `$1` is user_id;
   * with `currentByOccurrence`, `$2` is the row's occurrence. */
  current: string;
  currentByOccurrence?: boolean;
  /** A row while the milestone's own record, at the exported time, still
   * exists. `$1` is user_id, `$2` the event time. */
  source?: string;
}

export type AccountConversionPayload = {
  transactionId: string;
  occurredAt: string;
  adIdentifiers: Record<string, string>;
};
type Send = (
  payload: AccountConversionPayload,
) => Promise<GoogleIngestionReceipt | GoogleValidationReceipt>;

const scope = (queue: AccountConversionQueue, n: number) =>
  queue.milestone ? ` AND milestone=$${n}` : "";
const scoped = (queue: AccountConversionQueue) =>
  queue.milestone ? [queue.milestone] : [];

/** Google stops accepting an event 90 days after it happened. */
const EXPIRY_MS = 89 * 86400_000;

/** An event strictly earlier than the queue's `notBefore`. */
export const beforeNotBefore = (occurredAt: string, notBefore?: string) =>
  notBefore !== undefined && Date.parse(occurredAt) < Date.parse(notBefore);

export async function collectAccountConversions(
  pool: Pool,
  queue: AccountConversionQueue,
  key: string,
) {
  const leads = await pool.query(queue.candidates, [
    key,
    ...scoped(queue),
    ...(queue.notBefore === undefined ? [] : [queue.notBefore]),
  ]);
  let count = 0;
  for (const lead of leads.rows) {
    const id = randomUUID();
    const payload: AccountConversionPayload = {
      transactionId: `${queue.prefix}${id.replaceAll("-", "")}`,
      occurredAt: lead.occurred_at.toISOString(),
      adIdentifiers: lead.identifiers,
    };
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        `amp|${lead.user_id}`,
      ]);
      count +=
        (
          await db.query(
            `INSERT INTO ${queue.table}(id,user_id,destination_key,payload,evidence_id${queue.milestone ? ",milestone,occurrence" : ""})
        SELECT $1,$2,$3,$4,$5${queue.milestone ? ",$6,$7" : ""} WHERE EXISTS(SELECT 1 FROM amp_ad_click_evidence WHERE id=$5)
        AND NOT EXISTS(SELECT 1 FROM amp_ad_collection_withdrawals WHERE account_id='amp|'||$2 AND provider='google')
        ON CONFLICT(user_id,${queue.milestone ? "milestone," : ""}destination_key${queue.milestone ? ",occurrence" : ""}) DO NOTHING`,
            [
              id,
              lead.user_id,
              key,
              payload,
              lead.evidence_id,
              ...scoped(queue),
              ...(queue.milestone ? [lead.occurrence ?? ""] : []),
            ],
          )
        ).rowCount ?? 0;
      await db.query("COMMIT");
    } catch (error) {
      console.error(
        "Google conversion collection failed; rolling back.",
        failureShape(error),
      );
      await db.query("ROLLBACK");
      throw error;
    } finally {
      db.release();
    }
  }
  return count;
}

/** Deliver at most one due conversion. False when none is due. */
export async function deliverAccountConversion(
  pool: Pool,
  queue: AccountConversionQueue,
  key: string,
  send: Send,
) {
  const lease = randomUUID();
  const job = (
    await pool.query(
      `UPDATE ${queue.table} SET lease_id=$2,lease_until=now()+interval '2 minutes',attempts=attempts+1
    WHERE id=(SELECT id FROM ${queue.table} WHERE destination_key=$1${scope(queue, 3)} AND receipt IS NULL AND stopped_reason IS NULL
      AND available_at<=now() AND (lease_until IS NULL OR lease_until<=now()) ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING *`,
      [key, lease, ...scoped(queue)],
    )
  ).rows[0];
  if (!job) return false;
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    await db.query("SET LOCAL lock_timeout='2s'");
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
      `amp|${job.user_id}`,
    ]);
    const owned = await db.query(
      `SELECT 1 FROM ${queue.table} WHERE id=$1 AND lease_id=$2 AND lease_until>now()+interval '15 seconds' AND receipt IS NULL FOR UPDATE`,
      [job.id, lease],
    );
    if (!owned.rowCount) {
      await db.query("COMMIT");
      return true;
    }
    const current = await db.query(queue.current, [
      job.user_id,
      ...(queue.currentByOccurrence ? [job.occurrence] : []),
    ]);
    const stop = !current.rowCount
      ? "attribution-withdrawn"
      : queue.source &&
          !(await db.query(queue.source, [job.user_id, job.payload.occurredAt]))
            .rowCount
        ? "milestone-removed"
        : beforeNotBefore(job.payload.occurredAt, queue.notBefore)
          ? "before-not-before"
          : job.attempts > 8
            ? "attempts-exhausted"
            : Date.parse(job.payload.occurredAt) < Date.now() - EXPIRY_MS
              ? "event-expired"
              : null;
    if (stop) {
      await db.query(
        `UPDATE ${queue.table} SET stopped_reason=$2,lease_until=NULL WHERE id=$1 AND lease_id=$3`,
        [job.id, stop, lease],
      );
      await db.query("COMMIT");
      return true;
    }
    let receipt: GoogleIngestionReceipt | null = null;
    try {
      const result = await send(job.payload);
      if (result.kind === "accepted") receipt = result;
    } catch (error) {
      // Retry the same event; Google deduplicates its transactionId.
      console.warn(
        "Google conversion delivery will retry.",
        failureShape(error),
      );
    }
    await db.query(
      `UPDATE ${queue.table} SET receipt=$2,processing=CASE WHEN $2::jsonb IS NOT NULL THEN 'PROCESSING' ELSE NULL END,available_at=now()+interval '15 minutes',lease_until=NULL WHERE id=$1 AND lease_id=$3 AND receipt IS NULL`,
      [job.id, receipt, lease],
    );
    await db.query("COMMIT");
    return true;
  } catch (error) {
    console.error(
      "Google conversion delivery failed; rolling back.",
      failureShape(error),
    );
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}

/** Record Google's processing status for accepted conversions. */
export async function diagnoseAccountConversions(
  pool: Pool,
  queue: AccountConversionQueue,
  key: string,
  client: Pick<GoogleDataManager, "status">,
) {
  const jobs = await pool.query(
    `SELECT id,receipt FROM ${queue.table} WHERE destination_key=$1${scope(queue, 2)} AND receipt IS NOT NULL AND processing='PROCESSING' ORDER BY created_at LIMIT 20`,
    [key, ...scoped(queue)],
  );
  for (const job of jobs.rows) {
    const result = await client.status(job.receipt);
    await pool.query(`UPDATE ${queue.table} SET processing=$2 WHERE id=$1`, [
      job.id,
      result.status,
    ]);
  }
  return jobs.rowCount ?? 0;
}

/** The account-holder eligibility every Google account conversion shares,
 * rechecked before each send: a verified parent whose email is still the
 * verified sign-in email, an unexpired journey owned by the account with
 * Google click evidence, and no Google collection withdrawal. `$1` is
 * user_id. */
export const CURRENT_ACCOUNT_HOLDER = `SELECT 1 FROM amp_parent_followups p JOIN amp_auth_users u ON u.id=p.user_id
    JOIN amp_ad_click_journeys j ON j.id=p.acquisition_journey_id AND j.expires_at>now() AND j.account_id='amp|'||p.user_id
    WHERE p.user_id=$1 AND p.verified_at IS NOT NULL AND u."emailVerified" AND u.email=p.email
      AND EXISTS(SELECT 1 FROM amp_ad_click_evidence c WHERE c.journey_id=j.id AND c.provider='google')
      AND NOT EXISTS(SELECT 1 FROM amp_ad_collection_withdrawals w WHERE w.account_id='amp|'||p.user_id AND w.provider='google')`;
