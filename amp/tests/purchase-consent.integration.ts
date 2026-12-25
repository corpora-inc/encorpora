import { syntheticDocumentProfile } from "./payment-evidence-fixtures.js";
import { paymentHistory } from "../src/billing/evidence/repository.js";
import { purgeConsentRecords } from "../src/parent-consent/lifecycle.js";
import { ConsentRepository } from "../src/parent-consent/repository.js";
import { ConsentSecrets } from "../src/parent-consent/crypto.js";
import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import Fastify from "fastify";
import { migrate } from "../scripts/migrate.js";
import { config as base, payment as basePayment } from "./stripe-fixtures.js";
import { consentFixture } from "./parent-consent.fixture.js";
import { installConsentPolicy } from "../src/parent-consent/policy.js";
import { noticeDigest } from "../src/parent-consent/crypto.js";
import { learningConsentActive } from "../src/server/account-access.js";
import { FamilyRepository } from "../src/family/repository.js";
import { StripeRepository } from "../src/billing/stripe/repository.js";
import { StripeGateway } from "../src/billing/stripe/gateway.js";
import { StripeBilling } from "../src/billing/stripe/service.js";
import { claimEnrollment } from "../src/billing/stripe/enrollment.js";
import { registerStripeRoutes } from "../src/billing/stripe/routes.js";
import {
  annualOffer,
  cardPaymentConfirming,
} from "../src/billing/stripe/purchase.js";
import { registerFundingPurchaseRoutes } from "../src/funding-purchase/routes.js";
import { testFundingOffer } from "./funding-purchase.fixture.js";
import { accountSummary } from "../src/account/repository.js";
import { enrollmentViewSchema } from "../src/billing/stripe/enrollment-contracts.js";
import type { AnnualPayment } from "../src/billing/stripe/model.js";
import { recordEventBatch } from "../src/analytics/repository.js";

const enabled = { skip: !process.env.AMP_TEST_DATABASE_URL };
async function fixture(
  run: (f: Awaited<ReturnType<typeof setup>>) => Promise<void>,
) {
  const url = process.env.AMP_TEST_DATABASE_URL!;
  const schema = `purchase_consent_${randomUUID().replaceAll("-", "")}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  const scoped = new URL(url);
  scoped.searchParams.set("options", `-c search_path=${schema}`);
  const pool = new Pool({ connectionString: scoped.href, max: 8 });
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(scoped.href);
    await run(await setup(pool));
  } finally {
    await pool.end();
    await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    await admin.end();
  }
}
async function setup(pool: Pool) {
  const policy = {
    ...consentFixture,
    review: { ...consentFixture.review, paymentNotificationsReviewed: true },
    notice: { ...consentFixture.notice, version: base.consentPolicyVersion },
  };
  await installConsentPolicy(pool, policy);
  const config = {
    ...base,
    documentProfile: syntheticDocumentProfile,
    monthlyDocumentProfile: {
      ...syntheticDocumentProfile,
      priceId: "price_monthly",
      unitAmountMinor: 1200,
    },
    monthlyPriceId: "price_monthly",
    monthlyAmountMinor: 1200,
  };
  const repository = new StripeRepository(pool, config, policy);
  const gateway = new StripeGateway(config);
  const billing = new StripeBilling(repository, gateway);
  const family = new FamilyRepository(pool);
  const payments = new Map<string, AnnualPayment>();
  const sessions = new Map<
    string,
    {
      status: "open" | "complete" | "expired";
      subscriptionId?: string;
      url: string | null;
    }
  >();
  let created = 0;
  const cancellations = new Set<string>();
  gateway.verifyMerchant =
    gateway.verifyCatalog =
    gateway.verifyPortal =
      async () => {};
  gateway.createCustomer = async (id) => `cus_${id}`;
  gateway.createCheckout = async (id) => {
    created++;
    sessions.set(`cs_${id}`, {
      status: "open",
      url: `https://checkout.stripe.test/${id}`,
    });
    return { id: `cs_${id}`, url: `https://checkout.stripe.test/${id}` };
  };
  gateway.checkoutStatus = async (id) => sessions.get(id)!;
  gateway.client.checkout.sessions.expire = async (id) => {
    const session = sessions.get(id)!;
    assert.equal(session.status, "open");
    assert.equal(session.subscriptionId, undefined);
    sessions.set(id, { status: "expired", url: null });
    return {
      id,
      status: "expired",
      livemode: false,
      subscription: null,
    } as never;
  };
  gateway.annualPayment = async (id) => {
    const p = payments.get(id);
    if (!p) throw new Error("unsettled");
    return {
      ...p,
      financial: {
        kind: "verified",
        observation: {
          invoiceReason: p.invoiceReason as
            "subscription_create" | "subscription_cycle",
          preTaxMinor: p.subtotal,
          paidMinor: p.paid,
          currency: "usd",
          tax: [],
          refunds: p.fullRefundAt
            ? [
                {
                  id: "re_fixture",
                  chargeId: p.chargeId,
                  amountMinor: p.paid,
                  currency: "usd",
                  created: p.fullRefundAt,
                  status: "succeeded",
                },
              ]
            : [],
          paymentMethod: p.paymentMethod,
        },
      },
      refunded: p.fullRefundAt !== undefined,
      partialRefund: false,
    };
  };
  gateway.portal = async () => "https://billing.stripe.test/manage";
  gateway.client.subscriptions.retrieve = async (id) => {
    const payment = [...payments.values()].find(
      (p) => p.subscriptionId === id,
    )!;
    return {
      id,
      livemode: false,
      customer: payment.customerId,
      metadata: { amp_checkout_id: payment.checkoutId },
      status: cancellations.has(id) ? "canceled" : "active",
    } as never;
  };
  gateway.client.subscriptions.cancel = async (id, options) => {
    assert.deepEqual(options, { invoice_now: false, prorate: false });
    cancellations.add(id);
    return { id, status: "canceled" } as never;
  };
  const acknowledge = {
    noticeDigest: noticeDigest(policy),
    parentAttestation: true as const,
  };
  async function checkout(
    account = "parent",
    interval: "year" | "month" = "year",
  ) {
    await billing.checkout(account, null, randomUUID(), interval, acknowledge);
    return (
      await pool.query(
        "SELECT * FROM amp_stripe_checkouts WHERE account_id=$1 ORDER BY created_at DESC LIMIT 1",
        [account],
      )
    ).rows[0];
  }
  function settle(
    checkout: { id: string; customer_id: string; billing_interval: string },
    overrides: Partial<AnnualPayment> = {},
  ) {
    const now = Math.floor(Date.now() / 1000);
    const monthly = checkout.billing_interval === "month";
    const payment = {
      ...basePayment,
      invoiceId: `in_${checkout.id}`,
      chargeId: `ch_${checkout.id}`,
      subscriptionId: `sub_${checkout.id}`,
      checkoutId: checkout.id,
      customerId: checkout.customer_id,
      periodStart: now,
      paidAt: now,
      periodEnd: now + (monthly ? 30 : 365) * 86400,
      paymentMethod: "card",
      invoiceReason: "subscription_create",
      ...(monthly
        ? { priceId: config.monthlyPriceId, paid: 1200, subtotal: 1200 }
        : {}),
      ...overrides,
    };
    payments.set(payment.invoiceId, payment);
    sessions.set(`cs_${checkout.id}`, {
      status: "complete",
      subscriptionId: payment.subscriptionId,
      url: null,
    });
    return payment;
  }
  async function deliver(payment: AnnualPayment, type = "invoice.paid") {
    await repository.enqueue({
      eventId: randomUUID(),
      type,
      objectId: payment.invoiceId,
      created: payment.paidAt,
      hash: "fixture",
    });
    return billing.runBatch();
  }
  async function active(account = "parent") {
    return repository.transaction(account, (client) =>
      learningConsentActive(client, account),
    );
  }
  async function learner(id = "child", account = "parent") {
    await pool.query(
      "INSERT INTO amp_learners(id,account_id,name) VALUES($1,$2,'Fixture')",
      [id, account],
    );
  }
  return {
    pool,
    policy,
    config,
    repository,
    gateway,
    billing,
    family,
    payments,
    sessions,
    acknowledge,
    checkout,
    settle,
    deliver,
    active,
    learner,
    cancellations,
    created: () => created,
  };
}

