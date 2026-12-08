/**
 * What an invoice gives is the server's to say, per account (and address)
 * and program: access while the program pays is once (docs/funded-
 * purchases.md, "Access while payment is pending"). The pay sheet reads
 * `pendingAccessUsed` with the account's invoices before it promises
 * anything; the invoice email reads the same record before its first send.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import Fastify from "fastify";
import { migrate } from "../scripts/migrate.js";
import { FundingPurchaseRepository } from "../src/funding-purchase/repository.js";
import { FundingInvoiceRepository } from "../src/funding-purchase/invoice-intents.js";
import { registerFundingPurchaseRoutes } from "../src/funding-purchase/routes.js";
import { deliverFundingInvoiceMail } from "../src/funding-purchase/invoice-mail.js";
import {
  pendingAccessUsed,
  pendingAccessUsedPrograms,
} from "../src/funding-purchase/pending-access.js";
import { installConsentPolicy } from "../src/parent-consent/policy.js";
import { consentFixture } from "./parent-consent.fixture.js";
import type {
  ConsentPayload,
  ConsentTransport,
} from "../src/parent-consent/contracts.js";
import { testFundingOffer } from "./funding-purchase.fixture.js";

const offer = {
  ...testFundingOffer,
  documentPolicy: "named-student-invoice" as const,
};
const enabled = { skip: !process.env.AMP_TEST_DATABASE_URL };
const OWNER = "amp|owner";

async function fixture(
  run: (
    pool: Pool,
    invoices: FundingInvoiceRepository,
    get: () => Promise<{ status: number; body: Record<string, unknown> }>,
  ) => Promise<void>,
) {
  const url = process.env.AMP_TEST_DATABASE_URL!,
    schema = `amp_access_words_${randomUUID().replaceAll("-", "")}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  const scoped = new URL(url);
  scoped.searchParams.set("options", `-c search_path=${schema}`);
  const pool = new Pool({ connectionString: scoped.href, max: 8 });
  const app = Fastify();
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);
    await migrate(scoped.href);
    await pool.query(
      `INSERT INTO amp_auth_users(id,name,email,"emailVerified") VALUES('owner','Parent','parent@example.com',true)`,
    );
    await pool.query(
      "INSERT INTO amp_parent_consents(account_id,policy_version,verification_method,evidence_reference) VALUES($1,'test','verified','test')",
      [OWNER],
    );
    await pool.query(
      "INSERT INTO amp_learners(id,account_id,name) VALUES('child',$1,'Child'),('sibling',$1,'Sibling')",
      [OWNER],
    );
    await registerFundingPurchaseRoutes(app, {
      pool,
      offers: [offer],
      authenticate: async () => OWNER,
    });
    const get = async () => {
      const response = await app.inject("/api/v1/funding/invoices");
      return { status: response.statusCode, body: response.json() };
    };
    await run(
      pool,
      new FundingInvoiceRepository(
        new FundingPurchaseRepository(pool, [offer]),
      ),
      get,
    );
  } finally {
    await app.close();
    await pool.end();
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.end();
  }
}
const input = () => ({
  offerId: offer.id,
  offerRevision: offer.revision,
  parentEmail: "parent@example.com",
  studentBillingName: "Test Student",
  idempotencyKey: randomUUID(),
});
const bridged = async (pool: Pool, learner: string) =>
  (
    await pool.query(
      "SELECT 1 FROM amp_grants WHERE learner_id=$1 AND id LIKE 'funded-pending:%' AND status='active'",
      [learner],
    )
  ).rowCount === 1;

const policy = {
  ...consentFixture,
  review: { ...consentFixture.review, paymentNotificationsReviewed: true },
  notice: {
    ...consentFixture.notice,
    processors: [
      ...consentFixture.notice.processors,
      {
        name: "Resend",
        service: "Email",
        data: "Invoice",
        purpose: "Requested delivery",
        retention: "Limited",
      },
    ],
  },
};
/** Sends every queued invoice email to `sent`, never to a provider. */
async function deliverAll(pool: Pool, sent: ConsentPayload[]) {
  const transport: ConsentTransport = {
    binding: {
      provider: "resend",
      sender: "sender@example.test",
      credentialFingerprint: "fixture",
    },
    send: async (mail) => {
      sent.push(mail);
      return { kind: "accepted", receipt: randomUUID() };
    },
  };
  while (await deliverFundingInvoiceMail(pool, transport, policy));
}
const STARTS_TODAY = /can start today while you arrange payment/;
const WAITS =
  /Your program can take a few days to pay\. Full access starts when it does\./;

