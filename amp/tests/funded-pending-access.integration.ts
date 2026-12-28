/**
 * Access while a program pays (docs/funded-purchases.md, "Access while
 * payment is pending"). Every invoice connected to a learner starts it, until
 * the account and its address have three unpaid ones for the program since
 * its last verified payment (pending-access.ts). The funded-delivery worker
 * reminds on fixed days and sends one note when access ends unpaid. What the
 * pay sheet, the invoice email and the claim say all read the same count.
 */
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import Fastify from "fastify";
import { migrate } from "../scripts/migrate.js";
import { FundingPurchaseRepository } from "../src/funding-purchase/repository.js";
import { FundingInvoiceRepository } from "../src/funding-purchase/invoice-intents.js";
import { registerFundingPurchaseRoutes } from "../src/funding-purchase/routes.js";
import { deliverFundingInvoiceMail } from "../src/funding-purchase/invoice-mail.js";
import { deliverFundingReminderMail } from "../src/funding-purchase/reminder-mail.js";
import {
  FUNDED_PENDING_LIMIT,
  pendingAccessAtLimit,
  pendingAccessLimits,
} from "../src/funding-purchase/pending-access.js";
import {
  reconcileClassWalletPayments,
  stageClassWalletPayment,
} from "../src/funding-purchase/classwallet-staging.js";
import type { ClassWalletConfig } from "../src/funding-purchase/classwallet.js";
import { withInvoiceDateTerms } from "../src/funding-purchase/offer-terms.js";
import { fundedTermEnd } from "../src/funding-purchase/term.js";
import type { FundingOffer } from "../src/funding-purchase/contracts.js";
import { PostgresRepository } from "../src/server/repository.js";
import { installConsentPolicy } from "../src/parent-consent/policy.js";
import { consentFixture } from "./parent-consent.fixture.js";
import type {
  ConsentPayload,
  ConsentTransport,
} from "../src/parent-consent/contracts.js";
import { legacyInvoiceOffer } from "./funding-offer-terms.fixture.js";

const day = 86400000;
const yearly = withInvoiceDateTerms(legacyInvoiceOffer);
const monthly = withInvoiceDateTerms({
  ...legacyInvoiceOffer,
  id: "monthly-invoice",
  sku: "fixture-monthly",
  termMonths: 1,
  termPolicy: "one-month-from-verified-provisioning",
});
const offers: FundingOffer[] = [yearly, monthly];
const program = yearly.programId;
const enabled = { skip: !process.env.AMP_TEST_DATABASE_URL };
const OWNER = "amp|owner";
const EMAIL = "parent@example.com";

const config: ClassWalletConfig = {
  verificationReference: "synthetic-only",
  currency: "USD",
  grossColumn: "Payment Amount",
  netColumn: "Total",
  dateFormat: "canonical-utc-iso",
  settledStatus: "Settled",
  lastUpdateMeaning: "settlement-time-for-settled-rows",
  programs: [
    {
      organization: "Fixture",
      state: "XX",
      distribution: "Fixture",
      programId: program,
      channelReference: yearly.channelReference,
    },
  ],
};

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

type Fixture = {
  pool: Pool;
  invoices: FundingInvoiceRepository;
  learning: PostgresRepository;
  get: () => Promise<{ status: number; body: Record<string, unknown> }>;
  /** Creates an invoice (`daysAgo` back) and connects it to a learner. */
  start: (
    learner: string,
    options?: { offer?: FundingOffer; daysAgo?: number },
  ) => Promise<{ id: string; bridged: boolean }>;
  /** Ends an invoice's access now, unpaid, as its clock would. */
  expire: (invoice: string) => Promise<void>;
  /** Imports a verified ClassWallet payment for it and provisions it. */
  pay: (invoice: string) => Promise<void>;
  /** Moves an invoice and everything it started back by `days`. */
  age: (invoice: string, days: number) => Promise<void>;
  /** Moves a fixture's own clock (`from`) on by `days`; no invoice moves. */
  pass: (days: number) => Promise<void>;
  /** Sends every due invoice email and reminder; returns what went. */
  deliver: () => Promise<ConsentPayload[]>;
};

/** Invoice days whose calendar months are 28, 29, 30 and 31 days long, with
 * the day each month's access ends. */
const MONTHS = [
  { from: "2027-01-31T21:00:00.000Z", to: "2027-02-28T21:00:00.000Z" },
  { from: "2028-01-31T21:00:00.000Z", to: "2028-02-29T21:00:00.000Z" },
  { from: "2026-11-30T21:00:00.000Z", to: "2026-12-30T21:00:00.000Z" },
  { from: "2026-12-28T21:00:00.000Z", to: "2027-01-28T21:00:00.000Z" },
].map(({ from, to }) => ({
  from: Date.parse(from),
  to: Date.parse(to),
  days: (Date.parse(to) - Date.parse(from)) / day,
}));

