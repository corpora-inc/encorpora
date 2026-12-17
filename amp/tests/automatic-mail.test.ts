/**
 * Automatic mail is live (docs/parent-signup.md, "Going live"): with the
 * job's own default, a verified prospect's row whose template is approved
 * sends, and every other gate still stops it with its reason.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_STAGES,
  TEMPLATE_VERSIONS,
  followupStages,
  type AutomaticStage,
} from "../src/parent-followup/contracts.js";
import { clearFirstName } from "../src/parent-followup/mail.js";
import {
  ACQUISITION_MAIL_LIVE,
  SCHOOL_DOMAIN,
  stopReason,
} from "../src/parent-followup/worker.js";

/** A verified prospect's row, as the worker reads it, at each stage. */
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
  first_result_queued: false,
  answers: 0,
  has_class: false,
  learner: stage === "welcome" || stage === "nudge" ? null : "learner",
  learner_free_used: 50,
  attempts: 0,
  first_dispatch_at: null,
});

test("the job's default sends a verified prospect's approved row", () => {
  for (const stage of ["welcome", "nudge", "first_result"] as const)
    assert.equal(stopReason(ready(stage), ACQUISITION_MAIL_LIVE), null, stage);
  // A teacher at a school address is still welcome.
  assert.equal(
    stopReason(
      {
        ...ready("welcome"),
        email: "teach@district.k12.example.us",
        current_email: "teach@district.k12.example.us",
        persona: "teacher",
      },
      ACQUISITION_MAIL_LIVE,
    ),
    null,
  );
});

test("student subdomains count as school addresses", () => {
  // A district's student domain (stu.sandi.net, 2026-12-16) got a welcome.
  for (const domain of [
    "stu.sandi.net",
    "stu.example.net",
    "students.example.org",
    "student.district.example.net",
    "district.k12.example.us",
  ])
    assert.ok(SCHOOL_DOMAIN.test(domain), domain);
  for (const domain of ["gmail.com", "study.com", "stuart.net", "sandi.net"])
    assert.ok(!SCHOOL_DOMAIN.test(domain), domain);
  assert.equal(
    stopReason(
      {
        ...ready("welcome"),
        email: "123@stu.example.net",
        current_email: "123@stu.example.net",
        persona: "myself",
      },
      ACQUISITION_MAIL_LIVE,
    ),
    "school-address",
  );
});

test("every other gate still stops the row, with its reason", () => {
  const stops: [Record<string, unknown>, string][] = [
    [{ unsubscribed_at: new Date() }, "unsubscribed"],
    [{ suppressed_at: new Date() }, "suppressed"],
    [{ hold_reason: "founder hold" }, "held"],
    [{ replied: true }, "replied"],
    [{ current_email: "other@example.com" }, "email-changed"],
    [{ verified: false }, "email-unverified"],
    [{ template_approved_at: null }, "template-not-approved"],
    [{ send_by: new Date(Date.now() - 1000) }, "window-ended"],
    [{ student: true }, "student"],
    [{ possibly_child: true }, "possibly-a-child"],
    [
      {
        email: "pupil@district.k12.example.us",
        current_email: "pupil@district.k12.example.us",
        persona: "myself",
      },
      "school-address",
    ],
    [{ category: "internal" }, "not-a-prospect"],
    [{ has_contact: false }, "no-contact"],
    [{ intent_taken: true }, "already-welcomed"],
    // The rejected v1 words never send, even with an approval on record.
    [{ template_version: "welcome-v1" }, "retired"],
    [{ template_version: "nudge-v2" }, "retired"],
  ];
  for (const [change, reason] of stops)
    assert.equal(
      stopReason({ ...ready("welcome"), ...change }, ACQUISITION_MAIL_LIVE),
      reason,
      JSON.stringify(change),
    );
  // The switch stays a switch: off, an acquisition contact gets nothing.
  assert.equal(stopReason(ready("welcome"), false), "founder-managed");
});

test("the v2 templates are the ones the approval names", () => {
  assert.deepEqual(TEMPLATE_VERSIONS, {
    welcome: "welcome-v2",
    nudge: "nudge-v2",
    first_result: "first-result-v2",
    progress: "progress-v1",
    trial_end: "trial-end-v1",
    come_back: "come-back-v1",
    quiet_workbook: "quiet-workbook-v1",
    after_trial: "after-trial-v1",
  });
  for (const stage of ["nudge", "first_result"] as const)
    assert.equal(
      stopReason(
        { ...ready(stage), template_version: `${stage.replace("_", "-")}-v1` },
        ACQUISITION_MAIL_LIVE,
      ),
      "retired",
      stage,
    );
});

