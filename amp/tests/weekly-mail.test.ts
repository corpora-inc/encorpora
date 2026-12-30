/** AMP Weekly without a database (docs/weekly-mail.md): what an issue may
 * hold, when it goes, what a reader's copy says, the switch, and what the
 * provider's answers mean. weekly-mail.integration.ts sends it. */
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import test from "node:test";
import {
  followupStages,
  weeklySwitchedOn,
} from "../src/parent-followup/contracts.js";
import {
  loadIssues,
  weeklyIssue,
  zonedInstant,
} from "../src/parent-followup/weekly/issue.js";
import { weeklyMail } from "../src/parent-followup/weekly/mail.js";
import { resendTransport } from "../src/parent-followup/worker.js";
import { fundedPrograms } from "../src/web/lib/funded-programs.js";
import { SAMPLE_ISSUE } from "../scripts/weekly-previews.js";

const config = {
  origin: "https://amp.corpora.inc",
  sender: "AMP <hello@example.com>",
  postalAddress: "Example Company, 123 Main St, Example, NY 10001",
  apiKey: "test",
};
const reader = {
  firstName: null,
  answered: false,
  answers: 0,
  fundsProgram: null,
};
const mail = (over: Partial<Parameters<typeof weeklyMail>[3]> = {}) =>
  weeklyMail(
    config,
    weeklyIssue(SAMPLE_ISSUE),
    { email: "reader@example.com", token: "TOKEN" },
    { ...reader, ...over },
  );

test("every issue in the release is whole: its shape, its name, its picture", () => {
  for (const { content } of loadIssues()) {
    if (!content.image) continue;
    const file = new URL(
      `../public/email/weekly/${content.date}/${content.image.file}`,
      import.meta.url,
    );
    const { size } = statSync(file);
    assert.ok(size < 1_000_000, `${file.pathname} is under 1 MB`);
    const head = readFileSync(file).subarray(0, 4).toString("hex");
    assert.match(
      head,
      content.image.file.endsWith(".png") ? /^89504e47/ : /^ffd8ff/,
      `${file.pathname} is what its name says`,
    );
  }
});

test("an issue goes at its New York time, in winter and in summer", () => {
  assert.equal(
    weeklyIssue(SAMPLE_ISSUE).sendAt.toISOString(),
    "2026-01-06T15:17:00.000Z",
  );
  assert.equal(
    weeklyIssue({ ...SAMPLE_ISSUE, date: "2026-07-07" }).sendAt.toISOString(),
    "2026-07-07T14:17:00.000Z",
  );
  // The clocks go forward and back on Sundays at 2 am.
  const at = (date: string, time: string) =>
    zonedInstant(date, time, "America/New_York").toISOString();
  assert.equal(at("2026-03-08", "01:30"), "2026-03-08T06:30:00.000Z");
  assert.equal(at("2026-03-08", "03:30"), "2026-03-08T07:30:00.000Z");
  assert.equal(at("2026-11-01", "00:30"), "2026-11-01T04:30:00.000Z");
  assert.equal(at("2026-11-01", "03:30"), "2026-11-01T08:30:00.000Z");
});

test("an issue with something wrong in it is refused", () => {
  const refused = (over: object, why: RegExp) =>
    assert.throws(() => weeklyIssue({ ...SAMPLE_ISSUE, ...over }), why);
  refused({ lead: ["Write to jordan@example.com."] }, /No email addresses/);
  refused({ subject: "Two\nlines" }, /One line each/);
  refused({ lead_cta: { label: "Go", url: "http://example.com" } }, /url/i);
  refused({ lead_cta: { label: "Go", url: "javascript:alert(1)" } }, /url/i);
  refused({ image: { ...SAMPLE_ISSUE.image, file: "../a.png" } }, /file/);
  refused({ image: { ...SAMPLE_ISSUE.image, file: "a.webp" } }, /file/);
  refused({ send_at: "25:00" }, /send_at/);
  refused({ date: "2026-02-30" }, /date/);
  refused({ audience: ["everyone"] }, /audience/);
});