/** `from`: the fixture keeps its own clock, starting then, and `pass` moves
 * it. `age` moves an invoice back instead, which cannot carry a calendar
 * month: the month that begins on the moved date may be shorter or longer. */
async function fixture(run: (f: Fixture) => Promise<void>, from?: number) {
  const url = process.env.AMP_TEST_DATABASE_URL!,
    schema = `amp_pending_access_${randomUUID().replaceAll("-", "")}`;
  const admin = new Pool({ connectionString: url, max: 1 });
  const scoped = new URL(url);
  // A `now()` in the schema, ahead of pg_catalog, is the test's own clock.
  scoped.searchParams.set(
    "options",
    `-c search_path=${schema}${from === undefined ? "" : ",pg_catalog"}`,
  );
  const pool = new Pool({ connectionString: scoped.href, max: 8 });
  const learning = new PostgresRepository(scoped.href);
  const app = Fastify();
  try {
    await admin.query(`CREATE SCHEMA ${schema}`);
    if (from !== undefined) {
      await admin.query(
        `CREATE TABLE ${schema}.test_clock(at timestamptz NOT NULL);
         INSERT INTO ${schema}.test_clock VALUES('${new Date(from).toISOString()}');
         CREATE FUNCTION ${schema}.now() RETURNS timestamptz LANGUAGE sql STABLE
           AS $$ SELECT at FROM ${schema}.test_clock $$;
         CREATE FUNCTION ${schema}.clock_timestamp() RETURNS timestamptz LANGUAGE sql VOLATILE
           AS $$ SELECT at FROM ${schema}.test_clock $$;`,
      );
      mock.timers.enable({ apis: ["Date"], now: from });
    }
    await migrate(scoped.href);
    await installConsentPolicy(pool, policy);
    await pool.query(
      `INSERT INTO amp_auth_users(id,name,email,"emailVerified") VALUES('owner','Parent',$1,true)`,
      [EMAIL],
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
      offers,
      authenticate: async () => OWNER,
    });
    const invoices = new FundingInvoiceRepository(
      new FundingPurchaseRepository(pool, offers),
    );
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
    let sent: ConsentPayload[] = [];
    const shift = (invoice: string, days: number) =>
      pool.query(
        `WITH d AS (SELECT make_interval(secs => $2::float8*86400) AS by),
        i AS (UPDATE amp_funding_invoice_intents SET created_at=created_at-(SELECT by FROM d),expires_at=expires_at-(SELECT by FROM d) WHERE id=$1),
        r AS (UPDATE amp_funding_requests SET created_at=created_at-(SELECT by FROM d),expires_at=expires_at-(SELECT by FROM d) WHERE id=$1),
        g AS (UPDATE amp_access_gifts SET issued_at=issued_at-(SELECT by FROM d),claim_by=claim_by-(SELECT by FROM d),
          activated_at=activated_at-(SELECT by FROM d),ends_at=ends_at-(SELECT by FROM d) WHERE funding_invoice_id=$1 RETURNING grant_id),
        gr AS (UPDATE amp_grants SET starts_at=starts_at-(SELECT by FROM d),ends_at=ends_at-(SELECT by FROM d) WHERE id IN (SELECT grant_id FROM g)),
        m AS (UPDATE amp_funding_invoice_reminders SET due_at=due_at-(SELECT by FROM d),deadline_at=deadline_at-(SELECT by FROM d),
          available_at=available_at-(SELECT by FROM d),accepted_at=accepted_at-(SELECT by FROM d),
          first_dispatch_at=first_dispatch_at-(SELECT by FROM d),stopped_at=stopped_at-(SELECT by FROM d) WHERE invoice_id=$1),
        o AS (UPDATE amp_funding_invoice_outbox SET accepted_at=accepted_at-(SELECT by FROM d) WHERE invoice_id=$1)
        UPDATE amp_funded_pending_eligibility SET used_at=used_at-(SELECT by FROM d) WHERE invoice_id=$1`,
        [invoice, days],
      );
    await run({
      pool,
      invoices,
      learning,
      get: async () => {
        const response = await app.inject("/api/v1/funding/invoices");
        return { status: response.statusCode, body: response.json() };
      },
      start: async (learner, { offer = yearly, daysAgo = 0 } = {}) => {
        // Five invoices an hour per address: let an hour pass first.
        const recent = await pool.query(
          "SELECT id FROM amp_funding_invoice_intents WHERE created_at>now()-interval '1 hour'",
        );
        if (recent.rowCount! >= 4)
          for (const { id } of recent.rows) await shift(id, 1 / 24);
        const invoice = await invoices.create({
          offerId: offer.id,
          offerRevision: offer.revision,
          parentEmail: EMAIL,
          studentBillingName: "Test Student",
          idempotencyKey: randomUUID(),
        });
        await invoices.claim(OWNER, invoice.id, learner);
        if (daysAgo) await shift(invoice.id, daysAgo);
        const bridged = (
          await pool.query(
            "SELECT 1 FROM amp_access_gifts g JOIN amp_grants gr ON gr.id=g.grant_id WHERE g.funding_invoice_id=$1 AND gr.status='active'",
            [invoice.id],
          )
        ).rowCount;
        return { id: invoice.id, bridged: bridged === 1 };
      },
      expire: async (invoice) => {
        await pool.query(
          "UPDATE amp_grants SET starts_at=starts_at-interval '1 day',ends_at=now()-interval '1 second' WHERE id IN (SELECT grant_id FROM amp_access_gifts WHERE funding_invoice_id=$1)",
          [invoice],
        );
      },
      pay: async (invoice) => {
        const offer = (
          await pool.query(
            "SELECT offer_snapshot FROM amp_funding_invoice_intents WHERE id=$1",
            [invoice],
          )
        ).rows[0].offer_snapshot as FundingOffer;
        const gross = ((offer.subtotalMinor + offer.taxMinor) / 100).toFixed(2);
        const paid = new Date().toISOString();
        await stageClassWalletPayment(
          pool,
          {
            "Order ID": "synthetic",
            "Transaction ID": randomUUID(),
            "Invoice/Quote": invoice,
            Organization: "Fixture",
            State: "XX",
            "Distribution Name": "Fixture",
            "Payment Amount": gross,
            Total: gross,
            Fee: "0.00",
            Status: "Settled",
            "Payment Approval Date": paid,
            "Last Update": paid,
          },
          config,
          "c".repeat(64),
          true,
        );
        assert.equal(
          (await reconcileClassWalletPayments(pool, offers)).provisioned,
          1,
        );
      },
      age: async (invoice, days) => {
        await shift(invoice, days);
      },
      pass: async (days) => {
        assert.ok(from !== undefined, "this fixture runs on the real clock");
        const at = Date.now() + days * day;
        await pool.query("UPDATE test_clock SET at=$1", [
          new Date(at).toISOString(),
        ]);
        mock.timers.setTime(at);
      },
      deliver: async () => {
        sent = [];
        while (await deliverFundingInvoiceMail(pool, transport, policy));
        while (await deliverFundingReminderMail(pool, transport, policy));
        return sent;
      },
    });
  } finally {
    if (from !== undefined) mock.timers.reset();
    await app.close();
    await learning.close();
    await pool.end();
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await admin.end();
  }
}