test("a mail greets by first name only when the name has a clear one", () => {
  for (const [name, first] of [
    ["Skylar Saveland", "Skylar"],
    ["  Anne-Marie  Duval", "Anne-Marie"],
    ["José", "José"],
    ["O’Neil", "O’Neil"],
    ["skyl", null],
    ["SKYLAR", null],
    ["Mom", null],
    ["J", null],
    ["J. Smith", null],
    ["", null],
    [null, null],
  ] as const)
    assert.equal(clearFirstName(name), first, String(name));
});

const ALL: readonly AutomaticStage[] = [
  "welcome",
  "nudge",
  "first_result",
  "progress",
  "trial_end",
];

test("the progress and free-start-finished notes are off unless the job names them", () => {
  // The default: the three that went live, from an unset or empty variable.
  assert.deepEqual(DEFAULT_STAGES, ["welcome", "nudge", "first_result"]);
  assert.deepEqual(followupStages({}), DEFAULT_STAGES);
  assert.deepEqual(
    followupStages({ AMP_PARENT_FOLLOWUP_STAGES: " " }),
    DEFAULT_STAGES,
  );
  // Named, in the order the planner runs them.
  assert.deepEqual(
    followupStages({
      AMP_PARENT_FOLLOWUP_STAGES:
        "trial_end, welcome,nudge,first_result,progress",
    }),
    ALL,
  );
  assert.throws(
    () => followupStages({ AMP_PARENT_FOLLOWUP_STAGES: "welcome,trial-end" }),
    /unknown stage: trial-end/,
  );
  // The variable adds stages; it never silently drops a live one.
  assert.throws(
    () => followupStages({ AMP_PARENT_FOLLOWUP_STAGES: "progress,trial_end" }),
    /leaves out: welcome, nudge, first_result/,
  );
  assert.throws(
    () =>
      followupStages({
        AMP_PARENT_FOLLOWUP_STAGES: "welcome,first_result,progress",
      }),
    /leaves out: nudge/,
  );
  // An approved, ready row of a stage that is off stops, whatever else holds:
  // the worker's own default and the job's default configuration alike.
  for (const stage of ["progress", "trial_end"] as const) {
    assert.equal(
      stopReason(ready(stage), ACQUISITION_MAIL_LIVE),
      "stage-off",
      stage,
    );
    assert.equal(
      stopReason(ready(stage), ACQUISITION_MAIL_LIVE, followupStages({})),
      "stage-off",
      stage,
    );
    assert.equal(stopReason(ready(stage), ACQUISITION_MAIL_LIVE, ALL), null);
  }
});

test("the progress and free-start-finished notes keep the first result's audience", () => {
  for (const stage of ["progress", "trial_end"] as const) {
    const stops: [Record<string, unknown>, string][] = [
      [{ category: "internal" }, "not-a-prospect"],
      [{ student: true }, "student"],
      [{ possibly_child: true }, "possibly-a-child"],
      [
        {
          email: "pupil@district.k12.example.us",
          current_email: "pupil@district.k12.example.us",
        },
        "school-address",
      ],
      [{ persona: "teacher" }, "not-for-persona"],
      [{ persona: "tutor" }, "not-for-persona"],
      [{ persona: "school" }, "not-for-persona"],
      [{ learner: null }, "learner-deleted"],
      [{ unsubscribed_at: new Date() }, "unsubscribed"],
      [{ undeliverable: "bounced" }, "bounced"],
      [{ undeliverable: "complained" }, "complained"],
      [{ intent_taken: true }, "already-sent"],
      [{ template_approved_at: null }, "template-not-approved"],
      [{ send_by: new Date(Date.now() - 1000) }, "window-ended"],
    ];
    for (const [change, reason] of stops)
      assert.equal(
        stopReason({ ...ready(stage), ...change }, ACQUISITION_MAIL_LIVE, ALL),
        reason,
        `${stage} ${JSON.stringify(change)}`,
      );
    // "myself" and an account that never answered still get it.
    for (const persona of ["myself", null])
      assert.equal(
        stopReason({ ...ready(stage), persona }, ACQUISITION_MAIL_LIVE, ALL),
        null,
      );
  }
  // A paying, family or staff account gets the progress note without its
  // sales lines (worker.ts `compose`), and no note that the free start ended.
  for (const change of [
    { purchased: true },
    { category: "friends_family" },
    { category: "school_staff" },
  ]) {
    assert.equal(
      stopReason(
        { ...ready("progress"), ...change },
        ACQUISITION_MAIL_LIVE,
        ALL,
      ),
      null,
    );
    assert.equal(
      stopReason(
        { ...ready("trial_end"), ...change },
        ACQUISITION_MAIL_LIVE,
        ALL,
      ),
      change.purchased ? "purchased" : "not-a-prospect",
    );
  }
  // Half the free problems is old news once all are used.
  assert.equal(
    stopReason(
      { ...ready("progress"), learner_free_used: 100 },
      ACQUISITION_MAIL_LIVE,
      ALL,
    ),
    "free-start-finished",
  );
});
