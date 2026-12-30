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
import { ensureFamilyClass } from "../src/family/family-class.js";
import { FamilyRepository } from "../src/family/repository.js";
import { STUDY_PLACE_TEMPLATES } from "../src/parent-followup/contracts.js";
import type { FollowupMail } from "../src/parent-followup/mail.js";
import { unsubscribe } from "../src/parent-followup/repository.js";
import { placeDate } from "../src/parent-followup/study-place/mail.js";
import {
  PLACE_PLAN_SHARE,
  lapsePlace,
  runStudyPlaces,
  type PlaceOptions,
} from "../src/parent-followup/study-place/run.js";
import type { Transport } from "../src/parent-followup/worker.js";
import { joinStudy, stopSharing, studyState } from "../src/research/join.js";
import { registerResearchJoinRoutes } from "../src/research/join-routes.js";
import {
  FIRST_CONSENT_VERSION,
  PLACE_EXPIRED_NOTICES,
  PLACE_LAPSES_PER_DAY,
  PLACE_LAPSE_WINDOW_DAYS,
  PLACE_NOTICE_TRIES,
  STUDY_PLACES,
  researchConsent,
  restoreAnswerSchema,
  studyStateSchema,
  type JoinApplication,
} from "../src/research/join-terms.js";
import { placeShown, restorePlace } from "../src/research/place.js";
import {
  dayIn,
  dayOverEverywhere,
  decidePlace,
  placeReport,
  readPlaces,
} from "../src/research/place-rule.js";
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
import { SchoolRepository, generateHandle } from "../src/schools/repository.js";
import { removeStudent } from "../src/schools/roster.js";
import { endStaff, setStaffClasses } from "../src/schools/staff.js";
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
 * the words named, as the applicant named: a parent, unless it says an
 * educator. */
async function member(
  pool: Pool,
  id: string,
  days: number,
  version: string = researchConsent.version,
  role: JoinApplication["role"] = "parent",
) {
  await signup(pool, id);
  const joined = await joinStudy(
    new FamilyRepository(pool, false),
    account(id),
    {
      application: { ...parent, role },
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
    "UPDATE amp_study_place_practice SET practiced_at=practiced_at-$1::interval",
    "UPDATE amp_study_place_lane SET mail_paused_until=mail_paused_until-$1::interval",
  ])
    await pool.query(statement, by);
  // A teaching that ended, ended that many whole days longer ago.
  if (days >= 1)
    await pool.query(
      "UPDATE amp_enrollments SET begin_on=begin_on-$1::int,end_on=end_on-$1::int WHERE end_on IS NOT NULL",
      [Math.floor(days)],
    );
}

/** The account's place card was on its screen: what the card itself tells
 * the server (place.ts `placeShown`). */
const shown = (pool: Pool, id: string) =>
  placeShown(new FamilyRepository(pool, false), account(id));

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
/** What the rule would do about the account now. */
const due = async (pool: Pool, id: string) =>
  decidePlace((await readPlaces(pool, STUDY, { accountId: account(id) }))[0]!)
    .action;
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

      // Two days after the day the mail named, when that day is over
      // everywhere: lapsed.
      await pass(pool, 4);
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
      // Sixteen days on, reminded on the twelfth: the current words' member
      // has lapsed, the first words' member has not.
      await pass(pool, 12);
      assert.equal((await run(pool)).reminded, 1);
      await pass(pool, 4);
      const later = await run(pool);
      assert.equal(later.lapsed, 1);
      assert.equal((await notices(pool, "now"))[0]!.lapsed, true);
      assert.equal((await notices(pool, "first"))[0]!.lapsed, false);
      assert.equal(await holds(pool, "first"), true);
      // Reminded on its twenty-eighth day; thirty-two days from its
      // notice, lapsed too.
      await pass(pool, 12);
      const reminded = await run(pool);
      assert.deepEqual([reminded.reminded, reminded.lapsed], [1, 0]);
      await pass(pool, 4);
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
      const near = await run(pool);
      assert.deepEqual([near.lapsed, near.reminded], [0, 1]);
      await pass(pool, 3);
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
  "an account with no confirmed address gets no mail: its notice counts from when its card is first shown, and it never lapses unseen",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      for (const id of ["a", "away"]) {
        await member(pool, id, 20);
        await pool.query(
          `UPDATE amp_auth_users SET "emailVerified"=false WHERE id=$1`,
          [id],
        );
      }
      const told = await run(pool);
      assert.deepEqual([told.noticed, told.sent], [2, 0]);
      assert.equal(told.mail.length, 0);
      // The notice is made, and counts from nothing yet: nobody saw it.
      assert.deepEqual(await notices(pool, "a"), [
        {
          id: (await notices(pool, "a"))[0]!.id,
          channel: "app",
          notice_days: 14,
          noticed: false,
          reminded: false,
          lapsed: false,
          closed_reason: null,
        },
      ]);
      assert.deepEqual(await stages(pool, "a"), []);
      assert.equal(await due(pool, "a"), "waiting");
      const unseen = await placeReport(pool, STUDY);
      assert.deepEqual(unseen.appOnly, { shown: 0, notYetShown: 2 });
      assert.deepEqual(unseen.waiting, { "not-shown": 2 });
      assert.deepEqual(unseen.lastDay, {});
      assert.equal(unseen.accountedFor, true);
      // Nobody signs in for 80 days: day 100 of quiet, far past 44. Not
      // lapsed, not closed, not told again.
      await pass(pool, 80);
      const quiet = await run(pool);
      assert.deepEqual(
        [quiet.lapsed, quiet.noticed, quiet.closed, quiet.waiting],
        [0, 0, 0, 2],
      );
      assert.equal(await holds(pool, "a"), true);
      // The account's screens carry the notice: the day it names if shown
      // today, marked as not shown yet. Reading `/me` is not being shown.
      const day = dayIn(new Date(Date.now() + 14 * DAY), null);
      assert.deepEqual((await studyState(pool, account("a")))?.place, {
        held: day,
        unseen: true,
      });
      assert.equal((await notices(pool, "a"))[0]!.noticed, false);
      // The card is on the screen and says so: told, from now.
      await shown(pool, "a");
      assert.equal((await notices(pool, "a"))[0]!.noticed, true);
      assert.deepEqual((await studyState(pool, account("a")))?.place, {
        held: day,
      });
      // Shown again: nothing moves.
      const first = (
        await pool.query(
          "SELECT noticed_at FROM amp_study_place_notices WHERE account_id=$1",
          [account("a")],
        )
      ).rows[0].noticed_at;
      await shown(pool, "a");
      assert.deepEqual(
        (
          await pool.query(
            "SELECT noticed_at FROM amp_study_place_notices WHERE account_id=$1",
            [account("a")],
          )
        ).rows[0].noticed_at,
        first,
      );
      const seen = await placeReport(pool, STUDY);
      assert.deepEqual(seen.appOnly, { shown: 1, notYetShown: 1 });
      assert.deepEqual(seen.lastDay, { [day]: 1 });
      // Thirteen days after it was shown: held, whatever its 100 quiet days.
      await pass(pool, 13);
      const waiting = await run(pool);
      assert.deepEqual([waiting.lapsed, waiting.reminded], [0, 0]);
      // Sixteen days after: the day it named is over everywhere. Lapsed,
      // and still no mail. The account that never saw its card keeps its
      // place.
      await pass(pool, 3);
      const lapsed = await run(pool);
      assert.deepEqual([lapsed.lapsed, lapsed.sent], [1, 0]);
      assert.deepEqual(await stages(pool, "a"), []);
      assert.equal(await sharing(pool, "a"), true);
      assert.equal((await notices(pool, "a"))[0]!.lapsed, true);
      assert.equal((await notices(pool, "away"))[0]!.noticed, false);
      assert.equal(await due(pool, "away"), "waiting");
    }),
);