for (const enrollment of [true, false])
  test(
    `switching an abandoned ${enrollment ? "enrollment" : "learner"} checkout expires its old session, preserving completed payments and retry safety`,
    enabled,
    () =>
      fixture(async (f) => {
        async function open(
          account: string,
          interval: "year" | "month",
          requestId = randomUUID(),
        ) {
          const learnerId = enrollment ? null : `${account}-adult`;
          if (learnerId)
            await f.pool.query(
              "INSERT INTO amp_learners(id,account_id,name,adult) VALUES($1,$2,'Adult',true) ON CONFLICT DO NOTHING",
              [learnerId, account],
            );
          await f.billing.checkout(
            account,
            learnerId,
            requestId,
            interval,
            enrollment ? f.acknowledge : undefined,
            undefined,
            undefined,
            annualOffer(f.config, interval).id,
          );
          return (
            await f.pool.query(
              "SELECT * FROM amp_stripe_checkouts WHERE account_id=$1 AND NOT closed",
              [account],
            )
          ).rows[0];
        }
        const originalRequest = randomUUID();
        const original = await open("switch", "year", originalRequest);
        const [monthly, same] = await Promise.all([
          open("switch", "month"),
          open("switch", "month"),
        ]);
        assert.equal(monthly.id, same.id);
        assert.notEqual(monthly.id, original.id);
        assert.equal(f.sessions.get(original.session_id)?.status, "expired");
        assert.equal(
          f.created(),
          2,
          "simultaneous plan changes share one replacement",
        );
        const annual = await open("switch", "year");
        assert.equal(f.sessions.get(monthly.session_id)?.status, "expired");
        assert.equal(f.created(), 3);
        await assert.rejects(
          open("switch", "year", originalRequest),
          /checkout_request_conflict/,
        );
        f.settle(annual);
        await assert.rejects(
          open("switch", "month"),
          /subscription_already_started/,
        );
        assert.equal(f.created(), 3, "completed payment is never replaced");

        const race = await open("race", "year");
        const expire = f.gateway.client.checkout.sessions.expire;
        f.gateway.client.checkout.sessions.expire = async () => {
          f.settle(race);
          throw new Error("provider says payment completed during expiry");
        };
        await assert.rejects(
          open("race", "month"),
          /payment completed during expiry/,
        );
        assert.equal(
          (
            await f.pool.query(
              "SELECT closed FROM amp_stripe_checkouts WHERE id=$1",
              [race.id],
            )
          ).rows[0].closed,
          false,
        );
        assert.equal(f.created(), 4);

        f.gateway.client.checkout.sessions.expire = expire;
        const ambiguous = await open("retry", "year");
        f.gateway.client.checkout.sessions.expire = async (...args) => {
          await expire(...args);
          throw new Error("expiry response lost");
        };
        await assert.rejects(open("retry", "month"), /expiry response lost/);
        assert.equal(f.sessions.get(ambiguous.session_id)?.status, "expired");
        f.gateway.client.checkout.sessions.expire = expire;
        const recovered = await open("retry", "month");
        assert.notEqual(recovered.id, ambiguous.id);
        assert.equal(
          f.created(),
          6,
          "retry replaces only the provider-expired session",
        );
      }),
  );

