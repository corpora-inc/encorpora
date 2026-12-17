import type { Pool, PoolClient } from "pg";
import { accessGrantsFor, grantInForce } from "../account/adult-access.js";
import { schoolPilotAccess } from "../schools/pilot-access.js";

/*
 * Access while a program pays (docs/funded-purchases.md, "Access while
 * payment is pending"). The founder, 2026-12-07: "We can be as generous as
 * possible of granting access when someone gets an invoice and then we just
 * nag them and cut them off if they don't get us paid."
 *
 * So every invoice connected to a learner starts temporary access, renewals
 * included, with one guard against looping it for free. Count, for a program,
 * the accesses the account and its address started that were never paid,
 * since that program's last verified payment for them: those that ended
 * (expired or cancelled), plus those still running for the learner the new
 * invoice is for. At FUNDED_PENDING_LIMIT, a new invoice starts practice only
 * when the program pays. Accesses still running for other learners do not
 * count, so each child of a family can start one at once.
 *
 * `amp_funded_pending_eligibility` keeps one row per access started
 * (access-grants/repository.ts writes it); a verified payment is a ClassWallet
 * payment row that has not stopped. These functions are the one read of both,
 * so every screen and mail that says what an invoice gives says the same.
 */

/** Unpaid accesses, per program, after which a new invoice starts practice
 * only when the program pays. One learner gets at most this many, each at
 * most 60 days from its invoice (14 unless reported submitted), so at most
 * 180 days of practice per program without a payment. */
export const FUNDED_PENDING_LIMIT = 3;

type Db = Pick<Pool | PoolClient, "query">;

/** Who is asking: the account, when there is one, and the address. An
 * address alone (an invoice's email) also counts any account that has
 * confirmed it, which is whose claim the invoice can start. */
export interface PendingAccessHolder {
  accountId?: string | null;
  email: string;
}

/** Per program: started and unpaid accesses since the program's last
 * verified payment, split into ended ones and running ones per learner. */
export interface UnpaidPendingAccess {
  ended: number;
  running: Map<string, number>;
}

const UNPAID = `WITH holder AS (
    SELECT $1::text AS id WHERE $1::text IS NOT NULL
    UNION SELECT 'amp|' || u.id FROM amp_auth_users u
      WHERE lower(btrim(u.email))=lower(btrim($2)) AND u."emailVerified"),
  started AS (
    SELECT e.program_id,e.invoice_id,e.used_at FROM amp_funded_pending_eligibility e
    WHERE e.account_id IN (SELECT id FROM holder) OR e.recipient_email=lower(btrim($2))),
  paid AS (
    SELECT p.invoice_id,p.received_at,
      COALESCE(r.offer_snapshot,i.offer_snapshot)->>'programId' AS program_id
    FROM amp_classwallet_payments p
    LEFT JOIN amp_funding_requests r ON r.id=p.invoice_id
    LEFT JOIN amp_funding_invoice_intents i ON i.id=p.invoice_id
    WHERE p.stopped_at IS NULL AND (r.account_id IN (SELECT id FROM holder)
      OR i.parent_email=lower(btrim($2)) OR i.claimed_account_id IN (SELECT id FROM holder)
      OR p.invoice_id IN (SELECT invoice_id FROM started)))
  SELECT s.program_id,run.learner_id,count(*)::int AS unpaid FROM started s
  LEFT JOIN LATERAL (SELECT g.learner_id FROM amp_access_gifts g
    JOIN amp_grants gr ON gr.id=g.grant_id
    WHERE g.funding_invoice_id=s.invoice_id AND g.revoked_at IS NULL
      AND gr.status='active' AND gr.ends_at>now() LIMIT 1) run ON true
  WHERE NOT EXISTS (SELECT 1 FROM paid WHERE paid.invoice_id=s.invoice_id)
    AND NOT EXISTS (SELECT 1 FROM amp_funding_requests r WHERE r.id=s.invoice_id AND r.order_id IS NOT NULL)
    AND s.used_at>COALESCE((SELECT max(paid.received_at) FROM paid
      WHERE paid.program_id=s.program_id),'-infinity')
  GROUP BY s.program_id,run.learner_id`;

/** Per program, this account's or address's unpaid accesses. */
export async function unpaidPendingAccess(
  db: Db,
  holder: PendingAccessHolder,
): Promise<Map<string, UnpaidPendingAccess>> {
  const rows = await db.query<{
    program_id: string;
    learner_id: string | null;
    unpaid: number;
  }>(UNPAID, [holder.accountId ?? null, holder.email]);
  const programs = new Map<string, UnpaidPendingAccess>();
  for (const row of rows.rows) {
    const program = programs.get(row.program_id) ?? {
      ended: 0,
      running: new Map(),
    };
    if (row.learner_id) program.running.set(row.learner_id, row.unpaid);
    else program.ended += row.unpaid;
    programs.set(row.program_id, program);
  }
  return programs;
}