test(
  "a card shown early gives no less than 44 quiet days; shown while the rule is off or held, or to an account told by mail, it changes nothing",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 20);
      await pool.query(
        `UPDATE amp_auth_users SET "emailVerified"=false WHERE id='a'`,
      );
      await member(pool, "mail", 20);
      assert.equal((await run(pool)).noticed, 2);
      // The rule held: no screen names a day, and a card that asks anyway
      // tells nobody.
      await runPipelineCommand(pool, {
        action: "hold-study-places",
        reason: "a count looks wrong",
      });
      assert.equal((await studyState(pool, account("a")))?.place, undefined);
      await shown(pool, "a");
      assert.equal((await notices(pool, "a"))[0]!.noticed, false);
      await runPipelineCommand(pool, {
        action: "release-study-places",
        reason: "counted again",
      });
      // Off: the same.
      await run(pool, { on: false });
      await shown(pool, "a");
      assert.equal((await notices(pool, "a"))[0]!.noticed, false);
      await run(pool);
      // An account told by mail: its notice counts from the mail alone.
      const mailed = (
        await pool.query(
          "SELECT noticed_at FROM amp_study_place_notices WHERE account_id=$1",
          [account("mail")],
        )
      ).rows[0].noticed_at;
      await shown(pool, "mail");
      assert.deepEqual(
        (
          await pool.query(
            "SELECT noticed_at FROM amp_study_place_notices WHERE account_id=$1",
            [account("mail")],
          )
        ).rows[0].noticed_at,
        mailed,
      );
      // Shown on day 20 of quiet: held through day 44, not day 34.
      await shown(pool, "a");
      assert.deepEqual((await studyState(pool, account("a")))?.place, {
        held: dayIn(new Date(Date.now() + 24 * DAY), null),
      });
      await pass(pool, 20);
      assert.equal((await run(pool)).lapsed, 0);
      await pass(pool, 6);
      assert.equal((await run(pool)).lapsed, 1);
      assert.equal((await notices(pool, "a"))[0]!.lapsed, true);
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
      // Then the lapse, with no reminder due to either, and its note.
      await pass(pool, 4);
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
      // Its 14 days run from this send: 13 days on, held and reminded; 16,
      // lapsed.
      await pass(pool, 13);
      const near = await run(pool);
      assert.deepEqual([near.lapsed, near.reminded], [0, 1]);
      await pass(pool, 3);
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
  // The reminder, accepted three days ahead; then the named day, over
  // everywhere.
  await pass(pool, 12);
  assert.equal((await run(pool)).reminded, 1);
  await pass(pool, 4);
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

test(
  "the route: the card says it was shown with one POST, which answers the account's state; an account not in the study is refused",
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
            url: "/api/v1/research/place/shown",
            payload: {},
          });
        await signup(pool, "never");
        signedIn = account("never");
        const stranger = await post();
        assert.equal(stranger.statusCode, 404);
        assert.deepEqual(stranger.json(), { error: "not_in_study" });
        // A member with nothing to be shown: its state, nothing changed.
        await member(pool, "a", 20);
        await pool.query(
          `UPDATE amp_auth_users SET "emailVerified"=false WHERE id='a'`,
        );
        signedIn = account("a");
        const nothing = await post();
        assert.equal(nothing.statusCode, 200);
        assert.equal(nothing.json().place, undefined);
        assert.deepEqual(await notices(pool, "a"), []);
        // Told in the app: `/me` carries the notice as not yet shown; the
        // POST is when it was, and answers the state without the mark.
        assert.equal((await run(pool)).noticed, 1);
        const day = dayIn(new Date(Date.now() + 24 * DAY), null);
        const before = (await studyState(pool, signedIn))!;
        assert.deepEqual(before.place, { held: day, unseen: true });
        assert.deepEqual(studyStateSchema.parse(before), before);
        const told = await post();
        assert.equal(told.statusCode, 200);
        assert.equal(told.headers["cache-control"], "no-store");
        const body = told.json();
        assert.deepEqual(studyStateSchema.parse(body), body);
        assert.deepEqual(body.place, { held: day });
        assert.equal((await notices(pool, "a"))[0]!.noticed, true);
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
        await member(pool, id, 60, researchConsent.version, "educator");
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
      // The solo school's own notice says what a lapse means for the class
      // study access holds open (migration 0211).
      assert.ok(
        told.mail[0]!.text.includes(
          "Your class can keep practicing for 14 days after a lapse.",
        ),
      );
    }),
);