const STARTS_TODAY = /Full access can start today, while you arrange payment/;
const WAITS =
  /Your program can take a few days to pay\. Full access starts when it does\./;
const limitsOf = async (f: Fixture) =>
  (await f.get()).body.pendingAccessLimits as unknown[];

test("the limit is three", () => {
  assert.equal(FUNDED_PENDING_LIMIT, 3);
});

test(
  "every invoice starts access: the first, a second after a cancelled one, and a sibling's beside it",
  enabled,
  () =>
    fixture(async (f) => {
      assert.deepEqual(await limitsOf(f), []);
      const first = await f.start("child");
      assert.equal(first.bridged, true);
      assert.match(
        (await f.deliver()).find((m) => m.text.includes(first.id))!.text,
        STARTS_TODAY,
      );
      await f.invoices.funding.update(OWNER, first.id, "cancelled");
      const second = await f.start("child");
      assert.equal(second.bridged, true, "a cancelled access counts one");
      assert.equal((await f.start("sibling")).bridged, true);
      assert.deepEqual(await limitsOf(f), []);
    }),
);

test(
  "an invoice discarded before it was connected counts nothing",
  enabled,
  () =>
    fixture(async (f) => {
      for (let i = 0; i < FUNDED_PENDING_LIMIT + 1; i++) {
        const discarded = await f.invoices.create({
          offerId: yearly.id,
          offerRevision: yearly.revision,
          parentEmail: EMAIL,
          studentBillingName: "Test Student",
          idempotencyKey: randomUUID(),
        });
        await f.invoices.discard(OWNER, discarded.id);
      }
      assert.deepEqual(await limitsOf(f), []);
      assert.equal((await f.start("child")).bridged, true);
    }),
);

