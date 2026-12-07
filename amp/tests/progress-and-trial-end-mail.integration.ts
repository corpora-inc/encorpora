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
  PROGRESS_ANSWERS,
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
const useAllFree = (pool: Pool, learnerId: string) =>
  pool.query("UPDATE amp_learners SET free_online_used=$2 WHERE id=$1", [
    learnerId,
    FREE_ONLINE_PROBLEMS,
  ]);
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
      await answer(pool, half, PROGRESS_ANSWERS);
      await answer(pool, done, 3, "2 days");
      await answer(pool, done, 1);
      await useAllFree(pool, done);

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
      const sent = await drain(pool);
      for (const mail of sent)
        assert.doesNotMatch(
          mail.subject,
          /answered 50|free problems/,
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
  "the progress note: at the 50th answer, once, recent moments only, numbers and a name only where they may go",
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
      await pool.query(
        `INSERT INTO amp_account_classifications(user_id,category,note) VALUES
           ('staff','internal','test'),('aunt','friends_family','test')`,
      );
      await welcomed(pool);

      // 49 answers, long enough ago that the first result is past: not yet.
      await answer(pool, own, PROGRESS_ANSWERS - 1, "25 hours");
      assert.equal((await planFollowups(pool, { stages: ALL })).progress, 0);
      // The 50th: the note.
      await answer(pool, own, 1);
      await pool.query(
        "UPDATE amp_learners SET free_online_used=$2 WHERE id=$1",
        [own, PROGRESS_ANSWERS],
      );
      await pool.query(
        `INSERT INTO amp_level_days(learner_id,day,frontier,policy_version) VALUES
         ($1,current_date-2,'{"overall":{"level":3},"strands":{"fractions":{"level":3.2}}}','test'),
         ($1,current_date,'{"overall":{"level":4},"strands":{"fractions":{"level":4.1},"geometry":{"level":4}}}','test')`,
        [own],
      );
      await pool.query(
        `INSERT INTO amp_active_days(learner_id,day,surface,active_ms) VALUES
         ($1,current_date-2,'practice',1500000),($1,current_date,'practice',1200000)`,
        [own],
      );
      // A moment from before the switch: never queued.
      await answer(pool, late, PROGRESS_ANSWERS, "25 hours");
      for (const id of [hidden, aunt, staff, taught]) {
        await answer(pool, id, PROGRESS_ANSWERS - 1, "25 hours");
        await answer(pool, id, 1);
      }
      assert.equal((await planFollowups(pool, { stages: ALL })).progress, 5);

      const sent = new Map(
        (await drain(pool, { stages: ALL, offers })).map((m) => [m.to, m]),
      );
      const adult = sent.get("adult@example.com")!;
      assert.equal(adult.subject, "You’ve answered 50 problems");
      for (const line of [
        "Hi Reader,",
        "You’re halfway through the free start.",
        "- 50 answers, 38 right",
        "- 45 minutes over 2 days",
        "- 1 skill practiced",
        "Practiced most: Recognizing equivalent fractions.",
        "Your level in each part of math:",
        "- Fractions: Grade 4, up from Grade 3 on the first day",
        "From 50 answers. It sharpens with every one.",
        "You have 50 free problems left. A plan keeps practice going after them.",
        "Continuous assessment: every answer updates your level in each part of math.",
        "Infinite, personalized workbooks, each one made on the spot for you at today’s level.",
        "Earlier skills come back for review, so they stay learned.",
        "See the plans:\nhttps://amp.example.com/account/plans",
        "I read every reply.",
      ])
        assert.ok(adult.text.includes(line), `${line}\n${adult.text}`);
      assert.doesNotMatch(adult.text, /Geometry/, "only the areas answered");

      // A child's note while no consent notice names the provider: no
      // numbers, no name.
      const bare = sent.get("withheld@example.com")!;
      assert.equal(bare.subject, "Halfway through the free start");
      assert.doesNotMatch(
        `${bare.subject}\n${bare.text}`,
        /Maya|\d+ answers?|\d+ minutes?|Grade \d|\d+ right|\d+ free problems? left/,
      );
      assert.match(
        bare.text,
        /The learner is halfway through the free start\./,
      );

      // Family: the note, no sales line. Internal and a teacher: nothing.
      const family = sent.get("aunt@example.com")!;
      assert.equal(family.subject, "You’ve answered 50 problems");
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
      await answer(pool, shown, PROGRESS_ANSWERS - 1, "25 hours");
      await answer(pool, shown, 1);
      assert.equal((await planFollowups(pool, { stages: ALL })).progress, 1);
      const [named] = await drain(pool, { stages: ALL, offers });
      assert.equal(named!.subject, "Maya has answered 50 problems");
      for (const line of [
        "Maya is halfway through the free start.",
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
      const accounts: [string, "parent" | "myself", "az-esa" | undefined][] = [
        ["card", "myself", undefined],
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
      assert.equal(planned.trialEnd, 4);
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
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=now() WHERE stage='trial_end'",
      );

      const sent = new Map(
        (await drain(pool, { stages: ALL, offers })).map((m) => [m.to, m]),
      );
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
      assert.equal(sent.size, 3);
      assert.ok(sent.has("slow@example.com"));

      assert.deepEqual(
        Object.fromEntries(
          (await rows(pool, ["trial_end"])).map((r) => [
            r.user_id,
            r.stopped_reason ?? (r.sent ? "sent" : "queued"),
          ]),
        ),
        { card: "sent", esa: "sent", fam: "not-a-prospect", slow: "sent" },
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