test(
  "any class the account teaches keeps the place: a tutor's group in a family org, a school with other teachers",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const schools = new SchoolRepository(pool);
      // A tutor: a group in the family org, with a student of another
      // family, who answered an hour ago. The tutor has no child and
      // never practices.
      await member(pool, "tutor", 60, researchConsent.version, "educator");
      const client = await pool.connect();
      const group = (await ensureFamilyClass(client, pool, account("tutor"), {
        converting: false,
        withoutChildren: true,
      }).finally(() => client.release()))!;
      // Another family's child, taken into the tutor's group.
      const pupil = { learnerId: await learner(pool, "elsewhere") };
      const person = randomUUID();
      await pool.query(
        `INSERT INTO amp_people(id,tenant_id,given_name,handle,learner_id,timezone)
         VALUES($1,$2,'Ada',$3,$4,'America/New_York')`,
        [person, group.orgId, generateHandle(), pupil.learnerId],
      );
      await pool.query(
        `INSERT INTO amp_org_roles(id,person_id,org_id,role,begin_on) VALUES($1,$2,$3,'student',current_date)`,
        [randomUUID(), person, group.orgId],
      );
      await pool.query(
        `INSERT INTO amp_enrollments(id,class_id,person_id,role,begin_on) VALUES($1,$2,$3,'student',current_date)`,
        [randomUUID(), group.classId, person],
      );
      await answer(pool, pupil.learnerId, 1, "1 hour");
      // A teacher in a school with other teachers: neither a "Just my
      // class" school nor one this account started.
      await member(pool, "owner", 60, researchConsent.version, "educator");
      const school = await startSchoolClass(
        schools,
        account("owner"),
        classInput(),
      );
      await pool.query("UPDATE amp_orgs SET solo=false WHERE id=$1", [
        school.orgId,
      ]);
      await member(pool, "second", 60, researchConsent.version, "educator");
      await schools.addStaff({
        orgId: school.orgId,
        role: "teacher",
        givenName: "Second",
        accountId: account("second"),
        classId: school.classId,
      });
      const student = await schools.provisionStudent(school.orgId, {
        givenName: "Grace",
        classId: school.classId,
      });
      await answer(pool, student.learnerId, 1, "2 days");
      // A member who teaches no class and does not practice.
      await member(pool, "idle", 60);
      const rows = await readPlaces(pool, STUDY);
      const by = (id: string) =>
        rows.find((row) => row.account_id === account(id))!;
      for (const id of ["tutor", "owner", "second"]) {
        assert.deepEqual([by(id).educator, by(id).in_class], [true, true], id);
        assert.ok(by(id).last_at, id);
      }
      // Only the school this account started alone is a class study
      // access holds open; the three all count for the place.
      assert.equal(by("tutor").class_held, false);
      assert.equal(by("second").class_held, false);
      assert.deepEqual(
        [by("idle").educator, by("idle").in_class],
        [false, false],
      );
      const report = await placeReport(pool, STUDY);
      assert.equal(report.active, 3);
      assert.deepEqual([report.notice.mail, report.notice.educators], [1, 0]);
      const told = await run(pool);
      assert.equal(told.noticed, 1);
      assert.equal(told.mail[0]!.to, "idle@example.com");
      for (const id of ["tutor", "owner", "second"])
        assert.deepEqual(await notices(pool, id), [], id);
      // Weeks on, with the classes still practicing: nobody else is told,
      // and nobody lapses.
      for (let week = 0; week < 5; week++) {
        await pass(pool, 7);
        await answer(pool, pupil.learnerId, 1);
        await answer(pool, student.learnerId, 1);
        await run(pool);
        for (const id of ["tutor", "owner", "second"]) {
          assert.deepEqual(await notices(pool, id), [], `${id} ${week}`);
          assert.equal(await holds(pool, id), true, `${id} ${week}`);
        }
      }
      // The member with no class and no practice lapsed meanwhile.
      assert.equal((await notices(pool, "idle"))[0]!.lapsed, true);
      // A tutor whose group goes quiet is told about the class, and is not
      // told the class has 14 more days: a family's class has no hold.
      await pass(pool, 17);
      await answer(pool, student.learnerId, 1);
      // The report's educators are the members who joined as educators.
      assert.equal((await placeReport(pool, STUDY)).notice.educators, 1);
      const quiet = await run(pool);
      const mail = quiet.mail.find((sent) => sent.to === "tutor@example.com")!;
      assert.ok(mail.text.includes("Nobody in your class has practiced since"));
      assert.ok(!mail.text.includes("Your class can keep practicing"));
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
      // Told by mail today, each place is held 14 days (30 for the first
      // words' member), and every one is past 30 quiet days already. The
      // account to be told in the app has no day until it sees the card.
      const days = Object.entries(report.lastDay);
      assert.deepEqual(
        days.map(([, n]) => n),
        [1, 1],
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
          held: false,
          heldSince: null,
          lastRun: null,
          reminder: 0,
          lapse: 0,
          lapseCap: {
            perDay: PLACE_LAPSES_PER_DAY,
            last24h: 0,
            waiting: 0,
            secondNotice: 0,
          },
          told: 0,
          waiting: {},
          appOnly: { shown: 0, notYetShown: 0 },
          stuck: {},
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
      // After the job has told them, the account with no address has seen
      // its card, and their days have passed.
      assert.equal((await run(pool)).noticed, 3);
      assert.deepEqual((await placeReport(pool, STUDY)).appOnly, {
        shown: 0,
        notYetShown: 1,
      });
      await shown(pool, "unwritten");
      assert.deepEqual((await placeReport(pool, STUDY)).appOnly, {
        shown: 1,
        notYetShown: 0,
      });
      await pass(pool, 12);
      const lastDays = await placeReport(pool, STUDY);
      assert.deepEqual(
        [lastDays.reminder, lastDays.told, lastDays.lapse],
        [1, 2, 0],
      );
      assert.ok(lastDays.lastRun);
      assert.equal((await run(pool)).reminded, 1);
      await pass(pool, 4);
      const due = await placeReport(pool, STUDY);
      // The current words' member is due; the first words' member has 30
      // days; the unwritten account saw its card 16 days ago, on day 60 of
      // quiet.
      assert.deepEqual([due.lapse, due.told], [2, 1]);
      assert.deepEqual(due.lapseCap, {
        perDay: PLACE_LAPSES_PER_DAY,
        last24h: 0,
        waiting: 0,
        secondNotice: 0,
      });
      assert.equal(due.accountedFor, true);
      // The two due, on the day their notices named; the first words'
      // member, and the account that practiced 17 days ago and would be
      // told today, both 14 days from now.
      assert.deepEqual(Object.values(due.lastDay), [2, 2]);
      assert.deepEqual([due.notice.mail, due.active], [1, 0]);
      assert.equal((await run(pool)).lapsed, 2);
      const after = await placeReport(pool, STUDY);
      assert.deepEqual([after.lapsed, after.lapseCap.last24h], [2, 2]);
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
      await pass(pool, 8);
      const state = await studyState(pool, account("a"));
      assert.deepEqual(state?.place, {
        held: dayIn(new Date(Date.now() + 6 * DAY), "America/Chicago"),
      });
      // A notice made after the change is named in the new zone.
      await pass(pool, 4);
      assert.equal((await run(pool)).reminded, 1);
      await pass(pool, 4);
      assert.equal((await run(pool)).lapsed, 1);
      await restorePlace(new FamilyRepository(pool, false), account("a"));
      assert.equal(await zone(), "Pacific/Honolulu");
    }),
);

/** A mail account, told and reminded in time, at the instant its 14 days
 * are up: `until` is now. */
async function atItsLastInstant(pool: Pool, id: string) {
  await member(pool, id, 60);
  assert.equal((await run(pool)).noticed, 1);
  await pass(pool, 12);
  assert.equal((await run(pool)).reminded, 1);
  await pass(pool, 2);
}
/** As if the last run of the rule was `hours` ago. */
const sinceLastRun = (pool: Pool, hours: number) =>
  pool.query(
    "UPDATE amp_study_place_lane SET ran_at=now()-make_interval(hours=>$1::int)",
    [hours],
  );

test(
  "a place lapses only when the day the mail named is over everywhere: not hours after the instant, wherever the reader is",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await atItsLastInstant(pool, "a");
      // Hours past the instant its days were up. Whatever the hour of this
      // run, the named day (in the zone the product holds, US Eastern for
      // every family) has not ended at UTC-12; with the Eastern zone
      // alone, an evening run lapsed a reader in the West that same day.
      for (const hours of [1, 5]) {
        await pass(pool, hours === 1 ? 1 / 24 : 4 / 24);
        assert.equal(await due(pool, "a"), "held", `${hours} h`);
        assert.equal((await run(pool)).lapsed, 0, `${hours} h`);
        assert.equal(await holds(pool, "a"), true);
      }
      // A day and nine hours past it, the day is over on the whole earth.
      await pass(pool, 28 / 24);
      assert.equal((await run(pool)).lapsed, 1);
    }),
);

/** What is kept for an account of practice whose learner was removed. */
const kept = async (pool: Pool, id: string) =>
  (
    await pool.query<{ practiced_at: Date }>(
      "SELECT practiced_at FROM amp_study_place_practice WHERE account_id=$1",
      [account(id)],
    )
  ).rows[0]?.practiced_at ?? null;
const lastAt = async (pool: Pool, id: string) =>
  (await readPlaces(pool, STUDY, { accountId: account(id) }))[0]!.last_at;
const answers = async (pool: Pool, learnerId: string) =>
  (
    await pool.query(
      "SELECT (SELECT count(*) FROM amp_attempts WHERE learner_id=$1)::int+(SELECT count(*) FROM amp_instances WHERE learner_id=$1)::int AS n",
      [learnerId],
    )
  ).rows[0].n as number;
const hoursAgo = (at: Date | null) => (Date.now() - at!.getTime()) / 3600_000;