test(
  "the fourth unpaid invoice starts nothing, and the sheet, the email and the claim all say so; a verified payment resets the count",
  enabled,
  () =>
    fixture(async (f) => {
      for (let i = 0; i < FUNDED_PENDING_LIMIT; i++) {
        const unpaid = await f.start(i % 2 ? "sibling" : "child");
        assert.equal(unpaid.bridged, true, `access ${i + 1} starts`);
        await f.expire(unpaid.id);
      }
      await f.deliver();
      // The sheet's read, before it shows Create invoice.
      assert.deepEqual(await limitsOf(f), [
        { programId: program, learnerId: null },
      ]);
      // The address alone (an invoice before any claim) counts too.
      assert.equal(
        await pendingAccessAtLimit(f.pool, {
          email: " Parent@Example.com ",
          programId: program,
        }),
        true,
      );
      assert.equal(
        await pendingAccessAtLimit(f.pool, {
          email: EMAIL,
          programId: "nh-efa",
        }),
        false,
        "each program on its own",
      );
      const fourth = await f.start("child");
      assert.equal(fourth.bridged, false);
      const mail = (await f.deliver()).find((m) => m.text.includes(fourth.id))!;
      assert.match(mail.text, WAITS);
      assert.doesNotMatch(mail.text, STARTS_TODAY);
      const record = await f.invoices.funding.present(
        OWNER,
        await f.invoices.funding.read(OWNER, fourth.id),
      );
      assert.equal(record.fundedPending, null);
      // The program pays it: paid access, and the count starts again.
      await f.pay(fourth.id);
      assert.deepEqual(await limitsOf(f), []);
      const renewal = await f.start("child");
      assert.equal(renewal.bridged, true, "beside the paid term");
      assert.match(
        (await f.deliver()).find((m) => m.text.includes(renewal.id))!.text,
        STARTS_TODAY,
      );
    }),
);

test(
  "cancel-and-recreate, or invoices side by side, give one learner at most three accesses: 180 days without a payment",
  enabled,
  () =>
    fixture(async (f) => {
      // Side by side: the learner's running ones count for it.
      const running = [];
      for (let i = 0; i < FUNDED_PENDING_LIMIT + 1; i++)
        running.push(await f.start("child"));
      assert.deepEqual(
        running.map((r) => r.bridged),
        [true, true, true, false],
      );
      assert.deepEqual(await limitsOf(f), [
        { programId: program, learnerId: "child" },
      ]);
      // A sibling is not held back by them.
      assert.equal((await f.start("sibling")).bridged, true);
      // Reported submitted, each runs at most 60 days from its invoice.
      for (const { id, bridged } of running)
        if (bridged)
          await f.invoices.funding.update(
            OWNER,
            id,
            "parent-reported-submitted",
          );
      const windows = (
        await f.pool.query(
          `SELECT EXTRACT(EPOCH FROM gr.ends_at-i.created_at)/86400 AS days FROM amp_access_gifts g
           JOIN amp_grants gr ON gr.id=g.grant_id JOIN amp_funding_invoice_intents i ON i.id=g.funding_invoice_id
           WHERE g.learner_id='child'`,
        )
      ).rows.map((row) => Number(row.days));
      assert.equal(windows.length, FUNDED_PENDING_LIMIT);
      assert.ok(windows.every((days) => days <= 60));
      assert.ok(windows.reduce((a, b) => a + b, 0) <= 180);
      // Cancelling them and making new ones starts nothing more.
      for (const { id } of running)
        await f.invoices.funding.update(OWNER, id, "cancelled");
      for (let i = 0; i < 3; i++) {
        const again = await f.start("child");
        assert.equal(again.bridged, false);
        await f.invoices.funding.update(OWNER, again.id, "cancelled");
      }
    }),
);

test(
  "a renewal after a paid month starts access, kept inside its own fixed month",
  enabled,
  () =>
    fixture(async (f) => {
      const month = await f.start("child", { offer: monthly });
      await f.pay(month.id);
      const renewal = await f.start("child", { offer: monthly });
      assert.equal(renewal.bridged, true);
      await f.invoices.funding.update(
        OWNER,
        renewal.id,
        "parent-reported-submitted",
      );
      const saved = (
        await f.pool.query(
          `SELECT gr.ends_at,i.created_at FROM amp_access_gifts g JOIN amp_grants gr ON gr.id=g.grant_id
           JOIN amp_funding_invoice_intents i ON i.id=g.funding_invoice_id WHERE g.funding_invoice_id=$1`,
          [renewal.id],
        )
      ).rows[0];
      assert.equal(
        saved.ends_at.toISOString(),
        fundedTermEnd(saved.created_at.toISOString(), 1),
        "never past the invoiced month",
      );
      // Paying the first month never touched the renewal's own access.
      assert.equal(
        (
          await f.pool.query(
            "SELECT revoked_at FROM amp_access_gifts WHERE funding_invoice_id=$1",
            [renewal.id],
          )
        ).rows[0].revoked_at,
        null,
      );
    }),
);

