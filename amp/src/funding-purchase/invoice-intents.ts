import { timelyClassWalletPayment } from "./timely-settlement.js";
import { activateGiftInTransaction } from "../access-grants/repository.js";
import {
  linkFundedVisitor,
  recordFundedParentStatus,
} from "../analytics/funded-journey.js";
import {
  eraseAccountAdClicks,
  invoiceAcquisitionSnapshot,
} from "../advertising/click-evidence.js";
import {
  fundedCampaignSchema,
  incrementFundedCampaign,
} from "../analytics/funded-campaign.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { PoolClient } from "pg";
import { fundingOfferMatchesSnapshot } from "./offer-terms.js";
import { fundedInvoiceTerm } from "./term.js";
import { pendingAccessUsedPrograms } from "./pending-access.js";
import { purchaseConsentSatisfied } from "../server/account-access.js";
import { FundingPurchaseRepository, fundingRequestRow } from "./repository.js";
import {
  availableOffers,
  FundingPurchaseError,
  studentBillingNameSchema,
  type FundingOffer,
  type FundingRequest,
} from "./contracts.js";
import {
  renderFundingQuotePdf,
  validateInvoiceStudentName,
} from "./quote-pdf.js";

export const createInvoiceIntentSchema = z.strictObject({
  offerId: z.string().min(1).max(120),
  offerRevision: z.string().min(1).max(120),
  parentEmail: z.string().trim().toLowerCase().email().max(254),
  studentBillingName: studentBillingNameSchema,
  idempotencyKey: z.string().uuid(),
});
export interface InvoiceIntent {
  id: string;
  offer: FundingOffer;
  createdAt: string;
  expiresAt: string;
  state: "prepared" | "claimed" | "cancelled";
  claimedRequestId: string | null;
  /** Sent means accepted by the email provider, not confirmed inbox delivery. */
  emailStatus?: "queued" | "sent" | "failed";
}
interface PrivateInvoiceIntent extends InvoiceIntent {
  parentEmail: string;
  studentBillingName: string;
  idempotencyKey: string;
}
function rowIntent(row: Record<string, any>): PrivateInvoiceIntent {
  return {
    id: row.id,
    offer: row.offer_snapshot,
    createdAt: new Date(row.created_at).toISOString(),
    expiresAt: new Date(row.expires_at).toISOString(),
    state: row.state,
    claimedRequestId: row.claimed_request_id,
    parentEmail: row.parent_email,
    studentBillingName: row.student_billing_name,
    idempotencyKey: row.idempotency_key,
  };
}
/** PDF rendering needs billing fields only. No learner or account is invented. */
export function invoiceDocument(
  intent: PrivateInvoiceIntent,
): Pick<
  FundingRequest,
  | "id"
  | "offer"
  | "createdAt"
  | "expiresAt"
  | "studentBillingName"
  | "learnerId"
