/**
 * The reminders (docs/parent-signup.md, "Reminders"): the come-back note,
 * the workbook note and the note after the free start. Off unless the job
 * names them; their own stops; the cap; the order that keeps every live
 * stage ahead of them; and their words, on every rendered variant.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_STAGES,
  REMINDER_STAGES,
  TEMPLATE_VERSIONS,
  followupStages,
  type AutomaticStage,
} from "../src/parent-followup/contracts.js";
import {
  MAIL_CAP,
  MAIL_CAP_DAYS,
  STAGE_ORDER,
  stagesBefore,
} from "../src/parent-followup/ledger.js";
import {
  ACQUISITION_MAIL_LIVE,
  stopReason,
} from "../src/parent-followup/worker.js";
import { followupPreviews } from "../scripts/followup-previews.js";

const ALL = followupStages({
  AMP_PARENT_FOLLOWUP_STAGES:
    "welcome,nudge,first_result,progress,trial_end,come_back,quiet_workbook,after_trial",
});

/** A verified prospect's reminder row, as the worker reads it with its
 * reminder facts. */
const ready = (stage: AutomaticStage) => ({
  id: "row",
  user_id: "parent",
  stage,
  template_version: TEMPLATE_VERSIONS[stage],
  template_approved_at: new Date(Date.now() - 86_400_000),
  template_reference: "test",
  send_by: new Date(Date.now() + 3_600_000),
  category: "prospect",
  has_contact: true,
  unsubscribed_at: null,
  suppressed_at: null,
  hold_reason: null,
  replied: false,
  email: "parent@example.com",
  current_email: "parent@example.com",
  verified: true,
  persona: "parent",
  possibly_child: false,
  student: false,
  purchased: false,
  intent_taken: false,
  recent_followup: false,
  first_result_queued: true,
  answers: 12,
  has_class: false,
  learner: "learner",
  learner_free_used: 12,
  free_workbooks_used: 1,
  attempts: 0,
  first_dispatch_at: null,
  answered_since: false,
  recent_hand: false,
  hand_since: false,
  invoice_started: false,
});

test("the reminders are off unless the job names them, and never take a live stage away", () => {
  assert.deepEqual(DEFAULT_STAGES, ["welcome", "nudge", "first_result"]);
  assert.deepEqual(REMINDER_STAGES, [
    "come_back",
    "quiet_workbook",
    "after_trial",
  ]);
  assert.deepEqual(ALL, [
    "welcome",
    "nudge",
    "first_result",
    "progress",
    "trial_end",
    "come_back",
    "quiet_workbook",
    "after_trial",
  ]);
  assert.throws(
    () => followupStages({ AMP_PARENT_FOLLOWUP_STAGES: "come_back" }),
    /leaves out: welcome, nudge, first_result/,
  );
  for (const stage of REMINDER_STAGES) {
    assert.equal(stopReason(ready(stage), ACQUISITION_MAIL_LIVE), "stage-off");
    assert.equal(
      stopReason(ready(stage), ACQUISITION_MAIL_LIVE, followupStages({})),
      "stage-off",
    );
    assert.equal(stopReason(ready(stage), ACQUISITION_MAIL_LIVE, ALL), null);
    // Its own template and approval: an approval of another version, or
    // none, never sends it.
    assert.equal(
      stopReason(
        { ...ready(stage), template_approved_at: null },
        ACQUISITION_MAIL_LIVE,
        ALL,
      ),
      "template-not-approved",
    );
    assert.equal(
      stopReason(
        { ...ready(stage), template_version: "progress-v1" },
        ACQUISITION_MAIL_LIVE,
        ALL,
      ),
      "retired",
    );
  }
});

