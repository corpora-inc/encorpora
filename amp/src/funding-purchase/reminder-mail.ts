import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import type {
  ConsentMail,
  ConsentPolicy,
  ConsentTransport,
  DeliveryResult,
} from "../parent-consent/contracts.js";
import { digest } from "../parent-consent/crypto.js";
import { currentPolicy } from "../parent-consent/policy.js";
import { disclosesResend } from "../parent-consent/resend.js";
import { renderEmail, retryPayload } from "../email/email.js";
import { FundingPurchaseRepository } from "./repository.js";
import {
  invoiceAccessWords,
  learnerAccessNow,
  pendingAccessAtLimit,
  type InvoiceAccessWords,
} from "./pending-access.js";
import { fundedInvoiceTerm } from "./term.js";
import { fundedPrograms } from "../web/lib/funded-programs.js";

/** A program's short name ("Arizona ESA"), else its full one. */
const programShort = (offer: { programId?: string; programName: string }) =>
  Object.values(fundedPrograms).find((entry) => entry.id === offer.programId)
    ?.name ?? offer.programName;

/** The reminder stages (docs/funded-purchases.md, "Access while payment is
 * pending"). Before the invoice is reported submitted: day 3, day 7 and three
 * days before its submission deadline (`submission`). After: day 21, day 40
 * and three days before its processing deadline (`processing`). Then one
 * note when access ends unpaid. */
export type ReminderStage =
  | "submission-day-3"
  | "submission-day-7"
  | "submission"
  | "processing-day-21"
  | "processing-day-40"
  | "processing"
  | "access-ended";

/** An invoice reminder: submit it before the deadline, or (once the parent
 * reported submitting) the program has not paid yet. `access`: what the
 * invoice gives (pending-access.ts `invoiceAccessWords`): practice while the
 * program pays, practice once it pays, or nothing said about access. */
export function invoiceReminderMail(input: {
  invoiceId: string;
  kind: "submission" | "processing";
  /** The stage, for the provider key; the kind's last stage by default. */
  stage?: ReminderStage;
  access?: InvoiceAccessWords;
  recipient: string;
  /** YYYY-MM-DD, UTC. */
  deadline: string;
  instructions: string;
  programName: string;
  programId?: string;
  destinationUrl: string;
  billingUrl: string;
  pdfBase64: string;
}): ConsentMail {
  const { invoiceId, deadline, destinationUrl, billingUrl } = input;
  const submission = input.kind === "submission";
  const access = input.access ?? "now";
  const program = programShort(input);
  const subject = submission
    ? "Reminder: submit your AMP invoice"
    : "Your AMP invoice is awaiting payment";
  return {
    idempotencyKey: `amp-invoice-reminder:${invoiceId}:${input.stage ?? input.kind}`,
    recipient: input.recipient,
    ...renderEmail({
      origin: new URL(billingUrl).origin,
      subject,
      heading: subject,
      body: [
        submission
          ? `Please submit your AMP invoice by ${deadline} (UTC). Your invoice PDF is attached.`
          : {
              now: `We haven’t received payment for your AMP invoice. Your invoice access ends on ${deadline} (UTC).`,
              "on-payment": `We haven’t received payment for your AMP invoice yet. Full access starts when ${program} pays.`,
              unstated: "We haven’t received payment for your AMP invoice yet.",
            }[access],
        submission
          ? {
              button: { label: "Submit the invoice", url: destinationUrl },
              lead: input.instructions,
            }
          : {
              button: {
                label: "Check your payment request",
                url: destinationUrl,
              },
              lead: `Check your existing payment request with ${input.programName}:`,
            },
        {
          link: { label: "Open Billing", url: billingUrl },
          lead: !submission
            ? "View your invoice and learning access in Billing:"
            : {
                now: "After submitting, choose “I’ve submitted it” in Billing to keep practicing while your program processes payment.",
                "on-payment": `After submitting, choose “I’ve submitted it” in Billing. Full access starts when ${program} pays.`,
                unstated:
                  "After submitting, choose “I’ve submitted it” in Billing.",
              }[access],
        },
        `Invoice: ${invoiceId}`,
        "For help with your program’s payment request, email support@corpora.inc.",
      ],
    }),
    attachments: [
      {
        filename: `education-invoice-${invoiceId}.pdf`,
        content: input.pdfBase64,
        contentType: "application/pdf",
      },
    ],
  };
}

