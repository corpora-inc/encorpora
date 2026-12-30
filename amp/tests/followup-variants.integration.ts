/**
 * The variants of the automatic mail (docs/parent-signup.md, "Variants") on
 * PostgreSQL: with them off, a study member and a learner of a few answers
 * get exactly what they get without them, approved or not; on, the study
 * member's welcome and quiet reminders, and the next-day note with its
 * held-out half and the query that reads both.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Pool } from "pg";
import { runPipelineCommand } from "../src/acquisition/pipeline.js";
import { FamilyRepository } from "../src/family/repository.js";
import {
  VARIANT_TEMPLATES,
  followupStages,
  templateVersions,
} from "../src/parent-followup/contracts.js";
import { heldOut } from "../src/parent-followup/holdout.js";
import {
  planDue,
  planFollowups,
  planReminders,
} from "../src/parent-followup/planner.js";
import { joinStudy, stopSharing } from "../src/research/join.js";
import { researchConsent } from "../src/research/join-terms.js";
import {
  answer,
  approveAll,
  backdateSends,
  drain,
  learner,
  options,
  outbox,
  persona,
  signup,
  withSchema,
} from "./helpers/automatic-mail.js";

const EIGHT =
  "welcome,nudge,first_result,progress,trial_end,come_back,quiet_workbook,after_trial";
const eight = followupStages({ AMP_PARENT_FOLLOWUP_STAGES: EIGHT });
const plus = (names: string) =>
  followupStages({ AMP_PARENT_FOLLOWUP_STAGES: `${EIGHT},${names}` });

const join = (pool: Pool, id: string) =>
  joinStudy(new FamilyRepository(pool, false), `amp|${id}`, {
    application: {
      role: "parent",
      learners: 1,
      bands: ["3-5"],
      setting: "home",
      place: "GA",
      tests: [],
    },
    consent: { version: researchConsent.version, agreed: true },
  });
const plan = async (pool: Pool, stages: typeof eight) => ({
  ...(await planFollowups(pool, { stages })),
  ...(await planReminders(pool, { stages })),
});
const disclose = (pool: Pool) =>
  pool.query(
    `INSERT INTO amp_consent_policy(singleton,generation,digest,notice_digest,policy,enabled,reviewed_until)
     VALUES (true,$1,'test','test','{"notice":{"processors":[{"name":"Resend"}]}}',true,'infinity')`,
    [randomUUID()],
  );
const welcomed = async (pool: Pool) => {
  await planFollowups(pool);
  await drain(pool);
  await backdateSends(pool, "5 hours");
};
const stageOf = async (pool: Pool, id: string, stage: string) => {
  const row = (await outbox(pool, id)).find((r) => r.stage === stage);
  return row
    ? `${row.template_version} ${row.stopped_reason ?? (row.sent ? "sent" : "queued")}`
    : null;
};
/** Account ids on one side of the next-day note's draw. */
const side = (held: boolean, prefix: string) => {
  for (let i = 0; ; i++)
    if (heldOut("next-day-v1", `${prefix}${i}`) === held)
      return `${prefix}${i}`;
};

test(
  "off, everything approved: a study member and a few answers get what they always did",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const ids: Record<string, string> = {};
      for (const id of ["study", "few", "eight"]) {
        await signup(pool, id);
        await persona(pool, id, "myself");
        ids[id] = await learner(pool, id, { adult: true });
      }
      await join(pool, "study");
      await planFollowups(pool, { stages: eight });
      const welcomes = await drain(pool, { stages: eight });
      assert.deepEqual(
        welcomes.map((m) => m.subject),
        Array(3).fill("Your next step is waiting"),
      );
      await backdateSends(pool, "30 hours");
      await answer(pool, ids.study!, 8, "73 hours");
      await answer(pool, ids.few!, 3, "23 hours 5 minutes");
      await answer(pool, ids.eight!, 8, "23 hours 5 minutes");
      assert.deepEqual(await plan(pool, eight), {
        welcome: 0,
        nudge: 1,
        firstResult: 1,
        progress: 0,
        trialEnd: 0,
        comeBack: 0,
        quietWorkbook: 0,
        afterTrial: 0,
      });
      await drain(pool, { stages: eight });
      assert.equal(await stageOf(pool, "few", "nudge"), "nudge-v2 sent");
      assert.equal(await stageOf(pool, "eight", "nudge"), null);
      assert.equal(await stageOf(pool, "study", "welcome"), "welcome-v2 sent");
      assert.equal(await stageOf(pool, "study", "come_back"), null);
    }),
);