test("each reminder stops for its own reasons, after every shared gate", () => {
  const shared: [Record<string, unknown>, string][] = [
    [{ category: "internal" }, "not-a-prospect"],
    [{ category: "friends_family" }, "not-a-prospect"],
    [{ unsubscribed_at: new Date() }, "unsubscribed"],
    [{ undeliverable: "bounced" }, "bounced"],
    [{ replied: true }, "replied"],
    [{ current_email: "other@example.com" }, "email-changed"],
    [{ student: true }, "student"],
    [{ possibly_child: true }, "possibly-a-child"],
    [{ send_by: new Date(Date.now() - 1000) }, "window-ended"],
    [{ intent_taken: true }, "already-sent"],
    [{ persona: "teacher" }, "not-for-persona"],
    [{ persona: "tutor" }, "not-for-persona"],
    [{ persona: "school" }, "not-for-persona"],
    [{ learner: null }, "learner-deleted"],
    [{ purchased: true }, "purchased"],
  ];
  const quiet: [Record<string, unknown>, string][] = [
    [{ answered_since: true }, "answered-since"],
    [{ learner_free_used: 100 }, "free-start-finished"],
    [{ recent_hand: true }, "recent-mail"],
  ];
  const trial: [Record<string, unknown>, string][] = [
    [{ invoice_started: true }, "invoice-started"],
    [{ hand_since: true }, "hand-message-since"],
  ];
  const own: Record<AutomaticStage, [Record<string, unknown>, string][]> = {
    come_back: quiet,
    quiet_workbook: [
      ...quiet,
      [{ free_workbooks_used: 5 }, "no-workbook-left"],
    ],
    after_trial: trial,
  } as never;
  for (const stage of REMINDER_STAGES)
    for (const [change, reason] of [...shared, ...own[stage]!])
      assert.equal(
        stopReason({ ...ready(stage), ...change }, ACQUISITION_MAIL_LIVE, ALL),
        reason,
        `${stage} ${JSON.stringify(change)}`,
      );
  // "myself" and an account that never answered still get them.
  for (const stage of REMINDER_STAGES)
    for (const persona of ["myself", null])
      assert.equal(
        stopReason({ ...ready(stage), persona }, ACQUISITION_MAIL_LIVE, ALL),
        null,
      );
  // A quiet note's facts mean nothing to the note after the free start, and
  // the reverse.
  assert.equal(
    stopReason(
      {
        ...ready("after_trial"),
        answered_since: true,
        recent_hand: true,
        learner_free_used: 100,
        free_workbooks_used: 5,
      },
      ACQUISITION_MAIL_LIVE,
      ALL,
    ),
    null,
  );
  assert.equal(
    stopReason(
      { ...ready("come_back"), invoice_started: true, hand_since: true },
      ACQUISITION_MAIL_LIVE,
      ALL,
    ),
    null,
  );
  // The come-back note goes whatever workbooks are left.
  assert.equal(
    stopReason(
      { ...ready("come_back"), free_workbooks_used: 5 },
      ACQUISITION_MAIL_LIVE,
      ALL,
    ),
    null,
  );
});

test("the live stages keep their stops whatever a reminder fact says", () => {
  const facts = {
    answered_since: true,
    recent_hand: true,
    hand_since: true,
    invoice_started: true,
    free_workbooks_used: 5,
  };
  for (const stage of [
    "welcome",
    "nudge",
    "first_result",
    "progress",
    "trial_end",
  ] as const) {
    const row = {
      ...ready(stage),
      answers: stage === "nudge" ? 0 : 12,
      first_result_queued: stage !== "nudge",
      learner: stage === "welcome" || stage === "nudge" ? null : "learner",
    };
    assert.equal(
      stopReason({ ...row, ...facts }, ACQUISITION_MAIL_LIVE, ALL),
      stopReason(row, ACQUISITION_MAIL_LIVE, ALL),
      stage,
    );
  }
});

test("milestones go before reminders, and no live stage waits for one", () => {
  assert.deepEqual(STAGE_ORDER, [
    "welcome",
    "first_result",
    "trial_end",
    "progress",
    "nudge",
    "after_trial",
    "come_back",
    "quiet_workbook",
  ]);
  for (const stage of DEFAULT_STAGES)
    for (const reminder of REMINDER_STAGES)
      assert.ok(!stagesBefore(stage).includes(reminder), stage);
  assert.deepEqual(stagesBefore("nudge"), [
    "welcome",
    "first_result",
    "trial_end",
    "progress",
  ]);
  assert.equal(MAIL_CAP, 5);
  assert.equal(MAIL_CAP_DAYS, 14);
});