/** Once, when an invoice's access ends and the program has not paid. What
 * is true then: access ended, the work is kept, how to finish paying (while
 * a payment can still start it again) and that a new invoice can be made. */
export function invoiceAccessEndedMail(input: {
  invoiceId: string;
  recipient: string;
  /** YYYY-MM-DD, UTC. */
  endedOn: string;
  /** YYYY-MM-DD, UTC: a payment by then starts access again. Null once no
   * payment can (a fixed period has ended, or the payment window has). */
  payBy: string | null;
  /** Whether the parent reported submitting it. */
  reported: boolean;
  /** Whether a new invoice now starts practice only when the program pays
   * (pending-access.ts). */
  atLimit: boolean;
  instructions: string;
  programName: string;
  programId?: string;
  destinationUrl: string;
  billingUrl: string;
  pdfBase64: string;
}): ConsentMail {
  const { invoiceId, billingUrl, payBy } = input;
  const program = programShort(input);
  const subject = "Your AMP invoice access has ended";
  return {
    idempotencyKey: `amp-invoice-reminder:${invoiceId}:access-ended`,
    recipient: input.recipient,
    ...renderEmail({
      origin: new URL(billingUrl).origin,
      subject,
      heading: subject,
      body: [
        `Full access from your AMP invoice ended on ${input.endedOn} (UTC). We haven’t received payment from ${program}.`,
        "All work and levels are kept.",
        ...(payBy
          ? [
              `If ${program} pays this invoice by ${payBy} (UTC), full access starts again where it stopped.`,
              input.reported
                ? {
                    button: {
                      label: "Check your payment request",
                      url: input.destinationUrl,
                    },
                    lead: `Check your existing payment request with ${input.programName}:`,
                  }
                : {
                    button: {
                      label: "Submit the invoice",
                      url: input.destinationUrl,
                    },
                    lead: input.instructions,
                  },
            ]
          : []),
        {
          link: { label: "Open Billing", url: billingUrl },
          lead: [
            payBy && !input.reported
              ? `After submitting, choose “I’ve submitted it” in Billing: full access starts again while ${program} pays.`
              : null,
            input.atLimit
              ? `You can make a new invoice in Billing. Its full access starts when ${program} pays it.`
              : "You can make a new invoice in Billing. Its full access starts as soon as it’s created.",
          ]
            .filter(Boolean)
            .join(" "),
        },
        `Invoice: ${invoiceId}`,
        "For help with your program’s payment request, email support@corpora.inc.",
      ],
    }),
    attachments: [
      {
        filename: `education-invoice-${invoiceId}.pdf`,
        content: input.pdfBase64,
        contentType: "application/pdf",
      },
    ],
  };
}

/** Reuses the funded-delivery job and transport. These are invoice follow-ups,
 * not a marketing campaign, and stay outside the one-message ledger
 * (parent-followup/ledger.ts). One invoice gets at most one of each stage,
 * each within a day of its due time or never, and never two mails within a
 * day of each other. */
