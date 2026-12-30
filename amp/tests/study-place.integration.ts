/** The place rule over a real database (docs/research-join.md, "Keeping a
 * place"): off until switched on; who is told and when; the first members'
 * 30 days; practice after a notice; who is left alone; an account with no
 * confirmed address; an account that stopped the optional mail; a notice
 * held back by other mail; the lapse and what it leaves; taking a place
 * back, through the cap; an educator's class; and the counts report. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import Fastify from "fastify";
import type { Pool } from "pg";
import { STUDY_ACCESS_ENDS } from "../src/access-grants/contracts.js";
import { runPipelineCommand } from "../src/acquisition/pipeline.js";
import { deleteAccount } from "../src/account/delete-account.js";
import { FamilyRepository } from "../src/family/repository.js";
import { STUDY_PLACE_TEMPLATES } from "../src/parent-followup/contracts.js";
import type { FollowupMail } from "../src/parent-followup/mail.js";
import { unsubscribe } from "../src/parent-followup/repository.js";
import {
  runStudyPlaces,
  type PlaceOptions,
} from "../src/parent-followup/study-place/run.js";
import type { Transport } from "../src/parent-followup/worker.js";
import { joinStudy, stopSharing, studyState } from "../src/research/join.js";
import { registerResearchJoinRoutes } from "../src/research/join-routes.js";
import {
  FIRST_CONSENT_VERSION,
  PLACE_NOTICE_TRIES,
  STUDY_PLACES,
  researchConsent,
  restoreAnswerSchema,
  studyStateSchema,
  type JoinApplication,
} from "../src/research/join-terms.js";
import { restorePlace } from "../src/research/place.js";
import { dayIn, placeReport, readPlaces } from "../src/research/place-rule.js";
import { holdsPlace } from "../src/research/places.js";
import { AGREEMENT_VERSION } from "../src/schools/agreement.js";
import {
  STUDY_CLASS_GRACE_DAYS,
  schoolPilotAccess,
} from "../src/schools/pilot-access.js";
import {
  GRACE_DAYS,
  PILOT_DAYS,
  classPilotState,
  startSchoolClass,
} from "../src/schools/pilots.js";
import { SchoolRepository } from "../src/schools/repository.js";
import {
  answer,
  approveAll,
  config,
  learner,
  options,
  signup,
  withSchema,
} from "./helpers/automatic-mail.js";

const STUDY = "rr3";
const DAY = 86_400_000;
const parent: JoinApplication = {
  role: "parent",
  learners: 1,
  bands: ["3-5"],
  setting: "home",
  place: "GA",
  tests: [],
};
const agree = { version: researchConsent.version, agreed: true as const };
const account = (id: string) => `amp|${id}`;

/** A family account through the pitch, in the study since `days` ago, on
 * the words named. */
async function member(
  pool: Pool,
  id: string,
  days: number,
  version: string = researchConsent.version,
) {
  await signup(pool, id);
  const joined = await joinStudy(
    new FamilyRepository(pool, false),
    account(id),
    {
      application: parent,
      consent: agree,
    },
  );
  assert.equal(joined.full, false);
  await pool.query(
    "UPDATE amp_research_consents SET consented_at=now()-make_interval(days=>$2::int),version=$3 WHERE account_id=$1",
    [account(id), days, version],
  );
  await pool.query(
    "UPDATE amp_access_gifts SET activated_at=now()-make_interval(days=>$2::int) WHERE account_id=$1",
    [account(id), days],
  );
}

/** As if `days` had passed: everything that happened moves back. */
async function pass(pool: Pool, days: number) {
  const by = [`${days} days`];
  for (const statement of [
    "UPDATE amp_research_consents SET consented_at=consented_at-$1::interval",
    "UPDATE amp_access_gifts SET activated_at=activated_at-$1::interval WHERE source='research' AND ends_at>now()+interval '1 day'",
    "UPDATE amp_attempts SET created_at=created_at-$1::interval",
    `UPDATE amp_study_place_notices SET created_at=created_at-$1::interval,quiet_since=quiet_since-$1::interval,
       noticed_at=noticed_at-$1::interval,reminded_at=reminded_at-$1::interval,lapsed_at=lapsed_at-$1::interval,
       restored_at=restored_at-$1::interval,closed_at=closed_at-$1::interval`,
    `UPDATE amp_parent_followup_outbox SET accepted_at=accepted_at-$1::interval,available_at=available_at-$1::interval,
       send_by=send_by-$1::interval,first_dispatch_at=first_dispatch_at-$1::interval,moment_at=moment_at-$1::interval`,
    "UPDATE amp_acquisition_messages SET sent_at=sent_at-$1::interval,claimed_at=claimed_at-$1::interval",
  ])
    await pool.query(statement, by);
}

/** One run of the rule: every holder read, no pause, and what it sent. */
async function run(
  pool: Pool,
  over: Partial<PlaceOptions> = {},
  answers: Transport = async () => ({ accepted: `re_${randomUUID()}` }),
) {
  const mail: FollowupMail[] = [];
  const logged: string[] = [];
  const result = await runStudyPlaces(
    pool,
    config,
    async (sent, key) => {
      mail.push(sent);
      return answers(sent, key);
    },
    {
      on: true,
      slice: null,
      spacingMs: 0,
      log: (line) => logged.push(line),
      ...over,
    },
  );
  return { ...result, mail, logged };
}
const subjects = (mail: FollowupMail[]) => mail.map(({ subject }) => subject);

const notices = async (pool: Pool, id: string) =>
  (
    await pool.query<{
      id: string;
      channel: string;
      notice_days: number;
      noticed: boolean;
      reminded: boolean;
      lapsed: boolean;
      closed_reason: string | null;
    }>(
      `SELECT id,channel,notice_days,noticed_at IS NOT NULL AS noticed,reminded_at IS NOT NULL AS reminded,
         lapsed_at IS NOT NULL AS lapsed,closed_reason
       FROM amp_study_place_notices WHERE account_id=$1 ORDER BY created_at,id`,
      [account(id)],
    )
  ).rows;
const stages = async (pool: Pool, id: string) =>
  (
    await pool.query<{ kind: string; state: string }>(
      `SELECT split_part(stage,'-',3) AS kind,COALESCE(stopped_reason,CASE WHEN accepted_at IS NOT NULL THEN 'sent' ELSE 'queued' END) AS state
       FROM amp_parent_followup_outbox WHERE user_id=$1 AND stage LIKE 'study-place-%' ORDER BY moment_at,id`,
      [id],
    )
  ).rows.map(({ kind, state }) => `${kind}:${state}`);