test("replies go to the founder, and one click unsubscribes", () => {
  const sent = mail();
  assert.equal(sent.reply_to, "skylar@corpora.inc");
  assert.equal(sent.to, "reader@example.com");
  const optout =
    "https://amp.corpora.inc/api/v1/parent-followup/unsubscribe/TOKEN";
  assert.deepEqual(sent.headers, {
    "List-Unsubscribe": `<${optout}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  });
  for (const part of [sent.html, sent.text]) {
    assert.ok(part.includes(optout));
    assert.ok(part.includes("123 Main St"), "the postal address");
  }
});

test("our links name the issue, and nobody else's link is changed", () => {
  const { text } = mail({ fundsProgram: "az-esa" });
  const urls = text.match(/https:\/\/\S+/g)!;
  const ours = urls.filter(
    (url) => /corpora\.inc\//.test(url) && !url.includes("/unsubscribe/"),
  );
  assert.ok(ours.length >= 5);
  for (const url of ours)
    assert.match(
      url,
      /utm_source=email&utm_medium=weekly&utm_campaign=weekly-2026-01-06$/,
    );
  for (const url of urls.filter((url) => !ours.includes(url)))
    assert.doesNotMatch(url, /utm_/);
  // The issue, never the reader.
  assert.doesNotMatch(text.replaceAll("/unsubscribe/TOKEN", ""), /TOKEN/);
});

test("a reader's copy: greeting, own count, funds program", () => {
  assert.match(mail().text, /^Hi,\n/);
  assert.match(mail({ firstName: "Jordan" }).text, /^Hi Jordan,\n/);
  assert.match(mail().text, /Start a problem:\nhttps/);
  assert.doesNotMatch(mail().text, /You have answered/);
  assert.match(
    mail({ answered: true, answers: 1 }).text,
    /You have answered 1 problem so far\. [^]*Pick up where you left off/,
  );
  assert.match(
    mail({ answered: true, answers: 41 }).text,
    /You have answered 41 problems so far\./,
  );
  // The number withheld: the button still knows there is something to go on
  // with, and no number is written.
  const withheld = mail({ answered: true, answers: null }).text;
  assert.match(withheld, /Pick up where you left off/);
  assert.doesNotMatch(withheld, /You have answered|null/);
  assert.doesNotMatch(mail().text, /approved vendor/);
  for (const { id, name } of Object.values(fundedPrograms)) {
    const { text } = mail({ fundsProgram: id });
    assert.ok(text.includes(`Using your ${name}?`), id);
    assert.match(text, /approved vendor/);
  }
  assert.doesNotMatch(mail({ fundsProgram: "other" }).text, /approved vendor/);
});

test("the weekly is off unless the stages name it, and changes no other stage", () => {
  const env = (stages?: string) => ({ AMP_PARENT_FOLLOWUP_STAGES: stages });
  assert.equal(weeklySwitchedOn(env()), false);
  assert.equal(weeklySwitchedOn(env("welcome,nudge,first_result")), false);
  assert.equal(weeklySwitchedOn(env("welcome, weekly")), true);
  const live = "welcome,nudge,first_result,progress";
  assert.deepEqual(
    followupStages(env(`${live},weekly`)),
    followupStages(env(live)),
  );
  // On its own it still cannot take a live stage away.
  assert.throws(() => followupStages(env("weekly")));
});

test("the provider's answers: a quota, a rate limit, a free plan's count", async (t) => {
  const answers: Response[] = [];
  t.mock.method(globalThis, "fetch", async () => answers.shift()!);
  const send = resendTransport(config);
  const ask = (body: object, init: ResponseInit) => {
    answers.push(new Response(JSON.stringify(body), init));
    return send(mail(), "key");
  };
  assert.deepEqual(
    await ask({ name: "rate_limit_exceeded" }, { status: 429 }),
    { limited: "rate" },
  );
  for (const name of ["daily_quota_exceeded", "monthly_quota_exceeded"])
    assert.deepEqual(await ask({ name }, { status: 429 }), {
      limited: "quota",
    });
  assert.deepEqual(await ask({ id: "re_1" }, { status: 200 }), {
    accepted: "re_1",
  });
  assert.deepEqual(
    await ask(
      { id: "re_2" },
      { status: 200, headers: { "x-resend-daily-quota": "71" } },
    ),
    { accepted: "re_2", dailyUsed: 71 },
  );
});
