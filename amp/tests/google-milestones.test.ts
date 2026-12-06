import assert from "node:assert/strict";
import test from "node:test";
import {
  GoogleConversionError,
  googleMilestoneRequest,
  googleSignupRequest,
} from "../src/advertising/google-data-manager.js";
import {
  GOOGLE_MILESTONES,
  assertSeparateFromSignup,
  configuredMilestones,
  milestoneMeasurementConfig,
} from "../src/advertising/milestone-measurement.js";
import { beforeNotBefore } from "../src/advertising/google-account-conversions.js";

const destination = {
  conversionCustomerId: "1234567890",
  conversionActionId: "111",
};
const now = new Date("2026-12-06T12:00:00.000Z");
const event = (prefix: string) => ({
  transactionId: `${prefix}${"a".repeat(32)}`,
  occurredAt: "2026-12-01T09:30:00.000Z",
  adIdentifiers: { gclid: "fixture-click" },
});

test("only account-holder milestones ship; learner activity has no switch", () => {
  assert.deepEqual(
    [...GOOGLE_MILESTONES],
    ["learner_added", "invoice_started"],
  );
  for (const learning of ["first_answer", "answers_20", "workbook_opened"])
    assert.throws(
      () => milestoneMeasurementConfig.parse({ [learning]: destination }),
      `${learning} cannot be configured`,
    );
});

test("milestones are off by default: no destination, nothing configured", () => {
  assert.deepEqual(
    configuredMilestones(milestoneMeasurementConfig.parse({})),
    [],
  );
  assert.deepEqual(
    configuredMilestones(
      milestoneMeasurementConfig.parse({ invoice_started: destination }),
    ).map(([milestone]) => milestone),
    ["invoice_started"],
  );
});

test("each milestone needs its own conversion action", () => {
  assert.throws(() =>
    milestoneMeasurementConfig.parse({
      learner_added: destination,
      invoice_started: { ...destination, loginCustomerId: "2345678901" },
    }),
  );
  assert.doesNotThrow(() =>
    milestoneMeasurementConfig.parse({
      learner_added: destination,
      invoice_started: { ...destination, conversionActionId: "222" },
    }),
  );
});

test("notBefore: an optional UTC instant, strictly parsed, next to the events", () => {
  const config = milestoneMeasurementConfig.parse({
    notBefore: "2026-12-06T22:45:00Z",
    learner_added: destination,
    invoice_started: { ...destination, conversionActionId: "222" },
  });
  assert.equal(config.notBefore, "2026-12-06T22:45:00Z");
  // It is not an event: not configured, not a destination, no clash.
  assert.deepEqual(
    configuredMilestones(config).map(([milestone]) => milestone),
    ["learner_added", "invoice_started"],
  );
  assert.doesNotThrow(() =>
    assertSeparateFromSignup(config, {
      ...destination,
      conversionActionId: "333",
    }),
  );
  assert.throws(
    () => assertSeparateFromSignup(config, destination),
    /milestone_destination_is_signup_destination/,
  );
  assert.deepEqual(
    configuredMilestones(
      milestoneMeasurementConfig.parse({ notBefore: "2026-12-06T22:45:00Z" }),
    ),
    [],
    "notBefore alone configures nothing",
  );
  assert.equal(
    milestoneMeasurementConfig.parse({ learner_added: destination }).notBefore,
    undefined,
  );
  for (const garbage of [
    "",
    // Whole seconds only: the database and delivery then agree exactly.
    "2026-12-06T22:45:00.123Z",
    "2026-12-06T22:45:00.0005Z",
    "yesterday",
    "2026-12-06",
    "2026-12-06T22:45Z",
    "2026-12-06 22:45:00Z",
    "2026-12-06T22:45:00",
    "2026-12-06T22:45:00+01:00",
    "2026-02-30T00:00:00Z",
    "2026-12-06T24:00:00Z",
    1796597100000,
    null,
    { at: "2026-12-06T22:45:00Z" },
  ])
    assert.throws(
      () => milestoneMeasurementConfig.parse({ notBefore: garbage }),
      `${JSON.stringify(garbage)} is refused`,
    );
});

