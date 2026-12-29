/**
 * The variants of the automatic mail (docs/parent-signup.md, "Variants"):
 * off unless the job names them, with their own stops, half of the next-day
 * note's accounts held out, and their words.
 */
import test from "node:test";
import assert from "node:assert/strict";
import type { Pool } from "pg";
import {
  VARIANT_TEMPLATES,
  followupStages,
  rowSwitch,
  stageVariants,
  templateVersions,
} from "../src/parent-followup/contracts.js";
import { heldOut } from "../src/parent-followup/holdout.js";
import {
  planFollowups,
  planReminders,
} from "../src/parent-followup/planner.js";
import { stopReason } from "../src/parent-followup/worker.js";
import { followupPreviews } from "../scripts/followup-previews.js";

const EIGHT =
  "welcome,nudge,first_result,progress,trial_end,come_back,quiet_workbook,after_trial";
const eight = followupStages({ AMP_PARENT_FOLLOWUP_STAGES: EIGHT });
const every = followupStages({
  AMP_PARENT_FOLLOWUP_STAGES: `${EIGHT},${stageVariants.join(",")}`,
});

const row = (stage: string, version: string) => ({
  stage,
  template_version: version,
  template_approved_at: new Date(0),
  send_by: new Date(Date.now() + 3_600_000),
  category: "prospect",
  has_contact: true,
  email: "reader@example.com",
  current_email: "reader@example.com",
  verified: true,
  persona: "parent",
  answers: 3,
  learner: "learner",
  learner_free_used: 3,
  free_workbooks_used: 1,
  attempts: 0,
  purchased: false,
  study_only: false,
});
const study = { purchased: true, study_only: true };

test("a variant is a name of its own, off unless listed, and never replaces a live stage", () => {
  assert.equal(eight.length, 8);
  assert.equal(every.length, 11);
  for (const variant of stageVariants) {
    assert.ok(!followupStages({}).includes(variant));
    assert.ok(!eight.includes(variant));
    assert.throws(
      () => followupStages({ AMP_PARENT_FOLLOWUP_STAGES: variant }),
      /leaves out: welcome, nudge, first_result/,
    );
  }
  for (const version of ["welcome-study-v2", "next-day-v1"])
    assert.ok(templateVersions.includes(version as never), version);
  // The study welcome's first words are no longer a template: a row still
  // queued under them is moved on or stops, and they can't be approved.
  assert.ok(!templateVersions.includes("welcome-study-v1" as never));
  assert.equal(rowSwitch("welcome", "welcome-study-v2"), "welcome_study");
  assert.equal(rowSwitch("welcome", "welcome-study-v1"), null);
  assert.equal(rowSwitch("nudge", "next-day-v1"), "next_day");
  assert.equal(rowSwitch("nudge", "nudge-v2"), "nudge");
  assert.equal(rowSwitch("welcome", "next-day-v1"), null);
  assert.equal(rowSwitch("reminder", null), null);
});

test("with the variants off, planning sends the database nothing of theirs", async () => {
  const statements = async (stages: typeof eight) => {
    const seen: string[] = [];
    const pool = {
      query: async (sql: string, values: unknown[]) => {
        seen.push(`${sql}\n${JSON.stringify(values)}`);
        return {
          rowCount: 0,
          rows: templateVersions.map((template_version) => ({
            template_version,
          })),
        };
      },
    } as unknown as Pool;
    await planFollowups(pool, { stages });
    await planReminders(pool, { stages });
    return seen;
  };
  const off = await statements(eight);
  // One statement a stage; the two quiet notes share theirs.
  assert.equal(off.length, 7);
  for (const sql of off)
    assert.doesNotMatch(
      sql,
      /research|next-day|welcome-study|template_approvals/,
    );
  // The same check sees them switched on.
  const on = (await statements(every)).join("\n");
  assert.match(on, /next-day-v1/);
  assert.match(on, /welcome-study-v2/);
  assert.match(on, /source='research'/);
});

test("the study member's welcome stops when off, or when the account has left the study", () => {
  const { stage, version } = VARIANT_TEMPLATES.welcome_study;
  const ready = { ...row(stage, version), ...study };
  assert.equal(stopReason(ready, true, every), null);
  assert.equal(stopReason(ready, true, eight), "stage-off");
  assert.equal(
    stopReason({ ...ready, template_approved_at: null }, true, every),
    "template-not-approved",
  );
  assert.equal(
    stopReason({ ...ready, study_only: false }, true, every),
    "not-in-study",
  );
  assert.equal(
    stopReason({ ...ready, intent_taken: true }, true, every),
    "already-welcomed",
  );
});