test(
  "when access ends unpaid the learner meets the free meter with the work kept, and a payment in time starts it again",
  enabled,
  () =>
    fixture(async (f) => {
      const invoice = await f.start("child");
      const problem = randomUUID();
      await f.pool.query(
        "INSERT INTO amp_instances(id,learner_id,content) VALUES($1,'child',$2)",
        [problem, { public: { id: problem } }],
      );
      await f.pool.query(
        "INSERT INTO amp_attempts(id,learner_id,problem_id,request_id,outcome) VALUES($1,'child',$1,$1,$2)",
        [
          problem,
          {
            id: problem,
            problemId: problem,
            requestId: problem,
            skillId: "add-within-20",
            templateId: "add-within-20",
            correct: true,
            assisted: false,
            createdAt: new Date().toISOString(),
          },
        ],
      );
      const access = () =>
        f.learning.transaction(OWNER, "child", async (tx) => ({
          access: await tx.hasAccess(),
          free: (await tx.freeAllowance()).problems.remaining,
        }));
      assert.equal((await access()).access, true);
      await f.expire(invoice.id);
      const after = await access();
      assert.equal(after.access, false);
      assert.ok(after.free > 0, "back on the free meter");
      assert.equal(
        (
          await f.pool.query(
            "SELECT count(*)::int n FROM amp_attempts WHERE learner_id='child'",
          )
        ).rows[0].n,
        1,
        "the work is kept",
      );
      await f.pay(invoice.id);
      assert.equal((await access()).access, true);
    }),
);

test(
  "reminders before submission: day 3, day 7 and three days before the deadline, never on the creation day, never two in a day, then one note when access ends",
  enabled,
  () =>
    fixture(async (f) => {
      const invoice = await f.start("child");
      const stages = async (days: number) => {
        await f.age(invoice.id, days);
        return (await f.deliver()).map((m) =>
          m.idempotencyKey.split(":").pop(),
        );
      };
      const at = (key: string) => `amp-invoice-reminder:${invoice.id}:${key}`;
      assert.deepEqual(await stages(0), [`${invoice.id}`], "only the invoice");
      assert.deepEqual(await stages(0.9), []);
      assert.deepEqual(await stages(2.2), ["submission-day-3"]);
      assert.deepEqual(await stages(0), []);
      assert.deepEqual(await stages(4), ["submission-day-7"]);
      assert.deepEqual(await stages(4), ["submission"]);
      assert.deepEqual(await stages(2.5), []);
      const ended = await (async () => {
        await f.age(invoice.id, 0.6);
        return f.deliver();
      })();
      assert.equal(ended.length, 1);
      assert.equal(ended[0]!.idempotencyKey, at("access-ended"));
      assert.equal(ended[0]!.subject, "Your AMP invoice access has ended");
      for (const line of [
        "All work and levels are kept.",
        "You can make a new invoice in Billing. Its full access starts as soon as it’s created.",
      ])
        assert.ok(ended[0]!.text.includes(line), line);
      assert.match(ended[0]!.text, /full access starts again where it stopped/);
      assert.ok(
        Buffer.from(ended[0]!.attachments![0]!.content, "base64")
          .toString()
          .startsWith("%PDF"),
      );
      assert.match(ended[0]!.text, /\/account\/billing/);
      assert.deepEqual(await stages(0.5), [], "the note goes once");
      // As the note says: reporting it submitted starts access again while
      // the program pays.
      await f.invoices.funding.update(
        OWNER,
        invoice.id,
        "parent-reported-submitted",
      );
      assert.equal(
        await f.learning.transaction(OWNER, "child", (tx) => tx.hasAccess()),
        true,
      );
    }),
);