test(
  "a removed child's practice still keeps the place: removal deletes the answers and keeps only the time of the last",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const families = new FamilyRepository(pool, false);
      await member(pool, "a", 60);
      const child = await learner(pool, "a");
      await answer(pool, child, 3, "1 day");
      // The parent removes the profile the next day, the way the product
      // does it: the child's problems and answers go.
      await families.deleteLearning(account("a"), child);
      assert.equal(await answers(pool, child), 0);
      assert.equal(
        (await pool.query("SELECT 1 FROM amp_learners WHERE id=$1", [child]))
          .rowCount,
        0,
      );
      // What stays is one row for the account: a time, and nothing else.
      const row = (await pool.query("SELECT * FROM amp_study_place_practice"))
        .rows;
      assert.equal(row.length, 1);
      assert.deepEqual(Object.keys(row[0]).sort(), [
        "account_id",
        "practiced_at",
      ]);
      assert.equal(row[0].account_id, account("a"));
      assert.ok(Math.abs(hoursAgo(row[0].practiced_at) - 24) < 1);
      assert.doesNotMatch(JSON.stringify(row), new RegExp(child));
      // The place reads as practiced yesterday: nobody is told.
      assert.ok(Math.abs(hoursAgo(await lastAt(pool, "a")) - 24) < 1);
      assert.equal(await due(pool, "a"), "active");
      assert.equal((await placeReport(pool, STUDY)).active, 1);
      const result = await run(pool);
      assert.deepEqual([result.noticed, result.sent], [0, 0]);
      assert.deepEqual(await notices(pool, "a"), []);
      // The family's own copy of its data says what is kept.
      const exported: string[] = [];
      for await (const line of families.export(account("a")))
        exported.push(line);
      assert.match(
        exported.join(""),
        /research-place-practice[^\n]*lastPracticeKeptAt/,
      );
      // Sixteen days after that answer the account is told, and the mail
      // names the day of it; it is held 14 days from the notice, 31 days
      // after the answer.
      await pass(pool, 16);
      const practiced = (await kept(pool, "a"))!;
      const told = await run(pool);
      assert.equal(told.noticed, 1);
      assert.ok(
        told.mail[0]!.text.includes(
          `Nobody on your account has practiced since ${placeDate(dayIn(practiced, null))}.`,
        ),
      );
      assert.ok(
        told.mail[0]!.text.includes(
          `held until ${placeDate(dayIn(new Date(Date.now() + 14 * DAY), null))}.`,
        ),
      );
      // A second child's older practice, removed later, moves nothing back.
      const older = await learner(pool, "a");
      await answer(pool, older, 1, "40 days");
      await families.deleteLearning(account("a"), older);
      assert.ok(Math.abs(hoursAgo(await kept(pool, "a")) - 17 * 24) < 1);
      // Stopping sharing ends the place and what was kept for it.
      await stopSharing(families, account("a"));
      assert.equal(await kept(pool, "a"), null);
    }),
);

test(
  "what removal keeps, and for whom: nothing for an account outside the study or a practice profile, the deletion's own time when a family deletes everything, nothing after the account goes",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const families = new FamilyRepository(pool, false);
      // Not in the study: nothing is kept.
      await signup(pool, "out");
      const outsider = await learner(pool, "out");
      await answer(pool, outsider, 1, "1 day");
      await families.deleteLearning(account("out"), outsider);
      assert.equal(await kept(pool, "out"), null);
      // A member whose removed learner never answered: nothing to keep,
      // and the account has still not practiced.
      await member(pool, "never", 60);
      await families.deleteLearning(
        account("never"),
        await learner(pool, "never"),
      );
      assert.equal(await kept(pool, "never"), null);
      assert.equal(await lastAt(pool, "never"), null);
      // A practice profile's steps are nobody's.
      await member(pool, "profile", 60);
      const profile = await learner(pool, "profile");
      await pool.query(
        "UPDATE amp_learners SET adult=true,simulation=true WHERE id=$1",
        [profile],
      );
      await answer(pool, profile, 1, "1 day");
      await families.deleteLearning(account("profile"), profile);
      assert.equal(await kept(pool, "profile"), null);
      // A family that deletes all of its learning data: every record of
      // its learners goes, and no time taken from them stays. The place
      // counts from the deletion itself, so it is not lapsed sooner than
      // 30 days after the practice it can no longer show.
      await member(pool, "all", 60);
      const one = await learner(pool, "all");
      await answer(pool, one, 1, "3 days");
      await families.deleteLearning(account("all"));
      assert.equal(await answers(pool, one), 0);
      assert.ok(hoursAgo(await kept(pool, "all")) < 0.1);
      assert.equal(await due(pool, "all"), "active");
      // One that never practiced and deletes everything: still nothing.
      await member(pool, "empty", 60);
      await learner(pool, "empty");
      await families.deleteLearning(account("empty"));
      assert.equal(await kept(pool, "empty"), null);
      // The account deleted: its row with it.
      await deleteAccount(pool, {
        accountId: account("all"),
        via: "operator",
        commit: true,
      });
      assert.equal(await kept(pool, "all"), null);
      // Only the never-practiced members are told.
      const told = await run(pool);
      assert.deepEqual(told.mail.map(({ to }) => to).sort(), [
        "empty@example.com",
        "never@example.com",
        "profile@example.com",
      ]);
      for (const mail of told.mail)
        assert.ok(
          mail.text.includes("Nobody on your account has practiced yet."),
        );
    }),
);

test(
  "a student a teacher removes: the answers go, and the class's practice still keeps the educator's place",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const schools = new SchoolRepository(pool);
      await member(pool, "t", 60, researchConsent.version, "educator");
      const school = await startSchoolClass(
        schools,
        account("t"),
        classInput(),
      );
      const student = await schools.provisionStudent(school.orgId, {
        givenName: "Ada",
        classId: school.classId,
      });
      await answer(pool, student.learnerId, 2, "1 day");
      // The teacher removes the student, the way the roster does it.
      await removeStudent(schools, school.orgId, student.personId, null);
      assert.equal(await answers(pool, student.learnerId), 0);
      const rows = (await pool.query("SELECT * FROM amp_study_place_practice"))
        .rows;
      assert.equal(rows.length, 1);
      assert.equal(rows[0].account_id, account("t"));
      assert.doesNotMatch(
        JSON.stringify(rows),
        new RegExp(
          `${student.learnerId}|${student.personId}|${school.classId}`,
        ),
      );
      assert.ok(Math.abs(hoursAgo(await lastAt(pool, "t")) - 24) < 1);
      assert.equal(await due(pool, "t"), "active");
      assert.equal((await run(pool)).noticed, 0);
      // Told 16 days after that answer, about the class, by its day.
      await pass(pool, 16);
      const practiced = (await kept(pool, "t"))!;
      const told = await run(pool);
      assert.equal(told.noticed, 1);
      assert.ok(
        told.mail[0]!.text.includes(
          `Nobody in your class has practiced since ${placeDate(dayIn(practiced, null))}.`,
        ),
      );
    }),
);

test(
  "practice does not vanish when the teaching ends: answers given while the account taught the class count, after it leaves the school or changes classes, and nothing after",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const schools = new SchoolRepository(pool);
      await member(pool, "owner", 60, researchConsent.version, "educator");
      const school = await startSchoolClass(
        schools,
        account("owner"),
        classInput(),
      );
      await pool.query("UPDATE amp_orgs SET solo=false WHERE id=$1", [
        school.orgId,
      ]);
      const other = await schools.createClass(school.orgId, { name: "Art" });
      const staff = async (id: string) => {
        await member(pool, id, 60, researchConsent.version, "educator");
        await schools.addStaff({
          orgId: school.orgId,
          role: "teacher",
          givenName: id,
          accountId: account(id),
          classId: school.classId,
        });
        return (
          await pool.query<{ id: string }>(
            "SELECT id FROM amp_people WHERE account_id=$1",
            [account(id)],
          )
        ).rows[0]!.id;
      };
      const leaver = await staff("leaver");
      const mover = await staff("mover");
      const student = await schools.provisionStudent(school.orgId, {
        givenName: "Grace",
        classId: school.classId,
      });
      await answer(pool, student.learnerId, 1, "1 hour");
      // One teacher leaves the school and one changes classes, the ways
      // the product ends a teaching.
      await endStaff(schools, school.orgId, leaver, null);
      await setStaffClasses(
        schools,
        school.orgId,
        mover,
        { classIds: [other.id] },
        null,
      );
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM amp_enrollments WHERE role='teacher' AND class_id=$1 AND end_on IS NOT NULL",
            [school.classId],
          )
        ).rows[0].n,
        2,
      );
      // Three days on, the student's answer still counts for all three.
      await pass(pool, 3);
      for (const id of ["owner", "leaver", "mover"]) {
        assert.ok(
          Math.abs(hoursAgo(await lastAt(pool, id)) - 73) < 1,
          `${id} ${await lastAt(pool, id)}`,
        );
        assert.equal(await due(pool, id), "active", id);
      }
      assert.equal((await run(pool)).noticed, 0);
      // An answer today, after the two stopped teaching the class, counts
      // for the teacher who still has it, and not for them.
      await answer(pool, student.learnerId, 1);
      assert.ok(hoursAgo(await lastAt(pool, "owner")) < 0.1);
      for (const id of ["leaver", "mover"])
        assert.ok(Math.abs(hoursAgo(await lastAt(pool, id)) - 73) < 1, id);
      // The student is removed: each keeps what counted for it.
      await removeStudent(schools, school.orgId, student.personId, null);
      assert.ok(hoursAgo(await kept(pool, "owner")) < 0.1);
      for (const id of ["leaver", "mover"]) {
        assert.ok(Math.abs(hoursAgo(await kept(pool, id)) - 73) < 1, id);
        assert.ok(Math.abs(hoursAgo(await lastAt(pool, id)) - 73) < 1, id);
      }
      // Sixteen days after the answer they are told, not before: about
      // the account now, for the one who teaches no class.
      await pass(pool, 12);
      assert.equal((await run(pool)).noticed, 0);
      await pass(pool, 2);
      const told = await run(pool);
      assert.deepEqual(told.mail.map(({ to }) => to).sort(), [
        "leaver@example.com",
        "mover@example.com",
      ]);
      const words = (to: string) =>
        told.mail.find((mail) => mail.to === to)!.text;
      assert.ok(
        words("leaver@example.com").includes(
          "Nobody on your account has practiced since",
        ),
      );
      assert.ok(
        words("mover@example.com").includes(
          "Nobody in your class has practiced since",
        ),
      );
    }),
);

