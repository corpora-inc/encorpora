# Paid purchase records

AMP can preserve verified Stripe annual-payment facts and let the purchasing parent download a paid purchase record and linked refund observations. These records are distinct from unpaid funding quotes. A record does not establish tax eligibility, program approval, or permission to learn.

The supported document scope is one annual USD product, quantity one, paid through the configured merchant’s captured Stripe payment. Tax-exclusive amounts and inclusive/exclusive tax components must reconcile exactly. Discounts, shipping charges, customer-credit balances, credit notes, invoice revisions, unsupported currencies, missing tax fields, or conflicting historical facts place the document under review. No proportional tax refund is invented from a cash refund.

## Purchase-time identity

`AMP_PAYMENT_DOCUMENT_PROFILE` is an optional JSON configuration consumed with the Stripe configuration. It must match the merchant account, test/live mode, product, price, SKU, currency, and unit amount. Its fields are defined by `documentProfileSchema` in `src/billing/evidence/contracts.ts`:

- A version and actual review timestamp.
- The seller’s legal name, postal address, support email, support URL, and privacy URL.
- A truthful product title and description.
- The exact merchant/catalog identifiers and USD unit amount.

Use reviewed business records and deployed public URLs. There is no default Corpora address, commercial price, or seller identity. The standard PDF font supports a bounded Western character set; unsupported text fails validation rather than being replaced. Synthetic profiles in tests are not merchant configuration.

The profile is copied into a new checkout reservation and cannot be changed on that reservation. Changing configuration does not rewrite an existing purchase or renewal. A new renewal invoice requires its reviewed profile to match the stored contract; absent or changed configuration places issuance under review while retaining verified cash facts. Invoice creation versus renewal comes from the provider’s billing reason, not delivery order. Contract migration is not automatic. Orders without a purchase-time profile cannot receive a retrospectively invented seller identity. A historical reconciliation process requires separately verified evidence and is outside this interface. An existing open reservation without a profile must be resolved through its purchase provider.

Missing profile configuration disables document issuance for new reservations; it does not fabricate missing records or enable Stripe checkout. Stripe’s independent live-billing and deployment controls apply. Tests use signed synthetic events and mocked provider resources; they do not move money or send mail.

## Payment and refund evidence

The signed webhook inbox identifies the event. The worker independently retrieves the invoice, subscription, payment, captured charge, and bounded refund history from the configured Stripe account. It serializes a second authoritative refresh with account and invoice locks before recording monetary observations. Webhook delivery order is not treated as financial truth.

The invoice baseline is immutable. Refund identities, amounts, currency, charge binding, and provider creation times are preserved. Append-only observations record status changes; only refunds currently marked `succeeded` reduce net recorded payment. A successful refund can later fail. Its correction retains the earlier observation and does not automatically reactivate learning access. Provider creation time is not a bank completion timestamp. Exact unchanged observations do not create duplicate adjustments.

Credit-note notifications create an immutable invoice-level reconciliation hold even when the payment record does not exist or a provider lookup fails. Voiding a credit note or receiving a later paid event does not erase that hold. Baseline and refund-history collisions also require review. This slice has no automatic hold-release or credit-note reconciliation command; document downloads stay unavailable for held records.

Financial evidence commits independently of successful access projection using a database savepoint. A previously unseen activation requires effective consent and a learner that has not been deleted. A paid purchase is not lost when activation is held: the evidence persists and the durable worker can retry after valid re-consent. Refund processing and exact activation replays do not require new consent. A deleted learner requires operator reconciliation; its financial identity does not create a new learner. General commerce ownership remains distinct from the authorization required to learn.

## Parent access and retention

Web Parent Account → Access → Purchases & records → Payment records lists owned records, with cursor pagination for older purchases. The parent can download a paid purchase PDF and individual refund-observation adjustments. The current paid record identifies its last verified observation time; it is not a promise of real-time bank settlement. Pending, failed, and canceled refunds are distinguished from successful refunds. Test documents prominently state that no money moved.

Identity authentication and account ownership apply to each list and download query. Consent withdrawal does not remove the parent’s financial records. Learning-data deletion removes the learner profile name and keeps the financial binding and opaque learner reference in these payment records. Separately, a student name required on a funded invoice linked to a verified order remains with that invoice under financial retention, and a student name a parent saved for a card payment remains with that payment record. Family data export includes the retained payment facts, saved student names, observations, and reconciliation references. Downloads are private, `no-store` attachments without public bearer links. The API reads retained facts without requiring current Stripe credentials.