> {
  return {
    id: intent.id,
    offer: intent.offer,
    createdAt: intent.createdAt,
    expiresAt: intent.expiresAt,
    studentBillingName: intent.studentBillingName,
    learnerId: "",
  };
}
export class FundingInvoiceRepository {
  constructor(readonly funding: FundingPurchaseRepository) {}
  offers(at = new Date()) {
    return availableOffers(this.funding.offers, at).filter(
      (o) => o.documentPolicy === "named-student-invoice",
    );
  }
  async create(
    input: unknown,
    at = new Date(),
    acquisition?: string,
    visitor?: string,
  ): Promise<PrivateInvoiceIntent> {
    const data = createInvoiceIntentSchema.parse(input);
    await validateInvoiceStudentName(data.studentBillingName);
    // A random key is not an ownership credential; exact billing fields are also
    // required for a retry. There is no public read-by-ID or email lookup.
    return this.funding.transaction(
      `invoice:${data.idempotencyKey}`,
      async (client) => {
        await client.query(
          "SELECT pg_advisory_xact_lock(hashtextextended($1,9))",
          [data.idempotencyKey],
        );
        const previous = await client.query(
          "SELECT * FROM amp_funding_invoice_intents WHERE idempotency_key=$1 FOR UPDATE",
          [data.idempotencyKey],
        );
        if (previous.rowCount) {
          const intent = rowIntent(previous.rows[0]);
          if (
            intent.parentEmail !== data.parentEmail ||
            intent.studentBillingName !== data.studentBillingName ||
            intent.offer.id !== data.offerId ||
            intent.offer.revision !== data.offerRevision
          )
            throw new FundingPurchaseError(409, "idempotency_payload_mismatch");
          if (
            intent.state !== "prepared" ||
            Date.parse(intent.expiresAt) <= at.getTime()
          )
            throw new FundingPurchaseError(409, "invoice_unavailable");
          await linkFundedVisitor(client, intent, "guest_invoice", visitor);
          return intent;
        }
        await client.query(
          "SELECT pg_advisory_xact_lock(hashtextextended($1,10))",
          [data.parentEmail],
        );
        const recent = await client.query(
          "SELECT 1 FROM amp_funding_invoice_intents WHERE parent_email=$1 AND created_at>$2::timestamptz-interval '1 hour' LIMIT 5",
          [data.parentEmail, at.toISOString()],
        );
        if (recent.rowCount === 5)
          throw new FundingPurchaseError(429, "invoice_email_limit");
        const offer = this.offers(at).find(
          (o) => o.id === data.offerId && o.revision === data.offerRevision,
        );
        if (!offer) throw new FundingPurchaseError(409, "offer_unavailable");
        const expiresAt = new Date(
          Math.min(at.getTime() + 30 * 86400000, Date.parse(offer.validUntil)),
        );
        let attribution: Awaited<
          ReturnType<typeof invoiceAcquisitionSnapshot>
        > = null;
        await client.query("SAVEPOINT invoice_acquisition");
        try {
          attribution = await invoiceAcquisitionSnapshot(
            client,
            acquisition,
            offer,
            at,
          );
          await client.query("RELEASE SAVEPOINT invoice_acquisition");
        } catch {
          await client.query("ROLLBACK TO SAVEPOINT invoice_acquisition");
          await client.query("RELEASE SAVEPOINT invoice_acquisition");
          console.warn("Invoice acquisition snapshot unavailable");
        }
        const result = await client.query(
          `INSERT INTO amp_funding_invoice_intents(id,idempotency_key,parent_email,student_billing_name,offer_snapshot,created_at,expires_at,acquisition_journey_id,campaign_attribution) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
          [
            randomUUID(),
            data.idempotencyKey,
            data.parentEmail,
            data.studentBillingName,
            JSON.stringify(offer),
            at.toISOString(),
            expiresAt.toISOString(),
            attribution?.journeyId ?? null,
            attribution?.labels ? JSON.stringify(attribution.labels) : null,
          ],
        );
        const intent = rowIntent(result.rows[0]);
        await client.query(
          `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,claim_by,funding_invoice_id)
           VALUES($1,$2,1,'funded-pending',$3,$4,$3)`,
          [
            randomUUID(),
            intent.parentEmail,
            intent.id,
            new Date(
              Math.min(
                at.getTime() + 14 * 86400000,
                Date.parse(intent.expiresAt),
                Date.parse(
                  fundedInvoiceTerm(intent)?.endsAt ?? intent.expiresAt,
                ),
              ),
            ).toISOString(),
          ],
        );
        const pdf = Buffer.from(
          await renderFundingQuotePdf(invoiceDocument(intent)),
        ).toString("base64");
        await client.query(
          "INSERT INTO amp_funding_invoice_outbox(invoice_id,pdf_base64) VALUES($1,$2)",
          [intent.id, pdf],
        );
        await linkFundedVisitor(client, intent, "guest_invoice", visitor);
        return intent;
      },
    );
  }
  /** Trusted reconciliation seam deliberately excludes billing PII. */
  async readInvoiceIntent(id: string): Promise<InvoiceIntent | null> {
    const result = await this.funding.pool.query(
      "SELECT * FROM amp_funding_invoice_intents WHERE id=$1",
      [id],
    );
    if (!result.rowCount) return null;
    const {
      parentEmail: _email,
      studentBillingName: _name,
      idempotencyKey: _key,
      ...intent
    } = rowIntent(result.rows[0]);
    return intent;
  }
  /** An invoice is made out to an email and found by it, so its paid access
   * goes only to an account that has confirmed that address. Without this,
   * signing up with a parent's address would take their program-funded
   * invoice. This binds the invoice to its parent; it is not consent. */
  private async verifiedEmail(
    client: PoolClient,
    account: string,
  ): Promise<string> {
    if (!account.startsWith("amp|"))
      throw new FundingPurchaseError(403, "confirmed_parent_email_required");
    const user = await client.query(
      'SELECT email,"emailVerified" FROM amp_auth_users WHERE id=$1 FOR SHARE',
      [account.slice(4)],
    );
    if (user.rows[0]?.emailVerified !== true)
      throw new FundingPurchaseError(403, "confirmed_parent_email_required");
    return z.string().trim().toLowerCase().email().parse(user.rows[0].email);
  }
  async list(account: string) {
    return (await this.history(account)).invoices;
  }
  /** The account's invoices, and the programs whose access while they pay
   * the account (or its address) has already had: an invoice for one of
   * those starts practice only once the program pays. One read, so the pay
   * sheet says what its invoice gives before it shows it. */
  async history(account: string) {
    return this.funding.transaction(account, async (client) => {
      const email = await this.verifiedEmail(client, account);
      return {
        invoices: await this.listed(client, account, email),
        pendingAccessUsed: await pendingAccessUsedPrograms(client, {
          accountId: account,
          email,
        }),
      };
    });
  }
  private async listed(client: PoolClient, account: string, email: string) {
    const rows = await client.query(
      `SELECT i.*,r.status AS request_status,o.invoice_id AS email_invoice_id,
         o.accepted_at AS email_accepted_at,o.stopped_at AS email_stopped_at
         FROM amp_funding_invoice_intents i
         LEFT JOIN amp_funding_requests r ON r.id=i.claimed_request_id
         LEFT JOIN amp_funding_invoice_outbox o ON o.invoice_id=i.id
         WHERE i.parent_email=$1 AND (i.claimed_account_id IS NULL OR i.claimed_account_id=$2)
           AND i.state<>'cancelled' ORDER BY i.created_at DESC LIMIT 100`,
      [email, account],
    );
    const intents = [];
    for (const row of rows.rows) {
      const intent = rowIntent(row);
      const payment =
        row.received_payment_at && row.request_status !== "cancelled"
          ? await timelyClassWalletPayment(client, intent)
          : null;
      const paymentVerified =
        !!payment &&
        this.offers(new Date(payment.settledAt)).some((offer) =>
          fundingOfferMatchesSnapshot(offer, intent.offer),
        );
      const emailStatus: InvoiceIntent["emailStatus"] = row.email_invoice_id
        ? row.email_accepted_at
          ? "sent"
          : row.email_stopped_at
            ? "failed"
            : "queued"
        : undefined;
      intents.push({
        ...intent,
        paymentVerified,
        ...(emailStatus ? { emailStatus } : {}),
      });
    }
    return intents;
  }
  async discard(account: string, id: string): Promise<void> {
    await this.funding.transaction(account, async (client) => {
      const email = await this.verifiedEmail(client, account);
      const result = await client.query(
        "UPDATE amp_funding_invoice_intents SET state='cancelled' WHERE id=$1 AND parent_email=$2 AND claimed_request_id IS NULL AND received_payment_at IS NULL AND state='prepared' RETURNING id",
        [id, email],
      );
      if (!result.rowCount)
        throw new FundingPurchaseError(409, "invoice_cannot_discard");
      await client.query(
        "UPDATE amp_access_gifts SET revoked_at=COALESCE(revoked_at,now()) WHERE funding_invoice_id=$1",
        [id],
      );
      await recordFundedParentStatus(client, id, "cancelled", new Date());
    });
  }
  async claim(
    account: string,
    id: string,
    learnerId: string,
    at = new Date(),
    attributionAllowed = true,
  ): Promise<FundingRequest> {
    return this.funding.transaction(
      account,
      async (client) => {
        const email = await this.verifiedEmail(client, account);
        // The invoice's learner takes its access on the basis they already
        // learn on (an adult, 13 or older, the restricted basis, or consent):
        // no consent step for a funded invoice (16 CFR 312.5(c)(7)).
        if (!(await purchaseConsentSatisfied(client, account, learnerId)))
          throw new FundingPurchaseError(403, "verified_consent_required");
        const pendingGift = (
          await client.query(
            "SELECT id FROM amp_access_gifts WHERE funding_invoice_id=$1",
            [id],
          )
        ).rows[0];
        const learner = await client.query(
          "SELECT id FROM amp_learners WHERE id=$1 AND account_id=$2 AND deleted_at IS NULL AND NOT simulation FOR SHARE",
          [learnerId, account],
        );
        if (!learner.rowCount)
          throw new FundingPurchaseError(404, "learner_not_found");
        // Match retention's journey -> invoice lock order. Reserve an anonymous
        // journey only after the authenticated parent and learner are verified.
        let retainedJourney: string | null = null;
        let withdrawn = false;
        let acquisitionFailed = false;
        await client.query("SAVEPOINT invoice_claim_acquisition");
        try {
          const withdrawals = await client.query<{
            provider: "google" | "meta";
          }>(
            "SELECT provider FROM amp_ad_collection_withdrawals WHERE account_id=$1",
            [account],
          );
          withdrawn = withdrawals.rows.length > 0;
          if (attributionAllowed) {
            const journey = (
              await client.query(
                `SELECT j.id FROM amp_ad_click_journeys j
             JOIN amp_funding_invoice_intents i ON i.acquisition_journey_id=j.id
             WHERE i.id=$1 AND i.parent_email=$2 AND i.state='prepared'
               AND (j.account_id IS NULL OR j.account_id=$3) AND j.expires_at>clock_timestamp()
             FOR UPDATE OF j`,
                [id, email, account],
              )
            ).rows[0];
            if (journey) {
              retainedJourney = journey.id;
              await client.query(
                "UPDATE amp_ad_click_journeys SET account_id=$2 WHERE id=$1 AND account_id IS NULL",
                [retainedJourney, account],
              );
              for (const { provider } of withdrawals.rows)
                await eraseAccountAdClicks(client, account, provider);
            }
          }
          await client.query("RELEASE SAVEPOINT invoice_claim_acquisition");
        } catch {
          await client.query("ROLLBACK TO SAVEPOINT invoice_claim_acquisition");
          await client.query("RELEASE SAVEPOINT invoice_claim_acquisition");
          retainedJourney = null;
          acquisitionFailed = true;
          console.warn("Invoice acquisition claim unavailable");
        }
        const rows = await client.query(
          "SELECT * FROM amp_funding_invoice_intents WHERE id=$1 AND parent_email=$2 FOR UPDATE",
          [id, email],
        );
        if (!rows.rowCount)
          throw new FundingPurchaseError(404, "invoice_not_found");
        const intent = rowIntent(rows.rows[0]);
        if (!attributionAllowed || acquisitionFailed)
          await client.query(
            "UPDATE amp_funding_invoice_intents SET acquisition_journey_id=NULL,campaign_attribution=NULL WHERE id=$1",
            [id],
          );
        if (intent.state === "claimed") {
          const existing = await client.query(
            "SELECT * FROM amp_funding_requests WHERE id=$1 AND account_id=$2 AND learner_id=$3",
            [id, account, learnerId],
          );
          if (!existing.rowCount)
            throw new FundingPurchaseError(409, "invoice_already_claimed");
          return fundingRequestRow(existing.rows[0]);
        }
        const expired = Date.parse(intent.expiresAt) <= at.getTime();
        const payment = expired
          ? await timelyClassWalletPayment(client, intent)
          : null;
        if (intent.state !== "prepared" || (expired && !payment))
          throw new FundingPurchaseError(409, "invoice_unavailable");
        if (
          !this.offers(payment ? new Date(payment.settledAt) : at).some((o) =>
            fundingOfferMatchesSnapshot(o, intent.offer),
          )
        )
          throw new FundingPurchaseError(409, "offer_unavailable");
        const attribution =
          retainedJourney !== null &&
          retainedJourney === rows.rows[0].acquisition_journey_id;
        const labels =
          attribution && !withdrawn ? rows.rows[0].campaign_attribution : null;
        const result = await client.query(
          `INSERT INTO amp_funding_requests(id,account_id,learner_id,idempotency_key,offer_id,offer_revision,offer_snapshot,created_at,expires_at,student_billing_name,campaign_attribution) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
          [
            id,
            account,
            learnerId,
            intent.idempotencyKey,
            intent.offer.id,
            intent.offer.revision,
            JSON.stringify(intent.offer),
            intent.createdAt,
            intent.expiresAt,
            intent.studentBillingName,
            null,
          ],
        );
        if (labels) {
          await client.query("SAVEPOINT invoice_campaign");
          try {
            await client.query(
              "UPDATE amp_funding_requests SET campaign_attribution=$2 WHERE id=$1",
              [id, JSON.stringify(fundedCampaignSchema.parse(labels))],
            );
            await incrementFundedCampaign(
              client,
              labels,
              "request_prepared",
              intent.createdAt,
            );
            await client.query("RELEASE SAVEPOINT invoice_campaign");
            result.rows[0].campaign_attribution = labels;
          } catch {
            await client.query("ROLLBACK TO SAVEPOINT invoice_campaign");
            await client.query("RELEASE SAVEPOINT invoice_campaign");
            console.warn("Invoice campaign binding unavailable");
          }
        }
        await client.query(
          "UPDATE amp_funding_invoice_intents SET state='claimed',claimed_account_id=$2,claimed_request_id=id WHERE id=$1",
          [id, account],
        );
        if (pendingGift && !expired)
          await activateGiftInTransaction(client, account, learnerId, {
            giftId: pendingGift.id,
            fundingInvoiceId: id,
          });
        return fundingRequestRow(result.rows[0]);
      },
      true,
    );
  }
}