test(
  "an archived class, and a student who moved out of it, still count for the place",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const schools = new SchoolRepository(pool);
      await member(pool, "t", 60, researchConsent.version, "educator");
      const school = await startSchoolClass(
        schools,
        account("t"),
        classInput(),
      );
      const student = await schools.provisionStudent(school.orgId, {
        givenName: "Ada",
        classId: school.classId,
      });
      await answer(pool, student.learnerId, 1, "1 day");
      await pool.query("UPDATE amp_classes SET archived_at=now()");
      await pool.query(
        "UPDATE amp_enrollments SET end_on=current_date,begin_on=current_date-60 WHERE role='student'",
      );
      assert.equal(await due(pool, "t"), "active");
    }),
);

test(
  "a parent is not a teacher: a family made the way the product makes one is told about its account, and the report's educators are the members who joined as educators",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "mom", 60);
      const child = await learner(pool, "mom");
      await answer(pool, child, 1, "20 days");
      // The product gives every family a class of its own and enrolls the
      // parent as its teacher.
      const client = await pool.connect();
      await client.query("BEGIN");
      const family = (await ensureFamilyClass(client, pool, account("mom"), {
        converting: false,
      }))!;
      await client.query("COMMIT");
      client.release();
      assert.equal(
        (
          await pool.query(
            `SELECT 1 FROM amp_enrollments e JOIN amp_people p ON p.id=e.person_id
             WHERE e.class_id=$1 AND e.role='teacher' AND p.account_id=$2`,
            [family.classId, account("mom")],
          )
        ).rowCount,
        1,
      );
      // An educator who has no class is still an educator, and is not told
      // about a class.
      await member(pool, "coach", 60, researchConsent.version, "educator");
      const rows = await readPlaces(pool, STUDY);
      const by = (id: string) =>
        rows.find((row) => row.account_id === account(id))!;
      assert.deepEqual(
        [by("mom").educator, by("mom").in_class],
        [false, false],
      );
      assert.deepEqual(
        [by("coach").educator, by("coach").in_class],
        [true, false],
      );
      const report = await placeReport(pool, STUDY);
      assert.deepEqual([report.notice.mail, report.notice.educators], [2, 1]);
      const told = await run(pool);
      assert.equal(told.sent, 2);
      const words = (mail: FollowupMail[], to: string) =>
        mail.find((sent) => sent.to === to)!.text;
      assert.ok(
        words(told.mail, "mom@example.com").includes(
          "Nobody on your account has practiced since",
        ),
      );
      assert.ok(
        words(told.mail, "coach@example.com").includes(
          "Nobody on your account has practiced yet.",
        ),
      );
      for (const mail of told.mail)
        assert.doesNotMatch(mail.text, /your class/);
      // The lapse note makes the same choice.
      await pass(pool, 12);
      assert.equal((await run(pool)).reminded, 2);
      await pass(pool, 4);
      const lapsed = await run(pool);
      assert.equal(lapsed.lapsed, 2);
      const notes = lapsed.mail.filter(({ subject }) =>
        subject.includes("has lapsed"),
      );
      assert.equal(notes.length, 2);
      for (const note of notes) {
        assert.ok(
          note.text.includes(
            "Nobody on your account practiced in the last 30 days",
          ),
        );
        assert.doesNotMatch(note.text, /your class/);
      }
    }),
);

/** The day a place mail says the place is held until, as it reads. */
const named = (mail: FollowupMail) =>
  mail.text.match(/held until ([A-Z][a-z]+ \d+)/)?.[1] ??
  mail.subject.match(/held until ([A-Z][a-z]+ \d+)/)?.[1];
/** The stored words of the account's queued place mail, rewritten to name
 * the day they would name had they been written `days` earlier: what a
 * mail kept from before a pause says once `pass` has moved everything else
 * back. */
async function staleWords(pool: Pool, id: string, days: number) {
  const row = (
    await pool.query<{ text: string }>(
      "SELECT payload->>'text' AS text FROM amp_parent_followup_outbox WHERE user_id=$1 AND stage LIKE 'study-place-%' AND payload IS NOT NULL",
      [id],
    )
  ).rows[0]!;
  const said = row.text.match(/held until ([A-Z][a-z]+ \d+)/)![1]!;
  const old = placeDate(dayIn(new Date(Date.now() + (14 - days) * DAY), null));
  await pool.query(
    "UPDATE amp_parent_followup_outbox SET payload=replace(payload::text,$2,$3)::jsonb WHERE user_id=$1 AND stage LIKE 'study-place-%'",
    [id, said, old],
  );
  return old;
}
const ruleDay = async (pool: Pool, id: string) => {
  const decision = decidePlace(
    (await readPlaces(pool, STUDY, { accountId: account(id) }))[0]!,
  );
  assert.equal(decision.action, "held");
  return placeDate((decision as { day: string }).day);
};

test(
  "a mail is written when it goes: after the provider's limit and a pause, off or held, it names the notice's day, never the day it would have named before",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      // One notice meets the provider's spent day, the other its rate
      // limit: each goes back to the queue with the words it was written
      // with.
      await member(pool, "quota", 60);
      const first = await run(pool, {}, async () => ({ limited: "quota" }));
      assert.deepEqual([first.mail.length, first.failed], [1, true]);
      await pool.query(
        "UPDATE amp_study_place_lane SET mail_paused_until=NULL",
      );
      await member(pool, "rate", 60);
      const second = await run(pool, {}, async () => ({ limited: "rate" }));
      assert.deepEqual(
        second.mail.map(({ to }) => to),
        ["rate@example.com"],
      );
      const queued = (
        await pool.query(
          "SELECT attempts,payload IS NOT NULL AS words FROM amp_parent_followup_outbox WHERE stage LIKE 'study-place-%' ORDER BY user_id",
        )
      ).rows;
      // Given back as if never tried, their first words still stored.
      assert.deepEqual(queued, [
        { attempts: 0, words: true },
        { attempts: 0, words: true },
      ]);
      // Then the rule is off, and held, for 20 days.
      await run(pool, { on: false });
      await runPipelineCommand(pool, {
        action: "hold-study-places",
        reason: "a count looks wrong",
      });
      await pass(pool, 20);
      const old = [
        await staleWords(pool, "quota", 20),
        await staleWords(pool, "rate", 20),
      ];
      // The day those words name is six days gone.
      assert.equal(
        old[0],
        placeDate(dayIn(new Date(Date.now() - 6 * DAY), null)),
      );
      await runPipelineCommand(pool, {
        action: "release-study-places",
        reason: "counted again",
      });
      const sent = await run(pool);
      assert.equal(sent.sent, 2);
      const today = placeDate(dayIn(new Date(Date.now() + 14 * DAY), null));
      for (const mail of sent.mail) {
        assert.equal(named(mail), today, mail.to);
        assert.ok(!mail.text.includes(old[0]!), mail.to);
      }
      // The day each mail names is the day the rule holds the place
      // through, and the founder's ledger holds the words that went.
      for (const id of ["quota", "rate"]) {
        assert.equal(await ruleDay(pool, id), today, id);
        const ledger = (
          await pool.query<{ body: string; status: string }>(
            "SELECT body,status FROM amp_acquisition_messages WHERE user_id=$1 AND intent_key LIKE 'study-place-notice-%'",
            [id],
          )
        ).rows;
        assert.equal(ledger.length, 1);
        assert.equal(ledger[0]!.status, "sent");
        assert.ok(ledger[0]!.body.includes(`held until ${today}`), id);
        assert.ok(!ledger[0]!.body.includes(old[0]!), id);
      }
    }),
);

