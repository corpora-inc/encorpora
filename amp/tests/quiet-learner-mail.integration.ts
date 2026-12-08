/**
 * The reminders (docs/parent-signup.md, "Reminders") on PostgreSQL: off
 * until the job names them; then the come-back note 3 days after an
 * account's last answer, the workbook note at 7, and the note 3 days after
 * the free-start-finished note, each once per account, recent moments
 * only, stopped by an answer, a purchase, a hand message or the cap, and
 * recorded in the founder's record.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { FUNDED_PENDING_LIMIT } from "../src/funding-purchase/pending-access.js";
import type { Pool } from "pg";
import { runPipelineCommand } from "../src/acquisition/pipeline.js";
import {
  followupStages,
  type AutomaticStage,
} from "../src/parent-followup/contracts.js";
import { FREE_ONLINE_PROBLEMS } from "../src/learning/free-allowance.js";
import {
  QUIET_PLAN,
  planDue,
  planFollowups,
  planReminders,
  quietPlanValues,
} from "../src/parent-followup/planner.js";
import type { OffersReader } from "../src/parent-followup/offers.js";
import { deliverDue } from "../src/parent-followup/worker.js";
import {
  answer,
  approveAll,
  backdateSends,
  config,
  drain,
  learner,
  options,
  persona,
  signup,
  withSchema,
} from "./helpers/automatic-mail.js";

const ALL: readonly AutomaticStage[] = followupStages({
  AMP_PARENT_FOLLOWUP_STAGES:
    "welcome,nudge,first_result,progress,trial_end,come_back,quiet_workbook,after_trial",
});

/** Synthetic plans on sale, standing in for the AMP server's routes. */
const offers: OffersReader = async () => ({
  card: [
    {
      id: "m".repeat(64),
      mode: "test",
      currency: "USD",
      amountMinor: 1_200,
      formattedAmount: "$12.00",
      interval: "month",
      learnerCount: 1,
    },
    {
      id: "y".repeat(64),
      mode: "test",
      currency: "USD",
      amountMinor: 12_300,
      formattedAmount: "$123.00",
      interval: "year",
      learnerCount: 1,
    },
  ],
  funding: [
    {
      programId: "az-esa",
      totalMinor: 45_600,
      termMonths: 12,
      refundPolicy: "full-to-account",
      refundSummary: "Refunds go back to the program account.",
    },
  ],
});

const reasons = async (pool: Pool, stage: string) =>
  Object.fromEntries(
    (
      await pool.query(
        `SELECT user_id,stopped_reason,accepted_at IS NOT NULL AS sent FROM amp_parent_followup_outbox
         WHERE stage=$1 ORDER BY user_id`,
        [stage],
      )
    ).rows.map((r) => [
      r.user_id,
      r.stopped_reason ?? (r.sent ? "sent" : "queued"),
    ]),
  );
const ledger = async (pool: Pool, intent: string) =>
  (
    await pool.query(
      `SELECT user_id,purpose,status,channel,approval_reference FROM amp_acquisition_messages
       WHERE intent_key=$1 ORDER BY user_id`,
      [intent],
    )
  ).rows;
/** Every account's welcome sent, hours ago: one message at a time. */
async function welcomed(pool: Pool) {
  await planFollowups(pool);
  await drain(pool);
  await backdateSends(pool, "5 hours");
}
const meter = (pool: Pool, learnerId: string, used: number) =>
  pool.query("UPDATE amp_learners SET free_online_used=$2 WHERE id=$1", [
    learnerId,
    used,
  ]);
const nameLearner = (pool: Pool, learnerId: string, name: string) =>
  pool.query("UPDATE amp_learners SET name=$2 WHERE id=$1", [learnerId, name]);
const discloseProvider = (pool: Pool) =>
  pool.query(
    `INSERT INTO amp_consent_policy(singleton,generation,digest,notice_digest,policy,enabled,reviewed_until)
     VALUES (true,$1,'test','test','{"notice":{"processors":[{"name":"Resend"}]}}',true,'infinity')`,
    [randomUUID()],
  );
/** The problem practice planned after the last answer, still open: what
 * the learner left off at (summary.ts `nextSkill`). */
const openProblem = (pool: Pool, learnerId: string, skillId: string) =>
  pool.query(
    `INSERT INTO amp_instances(id,learner_id,content)
     VALUES ($1,$2,jsonb_build_object('selection',jsonb_build_object('reason','explore'),
       'public',jsonb_build_object('skillId',$3::text)))`,
    [randomUUID(), learnerId, skillId],
  );