test("notBefore more than a day ahead is refused; within a day it is kept", () => {
  const at = (ms: number) =>
    new Date(Date.now() + ms).toISOString().replace(/\.\d{3}Z$/, "Z");
  assert.throws(
    () => milestoneMeasurementConfig.parse({ notBefore: at(2 * 86400_000) }),
    /more than a day in the future/,
  );
  assert.doesNotThrow(() =>
    milestoneMeasurementConfig.parse({ notBefore: at(3600_000) }),
  );
});

test("an image's schema refuses a key it does not know, so an older image fails loudly on notBefore", () => {
  assert.throws(
    () =>
      milestoneMeasurementConfig.parse({
        notAfter: "2026-12-06T22:45:00Z",
        learner_added: destination,
      }),
    /notAfter/,
  );
});

test("an event earlier than notBefore is never sent; at or after it, or with no notBefore, it is", () => {
  const notBefore = "2026-12-06T22:45:00Z";
  assert.equal(beforeNotBefore("2026-12-06T22:44:59.999Z", notBefore), true);
  assert.equal(beforeNotBefore("2026-11-01T00:00:00.000Z", notBefore), true);
  assert.equal(beforeNotBefore("2026-12-06T22:45:00.000Z", notBefore), false);
  assert.equal(beforeNotBefore("2026-12-07T09:00:00.000Z", notBefore), false);
  assert.equal(beforeNotBefore("2026-11-01T00:00:00.000Z", undefined), false);
});

test("a milestone event carries the click, a random reference and the time: nothing about a learner", () => {
  const body = googleMilestoneRequest(
    destination,
    event("amp_learner_added_"),
    "ingest",
    now,
  );
  assert.deepEqual(body.events, [
    {
      transactionId: `amp_learner_added_${"a".repeat(32)}`,
      eventTimestamp: "2026-12-01T09:30:00.000Z",
      eventSource: "WEB",
      adIdentifiers: { gclid: "fixture-click" },
      consent: { adPersonalization: "CONSENT_DENIED" },
    },
  ]);
  assert.equal(body.validateOnly, false);
  // Anything beyond those three fields is refused before a request exists.
  for (const extra of [
    { learnerId: "learner-1" },
    { name: "A child" },
    { grade: 3 },
    { answers: 20 },
    { email: "parent@example.test" },
  ])
    assert.throws(
      () =>
        googleMilestoneRequest(
          destination,
          { ...event("amp_learner_added_"), ...extra } as never,
          "ingest",
          now,
        ),
      (error: unknown) =>
        error instanceof GoogleConversionError &&
        error.code === "invalid_milestone",
    );
  // A learning milestone's reference, or a signup's, is not a milestone.
  for (const prefix of ["amp_first_answer_", "amp_answers_20_", "amp_signup_"])
    assert.throws(() =>
      googleMilestoneRequest(destination, event(prefix), "ingest", now),
    );
  assert.throws(
    () =>
      googleMilestoneRequest(
        destination,
        {
          ...event("amp_invoice_started_"),
          occurredAt: "2026-08-01T00:00:00.000Z",
        },
        "ingest",
        now,
      ),
    (error: unknown) =>
      error instanceof GoogleConversionError &&
      error.code === "event_outside_delivery_window",
  );
});

test("the signup request is unchanged", () => {
  assert.deepEqual(
    googleSignupRequest(
      { ...destination, loginCustomerId: "2345678901" },
      event("amp_signup_"),
      "ingest",
      now,
    ),
    {
      destinations: [
        {
          operatingAccount: {
            accountType: "GOOGLE_ADS",
            accountId: "1234567890",
          },
          loginAccount: { accountType: "GOOGLE_ADS", accountId: "2345678901" },
          productDestinationId: "111",
        },
      ],
      events: [
        {
          transactionId: `amp_signup_${"a".repeat(32)}`,
          eventTimestamp: "2026-12-01T09:30:00.000Z",
          eventSource: "WEB",
          adIdentifiers: { gclid: "fixture-click" },
          consent: { adPersonalization: "CONSENT_DENIED" },
        },
      ],
      validateOnly: false,
    },
  );
  assert.throws(() =>
    googleSignupRequest(
      destination,
      event("amp_learner_added_"),
      "ingest",
      now,
    ),
  );
});