const holds = (pool: Pool, id: string) => holdsPlace(pool, account(id), STUDY);
const sharing = async (pool: Pool, id: string) =>
  (await studyState(pool, account(id)))?.sharing;

test(
  "off until the stage is named, and until each template is approved: nothing is read, queued, sent or lapsed",
  options,
  () =>
    withSchema(async (pool) => {
      // Quiet far past every limit of the rule.
      await member(pool, "a", 90);
      await member(pool, "b", 90, FIRST_CONSENT_VERSION);
      const untouched = async () => {
        assert.equal(
          (await pool.query("SELECT 1 FROM amp_study_place_notices")).rowCount,
          0,
        );
        assert.equal(
          (
            await pool.query(
              "SELECT 1 FROM amp_parent_followup_outbox WHERE stage LIKE 'study-place-%'",
            )
          ).rowCount,
          0,
        );
        assert.equal(await holds(pool, "a"), true);
        assert.equal(await holds(pool, "b"), true);
      };
      // Templates approved, the stage not named.
      await approveAll(pool);
      const off = await run(pool, { on: false });
      assert.equal(off.state, "off");
      assert.deepEqual(
        [off.read, off.noticed, off.reminded, off.lapsed, off.sent],
        [0, 0, 0, 0, 0],
      );
      assert.equal(off.mail.length, 0);
      await untouched();
      // The stage named, one template without its approval.
      await pool.query(
        "DELETE FROM amp_mail_template_approvals WHERE template_version=$1",
        [STUDY_PLACE_TEMPLATES.lapsed],
      );
      const unapproved = await run(pool);
      assert.equal(unapproved.state, "unapproved");
      assert.equal(unapproved.mail.length, 0);
      await untouched();
      // The report still counts what would happen, and changes nothing.
      const report = await placeReport(pool, STUDY);
      assert.equal(report.holding, 2);
      assert.deepEqual(report.notice, {
        mail: 2,
        app: 0,
        firstWords: 1,
        neverPracticed: 2,
        educators: 0,
      });
      assert.equal(report.templates[STUDY_PLACE_TEMPLATES.lapsed], false);
      assert.equal(report.ready, false);
      await untouched();
    }),
);

test(
  "a quiet account is told, reminded 3 days ahead, then lapses: access ends, the choice and the history stay",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      const child = await learner(pool, "a");
      await answer(pool, child, 3, "20 days");
      // Practicing: left alone.
      await member(pool, "busy", 60);
      await answer(pool, await learner(pool, "busy"), 1, "2 days");

      const first = await run(pool);
      assert.equal(first.state, "on");
      assert.deepEqual([first.read, first.noticed, first.sent], [2, 1, 1]);
      assert.deepEqual(subjects(first.mail), [
        "Keep your place in the AMP study",
      ]);
      const zone = "America/New_York";
      const last = dayIn(new Date(Date.now() - 20 * DAY), zone);
      const until = dayIn(new Date(Date.now() + 14 * DAY), zone);
      const month = (day: string) =>
        new Intl.DateTimeFormat("en-US", {
          month: "long",
          day: "numeric",
          timeZone: "UTC",
        }).format(new Date(`${day}T12:00:00Z`));
      assert.ok(
        first.mail[0]!.text.includes(
          `Nobody on your account has practiced since ${month(last)}.`,
        ),
      );
      assert.ok(
        first.mail[0]!.text.includes(
          `Your place is held until ${month(until)}.`,
        ),
      );
      assert.equal(first.mail[0]!.to, "a@example.com");
      assert.deepEqual(await notices(pool, "a"), [
        {
          id: (await notices(pool, "a"))[0]!.id,
          channel: "mail",
          notice_days: 14,
          noticed: true,
          reminded: false,
          lapsed: false,
          closed_reason: null,
        },
      ]);
      assert.deepEqual(await notices(pool, "busy"), []);
      // The founder's ledger shows the send, under the notice's own key.
      const ledger = (
        await pool.query(
          "SELECT purpose,status,channel,intent_key,approval_reference FROM amp_acquisition_messages WHERE user_id='a'",
        )
      ).rows;
      assert.equal(ledger.length, 1);
      assert.equal(ledger[0].status, "sent");
      assert.match(ledger[0].intent_key, /^study-place-notice-[0-9a-f]{32}$/);
      assert.equal(
        ledger[0].approval_reference,
        "template:study-place-notice-v1",
      );
      // The account's screens say so, with the same day.
      assert.deepEqual((await studyState(pool, account("a")))?.place, {
        held: until,
      });
      assert.equal((await studyState(pool, account("busy")))?.place, undefined);

      // A second run changes nothing.
      const again = await run(pool);
      assert.deepEqual(
        [again.noticed, again.reminded, again.lapsed, again.sent],
        [0, 0, 0, 0],
      );

      // Ten days on: held, no reminder yet.
      await pass(pool, 10);
      await answer(pool, await learner(pool, "busy"), 1);
      const held = await run(pool);
      assert.deepEqual([held.reminded, held.lapsed, held.sent], [0, 0, 0]);
      // Twelve days on: inside the last three days.
      await pass(pool, 2);
      const reminded = await run(pool);
      assert.deepEqual([reminded.reminded, reminded.sent], [1, 1]);
      assert.match(
        reminded.mail[0]!.subject,
        /^Your study place is held until \w+ \d+$/,
      );
      // The same day the notice named: 14 days from it, 2 from now.
      assert.equal(
        reminded.mail[0]!.subject,
        `Your study place is held until ${month(dayIn(new Date(Date.now() + 2 * DAY), zone))}`,
      );
      assert.equal((await run(pool)).reminded, 0);
      assert.equal(await holds(pool, "a"), true);

      // The day after the day the mail named: lapsed.
      await pass(pool, 3);
      await answer(pool, await learner(pool, "busy"), 1);
      const before = (
        await pool.query(
          "SELECT count(*)::int AS n FROM amp_attempts WHERE learner_id=$1",
          [child],
        )
      ).rows[0].n;
      const lapsed = await run(pool);
      assert.deepEqual([lapsed.lapsed, lapsed.sent], [1, 1]);
      assert.deepEqual(subjects(lapsed.mail), ["Your study place has lapsed"]);
      // Free study access ends (minutes later, as when sharing stops); the
      // place is free for another.
      const gift = (
        await pool.query(
          "SELECT ends_at,revoked_at FROM amp_access_gifts WHERE account_id=$1 AND source='research'",
          [account("a")],
        )
      ).rows[0];
      assert.ok(gift.ends_at.getTime() < Date.now() + 11 * 60_000);
      assert.equal(gift.revoked_at, null);
      // In those minutes, when the lapse note's link is opened: the screens
      // say lapsed already, and neither the job nor the report counts the
      // place as one to lapse again.
      const minutes = await studyState(pool, account("a"));
      assert.ok(minutes?.place && "lapsed" in minutes.place);
      assert.equal((await run(pool)).lapsed, 0);
      // The place is still taken for those minutes, and no longer read.
      const counted = await placeReport(pool, STUDY);
      assert.deepEqual(
        [
          counted.lapse,
          counted.lapsed,
          counted.taken,
          counted.holding,
          counted.accountedFor,
        ],
        [0, 1, 2, 1, true],
      );
      await pool.query(
        "UPDATE amp_access_gifts SET ends_at=now()-interval '1 second',activated_at=now()-interval '90 days' WHERE account_id=$1 AND source='research'",
        [account("a")],
      );
      assert.equal(await holds(pool, "a"), false);
      // The choice to share is in force, the learners are still in the
      // study, and nothing of the history is gone.
      assert.equal(await sharing(pool, "a"), true);
      assert.equal(
        (
          await pool.query(
            "SELECT 1 FROM amp_research_consents WHERE account_id=$1 AND withdrawn_at IS NULL",
            [account("a")],
          )
        ).rowCount,
        1,
      );
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM amp_attempts WHERE learner_id=$1",
            [child],
          )
        ).rows[0].n,
        before,
      );
      assert.equal(
        (
          await pool.query(
            "SELECT 1 FROM amp_research_participants WHERE learner_id=$1 AND study=$2 AND withdrawn_at IS NULL",
            [child, STUDY],
          )
        ).rowCount,
        1,
      );
      assert.deepEqual(await stages(pool, "a"), [
        "notice:sent",
        "reminder:sent",
        "lapsed:sent",
      ]);
      const state = await studyState(pool, account("a"));
      assert.equal(state?.access, false);
      assert.ok(state?.place && "lapsed" in state.place);
      // The account that kept practicing was never told.
      assert.deepEqual(await notices(pool, "busy"), []);
      assert.equal(await holds(pool, "busy"), true);
      // And later runs do nothing more about the lapsed one.
      const after = await run(pool);
      assert.deepEqual([after.lapsed, after.noticed, after.sent], [0, 0, 0]);
    }),
);