test("on but not approved: a variant takes no one's place", options, () =>
  withSchema(async (pool) => {
    for (const templateVersion of ["welcome-v2", "nudge-v2"] as const)
      await runPipelineCommand(pool, {
        action: "approve-template",
        templateVersion,
        reference: "test",
      });
    const stages = plus("welcome_study,next_day");
    await signup(pool, "study");
    await persona(pool, "study", "myself");
    const id = await learner(pool, "study", { adult: true });
    await join(pool, "study");
    await planFollowups(pool, { stages });
    await drain(pool, { stages });
    assert.equal(await stageOf(pool, "study", "welcome"), "welcome-v2 sent");
    await backdateSends(pool, "30 hours");
    await answer(pool, id, 2, "23 hours 5 minutes");
    await planFollowups(pool, { stages });
    await drain(pool, { stages });
    assert.equal(await stageOf(pool, "study", "nudge"), "nudge-v2 sent");
  }),
);

test(
  "the study member's welcome replaces the welcome, once, and stops if they leave first",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const stages = plus("welcome_study");
      for (const id of ["joined", "left", "plain", "bought"]) {
        await signup(pool, id);
        await persona(pool, id, "parent");
        await learner(pool, id);
      }
      for (const id of ["joined", "left", "bought"]) await join(pool, id);
      await pool.query(
        `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,activated_at,ends_at,account_id)
         VALUES ($1,'bought@example.com',12,'scholarship','variants-test',now(),now()+interval '1 year','amp|bought')`,
        [randomUUID()],
      );
      assert.equal((await planFollowups(pool, { stages })).welcome, 4);
      await stopSharing(new FamilyRepository(pool, false), "amp|left");
      const sent = await drain(pool, { stages });
      assert.equal(sent.length, 3);
      assert.equal(
        await stageOf(pool, "joined", "welcome"),
        "welcome-study-v2 sent",
      );
      assert.equal(
        await stageOf(pool, "left", "welcome"),
        "welcome-study-v2 not-in-study",
      );
      assert.equal(await stageOf(pool, "plain", "welcome"), "welcome-v2 sent");
      assert.equal(await stageOf(pool, "bought", "welcome"), "welcome-v2 sent");
      const mail = sent.find((m) => m.to === "joined@example.com")!;
      assert.equal(mail.subject, "You’re in the AMP study");
      // What taking part gives, then how the place is kept.
      assert.match(
        mail.text,
        /AMP is free while you take part\.\s+To keep your place, someone on your account practices at least once every 30 days\. We’ll write before a place lapses\./,
      );
      assert.match(mail.text, /Hi Reader,/);
      // A welcome in the ledger, so a hand welcome never follows.
      const { rows } = await pool.query(
        "SELECT purpose,intent_key,status FROM amp_acquisition_messages WHERE user_id='joined'",
      );
      assert.deepEqual(rows, [
        { purpose: "welcome", intent_key: "welcome", status: "sent" },
      ]);
      assert.equal((await planFollowups(pool, { stages })).welcome, 0);
    }),
);