test(
  "adult-only purchase: concurrent checkout, no child before settlement, immediate consent, race-safe assignment, replay and monthly contracts",
  enabled,
  async () =>
    fixture(async (f) => {
      await Promise.all(Array.from({ length: 4 }, () => f.checkout()));
      assert.equal(f.created(), 1);
      assert.equal(
        (await f.pool.query("SELECT count(*)::int n FROM amp_learners")).rows[0]
          .n,
        0,
      );
      assert.equal(await f.active(), false);
      const row = (await f.pool.query("SELECT * FROM amp_stripe_checkouts"))
        .rows[0];
      assert.equal(row.learner_id, null);
      assert.deepEqual(await f.deliver(f.settle(row)), {
        processed: 1,
        failed: 0,
      });
      assert.equal(await f.active(), true);
      assert.equal(
        (await f.pool.query("SELECT count(*)::int n FROM amp_grants")).rows[0]
          .n,
        0,
      );
      assert.equal(
        (
          await f.pool.query(
            "SELECT verification_method FROM amp_parent_consents",
          )
        ).rows[0].verification_method,
        "monetary-transaction",
      );
      await f.learner("a");
      await f.learner("b");
      await f.learner("foreign", "other");
      await assert.rejects(
        claimEnrollment(f.billing, "other", row.id, "foreign"),
        /purchase_not_found/,
      );
      await assert.rejects(
        claimEnrollment(f.billing, "parent", row.id, "foreign"),
        /learner_not_found/,
      );
      const results = await Promise.allSettled([
        claimEnrollment(f.billing, "parent", row.id, "a"),
        claimEnrollment(f.billing, "parent", row.id, "b"),
      ]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      const assigned = (
        await f.pool.query(
          "SELECT assigned_learner_id FROM amp_stripe_checkouts",
        )
      ).rows[0].assigned_learner_id;
      await claimEnrollment(f.billing, "parent", row.id, assigned);
      assert.equal(
        (await f.pool.query("SELECT count(*)::int n FROM amp_grants")).rows[0]
          .n,
        1,
      );
      const original = f.payments.get(`in_${row.id}`)!;
      assert.deepEqual(await f.deliver(original), { processed: 1, failed: 0 });
      assert.equal(
        (await f.pool.query("SELECT count(*)::int n FROM amp_grants")).rows[0]
          .n,
        1,
      );
      const monthly = await f.checkout("monthly", "month");
      const monthlyPayment = f.settle(monthly);
      assert.deepEqual(await f.deliver(monthlyPayment), {
        processed: 1,
        failed: 0,
      });
      assert.equal(await f.active("monthly"), true);
      await f.learner("monthly-child", "monthly");
      await claimEnrollment(f.billing, "monthly", monthly.id, "monthly-child");
      assert.equal(
        (
          await f.pool.query(
            "SELECT extract(epoch FROM ends_at-starts_at)::int duration FROM amp_grants WHERE learner_id='monthly-child'",
          )
        ).rows[0].duration,
        30 * 86400,
      );
    }),
);

test(
  "a verified purchase covers the existing child in place, and their name leaves the restricted basis",
  enabled,
  async () =>
    fixture(async (f) => {
      const id = randomUUID();
      await f.pool.query(
        `INSERT INTO amp_learners(id,account_id,name,birth_year,name_pending,label_number,identity_scope,free_online_used,free_workbooks_used)
      VALUES($1,'parent','Child 1',2016,true,1,'family:parent',37,2)`,
        [id],
      );
      // The parent names their own child before consent; the child stays
      // on the restricted basis.
      await f.family.rename("parent", id, "Rowan");
      assert.deepEqual(
        (
          await f.pool.query(
            "SELECT name,name_pending,name_basis FROM amp_learners WHERE id=$1",
            [id],
          )
        ).rows[0],
        { name: "Rowan", name_pending: true, name_basis: "parent_entry" },
      );
      await f.checkout();
      const checkout = (
        await f.pool.query("SELECT * FROM amp_stripe_checkouts")
      ).rows[0];
      await f.deliver(f.settle(checkout));
      const me = await accountSummary(
        f.pool,
        f.family,
        "parent",
        f.repository.namespace,
      );
      assert.equal(me.learners[0].entitlement.active, true);
      assert.equal(me.learners[0].entitlement.licensed, false);
      assert.equal(me.unassignedPurchase?.id, checkout.id);
      await claimEnrollment(f.billing, "parent", checkout.id, id);
      await f.family.rename("parent", id, "Rowan Fixture");
      assert.deepEqual(
        (
          await f.pool.query(
            "SELECT id,name,name_pending,free_online_used,free_workbooks_used FROM amp_learners WHERE id=$1",
            [id],
          )
        ).rows[0],
        {
          id,
          name: "Rowan Fixture",
          name_pending: false,
          free_online_used: 37,
          free_workbooks_used: 2,
        },
      );
      const after = await accountSummary(
        f.pool,
        f.family,
        "parent",
        f.repository.namespace,
      );
      assert.equal(after.learners.length, 1);
      assert.equal(after.learners[0].entitlement.licensed, true);
      assert.equal(after.unassignedPurchase, undefined);
    }),
);

test(
  "failed payment and unsupported payment method never consent; entitlement failure rolls consent back",
  enabled,
  async () =>
    fixture(async (f) => {
      const row = await f.checkout();
      await f.repository.enqueue({
        eventId: randomUUID(),
        type: "invoice.paid",
        objectId: "unpaid",
        created: 1,
        hash: "fixture",
      });
      assert.deepEqual(await f.billing.runBatch(), { processed: 0, failed: 1 });
      assert.equal(await f.active(), false);
      let p = f.settle(row, { paymentMethod: "us_bank_account" });
      assert.deepEqual(await f.deliver(p), { processed: 0, failed: 1 });
      assert.equal(await f.active(), false);
      assert.equal(f.cancellations.has(p.subscriptionId), true);
      p = f.settle(await f.checkout("atomic"));
      await f.pool.query(
        "ALTER TABLE amp_account_entitlements ADD CONSTRAINT fixture_reject CHECK (invoice_id='never')",
      );
      assert.deepEqual(await f.deliver(p), { processed: 0, failed: 1 });
      assert.equal(await f.active(), false);
      assert.equal(
        (await f.pool.query("SELECT consent_at FROM amp_purchase_consents"))
          .rows[0].consent_at,
        null,
      );
      await f.pool.query(
        "ALTER TABLE amp_account_entitlements DROP CONSTRAINT fixture_reject",
      );
      assert.equal(f.cancellations.has(p.subscriptionId), false);
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      assert.equal(await f.active("atomic"), true);
    }),
);

test(
  "withdrawal, deletion and policy replacement reject late settlement; renewal/replay cannot restore consent",
  enabled,
  async () =>
    fixture(async (f) => {
      for (const account of ["withdrawn", "deleted", "changed"]) {
        const row = await f.checkout(account);
        const p = f.settle(row);
        if (account === "withdrawn") await f.family.withdraw(account);
        if (account === "deleted") await f.family.deleteLearning(account);
        if (account === "changed")
          await installConsentPolicy(f.pool, {
            ...f.policy,
            notice: { ...f.policy.notice, version: "replacement" },
          });
        assert.deepEqual(await f.deliver(p), { processed: 0, failed: 1 });
        assert.equal(await f.active(account), false);
      }
      await installConsentPolicy(f.pool, f.policy);
      const row = await f.checkout();
      const p = f.settle(row);
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      await f.family.withdraw("parent");
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      assert.equal(await f.active(), false);
      const renewal = {
        ...p,
        invoiceId: "in_renewal",
        chargeId: "ch_renewal",
        invoiceReason: "subscription_cycle",
        periodStart: p.periodEnd,
        paidAt: p.periodEnd,
        periodEnd: p.periodEnd + 365 * 86400,
      };
      f.payments.set(renewal.invoiceId, renewal);
      assert.deepEqual(await f.deliver(renewal), { processed: 1, failed: 0 });
      assert.equal(await f.active(), false);
      await f.learner();
      await assert.rejects(
        claimEnrollment(f.billing, "parent", row.id, "child"),
        /parent_consent_required/,
      );
      assert.equal(
        (await f.billing.portal("parent")).url,
        "https://billing.stripe.test/manage",
      );
    }),
);

test(
  "refund before claim prevents assignment; refunded initial payment cannot establish consent",
  enabled,
  async () =>
    fixture(async (f) => {
      const row = await f.checkout();
      const p = f.settle(row);
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      await f.learner();
      p.fullRefundAt = p.paidAt;
      await assert.rejects(
        claimEnrollment(f.billing, "parent", row.id, "child"),
        /paid_license_requires_reconciliation/,
      );
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      assert.equal(await f.active(), true);
      assert.equal(
        (await f.pool.query("SELECT status FROM amp_account_entitlements"))
          .rows[0].status,
        "refunded",
      );
      assert.equal(
        (await f.pool.query("SELECT count(*)::int n FROM amp_grants")).rows[0]
          .n,
        0,
      );
      const another = await f.checkout("refunded");
      const refunded = f.settle(another);
      refunded.fullRefundAt = refunded.paidAt;
      assert.deepEqual(await f.deliver(refunded), { processed: 0, failed: 1 });
      assert.equal(await f.active("refunded"), false);
    }),
);

test(
  "enrollment HTTP requires explicit notice acknowledgement and rejects child input; notice needs no email transport",
  enabled,
  async () =>
    fixture(async (f) => {
      const app = Fastify();
      try {
        await registerStripeRoutes(app, {
          pool: f.pool,
          config: f.config,
          consentPolicy: f.policy,
          gateway: f.gateway,
          authenticate: async () => "parent",
        });
        const view = await app.inject({ url: "/api/v1/billing/enrollment" });
        assert.equal(view.json().available, true);
        // The browser validates this response with the same contract.
        assert.equal(enrollmentViewSchema.parse(view.json()).purchase, null);
        assert.equal(view.json().noticeDigest, f.acknowledge.noticeDigest);
        const body = {
          requestId: randomUUID(),
          offerId: annualOffer(f.config).id,
          interval: "year",
          acknowledgement: f.acknowledge,
        };
        for (const payload of [
          { ...body, childName: "No" },
          {
            ...body,
            acknowledgement: { ...f.acknowledge, parentAttestation: false },
          },
          { ...body, acknowledgement: undefined },
        ]) {
          assert.equal(
            (
              await app.inject({
                method: "POST",
                url: "/api/v1/billing/enrollment/checkout",
                payload,
              })
            ).statusCode,
            400,
          );
        }
        assert.equal(
          (
            await app.inject({
              method: "POST",
              url: "/api/v1/billing/enrollment/checkout",
              payload: body,
            })
          ).statusCode,
          200,
        );
        const open = enrollmentViewSchema.parse(
          (await app.inject({ url: "/api/v1/billing/enrollment" })).json(),
        );
        assert.equal(open.purchase?.phase, "checkout-open");
        assert.match(open.purchase?.url ?? "", /^https:\/\/checkout\.stripe/);
        assert.equal(
          (
            await f.pool.query(
              "SELECT count(*)::int n FROM amp_parent_consents",
            )
          ).rows[0].n,
          0,
        );
      } finally {
        await app.close();
      }
    }),
);

test(
  "receipt ownership remains unassigned after claim, financial collision quarantines consent and assignment",
  enabled,
  async () =>
    fixture(async (f) => {
      const row = await f.checkout();
      const p = f.settle(row);
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      const before = (await paymentHistory(f.pool, "parent"))[0]!;
      assert.equal(before.learnerReference, null);
      assert.equal(before.status, "verified");
      await f.learner();
      await claimEnrollment(f.billing, "parent", row.id, "child");
      assert.deepEqual(
        (await paymentHistory(f.pool, "parent"))[0]!.baseline,
        before.baseline,
      );
      assert.equal(
        (await paymentHistory(f.pool, "parent"))[0]!.learnerReference,
        null,
      );
      const other = await f.checkout("collision");
      const colliding = f.settle(other, { chargeId: p.chargeId });
      assert.deepEqual(await f.deliver(colliding), { processed: 0, failed: 1 });
      assert.equal(await f.active("collision"), false);
      const hold = await f.checkout("hold");
      const hp = f.settle(hold);
      assert.deepEqual(await f.deliver(hp), { processed: 1, failed: 0 });
      await f.learner("held-child", "hold");
      const heldRecord = (await paymentHistory(f.pool, "hold"))[0]!;
      await f.pool.query(
        "INSERT INTO amp_payment_observations(id,record_id,observation,observation_sha256,source_event_id) VALUES($1,$2,$3,'fixture','fixture')",
        [
          randomUUID(),
          heldRecord.id,
          { kind: "review", reason: "financial_baseline_collision" },
        ],
      );
      await assert.rejects(
        claimEnrollment(f.billing, "hold", hold.id, "held-child"),
        /payment_identity_requires_reconciliation/,
      );
    }),
);

test(
  "delayed delivery accepts settlement within acknowledgement window; purged evidence never re-consents and refund still revokes grant",
  enabled,
  async () =>
    fixture(async (f) => {
      const row = await f.checkout();
      // Fixture clock boundary: emulate a checkout acknowledged two days before worker delivery.
      await f.pool.query(
        "ALTER TABLE amp_purchase_consents DISABLE TRIGGER amp_purchase_notice_immutable",
      );
      await f.pool.query(
        "UPDATE amp_purchase_consents SET acknowledged_at=now()-interval '2 days',expires_at=now()-interval '1 day'",
      );
      await f.pool.query(
        "ALTER TABLE amp_purchase_consents ENABLE TRIGGER amp_purchase_notice_immutable",
      );
      const now = Math.floor(Date.now() / 1000);
      const paidAt = now - 36 * 3600;
      const p = f.settle(row, {
        paidAt,
        periodStart: paidAt,
        periodEnd: paidAt + 365 * 86400,
      });
      await purgeConsentRecords(f.pool);
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      await f.learner();
      await claimEnrollment(f.billing, "parent", row.id, "child");
      await f.family.withdraw("parent");
      await f.pool.query(
        "UPDATE amp_purchase_consents SET purge_after=now()-interval '1 second'",
      );
      assert.equal(await purgeConsentRecords(f.pool), 1);
      assert.equal(await f.active(), false);
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      assert.equal(await f.active(), false);
      assert.equal(f.cancellations.has(p.subscriptionId), false);
      p.fullRefundAt = now;
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      assert.equal(
        (
          await f.pool.query(
            "SELECT status FROM amp_grants WHERE learner_id='child'",
          )
        ).rows[0].status,
        "revoked",
      );
      // A claimed purchase refunded in its running term: the plan ends in
      // Stripe too, so nothing renews (the first live refund, 2026-12-17).
      assert.equal(f.cancellations.has(p.subscriptionId), true);
      assert.equal(
        (await paymentHistory(f.pool, "parent"))[0]!.successfulRefundMinor,
        p.paid,
      );
    }),
);

test(
  "purchase-only reviewed policy cannot enable email-plus",
  enabled,
  async () =>
    fixture(async (f) => {
      const policy = {
        ...f.policy,
        review: { ...f.policy.review, noDisclosureUnder312_2: false },
      };
      await installConsentPolicy(f.pool, policy);
      const email = new ConsentRepository(
        f.pool,
        policy,
        new ConsentSecrets(Buffer.alloc(32, 1)),
        true,
      );
      await assert.rejects(
        email.begin("parent", {
          email: "parent@example.test",
          requestId: randomUUID(),
          noticeDigest: noticeDigest(policy),
          parentAttestation: true,
        }),
        /consent_enrollment_unavailable/,
      );
      const repository = new StripeRepository(f.pool, f.config, policy);
      await new StripeBilling(repository, f.gateway).checkout(
        "parent",
        null,
        randomUUID(),
        "year",
        { noticeDigest: noticeDigest(policy), parentAttestation: true },
      );
    }),
);

test(
  "disputed paid license blocks claim and revokes assigned access without withdrawing consent",
  enabled,
  async () =>
    fixture(async (f) => {
      const row = await f.checkout();
      const p = f.settle(row);
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      await f.learner();
      await claimEnrollment(f.billing, "parent", row.id, "child");
      p.disputed = true;
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      assert.equal(await f.active(), true);
      assert.equal(
        (await f.pool.query("SELECT status FROM amp_grants")).rows[0].status,
        "revoked",
      );
      assert.equal(
        (await f.pool.query("SELECT status FROM amp_account_entitlements"))
          .rows[0].status,
        "held",
      );
    }),
);

test(
  "family management retains subscription access before assignment and after learner deletion",
  enabled,
  async () =>
    fixture(async (f) => {
      const row = await f.checkout();
      const p = f.settle(row);
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      const unassignedDeletion = await f.family.deleteLearning("parent");
      assert.equal(unassignedDeletion.deletedLearners, 0);
      assert.equal(unassignedDeletion.billingManagementRequired, true);
      const other = await f.checkout("assigned");
      const otherPayment = f.settle(other);
      assert.deepEqual(await f.deliver(otherPayment), {
        processed: 1,
        failed: 0,
      });
      await f.learner("assigned-child", "assigned");
      await claimEnrollment(f.billing, "assigned", other.id, "assigned-child");
      assert.equal(
        (await f.family.summary("assigned")).learners[0]!.stripeLinked,
        true,
      );
      const deleted = await f.family.deleteLearning(
        "assigned",
        "assigned-child",
      );
      assert.equal(deleted.billingManagementRequired, true);
      assert.equal(deleted.retainedBillingReferences, 1);
      assert.equal(
        (await paymentHistory(f.pool, "assigned"))[0]!.learnerReference,
        null,
      );
    }),
);

test(
  "provider expiry follows acknowledgement; untouched expiry can restart, ambiguous creation cannot duplicate; policy change is visible immediately",
  enabled,
  async () =>
    fixture(async (f) => {
      const { reserveEnrollment } =
        await import("../src/billing/stripe/enrollment.js");
      const requestId = randomUUID();
      const id = await reserveEnrollment(
        f.repository,
        "parent",
        requestId,
        "year",
        f.acknowledge,
      );
      await f.pool.query(
        "ALTER TABLE amp_purchase_consents DISABLE TRIGGER amp_purchase_notice_immutable",
      );
      await f.pool.query(
        "UPDATE amp_purchase_consents SET expires_at=now()-interval '1 minute' WHERE checkout_id=$1",
        [id],
      );
      await f.pool.query(
        "ALTER TABLE amp_purchase_consents ENABLE TRIGGER amp_purchase_notice_immutable",
      );
      await assert.rejects(
        f.checkout(),
        /checkout_expired_retry_with_new_request/,
      );
      assert.equal(
        (
          await f.pool.query(
            "SELECT closed FROM amp_stripe_checkouts WHERE id=$1",
            [id],
          )
        ).rows[0].closed,
        true,
      );
      const create = f.gateway.createCheckout;
      f.gateway.createCheckout = async (
        checkoutId,
        customer,
        interval,
        enrollment,
        expiresAt,
      ) => {
        const deadline = (
          await f.pool.query(
            "SELECT expires_at FROM amp_purchase_consents WHERE checkout_id=$1",
            [checkoutId],
          )
        ).rows[0].expires_at;
        assert.equal(enrollment, true);
        assert.equal(expiresAt, Math.floor(deadline.getTime() / 1000));
        return create(checkoutId, customer, interval, enrollment, expiresAt);
      };
      await f.checkout();
      assert.equal(f.created(), 1);
      const app = Fastify();
      try {
        await registerStripeRoutes(app, {
          pool: f.pool,
          config: f.config,
          consentPolicy: f.policy,
          gateway: f.gateway,
          authenticate: async () => "parent",
        });
        await installConsentPolicy(f.pool, {
          ...f.policy,
          notice: { ...f.policy.notice, version: "replacement" },
        });
        assert.equal(
          (await app.inject({ url: "/api/v1/billing/enrollment" })).json()
            .purchase.phase,
          "requires-review",
        );
      } finally {
        await app.close();
      }
      await installConsentPolicy(f.pool, f.policy);
      f.gateway.createCheckout = async (...args) => {
        await create(...args); // Provider succeeds, but AMP never receives/returns its URL.
        throw new Error("ambiguous provider timeout");
      };
      await assert.rejects(
        f.checkout("ambiguous"),
        /ambiguous provider timeout/,
      );
      const unbound = (
        await f.pool.query(
          "SELECT id,session_id FROM amp_stripe_checkouts WHERE account_id='ambiguous'",
        )
      ).rows[0];
      assert.equal(unbound.session_id, null);
      assert.ok(
        (
          await f.pool.query(
            "SELECT customer_id FROM amp_stripe_customers WHERE account_id='ambiguous'",
          )
        ).rows[0].customer_id,
      );
      assert.ok(f.sessions.has(`cs_${unbound.id}`));
      await assert.rejects(
        f.checkout("ambiguous", "month"),
        /checkout_plan_conflict/,
      );
      // Move both sides of the fixture clock past the immutable provider deadline.
      await f.pool.query(
        "UPDATE amp_stripe_customers SET created_at=now()-interval '2 days' WHERE account_id='ambiguous'",
      );
      await f.pool.query(
        "UPDATE amp_stripe_checkouts SET created_at=now()-interval '2 days' WHERE account_id='ambiguous'",
      );
      f.sessions.set(`cs_${unbound.id}`, { status: "expired", url: null });
      await f.pool.query(
        "ALTER TABLE amp_purchase_consents DISABLE TRIGGER amp_purchase_notice_immutable",
      );
      await f.pool.query(
        "UPDATE amp_purchase_consents SET expires_at=now()-interval '1 minute' WHERE account_id='ambiguous'",
      );
      await f.pool.query(
        "ALTER TABLE amp_purchase_consents ENABLE TRIGGER amp_purchase_notice_immutable",
      );
      await assert.rejects(
        f.checkout("ambiguous"),
        /checkout_expired_retry_with_new_request/,
      );
      assert.equal(
        (
          await f.pool.query(
            "SELECT count(*)::int n FROM amp_stripe_checkouts WHERE account_id='ambiguous'",
          )
        ).rows[0].n,
        1,
      );
      f.gateway.createCheckout = create;
      const replacement = await f.checkout("ambiguous");
      assert.notEqual(replacement.id, unbound.id);
      assert.equal(
        (
          await f.pool.query(
            "SELECT count(*)::int n FROM amp_stripe_checkouts WHERE account_id='ambiguous' AND NOT closed",
          )
        ).rows[0].n,
        1,
      );
    }),
);

test(
  "financial identity quarantine cannot block a verified refund revocation",
  enabled,
  async () =>
    fixture(async (f) => {
      const row = await f.checkout();
      const p = f.settle(row);
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      await f.learner();
      await claimEnrollment(f.billing, "parent", row.id, "child");
      const record = (await paymentHistory(f.pool, "parent"))[0]!;
      await f.pool.query(
        "INSERT INTO amp_payment_observations(id,record_id,observation,observation_sha256,source_event_id) VALUES($1,$2,$3,'fixture','fixture')",
        [
          randomUUID(),
          record.id,
          { kind: "review", reason: "financial_baseline_collision" },
        ],
      );
      p.fullRefundAt = p.paidAt;
      const delivered = await f.deliver(p);
      assert.deepEqual(
        delivered,
        { processed: 1, failed: 0 },
        JSON.stringify(
          (
            await f.pool.query(
              "SELECT error_code FROM amp_stripe_inbox WHERE error_code IS NOT NULL",
            )
          ).rows,
        ),
      );
      assert.equal(
        (
          await f.pool.query(
            "SELECT status FROM amp_grants WHERE learner_id='child'",
          )
        ).rows[0].status,
        "revoked",
      );
      assert.equal(await f.active(), true);
    }),
);

test(
  "fresh independently verified consent can claim an existing paid license without reactivating old consent evidence",
  enabled,
  async () =>
    fixture(async (f) => {
      const row = await f.checkout();
      const p = f.settle(row);
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      await f.family.withdraw("parent");
      await f.learner();
      await assert.rejects(
        claimEnrollment(f.billing, "parent", row.id, "child"),
        /parent_consent_required/,
      );
      await f.pool.query(
        "UPDATE amp_purchase_consents SET purge_after=now()-interval '1 second' WHERE checkout_id=$1",
        [row.id],
      );
      await purgeConsentRecords(f.pool);
      await f.pool.query(
        "UPDATE amp_parent_consents SET policy_version=$1,verification_method='manual-verified-fixture',evidence_reference='independent-fixture',withdrawn_at=NULL WHERE account_id='parent'",
        [f.config.consentPolicyVersion],
      );
      await claimEnrollment(f.billing, "parent", row.id, "child");
      assert.equal(
        (
          await f.pool.query(
            "SELECT status FROM amp_grants WHERE learner_id='child'",
          )
        ).rows[0].status,
        "active",
      );
      assert.equal(
        (
          await f.pool.query(
            "SELECT 1 FROM amp_purchase_consents WHERE checkout_id=$1",
            [row.id],
          )
        ).rowCount,
        0,
      );
      assert.equal(
        (
          await f.pool.query(
            "SELECT verification_method FROM amp_parent_consents WHERE account_id='parent'",
          )
        ).rows[0].verification_method,
        "manual-verified-fixture",
      );
    }),
);

test(
  "cancellation failures back off without starving later accounts; ambiguous success is not repeated",
  enabled,
  async () =>
    fixture(async (f) => {
      const first = await f.checkout("first");
      const p = f.settle(first);
      const second = await f.checkout("second");
      const q = f.settle(second);
      await f.family.withdraw("first");
      await f.family.withdraw("second");
      const cancel = f.gateway.client.subscriptions.cancel;
      let firstCalls = 0;
      f.gateway.client.subscriptions.cancel = async (
        id,
        options,
        requestOptions,
      ) => {
        const result = await cancel(id, options, requestOptions);
        if (id === p.subscriptionId) {
          firstCalls++;
          throw new Error("synthetic lost response");
        }
        return result;
      };
      for (const payment of [p, q])
        await f.repository.enqueue({
          eventId: randomUUID(),
          type: "invoice.paid",
          objectId: payment.invoiceId,
          created: payment.paidAt,
          hash: "fixture",
        });
      assert.deepEqual(await f.billing.runBatch(), { processed: 0, failed: 3 });
      assert.equal(f.cancellations.has(q.subscriptionId), true);
      const firstAction = (
        await f.pool.query(
          "SELECT completed_at,error_code,available_at>now() AS deferred FROM amp_enrollment_cancellations WHERE checkout_id=$1",
          [first.id],
        )
      ).rows[0];
      assert.equal(firstAction.completed_at, null);
      assert.equal(firstAction.error_code, "cancellation_provider_unavailable");
      assert.equal(firstAction.deferred, true);
      assert.ok(
        (
          await f.pool.query(
            "SELECT completed_at FROM amp_enrollment_cancellations WHERE checkout_id=$1",
            [second.id],
          )
        ).rows[0].completed_at,
      );
      await f.pool.query(
        "UPDATE amp_enrollment_cancellations SET available_at=now() WHERE checkout_id=$1",
        [first.id],
      );
      assert.deepEqual(await f.billing.runBatch(), { processed: 0, failed: 0 });
      assert.equal(firstCalls, 1);
      assert.ok(
        (
          await f.pool.query(
            "SELECT completed_at FROM amp_enrollment_cancellations WHERE checkout_id=$1",
            [first.id],
          )
        ).rows[0].completed_at,
      );
      assert.equal(
        (await paymentHistory(f.pool, "first"))[0]!.baseline!.paidMinor,
        p.paid,
      );
    }),
);

test(
  "queued cancellation cannot remove independently recovered paid access",
  enabled,
  async () =>
    fixture(async (f) => {
      const row = await f.checkout();
      const p = f.settle(row);
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      await f.pool.query(
        "INSERT INTO amp_enrollment_cancellations(checkout_id,subscription_id,reason) VALUES($1,$2,'purchase_consent_requires_review')",
        [row.id, p.subscriptionId],
      );
      assert.deepEqual(await f.billing.runBatch(), { processed: 0, failed: 0 });
      assert.equal(f.cancellations.size, 0);
      assert.equal(
        (
          await f.pool.query(
            "SELECT closed FROM amp_stripe_checkouts WHERE id=$1",
            [row.id],
          )
        ).rows[0].closed,
        false,
      );
      assert.ok(
        (
          await f.pool.query(
            "SELECT completed_at FROM amp_enrollment_cancellations WHERE checkout_id=$1",
            [row.id],
          )
        ).rows[0].completed_at,
      );
    }),
);

test(
  "account next step follows purchase-first enrollment: the starter, then learner after verified payment, then claim",
  enabled,
  async () =>
    fixture(async (f) => {
      const next = async () =>
        accountSummary(f.pool, f.family, "parent", f.repository.namespace);
      // Without a place, the parent answers the starter.
      assert.equal((await next()).next, "start");
      const row = await f.checkout();
      assert.equal((await next()).next, "start");
      assert.equal((await next()).unassignedPurchase, undefined);
      assert.deepEqual(await f.deliver(f.settle(row)), {
        processed: 1,
        failed: 0,
      });
      const paid = await next();
      assert.equal(paid.next, "add-learner");
      assert.equal(paid.unassignedPurchase?.id, row.id);
      assert.equal(paid.unassignedPurchase?.interval, "year");
      for (const namespace of [null, "acct_other:live"])
        assert.equal(
          (await accountSummary(f.pool, f.family, "parent", namespace))
            .unassignedPurchase,
          undefined,
        );
      // A learner created before the claim completes still resumes the claim.
      await f.learner();
      const unclaimed = await next();
      assert.equal(unclaimed.next, "add-learner");
      assert.equal(unclaimed.unassignedPurchase?.id, row.id);
      // The paid plan is that learner's to claim: a second checkout for them
      // is refused, so nobody pays twice.
      await assert.rejects(
        f.billing.checkout("parent", "child", randomUUID(), "year"),
        /license_ready_for_assignment/,
      );
      await claimEnrollment(f.billing, "parent", row.id, "child");
      const assigned = await next();
      assert.equal(assigned.next, "practice");
      assert.equal(assigned.unassignedPurchase, undefined);
      // Another account, or another Stripe namespace, never sees this purchase.
      assert.equal(
        (
          await accountSummary(
            f.pool,
            f.family,
            "other",
            f.repository.namespace,
          )
        ).unassignedPurchase,
        undefined,
      );
    }),
);

test(
  "funnel: the verified webhook writes one attributed purchase and one refund; the checkout link is erased",
  enabled,
  async () =>
    fixture(async (f) => {
      const visitorId = randomUUID();
      await recordEventBatch(f.pool, {
        visitorId,
        events: [
          {
            event: "landing_view",
            props: { referrer: "search", device: "phone", utmSource: "fall" },
            at: 1,
          },
        ],
      });
      const app = Fastify();
      try {
        await registerStripeRoutes(app, {
          pool: f.pool,
          config: f.config,
          consentPolicy: f.policy,
          gateway: f.gateway,
          authenticate: async () => "parent",
        });
        const started = await app.inject({
          method: "POST",
          url: "/api/v1/billing/enrollment/checkout",
          headers: { "x-amp-visitor": visitorId },
          payload: {
            requestId: randomUUID(),
            offerId: annualOffer(f.config).id,
            interval: "year",
            acknowledgement: f.acknowledge,
          },
        });
        assert.equal(started.statusCode, 200);
      } finally {
        await app.close();
      }
      const row = (await f.pool.query("SELECT * FROM amp_stripe_checkouts"))
        .rows[0];
      assert.equal(
        (
          await f.pool.query(
            "SELECT visitor_id FROM amp_funnel_checkouts WHERE checkout_id=$1",
            [row.id],
          )
        ).rows[0].visitor_id,
        visitorId,
      );
      const funnel = async () =>
        (
          await f.pool.query(
            "SELECT event,visitor_id,props FROM amp_funnel_events WHERE event IN ('purchase','refund') ORDER BY id",
          )
        ).rows;
      // A browser cannot claim a purchase: only the verified webhook writes it.
      assert.deepEqual(await funnel(), []);
      const p = f.settle(row);
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      assert.deepEqual(await f.deliver(p), { processed: 1, failed: 0 });
      assert.deepEqual(await funnel(), [
        {
          event: "purchase",
          visitor_id: visitorId,
          props: { interval: "year" },
        },
      ]);
      const link = (
        await f.pool.query(
          "SELECT visitor_id,purchase_recorded FROM amp_funnel_checkouts",
        )
      ).rows[0];
      assert.equal(link.visitor_id, null);
      assert.equal(link.purchase_recorded, true);
      assert.ok(
        (
          await f.pool.query(
            "SELECT converted_on FROM amp_funnel_visitors WHERE visitor_id=$1",
            [visitorId],
          )
        ).rows[0].converted_on,
      );
      p.fullRefundAt = p.paidAt;
      f.gateway.invoiceFromCharge = async () => p.invoiceId;
      await f.deliver(p, "charge.refunded");
      await f.deliver(p, "charge.refunded");
      assert.deepEqual(await funnel(), [
        {
          event: "purchase",
          visitor_id: visitorId,
          props: { interval: "year" },
        },
        { event: "refund", visitor_id: null, props: { full: true } },
      ]);
      // No funnel row carries an account, checkout, invoice or learner.
      const columns = (
        await f.pool.query(
          "SELECT column_name FROM information_schema.columns WHERE table_name='amp_funnel_events' AND table_schema=current_schema()",
        )
      ).rows.map((r) => r.column_name);
      assert.deepEqual(columns.sort(), [
        "event",
        "id",
        "occurred_on",
        "props",
        "visitor_id",
      ]);
    }),
);

test(
  "an unconfirmed passkey parent can open card checkout: the card transaction notifies the account holder (16 CFR 312.5(b)(2)(ii))",
  enabled,
  async () =>
    fixture(async (f) => {
      await f.pool.query(
        `INSERT INTO amp_auth_users (id,name,email,"emailVerified") VALUES ('passkey-parent','','parent@example.com',false)`,
      );
      const row = await f.checkout("amp|passkey-parent");
      assert.equal(row.learner_id, null);
      assert.equal(
        f.created(),
        1,
        "Stripe checkout opened without a confirmation link",
      );
    }),
);

test(
  "while a card payment is being confirmed, education funds can't start for the same learner: nothing is paid twice",
  enabled,
  async () =>
    fixture(async (f) => {
      await f.pool.query(
        `INSERT INTO amp_auth_users(id,name,email,"emailVerified") VALUES('dana','Dana','dana@example.com',true)`,
      );
      const account = "amp|dana";
      await f.pool.query(
        "INSERT INTO amp_learners(id,account_id,name,birth_year) VALUES('ada',$1,'Ada',$2)",
        [account, new Date().getUTCFullYear() - 14],
      );
      const offer = {
        ...testFundingOffer,
        documentPolicy: "named-student-invoice" as const,
      };
      const app = Fastify();
      try {
        await registerFundingPurchaseRoutes(app, {
          pool: f.pool,
          offers: [offer],
          authenticate: async () => account,
          cardPaymentConfirming: (accountId, learnerId) =>
            cardPaymentConfirming(f.billing, accountId, learnerId),
        });
        const claim = async (learnerId: string) => {
          const made = await app.inject({
            method: "POST",
            url: "/api/v1/funding/invoices",
            payload: {
              offerId: offer.id,
              offerRevision: offer.revision,
              parentEmail: "dana@example.com",
              studentBillingName: "Ada Example",
              idempotencyKey: randomUUID(),
            },
          });
          assert.equal(made.statusCode, 200, made.body);
          return app.inject({
            method: "POST",
            url: `/api/v1/funding/invoices/${made.json().invoiceId}/claim`,
            payload: { learnerId },
          });
        };
        const checkout = await f.checkout(account);
        // Open, not paid: a parent who left Stripe can still use funds.
        assert.equal(await cardPaymentConfirming(f.billing, account, "ada"), false);
        const payment = f.settle(checkout);
        const confirming = await claim("ada");
        assert.equal(confirming.statusCode, 409, confirming.body);
        assert.equal(confirming.json().error, "card_payment_confirming");
        // Verified, and nobody's yet: still paid for.
        await f.deliver(payment);
        assert.equal((await claim("ada")).statusCode, 409);
        assert.equal(
          (await f.pool.query("SELECT 1 FROM amp_grants")).rowCount,
          0,
        );
        // Given to her: another child is still free to use funds.
        await claimEnrollment(f.billing, account, checkout.id, "ada");
        await f.pool.query(
          "INSERT INTO amp_learners(id,account_id,name,birth_year) VALUES('ben',$1,'Ben',$2)",
          [account, new Date().getUTCFullYear() - 14],
        );
        const ben = await claim("ben");
        assert.equal(ben.statusCode, 200, ben.body);
      } finally {
        await app.close();
      }
    }),
);

test(
  "the learner chosen at checkout gets the plan when it is paid, whatever screen or device the parent is on",
  enabled,
  async () =>
    fixture(async (f) => {
      const app = Fastify();
      try {
        await registerStripeRoutes(app, {
          pool: f.pool,
          config: f.config,
          consentPolicy: f.policy,
          gateway: f.gateway,
          authenticate: async () => "parent",
        });
        await f.learner("ada");
        await f.learner("ben");
        await f.learner("foreign", "other");
        const buy = (learnerId?: string, interval: "year" | "month" = "year") =>
          app.inject({
            method: "POST",
            url: "/api/v1/billing/enrollment/checkout",
            payload: {
              requestId: randomUUID(),
              offerId: annualOffer(f.config, interval).id,
              interval,
              acknowledgement: f.acknowledge,
              ...(learnerId ? { learnerId } : {}),
            },
          });
        const claim = (purchaseId: string, learnerId: string) =>
          app.inject({
            method: "POST",
            url: "/api/v1/billing/enrollment/claim",
            payload: { purchaseId, learnerId },
          });
        const rows = async () =>
          (
            await f.pool.query(
              "SELECT * FROM amp_stripe_checkouts WHERE account_id='parent' ORDER BY created_at",
            )
          ).rows;
        const grants = async () =>
          (
            await f.pool.query("SELECT learner_id FROM amp_grants ORDER BY 1")
          ).rows.map((row) => row.learner_id);

        assert.equal((await buy("foreign")).statusCode, 404);
        // Ben's checkout, left open; then Ada's. Ben's closes: one checkout is
        // one learner's, so a page still open for Ben can't be paid for Ada.
        assert.equal((await buy("ben")).statusCode, 200);
        assert.equal((await buy("ada")).statusCode, 200);
        const [bens, adas] = await rows();
        assert.equal(bens.closed, true);
        assert.equal(f.sessions.get(bens.session_id)?.status, "expired");
        assert.equal(adas.intended_learner_id, "ada");
        // The return from Stripe names her, in any browser.
        assert.deepEqual(
          (
            await app.inject({ url: `/api/v1/billing/purchase/${adas.id}` })
          ).json(),
          { learnerId: "ada" },
        );
        assert.equal(await cardPaymentConfirming(f.billing, "parent", "ada"), false);
        const payment = f.settle(adas);
        assert.equal(await cardPaymentConfirming(f.billing, "parent", "ada"), true);
        assert.equal(await cardPaymentConfirming(f.billing, "parent", "ben"), false);

        assert.deepEqual(await f.deliver(payment), { processed: 1, failed: 0 });
        assert.deepEqual(await grants(), ["ada"]);
        const view = enrollmentViewSchema.parse(
          (await app.inject({ url: "/api/v1/billing/enrollment" })).json(),
        );
        assert.equal(view.purchase?.phase, "assigned");
        assert.equal(view.purchase?.learnerId, "ada");
        // An older page still open for Ben asks for it: refused.
        assert.equal((await claim(adas.id, "ben")).statusCode, 409);
        // The event again changes nothing.
        assert.deepEqual(await f.deliver(payment), { processed: 1, failed: 0 });
        assert.deepEqual(await grants(), ["ada"]);
      } finally {
        await app.close();
      }
    }),
);

test(
  "two tabs at once for two children: neither is handed the other's page",
  enabled,
  async () =>
    fixture(async (f) => {
      const app = Fastify();
      const verify = f.gateway.verifyCatalog.bind(f.gateway);
      try {
        await registerStripeRoutes(app, {
          pool: f.pool,
          config: f.config,
          consentPolicy: f.policy,
          gateway: f.gateway,
          authenticate: async () => "parent",
        });
        await f.learner("ada");
        await f.learner("ben");
        const buy = (learnerId: string) =>
          app.inject({
            method: "POST",
            url: "/api/v1/billing/enrollment/checkout",
            payload: {
              requestId: randomUUID(),
              offerId: annualOffer(f.config, "year").id,
              interval: "year",
              acknowledgement: f.acknowledge,
              learnerId,
            },
          });
        // Ada's request has its row and no page yet when Ben's goes through.
        let bens: Awaited<ReturnType<typeof buy>> | undefined;
        f.gateway.verifyCatalog = async () => {
          f.gateway.verifyCatalog = verify;
          bens = await buy("ben");
          return verify();
        };
        const adas = await buy("ada");
        assert.equal(bens?.statusCode, 200, bens?.body);
        assert.equal(adas.statusCode, 409, adas.body);
        const open = await f.pool.query(
          "SELECT intended_learner_id FROM amp_stripe_checkouts WHERE account_id='parent' AND NOT closed",
        );
        assert.deepEqual(open.rows, [{ intended_learner_id: "ben" }]);
        // Asked again, Ada gets a page of her own.
        assert.equal((await buy("ada")).statusCode, 200);
      } finally {
        f.gateway.verifyCatalog = verify;
        await app.close();
      }
    }),
);

test(
  "a paid plan is refused to another learner while its own can take it, and asked about when they can't",
  enabled,
  async () =>
    fixture(async (f) => {
      await f.learner("ada");
      await f.learner("ben");
      const buyFor = async (learnerId: string | null) => {
        await f.billing.checkout(
          "parent",
          null,
          randomUUID(),
          "year",
          f.acknowledge,
          undefined,
          undefined,
          undefined,
          learnerId,
        );
        return (
          await f.pool.query(
            "SELECT * FROM amp_stripe_checkouts WHERE NOT closed ORDER BY created_at DESC LIMIT 1",
          )
        ).rows[0];
      };
      const row = await buyFor("ada");
      const payment = f.settle(row);
      // Stripe answers for the settlement, then not for the hand-over: the
      // plan stays the account's and the worker tries again.
      const annual = f.gateway.annualPayment;
      let calls = 0;
      f.gateway.annualPayment = async (id) => {
        if (++calls > 2) throw new Error("provider unavailable");
        return annual(id);
      };
      assert.deepEqual(await f.deliver(payment), { processed: 0, failed: 1 });
      f.gateway.annualPayment = annual;
      assert.equal((await f.pool.query("SELECT 1 FROM amp_grants")).rowCount, 0);
      await assert.rejects(
        claimEnrollment(f.billing, "parent", row.id, "ben"),
        /plan_bought_for_another/,
      );
      // Ada is gone: the parent may say whose it is now.
      await f.pool.query(
        "UPDATE amp_learners SET deleted_at=now() WHERE id='ada'",
      );
      await f.pool.query("UPDATE amp_stripe_inbox SET available_at=now()");
      assert.deepEqual(await f.billing.runBatch(), { processed: 1, failed: 0 });
      assert.equal((await f.pool.query("SELECT 1 FROM amp_grants")).rowCount, 0);
      await claimEnrollment(f.billing, "parent", row.id, "ben");
      assert.deepEqual(
        (await f.pool.query("SELECT learner_id FROM amp_grants")).rows,
        [{ learner_id: "ben" }],
      );
    }),
);

test(
  "a purchase in flight from before checkouts named their learner stays the account's until the parent says",
  enabled,
  async () =>
    fixture(async (f) => {
      await f.learner("ada");
      await f.learner("ben");
      const row = await f.checkout();
      assert.equal(row.intended_learner_id, null);
      assert.deepEqual(await f.deliver(f.settle(row)), {
        processed: 1,
        failed: 0,
      });
      assert.equal((await f.pool.query("SELECT 1 FROM amp_grants")).rowCount, 0);
      await claimEnrollment(f.billing, "parent", row.id, "ben");
    }),
);

/** A checkout for one of the parent's learners, by either way in. */
function buyer(f: Awaited<ReturnType<typeof setup>>) {
  const enroll = (
    learnerId: string | null,
    requestId = randomUUID(),
  ) =>
    f.billing.checkout(
      "parent",
      null,
      requestId,
      "year",
      f.acknowledge,
      undefined,
      undefined,
      undefined,
      learnerId,
    );
  const direct = (learnerId: string) =>
    f.billing.checkout("parent", learnerId, randomUUID(), "year");
  const open = async () =>
    (
      await f.pool.query(
        "SELECT * FROM amp_stripe_checkouts WHERE account_id='parent' AND NOT closed ORDER BY created_at",
      )
    ).rows;
  return { enroll, direct, open };
}
/** A learner who learns, and is bought for, on their own terms. */
const teen = (f: Awaited<ReturnType<typeof setup>>, id: string) =>
  f.pool.query(
    "INSERT INTO amp_learners(id,account_id,name,birth_year) VALUES($1,'parent','Teen',$2)",
    [id, new Date().getUTCFullYear() - 15],
  );

for (const before of ["ada", null])
  test(
    `a checkout that never got its session (${before ? "for another child" : "from before checkouts named a learner"}) locks nobody out`,
    enabled,
    async () =>
      fixture(async (f) => {
        await f.learner("ada");
        await f.learner("ben");
        const { enroll, open } = buyer(f);
        const create = f.gateway.createCheckout;
        f.gateway.createCheckout = async () => {
          throw new Error("provider unavailable");
        };
        await assert.rejects(enroll(before), /provider unavailable/);
        f.gateway.createCheckout = create;
        const [stuck] = await open();
        assert.equal(stuck.session_id, null);
        // Nobody was ever given a page to pay on: it is Ben's now, and one
        // possible session stays one (the same reservation, sent again).
        assert.ok((await enroll("ben")).url);
        const rows = await open();
        assert.equal(rows.length, 1);
        assert.equal(rows[0].id, stuck.id);
        assert.equal(rows[0].intended_learner_id, "ben");
        await f.deliver(f.settle(rows[0]));
        assert.deepEqual(
          (await f.pool.query("SELECT learner_id FROM amp_grants")).rows,
          [{ learner_id: "ben" }],
        );
      }),
  );

test(
  "one child is never charged twice by card, whichever checkout comes second",
  enabled,
  async () =>
    fixture(async (f) => {
      await teen(f, "teen");
      const { enroll, direct, open } = buyer(f);
      // An enrollment left open, then their own checkout: one page to pay on.
      await enroll("teen");
      const [first] = await open();
      await direct("teen");
      assert.equal(f.sessions.get(first.session_id)?.status, "expired");
      let rows = await open();
      assert.deepEqual(
        rows.map((row) => row.learner_id),
        ["teen"],
      );
      // And the other way round.
      await enroll("teen");
      assert.equal(f.sessions.get(rows[0].session_id)?.status, "expired");
      rows = await open();
      assert.deepEqual(
        rows.map((row) => row.intended_learner_id),
        ["teen"],
      );
      // Paid at Stripe, its invoice still on the way.
      const payment = f.settle(rows[0]);
      const created = f.created();
      await assert.rejects(direct("teen"), /subscription_already_started/);
      await assert.rejects(enroll("teen"), /subscription_already_started/);
      assert.equal(f.created(), created, "no second page to pay on");
      await f.deliver(payment);
      assert.equal((await f.pool.query("SELECT 1 FROM amp_grants")).rowCount, 1);
      await assert.rejects(direct("teen"), /learner_already_licensed/);
    }),
);

test(
  "a child who has access already is not enrolled again",
  enabled,
  async () =>
    fixture(async (f) => {
      await teen(f, "teen");
      const { enroll, direct, open } = buyer(f);
      await direct("teen");
      const [own] = await open();
      await f.deliver(f.settle(own));
      assert.equal((await f.pool.query("SELECT 1 FROM amp_grants")).rowCount, 1);
      const created = f.created();
      await assert.rejects(enroll("teen"), /learner_already_licensed/);
      assert.equal(f.created(), created);
      assert.equal((await open()).length, 1, "nothing left open behind it");
    }),
);

test(
  "a page from before checkouts named a learner never pays for another child's",
  enabled,
  async () =>
    fixture(async (f) => {
      await f.learner("ada");
      await f.learner("ben");
      const { enroll, open } = buyer(f);
      await enroll("ada");
      const [adas] = await open();
      // Ben's old page names nobody: a checkout of its own, whose plan waits
      // for the parent to say who it is for.
      await enroll(null);
      assert.equal(f.sessions.get(adas.session_id)?.status, "expired");
      const [old] = await open();
      assert.equal(old.intended_learner_id, null);
      await f.deliver(f.settle(old));
      assert.equal((await f.pool.query("SELECT 1 FROM amp_grants")).rowCount, 0);
    }),
);

test(
  "a refund after the plan was given by itself ends that learner's access",
  enabled,
  async () =>
    fixture(async (f) => {
      await f.learner("ada");
      const { enroll, open } = buyer(f);
      await enroll("ada");
      const [row] = await open();
      const payment = f.settle(row);
      await f.deliver(payment);
      const status = async () =>
        (await f.pool.query("SELECT status FROM amp_grants")).rows.map(
          (grant) => grant.status,
        );
      assert.deepEqual(await status(), ["active"]);
      payment.fullRefundAt = payment.paidAt;
      // The fixture's events carry the invoice's id for every type.
      f.gateway.invoiceFromCharge = async (id) => id;
      assert.deepEqual(await f.deliver(payment, "charge.refunded"), {
        processed: 1,
        failed: 0,
      });
      assert.deepEqual(await status(), ["revoked"]);
    }),
);

test(
  "deleting a child whose checkout is open says billing is still open",
  enabled,
  async () =>
    fixture(async (f) => {
      await f.learner("ada");
      await f.learner("ben");
      await buyer(f).enroll("ada");
      const ben = await f.family.deleteLearning("parent", "ben");
      assert.equal(ben.billingManagementRequired, false);
      const ada = await f.family.deleteLearning("parent", "ada");
      assert.equal(ada.billingManagementRequired, true);
    }),
);