/** A hand send recorded after the fact (the weekly, a hand follow-up). */
const handSent = (pool: Pool, email: string, ago: string) =>
  pool.query("SELECT now()-$1::interval AS at", [ago]).then(({ rows }) =>
    runPipelineCommand(pool, {
      action: "import-sent",
      email,
      eventKey: randomUUID(),
      sender: "founder@example.com",
      recipient: email,
      subject: "AMP Weekly",
      sentAt: (rows[0].at as Date).toISOString(),
      messageId: randomUUID(),
      threadId: randomUUID(),
      purpose: "followup",
      intentKey: `weekly-${randomUUID()}`,
    }),
  );
const both = async (pool: Pool, stages: readonly AutomaticStage[] = ALL) => ({
  ...(await planFollowups(pool, { stages })),
  ...(await planReminders(pool, { stages })),
});

test(
  "off by default: the job's default stages queue and send no reminder, even when accounts qualify",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await signup(pool, "three");
      await persona(pool, "three", "myself");
      const three = await learner(pool, "three", { adult: true });
      await signup(pool, "seven");
      await persona(pool, "seven", "myself");
      const seven = await learner(pool, "seven", { adult: true });
      await welcomed(pool);
      await answer(pool, three, 8, "73 hours");
      await meter(pool, three, 8);
      await answer(pool, seven, 8, "169 hours");
      await meter(pool, seven, 8);

      for (const planned of [
        await planReminders(pool),
        await planReminders(pool, { stages: followupStages({}) }),
      ])
        assert.deepEqual(planned, {
          comeBack: 0,
          quietWorkbook: 0,
          afterTrial: 0,
        });
      // The same accounts qualify: switched on, each is queued once.
      assert.deepEqual(await planReminders(pool, { stages: ALL }), {
        comeBack: 1,
        quietWorkbook: 1,
        afterTrial: 0,
      });
      const never: OffersReader = async () =>
        assert.fail("offers read for a stage that is off");
      assert.deepEqual(await drain(pool, { offers: never }), []);
      assert.deepEqual(await reasons(pool, "come_back"), {
        three: "stage-off",
      });
      assert.deepEqual(await reasons(pool, "quiet_workbook"), {
        seven: "stage-off",
      });
      assert.deepEqual(await ledger(pool, "come-back"), []);
      assert.deepEqual(await ledger(pool, "quiet-workbook"), []);
    }),
);