test(
  "a member from the first words gets the sentence and 30 days from the notice; one from the current words 14",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "first", 60, FIRST_CONSENT_VERSION);
      await member(pool, "now", 60);
      const told = await run(pool);
      assert.equal(told.noticed, 2);
      const to = (address: string) =>
        told.mail.find((mail) => mail.to === address)!;
      assert.ok(
        to("first@example.com").text.includes(
          "This is new since you joined, so your 30 days start today.",
        ),
      );
      assert.ok(!to("now@example.com").text.includes("start today"));
      assert.ok(
        to("now@example.com").text.includes(
          "Nobody on your account has practiced yet.",
        ),
      );
      assert.equal((await notices(pool, "first"))[0]!.notice_days, 30);
      assert.equal((await notices(pool, "now"))[0]!.notice_days, 14);
      // Sixteen days on: the current words' member has lapsed, the first
      // words' member has not.
      await pass(pool, 16);
      const later = await run(pool);
      assert.equal(later.lapsed, 1);
      assert.equal((await notices(pool, "now"))[0]!.lapsed, true);
      assert.equal((await notices(pool, "first"))[0]!.lapsed, false);
      assert.equal(await holds(pool, "first"), true);
      // Thirty-two days from its notice: lapsed too.
      await pass(pool, 16);
      const last = await run(pool);
      assert.equal(last.lapsed, 1);
      assert.equal((await notices(pool, "first"))[0]!.lapsed, true);
    }),
);

test(
  "practice after a notice keeps the place; a later quiet period gets a notice and a mail of its own",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      const child = await learner(pool, "a");
      assert.equal((await run(pool)).noticed, 1);
      // One answered problem, five days after the notice.
      await pass(pool, 5);
      await answer(pool, child, 1);
      const practiced = await run(pool);
      assert.equal(practiced.closed, 1);
      assert.equal((await notices(pool, "a"))[0]!.closed_reason, "practiced");
      assert.equal((await studyState(pool, account("a")))?.place, undefined);
      // Long after the first notice's days: not lapsed, not told again yet.
      await pass(pool, 15);
      const quiet = await run(pool);
      assert.deepEqual([quiet.lapsed, quiet.noticed], [0, 0]);
      assert.equal(await holds(pool, "a"), true);
      // Sixteen days after that answer: a new notice, a new mail.
      await pass(pool, 2);
      const second = await run(pool);
      assert.deepEqual([second.noticed, second.sent], [1, 1]);
      const rows = await notices(pool, "a");
      assert.equal(rows.length, 2);
      assert.notEqual(rows[0]!.id, rows[1]!.id);
      assert.equal(rows[1]!.closed_reason, null);
      assert.deepEqual(await stages(pool, "a"), ["notice:sent", "notice:sent"]);
      // And it lapses on the second notice's days, not the first's.
      await pass(pool, 13);
      assert.equal((await run(pool)).lapsed, 0);
      await pass(pool, 2);
      assert.equal((await run(pool)).lapsed, 1);
    }),
);

