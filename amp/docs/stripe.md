# Annual web subscriptions

AMP's optional Stripe adapter sells monthly and annual subscriptions for one learner. Each payment grants access only for its paid period. Monthly access is not annual financing. It uses hosted Checkout for payment entry and the hosted customer portal for payment details and cancellation. Billing is disabled by default. Native in-app purchases and ESA funding use separate purchase channels; this adapter does not implement them.

The [parent annual purchase workspace](annual-purchase.md) calls `POST /api/v1/billing/checkout` with an authenticated parent token and `{learnerId, requestId, offerId}`. The offer fingerprint detects changes between price display and checkout. `requestId` is a UUID retained across retries of the same purchase. The returned URL opens hosted Checkout. Prices, customer IDs, redirects and subscription metadata are chosen by the server. The return page says payment is processing until the existing entitlement endpoint reports access. A successful browser redirect is not proof of payment.

`POST /api/v1/billing/portal` accepts an empty body and returns a hosted portal URL for the authenticated parent's stored customer. It remains accessible after consent withdrawal so a parent can cancel renewal. Cancellation takes effect at the end of the paid term. Failed renewal payments create no new license and do not revoke an already paid term.

## Merchant configuration

Install dependencies with `npm ci`, apply migrations with `npm run db:migrate`, and configure the commented `AMP_STRIPE_*` settings in `.env.example` through the deployment's secret manager. Do not put credentials in source control, browser environment variables or support tickets.

`AMP_STRIPE_SECRET_KEY` accepts a restricted key (`rk_test_`/`rk_live_`, preferred) or a standard secret key (`sk_test_`/`sk_live_`); its mode must match `AMP_STRIPE_MODE`. A restricted key needs read access to the account, products, prices, portal configurations, invoices, invoice payments, subscriptions, PaymentIntents, charges, refunds and credit notes, and write access to customers, Checkout Sessions, portal sessions and subscriptions (AMP ends a subscription whose running term was fully refunded, or whose first payment was definitively rejected).

The product's customer-facing text and the expected price set are declared in [`infra/stripe.ts`](../infra/stripe.ts) and applied per environment by `npm run infra -- stripe apply` ([external configuration](external-config.md#stripe-catalog)); that tool also needs Products: write. Use a dedicated Stripe annual product and an annual price and optional monthly price: recurring yearly or monthly, interval count one, licensed quantity one, fixed minor-unit amount and currency. Configure the customer portal to allow cancellation **at period end** and disable subscription updates. The adapter verifies the merchant account, mode, catalog and portal configuration before creating Checkout. The amount shown in fixtures is test data, not AMP pricing.

Checkout does not name payment methods: the Dashboard's payment-method settings (for example card, Link, Apple Pay and Google Pay) apply. A purchase-backed consent checkout is the exception: it offers only card (including card wallets) and Link, the methods [parent consent](parent-consent.md) accepts. Access follows only a paid invoice whose PaymentIntent succeeded and whose charge succeeded and was captured, so a method that settles later (such as a bank debit) grants nothing until `invoice.paid`. If that first payment never settles and the subscription becomes `incomplete_expired`, the checkout binding closes so the parent can purchase again. Receipts record the charge's Stripe payment-method type. Subscriptions use flexible billing mode.