test(
  "study reminders: a study member past the free limits gets both notes, no free line; a plan or an ended study none",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await disclose(pool);
      const stages = plus("study_reminders");
      const ids: Record<string, string> = {};
      const accounts: [string, string][] = [
        ["quiet3", "73 hours"],
        ["quiet7", "169 hours"],
        ["prospect", "73 hours"],
        ["granted", "73 hours"],
        ["ended", "73 hours"],
      ];
      for (const [id] of accounts) {
        await signup(pool, id);
        await persona(pool, id, "parent");
        ids[id] = await learner(pool, id, { workbooksUsed: 5 });
      }
      for (const id of ["quiet3", "quiet7", "granted", "ended"])
        await join(pool, id);
      await stopSharing(new FamilyRepository(pool, false), "amp|ended");
      await pool.query(
        `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,activated_at,ends_at,account_id)
         VALUES ($1,'granted@example.com',12,'scholarship','variants-test',now(),now()+interval '1 year','amp|granted')`,
        [randomUUID()],
      );
      await welcomed(pool);
      for (const [id, ago] of accounts) await answer(pool, ids[id]!, 8, ago);
      await pool.query(
        "UPDATE amp_learners SET free_online_used=100 WHERE account_id='amp|quiet3' OR account_id='amp|quiet7'",
      );
      // Off, the prospect alone; on, the two study members too.
      const planned = await planReminders(pool, { stages });
      assert.equal(planned.comeBack, 2);
      assert.equal(planned.quietWorkbook, 1);
      const sent = await drain(pool, { stages });
      assert.deepEqual(sent.map((m) => m.to).sort(), [
        "prospect@example.com",
        "quiet3@example.com",
        "quiet7@example.com",
      ]);
      const text = (id: string) =>
        sent.find((m) => m.to === `${id}@example.com`)!.text;
      assert.match(text("prospect"), /free problems left/);
      assert.match(text("quiet3"), /8 answers, 6 right/);
      assert.match(text("quiet7"), /A workbook is ready to print\./);
      for (const id of ["quiet3", "quiet7"])
        assert.doesNotMatch(text(id), /\bfree\b|\$|plan\b/i);
      // Switched off after it was queued: stops, as a paid account's would.
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET accepted_at=NULL,payload=NULL,first_dispatch_at=NULL,available_at=now() WHERE user_id='quiet3' AND stage='come_back'",
      );
      await pool.query(
        "DELETE FROM amp_acquisition_messages WHERE user_id='quiet3' AND intent_key='come-back'",
      );
      await drain(pool, { stages: eight });
      assert.equal(
        await stageOf(pool, "quiet3", "come_back"),
        "come-back-v2 purchased",
      );
    }),
);

test(
  "the next-day note: 23 hours after the first day, in the nudge's place, half held out of the mail and the ledger, both read by one query",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const stages = plus("next_day");
      const id = {
        note: side(false, "note"),
        noteMany: side(false, "many"),
        held: side(true, "held"),
        back: side(true, "back"),
        weekly: side(true, "weekly"),
        second: side(false, "second"),
        early: side(false, "early"),
        none: side(false, "none"),
        teacher: side(false, "teacher"),
      };
      const learners: Record<string, string> = {};
      for (const [key, account] of Object.entries(id)) {
        await signup(pool, account);
        await persona(pool, account, key === "teacher" ? "teacher" : "myself");
        learners[key] = await learner(pool, account, { adult: true });
      }
      await planFollowups(pool, { stages });
      await drain(pool, { stages });
      await backdateSends(pool, "23 hours 30 minutes");
      const due = "23 hours 5 minutes";
      for (const key of ["note", "held", "back", "weekly", "teacher"])
        await answer(pool, learners[key]!, 1, due);
      await answer(pool, learners.noteMany!, 20, due);
      // Practiced on a second day: past the first.
      await answer(pool, learners.second!, 2, "60 hours");
      await answer(pool, learners.second!, 1, due);
      await answer(pool, learners.early!, 2, "20 hours");

      const planned = await planFollowups(pool, { stages });
      assert.equal((planned as { nextDay?: number }).nextDay, 5);
      // No answer yet, and the teacher, keep the nudge.
      assert.equal(planned.nudge, 2);
      await answer(pool, learners.back!, 1);
      await runPipelineCommand(pool, {
        action: "import-sent",
        email: `${id.weekly}@example.com`,
        eventKey: randomUUID(),
        sender: "founder@example.com",
        recipient: `${id.weekly}@example.com`,
        subject: "AMP Weekly",
        sentAt: new Date(Date.now() - 86_400_000).toISOString(),
        messageId: randomUUID(),
        threadId: randomUUID(),
        purpose: "followup",
        intentKey: "weekly-test",
      });
      // The first-result note of the 20 answers would hold the window.
      await pool.query(
        "DELETE FROM amp_parent_followup_outbox WHERE stage='first_result'",
      );
      const sent = await drain(pool, { stages });
      const state = async (key: keyof typeof id) =>
        stageOf(pool, id[key], "nudge");
      assert.equal(await state("note"), "next-day-v1 sent");
      assert.equal(await state("noteMany"), "next-day-v1 sent");
      assert.equal(await state("held"), "next-day-v1 holdout");
      // The other stops come first: neither is in an arm.
      assert.equal(await state("back"), "next-day-v1 answered-since");
      assert.equal(await state("weekly"), "next-day-v1 recent-mail");
      assert.equal(await state("second"), null);
      assert.equal(await state("early"), null);
      assert.equal(await state("none"), "nudge-v2 sent");
      assert.match((await state("teacher"))!, /^nudge-v2 /);
      assert.equal(
        sent.filter((m) => m.subject === "The next problem is ready").length,
        2,
      );
      const ledger = await pool.query(
        "SELECT count(*)::int AS n FROM amp_acquisition_messages WHERE user_id=$1 AND intent_key<>'welcome'",
        [id.held],
      );
      assert.equal(ledger.rows[0].n, 0, "held out: nothing in the ledger");
      // Never both, never twice.
      const again = await planFollowups(pool, { stages });
      assert.equal((again as { nextDay?: number }).nextDay, 0);
      assert.equal(again.nudge, 0);

      const query = await readFile(
        new URL("../scripts/next-day-holdout.sql", import.meta.url),
        "utf8",
      );
      const read = async () =>
        (await pool.query(query)).rows.map((r) => [
          r.arm,
          r.accounts_due,
          r.answered_later,
          r.still_open,
        ]);
      assert.deepEqual(await read(), [
        ["note", 0, 0, 2],
        ["holdout", 0, 0, 1],
      ]);
      // Eight days on. One came back two days after the moment, one within
      // a day of it, which does not count.
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET moment_at=moment_at-interval '8 days' WHERE moment_at IS NOT NULL",
      );
      await answer(pool, learners.note!, 1, "6 days");
      await answer(pool, learners.held!, 1, "7 days 12 hours");
      assert.deepEqual(await read(), [
        ["note", 2, 1, 0],
        ["holdout", 1, 0, 0],
      ]);
    }),
);