test(
  "accounts the rule leaves alone are never told and never lapse; the report counts each reason",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      // Bought, or was given, other access.
      await member(pool, "paid", 90);
      await pool.query(
        `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,campaign,covers,account_id,activated_at,ends_at)
         VALUES(gen_random_uuid(),'paid@example.com',12,'manual','test:paid','test','family',$1,now()-interval '10 days',now()+interval '300 days')`,
        [account("paid")],
      );
      // The company's own.
      await member(pool, "ours", 90);
      await runPipelineCommand(pool, {
        action: "classify-account",
        email: "ours@example.com",
        eventKey: "test-ours",
        category: "internal",
        note: "test",
      });
      // Mail must not reach it.
      await member(pool, "stopped", 90);
      await pool.query(
        "UPDATE amp_acquisition_contacts SET suppressed_at=now(),suppression_reason='test' WHERE user_id='stopped'",
      );
      // Its address changed since it signed up.
      await member(pool, "moved", 90);
      await pool.query(
        "UPDATE amp_auth_users SET email='elsewhere@example.com' WHERE id='moved'",
      );
      // Stopped sharing: not a holder at all.
      await member(pool, "left", 90);
      await stopSharing(new FamilyRepository(pool, false), account("left"));

      const report = await placeReport(pool, STUDY);
      assert.equal(report.holding, 4);
      assert.deepEqual(report.skipped, {
        "not-study-only": 1,
        internal: 1,
        suppressed: 1,
        "email-changed": 1,
      });
      assert.deepEqual(report.notice, {
        mail: 0,
        app: 0,
        firstWords: 0,
        neverPracticed: 0,
        educators: 0,
      });
      for (let round = 0; round < 3; round++) {
        const result = await run(pool);
        assert.deepEqual(
          [result.noticed, result.reminded, result.lapsed, result.sent],
          [0, 0, 0, 0],
        );
        await pass(pool, 30);
      }
      for (const id of ["paid", "ours", "stopped", "moved"]) {
        assert.deepEqual(await notices(pool, id), [], id);
        assert.equal(await holds(pool, id), true, id);
      }
    }),
);

test(
  "an account that buys a plan after its notice is not lapsed: the notice closes",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      assert.equal((await run(pool)).noticed, 1);
      await pool.query(
        `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,campaign,covers,account_id,activated_at,ends_at)
         VALUES(gen_random_uuid(),'a@example.com',12,'manual','test:a','test','family',$1,now(),now()+interval '300 days')`,
        [account("a")],
      );
      await pass(pool, 40);
      const result = await run(pool);
      assert.deepEqual([result.lapsed, result.closed], [0, 1]);
      assert.equal((await notices(pool, "a"))[0]!.closed_reason, "exempt");
      assert.equal(await holds(pool, "a"), true);
    }),
);

test(
  "an account with no confirmed address gets no mail: told in the app, it lapses 44 days after its last activity",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 20);
      await pool.query(
        `UPDATE amp_auth_users SET "emailVerified"=false WHERE id='a'`,
      );
      const told = await run(pool);
      assert.deepEqual([told.noticed, told.sent], [1, 0]);
      assert.equal(told.mail.length, 0);
      assert.deepEqual(await notices(pool, "a"), [
        {
          id: (await notices(pool, "a"))[0]!.id,
          channel: "app",
          notice_days: 14,
          noticed: true,
          reminded: false,
          lapsed: false,
          closed_reason: null,
        },
      ]);
      assert.deepEqual(await stages(pool, "a"), []);
      // Its screens carry the notice: held through day 44.
      const until = dayIn(new Date(Date.now() + 24 * DAY), null);
      assert.deepEqual((await studyState(pool, account("a")))?.place, {
        held: until,
      });
      // Day 40 of quiet: past 30, and past the notice's 14 days; not lapsed.
      await pass(pool, 20);
      const waiting = await run(pool);
      assert.deepEqual([waiting.lapsed, waiting.reminded], [0, 0]);
      // Day 46: lapsed, and still no mail.
      await pass(pool, 6);
      const lapsed = await run(pool);
      assert.deepEqual([lapsed.lapsed, lapsed.sent], [1, 0]);
      assert.deepEqual(await stages(pool, "a"), []);
      assert.equal(await sharing(pool, "a"), true);
    }),
);

test(
  "an account that stopped the optional mail still gets the notice and the lapse note, without a way to stop them, and no reminder",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      await member(pool, "b", 60);
      const token = async (id: string) =>
        (
          await pool.query<{ unsubscribe_token: string }>(
            "SELECT unsubscribe_token FROM amp_parent_followups WHERE user_id=$1",
            [id],
          )
        ).rows[0]!.unsubscribe_token;
      await unsubscribe(pool, await token("a"));
      // Queued, not yet sent, when the other account stops the optional
      // mail: the notice still goes.
      const queued = await run(pool, { mails: 0 });
      assert.deepEqual([queued.noticed, queued.sent], [2, 0]);
      await unsubscribe(pool, await token("b"));
      assert.deepEqual(await stages(pool, "b"), ["notice:queued"]);
      const told = await run(pool);
      assert.equal(told.sent, 2);
      for (const mail of told.mail) {
        assert.equal(mail.subject, "Keep your place in the AMP study");
        assert.deepEqual(mail.headers, {});
        assert.doesNotMatch(mail.text, /Stop these emails|unsubscribe/i);
        assert.ok(mail.text.includes("Corpora Inc\n"));
        assert.ok(
          mail.text.includes(
            "You get this email because your account is in the AMP study.",
          ),
        );
      }
      // The last three days: no reminder is queued for either.
      await pass(pool, 12);
      const quiet = await run(pool);
      assert.deepEqual([quiet.reminded, quiet.sent], [0, 0]);
      // Then the lapse, and its note.
      await pass(pool, 3);
      const lapsed = await run(pool);
      assert.deepEqual([lapsed.lapsed, lapsed.sent], [2, 2]);
      assert.deepEqual(subjects(lapsed.mail), [
        "Your study place has lapsed",
        "Your study place has lapsed",
      ]);
      assert.deepEqual(await stages(pool, "a"), ["notice:sent", "lapsed:sent"]);
      // Stopping the optional mail after a reminder was queued stops it.
      await member(pool, "c", 60);
      assert.equal((await run(pool)).noticed, 1);
      await pass(pool, 12);
      assert.equal((await run(pool, { mails: 0 })).reminded, 1);
      await unsubscribe(pool, await token("c"));
      assert.deepEqual(await stages(pool, "c"), [
        "notice:sent",
        "reminder:unsubscribed",
      ]);
    }),
);

