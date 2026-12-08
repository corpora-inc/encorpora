/**
 * The progress note and the free-start-finished note (docs/parent-signup.md,
 * "Automatic mail"): off until the job names them, then queued once per
 * account at their moment, sent under the same gates as the first result,
 * with a child's numbers only where they may go, and recorded in the
 * founder's record.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import {
  followupStages,
  type AutomaticStage,
} from "../src/parent-followup/contracts.js";
import { FREE_ONLINE_PROBLEMS } from "../src/learning/free-allowance.js";
import {
  PROGRESS_STEPS,
  planFollowups,
} from "../src/parent-followup/planner.js";
import {
  OffersUnavailable,
  type OffersReader,
} from "../src/parent-followup/offers.js";
import {
  answer,
  approveAll,
  backdateSends,
  drain,
  learner,
  options,
  persona,
  signup,
  withSchema,
} from "./helpers/automatic-mail.js";

const ALL: readonly AutomaticStage[] = followupStages({
  AMP_PARENT_FOLLOWUP_STAGES: "welcome,nudge,first_result,progress,trial_end",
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

const rows = async (pool: Pool, stages: string[]) =>
  (
    await pool.query(
      `SELECT user_id,stage,stopped_reason,accepted_at IS NOT NULL AS sent FROM amp_parent_followup_outbox
       WHERE stage=ANY($1::text[]) ORDER BY user_id,stage`,
      [stages],
    )
  ).rows;
const ledger = async (pool: Pool) =>
  (
    await pool.query(
      `SELECT user_id,purpose,intent_key,status,channel,approval_reference FROM amp_acquisition_messages
       WHERE intent_key IN ('progress','trial-end') ORDER BY user_id`,
    )
  ).rows;
/** Every account's welcome sent, hours ago: one message at a time. */
async function welcomed(pool: Pool) {
  await planFollowups(pool);
  await drain(pool);
  await backdateSends(pool, "5 hours");
}
/** The free meter at `used`, as the app's answers and skips leave it
 * (the `answer` fixture writes attempts only). */
const meter = (pool: Pool, learnerId: string, used: number) =>
  pool.query("UPDATE amp_learners SET free_online_used=$2 WHERE id=$1", [
    learnerId,
    used,
  ]);
const useAllFree = (pool: Pool, learnerId: string) =>
  meter(pool, learnerId, FREE_ONLINE_PROBLEMS);
/** Workbook answers recorded now: they count as answers, never on the
 * free meter. */
async function paper(pool: Pool, learnerId: string, n: number) {
  for (let i = 0; i < n; i++) {
    const sheet = randomUUID();
    await pool.query(
      "INSERT INTO amp_instances(id,learner_id,content) VALUES ($1,$2,'{}')",
      [sheet, learnerId],
    );
    await pool.query(
      `INSERT INTO amp_attempts(id,learner_id,problem_id,request_id,outcome)
       VALUES ($3,$1,$2,$3,jsonb_build_object('evidenceSource','paper','skillId','equivalent-fractions',
         'correct',true,'createdAt',now()))`,
      [learnerId, sheet, randomUUID()],
    );
  }
}
/** A skip in the app now: a step on the free meter. */
const skip = (pool: Pool, learnerId: string) =>
  pool.query(
    `INSERT INTO amp_instances(id,learner_id,content)
     VALUES ($1,$2,jsonb_build_object('skipped',true,'skippedAt',now()))`,
    [randomUUID(), learnerId],
  );
const nameLearner = (pool: Pool, learnerId: string, name: string) =>
  pool.query("UPDATE amp_learners SET name=$2 WHERE id=$1", [learnerId, name]);
const discloseProvider = (pool: Pool) =>
  pool.query(
    `INSERT INTO amp_consent_policy(singleton,generation,digest,notice_digest,policy,enabled,reviewed_until)
     VALUES (true,$1,'test','test','{"notice":{"processors":[{"name":"Resend"}]}}',true,'infinity')`,
    [randomUUID()],
  );