test(
  "the come-back note: 3 quiet days after a first result, once, recent moments only, stopped by an answer, a hand message or the cap",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await discloseProvider(pool);
      const ids: Record<string, string> = {};
      for (const [id, as] of [
        ["maya", "parent"],
        ["adult", "myself"],
        ["early", "myself"],
        ["old", "myself"],
        ["few", "myself"],
        ["paid", "myself"],
        ["done", "myself"],
        ["teach", "teacher"],
        ["back", "myself"],
        ["hand", "myself"],
        ["capped", "myself"],
      ] as const) {
        await signup(pool, id);
        await persona(pool, id, as);
        ids[id] = await learner(pool, id, { adult: as === "myself" });
      }
      await nameLearner(pool, ids.maya!, "Maya");
      await pool.query(
        `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,activated_at,ends_at,account_id)
           VALUES ($1,'paid@example.com',12,'scholarship','automail-test',now(),now()+interval '1 year','amp|paid')`,
        [randomUUID()],
      );
      await welcomed(pool);
      const quietFor: Record<string, [number, string]> = {
        maya: [8, "73 hours"],
        adult: [10, "73 hours"],
        early: [8, "50 hours"],
        old: [8, "100 hours"],
        few: [3, "73 hours"],
        paid: [8, "73 hours"],
        done: [8, "73 hours"],
        teach: [8, "73 hours"],
        back: [8, "73 hours"],
        hand: [8, "73 hours"],
        capped: [8, "73 hours"],
      };
      for (const [id, [n, ago]] of Object.entries(quietFor)) {
        await answer(pool, ids[id]!, n, ago);
        await meter(pool, ids[id]!, id === "done" ? FREE_ONLINE_PROBLEMS : n);
      }
      await openProblem(pool, ids.maya!, "equivalent-fractions");
      await pool.query(
        `INSERT INTO amp_level_days(learner_id,day,frontier,policy_version) VALUES
         ($1,current_date-5,'{"overall":{"level":3,"sd":0.5,"answered":4},"strands":{"fractions":{"level":3.1,"sd":0.6,"answered":4}}}','test'),
         ($1,current_date-3,'{"overall":{"level":4,"sd":0.4,"answered":8},"strands":{"fractions":{"level":4.2,"sd":0.5,"answered":8}}}','test')`,
        [ids.maya],
      );

      const planned = await both(pool);
      // Not 50 hours quiet, not a moment over a day old, not before a first
      // result, not paid, not with every free problem used.
      assert.equal(planned.comeBack, 6);
      assert.equal(planned.quietWorkbook, 0);
      assert.equal(planned.nudge, 0);
      assert.equal(planned.firstResult, 0);

      // After planning: one learner answers, the weekly reaches another,
      // and a third has had five messages in two weeks.
      await answer(pool, ids.back!, 1);
      await handSent(pool, "hand@example.com", "1 day");
      for (const ago of ["4 days", "5 days", "6 days", "7 days"])
        await handSent(pool, "capped@example.com", ago);

      const byStage = {};
      const run = await deliverDue(
        pool,
        config,
        async () => ({
          accepted: `re_${randomUUID()}`,
        }),
        { stages: ALL, offers, byStage },
      );
      assert.deepEqual(byStage, {
        come_back: {
          sent: 2,
          unclear: 0,
          stopped: {
            "answered-since": 1,
            "mail-cap": 1,
            "not-for-persona": 1,
            "recent-mail": 1,
          },
          deferred: {},
        },
      });
      assert.equal(run.sent, 2);
      assert.deepEqual(await reasons(pool, "come_back"), {
        adult: "sent",
        back: "answered-since",
        capped: "mail-cap",
        hand: "recent-mail",
        maya: "sent",
        teach: "not-for-persona",
      });
      const sent = new Map(
        (
          await pool.query(
            "SELECT user_id,payload FROM amp_parent_followup_outbox WHERE stage='come_back' AND accepted_at IS NOT NULL",
          )
        ).rows.map((r) => [r.user_id, r.payload]),
      );
      const maya = sent.get("maya");
      assert.equal(maya.subject, "Where Maya is working now, and what’s next");
      for (const line of [
        "Hi Reader,",
        "- 8 answers, 6 right",
        "Where Maya is working now:",
        "- Number & operations: Grade 4, up from Grade 3 on the first day",
        "Maya left off at Recognizing equivalent fractions.",
        "Maya has 92 free problems left.",
        "Continue learning:\nhttps://amp.example.com/",
      ])
        assert.ok(maya.text.includes(line), `${line}\n${maya.text}`);
      assert.doesNotMatch(
        `${maya.subject}\n${maya.text}`,
        /come back|miss|lose|streak|behind|your child|plan|\$/i,
      );
      const adult = sent.get("adult");
      assert.equal(adult.subject, "Where you’re working now, and what’s next");
      // Nothing open in practice: no skill named.
      assert.doesNotMatch(adult.text, /left off/);
      assert.ok(adult.text.includes("You have 90 free problems left."));

      assert.deepEqual(
        (await ledger(pool, "come-back")).map((r) => [
          r.user_id,
          r.status,
          r.channel,
          r.approval_reference,
        ]),
        [
          [
            "adult",
            "sent",
            "app",
            "template:come-back-v1:founder read the rendered previews, test",
          ],
          [
            "maya",
            "sent",
            "app",
            "template:come-back-v1:founder read the rendered previews, test",
          ],
        ],
      );
      // Once per account.
      assert.equal((await planReminders(pool, { stages: ALL })).comeBack, 0);
    }),
);