test(
  "a notice held back by other mail waits and goes later, and the account's time runs from when it went",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      // Five messages from us in the last 14 days, one of them by hand
      // yesterday.
      for (let n = 0; n < 5; n++)
        await pool.query(
          `INSERT INTO amp_acquisition_messages(id,user_id,purpose,intent_key,sender,recipient,subject,body,content_hash,draft_id,
             status,approved_at,approval_reference,claimed_at,claim_id,channel,sent_at,provider_message_id,provider_thread_id)
           VALUES(gen_random_uuid(),'a','followup',$1,'founder@example.com','a@example.com','Hello','By hand',$2,$1,
             'sent',now(),'test',now(),gen_random_uuid(),'gmail',now()-make_interval(days=>$3::int),$1,$1)`,
          [`hand-${n}`, "0".repeat(64), n + 1],
        );
      const held = await run(pool);
      assert.deepEqual([held.noticed, held.sent], [1, 0]);
      assert.deepEqual(held.deferred, { "mail-cap": 1 });
      assert.deepEqual(await stages(pool, "a"), ["notice:queued"]);
      assert.equal((await notices(pool, "a"))[0]!.noticed, false);
      // Not stopped: the report shows it waiting, and it can't lapse.
      const waiting = await placeReport(pool, STUDY);
      assert.deepEqual(waiting.waiting, { queued: 1 });
      assert.equal(waiting.lapse, 0);
      // Twenty days on, with the mail still unsent: no lapse.
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=now()+interval '30 days' WHERE stage LIKE 'study-place-%'",
      );
      await pass(pool, 20);
      const still = await run(pool);
      assert.deepEqual([still.lapsed, still.sent, still.waiting], [0, 0, 1]);
      assert.equal(await holds(pool, "a"), true);
      // The other mail is old now: the notice goes.
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=now() WHERE stage LIKE 'study-place-%'",
      );
      const sent = await run(pool);
      assert.equal(sent.sent, 1);
      assert.equal((await notices(pool, "a"))[0]!.noticed, true);
      // Its 14 days run from this send: 13 days on, held; 15, lapsed.
      await pass(pool, 13);
      assert.equal((await run(pool)).lapsed, 0);
      await pass(pool, 2);
      assert.equal((await run(pool)).lapsed, 1);
    }),
);

test(
  "a mail the provider did not take leaves the account waiting: no lapse on a notice nobody accepted",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      const refused = await run(pool, {}, async () => ({
        stopped: "invalid-address",
      }));
      assert.deepEqual([refused.noticed, refused.sent], [1, 0]);
      assert.deepEqual(refused.stopped, { "invalid-address": 1 });
      await pass(pool, 60);
      const later = await run(pool);
      assert.deepEqual([later.lapsed, later.sent, later.waiting], [0, 0, 1]);
      assert.equal(await holds(pool, "a"), true);
      assert.deepEqual((await placeReport(pool, STUDY)).waiting, {
        "invalid-address": 1,
      });
    }),
);

/** Lapses account `id`, as the job would after its notice's days. */
async function lapse(pool: Pool, id: string) {
  assert.equal((await run(pool)).noticed, 1);
  await pass(pool, 15);
  assert.equal((await run(pool)).lapsed, 1);
  // Study access ends minutes after a lapse: as if they had passed.
  await pool.query(
    "UPDATE amp_access_gifts SET ends_at=now()-interval '1 second',activated_at=now()-interval '90 days' WHERE account_id=$1 AND source='research'",
    [account(id)],
  );
  assert.equal(await holds(pool, id), false);
}

test(
  "a lapsed place is taken back with one request, through the cap; with every place taken the answer is full and nothing changes",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const families = new FamilyRepository(pool, false);
      await member(pool, "a", 60);
      const child = await learner(pool, "a");
      await lapse(pool, "a");

      // Every place taken by others: full, and still lapsed.
      await pool.query(
        `INSERT INTO amp_research_consents(account_id,study,version,role)
         SELECT 'amp|seed-'||n,$1,$2,'parent' FROM generate_series(1,$3::int) n`,
        [STUDY, researchConsent.version, STUDY_PLACES],
      );
      await pool.query(
        `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,campaign,covers,account_id,activated_at,ends_at)
         SELECT gen_random_uuid(),NULL,NULL,'research',$1||':amp|seed-'||n,$1,'family','amp|seed-'||n,now(),$2
         FROM generate_series(1,$3::int) n`,
        [STUDY, STUDY_ACCESS_ENDS, STUDY_PLACES],
      );
      assert.deepEqual(await restorePlace(families, account("a")), {
        full: true,
        places: STUDY_PLACES,
      });
      assert.equal(await holds(pool, "a"), false);
      assert.equal((await notices(pool, "a"))[0]!.closed_reason, null);
      assert.ok(
        (
          await pool.query(
            "SELECT waiting_since FROM amp_research_applications WHERE account_id=$1",
            [account("a")],
          )
        ).rows[0].waiting_since,
      );
      // Joining again on the study page answers the same.
      assert.deepEqual(
        await joinStudy(families, account("a"), {
          application: parent,
          consent: agree,
        }),
        { full: true, places: STUDY_PLACES },
      );

      // One place opens: taken back, with one request.
      await pool.query(
        "UPDATE amp_research_consents SET withdrawn_at=now() WHERE account_id='amp|seed-1'",
      );
      assert.deepEqual(await restorePlace(families, account("a")), {
        full: false,
      });
      assert.equal(await holds(pool, "a"), true);
      const state = await studyState(pool, account("a"));
      assert.deepEqual(
        [state?.sharing, state?.access, state?.place],
        [true, true, undefined],
      );
      assert.equal((await notices(pool, "a"))[0]!.closed_reason, "restored");
      assert.equal(
        (
          await pool.query(
            "SELECT waiting_since FROM amp_research_applications WHERE account_id=$1",
            [account("a")],
          )
        ).rows[0].waiting_since,
        null,
      );
      // One choice, never agreed again; the learner never left the study.
      assert.equal(
        (
          await pool.query(
            "SELECT 1 FROM amp_research_consents WHERE account_id=$1",
            [account("a")],
          )
        ).rowCount,
        1,
      );
      assert.equal(
        (
          await pool.query(
            "SELECT 1 FROM amp_research_participants WHERE learner_id=$1 AND withdrawn_at IS NULL",
            [child],
          )
        ).rowCount,
        1,
      );
      // Asking again changes nothing.
      assert.deepEqual(await restorePlace(families, account("a")), {
        full: false,
      });
      // The quiet period starts again from the day it was taken back: no
      // notice for 16 days, though nobody has practiced.
      await pool.query(
        "DELETE FROM amp_research_consents WHERE account_id LIKE 'amp|seed-%'",
      );
      const fresh = await run(pool);
      assert.deepEqual([fresh.noticed, fresh.lapsed], [0, 0]);
      await pass(pool, 17);
      assert.equal((await run(pool)).noticed, 1);
      assert.equal((await notices(pool, "a")).length, 2);
    }),
);

