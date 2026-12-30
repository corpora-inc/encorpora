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
  PLACE_EXPIRED_NOTICES,
  PLACE_LAPSES_PER_DAY,
  PLACE_LAPSE_WINDOW_DAYS,
  PLACE_NOTICE_TRIES,
  PLACE_REMINDER_AHEAD_DAYS,
  PLACE_REMINDER_DAYS,
  PLACE_UNWRITTEN_LAPSE_DAYS,
  STUDY_PRACTICE_DAYS,
  researchConsent,
} from "../src/research/join-terms.js";
import { STUDY_CLASS_GRACE_DAYS } from "../src/schools/pilot-access.js";
import {
  afterClose,
  capForecast,
  dayIn,
  dayOverEverywhere,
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
  in_class: false,
  class_held: false,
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
  reminder_accepted_at: null,
  notice_stopped: null,
  notice_delivery: null,
  unsent: 0,
  expired: [],
  expired_why: null,
  notice_why: null,
  now: NOW,
  ...over,
  // Unless a test says otherwise, the last activity was an answer.
  practiced_at:
    over.practiced_at !== undefined
      ? over.practiced_at
      : over.last_at !== undefined
        ? over.last_at
        : ago(5),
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

/** A mail account told at `T0`, quiet long before, decided at any instant:
 * its 14 days are up at `first`. */
const T0 = ago(20);
const first = new Date(T0.getTime() + 14 * DAY);
const firstDay = dayIn(first, "America/New_York");
const over = dayOverEverywhere(firstDay).getTime();
const toldAt = (over: Partial<PlaceRow> = {}) =>
  told(20, {
    last_at: new Date(T0.getTime() - 40 * DAY),
    notice_created_at: T0,
    noticed_at: T0,
    ...over,
  });
/** The reminder went, and the provider took it, three days ahead. */
const reminded = {
  reminded_at: new Date(first.getTime() - 3 * DAY),
  reminder_accepted_at: new Date(first.getTime() - 3 * DAY),
};
/** When that notice is void: 7 days after the day it named is over. */
const ends = new Date(over + PLACE_LAPSE_WINDOW_DAYS * DAY);
const at = (row: PlaceRow, instant: number) =>
  decidePlace({ ...row, now: new Date(instant) });

test("told accounts are held, reminded 3 days ahead, and lapse only once the named day is over everywhere", () => {
  assert.deepEqual(at(toldAt(), T0.getTime() + 5 * DAY), {
    action: "held",
    until: first,
    day: firstDay,
    ends,
  });
  // Inside the last 3 days: the reminder.
  assert.equal(at(toldAt(), first.getTime() - 2.5 * DAY).action, "remind");
  // Queued already, or it stopped the optional mail: no second reminder.
  assert.equal(
    at(toldAt({ reminded_at: ago(9) }), first.getTime() - 2.5 * DAY).action,
    "held",
  );
  assert.equal(
    at(toldAt({ unsubscribed: true }), first.getTime() - 2.5 * DAY).action,
    "held",
  );
  // The day a mail named is over when it is over at UTC-12, the last place
  // on earth: until then nobody anywhere has lost the place on that day.
  const row = toldAt(reminded);
  assert.equal(at(row, first.getTime() + 3600_000).action, "held");
  assert.equal(at(row, over - 1).action, "held");
  assert.equal(dayIn(new Date(over - 1), "Etc/GMT+12"), firstDay);
  // 9:01 pm Pacific on the named day, when it is already tomorrow in New
  // York: still held.
  const pacificEvening = Date.parse(`${firstDay}T21:01:00-08:00`);
  assert.ok(dayIn(new Date(pacificEvening), "America/New_York") > firstDay);
  assert.equal(at(row, pacificEvening).action, "held");
  assert.deepEqual(at(row, over), {
    action: "lapse",
    until: first,
    day: firstDay,
    ends,
  });
  for (const zone of ["America/Los_Angeles", "Pacific/Honolulu", "Asia/Tokyo"])
    assert.ok(dayIn(new Date(over), zone) > firstDay, zone);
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

test("no lapse without the reminder that was due, accepted two days ahead", () => {
  // Never queued, queued and not accepted, or accepted and then failed at
  // the provider (read as not accepted): the day passes and nothing lapses.
  assert.equal(at(toldAt(), over + DAY).action, "remind");
  assert.equal(
    at(toldAt({ reminded_at: reminded.reminded_at }), over + DAY).action,
    "held",
  );
  // No reminder is due to an account that stopped the optional mail, or
  // that is told in the app alone.
  assert.equal(at(toldAt({ unsubscribed: true }), over).action, "lapse");
  assert.equal(
    at(toldAt({ notice_channel: "app", verified: false }), over).action,
    "lapse",
  );
  // A reminder that went late names a later day (two days on), and the
  // place is held through that day everywhere.
  const late = new Date(first.getTime() + DAY);
  const row = toldAt({ reminded_at: late, reminder_accepted_at: late });
  const until = new Date(late.getTime() + PLACE_REMINDER_AHEAD_DAYS * DAY);
  const day = dayIn(until, "America/New_York");
  assert.ok(day > firstDay);
  assert.equal(at(row, over + DAY).action, "held");
  assert.equal(at(row, dayOverEverywhere(day).getTime() - 1).action, "held");
  assert.deepEqual(at(row, dayOverEverywhere(day).getTime()), {
    action: "lapse",
    until,
    day,
    // The window stays the first day's own, however late the reminder.
    ends,
  });
});

test("a lapse happens within 7 days after the named day or not at all: the notice is void and the account is told afresh", () => {
  const row = toldAt(reminded);
  const window = PLACE_LAPSE_WINDOW_DAYS * DAY;
  assert.equal(at(row, over + window - 1).action, "lapse");
  const expired = { action: "close", reason: "expired" };
  assert.deepEqual(at(row, over + window), expired);
  // The rule off for 28 days after the notices went: no lapse on return.
  assert.deepEqual(at(row, first.getTime() + 28 * DAY), expired);
  // Also when the reminder never went, and for the app's notice.
  assert.deepEqual(at(toldAt(), over + window), expired);
  assert.deepEqual(
    at(toldAt({ notice_channel: "app", verified: false }), over + window),
    expired,
  );
  // Told afresh: no open notice, long quiet, so a new notice, whose days
  // start when it goes.
  assert.equal(
    at(holder({ last_at: toldAt().last_at }), over + window).action,
    "notice",
  );
});

test("a member from the first words has 30 days from the notice, not 14", () => {
  const firstWords = toldAt({
    version: FIRST_CONSENT_VERSION,
    notice_days: PLACE_NOTICE_DAYS_FIRST_WORDS,
  });
  const until = new Date(T0.getTime() + 30 * DAY);
  const day = dayIn(until, "America/New_York");
  assert.equal(at(firstWords, T0.getTime() + 15 * DAY).action, "held");
  assert.equal(at(firstWords, over + DAY).action, "held");
  assert.equal(at(firstWords, until.getTime() - 2.5 * DAY).action, "remind");
  const accepted = new Date(until.getTime() - 3 * DAY);
  const row = {
    ...firstWords,
    reminded_at: accepted,
    reminder_accepted_at: accepted,
  };
  assert.equal(at(row, dayOverEverywhere(day).getTime() - 1).action, "held");
  assert.equal(at(row, dayOverEverywhere(day).getTime()).action, "lapse");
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
  // Told 16 days ago, reminded in time, the named day over everywhere.
  const long = {
    last_at: ago(70),
    noticed_at: ago(16),
    notice_created_at: ago(16),
    reminded_at: ago(5),
    reminder_accepted_at: ago(5),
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

test("an account with no confirmed address is told in the app: nothing runs until its card is shown, then the notice's days and 44 quiet days", () => {
  const unwritten = holder({ verified: false, last_at: ago(16.5) });
  assert.deepEqual(decidePlace(unwritten), {
    action: "notice",
    channel: "app",
    days: 14,
    since: ago(16.5),
  });
  const app = (quiet: number, days: number | null, made = days ?? quiet) =>
    told(made, {
      verified: false,
      notice_channel: "app",
      last_at: ago(quiet),
      noticed_at: days === null ? null : ago(days),
    });
  // The row was made up to 134 days ago and no screen has shown the card:
  // not told, so not held to a day, not lapsed, not void, however long.
  for (const quiet of [17, 60, 150])
    assert.deepEqual(decidePlace(app(quiet, null, quiet - 16)), {
      action: "waiting",
      stopped: "not-shown",
    });
  // Shown early: never reminded by mail, and not lapsed at 30 days of
  // quiet, nor on day 44 itself: once that day is over everywhere.
  assert.equal(decidePlace(app(43, 26.5)).action, "held");
  assert.equal(decidePlace(app(44.1, 27.6)).action, "held");
  assert.equal(decidePlace(app(46, 29.5)).action, "lapse");
  // Shown late, on day 100 of quiet: the notice's own 14 days from then.
  assert.equal(decidePlace(app(113, 13, 97)).action, "held");
  assert.equal(decidePlace(app(116, 16, 100)).action, "lapse");
});

test("fresh notices are bounded: after two in a row that ran out without a lapse, no more are written and the place stays", () => {
  assert.equal(PLACE_EXPIRED_NOTICES, 2);
  const quiet = (expired: number[], over: Partial<PlaceRow> = {}) =>
    holder({
      last_at: ago(120),
      expired: expired.map(ago),
      expired_why: expired.length ? "reminder-provider-422" : null,
      ...over,
    });
  // One ran out: told again.
  assert.equal(decidePlace(quiet([30])).action, "notice");
  // Two ran out in this quiet period: stuck, with the reason.
  assert.deepEqual(decidePlace(quiet([30, 60])), {
    action: "stuck",
    reason: "reminder-provider-422",
  });
  assert.deepEqual(decidePlace(quiet([30, 60], { expired_why: null })), {
    action: "stuck",
    reason: "not-lapsed-in-time",
  });
  // Not told in the app either.
  assert.equal(
    decidePlace(quiet([30, 60], { verified: false })).action,
    "stuck",
  );
  // Practice since ends it: active, and when quiet again, a notice.
  assert.equal(
    decidePlace(quiet([30, 60], { last_at: ago(3) })).action,
    "active",
  );
  assert.equal(
    decidePlace(quiet([30, 60], { last_at: ago(20) })).action,
    "notice",
  );
  // So does a lapsed place taken back since, and only one of the two
  // being from this quiet period.
  assert.equal(
    decidePlace(quiet([30, 60], { restored_at: ago(25) })).action,
    "notice",
  );
  assert.equal(decidePlace(quiet([30, 150])).action, "notice");
});

test("a notice run out and not yet closed: what the next run does once it is", () => {
  // Its second in a row: once closed, the account is stuck, for the open
  // notice's own reason. The report counts it as that, not as one to tell
  // again.
  const second = told(60, {
    last_at: ago(120),
    expired: [ago(90)],
    expired_why: "reminder-window-ended",
    notice_why: "reminder-provider-422",
  });
  assert.deepEqual(decidePlace(second), { action: "close", reason: "expired" });
  assert.deepEqual(afterClose(second, "expired"), {
    action: "stuck",
    reason: "reminder-provider-422",
  });
  // Its first: told again.
  const first = told(60, {
    last_at: ago(120),
    notice_why: "reminder-not-sent",
  });
  assert.deepEqual(decidePlace(first), { action: "close", reason: "expired" });
  assert.equal(afterClose(first, "expired").action, "notice");
  // A mail that could not be sent: told again, three times at most.
  assert.equal(afterClose(first, "unsent").action, "notice");
  assert.deepEqual(afterClose({ ...first, unsent: 2 }, "unsent"), {
    action: "waiting",
    stopped: "unsent",
  });
});

test("the brake's forecast: who could not lapse inside their notice's days if 25 lapse a day", () => {
  const at = Date.parse("2027-03-10T12:00:00Z");
  const window = PLACE_LAPSE_WINDOW_DAYS * DAY;
  const all = (n: number, opens = at) =>
    Array.from({ length: n }, () => ({ opens, ends: opens + window }));
  // A week of the brake lets 175 through: 25 at once, 25 each day after.
  assert.equal(PLACE_LAPSES_PER_DAY * PLACE_LAPSE_WINDOW_DAYS, 175);
  assert.equal(capForecast(all(175), [], at), 0);
  assert.equal(capForecast(all(176), [], at), 1);
  assert.equal(capForecast(all(260), [], at), 85);
  // Lapses of the last day count against today's: 60 places with a day
  // and a half to lapse in.
  const short = Array.from({ length: 60 }, () => ({
    opens: at,
    ends: at + 1.5 * DAY,
  }));
  assert.equal(capForecast(short, [], at), 10);
  assert.equal(
    capForecast(short, Array<number>(25).fill(at - DAY / 2), at),
    35,
  );
  assert.equal(
    capForecast(short, Array<number>(25).fill(at - 2 * DAY), at),
    10,
  );
  // Due on different days, 25 a day: nobody waits.
  assert.equal(
    capForecast(
      Array.from({ length: 20 }, (_, day) => all(25, at + day * DAY)).flat(),
      [],
      at,
    ),
    0,
  );
  // Due in the past (the rule was off): counted from now.
  assert.equal(capForecast(all(30, at - 3 * DAY), [], at), 0);
  assert.equal(capForecast(all(126, at - 3 * DAY), [], at), 26);
  assert.equal(capForecast([], [], at), 0);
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
  inClass: false,
  classHeld: false,
  classThrough: null,
  until: "2027-02-11",
  lapsedOn: "2027-02-12",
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
    "Nobody on your account has practiced in AMP in the last two weeks.",
    "Your place is held until February 11. One answered problem before then keeps it: https://amp.corpora.inc/",
    "If the place lapses, free study access ends. A lapse deletes nothing, sharing continues until you stop it, and you can take the place back with one click while places remain.",
    "Reply with any question. I read every reply.",
    "Skylar\nfounder",
    "Questions? Reply, or write to support@corpora.inc.",
  ]);
  // One sentence, true whatever the last activity was: an answer, a
  // removal, the day the account took its place, or a removal the privacy
  // log has since forgotten. Never "yet", never when anyone practiced: a
  // notice names one day only, the day the place is held until, so a mail
  // kept after a learner's data is gone holds nothing of an answer. An
  // educator's class; the first members' sentence.
  for (const inClass of [false, true]) {
    const text = mail("notice", { inClass }).text;
    assert.doesNotMatch(text, /practiced yet|last practiced|since [A-Z]/);
    assert.equal(text.match(/Nobody [^.]*\./g)?.length, 1);
    assert.deepEqual(
      text.match(
        /(January|February|March|April|May|June|July|August|September|October|November|December) \d+/g,
      ),
      ["February 11"],
    );
  }
  assert.ok(
    mail("notice", { inClass: true }).text.includes(
      "\n\nNobody in your class has practiced in AMP in the last two weeks.\n\n",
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
    "After that the place lapses and free study access ends. A lapse deletes nothing, and you can take the place back while places remain.",
    "Skylar",
  ]);
  const lapsed = mail("lapsed");
  assert.equal(lapsed.subject, "Your study place has lapsed");
  assert.deepEqual(paragraphs(lapsed.text).slice(0, 5), [
    "Hi Rosa,",
    "Your place in the AMP study lapsed on February 12, after 30 days without practice, and free study access has ended. A lapse deletes nothing.",
    "To take the place back while places remain, sign in and choose Take your place back: https://amp.corpora.inc/",
    "Reply with any question. I read every reply.",
    "Skylar",
  ]);
  // It says when the place lapsed, never what has or has not happened
  // since: a note that goes days late is as true as one that goes at once.
  for (const inClass of [false, true])
    assert.doesNotMatch(
      mail("lapsed", { inClass }).text,
      /Nobody|last 30 days|more days/,
    );
});

test("where study access holds a class open, the notice says the class has 14 days after a lapse and the lapse note names the day", () => {
  const held = { inClass: true, classHeld: true };
  const notice = paragraphs(mail("notice", held).text);
  assert.equal(
    notice[notice.indexOf("Reply with any question. I read every reply.") - 1],
    "Your class can keep practicing for 14 days after a lapse.",
  );
  assert.deepEqual(
    paragraphs(
      mail("lapsed", { ...held, classThrough: "2027-02-25" }).text,
    ).slice(1, 4),
    [
      "Your place in the AMP study lapsed on February 12, after 30 days without practice, and free study access has ended. A lapse deletes nothing.",
      "Your class can keep practicing through February 25.",
      "To take the place back while places remain, sign in and choose Take your place back: https://amp.corpora.inc/",
    ],
  );
  // That day past (the note went late), or not known: no such sentence.
  assert.ok(
    !mail("lapsed", held).text.includes("Your class can keep practicing"),
  );
  assert.equal(STUDY_CLASS_GRACE_DAYS, 14);
  // A teacher whose class study access does not hold (a tutor's group, a
  // school with a license of its own), and a family: no such sentence.
  for (const kind of ["notice", "reminder", "lapsed"] as const)
    for (const content of [{ inClass: true }, {}])
      assert.ok(
        !mail(kind, content).text.includes("Your class can keep practicing"),
      );
  assert.ok(
    !mail("reminder", held).text.includes("Your class can keep practicing"),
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
    notice: "study-place-notice-v2",
    reminder: "study-place-reminder-v2",
    lapsed: "study-place-lapsed-v2",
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

test("a notice closed by a removal says so; the report can tell practice from a removal", () => {
  const made = { notice_created_at: ago(10), noticed_at: ago(10) };
  // An answer since the notice.
  assert.deepEqual(decidePlace(told(10, { ...made, last_at: ago(2) })), {
    action: "close",
    reason: "practiced",
  });
  // A removal since the notice, and no answer since: not practice.
  for (const practiced_at of [null, ago(40)])
    assert.deepEqual(
      decidePlace(told(10, { ...made, last_at: ago(2), practiced_at })),
      { action: "close", reason: "removed" },
    );
  // The place taken back since the notice (neither): the old word.
  assert.deepEqual(
    decidePlace(
      told(10, {
        ...made,
        last_at: ago(40),
        practiced_at: ago(40),
        restored_at: ago(1),
      }),
    ),
    { action: "close", reason: "practiced" },
  );
});

test("a notice nobody was told of closes once the account is not quiet, though nothing is newer than the notice; one that was told stands", () => {
  // Made 3 days ago on 20 quiet days; its mail still waits. Then an
  // answer of 5 days ago reaches the account (a student moved into the
  // class): older than the notice, and inside the last 16 days.
  const waiting = { noticed_at: null, last_at: ago(5) };
  assert.deepEqual(decidePlace(told(3, waiting)), {
    action: "close",
    reason: "practiced",
  });
  // A removal that old, with no answer inside the 16 days: not practice.
  assert.deepEqual(
    decidePlace(told(3, { ...waiting, practiced_at: ago(40) })),
    {
      action: "close",
      reason: "removed",
    },
  );
  // Stopped unsent, or a notice in the app no screen has shown: the same.
  for (const over of [
    { notice_stopped: "practiced" },
    { notice_channel: "app" as const },
  ])
    assert.deepEqual(decidePlace(told(3, { ...waiting, ...over })), {
      action: "close",
      reason: "practiced",
    });
  // Quiet for 16 days or more, the notice waits for its mail as before.
  assert.deepEqual(
    decidePlace(told(3, { noticed_at: null, last_at: ago(16) })),
    {
      action: "waiting",
      stopped: null,
    },
  );
  // A notice that was told is not closed by it: the place is held 30 days
  // from that answer, 25 days on, where the notice alone gave 11 more.
  const stands = decidePlace(told(3, { last_at: ago(5) }));
  assert.equal(stands.action, "held");
  assert.equal(
    stands.action === "held" && stands.until.getTime(),
    ago(5).getTime() + 30 * DAY,
  );
});
