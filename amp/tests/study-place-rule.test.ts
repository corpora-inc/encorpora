/** The place rule's decision and its mails' words, without a database
 * (docs/research-join.md, "Keeping a place"). */
import assert from "node:assert/strict";
import test from "node:test";
import {
  followupStages,
  studyLapseSwitchedOn,
  STUDY_PLACE_TEMPLATES,
  templateVersions,
} from "../src/parent-followup/contracts.js";
import {
  PLACE_NOTICE_REASON,
  placeDate,
  placeMail,
  type PlaceMailContent,
} from "../src/parent-followup/study-place/mail.js";
import {
  FIRST_CONSENT_VERSION,
  PLACE_NOTICE_AFTER_DAYS,
  PLACE_NOTICE_DAYS,
  PLACE_NOTICE_DAYS_FIRST_WORDS,
  PLACE_NOTICE_TRIES,
  PLACE_REMINDER_DAYS,
  PLACE_UNWRITTEN_LAPSE_DAYS,
  STUDY_PRACTICE_DAYS,
  researchConsent,
} from "../src/research/join-terms.js";
import {
  dayIn,
  decidePlace,
  lapseAt,
  noticeDays,
  placeSkip,
  type PlaceRow,
} from "../src/research/place-rule.js";

const DAY = 86_400_000;
const NOW = new Date("2027-03-10T17:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);

/** An account that holds a place and reads to the rule as an ordinary
 * family: study access only, a confirmed address, nothing in the way. */
const holder = (over: Partial<PlaceRow> = {}): PlaceRow => ({
  account_id: "amp|a",
  version: researchConsent.version,
  consented_at: ago(200),
  restored_at: null,
  last_at: ago(5),
  zone: "America/New_York",
  educator: false,
  study_only: true,
  possibly_child: false,
  student: false,
  category: null,
  verified: true,
  current_email: "a@example.com",
  email: "a@example.com",
  has_contact: true,
  unsubscribed: false,
  suppressed: false,
  held: false,
  undeliverable: null,
  notice_id: null,
  notice_channel: null,
  notice_days: null,
  notice_created_at: null,
  noticed_at: null,
  reminded_at: null,
  notice_stopped: null,
  notice_delivery: null,
  unsent: 0,
  now: NOW,
  ...over,
});
/** The same with an open notice, made and accepted `days` ago. */
const told = (days: number, over: Partial<PlaceRow> = {}) =>
  holder({
    notice_id: "00000000-0000-4000-8000-000000000001",
    notice_channel: "mail",
    notice_days: PLACE_NOTICE_DAYS,
    notice_created_at: ago(days),
    noticed_at: ago(days),
    ...over,
  });

test("the rule's numbers are the founder's: 30 days, a notice 14 ahead, 30 for the first members", () => {
  assert.equal(STUDY_PRACTICE_DAYS, 30);
  assert.equal(PLACE_NOTICE_AFTER_DAYS, 16);
  assert.equal(PLACE_NOTICE_DAYS, 14);
  assert.equal(
    PLACE_NOTICE_AFTER_DAYS + PLACE_NOTICE_DAYS,
    STUDY_PRACTICE_DAYS,
  );
  assert.equal(PLACE_NOTICE_DAYS_FIRST_WORDS, 30);
  assert.equal(PLACE_REMINDER_DAYS, 3);
  assert.equal(PLACE_UNWRITTEN_LAPSE_DAYS, 44);
  assert.equal(noticeDays(researchConsent.version), 14);
  assert.equal(noticeDays(FIRST_CONSENT_VERSION), 30);
});

test("an account that practiced in the last 16 days is left alone; a quiet one is told", () => {
  assert.deepEqual(decidePlace(holder({ last_at: ago(15.9) })), {
    action: "active",
  });
  const quiet = decidePlace(holder({ last_at: ago(16.1) }));
  assert.equal(quiet.action, "notice");
  assert.deepEqual(quiet, {
    action: "notice",
    channel: "mail",
    days: 14,
    since: ago(16.1),
  });
  // A member from the first words has 30 days from the notice.
  assert.equal(
    (
      decidePlace(
        holder({ last_at: ago(90), version: FIRST_CONSENT_VERSION }),
      ) as { days: number }
    ).days,
    30,
  );
});

test("an account that never practiced counts from the day it took its place", () => {
  assert.equal(
    decidePlace(holder({ last_at: null, consented_at: ago(10) })).action,
    "active",
  );
  const quiet = decidePlace(holder({ last_at: null, consented_at: ago(17) }));
  assert.deepEqual(quiet, {
    action: "notice",
    channel: "mail",
    days: 14,
    since: ago(17),
  });
  // Practice from before it joined doesn't start the count early.
  assert.equal(
    decidePlace(holder({ last_at: ago(300), consented_at: ago(3) })).action,
    "active",
  );
  // A place taken back counts from that day.
  assert.equal(
    decidePlace(holder({ last_at: ago(80), restored_at: ago(2) })).action,
    "active",
  );
});

test("a notice whose mail was not accepted never lapses, however long ago", () => {
  const waiting = decidePlace(
    told(90, { noticed_at: null, last_at: ago(200) }),
  );
  assert.deepEqual(waiting, { action: "waiting", stopped: null });
  assert.deepEqual(
    decidePlace(
      told(90, {
        noticed_at: null,
        last_at: ago(200),
        notice_stopped: "provider-refused",
      }),
    ),
    { action: "waiting", stopped: "provider-refused" },
  );
});

test("told accounts are held, reminded 3 days ahead, then lapse once the last day is over", () => {
  // Quiet 40 days, told 5 days ago: the notice's 14 days decide.
  const until = new Date(ago(5).getTime() + 14 * DAY);
  assert.deepEqual(decidePlace(told(5, { last_at: ago(40) })), {
    action: "held",
    until,
  });
  // Told 11.5 days ago: inside the last 3 days.
  assert.equal(decidePlace(told(11.5, { last_at: ago(40) })).action, "remind");
  // Reminded already, or it stopped the optional mail: held, no reminder.
  assert.equal(
    decidePlace(told(11.5, { last_at: ago(40), reminded_at: ago(0.2) })).action,
    "held",
  );
  assert.equal(
    decidePlace(told(11.5, { last_at: ago(40), unsubscribed: true })).action,
    "held",
  );
  // The 14 days are up an hour ago, on the day the mail named: still held,
  // through the end of that day where the reader is.
  assert.equal(
    decidePlace(told(14 + 1 / 24, { last_at: ago(40), reminded_at: ago(3) }))
      .action,
    "held",
  );
  assert.equal(decidePlace(told(15, { last_at: ago(40) })).action, "lapse");
  // Told 16 days after the last answer: the 30 days of quiet decide.
  assert.deepEqual(
    lapseAt({
      since: ago(20),
      noticedAt: ago(10),
      days: 14,
      channel: "mail",
    }),
    new Date(ago(20).getTime() + 30 * DAY),
  );
});

test("a member from the first words has 30 days from the notice, not 14", () => {
  const first = (days: number) =>
    told(days, {
      last_at: ago(120),
      version: FIRST_CONSENT_VERSION,
      notice_days: PLACE_NOTICE_DAYS_FIRST_WORDS,
    });
  assert.equal(decidePlace(first(15)).action, "held");
  assert.equal(decidePlace(first(29)).action, "remind");
  assert.equal(decidePlace(first(31)).action, "lapse");
});

test("practice after a notice closes it: the next quiet period needs a notice of its own", () => {
  assert.deepEqual(decidePlace(told(20, { last_at: ago(1) })), {
    action: "close",
    reason: "practiced",
  });
  // Also when the account has been quiet again for a long time since.
  assert.deepEqual(decidePlace(told(60, { last_at: ago(35) })), {
    action: "close",
    reason: "practiced",
  });
});

test("only a notice the reader could have had counts", () => {
  const long = {
    last_at: ago(70),
    noticed_at: ago(40),
    notice_created_at: ago(40),
  };
  assert.equal(decidePlace(told(60, long)).action, "lapse");
  // Accepted, and then it never left the provider: nobody was told.
  assert.deepEqual(
    decidePlace(told(60, { ...long, notice_delivery: "failed" })),
    { action: "waiting", stopped: "delivery-failed" },
  );
  assert.equal(
    decidePlace(told(60, { ...long, notice_delivery: "delivered" })).action,
    "lapse",
  );
  // Never accepted: waiting, however long.
  const unsent = { ...long, noticed_at: null };
  assert.deepEqual(decidePlace(told(60, unsent)), {
    action: "waiting",
    stopped: null,
  });
  assert.deepEqual(
    decidePlace(told(60, { ...unsent, notice_stopped: "invalid-address" })),
    { action: "waiting", stopped: "invalid-address" },
  );
  // The provider could not be reached: the notice closes and the account
  // is told again, a few times at most.
  for (const stopped of ["retry-window-ended", "attempts-exhausted"])
    assert.deepEqual(
      decidePlace(told(60, { ...unsent, notice_stopped: stopped })),
      { action: "close", reason: "unsent" },
    );
  assert.equal(
    decidePlace(holder({ last_at: ago(20), unsent: PLACE_NOTICE_TRIES - 1 }))
      .action,
    "notice",
  );
  assert.deepEqual(
    decidePlace(holder({ last_at: ago(20), unsent: PLACE_NOTICE_TRIES })),
    { action: "waiting", stopped: "unsent" },
  );
  // An account that practices is never anything but active.
  assert.equal(
    decidePlace(holder({ unsent: PLACE_NOTICE_TRIES })).action,
    "active",
  );
});

test("an account with no confirmed address is told in the app and lapses 44 days after its last activity", () => {
  const unwritten = holder({ verified: false, last_at: ago(16.5) });
  assert.deepEqual(decidePlace(unwritten), {
    action: "notice",
    channel: "app",
    days: 14,
    since: ago(16.5),
  });
  const app = (quiet: number, days: number) =>
    told(days, {
      verified: false,
      notice_channel: "app",
      last_at: ago(quiet),
    });
  // Never reminded by mail, and not lapsed at 30 days of quiet.
  assert.equal(decidePlace(app(43, 26.5)).action, "held");
  assert.equal(decidePlace(app(45.5, 29)).action, "lapse");
});

test("who the rule leaves alone, each by its reason", () => {
  const reasons: [Partial<PlaceRow>, string][] = [
    [{ study_only: false }, "not-study-only"],
    [{ category: "internal" }, "internal"],
    [{ possibly_child: true }, "possibly-a-child"],
    [{ student: true }, "student"],
    [{ undeliverable: "bounced" }, "undeliverable"],
    [{ suppressed: true }, "suppressed"],
    [{ held: true }, "held"],
    [{ has_contact: false }, "no-contact"],
    [{ email: null }, "no-contact"],
    [{ current_email: "new@example.com" }, "email-changed"],
  ];
  for (const [over, reason] of reasons) {
    const row = holder({ last_at: ago(400), ...over });
    assert.equal(placeSkip(row), reason);
    assert.deepEqual(decidePlace(row), { action: "skip", reason });
    // Also with a notice long past its days: never lapsed.
    assert.deepEqual(decidePlace(told(90, { last_at: ago(400), ...over })), {
      action: "skip",
      reason,
    });
  }
  // An account that stopped the optional mail is not left alone.
  assert.equal(placeSkip(holder({ unsubscribed: true })), null);
  assert.equal(
    decidePlace(holder({ unsubscribed: true, last_at: ago(20) })).action,
    "notice",
  );
});

test("a date is a calendar day where the reader is", () => {
  const at = new Date("2027-01-29T03:30:00Z");
  assert.equal(dayIn(at, "America/New_York"), "2027-01-28");
  assert.equal(dayIn(at, "America/Los_Angeles"), "2027-01-28");
  assert.equal(dayIn(at, "Europe/Berlin"), "2027-01-29");
  // No zone known, or one this runtime doesn't know: US Eastern.
  assert.equal(dayIn(at, null), "2027-01-28");
  assert.equal(dayIn(at, "Not/AZone"), "2027-01-28");
  assert.equal(placeDate("2027-01-28"), "January 28");
  assert.equal(placeDate("2027-03-01"), "March 1");
});

const mailConfig = {
  origin: "https://amp.corpora.inc",
  sender: "AMP <hello@example.com>",
  postalAddress: "123 Main St, Example, NY 10001",
  apiKey: "test",
};
const content = (over: Partial<PlaceMailContent> = {}): PlaceMailContent => ({
  firstName: "Rosa",
  educator: false,
  practiced: "2027-01-12",
  until: "2027-02-11",
  firstWords: false,
  ...over,
});
const mail = (
  kind: keyof typeof STUDY_PLACE_TEMPLATES,
  over: Partial<PlaceMailContent> = {},
) =>
  placeMail(mailConfig, {
    kind,
    email: "rosa@example.com",
    token: "a".repeat(64),
    content: content(over),
  });
/** A mail's paragraphs, in order, up to its footer. */
const paragraphs = (text: string) => text.split("\n\n");

test("the notice: the approved words, the dates as calendar dates", () => {
  const notice = mail("notice");
  assert.equal(notice.subject, "Keep your place in the AMP study");
  assert.deepEqual(paragraphs(notice.text).slice(0, 8), [
    "Hi Rosa,",
    "The AMP study has 1,000 places, and we keep them for accounts that are practicing. To keep a place, someone on the account practices at least once every 30 days. One answered problem counts.",
    "Nobody on your account has practiced since January 12.",
    "Your place is held until February 11. One answered problem before then keeps it: https://amp.corpora.inc/",
    "If the place lapses, free study access ends. Progress stays, sharing continues until you stop it, and you can take the place back with one click while places remain.",
    "Reply with any question. I read every reply.",
    "Skylar\nfounder",
    "Questions? Reply, or write to support@corpora.inc.",
  ]);
  // Never practiced; an educator's class; the first members' sentence.
  assert.ok(
    mail("notice", { practiced: null }).text.includes(
      "\n\nNobody on your account has practiced yet.\n\n",
    ),
  );
  assert.ok(
    mail("notice", { educator: true }).text.includes(
      "\n\nNobody in your class has practiced since January 12.\n\n",
    ),
  );
  assert.ok(
    mail("notice", { educator: true, practiced: null }).text.includes(
      "\n\nNobody in your class has practiced yet.\n\n",
    ),
  );
  assert.equal(
    paragraphs(mail("notice", { firstWords: true }).text)[2],
    "This is new since you joined, so your 30 days start today.",
  );
  assert.ok(!notice.text.includes("start today"));
  // No name known: the greeting every note uses then.
  assert.equal(paragraphs(mail("notice", { firstName: null }).text)[0], "Hi,");
  // Never a count of days to come.
  for (const kind of ["notice", "reminder", "lapsed"] as const)
    assert.doesNotMatch(mail(kind).text, /in \d+ days|days left|tomorrow/);
});

test("the reminder and the lapse note: the approved words", () => {
  const reminder = mail("reminder");
  assert.equal(reminder.subject, "Your study place is held until February 11");
  assert.deepEqual(paragraphs(reminder.text).slice(0, 4), [
    "Hi Rosa,",
    "One answered problem by February 11 keeps your place in the AMP study: https://amp.corpora.inc/",
    "After that the place lapses and free study access ends. Progress stays, and you can take the place back while places remain.",
    "Skylar",
  ]);
  const lapsed = mail("lapsed");
  assert.equal(lapsed.subject, "Your study place has lapsed");
  assert.deepEqual(paragraphs(lapsed.text).slice(0, 5), [
    "Hi Rosa,",
    "Nobody on your account practiced in the last 30 days, so your place in the AMP study has lapsed and free study access has ended. Progress is kept.",
    "To take the place back, sign in and choose Take your place back: https://amp.corpora.inc/",
    "Reply with any question. I read every reply.",
    "Skylar",
  ]);
  assert.ok(
    mail("lapsed", { educator: true }).text.includes(
      "Nobody in your class practiced in the last 30 days",
    ),
  );
});

test("the notice and the lapse note are notices about access: an address, a reason, no way to stop them; the reminder has the way out", () => {
  for (const kind of ["notice", "lapsed"] as const) {
    const sent = mail(kind);
    assert.deepEqual(sent.headers, {});
    assert.ok(
      sent.text.includes("Corpora Inc\n123 Main St, Example, NY 10001"),
    );
    assert.ok(sent.text.includes(PLACE_NOTICE_REASON));
    assert.doesNotMatch(sent.text, /unsubscribe|Stop these emails/i);
    assert.doesNotMatch(sent.html, /unsubscribe/i);
    // No offer: nothing to buy, no price, no plan.
    assert.doesNotMatch(sent.text, /\$|plan|buy|sale|offer/i);
    assert.equal(sent.reply_to, "support@corpora.inc");
  }
  const reminder = mail("reminder");
  assert.match(
    reminder.headers["List-Unsubscribe"] ?? "",
    /\/api\/v1\/parent-followup\/unsubscribe\/a{64}>$/,
  );
  assert.ok(reminder.text.includes("Stop these emails"));
  assert.ok(
    reminder.text.includes("Corpora Inc\n123 Main St, Example, NY 10001"),
  );
});

test("three templates, each approved on its own; the rule's switch is a stage name the job accepts", () => {
  assert.deepEqual(STUDY_PLACE_TEMPLATES, {
    notice: "study-place-notice-v1",
    reminder: "study-place-reminder-v1",
    lapsed: "study-place-lapsed-v1",
  });
  for (const version of Object.values(STUDY_PLACE_TEMPLATES))
    assert.ok(templateVersions.includes(version));
  // The job accepts the name and the automatic stages are as they were.
  const named = {
    AMP_PARENT_FOLLOWUP_STAGES: "welcome,nudge,first_result,study_lapse",
  };
  assert.deepEqual(followupStages(named), ["welcome", "nudge", "first_result"]);
  assert.equal(studyLapseSwitchedOn(named), true);
  // Unset, or a list without the name: off.
  assert.equal(studyLapseSwitchedOn({}), false);
  assert.equal(
    studyLapseSwitchedOn({
      AMP_PARENT_FOLLOWUP_STAGES: "welcome,nudge,first_result,weekly",
    }),
    false,
  );
});