test(
  "who can't take a place back: an account that never joined or stopped sharing, and one whose access an operator revoked",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const families = new FamilyRepository(pool, false);
      const refused = (code: string) => (error: unknown) =>
        (error as { code?: string }).code === code;
      await signup(pool, "never");
      await assert.rejects(
        restorePlace(families, account("never")),
        refused("not_in_study"),
      );
      await assert.rejects(
        restorePlace(families, "school:x"),
        refused("join_unavailable"),
      );
      await member(pool, "a", 60);
      await lapse(pool, "a");
      // Stopping sharing after a lapse closes the notice; the way back is
      // the study page.
      await stopSharing(families, account("a"));
      assert.equal((await notices(pool, "a"))[0]!.closed_reason, "left");
      assert.equal((await studyState(pool, account("a")))?.place, undefined);
      await assert.rejects(
        restorePlace(families, account("a")),
        refused("not_in_study"),
      );
      // Joining again there takes a place, with a new choice.
      const joined = await joinStudy(families, account("a"), {
        application: parent,
        consent: agree,
      });
      assert.equal(joined.full, false);
      assert.equal(await holds(pool, "a"), true);
      // Revoked by an operator: a click gives nothing back.
      await member(pool, "b", 60);
      await lapse(pool, "b");
      await pool.query(
        "UPDATE amp_access_gifts SET revoked_at=now() WHERE account_id=$1 AND source='research'",
        [account("b")],
      );
      await assert.rejects(
        restorePlace(families, account("b")),
        refused("join_unavailable"),
      );
      assert.equal((await notices(pool, "b"))[0]!.closed_reason, null);
    }),
);

test(
  "joining again on the study page takes a lapsed place back too",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const families = new FamilyRepository(pool, false);
      await member(pool, "a", 60);
      await lapse(pool, "a");
      const joined = await joinStudy(families, account("a"), {
        application: parent,
        consent: agree,
      });
      assert.equal(joined.full, false);
      if (!joined.full) assert.equal(joined.joined, false);
      assert.equal(await holds(pool, "a"), true);
      assert.equal((await notices(pool, "a"))[0]!.closed_reason, "restored");
      assert.equal((await studyState(pool, account("a")))?.place, undefined);
    }),
);

test(
  "the route: one POST takes a lapsed place back and answers the account's state; full, or not in the study, in words the page reads",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const families = new FamilyRepository(pool, false);
      let signedIn = "";
      const app = Fastify();
      await registerResearchJoinRoutes(app, {
        pool,
        families,
        authenticate: async () => signedIn,
        origin: "https://amp.example",
      });
      try {
        const post = () =>
          app.inject({
            method: "POST",
            url: "/api/v1/research/place/restore",
            payload: {},
          });
        // Never joined: refused, nothing granted.
        await signup(pool, "never");
        signedIn = account("never");
        const stranger = await post();
        assert.equal(stranger.statusCode, 404);
        assert.deepEqual(stranger.json(), { error: "not_in_study" });
        assert.equal(await holds(pool, "never"), false);
        // Lapsed: taken back, and the answer is the state `/me` gives.
        await member(pool, "a", 60);
        await lapse(pool, "a");
        signedIn = account("a");
        const before = (await studyState(pool, signedIn))!;
        assert.ok(before.place && "lapsed" in before.place);
        assert.deepEqual(studyStateSchema.parse(before), before);
        const restored = await post();
        assert.equal(restored.statusCode, 200);
        assert.equal(restored.headers["cache-control"], "no-store");
        const body = restored.json();
        assert.deepEqual(restoreAnswerSchema.parse(body), body);
        assert.deepEqual(
          [body.sharing, body.access, body.place],
          [true, true, undefined],
        );
        assert.equal(await holds(pool, "a"), true);
        // Every place taken: 200 and `full`, as joining answers.
        await member(pool, "b", 60);
        await lapse(pool, "b");
        await pool.query(
          `INSERT INTO amp_research_consents(account_id,study,version,role)
           SELECT 'amp|seed-'||n,$1,$2,'parent' FROM generate_series(1,$3::int) n`,
          [STUDY, researchConsent.version, STUDY_PLACES],
        );
        await pool.query(
          `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,campaign,covers,account_id,activated_at,ends_at)
           SELECT gen_random_uuid(),NULL,NULL,'research',$1||':amp|seed-'||n,$1,'family','amp|seed-'||n,now(),$2
           FROM generate_series(1,$3::int) n`,
          [STUDY, STUDY_ACCESS_ENDS, STUDY_PLACES],
        );
        signedIn = account("b");
        const full = await post();
        assert.equal(full.statusCode, 200);
        assert.deepEqual(full.json(), {
          study: STUDY,
          full: true,
          places: STUDY_PLACES,
        });
        assert.deepEqual(restoreAnswerSchema.parse(full.json()), full.json());
        assert.equal(await holds(pool, "b"), false);
      } finally {
        await app.close();
      }
    }),
);

const classInput = () => ({
  requestId: randomUUID(),
  schoolName: "Fixture School",
  className: "Math",
  timezone: "America/Chicago",
  signerName: "Fixture Teacher",
  agreementVersion: AGREEMENT_VERSION,
  authorized: true as const,
});