/** Where a new invoice starts practice only when the program pays: a program
 * for every learner (`learnerId` null), or a program for one learner. */
export interface PendingAccessLimit {
  programId: string;
  learnerId: string | null;
}

/** Every program, and program and learner, at the limit. The address counts
 * for all of them, but with an account only its own learners are named: an
 * earlier account at the same address keeps its learners to itself. */
export async function pendingAccessLimits(
  db: Db,
  holder: PendingAccessHolder,
): Promise<PendingAccessLimit[]> {
  const unpaid = [...(await unpaidPendingAccess(db, holder))].sort(([a], [b]) =>
    a.localeCompare(b),
  );
  const owned = holder.accountId
    ? new Set(
        (
          await db.query<{ id: string }>(
            "SELECT id FROM amp_learners WHERE account_id=$1 AND id=ANY($2::text[])",
            [
              holder.accountId,
              unpaid.flatMap(([, program]) => [...program.running.keys()]),
            ],
          )
        ).rows.map((row) => row.id),
      )
    : null;
  const limits: PendingAccessLimit[] = [];
  for (const [programId, program] of unpaid) {
    if (program.ended >= FUNDED_PENDING_LIMIT)
      limits.push({ programId, learnerId: null });
    else
      for (const [learnerId, running] of [...program.running].sort(([a], [b]) =>
        a.localeCompare(b),
      ))
        if (
          program.ended + running >= FUNDED_PENDING_LIMIT &&
          (!owned || owned.has(learnerId))
        )
          limits.push({ programId, learnerId });
  }
  return limits;
}

/** Whether a new invoice for `programId` starts practice only when the
 * program pays. Without a learner (an invoice no learner has yet), only
 * ended accesses count. */
export async function pendingAccessAtLimit(
  db: Db,
  holder: PendingAccessHolder & {
    programId: string;
    learnerId?: string | null;
  },
): Promise<boolean> {
  const unpaid = (await unpaidPendingAccess(db, holder)).get(holder.programId);
  if (!unpaid) return false;
  const running = holder.learnerId
    ? (unpaid.running.get(holder.learnerId) ?? 0)
    : 0;
  return unpaid.ended + running >= FUNDED_PENDING_LIMIT;
}

/** Whether a learner has full access now, read as practice reads it
 * (server/repository.ts `hasAccess`): a grant in force (a school seat only
 * while its license holds, an adult's access derived from the account) or a
 * school pilot. `paid`: from something other than an invoice's temporary
 * access: a plan, a gift, a paid invoice, a school or a pilot. */
export async function learnerAccessNow(
  db: Db,
  learnerId: string,
): Promise<{ any: boolean; paid: boolean }> {
  const access = await accessGrantsFor(db as Pick<PoolClient, "query">, [
    learnerId,
  ]);
  const inForce = access.grants
    .filter((g) => grantInForce(g, access.now))
    .map((g) => g.id);
  const valid = new Set(
    (
      await db.query<{ id: string }>(
        "SELECT id FROM unnest($1::text[]) g(id) WHERE amp_school_grant_valid(id)",
        [inForce],
      )
    ).rows.map((row) => row.id),
  );
  const pilot = (
    await schoolPilotAccess(db as Pick<PoolClient, "query">, learnerId)
  ).active;
  return {
    any: pilot || valid.size > 0,
    paid: pilot || [...valid].some((id) => !id.startsWith("funded-pending:")),
  };
}

/** What an invoice's mail may say about access, so it never states what is
 * false for the learner: `now` (its access started, or, not yet connected to
 * a learner, it starts when it is), `on-payment` (practice starts when the
 * program pays) or `unstated`: not yet connected while a learner at this
 * address is at the limit, or connected without access while the learner
 * has access from elsewhere. */
export type InvoiceAccessWords = "now" | "on-payment" | "unstated";

export async function invoiceAccessWords(
  db: Db,
  invoice: {
    email: string;
    programId: string;
    /** Null until the invoice is connected to a learner. */
    learnerId: string | null;
    /** Whether its access started. */
    activated: boolean;
  },
): Promise<InvoiceAccessWords> {
  if (invoice.activated) return "now";
  if (!invoice.learnerId)
    return (await pendingAccessLimits(db, { email: invoice.email })).some(
      (limit) => limit.programId === invoice.programId,
    )
      ? "unstated"
      : "now";
  return (await learnerAccessNow(db, invoice.learnerId)).any
    ? "unstated"
    : "on-payment";
}