test(
  "a mail whose earlier try has no answer goes again only with the same words: words gone stale are not sent, and the account is told afresh",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      // The provider gave no answer: it may or may not have taken it.
      const keys: string[] = [];
      const silent: Transport = async (_mail, key) => {
        keys.push(key);
        return null;
      };
      const unclear = await run(pool, {}, silent);
      assert.deepEqual([unclear.mail.length, unclear.unclear], [1, 1]);
      // Tried again within the day with the same words, under the same
      // key: still no answer.
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=now() WHERE stage LIKE 'study-place-%'",
      );
      const same = await run(pool, {}, silent);
      assert.equal(same.unclear, 1);
      assert.equal(same.mail[0]!.text, unclear.mail[0]!.text);
      assert.equal(keys[0], keys[1]);
      // By the next try the words would name another day (they were
      // written the day before): not sent.
      const old = await staleWords(pool, "a", 1);
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=now() WHERE stage LIKE 'study-place-%'",
      );
      const stale = await run(pool);
      assert.equal(stale.mail.length, 0);
      assert.deepEqual(stale.stopped, { "words-changed": 1 });
      assert.deepEqual(await stages(pool, "a"), ["notice:words-changed"]);
      // The notice closes unsent, and the next is a notice of its own
      // with today's words.
      assert.equal((await run(pool)).closed, 1);
      assert.equal((await notices(pool, "a"))[0]!.closed_reason, "unsent");
      const fresh = await run(pool);
      assert.deepEqual([fresh.noticed, fresh.sent], [1, 1]);
      assert.equal(
        named(fresh.mail[0]!),
        placeDate(dayIn(new Date(Date.now() + 14 * DAY), null)),
      );
      assert.notEqual(named(fresh.mail[0]!), old);
      assert.equal(await ruleDay(pool, "a"), named(fresh.mail[0]!));
    }),
);

test(
  "fresh notices are bounded: a reminder the provider always refuses means two notices, then no more; the place stays and the report says why",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      await member(pool, "fine", 60);
      const sent: string[] = [];
      let lapsed = 0;
      let stuck = 0;
      // Half a year, a run a day; the provider refuses every reminder to
      // one of the two.
      for (let day = 0; day < 180; day++) {
        const result = await run(pool, {}, async (mail) =>
          mail.to === "a@example.com" && /held until/.test(mail.subject)
            ? { stopped: "provider-422" }
            : { accepted: `re_${randomUUID()}` },
        );
        for (const mail of result.mail)
          if (mail.to === "a@example.com")
            sent.push(
              `${day}:${/held until/.test(mail.subject) ? "reminder" : mail.subject.startsWith("Keep") ? "notice" : "lapsed"}`,
            );
        lapsed += result.lapsed;
        stuck = result.stuck;
        await pass(pool, 1);
      }
      // The other account lapsed as told; this one never, and after its
      // second notice ran out nobody wrote to it again.
      assert.equal(lapsed, 1);
      assert.equal((await notices(pool, "fine"))[0]!.lapsed, true);
      assert.deepEqual(
        sent.map((entry) => entry.split(":")[1]),
        ["notice", "reminder", "notice", "reminder"],
      );
      assert.deepEqual(
        (await notices(pool, "a")).map(({ closed_reason }) => closed_reason),
        Array(PLACE_EXPIRED_NOTICES).fill("expired"),
      );
      assert.equal(await holds(pool, "a"), true);
      assert.equal(stuck, 1);
      assert.deepEqual(
        decidePlace(
          (await readPlaces(pool, STUDY, { accountId: account("a") }))[0]!,
        ),
        { action: "stuck", reason: "reminder-provider-422" },
      );
      const report = await placeReport(pool, STUDY);
      assert.deepEqual(report.stuck, { "reminder-provider-422": 1 });
      assert.equal(report.accountedFor, true);
      assert.deepEqual(
        [report.notice.mail, report.toTellAgain, report.lapse],
        [0, 0, 0],
      );
      // No screen names a day for it.
      assert.equal((await studyState(pool, account("a")))?.place, undefined);
      // Practice ends it: active now, and told again when quiet again.
      await answer(pool, await learner(pool, "a"), 1);
      assert.equal(await due(pool, "a"), "active");
      assert.deepEqual((await placeReport(pool, STUDY)).stuck, {});
      await pass(pool, 16);
      assert.equal(await due(pool, "a"), "notice");
    }),
);

test(
  "the report says beforehand how many accounts the brake alone would send a second notice: 180 places due the same day, 175 lapse in their week, 5 are told again",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const ids = Array.from({ length: 180 }, (_, i) => `m${i}`);
      for (const id of ids) await member(pool, id, 60);
      // Before anyone is told: a week of the brake lets 175 through.
      const before = await placeReport(pool, STUDY);
      assert.equal(before.notice.mail, 180);
      assert.equal(before.lapseCap.secondNotice, 5);
      const all = { actions: 400, mails: 400 };
      const count = (mail: FollowupMail[], start: string) =>
        mail.filter(({ subject }) => subject.startsWith(start)).length;
      assert.equal(count((await run(pool, all)).mail, "Keep your place"), 180);
      assert.equal((await placeReport(pool, STUDY)).lapseCap.secondNotice, 5);
      await pass(pool, 12);
      assert.equal((await run(pool, all)).reminded, 180);
      // A run at the moment the named day is over everywhere, then one a
      // day: 25 each, for the seven days a notice can lapse in.
      const decision = decidePlace(
        (await readPlaces(pool, STUDY, { accountId: account("m0") }))[0]!,
      ) as { day: string };
      await pass(
        pool,
        (dayOverEverywhere(decision.day).getTime() - Date.now()) / DAY + 0.01,
      );
      let lapsed = 0;
      for (let day = 0; day < PLACE_LAPSE_WINDOW_DAYS; day++) {
        const forecast = (await placeReport(pool, STUDY)).lapseCap;
        assert.equal(forecast.secondNotice, 5, `day ${day}`);
        const result = await run(pool, all);
        assert.equal(result.lapsed, PLACE_LAPSES_PER_DAY, `day ${day}`);
        lapsed += result.lapsed;
        await pass(pool, 1);
      }
      assert.equal(lapsed, 175);
      // The week is over: the five that never got their turn are void,
      // and are told again with a date of their own.
      const void_ = await run(pool, all);
      assert.deepEqual([void_.lapsed, void_.closed], [0, 5]);
      const again = await run(pool, all);
      assert.equal(again.noticed, 5);
      assert.equal(count(again.mail, "Keep your place"), 5);
      const twice = (
        await pool.query(
          `SELECT count(*)::int AS n FROM (SELECT account_id FROM amp_study_place_notices
             GROUP BY account_id HAVING count(*)>1) t`,
        )
      ).rows[0].n;
      assert.equal(twice, 5);
      assert.equal((await placeReport(pool, STUDY)).lapseCap.secondNotice, 0);
    }),
);