test(
  "a stage goes only within a day of its due time, and one invoice never gets two mails within a day",
  enabled,
  () =>
    fixture(async (f) => {
      const keys = async () =>
        (await f.deliver()).map((m) => m.idempotencyKey.split(":").pop());
      // Passed by: day 7's stage a day and a half late never goes; the next
      // one does, on time.
      const late = await f.start("child");
      await f.deliver();
      await f.age(late.id, 8.5);
      assert.deepEqual(await keys(), []);
      await f.age(late.id, 2.6);
      assert.deepEqual(await keys(), ["submission"]);
      // A deadline at day 10.5 puts its three-days-before stage half a day
      // after day 7's: it waits until a day after day 7's mail, inside its
      // own day.
      const close = await f.start("sibling");
      await f.deliver();
      await f.pool.query(
        "UPDATE amp_access_gifts SET claim_by=created.at+interval '252 hours' FROM (SELECT created_at AS at FROM amp_funding_invoice_intents WHERE id=$1) created WHERE funding_invoice_id=$1",
        [close.id],
      );
      await f.age(close.id, 7.1);
      assert.deepEqual(await keys(), ["submission-day-7"]);
      await f.age(close.id, 0.5);
      assert.deepEqual(await keys(), [], "never two within a day");
      await f.age(close.id, 0.6);
      assert.deepEqual(await keys(), ["submission"]);
    }),
);

test(
  "a fixed month reported submitted late gets only the stages still due, a day or more apart",
  enabled,
  async () => {
    for (const month of MONTHS)
      await fixture(async (f) => {
        const invoice = await f.start("child", { offer: monthly });
        await f.deliver();
        await f.pass(26.6);
        await f.invoices.funding.update(
          OWNER,
          invoice.id,
          "parent-reported-submitted",
        );
        const sent: { key: string; at: number }[] = [];
        for (let age = 26.6; age < 33; age += 0.25) {
          for (const mail of await f.deliver())
            sent.push({ key: mail.idempotencyKey.split(":").pop()!, at: age });
          await f.pass(0.25);
        }
        // Three days before a 28-day month's end is day 25, more than a day
        // before the report: that stage has passed.
        assert.deepEqual(
          sent.map((s) => s.key),
          month.days === 28 ? ["access-ended"] : ["processing", "access-ended"],
          `${month.days} days`,
        );
        for (const { key, at } of sent) {
          const due = key === "processing" ? month.days - 3 : month.days;
          assert.ok(at >= due && at < due + 1, `${key} on day ${at}`);
        }
        if (sent[1]) assert.ok(sent[1].at - sent[0]!.at >= 1);
      }, month.from);
  },
);

test(
  "on the day this ships, a live invoice gets only a stage due in the last day",
  enabled,
  () =>
    fixture(async (f) => {
      // Live invoices, none reminded yet, at day 2, 3.5 and 9.
      const ages = [2, 3.5, 9];
      const invoices = [];
      for (const i of ages.keys())
        invoices.push((await f.start(i % 2 ? "sibling" : "child")).id);
      await f.deliver();
      for (const [i, age] of ages.entries()) await f.age(invoices[i]!, age);
      const sent = (await f.deliver()).map((m) => m.idempotencyKey);
      assert.deepEqual(sent, [
        `amp-invoice-reminder:${invoices[1]}:submission-day-3`,
      ]);
    }),
);

test(
  "no reminder or note for an invoice while its learner has paid access, nor a sentence about access that is false for the learner",
  enabled,
  () =>
    fixture(async (f) => {
      // The family recreated the invoice and the program paid the second.
      const first = await f.start("child");
      const second = await f.start("child");
      await f.deliver();
      await f.pay(second.id);
      // The payment came before the invoices below (the fixture moves
      // invoices back an hour to stay under the hourly invoice limit).
      await f.pool.query(
        "UPDATE amp_classwallet_payments SET received_at=received_at-interval '1 day'",
      );
      for (const days of [3.1, 4, 4, 3.2]) {
        await f.age(first.id, days);
        assert.deepEqual(
          (await f.deliver()).filter((m) => m.text.includes(first.id)),
          [],
        );
      }
      // At the limit while another invoice's access still runs: the mails
      // for the new one never say practice starts later.
      for (const learner of ["sibling", "sibling"]) {
        const unpaid = await f.start(learner);
        await f.expire(unpaid.id);
      }
      const running = await f.start("sibling");
      assert.equal(running.bridged, true);
      const waiting = await f.start("sibling");
      assert.equal(waiting.bridged, false);
      const mail = (await f.deliver()).find((m) =>
        m.text.includes(waiting.id),
      )!;
      assert.match(mail.text, /Your AMP invoice is attached\./);
      assert.doesNotMatch(mail.text, /Full access/);
      await f.age(waiting.id, 3.1);
      const reminder = (await f.deliver()).find((m) =>
        m.text.includes(waiting.id),
      )!;
      assert.match(reminder.subject, /submit your AMP invoice/);
      assert.doesNotMatch(reminder.text, /Full access|keep practicing/);
    }),
);