test(
  "a fresh account: the invoice list says nothing is used, the claim starts practice, and the email says it can start today",
  enabled,
  () =>
    fixture(async (pool, invoices, get) => {
      await installConsentPolicy(pool, policy);
      const before = await get();
      assert.equal(before.status, 200);
      assert.deepEqual(before.body.pendingAccessUsed, []);
      const invoice = await invoices.create(input());
      const sent: ConsentPayload[] = [];
      await deliverAll(pool, sent);
      assert.equal(sent.length, 1);
      assert.match(sent[0]!.text, STARTS_TODAY);
      await invoices.claim(OWNER, invoice.id, "child");
      assert.equal(await bridged(pool, "child"), true);
      // Now the account has had it: the sheet's next invoice says so.
      assert.deepEqual((await get()).body.pendingAccessUsed, [offer.programId]);
    }),
);

test(
  "an account whose earlier invoice was cancelled after it started practice: told the truth before, at, and after the second invoice",
  enabled,
  () =>
    fixture(async (pool, invoices, get) => {
      await installConsentPolicy(pool, policy);
      const first = await invoices.create(input());
      await invoices.claim(OWNER, first.id, "child");
      await invoices.funding.update(OWNER, first.id, "cancelled");
      assert.equal(await bridged(pool, "child"), false);
      // The sheet's read, before it shows Create invoice.
      const listed = await get();
      assert.equal(listed.status, 200);
      assert.deepEqual(listed.body.pendingAccessUsed, [offer.programId]);
      // Its email, created now, never promises practice today.
      const sent: ConsentPayload[] = [];
      await deliverAll(pool, sent);
      const second = await invoices.create(input());
      await deliverAll(pool, sent);
      const mail = sent.find((entry) => entry.text.includes(second.id))!;
      assert.match(mail.text, WAITS);
      assert.doesNotMatch(mail.text, STARTS_TODAY);
      // And the claim indeed starts nothing, for this child or a sibling.
      await invoices.claim(OWNER, second.id, "sibling");
      assert.equal(await bridged(pool, "sibling"), false);
      const record = await invoices.funding.present(
        OWNER,
        await invoices.funding.read(OWNER, second.id),
      );
      assert.equal(record.fundedPending, null);
    }),
);

test(
  "an invoice discarded before it was connected to a learner used nothing",
  enabled,
  () =>
    fixture(async (pool, invoices, get) => {
      const discarded = await invoices.create(input());
      await invoices.discard(OWNER, discarded.id);
      assert.deepEqual((await get()).body.pendingAccessUsed, []);
      const next = await invoices.create(input());
      await invoices.claim(OWNER, next.id, "child");
      assert.equal(await bridged(pool, "child"), true);
    }),
);

test(
  "the address counts as well as the account, and each program on its own",
  enabled,
  () =>
    fixture(async (pool) => {
      await pool.query(
        "INSERT INTO amp_funded_pending_eligibility(account_id,recipient_email,program_id) VALUES('amp|earlier','parent@example.com','az-esa')",
      );
      assert.deepEqual(
        await pendingAccessUsedPrograms(pool, {
          accountId: OWNER,
          email: " Parent@Example.com ",
        }),
        ["az-esa"],
      );
      assert.equal(
        await pendingAccessUsed(pool, {
          accountId: OWNER,
          email: "parent@example.com",
          programId: "nh-efa",
        }),
        false,
      );
      // An address alone (an invoice's email) also counts the account that
      // confirmed it, whatever address that account had then.
      await pool.query("DELETE FROM amp_funded_pending_eligibility");
      await pool.query(
        "INSERT INTO amp_funded_pending_eligibility(account_id,recipient_email,program_id) VALUES($1,'old@example.com','az-esa')",
        [OWNER],
      );
      assert.equal(
        await pendingAccessUsed(pool, {
          email: "parent@example.com",
          programId: "az-esa",
        }),
        true,
      );
      assert.equal(
        await pendingAccessUsed(pool, {
          email: "someone-else@example.com",
          programId: "az-esa",
        }),
        false,
      );
    }),
);