test(
  "off by default: the job's default stages queue and send neither note, even when accounts qualify",
  options,
  () =>
    withSchema(async (pool) => {
      // Every template approved, as after the founder's read.
      await approveAll(pool);
      await signup(pool, "half");
      await persona(pool, "half", "myself");
      const half = await learner(pool, "half", { adult: true });
      await signup(pool, "done");
      await persona(pool, "done", "myself");
      const done = await learner(pool, "done", { adult: true });
      await welcomed(pool);
      // Half the free problems answered now; every free problem used now.
      await answer(pool, half, PROGRESS_STEPS);
      await meter(pool, half, PROGRESS_STEPS);
      await answer(pool, done, 3, "2 days");
      await answer(pool, done, 1);
      await useAllFree(pool, done);

      // The live stages' runs never read the plans on sale.
      const never = async () => assert.fail("offers read for a live stage");
      // The planner's default and the job's default configuration (no
      // AMP_PARENT_FOLLOWUP_STAGES) queue neither note.
      for (const planned of [
        await planFollowups(pool),
        await planFollowups(pool, { stages: followupStages({}) }),
      ]) {
        assert.equal(planned.progress, 0);
        assert.equal(planned.trialEnd, 0);
      }
      assert.deepEqual(await rows(pool, ["progress", "trial_end"]), []);

      // The same accounts do qualify: a switched-on planner queues both.
      const on = await planFollowups(pool, { stages: ALL });
      assert.equal(on.progress, 1);
      assert.equal(on.trialEnd, 1);
      // The worker's default sends neither: each stops as `stage-off` before
      // anything is composed or recorded (and before any offer is read: this
      // drain has no offers reader to read with).
      const sent = await drain(pool, { offers: never });
      for (const mail of sent)
        assert.doesNotMatch(
          mail.subject,
          /halfway|free problems/,
          mail.subject,
        );
      assert.deepEqual(await rows(pool, ["progress", "trial_end"]), [
        {
          user_id: "done",
          stage: "trial_end",
          stopped_reason: "stage-off",
          sent: false,
        },
        {
          user_id: "half",
          stage: "progress",
          stopped_reason: "stage-off",
          sent: false,
        },
      ]);
      assert.deepEqual(await ledger(pool), []);
    }),
);