export async function deliverFundingReminderMail(
  pool: Pool,
  transport: ConsentTransport,
  policy: ConsentPolicy,
): Promise<boolean> {
  const accountUrl = new URL(policy.notice.parentAccountUrl);
  if (
    !policy.review.paymentNotificationsReviewed ||
    !disclosesResend(policy) ||
    accountUrl.protocol !== "https:" ||
    accountUrl.username ||
    accountUrl.password ||
    accountUrl.search ||
    accountUrl.hash
  )
    throw new Error("Reviewed invoice delivery configuration required");
  const repository = new FundingPurchaseRepository(pool, []);
  const claimed = await repository.transaction(
    "funding-reminder-delivery",
    async (db) => {
      await currentPolicy(db, policy);
      // Each open invoice's stage due within the last day, never on its
      // creation day nor at or after its deadline. A stage passed by for a
      // day is never sent. Nothing is queued while another mail for the
      // invoice waits or went within the last day: a stage due then goes
      // when the day is up, if it is still inside its own day. A request
      // reported submitted moves to the processing stages. Match
      // fundedInvoiceTerm's UTC calendar-month bounds. Elapsed-hour windows
      // avoid shifting deadlines when a DB session observes DST.
      //
      // A mail stopped as unavailable was never sent (both stops come before
      // the send). The previous worker image stops every stage it does not
      // know that way during a rolling deploy; such a stage is queued again
      // here while it is still due.
      await db.query(`INSERT INTO amp_funding_invoice_reminders(invoice_id,kind,deadline_at,available_at,due_at)
      SELECT latest.id,latest.kind,latest.deadline,latest.at,latest.at FROM (
        SELECT DISTINCT ON (b.id) b.id,s.kind,b.deadline,s.at FROM (
          SELECT i.id,i.created_at,COALESCE(r.status='parent-reported-submitted',false) AS reported,d.deadline
          FROM amp_funding_invoice_intents i
          LEFT JOIN amp_funding_requests r ON r.id=i.claimed_request_id
          JOIN amp_access_gifts g ON g.funding_invoice_id=i.id
          CROSS JOIN LATERAL (SELECT CASE WHEN r.status='parent-reported-submitted' THEN
            LEAST(i.created_at+interval '1440 hours',
              CASE WHEN i.offer_snapshot->>'termPolicy' IN ('one-month-from-invoice','twelve-months-from-invoice')
              THEN ((i.created_at AT TIME ZONE 'UTC')+make_interval(months => (i.offer_snapshot->>'termMonths')::int)) AT TIME ZONE 'UTC'
              END)
            ELSE g.claim_by END AS deadline) d
          WHERE i.state<>'cancelled' AND i.received_payment_at IS NULL AND r.order_id IS NULL
            AND (r.status IS NULL OR r.status<>'cancelled') AND g.revoked_at IS NULL
            AND NOT EXISTS (SELECT 1 FROM amp_classwallet_payments p WHERE p.invoice_id=i.id AND p.stopped_at IS NULL)
            AND d.deadline>now()) b
        CROSS JOIN LATERAL (VALUES
          (CASE WHEN b.reported THEN 'processing-day-21' ELSE 'submission-day-3' END,
            b.created_at+CASE WHEN b.reported THEN interval '504 hours' ELSE interval '72 hours' END),
          (CASE WHEN b.reported THEN 'processing-day-40' ELSE 'submission-day-7' END,
            b.created_at+CASE WHEN b.reported THEN interval '960 hours' ELSE interval '168 hours' END),
          (CASE WHEN b.reported THEN 'processing' ELSE 'submission' END,b.deadline-interval '72 hours')) s(kind,at)
        WHERE s.at<=now() AND s.at>now()-interval '24 hours'
          AND s.at>=b.created_at+interval '24 hours' AND s.at<b.deadline
        ORDER BY b.id,s.at DESC) latest
      WHERE NOT EXISTS (SELECT 1 FROM amp_funding_invoice_reminders old WHERE old.invoice_id=latest.id
        AND CASE WHEN old.stopped_reason='invoice-unavailable' AND old.accepted_at IS NULL
          THEN old.kind=latest.kind AND old.kind IN ('submission','processing')
          ELSE old.kind=latest.kind OR (old.accepted_at IS NULL AND old.stopped_at IS NULL)
            OR old.first_dispatch_at>now()-interval '24 hours' END)
      ORDER BY latest.at,latest.id LIMIT 32
      ON CONFLICT (invoice_id,kind) DO UPDATE SET deadline_at=EXCLUDED.deadline_at,
        available_at=EXCLUDED.available_at,due_at=EXCLUDED.due_at,attempts=0,lease_id=NULL,lease_until=NULL,
        first_dispatch_at=NULL,delivery_binding=NULL,receipt=NULL,stopped_at=NULL,stopped_reason=NULL
      WHERE amp_funding_invoice_reminders.stopped_reason='invoice-unavailable'
        AND amp_funding_invoice_reminders.accepted_at IS NULL
        AND amp_funding_invoice_reminders.kind NOT IN ('submission','processing')`);
      // The note when an invoice's access ends unpaid: once, within three
      // days of the end, and only while nothing else gives the learner
      // access (checked below, before it sends).
      await db.query(`INSERT INTO amp_funding_invoice_reminders(invoice_id,kind,deadline_at,available_at,due_at)
      SELECT i.id,'access-ended',gr.ends_at+interval '72 hours',gr.ends_at,gr.ends_at
      FROM amp_funding_invoice_intents i
      JOIN amp_funding_requests r ON r.id=i.claimed_request_id
      JOIN amp_access_gifts g ON g.funding_invoice_id=i.id AND g.source='funded-pending'
      JOIN amp_grants gr ON gr.id=g.grant_id
      WHERE g.activated_at IS NOT NULL AND g.revoked_at IS NULL AND gr.status='active'
        AND gr.ends_at<=now() AND gr.ends_at>now()-interval '72 hours'
        AND i.state<>'cancelled' AND i.received_payment_at IS NULL AND r.order_id IS NULL AND r.status<>'cancelled'
        AND NOT EXISTS (SELECT 1 FROM amp_classwallet_payments p WHERE p.invoice_id=i.id AND p.stopped_at IS NULL)
      ORDER BY gr.ends_at,i.id LIMIT 32
      ON CONFLICT (invoice_id,kind) DO UPDATE SET deadline_at=EXCLUDED.deadline_at,
        available_at=EXCLUDED.available_at,due_at=EXCLUDED.due_at,attempts=0,lease_id=NULL,lease_until=NULL,
        first_dispatch_at=NULL,delivery_binding=NULL,receipt=NULL,stopped_at=NULL,stopped_reason=NULL
      WHERE amp_funding_invoice_reminders.stopped_reason='invoice-unavailable'
        AND amp_funding_invoice_reminders.accepted_at IS NULL`);
      // A mail waits while another for its invoice went within the last day
      // (a send that may have reached the provider counts as sent).
      const row = (
        await db.query(`SELECT m.*,i.parent_email,i.state,i.received_payment_at,i.offer_snapshot,
      i.created_at AS invoice_created_at,i.expires_at AS invoice_expires_at,i.claimed_request_id,
      r.status AS request_status,r.order_id,r.account_id,r.learner_id,g.revoked_at,g.activated_at,
      gr.status AS grant_status,gr.ends_at AS access_ends_at,doc.pdf_base64,
      EXISTS (SELECT 1 FROM amp_classwallet_payments p WHERE p.invoice_id=i.id AND p.stopped_at IS NULL) AS payment_imported,
      m.first_dispatch_at+interval '23 hours'<=clock_timestamp()+interval '15 seconds' AS window_ended,
      m.first_dispatch_at IS NULL AND m.kind<>'access-ended' AND m.due_at+interval '24 hours'<=now() AS passed
      FROM amp_funding_invoice_reminders m JOIN amp_funding_invoice_intents i ON i.id=m.invoice_id
      LEFT JOIN amp_funding_requests r ON r.id=i.claimed_request_id
      JOIN amp_access_gifts g ON g.funding_invoice_id=i.id
      LEFT JOIN amp_grants gr ON gr.id=g.grant_id
      JOIN amp_funding_invoice_outbox doc ON doc.invoice_id=i.id
      WHERE m.accepted_at IS NULL AND m.stopped_at IS NULL AND m.available_at<=now()
        AND (m.lease_until IS NULL OR m.lease_until<=now())
        AND (m.first_dispatch_at IS NOT NULL OR NOT EXISTS (SELECT 1 FROM amp_funding_invoice_reminders o
          WHERE o.invoice_id=m.invoice_id AND o.kind<>m.kind AND o.first_dispatch_at>now()-interval '24 hours'
            AND o.stopped_reason IS DISTINCT FROM 'invoice-unavailable'))
      ORDER BY m.available_at,m.invoice_id,m.kind LIMIT 1 FOR UPDATE OF m SKIP LOCKED`)
      ).rows[0];
      if (!row) return null;
      const billingUrl = new URL("/account/billing", accountUrl).href;
      const offer = row.offer_snapshot;
      const stage = row.kind as ReminderStage;
      const ended = stage === "access-ended";
      const submission = stage.startsWith("submission");
      const reported = row.request_status === "parent-reported-submitted";
      const day = (at: Date | string | number) =>
        new Date(at).toISOString().slice(0, 10);
      // Whether a new invoice would start practice now, for this address
      // and, once connected, its learner (the note's last line).
      const atLimit = await pendingAccessAtLimit(db, {
        accountId: row.account_id,
        email: row.parent_email,
        programId: offer.programId,
        learnerId: row.learner_id,
      });
      // What this invoice gives, said only where true for the learner.
      const access = await invoiceAccessWords(db, {
        email: row.parent_email,
        programId: offer.programId,
        learnerId: row.learner_id,
        activated: !!row.activated_at,
      });
      // A payment by the earlier of the invoice's own deadline and its fixed
      // period's end starts access again; only an invoice not reported
      // submitted ends its access before then. Shown only when that is
      // still days after the note can go.
      const term = fundedInvoiceTerm({
        createdAt: new Date(row.invoice_created_at).toISOString(),
        offer,
      });
      const payUntil = Math.min(
        new Date(row.invoice_expires_at).getTime(),
        term ? Date.parse(term.endsAt) : Infinity,
      );
      const payBy =
        !reported && payUntil > new Date(row.deadline_at).getTime()
          ? day(payUntil)
          : null;
      const compose = (limit: boolean, words: InvoiceAccessWords) =>
        ended
          ? invoiceAccessEndedMail({
              invoiceId: row.invoice_id,
              recipient: row.parent_email,
              endedOn: day(row.access_ends_at),
              payBy,
              reported,
              atLimit: limit,
              instructions: offer.instructions,
              programName: offer.programName,
              programId: offer.programId,
              destinationUrl: offer.destinationUrl,
              billingUrl,
              pdfBase64: row.pdf_base64,
            })
          : invoiceReminderMail({
              invoiceId: row.invoice_id,
              kind: submission ? "submission" : "processing",
              stage,
              access: words,
              recipient: row.parent_email,
              deadline: day(row.deadline_at),
              instructions: offer.instructions,
              programName: offer.programName,
              programId: offer.programId,
              destinationUrl: offer.destinationUrl,
              billingUrl,
              pdfBase64: row.pdf_base64,
            });
      const bound = (payload: object) =>
        row.delivery_binding ===
        digest({ transport: transport.binding, mail: payload });
      // A retry sends the words its first try sent, whichever they were.
      const mail =
        (row.delivery_binding
          ? [false, true]
              .flatMap((limit) =>
                (["now", "on-payment", "unstated"] as const).map((words) =>
                  retryPayload(compose(limit, words), bound),
                ),
              )
              .find(bound)
          : undefined) ?? retryPayload(compose(atLimit, access), bound);
      const binding = digest({ transport: transport.binding, mail });
      // No reminder while the learner has paid access (a plan, a gift, a
      // paid invoice, a school or a pilot): a paid family is never nagged.
      // The note goes only while nothing gives the learner access: not when
      // reporting submission extended it, nor beside paid access or another
      // invoice's.
      const learnerAccess = row.learner_id
        ? await learnerAccessNow(db, row.learner_id)
        : { any: false, paid: false };
      const accessContinues =
        learnerAccess.paid ||
        (ended &&
          (!row.learner_id ||
            row.grant_status !== "active" ||
            new Date(row.access_ends_at).getTime() > Date.now() ||
            learnerAccess.any));
      const unavailable =
        row.state === "cancelled" ||
        row.request_status === "cancelled" ||
        row.received_payment_at ||
        row.order_id ||
        row.revoked_at ||
        row.payment_imported ||
        new Date(row.deadline_at).getTime() <= Date.now() ||
        (ended ? !row.activated_at : submission ? reported : !reported);
      const reason = unavailable
        ? "invoice-unavailable"
        : accessContinues
          ? "access-continues"
          : row.passed
            ? "stage-passed"
            : row.delivery_binding && row.delivery_binding !== binding
              ? "binding-changed"
              : row.window_ended
                ? "retry-window-ended"
                : row.attempts >= 8
                  ? "attempts-exhausted"
                  : null;
      if (reason) {
        await db.query(
          "UPDATE amp_funding_invoice_reminders SET stopped_at=now(),stopped_reason=$3,lease_id=NULL,lease_until=NULL WHERE invoice_id=$1 AND kind=$2",
          [row.invoice_id, row.kind, reason],
        );
        return { stopped: true as const };
      }
      const lease = randomUUID();
      await db.query(
        `UPDATE amp_funding_invoice_reminders SET lease_id=$3,lease_until=now()+interval '2 minutes',attempts=attempts+1,
      first_dispatch_at=COALESCE(first_dispatch_at,clock_timestamp()),delivery_binding=COALESCE(delivery_binding,$4)
      WHERE invoice_id=$1 AND kind=$2`,
        [row.invoice_id, row.kind, lease, binding],
      );
      return { stopped: false as const, row, mail, lease };
    },
  );
  if (!claimed) return false;
  if (claimed.stopped) return true;
  const checkedAt = performance.now();
  // Recheck payment, submission and deletion after reserving a send. Neither a
  // stale job candidate nor an ambiguous provider retry can revive a reminder.
  const budget = await repository.transaction(
    "funding-reminder-delivery",
    async (db) => {
      await currentPolicy(db, policy);
      const row = (
        await db.query(
          `SELECT EXTRACT(EPOCH FROM (LEAST(m.lease_until,m.first_dispatch_at+interval '23 hours',m.deadline_at)-clock_timestamp()))*1000 AS remaining
      FROM amp_funding_invoice_reminders m JOIN amp_funding_invoice_intents i ON i.id=m.invoice_id
      LEFT JOIN amp_funding_requests r ON r.id=i.claimed_request_id
      JOIN amp_access_gifts g ON g.funding_invoice_id=i.id
      LEFT JOIN amp_grants gr ON gr.id=g.grant_id
      WHERE m.invoice_id=$1 AND m.kind=$2 AND m.lease_id=$3 AND m.stopped_at IS NULL
        AND i.parent_email=$4 AND i.state<>'cancelled' AND i.received_payment_at IS NULL
        AND r.order_id IS NULL AND (r.status IS NULL OR r.status<>'cancelled') AND g.revoked_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM amp_classwallet_payments p WHERE p.invoice_id=i.id AND p.stopped_at IS NULL)
        AND ((m.kind LIKE 'submission%' AND (r.status IS NULL OR r.status='prepared'))
          OR (m.kind LIKE 'processing%' AND r.status='parent-reported-submitted')
          OR (m.kind='access-ended' AND g.activated_at IS NOT NULL AND gr.status='active' AND gr.ends_at<=now()))`,
          [
            claimed.row.invoice_id,
            claimed.row.kind,
            claimed.lease,
            claimed.mail.recipient,
          ],
        )
      ).rows[0];
      if (!row)
        await db.query(
          "UPDATE amp_funding_invoice_reminders SET stopped_at=now(),stopped_reason='invoice-unavailable',lease_id=NULL,lease_until=NULL WHERE invoice_id=$1 AND kind=$2 AND lease_id=$3",
          [claimed.row.invoice_id, claimed.row.kind, claimed.lease],
        );
      return row ? Number(row.remaining) : 0;
    },
  );
  const remaining = Math.min(
    10000,
    budget - (performance.now() - checkedAt) - 2000,
  );
  if (remaining <= 0) return true;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let result: DeliveryResult;
  try {
    result = await Promise.race([
      transport.send(claimed.mail, { signal: controller.signal }),
      new Promise<DeliveryResult>((resolve) => {
        timer = setTimeout(() => {
          controller.abort();
          resolve({ kind: "unknown" });
        }, remaining);
      }),
    ]);
  } catch {
    result = { kind: "unknown" };
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
  if (
    result.kind === "accepted" &&
    (!result.receipt ||
      result.receipt.length > 500 ||
      /[\r\n]/.test(result.receipt))
  )
    result = { kind: "unknown" };
  if (result.kind === "rejected" && claimed.row.attempts > 0)
    result = { kind: "unknown" };
  await pool.query(
    `UPDATE amp_funding_invoice_reminders SET
    accepted_at=CASE WHEN $4='accepted' THEN now() ELSE NULL END,receipt=CASE WHEN $4='accepted' THEN $5 ELSE NULL END,
    stopped_at=CASE WHEN $4 IN ('rejected','conflict') OR ($4='unknown' AND attempts>=8) THEN now() ELSE NULL END,
    stopped_reason=CASE WHEN $4 IN ('rejected','conflict') THEN 'provider-' || $4 WHEN $4='unknown' AND attempts>=8 THEN 'attempts-exhausted' ELSE NULL END,
    available_at=now()+interval '5 minutes',lease_id=NULL,lease_until=NULL
    WHERE invoice_id=$1 AND kind=$2 AND lease_id=$3`,
    [
      claimed.row.invoice_id,
      claimed.row.kind,
      claimed.lease,
      result.kind,
      result.kind === "accepted" ? result.receipt : null,
    ],
  );
  return true;
}