test(
  "the workbook note: 7 quiet days, once, only with a free workbook to print, never a third reminder",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const ids: Record<string, string> = {};
      for (const [id, used] of [
        ["wb", 1],
        ["none", 5],
        ["wbback", 0],
      ] as const) {
        await signup(pool, id);
        await persona(pool, id, "myself");
        ids[id] = await learner(pool, id, { adult: true, workbooksUsed: used });
      }
      await welcomed(pool);
      for (const id of Object.keys(ids)) {
        await answer(pool, ids[id]!, 12, "169 hours");
        await meter(pool, ids[id]!, 12);
      }
      const planned = await both(pool);
      assert.equal(planned.quietWorkbook, 3);
      // Its come-back moment is days old: never queued now.
      assert.equal(planned.comeBack, 0);
      await answer(pool, ids.wbback!, 1);
      const sent = await drain(pool, { stages: ALL, offers });
      assert.deepEqual(await reasons(pool, "quiet_workbook"), {
        none: "no-workbook-left",
        wb: "sent",
        wbback: "answered-since",
      });
      assert.equal(sent.length, 1);
      const [mail] = sent;
      assert.equal(mail!.subject, "A workbook made for you, at today’s level");
      for (const line of [
        "You have 4 free workbooks to print.",
        "Infinite, personalized workbooks",
        "- An answer key with worked steps for every problem",
        `Print a workbook:\nhttps://amp.example.com/learners/${ids.wb}/workbooks`,
      ])
        assert.ok(mail!.text.includes(line), `${line}\n${mail!.text}`);
      assert.equal((await ledger(pool, "quiet-workbook")).length, 1);
      // Once per account, and nothing after it for a quiet learner.
      assert.deepEqual(await planReminders(pool, { stages: ALL }), {
        comeBack: 0,
        quietWorkbook: 0,
        afterTrial: 0,
      });
    }),
);

test(
  "the note after the free start: 3 days after it, once, how to pay for the account's route, never after an invoice or a hand message",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const accounts: [string, "parent" | "myself", "az-esa" | undefined][] = [
        ["card", "myself", undefined],
        ["esa", "myself", "az-esa"],
        // At the limit of unpaid access while the program pays
        // (pending-access.ts): three accesses that ended unpaid.
        ["esaused", "myself", "az-esa"],
        ["invoiced", "myself", undefined],
        ["handsince", "myself", undefined],
        ["paid", "myself", undefined],
        ["bare", "myself", undefined],
      ];
      const ids: Record<string, string> = {};
      for (const [id, as, program] of accounts) {
        await signup(pool, id, program ? { program } : {});
        await persona(pool, id, as);
        ids[id] = await learner(pool, id, { adult: true });
      }
      await welcomed(pool);
      for (const [id] of accounts) {
        await answer(pool, ids[id]!, 20, "3 days");
        await answer(pool, ids[id]!, 1);
        await meter(pool, ids[id]!, FREE_ONLINE_PROBLEMS);
      }
      assert.equal((await both(pool)).trialEnd, 7);
      await drain(pool, { stages: ALL, offers });
      assert.equal(Object.keys(await reasons(pool, "trial_end")).length, 7);
      // One that ended unpaid is under the limit: still told it starts at
      // the invoice.
      await pool.query(
        "INSERT INTO amp_funded_pending_eligibility(account_id,recipient_email,program_id,invoice_id) VALUES ('amp|esa','esa@example.com','az-esa',$1)",
        [randomUUID()],
      );
      for (let i = 0; i < FUNDED_PENDING_LIMIT; i++)
        await pool.query(
          "INSERT INTO amp_funded_pending_eligibility(account_id,recipient_email,program_id,invoice_id) VALUES ('amp|esaused','esaused@example.com','az-esa',$1)",
          [randomUUID()],
        );
      // Three days and an hour later.
      await backdateSends(pool, "73 hours");
      assert.equal((await planReminders(pool)).afterTrial, 0, "off by default");
      await pool.query(
        `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,activated_at,ends_at,account_id)
           VALUES ($1,'paid@example.com',12,'scholarship','automail-test',now(),now()+interval '1 year','amp|paid')`,
        [randomUUID()],
      );
      assert.equal(
        (await planReminders(pool, { stages: ALL })).afterTrial,
        6,
        "never after a purchase",
      );
      await pool.query(
        `INSERT INTO amp_funding_invoice_intents(id,idempotency_key,parent_email,student_billing_name,offer_snapshot,created_at,expires_at)
         VALUES ('invoice-started',$1,'invoiced@example.com','Learner','{}',now(),now()+interval '14 days')`,
        [randomUUID()],
      );
      await handSent(pool, "handsince@example.com", "1 day");

      // Nothing on sale: never this note without a price. It waits.
      const empty: OffersReader = async () => ({ card: [], funding: [] });
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=now()+interval '1 hour' WHERE stage='after_trial' AND user_id<>'bare'",
      );
      assert.deepEqual(await drain(pool, { stages: ALL, offers: empty }), []);
      assert.equal((await reasons(pool, "after_trial")).bare, "queued");
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=now() WHERE stage='after_trial'",
      );

      const sent = new Map(
        (await drain(pool, { stages: ALL, offers })).map((m) => [m.to, m]),
      );
      assert.deepEqual(await reasons(pool, "after_trial"), {
        bare: "sent",
        card: "sent",
        esa: "sent",
        esaused: "sent",
        handsince: "hand-message-since",
        invoiced: "invoice-started",
      });
      const card = sent.get("card@example.com")!;
      assert.equal(card.subject, "How to start your AMP plan");
      for (const line of [
        "Choose a plan:\nhttps://amp.example.com/account/plans",
        "$123 a year or $12 a month.",
        "1. Open Choose a plan.",
        "Your answers, levels and workbooks stay in AMP",
        "If cost is ever in the way, say so. I’m happy to give out scholarships.",
      ])
        assert.ok(card.text.includes(line), `${line}\n${card.text}`);
      const esa = sent.get("esa@example.com")!;
      assert.equal(
        esa.subject,
        "How to pay for your AMP plan with Arizona ESA",
      );
      for (const line of [
        "Pay with Arizona ESA:\nhttps://amp.example.com/purchase/arizona-esa",
        "$456 a year, paid from your Arizona ESA by invoice.",
        "Refunds go back to the program account.",
        "2. Choose a year of AMP, and enter your name as it appears in your Arizona ESA account.",
        "3. Create the invoice. You get full access as soon as it’s created",
        "Practice starts again as soon as the invoice is created",
        "https://corpora.inc/esa/arizona-esa/",
      ])
        assert.ok(esa.text.includes(line), `${line}\n${esa.text}`);
      assert.doesNotMatch(esa.text, /scholarship|account\/plans|a month/);
      // Access while the program pays is spent: none at the invoice.
      const used = sent.get("esaused@example.com")!.text;
      for (const line of [
        "3. Create the invoice. We email it to you.",
        "Arizona ESA can take a few days to pay. Practice starts again when it does.",
      ])
        assert.ok(used.includes(line), `${line}\n${used}`);
      assert.doesNotMatch(used, /full access|as soon as the invoice/);
      assert.deepEqual(
        (await ledger(pool, "after-trial")).map((r) => [r.user_id, r.status]),
        [
          ["bare", "sent"],
          ["card", "sent"],
          ["esa", "sent"],
          ["esaused", "sent"],
        ],
      );
      // Once per account.
      assert.equal((await planReminders(pool, { stages: ALL })).afterTrial, 0);
    }),
);