test(
  "the progress note: at half the free meter, once, recent moments only, numbers and a name only where they may go",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await signup(pool, "adult");
      await persona(pool, "adult", "myself");
      const own = await learner(pool, "adult", { adult: true });
      await signup(pool, "withheld");
      await persona(pool, "withheld", "parent");
      const hidden = await learner(pool, "withheld");
      await nameLearner(pool, hidden, "Maya");
      await signup(pool, "named", { program: "az-esa" });
      await persona(pool, "named", "parent");
      const shown = await learner(pool, "named");
      await nameLearner(pool, shown, "Maya");
      await signup(pool, "late");
      await persona(pool, "late", "myself");
      const late = await learner(pool, "late", { adult: true });
      await signup(pool, "aunt");
      await persona(pool, "aunt", "myself");
      const aunt = await learner(pool, "aunt", { adult: true });
      await signup(pool, "staff");
      await persona(pool, "staff", "myself");
      const staff = await learner(pool, "staff", { adult: true });
      await signup(pool, "teach");
      await persona(pool, "teach", "teacher");
      const taught = await learner(pool, "teach");
      await signup(pool, "workbook");
      await persona(pool, "workbook", "myself");
      const printed = await learner(pool, "workbook", { adult: true });
      await pool.query(
        `INSERT INTO amp_account_classifications(user_id,category,note) VALUES
           ('staff','internal','test'),('aunt','friends_family','test')`,
      );
      await welcomed(pool);

      // 49 answers, long enough ago that the first result is past: not yet.
      await answer(pool, own, PROGRESS_STEPS - 1, "25 hours");
      await meter(pool, own, PROGRESS_STEPS - 1);
      assert.equal((await planFollowups(pool, { stages: ALL })).progress, 0);
      // The 50th: the note.
      await answer(pool, own, 1);
      await meter(pool, own, PROGRESS_STEPS);
      await pool.query(
        // As the server stores them (repository.ts `saveLevelDay`): level,
        // width and answers per strand. Geometry has none: no area row.
        `INSERT INTO amp_level_days(learner_id,day,frontier,policy_version) VALUES
         ($1,current_date-2,'{"overall":{"level":3,"sd":0.5,"answered":10},"strands":{"fractions":{"level":3.2,"sd":0.5,"answered":10}}}','test'),
         ($1,current_date,'{"overall":{"level":4,"sd":0.4,"answered":50},"strands":{"fractions":{"level":4.1,"sd":0.4,"answered":50},"geometry":{"level":4,"sd":1,"answered":0}}}','test')`,
        [own],
      );
      await pool.query(
        `INSERT INTO amp_active_days(learner_id,day,surface,active_ms) VALUES
         ($1,current_date-2,'practice',1500000),($1,current_date,'practice',1200000)`,
        [own],
      );
      // A moment from before the switch: never queued.
      await answer(pool, late, PROGRESS_STEPS, "25 hours");
      await meter(pool, late, PROGRESS_STEPS);
      for (const id of [hidden, aunt, staff, taught]) {
        await answer(pool, id, PROGRESS_STEPS - 1, "25 hours");
        await answer(pool, id, 1);
        await meter(pool, id, PROGRESS_STEPS);
      }
      // 49 in the app and 5 from a printed workbook: 54 answers, 49 on the
      // free meter, so not halfway yet.
      await answer(pool, printed, PROGRESS_STEPS - 1, "25 hours");
      await meter(pool, printed, PROGRESS_STEPS - 1);
      await paper(pool, printed, 5);
      assert.equal((await planFollowups(pool, { stages: ALL })).progress, 5);
      assert.equal(
        (await rows(pool, ["progress"])).some((r) => r.user_id === "workbook"),
        false,
      );

      const sent = new Map(
        (await drain(pool, { stages: ALL, offers })).map((m) => [m.to, m]),
      );
      const adult = sent.get("adult@example.com")!;
      assert.equal(adult.subject, "You’re halfway through the free problems");
      for (const line of [
        "Hi Reader,",
        "You have used 50 of the 100 free problems.",
        "- 50 answers, 38 right",
        "- 45 minutes over 2 days",
        "- 1 skill practiced",
        "Practiced most: Recognizing equivalent fractions.",
        "Where you are working now:",
        "- Number & operations: Grade 4, up from Grade 3 on the first day",
        "That is from 50 answers. AMP checks your level with every one, so the more you do, the better each lesson fits.",
        "You have 50 free problems left. A plan keeps practice going after them.",
        "Continuous assessment: every answer updates your level in each part of math.",
        "Infinite, personalized workbooks, each one made on the spot for you at today’s level.",
        "Earlier skills come back for review, so they stay learned.",
        "See the plans:\nhttps://amp.example.com/account/plans",
        "I read every reply.",
      ])
        assert.ok(adult.text.includes(line), `${line}\n${adult.text}`);
      assert.doesNotMatch(adult.text, /Geometry/, "only the areas answered");
      // The same level drawn: one bar, read as its words.
      assert.match(
        adult.html,
        /role="img" aria-label="Number &amp; operations: Grade 4, up from Grade 3 on the first day"/,
      );

      // A child's note while no consent notice names the provider: no
      // numbers, no name.
      const bare = sent.get("withheld@example.com")!;
      assert.equal(bare.subject, "Halfway through the free problems");
      assert.doesNotMatch(
        `${bare.subject}\n${bare.text}`,
        /Maya|\d+ answers?|\d+ minutes?|Grade \d|\d+ right|\d+ free problems? left/,
      );
      assert.match(
        bare.text,
        /The learner is halfway through the free problems\./,
      );

      // Family: the note, no sales line. Internal and a teacher: nothing.
      const family = sent.get("aunt@example.com")!;
      assert.equal(family.subject, "Your progress in AMP");
      assert.doesNotMatch(
        family.text,
        /free problems? left|With a plan|plans/i,
      );
      assert.equal(sent.size, 3);
      const reasons = Object.fromEntries(
        (await rows(pool, ["progress"]))
          .filter((r) => !r.sent)
          .map((r) => [r.user_id, r.stopped_reason]),
      );
      assert.deepEqual(reasons, {
        staff: "not-a-prospect",
        teach: "not-for-persona",
      });

      // With the provider named in the notice, the child's name and numbers
      // go, and the account's program is the way to pay.
      await discloseProvider(pool);
      await answer(pool, shown, PROGRESS_STEPS - 1, "25 hours");
      await answer(pool, shown, 1);
      await meter(pool, shown, PROGRESS_STEPS);
      // A skip in the app is a step on the meter too: the printed workbook's
      // learner reaches half with it.
      await skip(pool, printed);
      await meter(pool, printed, PROGRESS_STEPS);
      assert.equal((await planFollowups(pool, { stages: ALL })).progress, 2);
      const notes = new Map(
        (await drain(pool, { stages: ALL, offers })).map((m) => [m.to, m]),
      );
      assert.match(
        notes.get("workbook@example.com")!.text,
        /- 54 answers, 42 right/,
        "every answer is work done; the meter alone sets the moment",
      );
      const named = notes.get("named@example.com");
      assert.equal(named!.subject, "Maya is halfway through the free problems");
      for (const line of [
        "Maya has used 50 of the 100 free problems.",
        "THE WORK SO FAR\nWhat Maya has done",
        "- 50 answers, 38 right",
        "Every answer tells AMP where Maya really is",
        "Continuous assessment: every answer updates Maya’s level in each part of math.",
        "Have Arizona ESA funds? They can pay for AMP.\nhttps://amp.example.com/purchase/arizona-esa",
        "any question about Maya’s progress",
      ])
        assert.ok(named!.text.includes(line), `${line}\n${named!.text}`);
      assert.doesNotMatch(named!.text, /your child|account\/plans/i);

      // Once per account; the record holds each send under its intent.
      await answer(pool, own, 20);
      assert.equal((await planFollowups(pool, { stages: ALL })).progress, 0);
      assert.deepEqual(
        (await ledger(pool)).map((r) => [r.user_id, r.intent_key, r.status]),
        [
          ["adult", "progress", "sent"],
          ["aunt", "progress", "sent"],
          ["named", "progress", "sent"],
          ["withheld", "progress", "sent"],
          ["workbook", "progress", "sent"],
        ],
      );
      const record = (await ledger(pool))[0];
      assert.equal(record.purpose, "followup");
      assert.equal(record.channel, "app");
      assert.equal(
        record.approval_reference,
        "template:progress-v1:founder read the rendered previews, test",
      );
    }),
);