Set `AMP_STRIPE_AUTOMATIC_TAX` explicitly. Configure prices as tax-exclusive. With automatic tax, Checkout requires a full billing address and saves it to the customer, and shows tax before payment. Invoice subtotal must match the configured price, while the settled total may include tax. Discounts, credits, prorations, trials, mixed payments, multiple invoice lines and catalog changes require a separate reviewed adapter policy; they are rejected for reconciliation. Set both `AMP_STRIPE_MONTHLY_PRICE_ID` and `AMP_STRIPE_MONTHLY_AMOUNT_MINOR` to offer monthly access. The monthly price must use the same product and currency as annual. Both are verified against Stripe before display and checkout. Monthly billing requires `AMP_PAYMENT_MONTHLY_DOCUMENT_PROFILE` to issue receipts; each profile must match its selected catalog identity. Use the exact configured price for renewals. Do not archive or change mappings without migrating existing subscription reconciliation. A list-price change follows [List price changes](#list-price-changes).

The SDK is pinned to Stripe 23 and API version `2026-09-30.endive`. Configure a webhook endpoint for `invoice.paid`, `charge.refunded`, `refund.created` and `refund.updated` at `/api/v1/billing/stripe/webhook`. Connect events and wrong-mode events are rejected. The exact raw JSON body is verified with the endpoint secret and a five-minute timestamp tolerance. The endpoint stores only routing identifiers, a payload hash and delivery metadata, then acknowledges; full invoice snapshots and payment details are not retained.

Live mode requires `AMP_STRIPE_LIVE_APPROVED=true`, a live key and all explicit merchant settings. Development authentication cannot enable live billing. This switch is an operational guard, not evidence that public-launch privacy, customer support, tax or payment onboarding requirements are complete. No test in this repository makes a real charge.

## List price changes

A Stripe price cannot be edited, so a new list price is a new Stripe price. Existing subscribers keep the price they bought. The repository records this in three places that change together:

1. [`infra/stripe.ts`](../infra/stripe.ts) declares the price being sold with a lookup key. `npm run infra -- stripe apply` creates it when it is missing ([external configuration](external-config.md#stripe-catalog)).
2. [`src/billing/stripe/retired-prices.ts`](../src/billing/stripe/retired-prices.ts) lists every earlier price with its interval and amount.
3. The environment's `AMP_STRIPE_*` settings and payment document profiles name the new price ids and amounts. Until they do, the API keeps selling the old prices.

Checkout always uses the price the settings name. When a settled invoice, a subscription item or a paid-period grant carries a retired price id instead, the API accepts it only at exactly that price's recorded amount, for the interval it was bought for, and builds the renewal receipt from the current document profile with that price and amount. Any other price id, or a retired price at a different amount, is a mapping failure that grants nothing and goes to review. Retired prices are not re-verified against Stripe, so archiving one never stops renewals. Keep them in the table for as long as a subscription on them can renew.

Switch-over order for an environment: deploy (apply creates the prices and prints the settings to change), update the settings in the environment's secret, then roll the API. After that, `stripe plan` shows nothing pending.

## Each additional child

One license covers one child, plus the parent's own practice free. Each additional child in the same family has its own price on the same product: $399 a year or $39 a month ([`infra/stripe.ts`](../infra/stripe.ts) `extraPrices`, lookup keys `amp-extra-year-39900` and `amp-extra-month-3900`).

A new checkout records which price it sells (`amp_stripe_checkouts.price_tier`, `full` or `extra`), chosen under the account lock when it is reserved (`StripeRepository.priceTier`):

- **Additional-child price:** a parent buys for a child while the same account has another, non-adult child with card-paid access: an active Stripe grant, or a Stripe subscription that has started and is not closed. A teacher buying a seat for a child enrolled in their family class (`teachesFamilySeat` in [`src/family/family-seat.ts`](../src/family/family-seat.ts)) always gets it. The child stays their own parent's; the order is the teacher's.
- **Full price:** everything else. Funded (`esa`), gift, pilot and adult access never count. A purchase before a learner exists (enrollment) is full price.
- **Nothing is re-priced.** A retry or a reopened checkout keeps the price it was reserved at. Renewals bill the subscription's own price, which reconciles at exactly its amount. A family whose first child's license ends keeps the additional child on the additional-child price.

The offer the parent saw is part of the check: `offerId` must be the offer for the price that checkout sells, or the request answers `offer_changed`. `/billing/prices` and `/billing/offer` return `extraOffers` beside `offers`, and `/billing/status/:learnerId` returns the learner's `tier`. The plan screens show "Each additional child: $399 a year" from `extraOffers`; the checkout screen shows the learner's price from their `tier`.

**Settings.** The six settings below are all or none (`stripe-extra` in [`infra/secrets.ts`](../infra/secrets.ts)). Until an environment has them, every child is sold the full price. The API refuses partial or mismatched values at startup.

| Setting                                      | Value                                                               |
| -------------------------------------------- | ------------------------------------------------------------------- |
| `AMP_STRIPE_EXTRA_PRICE_ID`                  | The `amp-extra-year-39900` price id                                 |
| `AMP_STRIPE_EXTRA_AMOUNT_MINOR`              | `39900`                                                             |
| `AMP_STRIPE_EXTRA_MONTHLY_PRICE_ID`          | The `amp-extra-month-3900` price id                                 |
| `AMP_STRIPE_EXTRA_MONTHLY_AMOUNT_MINOR`      | `3900`                                                              |
| `AMP_PAYMENT_EXTRA_DOCUMENT_PROFILE`         | The annual profile with that `priceId` and `unitAmountMinor: 39900` |
| `AMP_PAYMENT_EXTRA_MONTHLY_DOCUMENT_PROFILE` | The monthly profile with that `priceId` and `unitAmountMinor: 3900` |

Switch-over follows the list-price order: deploy (apply creates the prices and prints the ids to set), set the six settings, then roll the API. Keep them while any subscription renews on these prices.

## Delivery and reconciliation

Run `npm run billing:worker` from a scheduler at least once per minute with the same database and billing configuration as the API. Each invocation processes at most `AMP_STRIPE_WORKER_BATCH` events (default 20, maximum 100) and exits. SDK calls have ten-second timeouts and one network retry. Configure worker process time limits for this bounded workload. The worker CLI owns a four-connection pool and processes one event at a time; a pass refuses a pool with fewer than two connections or another active pass using the same pool. One connection holds the account/invoice locks while a second performs durable evidence or commerce writes. Run workers as separate processes with separate pools, not as parallel tasks inside the API pool.

The database inbox supports concurrent workers with five-minute leases. Failures use exponential backoff capped at one hour and move to `review` after ten attempts. Monitor pending age, processing leases, `review` count and worker failures. An HTTP 200 from the webhook means durable receipt, not completed fulfillment. Provider or database failures must not silently disappear into a log.

A worker retrieves the invoice, its paid InvoicePayment, successful PaymentIntent, captured Charge and successful refunds. It verifies the invoice's selected plan line and the original Checkout-to-subscription-to-customer binding before writing commerce events. Each invoice has one stable order identity; renewal invoices create distinct paid-period grants. Duplicate and out-of-order delivery cannot extend the term. Full successful refunds revoke that invoice's grant; the audit timestamp is the latest successful refund record's creation time, floored at invoice payment time (Stripe does not expose a distinct refund-success instant). pending refunds do not. If a refund is observed before payment delivery, the invoice never activates a grant. Partial successful refunds are recorded in `amp_stripe_invoice_evidence.partial_refund` for financial review and preserve access.

Review unresolved events by namespace and event ID using the Stripe Dashboard and internal database access. After correcting the underlying issue, an authorized operator may reset the reviewed inbox row to `pending`, clear its lease and reset attempts with an audit record. Do not invent replacement payment evidence or bypass a mapping failure. Refunds are initiated by authorized merchant staff in Stripe; this API does not expose a customer refund command.

Customer and checkout reservations are durable before remote calls. Remote creation uses stable Stripe idempotency keys. Unresolved creation older than 23 hours fails closed because Stripe may prune older idempotency keys. Reconcile the remote object before repairing its local mapping. An expired Checkout session is closed locally and returns `checkout_expired_retry_with_new_request`; the next explicit purchase needs a fresh request UUID. A completed subscription prevents duplicate purchase. Starting a replacement subscription after cancellation requires support reconciliation of the old binding; automatic replacement is not implemented.

Checkout and payment settlement hold an exclusive account advisory lock and checks current consent and learner ownership inside the transaction. Privacy withdrawal/deletion must acquire the matching exclusive `pg_advisory_xact_lock(hashtextextended(accountId,0))` before learner locks. Financial bindings intentionally do not cascade with learning-data deletion. The parent lifecycle service retains an opaque billing tombstone and cancellation access while removing the learner’s name and learning records.

## Verification

Run `npm test`, `npm run tsc`, and `npm run build`. Set `AMP_TEST_DATABASE_URL` to a disposable development PostgreSQL database and run `npm run test:db`. Integration tests create and remove randomly named schemas, leaving public tables intact. Stripe fixtures are synthetic; tests cover signature tampering, old signatures, account/mode mismatches, monthly and annual mapping failures, concurrent purchase retries, withdrawal, durable worker retry, duplicate invoices and refund-before-payment ordering.

Before enabling actual test-mode Checkout for parents, run an operator-owned Stripe sandbox smoke test with the configured merchant product, tax settings, portal and webhook endpoint. Confirm payment, renewal, cancellation, failed renewal and full refund in the ledger and entitlement view. Repository fixtures verify code behavior; they do not establish that a merchant's Stripe Dashboard configuration is correct.

Official references: [webhook signatures and delivery](https://docs.stripe.com/webhooks), [subscription events](https://docs.stripe.com/billing/subscriptions/webhooks), [Checkout sessions](https://docs.stripe.com/api/checkout/sessions/create), [InvoicePayments](https://docs.stripe.com/api/invoice-payment/object), and [customer portal](https://docs.stripe.com/customer-management).

Commerce imports use indexed per-order storage. Stripe passes its transaction client into the importer, so invoice binding and order/event/grant effects commit together without nested account-lock connections. Measured reconciliation throughput, database capacity and bounded worker concurrency are required before a large rollout.

The authenticated annual offer and owned learner status endpoints support the [parent web purchase workspace](annual-purchase.md). USD offer presentation is verified against the configured catalog. Browser return hints do not grant access; current and scheduled ledger licenses suppress duplicate purchases.

## Cancellation and refunds

Subscribe to `customer.subscription.updated` and `customer.subscription.deleted` in addition to invoice/refund events. Verified renewal and cancellation observations are retained in `amp_stripe_subscription_events`. The billing portal cancels a flexible-billing subscription by setting `cancel_at` to the period's end and leaves `cancel_at_period_end` false, so both are read (`src/billing/stripe/renewal.ts`); the stored `cancel_at_period_end` means "will not renew". Billing then says the plan ends and won't renew. **Renew plan** beside it opens the portal, where the parent can turn renewal back on until the plan's last day; AMP's key only reads subscriptions. Cancellation at period end preserves the invoice grant through its recorded end; a failed renewal creates no new access. Final cancellation, or an `incomplete_expired` subscription whose first payment never settled, closes the checkout binding so an unlicensed learner can purchase again.

Parents can request a refund through support within 30 days of payment. Authorized support issues the refund to the original payment method in Stripe. A purchase a scholarship program reimbursed is refunded to that program instead, never to the card ([refunds after reimbursement](commerce-experience.md#refunds-after-reimbursement)). Successful full refunds revoke only the corresponding invoice grant; partial refunds preserve access and retain financial evidence. A full refund of the term still running also ends the subscription in Stripe at once, with no proration and no invoice ([`refunded-plan.ts`](../src/billing/stripe/refunded-plan.ts)): nothing renews, and when Stripe reports the subscription deleted the learner can be bought for again. A full refund of an earlier, finished term and a partial refund leave the subscription running.

Checkout persists the selected interval. Retries cannot silently switch plans. An open checkout must expire before choosing a different plan. Paid invoice reconciliation verifies the selected price, amount, customer, subscription, quantity and term before granting access.

Access follows settled invoices without an unpaid grace period. While a renewal awaits finalization or payment, the parent sees “No current paid access” and can check access or billing. A late-settled invoice retains its original service dates and receipt; it never shifts the license period forward. Keep both configured price mappings while subscriptions or refund obligations exist. Disabling a sales route is not a migration for historical billing evidence.

## Purchase before learner enrollment

The [purchase consent workflow](parent-consent.md#purchase-backed-transaction-notification-method) accepts a parent acknowledgement and creates an adult-only checkout. Its receipt has no learner reference. Verified initial settlement creates consent and an account entitlement together; the learner is created afterward and the paid entitlement is assigned once. Existing learner purchases keep their consent and ownership checks. Account entitlements use the same annual/monthly price and term validation as learner grants.

Subscribe to `charge.dispute.created`, `charge.dispute.updated` and `charge.dispute.closed` for purchase-backed entitlements, in addition to invoice, refund and subscription events. A provider-confirmed dispute holds this entitlement for reconciliation and revokes assigned access without withdrawing consent. Closing a dispute does not automatically restore a held license. Payment and cancellation management stays available while an entitlement is unassigned.

Definitively rejected first enrollment payments queue renewal cancellation without proration or an additional invoice. The worker verifies the stored account, checkout, customer and subscription binding before cancellation. Each action has a stable idempotency key; ambiguous success is reconciled by retrieving the subscription. A failed action backs off independently and cannot starve later accounts. Cancellation never invents a refund or erases the original payment evidence. An already consented parent's withdrawal keeps the existing explicit billing-management semantics.