test(
  "a reminder row from the previous worker image is accepted, and one it stopped is queued again",
  enabled,
  () =>
    fixture(async (f) => {
      const invoice = await f.start("child");
      await f.deliver();
      // The previous image inserts without the newer columns.
      await f.pool.query(
        "INSERT INTO amp_funding_invoice_reminders(invoice_id,kind,deadline_at,available_at) VALUES($1,'submission',now()+interval '3 days',now()+interval '1 day')",
        [invoice.id],
      );
      await f.pool.query(
        "DELETE FROM amp_funding_invoice_reminders WHERE invoice_id=$1",
        [invoice.id],
      );
      await f.age(invoice.id, 3.1);
      // The previous image met a new stage, leased it and stopped it
      // unsent: its recheck knows only the two old kinds.
      await f.pool.query(
        `INSERT INTO amp_funding_invoice_reminders(invoice_id,kind,deadline_at,available_at,due_at,attempts,first_dispatch_at,delivery_binding,stopped_at,stopped_reason)
         SELECT $1,'submission-day-3',claim_by,now()-interval '1 hour',now()-interval '1 hour',1,now(),'previous',now(),'invoice-unavailable' FROM amp_access_gifts WHERE funding_invoice_id=$1`,
        [invoice.id],
      );
      assert.deepEqual(
        (await f.deliver()).map((m) => m.idempotencyKey.split(":").pop()),
        ["submission-day-3"],
      );
    }),
);

test(
  "reminders after submission: day 21, day 40 and three days before day 60; a fixed month keeps only those before its end",
  enabled,
  async () => {
    for (const month of MONTHS)
      // The yearly invoice's 62 days pass first; the monthly one is made on
      // the month's first day.
      await fixture(
        async (f) => {
          for (const [offer, expected] of [
            [yearly, ["processing-day-21", "processing-day-40", "processing"]],
            [monthly, ["processing-day-21", "processing"]],
          ] as const) {
            const invoice = await f.start("child", { offer });
            await f.invoices.funding.update(
              OWNER,
              invoice.id,
              "parent-reported-submitted",
            );
            await f.deliver();
            const keys: string[] = [];
            for (let age = 0; age < 62; age += 0.5) {
              await f.pass(0.5);
              for (const mail of await f.deliver())
                keys.push(mail.idempotencyKey.split(":").pop()!);
            }
            // Each stage once, in order, then the note.
            assert.deepEqual(
              keys,
              [...expected, "access-ended"],
              `${offer.id}, ${month.days} days`,
            );
            // The last reminder's deadline is the access's own end: day 60, or
            // the fixed month's end.
            const saved = (
              await f.pool.query(
                `SELECT m.deadline_at,gr.ends_at,i.created_at FROM amp_funding_invoice_reminders m
               JOIN amp_funding_invoice_intents i ON i.id=m.invoice_id
               JOIN amp_access_gifts g ON g.funding_invoice_id=i.id JOIN amp_grants gr ON gr.id=g.grant_id
               WHERE m.invoice_id=$1 AND m.kind='processing'`,
                [invoice.id],
              )
            ).rows[0];
            assert.equal(saved.deadline_at.getTime(), saved.ends_at.getTime());
            if (offer === monthly) {
              assert.equal(saved.created_at.getTime(), month.from);
              assert.equal(saved.ends_at.getTime(), month.to);
            } else assert.equal((saved.ends_at - saved.created_at) / day, 60);
          }
        },
        month.from - 62 * day,
      );
  },
);

test(
  "payment, cancellation, revocation, deletion and other access stop the reminders and the note",
  enabled,
  () =>
    fixture(async (f) => {
      for (const stop of [
        "payment",
        "cancel",
        "revoke",
        "delete",
        "paid-elsewhere",
      ] as const) {
        const invoice = await f.start("child");
        await f.deliver();
        if (stop === "payment") await f.pay(invoice.id);
        if (stop === "cancel")
          await f.invoices.funding.update(OWNER, invoice.id, "cancelled");
        if (stop === "revoke")
          await f.pool.query(
            "UPDATE amp_access_gifts SET revoked_at=now() WHERE funding_invoice_id=$1",
            [invoice.id],
          );
        if (stop === "delete") {
          await f.pool.query("DELETE FROM amp_funding_requests WHERE id=$1", [
            invoice.id,
          ]);
          await f.pool.query(
            "DELETE FROM amp_funding_invoice_intents WHERE id=$1",
            [invoice.id],
          );
        }
        if (stop === "paid-elsewhere")
          await f.pool.query(
            "INSERT INTO amp_grants(id,learner_id,channel,external_order_id,status,starts_at,ends_at) VALUES('card-term','child','stripe','card-term','active',now()-interval '1 day',now()+interval '1 year')",
          );
        const keys: string[] = [];
        for (const days of [3.1, 4, 4, 3.5]) {
          await f.age(invoice.id, days);
          for (const mail of await f.deliver())
            keys.push(mail.idempotencyKey.split(":").pop()!);
        }
        assert.deepEqual(keys, [], stop);
        if (stop !== "delete" && stop !== "payment")
          await f.invoices.funding
            .update(OWNER, invoice.id, "cancelled")
            .catch(() => undefined);
      }
    }),
);