test(
  "an educator's class keeps the place: a student's answer counts, and the notice speaks of the class",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const schools = new SchoolRepository(pool);
      const classroom = async (id: string) => {
        await member(pool, id, 60);
        const created = await startSchoolClass(
          schools,
          account(id),
          classInput(),
        );
        const student = await schools.provisionStudent(created.orgId, {
          givenName: "Ada",
          classId: created.classId,
        });
        return { ...created, student };
      };
      // The educator never practices; a student answered three days ago.
      const busy = await classroom("busy");
      await answer(pool, busy.student.learnerId, 1, "3 days");
      // A class nobody has practiced in.
      const quiet = await classroom("quiet");
      // The classes the rule reads are the ones study access holds open.
      for (const { classId } of [busy, quiet])
        assert.equal(
          (
            await pool.query(
              "SELECT amp_class_study_end($1) IS NOT NULL AS held",
              [classId],
            )
          ).rows[0].held,
          true,
        );
      const told = await run(pool);
      assert.deepEqual([told.noticed, told.sent], [1, 1]);
      assert.equal(told.mail[0]!.to, "quiet@example.com");
      assert.ok(
        told.mail[0]!.text.includes("Nobody in your class has practiced yet."),
      );
      assert.deepEqual(await notices(pool, "busy"), []);
      // A student's answer after the notice keeps the place.
      await pass(pool, 5);
      await answer(pool, busy.student.learnerId, 1);
      await answer(pool, quiet.student.learnerId, 1);
      assert.equal((await run(pool)).closed, 1);
      assert.equal(
        (await notices(pool, "quiet"))[0]!.closed_reason,
        "practiced",
      );
      // A school with other teachers is not the educator's class: its
      // students' answers don't count for the place.
      await pool.query("UPDATE amp_orgs SET solo=false WHERE id=$1", [
        busy.orgId,
      ]);
      await pass(pool, 17);
      await answer(pool, busy.student.learnerId, 1);
      const later = await run(pool);
      assert.equal(later.noticed, 2);
    }),
);

test(
  "a lapse ends the hold on the educator's class: the class has 14 more days, and taking the place back holds it again",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const schools = new SchoolRepository(pool);
      const families = new FamilyRepository(pool, false);
      await member(pool, "t", 60);
      const created = await startSchoolClass(
        schools,
        account("t"),
        classInput(),
      );
      const student = await schools.provisionStudent(created.orgId, {
        givenName: "Ada",
        classId: created.classId,
      });
      // The pilot's own days are long over: only the study holds the class.
      await pool.query(
        `UPDATE amp_teacher_pilots SET started_at=now()-interval '80 days',
           ends_at=now()-make_interval(days=>80-$2::int),grace_ends_at=now()-make_interval(days=>80-$3::int) WHERE account_id=$1`,
        [account("t"), PILOT_DAYS, PILOT_DAYS + GRACE_DAYS],
      );
      assert.equal(
        (await classPilotState(pool, created.classId, account("t"))).study,
        true,
      );
      await lapse(pool, "t");
      const access = await schoolPilotAccess(pool, student.learnerId);
      assert.equal(access.active, true);
      assert.ok(
        Math.abs(
          access.until!.getTime() - (Date.now() + STUDY_CLASS_GRACE_DAYS * DAY),
        ) < 60_000,
      );
      const state = await classPilotState(pool, created.classId, account("t"));
      assert.equal(state.study, false);
      assert.equal(state.status, "grace");
      // Fifteen days on: the class's practice has paused.
      await pool.query(
        "UPDATE amp_access_gifts SET ends_at=now()-interval '15 days',activated_at=now()-interval '90 days' WHERE account_id=$1 AND source='research'",
        [account("t")],
      );
      assert.equal(
        (await schoolPilotAccess(pool, student.learnerId)).active,
        false,
      );
      // Taken back: held again, with no date.
      assert.deepEqual(await restorePlace(families, account("t")), {
        full: false,
      });
      assert.equal(
        (await schoolPilotAccess(pool, student.learnerId)).active,
        true,
      );
      assert.equal(
        (await classPilotState(pool, created.classId, account("t"))).study,
        true,
      );
    }),
);

test(
  "a run acts on no more than its limit, sends no more than its mails, and reads one slice of the holders",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      for (const id of ["a", "b", "c", "d", "e"]) await member(pool, id, 60);
      const bounded = await run(pool, { actions: 2, mails: 1 });
      assert.deepEqual(
        [bounded.read, bounded.noticed, bounded.over, bounded.sent],
        [5, 2, 3, 1],
      );
      const rest = await run(pool);
      assert.deepEqual([rest.noticed, rest.over, rest.sent], [3, 0, 4]);
      // The four slices together are every holder, each once.
      let read = 0;
      for (let slice = 0; slice < 4; slice++)
        read += (await run(pool, { slice })).read;
      assert.equal(read, 5);
    }),
);

test(
  "the report counts what the job would do today, reads only, and names no account",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "active", 60);
      await answer(pool, await learner(pool, "active"), 1, "1 day");
      await member(pool, "quiet", 60);
      await member(pool, "first", 60, FIRST_CONSENT_VERSION);
      await answer(pool, await learner(pool, "first"), 1, "40 days");
      await member(pool, "unwritten", 60);
      await pool.query(
        `UPDATE amp_auth_users SET "emailVerified"=false WHERE id='unwritten'`,
      );
      const snapshot = async () =>
        (
          await pool.query(
            `SELECT (SELECT count(*) FROM amp_study_place_notices)::int AS notices,
               (SELECT count(*) FROM amp_parent_followup_outbox)::int AS outbox,
               (SELECT count(*) FROM amp_acquisition_messages)::int AS ledger`,
          )
        ).rows[0];
      const before = await snapshot();
      const report = await placeReport(pool, STUDY);
      assert.deepEqual(await snapshot(), before);
      // Told today, each place is held 14 days (30 for the first words'
      // member), and every one is past 30 quiet days already.
      const days = Object.entries(report.lastDay);
      assert.deepEqual(
        days.map(([, n]) => n),
        [2, 1],
      );
      const inDays = (n: number) =>
        dayIn(new Date(Date.parse(report.asOf!) + n * DAY), null);
      assert.deepEqual(
        days.map(([day]) => day),
        [inDays(14), inDays(30)],
      );
      assert.deepEqual(
        { ...report, asOf: null, lastDay: null },
        {
          study: STUDY,
          asOf: null,
          places: STUDY_PLACES,
          templates: {
            "study-place-notice-v1": true,
            "study-place-reminder-v1": true,
            "study-place-lapsed-v1": true,
          },
          ready: true,
          taken: 4,
          holding: 4,
          active: 1,
          notice: {
            mail: 2,
            app: 1,
            firstWords: 1,
            neverPracticed: 2,
            educators: 0,
          },
          reminder: 0,
          lapse: 0,
          held: 0,
          waiting: {},
          toTellAgain: 0,
          practicedSinceNotice: 0,
          skipped: {},
          lastDay: null,
          lapsed: 0,
          accountedFor: true,
        },
      );
      assert.doesNotMatch(
        JSON.stringify(report),
        /example\.com|amp\||quiet|unwritten/,
      );
      // After the job has told them, and their days have passed.
      assert.equal((await run(pool)).noticed, 3);
      await pass(pool, 12);
      const lastDays = await placeReport(pool, STUDY);
      assert.deepEqual(
        [lastDays.reminder, lastDays.held, lastDays.lapse],
        [1, 2, 0],
      );
      await pass(pool, 3);
      const due = await placeReport(pool, STUDY);
      // The current words' member is due; the first words' member has 30
      // days; the unwritten account has until day 44 of quiet (it is at 75).
      assert.deepEqual([due.lapse, due.held], [2, 1]);
      assert.equal(due.accountedFor, true);
      // The same three places, on the days their notices named; and the
      // account that practiced 16 days ago, which would be told today.
      assert.deepEqual(Object.values(due.lastDay), [2, 1, 1]);
      assert.deepEqual([due.notice.mail, due.active], [1, 0]);
      assert.equal((await run(pool)).lapsed, 2);
      assert.equal((await placeReport(pool, STUDY)).lapsed, 2);
    }),
);