test(
  "switched off for 28 days after the notices went, then on: nobody lapses, no screen names a past day, and each account is told afresh",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      await member(pool, "first", 60, FIRST_CONSENT_VERSION);
      const told = await run(pool);
      assert.equal(told.noticed, 2);
      const day = (await studyState(pool, account("a")))?.place;
      assert.ok(day && "held" in day);
      // The job stops altogether: within hours the screens stop naming a
      // day, since nothing would lapse on it.
      await sinceLastRun(pool, 3);
      assert.equal((await studyState(pool, account("a")))?.place, undefined);
      await sinceLastRun(pool, 0);
      assert.ok((await studyState(pool, account("a")))?.place);
      // Off: a run that finds the stage off stops the screens at once.
      assert.equal((await run(pool, { on: false })).state, "off");
      assert.equal((await studyState(pool, account("a")))?.place, undefined);
      assert.equal((await placeReport(pool, STUDY)).lastRun, null);
      await pass(pool, 28);
      assert.equal((await run(pool, { on: false })).state, "off");
      for (const id of ["a", "first"])
        assert.equal(
          (await studyState(pool, account(id)))?.place,
          undefined,
          id,
        );
      // The report says what switching on would do: nobody lapses.
      const report = await placeReport(pool, STUDY);
      assert.deepEqual(
        [report.lapse, report.toTellAgain, report.reminder],
        [0, 1, 1],
      );
      // On again. The first run lapses nobody: the 14-day notice is void
      // (its days to lapse ran out), and the 30-day one is in its last
      // days with no reminder sent, so it is reminded.
      const on = await run(pool);
      assert.deepEqual([on.lapsed, on.closed, on.reminded], [0, 1, 1]);
      assert.equal((await notices(pool, "a"))[0]!.closed_reason, "expired");
      for (const id of ["a", "first"])
        assert.equal(await holds(pool, id), true, id);
      // The reminder names a day at least two days on, and that is the day
      // the screens say.
      const reminder = on.mail.find((mail) => mail.to === "first@example.com")!;
      const inTwo = dayIn(new Date(Date.now() + 2 * DAY), null);
      assert.deepEqual((await studyState(pool, account("first")))?.place, {
        held: inTwo,
      });
      assert.ok(reminder.subject.includes(placeDate(inTwo)), reminder.subject);
      // The next run tells the first account afresh, with a date of its
      // own at least 14 days out.
      const afresh = await run(pool);
      assert.deepEqual([afresh.noticed, afresh.lapsed, afresh.sent], [1, 0, 1]);
      const fresh = dayIn(new Date(Date.now() + 14 * DAY), null);
      assert.ok(
        afresh.mail[0]!.text.includes(
          `Your place is held until ${placeDate(fresh)}.`,
        ),
      );
      assert.deepEqual((await studyState(pool, account("a")))?.place, {
        held: fresh,
      });
      assert.deepEqual(await stages(pool, "a"), ["notice:sent", "notice:sent"]);
      // And a run a day later still lapses nobody.
      await pass(pool, 1);
      assert.equal((await run(pool)).lapsed, 0);
    }),
);

test(
  "no lapse without the reminder: the job down past the named day reminds first, naming a later day; a reminder that never goes voids the notice",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      await member(pool, "b", 60);
      assert.equal((await run(pool)).noticed, 2);
      // No run for sixteen days: the named day is over everywhere, and no
      // reminder went.
      await pass(pool, 16);
      assert.equal(await due(pool, "a"), "remind");
      // One reminder goes; the other is queued and stays unsent.
      const late = await run(pool, { mails: 1 });
      assert.deepEqual([late.lapsed, late.reminded, late.sent], [0, 2, 1]);
      const sent = late.mail[0]!.to.split("@")[0]!;
      const unsent = sent === "a" ? "b" : "a";
      const named = dayIn(new Date(Date.now() + 2 * DAY), null);
      assert.equal(
        late.mail[0]!.subject,
        `Your study place is held until ${placeDate(named)}`,
      );
      assert.deepEqual((await studyState(pool, account(sent)))?.place, {
        held: named,
      });
      // A day on: not yet. Four days on: the reminded place lapses, the
      // other does not.
      await pass(pool, 1);
      assert.equal((await run(pool, { mails: 0 })).lapsed, 0);
      await pass(pool, 3);
      const lapsed = await run(pool, { mails: 0 });
      assert.equal(lapsed.lapsed, 1);
      assert.equal((await notices(pool, sent))[0]!.lapsed, true);
      assert.equal((await notices(pool, unsent))[0]!.lapsed, false);
      assert.equal(await holds(pool, unsent), true);
      // Its reminder is too late to send now, and stops; the notice's days
      // to lapse run out, and the account is told afresh.
      await pass(pool, 3);
      const void_ = await run(pool);
      assert.deepEqual([void_.lapsed, void_.closed], [0, 1]);
      assert.equal((await notices(pool, unsent))[0]!.closed_reason, "expired");
      const afresh = await run(pool);
      assert.deepEqual([afresh.noticed, afresh.lapsed], [1, 0]);
      assert.equal(await holds(pool, unsent), true);
      const kinds = await stages(pool, unsent);
      assert.equal(kinds.filter((kind) => kind === "notice:sent").length, 2);
      assert.ok(!kinds.includes("reminder:sent"));
    }),
);

test(
  "a last reminder held back by other mail waits and goes late, naming a later day; the place does not lapse meanwhile",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      assert.equal((await run(pool)).noticed, 1);
      await pass(pool, 12);
      // Five messages from us in the last 14 days, by hand.
      for (let n = 0; n < 5; n++)
        await pool.query(
          `INSERT INTO amp_acquisition_messages(id,user_id,purpose,intent_key,sender,recipient,subject,body,content_hash,draft_id,
             status,approved_at,approval_reference,claimed_at,claim_id,channel,sent_at,provider_message_id,provider_thread_id)
           VALUES(gen_random_uuid(),'a','followup',$1,'founder@example.com','a@example.com','Hello','By hand',$2,$1,
             'sent',now(),'test',now(),gen_random_uuid(),'gmail',now()-make_interval(days=>$3::int),$1,$1)`,
          [`hand-${n}`, "0".repeat(64), n + 4],
        );
      // The reminder is queued and waits: it is not cancelled.
      const crowded = await run(pool);
      assert.deepEqual([crowded.reminded, crowded.sent], [1, 0]);
      assert.deepEqual(crowded.deferred, { "mail-cap": 1 });
      assert.deepEqual(await stages(pool, "a"), [
        "notice:sent",
        "reminder:queued",
      ]);
      // Past the named day, the reminder still waiting: no lapse.
      await pass(pool, 4);
      const waiting = await run(pool);
      assert.deepEqual([waiting.lapsed, waiting.sent], [0, 0]);
      assert.equal(await holds(pool, "a"), true);
      // The other mail is old now. The reminder goes, and names a day two
      // days on.
      await pool.query(
        "UPDATE amp_acquisition_messages SET sent_at=now()-interval '20 days' WHERE intent_key LIKE 'hand-%'",
      );
      // (It asked again in a day; as if that day's wait were over.)
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=now() WHERE stage LIKE 'study-place-%'",
      );
      const late = await run(pool);
      assert.deepEqual([late.sent, late.lapsed], [1, 0]);
      assert.equal(
        late.mail[0]!.subject,
        `Your study place is held until ${placeDate(dayIn(new Date(Date.now() + 2 * DAY), null))}`,
      );
      await pass(pool, 1);
      assert.equal((await run(pool)).lapsed, 0);
      await pass(pool, 3);
      assert.equal((await run(pool)).lapsed, 1);
    }),
);