test(
  "a failing reminder plan never holds back the rest: the welcome is planned and sent, and the failure is logged and reported",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await signup(pool, "fresh");
      await persona(pool, "fresh", "parent");
      const lines: string[] = [];
      const { planned, remindersFailed } = await planDue(pool, {
        stages: ALL,
        log: (line) => lines.push(line),
        reminders: async () => {
          throw new Error("canceling statement due to statement timeout");
        },
      });
      assert.equal(planned.welcome, 1);
      assert.equal(remindersFailed, "Error");
      assert.deepEqual(
        lines.map((line) => JSON.parse(line)),
        [
          {
            event: "parent-followup-reminders-failed",
            severity: "ERROR",
            error: "Error",
            message: "canceling statement due to statement timeout",
          },
        ],
      );
      const byStage = {};
      const run = await deliverDue(
        pool,
        config,
        async () => ({ accepted: `re_${randomUUID()}` }),
        { stages: ALL, offers, byStage },
      );
      assert.equal(run.sent, 1);
      assert.deepEqual(await reasons(pool, "welcome"), { fresh: "sent" });
      assert.deepEqual(byStage, {
        welcome: { sent: 1, unclear: 0, stopped: {}, deferred: {} },
      });
    }),
);

test(
  "a run halted by the provider's setup counts its row unclear by stage too, so the counts add up",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await signup(pool, "halted");
      await persona(pool, "halted", "parent");
      await planFollowups(pool);
      const byStage = {};
      const run = await deliverDue(pool, config, async () => ({ setup: 401 }), {
        stages: ALL,
        offers,
        byStage,
        log: () => {},
      });
      assert.equal(run.halted, 401);
      assert.equal(run.unclear, 1);
      assert.deepEqual(byStage, {
        welcome: {
          sent: 0,
          unclear: 1,
          stopped: {},
          deferred: {},
        },
      });
    }),
);