test(
  "a notice the provider accepted and then failed to send does not count: no lapse",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      const first = await run(pool);
      assert.deepEqual([first.noticed, first.sent], [1, 1]);
      // Read back later (readback.ts): it never left the provider.
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET delivery_status='failed',delivery_status_at=now() WHERE user_id='a'",
      );
      await pass(pool, 60);
      const later = await run(pool);
      assert.deepEqual([later.lapsed, later.waiting], [0, 1]);
      assert.equal(await holds(pool, "a"), true);
      const report = await placeReport(pool, STUDY);
      assert.deepEqual(report.waiting, { "delivery-failed": 1 });
      assert.deepEqual([report.lapse, report.accountedFor], [0, true]);
      assert.equal(
        await studyState(pool, account("a")).then((s) => s?.place),
        undefined,
      );
    }),
);

test(
  "a notice whose mail could not be sent is made again, three times at most; the account never lapses on it",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      // The provider gives no answer, for a day: the mail's time runs out.
      const silent = async () => null;
      for (let attempt = 1; attempt <= PLACE_NOTICE_TRIES; attempt++) {
        const told = await run(pool, {}, silent);
        assert.deepEqual(
          [told.noticed, told.unclear],
          [1, 1],
          `try ${attempt}`,
        );
        await pass(pool, 1);
        assert.deepEqual((await run(pool, {}, silent)).stopped, {
          "retry-window-ended": 1,
        });
        // Not waiting for good: the notice closes, and the next run tells
        // the account again.
        assert.equal((await placeReport(pool, STUDY)).toTellAgain, 1);
        const closed = await run(pool, { mails: 0 }, silent);
        assert.deepEqual([closed.closed, closed.lapsed], [1, 0]);
      }
      assert.deepEqual(
        (await notices(pool, "a")).map((notice) => notice.closed_reason),
        ["unsent", "unsent", "unsent"],
      );
      // Three times, then it waits: never told again that month, never
      // lapsed.
      await pass(pool, 20);
      const after = await run(pool);
      assert.deepEqual([after.noticed, after.lapsed, after.waiting], [0, 0, 1]);
      const report = await placeReport(pool, STUDY);
      assert.deepEqual(report.waiting, { unsent: 1 });
      assert.equal(report.accountedFor, true);
      assert.equal(await holds(pool, "a"), true);
      // A month on, with the provider answering: told, and its days start.
      await pass(pool, 31);
      const again = await run(pool);
      assert.deepEqual([again.noticed, again.sent, again.lapsed], [1, 1, 0]);
    }),
);

test(
  "switched off, a send left without an answer gives up its claim, so other mail to the person does not wait on it",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      assert.equal((await run(pool, {}, async () => null)).unclear, 1);
      const claim = async () =>
        (
          await pool.query<{ status: string }>(
            "SELECT status FROM amp_acquisition_messages WHERE user_id='a' AND intent_key LIKE 'study-place-%'",
          )
        ).rows.map((row) => row.status);
      assert.deepEqual(await claim(), ["sending"]);
      const off = await run(pool, { on: false });
      assert.equal(off.state, "off");
      assert.deepEqual(await claim(), ["cancelled"]);
      // The mail itself stays queued, and goes when the rule is on again.
      assert.deepEqual(await stages(pool, "a"), ["notice:queued"]);
      await pass(pool, 0.1);
      const on = await run(pool);
      assert.deepEqual([on.sent, on.noticed], [1, 0]);
      assert.deepEqual(await claim(), ["sent"]);
    }),
);

test(
  "a notice keeps the zone its days were named in, whatever the account's becomes",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      // An educator whose school is on Central time.
      await member(pool, "a", 60);
      const created = await startSchoolClass(
        new SchoolRepository(pool),
        account("a"),
        classInput(),
      );
      const zone = async () =>
        (await readPlaces(pool, STUDY, { accountId: account("a") }))[0]!.zone;
      assert.equal(await zone(), "America/Chicago");
      assert.equal((await run(pool)).noticed, 1);
      // The school moves west after the notice: the day the mail named is
      // still the day the rule and the screens read.
      await pool.query(
        "UPDATE amp_orgs SET timezone='Pacific/Honolulu' WHERE id=$1",
        [created.orgId],
      );
      assert.equal(await zone(), "America/Chicago");
      await pass(pool, 15);
      const state = await studyState(pool, account("a"));
      assert.deepEqual(state?.place, {
        held: dayIn(new Date(Date.now() - DAY), "America/Chicago"),
      });
      // A notice made after the change is named in the new zone.
      assert.equal((await run(pool)).lapsed, 1);
      await restorePlace(new FamilyRepository(pool, false), account("a"));
      assert.equal(await zone(), "Pacific/Honolulu");
    }),
);

test("deleting an account removes what the rule recorded of it", options, () =>
  withSchema(async (pool) => {
    await approveAll(pool);
    await member(pool, "a", 60);
    assert.equal((await run(pool)).noticed, 1);
    await deleteAccount(pool, {
      accountId: account("a"),
      via: "operator",
      commit: true,
    });
    assert.deepEqual(await notices(pool, "a"), []);
  }),
);