test(
  "the address counts as well as the account, and an earlier account's accesses count for the address",
  enabled,
  () =>
    fixture(async (f) => {
      for (let i = 0; i < FUNDED_PENDING_LIMIT; i++)
        await f.pool.query(
          "INSERT INTO amp_funded_pending_eligibility(account_id,recipient_email,program_id,invoice_id) VALUES('amp|earlier',$1,$2,$3)",
          [EMAIL, program, randomUUID()],
        );
      assert.deepEqual(
        await pendingAccessLimits(f.pool, { accountId: OWNER, email: EMAIL }),
        [{ programId: program, learnerId: null }],
      );
      await f.pool.query("DELETE FROM amp_funded_pending_eligibility");
      // An address alone (an invoice's email) counts the account that
      // confirmed it, whatever address that account had then.
      for (let i = 0; i < FUNDED_PENDING_LIMIT; i++)
        await f.pool.query(
          "INSERT INTO amp_funded_pending_eligibility(account_id,recipient_email,program_id,invoice_id) VALUES($1,'old@example.com',$2,$3)",
          [OWNER, program, randomUUID()],
        );
      assert.equal(
        await pendingAccessAtLimit(f.pool, {
          email: EMAIL,
          programId: program,
        }),
        true,
      );
      assert.equal(
        await pendingAccessAtLimit(f.pool, {
          email: "someone-else@example.com",
          programId: program,
        }),
        false,
      );
      // An earlier account at this address, whose learner's access still
      // runs: it counts for the address, but the list the signed-in account
      // reads names none of that account's learners.
      await f.pool.query("DELETE FROM amp_funded_pending_eligibility");
      await f.pool.query(
        `INSERT INTO amp_auth_users(id,name,email,"emailVerified") VALUES('earlier','Earlier','earlier@example.com',true)`,
      );
      await f.pool.query(
        "INSERT INTO amp_learners(id,account_id,name) VALUES('theirs','amp|earlier','Theirs')",
      );
      const theirs = randomUUID();
      await f.pool.query(
        "INSERT INTO amp_funding_invoice_intents(id,idempotency_key,parent_email,student_billing_name,offer_snapshot,created_at,expires_at) VALUES($1,$2,$3,'Theirs',$4,now(),now()+interval '30 days')",
        [theirs, randomUUID(), EMAIL, JSON.stringify(yearly)],
      );
      await f.pool.query(
        "INSERT INTO amp_grants(id,learner_id,channel,external_order_id,status,starts_at,ends_at) VALUES('funded-pending:theirs','theirs','pilot','funded-pending:theirs','active',now()-interval '1 day',now()+interval '10 days')",
      );
      await f.pool.query(
        "INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,funding_invoice_id,activated_at,ends_at,account_id,learner_id,grant_id) VALUES($1,$2,1,'funded-pending',$3,$3,now(),now()+interval '10 days','amp|earlier','theirs','funded-pending:theirs')",
        [randomUUID(), EMAIL, theirs],
      );
      await f.pool.query(
        "INSERT INTO amp_funded_pending_eligibility(account_id,recipient_email,program_id,invoice_id) VALUES('amp|earlier',$1,$2,$3)",
        [EMAIL, program, theirs],
      );
      for (let i = 0; i < FUNDED_PENDING_LIMIT - 1; i++)
        await f.pool.query(
          "INSERT INTO amp_funded_pending_eligibility(account_id,recipient_email,program_id,invoice_id) VALUES('amp|earlier',$1,$2,$3)",
          [EMAIL, program, randomUUID()],
        );
      assert.deepEqual(
        await pendingAccessLimits(f.pool, { accountId: OWNER, email: EMAIL }),
        [],
      );
      assert.deepEqual(await limitsOf(f), []);
    }),
);