/* The study welcome's words changed (welcome-study-v2: how a place is kept).
   A member's welcome still queued under the first words is carried to the
   new version before the job delivers; what happens next is the rollout
   rule: record the new version's approval before the job runs. */
const carried = async (pool: Pool, approved: boolean) => {
  const current = VARIANT_TEMPLATES.welcome_study.version;
  assert.equal(current, "welcome-study-v2");
  for (const templateVersion of templateVersions)
    if (approved || templateVersion !== current)
      await runPipelineCommand(pool, {
        action: "approve-template",
        templateVersion,
        reference: "founder read the rendered previews, test",
      });
  const stages = plus("welcome_study");
  await signup(pool, "member");
  await persona(pool, "member", "parent");
  await learner(pool, "member");
  await join(pool, "member");
  // Queued by the release before, never composed or dispatched.
  await pool.query(
    `INSERT INTO amp_parent_followup_outbox(id,user_id,stage,template_version,available_at,send_by)
     VALUES ($1,'member','welcome','welcome-study-v1',now(),now()+interval '6 hours')`,
    [randomUUID()],
  );
  await planDue(pool, { stages });
  assert.equal(
    await stageOf(pool, "member", "welcome"),
    "welcome-study-v2 queued",
  );
  return drain(pool, { stages });
};

test(
  "a study welcome queued under welcome-study-v1 is carried forward and sends, in the new words, once welcome-study-v2 is approved",
  options,
  () =>
    withSchema(async (pool) => {
      const sent = await carried(pool, true);
      assert.equal(
        await stageOf(pool, "member", "welcome"),
        "welcome-study-v2 sent",
      );
      assert.equal(sent.length, 1);
      assert.equal(sent[0]!.subject, "You’re in the AMP study");
      assert.match(
        sent[0]!.text,
        /To keep your place, someone on your account practices at least once every 30 days\./,
      );
    }),
);

test(
  "rollout: until welcome-study-v2 is approved a carried-forward study welcome stops template-not-approved and never sends, so the approval is recorded before the job runs",
  options,
  () =>
    withSchema(async (pool) => {
      const sent = await carried(pool, false);
      assert.deepEqual(sent, []);
      assert.equal(
        await stageOf(pool, "member", "welcome"),
        "welcome-study-v2 template-not-approved",
      );
      // One row per account and stage: approving afterwards does not bring
      // it back, and no plain welcome is queued in its place.
      await runPipelineCommand(pool, {
        action: "approve-template",
        templateVersion: "welcome-study-v2",
        reference: "founder read the rendered previews, test",
      });
      await planDue(pool, { stages: plus("welcome_study") });
      assert.deepEqual(
        await drain(pool, { stages: plus("welcome_study") }),
        [],
      );
      assert.equal(
        await stageOf(pool, "member", "welcome"),
        "welcome-study-v2 template-not-approved",
      );
    }),
);