test(
  "the free-start-finished note: when the free problems are used, once, prospects only, the price from the offers on sale",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const accounts: [
        string,
        "parent" | "myself",
        "az-esa" | "ar-efa" | undefined,
      ][] = [
        ["card", "myself", undefined],
        // A program with nothing on sale: the card plans, in full.
        ["arfunds", "myself", "ar-efa"],
        // Nothing on sale at all.
        ["bare", "myself", undefined],
        ["esa", "parent", "az-esa"],
        ["paid", "myself", undefined],
        ["fam", "myself", undefined],
        ["slow", "myself", undefined],
        ["old", "myself", undefined],
      ];
      const ids: Record<string, string> = {};
      for (const [id, as, program] of accounts) {
        await signup(pool, id, program ? { program } : {});
        await persona(pool, id, as);
        ids[id] = await learner(pool, id, { adult: as === "myself" });
      }
      await pool.query(
        "INSERT INTO amp_account_classifications(user_id,category,note) VALUES ('fam','friends_family','test')",
      );
      await pool.query(
        `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,activated_at,ends_at,account_id)
           VALUES ($1,'paid@example.com',12,'scholarship','automail-test',now(),now()+interval '1 year','amp|paid')`,
        [randomUUID()],
      );
      await welcomed(pool);
      // Every free problem used: most long ago, the last one now. A paper
      // workbook's answer now never counts as the moment.
      for (const [id] of accounts) {
        await answer(pool, ids[id]!, 20, "3 days");
        if (id !== "old") await answer(pool, ids[id]!, 1);
        await useAllFree(pool, ids[id]!);
      }
      const sheet = randomUUID();
      await pool.query(
        "INSERT INTO amp_instances(id,learner_id,content) VALUES ($1,$2,'{}')",
        [sheet, ids.old],
      );
      await pool.query(
        `INSERT INTO amp_attempts(id,learner_id,problem_id,request_id,outcome)
         VALUES ($3,$1,$2,$3,jsonb_build_object('evidenceSource','paper','skillId','equivalent-fractions',
           'correct',true,'createdAt',now()))`,
        [ids.old, sheet, randomUUID()],
      );
      const planned = await planFollowups(pool, { stages: ALL });
      // Not the paying account (planned only for prospects' access), not the
      // one whose moment is days old.
      assert.equal(planned.trialEnd, 6);
      assert.equal(planned.progress, 0, "21 answers: never half");

      // The offers can't be read: the row waits and asks again.
      const down: OffersReader = async () => {
        throw new OffersUnavailable("HTTP 503");
      };
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=now()+interval '1 hour' WHERE stage='trial_end' AND user_id<>'slow'",
      );
      assert.deepEqual(await drain(pool, { stages: ALL, offers: down }), []);
      const waiting = (
        await pool.query(
          "SELECT stopped_at,available_at>now() AS later FROM amp_parent_followup_outbox WHERE user_id='slow' AND stage='trial_end'",
        )
      ).rows[0];
      assert.deepEqual(waiting, { stopped_at: null, later: true });
      assert.deepEqual(await ledger(pool), []);
      // Nothing on sale (card billing off, no program offer): never the
      // note without a price. It waits, then stops at its deadline.
      const empty: OffersReader = async () => ({ card: [], funding: [] });
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=CASE WHEN user_id='bare' THEN now() ELSE now()+interval '1 hour' END WHERE stage='trial_end'",
      );
      assert.deepEqual(await drain(pool, { stages: ALL, offers: empty }), []);
      assert.deepEqual(
        (
          await pool.query(
            "SELECT stopped_at,available_at>now() AS later FROM amp_parent_followup_outbox WHERE user_id='bare' AND stage='trial_end'",
          )
        ).rows[0],
        { stopped_at: null, later: true },
      );
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=now(),send_by=now()-interval '1 second' WHERE user_id='bare' AND stage='trial_end'",
      );
      assert.deepEqual(await drain(pool, { stages: ALL, offers: empty }), []);
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=now() WHERE stage='trial_end' AND stopped_at IS NULL",
      );

      // The offers are read with no lock held: a row locked by the worker
      // (and so its transaction and the address's lock) would refuse this.
      let probes = 0;
      const probe: OffersReader = async () => {
        probes++;
        await pool.query(
          "SELECT 1 FROM amp_parent_followup_outbox WHERE stage='trial_end' FOR UPDATE NOWAIT",
        );
        return offers();
      };
      const sent = new Map(
        (await drain(pool, { stages: ALL, offers: probe })).map((m) => [
          m.to,
          m,
        ]),
      );
      assert.ok(probes > 0);
      const card = sent.get("card@example.com")!;
      assert.equal(card.subject, "You’ve finished the 100 free problems");
      for (const line of [
        "You have used all 100 free problems. Here is where you got to, and how to keep going.",
        "Choose a plan:\nhttps://amp.example.com/account/plans",
        "THE WORK SO FAR\nWhat you reached",
        "- 21 answers",
        "Practice in AMP pauses here. A plan picks up right where you stopped.",
        "A plan keeps all of it going, with no limit:",
        "Infinite, personalized workbooks",
        "$123 a year or $12 a month.",
        "Plans come with a 30‑day money‑back guarantee.",
        "I read every reply.",
        "If cost is ever in the way, say so. I’m happy to give out scholarships.",
      ])
        assert.ok(card.text.includes(line), `${line}\n${card.text}`);

      // A child's note without the provider in the notice: no numbers; the
      // program's invoice price and refund terms, its pay page as the
      // button, no scholarship line.
      const esa = sent.get("esa@example.com")!;
      assert.equal(esa.subject, "The 100 free problems are done");
      for (const line of [
        "The learner has used all 100 free problems. The levels and everything practiced are in AMP.",
        "Pay with Arizona ESA:\nhttps://amp.example.com/purchase/arizona-esa",
        "$456 a year, paid from your Arizona ESA by invoice.",
        "Refunds go back to the program account.",
      ])
        assert.ok(esa.text.includes(line), `${line}\n${esa.text}`);
      assert.doesNotMatch(
        esa.text,
        /\d+ answers?|\d+ minutes?|Grade \d|scholarship|guarantee/,
      );
      // A program with no offer on sale: the card variant in full, one check
      // for the button, the price, the terms and the scholarship line.
      const ar = sent.get("arfunds@example.com")!;
      for (const line of [
        "Choose a plan:\nhttps://amp.example.com/account/plans",
        "$123\u00a0a\u00a0year or $12\u00a0a\u00a0month.",
        "Plans come with a 30‑day money‑back guarantee.",
        "If cost is ever in the way, say so. I’m happy to give out scholarships.",
      ])
        assert.ok(ar.text.includes(line), `${line}\n${ar.text}`);
      assert.doesNotMatch(ar.text, /Arkansas|purchase\//);
      assert.equal(sent.size, 4);
      assert.ok(sent.has("slow@example.com"));

      assert.deepEqual(
        Object.fromEntries(
          (await rows(pool, ["trial_end"])).map((r) => [
            r.user_id,
            r.stopped_reason ?? (r.sent ? "sent" : "queued"),
          ]),
        ),
        {
          arfunds: "sent",
          bare: "window-ended",
          card: "sent",
          esa: "sent",
          fam: "not-a-prospect",
          slow: "sent",
        },
      );
      const record = (await ledger(pool)).find((r) => r.user_id === "card");
      assert.deepEqual(record, {
        user_id: "card",
        purpose: "followup",
        intent_key: "trial-end",
        status: "sent",
        channel: "app",
        approval_reference:
          "template:trial-end-v1:founder read the rendered previews, test",
      });
      // Once per account.
      await answer(pool, ids.card!, 1);
      assert.equal((await planFollowups(pool, { stages: ALL })).trialEnd, 0);
    }),
);