test("the next-day note keeps every shared stop and adds its own", () => {
  const { stage, version } = VARIANT_TEMPLATES.next_day;
  const ready = row(stage, version);
  const stops: [Record<string, unknown>, string | null][] = [
    [{}, null],
    // Any number of answers, a first result or not, a plan or none.
    [{ answers: 40, first_result_queued: true }, null],
    [{ purchased: true, learner_free_used: 100 }, null],
    [{ ...study, learner_free_used: 100 }, null],
    [{ persona: "myself" }, null],
    [{ persona: null }, null],
    // The first-result note is no hand message.
    [{ recent_followup: true }, null],
    [{ persona: "tutor" }, "not-for-persona"],
    [{ persona: "teacher" }, "not-for-persona"],
    [{ persona: "school" }, "not-for-persona"],
    [{ answered_since: true }, "answered-since"],
    [{ recent_hand: true }, "recent-mail"],
    [{ learner: null }, "learner-deleted"],
    [{ learner_free_used: 100 }, "free-start-finished"],
    [{ category: "internal" }, "not-a-prospect"],
    [{ unsubscribed_at: new Date() }, "unsubscribed"],
    [{ undeliverable: "complained" }, "complained"],
    [{ hold_reason: "asked" }, "held"],
    [{ replied: true }, "replied"],
    [{ student: true }, "student"],
    [{ possibly_child: true }, "possibly-a-child"],
    [{ intent_taken: true }, "already-sent"],
    [{ send_by: new Date(0) }, "window-ended"],
    [{ template_approved_at: null }, "template-not-approved"],
  ];
  for (const [change, reason] of stops)
    assert.equal(
      stopReason({ ...ready, ...change }, true, every),
      reason,
      JSON.stringify(change),
    );
  assert.equal(stopReason(ready, true, eight), "stage-off");
});

test("a study member's quiet reminders pass only with the switch; a plan never does", () => {
  for (const [stage, version] of [
    ["come_back", "come-back-v2"],
    ["quiet_workbook", "quiet-workbook-v1"],
  ] as const) {
    // Past every free limit: study access has none.
    const member = {
      ...row(stage, version),
      ...study,
      learner_free_used: 100,
      free_workbooks_used: 5,
    };
    assert.equal(stopReason(member, true, every), null, stage);
    assert.equal(stopReason(member, true, eight), "purchased", stage);
    assert.equal(
      stopReason({ ...member, study_only: false }, true, every),
      "purchased",
    );
    assert.equal(
      stopReason({ ...member, recent_hand: true }, true, every),
      "recent-mail",
    );
  }
  assert.equal(
    stopReason(
      { ...row("after_trial", "after-trial-v1"), ...study },
      true,
      every,
    ),
    "purchased",
  );
});

test("the holdout is half the accounts, the same half every time, drawn afresh for another note", () => {
  const ids = Array.from({ length: 4000 }, (_, i) => `account-${i}`);
  const held = ids.filter((id) => heldOut("next-day-v1", id));
  assert.ok(held.length > 1850 && held.length < 2150, `${held.length}`);
  assert.deepEqual(
    ids.filter((id) => heldOut("next-day-v1", id)),
    held,
  );
  const both = held.filter((id) => heldOut("next-day-v2", id)).length;
  assert.ok(both > 850 && both < 1150, `${both}`);
});

test("the variants' words: short, no sales line, nothing assumed about the reader", () => {
  const previews = new Map(followupPreviews().map((p) => [p.id, p.email]));
  for (const id of [
    "followup-study-member-named",
    "followup-study-member-unnamed",
    "followup-next-day-named",
    "followup-next-day-unnamed",
  ]) {
    const email = previews.get(id)!;
    const all = `${email.subject}\n${email.text}`;
    assert.doesNotMatch(
      all.replace(/https:\S+/g, ""),
      /\$|price|plan\b|scholarship|funds|free problem|child|kid|parent|behind|miss|come back|streak|join the study|!/i,
      id,
    );
    assert.match(all, id.endsWith("-named") ? /\nHi Jordan,/ : /\nHi,/);
    assert.match(all, /100 Example Street/);
    assert.match(all, /parent-followup\/unsubscribe\/SYNTHETIC/);
    assert.match(all, /https:\/\/amp\.corpora\.inc\/\n/);
  }
  // The study member's welcome says what taking part gives, then how the
  // place is kept (docs/research-join.md, "Keeping a place"), in that order
  // and once.
  for (const id of [
    "followup-study-member-named",
    "followup-study-member-unnamed",
  ]) {
    const { text } = previews.get(id)!;
    const gives = "Thanks for joining. AMP is free while you take part.";
    const kept =
      "To keep your place, someone on your account practices at least once every 30 days. We’ll write before a place lapses.";
    assert.equal(text.split(kept).length - 1, 1, id);
    assert.ok(text.indexOf(gives) >= 0, id);
    assert.ok(text.indexOf(gives) < text.indexOf(kept), id);
  }
  for (const id of [
    "followup-come-back-parent-study",
    "followup-quiet-workbook-parent-study",
  ]) {
    const { text } = previews.get(id)!;
    assert.match(text, /Maya/, id);
    assert.doesNotMatch(text, /\bfree\b|\$|plan\b/i, id);
  }
});
