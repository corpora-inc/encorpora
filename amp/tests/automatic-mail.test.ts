/**
 * Automatic mail is live (docs/parent-signup.md, "Going live"): with the
 * job's own default, a verified prospect's row whose template is approved
 * sends, and every other gate still stops it with its reason.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  ACQUISITION_MAIL_LIVE,
  stopReason,
} from "../src/parent-followup/worker.js";

/** A verified prospect's row, as the worker reads it, at each stage. */
const ready = (stage: "welcome" | "nudge" | "first_result") => ({
  id: "row",
  user_id: "parent",
  stage,
  template_version: {
    welcome: "welcome-v1",
    nudge: "nudge-v1",
    first_result: "first-result-v1",
  }[stage],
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
  learner: stage === "first_result" ? "learner" : null,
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