test(
  "planning the quiet reminders reads a few index entries per learner, never every answer",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      // 200 accounts, each with a learner of 1,500 answers and 50 skips:
      // 300,000 answers in all. One of them went quiet 73 hours ago.
      const learners: string[] = [];
      for (let n = 0; n < 200; n++) {
        await signup(pool, `busy${n}`);
        await persona(pool, `busy${n}`, "myself");
        learners.push(await learner(pool, `busy${n}`, { adult: true }));
      }
      // Seeded in bulk: the per-answer evidence triggers (skill days and
      // evidence rows) play no part in planning and would take minutes.
      for (const trigger of [
        "amp_attempt_skill_evidence",
        "amp_attempt_skill_days",
      ])
        await pool.query(`ALTER TABLE amp_attempts DISABLE TRIGGER ${trigger}`);
      await pool.query(
        `WITH made AS (
           SELECT l.id AS learner_id,g,gen_random_uuid()::text AS problem,
             now()-interval '73 hours'-make_interval(mins=>g)
               -CASE WHEN l.id=$2 THEN interval '0' ELSE interval '-72 hours' END AS at
           FROM unnest($1::uuid[]) l(id) CROSS JOIN generate_series(1,1500) g),
         i AS (INSERT INTO amp_instances(id,learner_id,content) SELECT problem,learner_id,'{}' FROM made)
         INSERT INTO amp_attempts(id,learner_id,problem_id,request_id,outcome,created_at)
         SELECT problem,learner_id,problem,problem,
           jsonb_build_object('correct',true,'skillId','equivalent-fractions','createdAt',at),at FROM made`,
        [learners, learners[0]],
      );
      await pool.query(
        `INSERT INTO amp_instances(id,learner_id,content,created_at)
         SELECT gen_random_uuid()::text,l.id,jsonb_build_object('skipped',true,'skippedAt',now()-interval '100 hours'),
           now()-interval '100 hours'
         FROM unnest($1::uuid[]) l(id) CROSS JOIN generate_series(1,50)`,
        [learners],
      );
      for (const trigger of [
        "amp_attempt_skill_evidence",
        "amp_attempt_skill_days",
      ])
        await pool.query(`ALTER TABLE amp_attempts ENABLE TRIGGER ${trigger}`);
      await pool.query("ANALYZE");
      const db = await pool.connect();
      try {
        const runs: {
          Plan: Record<string, unknown>;
          "Execution Time": number;
        }[] = [];
        for (let run = 0; run < 3; run++) {
          await db.query("BEGIN");
          runs.push(
            (
              await db.query(
                `EXPLAIN (ANALYZE, FORMAT JSON) ${QUIET_PLAN}`,
                quietPlanValues(["come_back", "quiet_workbook"]),
              )
            ).rows[0]["QUERY PLAN"][0],
          );
          await db.query("ROLLBACK");
        }
        const ms = runs
          .map((r) => r["Execution Time"])
          .sort((a, b) => a - b)[1]!;
        const rows = new Map<string, number>();
        const walk = (node: Record<string, unknown>) => {
          const relation = node["Relation Name"] as string | undefined;
          if (relation)
            rows.set(
              relation,
              (rows.get(relation) ?? 0) +
                ((node["Actual Rows"] as number) +
                  ((node["Rows Removed by Filter"] as number) ?? 0)) *
                  ((node["Actual Loops"] as number) ?? 1),
            );
          for (const child of (node.Plans as Record<string, unknown>[]) ?? [])
            walk(child);
        };
        walk(runs[1]!.Plan);
        // The one quiet account is queued for the come-back note.
        assert.equal(
          (runs[1]!.Plan as { "Actual Rows": number })["Actual Rows"],
          1,
        );
        // Answers and skips: a few entries per learner (the newest of each,
        // and the 5th newest answer for the one chosen), never 300,000.
        for (const relation of ["amp_attempts", "amp_instances"])
          assert.ok(
            (rows.get(relation) ?? 0) <= 4 * learners.length + 20,
            `${relation}: ${rows.get(relation)} rows read (${JSON.stringify([...rows])})`,
          );
        assert.ok(ms < 500, `${ms} ms`);
        console.log(
          `  quiet plan over 300,000 answers: ${ms.toFixed(1)} ms, rows read ${JSON.stringify([...rows])}`,
        );
      } finally {
        await db.query("ROLLBACK").catch(() => {});
        db.release();
      }
    }),
);