test(
  "the brake: 25 lapses in any 24 hours across all runs; the rest wait, and the run says how many",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      // Thirty places due at once (told in the app: no mail to send).
      const ids = Array.from(
        { length: PLACE_LAPSES_PER_DAY + 5 },
        (_, i) => `m${i}`,
      );
      for (const id of ids) await member(pool, id, 60);
      await pool.query(`UPDATE amp_auth_users SET "emailVerified"=false`);
      assert.equal((await run(pool)).noticed, ids.length);
      for (const id of ids) await shown(pool, id);
      await pass(pool, 16);
      const before = await placeReport(pool, STUDY);
      assert.deepEqual(
        [before.lapse, before.lapseCap.waiting],
        [ids.length, 5],
      );
      // Every slice, one run after another, and two at once.
      const first = await run(pool);
      assert.deepEqual([first.lapsed, first.capped], [PLACE_LAPSES_PER_DAY, 5]);
      const more = await Promise.all([run(pool), run(pool), run(pool)]);
      for (const again of more)
        assert.deepEqual([again.lapsed, again.capped], [0, 5]);
      const held = (await Promise.all(ids.map((id) => holds(pool, id)))).filter(
        Boolean,
      ).length;
      // Access runs minutes more for the 25; the 5 are untouched.
      const lapsed = (
        await pool.query(
          "SELECT count(*)::int AS n FROM amp_study_place_notices WHERE lapsed_at IS NOT NULL",
        )
      ).rows[0].n;
      assert.equal(lapsed, PLACE_LAPSES_PER_DAY);
      assert.equal(held, ids.length);
      const after = await placeReport(pool, STUDY);
      assert.deepEqual(after.lapseCap, {
        perDay: PLACE_LAPSES_PER_DAY,
        last24h: PLACE_LAPSES_PER_DAY,
        waiting: 5,
        secondNotice: 0,
      });
      assert.equal(after.lapse, 5);
      // Twenty-three hours on: still the same 24 hours.
      await pass(pool, 23 / 24);
      assert.deepEqual(
        await run(pool).then((r) => [r.lapsed, r.capped]),
        [0, 5],
      );
      // The next day the rest go.
      await pass(pool, 2 / 24);
      assert.deepEqual(
        await run(pool).then((r) => [r.lapsed, r.capped]),
        [5, 0],
      );
    }),
);

test(
  "the operator's hold stops notices, reminders, lapses and the banner at once, and the report says so; released, the rule goes on",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await atItsLastInstant(pool, "due");
      await pass(pool, 2);
      assert.equal(await due(pool, "due"), "lapse");
      await member(pool, "new", 60);
      const hold = await runPipelineCommand(pool, {
        action: "hold-study-places",
        reason: "a count looks wrong",
      });
      assert.deepEqual(hold.result, { studyPlaces: "held" });
      // Twice is once.
      assert.equal(
        (
          await runPipelineCommand(pool, {
            action: "hold-study-places",
            reason: "again",
          })
        ).replay,
        true,
      );
      const stopped = await run(pool);
      assert.equal(stopped.state, "held");
      assert.deepEqual(
        [
          stopped.read,
          stopped.noticed,
          stopped.reminded,
          stopped.lapsed,
          stopped.sent,
        ],
        [0, 0, 0, 0, 0],
      );
      // A run already past its first read stops too: each act looks again.
      assert.equal(await lapsePlace(pool, STUDY, account("due")), false);
      assert.equal(await holds(pool, "due"), true);
      assert.equal((await notices(pool, "due"))[0]!.lapsed, false);
      // No screen names a day while nothing can lapse.
      assert.equal((await studyState(pool, account("due")))?.place, undefined);
      const report = await placeReport(pool, STUDY);
      assert.equal(report.held, true);
      assert.ok(report.heldSince);
      // Released: the rule goes on.
      await runPipelineCommand(pool, {
        action: "release-study-places",
        reason: "counted again",
      });
      assert.equal((await placeReport(pool, STUDY)).held, false);
      const on = await run(pool);
      assert.equal(on.state, "on");
      assert.deepEqual([on.lapsed, on.noticed], [1, 1]);
    }),
);

test(
  "the provider's daily quota: the rule's mail stops for the day at half the free plan's day, and when the quota is spent, and says so",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      for (const id of ["a", "b", "c", "d"]) await member(pool, id, 60);
      // The free plan says how much of its day is used with each send.
      let used = PLACE_PLAN_SHARE - 2;
      const free: Transport = async () => ({
        accepted: `re_${randomUUID()}`,
        dailyUsed: ++used,
      });
      const first = await run(pool, {}, free);
      // Two went: the second found the day at the lane's share.
      assert.deepEqual(
        [first.noticed, first.sent, first.mailPaused],
        [4, 2, true],
      );
      const paused = first.logged.map((line) => JSON.parse(line));
      assert.equal(paused.length, 1);
      assert.deepEqual(
        [paused[0].event, paused[0].severity, paused[0].reason, paused[0].used],
        ["study-place-mail-paused", "WARNING", "free-plan-share", 50],
      );
      assert.match(paused[0].until, /T00:00:00\.000Z$/);
      // Later runs that day send nothing, and say nothing more.
      const later = await run(pool, {}, free);
      assert.deepEqual(
        [later.sent, later.mailPaused, later.logged.length],
        [0, true, 0],
      );
      // The provider's next day: the quota spent by other mail before the
      // lane's first send. The mail is not lost, and the run fails loudly.
      await pool.query(
        "UPDATE amp_study_place_lane SET mail_paused_until=now()-interval '1 second'",
      );
      const spent = await run(pool, {}, async () => ({ limited: "quota" }));
      assert.deepEqual(
        [spent.sent, spent.failed, spent.mailPaused],
        [0, true, true],
      );
      assert.deepEqual(spent.deferred, { "provider-quota-limit": 1 });
      assert.deepEqual(
        spent.logged.map((line) => JSON.parse(line).severity),
        ["ERROR"],
      );
      // A paid plan reports no daily use: the rest go.
      await pool.query(
        "UPDATE amp_study_place_lane SET mail_paused_until=now()-interval '1 second'",
      );
      await pass(pool, 0.1);
      const paid = await run(pool);
      assert.deepEqual([paid.sent, paid.mailPaused], [2, false]);
      // Unsent notices never start anyone's days.
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM amp_study_place_notices WHERE noticed_at IS NOT NULL",
          )
        ).rows[0].n,
        4,
      );
    }),
);

test(
  "an account that bought access after a lapse is not asked to take a place back",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      await lapse(pool, "a");
      const lapsed = (await studyState(pool, account("a")))?.place;
      assert.ok(lapsed && "lapsed" in lapsed);
      await pool.query(
        `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,campaign,covers,account_id,activated_at,ends_at)
         VALUES(gen_random_uuid(),'a@example.com',12,'manual','test:paid','test','family',$1,now(),now()+interval '300 days')`,
        [account("a")],
      );
      assert.equal((await studyState(pool, account("a")))?.place, undefined);
    }),
);

test(
  "an answer between the read and the lapse keeps the place: the lapse decides again under the account's lock",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await atItsLastInstant(pool, "a");
      await pass(pool, 2);
      const child = await learner(pool, "a");
      // The run read the place as due...
      assert.equal(await due(pool, "a"), "lapse");
      // ...and a child answered before the lapse was made.
      await answer(pool, child, 1);
      assert.equal(await lapsePlace(pool, STUDY, account("a")), false);
      assert.equal((await notices(pool, "a"))[0]!.lapsed, false);
      assert.equal(await holds(pool, "a"), true);
      const gift = (
        await pool.query(
          "SELECT ends_at FROM amp_access_gifts WHERE account_id=$1 AND source='research'",
          [account("a")],
        )
      ).rows[0];
      assert.equal(gift.ends_at.getTime(), STUDY_ACCESS_ENDS.getTime());
      // Without the answer the same call lapses it: the test's other half.
      await atItsLastInstant(pool, "b");
      await pass(pool, 2);
      assert.equal(await lapsePlace(pool, STUDY, account("b")), true);
      assert.equal((await notices(pool, "b"))[0]!.lapsed, true);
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