test("the reminders' words: they report and invite, one button, the learner's name or none", () => {
  const previews = followupPreviews();
  const byId = new Map(previews.map((p) => [p.id, p.email]));
  const reminders = previews.filter(({ id }) =>
    /-(come-back|quiet-workbook|after-trial)-/.test(id),
  );
  assert.equal(reminders.length, 14);
  for (const { id, email } of reminders) {
    const all = `${email.subject}\n${email.text}`;
    // No loss framing, guilt, streak talk or judging the learner.
    assert.doesNotMatch(
      all,
      /come back|miss|lose|losing|lost|streak|behind|hurry|last chance|don’t|your child|!/i,
      id,
    );
    if (id.includes("no-numbers"))
      assert.doesNotMatch(
        all,
        // (A workbook's 30, 45 or 60 minutes is no learner's number.)
        /Maya|\d+ answers?|\d+ minutes? over|Grade \d|\d+ right|\d+ free (problems?|workbooks?)|left off|skills? practiced/,
        id,
      );
    // Only the note after the free start talks of plans.
    if (!id.includes("-after-trial-"))
      assert.doesNotMatch(all, /plan|price|\$|scholarship|funds/i, id);
    assert.ok(Buffer.byteLength(email.html) < 80_000, `${id} size`);
    // Every paragraph starts with a capital, whatever stands in for the
    // learner (a link's own line aside).
    for (const paragraph of email.text.split(/\n\s*\n/))
      if (!paragraph.startsWith("http"))
        assert.doesNotMatch(
          paragraph.trimStart(),
          /^\p{Ll}/u,
          `${id}: ${paragraph}`,
        );
  }
  // With the numbers but no name yet: "The learner", capitalised.
  assert.match(
    byId.get("followup-quiet-workbook-parent-name-pending")!.text,
    /\nThe learner has 4 free workbooks to print\./,
  );
  assert.match(
    byId.get("followup-come-back-parent-name-pending")!.text,
    /\nThe learner left off at Comparing fractions\./,
  );
  const text = (id: string) => byId.get(id)!.text;
  const subject = (id: string) => byId.get(id)!.subject;
  const inOrder = (body: string, lines: string[]) => {
    let at = 0;
    for (const line of lines) {
      const found = body.indexOf(line, at);
      assert.ok(found >= 0, `${line}\n${body}`);
      at = found + line.length;
    }
  };

  // The come-back note: the learner's picture, then what is next, named.
  assert.equal(
    subject("followup-come-back-parent-named"),
    "Where Maya is working now, and what’s next",
  );
  assert.equal(
    subject("followup-come-back-myself"),
    "Where you’re working now, and what’s next",
  );
  assert.equal(
    subject("followup-come-back-parent-no-numbers"),
    "The next step in AMP is ready",
  );
  inOrder(text("followup-come-back-parent-named"), [
    "Hi Jordan,",
    "- 23 answers, 17 right",
    "Where Maya is working now:",
    "- Number & operations: Grade 4, up from Grade 3 on the first day",
    "Maya left off at Comparing fractions.",
    "Maya has 77 free problems left.",
    "Continue learning:\nhttps://amp.corpora.inc/",
    "I read every reply.",
  ]);
  assert.match(byId.get("followup-come-back-parent-named")!.html, /amp-c-/);
  // Shorter than the progress note: no "practiced most" line.
  assert.doesNotMatch(
    text("followup-come-back-parent-named"),
    /Practiced most/,
  );
  assert.ok(
    byId.get("followup-come-back-parent-named")!.text.length <
      byId.get("followup-progress-parent-named")!.text.length * 0.75,
  );
  // Nothing open in practice: the next step in general words.
  assert.match(
    text("followup-come-back-parent-named-no-next"),
    /Every answer tells AMP where Maya really is/,
  );

  // The workbook note: something new, the product's words, the real route.
  assert.equal(
    subject("followup-quiet-workbook-parent-named"),
    "A workbook for Maya, made at today’s level",
  );
  inOrder(text("followup-quiet-workbook-parent-named"), [
    "Maya has 4 free workbooks to print.",
    "Infinite, personalized workbooks",
    "No two alike.",
    "- A warm-up",
    "- An answer key with worked steps for every problem",
    "enter the results in AMP from the workbook’s results page.",
    "Print a workbook:\nhttps://amp.corpora.inc/learners/00000000-0000-4000-8000-0000000000aa/workbooks",
  ]);

  // After the free start: how to pay, step by step, with the price.
  assert.equal(
    subject("followup-after-trial-parent-named"),
    "How to start Maya’s AMP plan",
  );
  inOrder(text("followup-after-trial-parent-named"), [
    "Choose a plan:\nhttps://amp.corpora.inc/account/plans",
    "$599 a year or $59 a month.",
    "Plans come with a 30‑day money‑back guarantee.",
    "1. Open Choose a plan.",
    "4. Practice picks up right where Maya stopped.",
    "Maya’s answers, levels and workbooks stay in AMP",
    "If cost is ever in the way, say so. I’m happy to give out scholarships.",
  ]);
  const program = text("followup-after-trial-parent-named-program");
  assert.equal(
    subject("followup-after-trial-parent-named-program"),
    "How to pay for Maya’s AMP plan with Arizona ESA",
  );
  inOrder(program, [
    "Pay with Arizona ESA:\nhttps://amp.corpora.inc/purchase/arizona-esa",
    "$599 a year, paid from your Arizona ESA by invoice.",
    // The program sells a year only: the step names that, never a month.
    "2. Choose a year of AMP, and enter Maya’s name as it appears in your Arizona ESA account.",
    "3. Create the invoice. Maya gets full access as soon as it’s created",
    "Arizona ESA can take a few days to pay.",
    "https://corpora.inc/esa/arizona-esa/",
  ]);
  assert.doesNotMatch(program, /scholarship|account\/plans|Stripe|a month/);
  // The card route sells both.
  assert.match(
    text("followup-after-trial-parent-named"),
    /2\. Pick a year or a month\./,
  );
  // Access while the program pays, already had: no access at the invoice;
  // practice starts when the program pays.
  const used = text("followup-after-trial-parent-named-program-bridge-used");
  inOrder(used, [
    "3. Create the invoice. We email it to you.",
    "4. Submit the invoice to Arizona ESA as the invoice page shows.",
    "Arizona ESA can take a few days to pay. Practice starts again when it does.",
  ]);
  assert.doesNotMatch(used, /full access|as soon as the invoice|meanwhile/);
});

test("the progress note states the price once and names the skill left off at", () => {
  const byId = new Map(followupPreviews().map((p) => [p.id, p.email]));
  const text = (id: string) => byId.get(id)!.text;
  const named = text("followup-progress-parent-named");
  assert.match(named, /Maya left off at Comparing fractions\./);
  assert.equal(
    [...named.matchAll(/A plan is \$599 a year or \$59 a month\./g)].length,
    1,
  );
  assert.match(
    text("followup-progress-parent-named-program"),
    /A plan is \$599 a year, paid from your Arizona ESA by invoice\.\n\nHave Arizona ESA funds\? They can pay for AMP\./,
  );
  assert.match(
    text("followup-progress-myself"),
    /You left off at Solving linear equations\./,
  );
  // No numbers: the price, never the learner's skill.
  assert.match(text("followup-progress-parent-no-numbers"), /A plan is \$599/);
  assert.doesNotMatch(text("followup-progress-parent-no-numbers"), /left off/);
  // Paying: no price.
  assert.doesNotMatch(text("followup-progress-parent-paying"), /\$|A plan is/);
});