Native family controls direct parents to the configured web app; native purchase and document-download endpoints are not exposed. The documents do not include a parent’s tax identifier, tax return, card details, or agency eligibility evidence. They may not satisfy a program that requires a different invoice format or additional proof of delivery. No application or reimbursement is submitted by downloading a record.

## Receipts for reimbursement

Programs that reimburse a card purchase ([commerce](commerce-experience.md#card-purchases-a-program-reimburses)) want the student's name, an invoice number and proof of payment on one unaltered document. The paid receipt prints:

- **Student name**: billing data the parent saves once for that payment, on the receipt screen (`PUT /api/v1/payments/:id/student-name`). It has no button of its own: **Save name and download** saves the name typed there and then downloads the receipt with it. It is stored on the payment record (`student_name`, migration 0171), checked against the PDF font before it is saved, and fixed after: the same name again succeeds, another is refused (`student_name_fixed`), and the table's trigger refuses any other change. Each payment has its own name; a renewal's screen starts from the name saved for the same learner. A program whose `requiredFields` include `learnerName` (the key predates the label) refuses a download until a name is saved.
- **Invoice number**: Stripe's invoice number, captured from the finalized invoice into the baseline of payments recorded from now on. A baseline stored before it has none and never gains one on replay; its receipt labels the Stripe invoice ID as the invoice number.
- **Card transaction ID**: the Stripe charge ID (`Transaction ID` for other methods).

A paid receipt for one item is one page, and so is one with a refund. It reads as an invoice, in the app's palette:

- **Header:** the AMP wave and name, the title with a PAID marker, and the invoice number and date paid at the right.
- **Parties:** the seller at the left; the student name (large) and the paying customer at the right.
- **Line item:** a table (Description, Qty, Amount): the item title, then its description, SKU and purchased term in small type.
- **Totals:** on the amount column: subtotal, tax, discounts and fees (always $0.00 on a verified invoice), a rule, then Total paid (USD). With refunds, successful refunds and net recorded payment follow.
- **Payment panel:** payment method, billing name, card transaction ID and date paid, on a tint.
- **Small print:** reference IDs, when the facts were recorded, what refund statuses mean, support links and disclaimers, at the foot of the last page.

Labels keep their words as written ("Student name", "Invoice number", "Card transaction ID", "Total paid (USD)"), so a reviewer's search finds them. Widths are measured without kerning, as pdf-lib draws, so every amount ends on one edge. Many refunds run onto more pages.

Every input is a stored fact, so each download of a record is byte-identical: the document's "as of" time is when its facts last changed (the latest observation), not the record's verification time, which moves on every webhook replay. Times print in UTC; the payer's time zone is not part of the record, and printing in the reader's zone would change the document between downloads.

**Correcting a student name.** Support verifies the request with the account owner, then, in one transaction:

```sql
BEGIN;
SET LOCAL amp.payment_student_name_correction = 'support';
UPDATE amp_payment_records
   SET student_name = '<corrected name>', student_name_recorded_at = clock_timestamp()
 WHERE id = '<payment record id>' AND account_id = '<account id>';
COMMIT;
```

The corrected name must pass the same font check (`studentNameSchema`). Tell the parent that receipts downloaded before the correction carry the old name.

## Verification

Run `npm test`, `npm run tsc`, `npm run build`, the dedicated-database suite with `AMP_TEST_DATABASE_URL`, and `npm run test:payment-ui`. The payment fixture verifies raw webhook signatures with a synthetic seller and mocked provider objects, immutable snapshots, monetary reconciliation, refunds and later failures, credit-note-first ordering, ownership, pagination, and held activation. The browser proof extracts actual PDF text, checks text bounds, rasterizes the PDF, and exercises compact screens, identity changes, downloads, and family return focus. Poppler tools (`pdfinfo`, `pdftotext`, `pdftoppm`) are required for that proof.

Stripe’s primary references describe [payment receipts](https://docs.stripe.com/receipts), [refund status and failures](https://docs.stripe.com/refunds), and [invoice amount fields](https://docs.stripe.com/api/invoices/object). These integration references do not establish government-program eligibility.

Database integration checks require a dedicated fixture database, such as
`amp_paid_evidence_1031`, through `AMP_TEST_DATABASE_URL`. The `test:db` runner
rejects the shared `/amp` preview before starting tests. This guard is specific
to the test runner; `db:migrate` retains its deployment behavior. Directly running
an individual integration file bypasses the runner guard and must use the same
dedicated fixture target.
