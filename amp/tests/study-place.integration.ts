/** The place rule over a real database (docs/research-join.md, "Keeping a
 * place"): off until switched on; who is told and when; the first members'
 * 30 days; practice after a notice; who is left alone; an account with no
 * confirmed address; an account that stopped the optional mail; a notice
 * held back by other mail; the lapse and what it leaves; taking a place
 * back, through the cap; an educator's class; and the counts report. */
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import Fastify from "fastify";
import { Pool } from "pg";
import { STUDY_ACCESS_ENDS } from "../src/access-grants/contracts.js";
import { migrate } from "../scripts/migrate.js";
import { runPipelineCommand } from "../src/acquisition/pipeline.js";
import { deleteAccount } from "../src/account/delete-account.js";
import {
  approve,
  createApproval,
  mailedApprovalUrl,
  openApproval,
  removeApproval,
} from "../src/family/approvals.js";
import { ensureFamilyClass } from "../src/family/family-class.js";
import { FamilyRepository } from "../src/family/repository.js";
import { purgeExpiredPrivacyRecords } from "../src/family/retention.js";
import {
  inviteSecondParent,
  removeSecondParent,
} from "../src/family/second-parent.js";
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
import { purgeInactiveLearners } from "../src/privacy/retention.js";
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
  quietSince,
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
import { applyRoster } from "../src/schools/reconcile.js";
import { SchoolRepository } from "../src/schools/repository.js";
import { removeDemoOrg } from "../src/schools/demo/remove.js";
import { eraseBatch } from "../src/schools/privacy.js";
import { removeStudent, setStudentClasses } from "../src/schools/roster.js";
import { absorbLiveTrial } from "../src/server/absorb-trial.js";
import { PostgresRepository } from "../src/server/repository.js";
import { oneRosterRows } from "../src/schools/sources/oneroster.js";
import {
  acceptInvite,
  endStaff,
  mailedInviteUrl,
  setStaffClasses,
} from "../src/schools/staff.js";
import { oneRosterFixture } from "./fixtures/oneroster.js";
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
    `UPDATE amp_study_place_notices SET created_at=created_at-$1::interval,
       noticed_at=noticed_at-$1::interval,reminded_at=reminded_at-$1::interval,lapsed_at=lapsed_at-$1::interval,
       restored_at=restored_at-$1::interval,closed_at=closed_at-$1::interval`,
    `UPDATE amp_parent_followup_outbox SET accepted_at=accepted_at-$1::interval,available_at=available_at-$1::interval,
       send_by=send_by-$1::interval,first_dispatch_at=first_dispatch_at-$1::interval,moment_at=moment_at-$1::interval`,
    "UPDATE amp_acquisition_messages SET sent_at=sent_at-$1::interval,claimed_at=claimed_at-$1::interval",
    // A removal happened that long ago too: the privacy log's line and the
    // roster's tombstone.
    "UPDATE amp_privacy_events SET occurred_at=occurred_at-$1::interval,expires_at=expires_at-$1::interval",
    "UPDATE amp_people SET deleted_at=deleted_at-$1::interval WHERE deleted_at IS NOT NULL",
    "UPDATE amp_study_place_lane SET mail_paused_until=mail_paused_until-$1::interval",
    // A roster import that wrote an end date ran that long ago too.
    "UPDATE amp_enrollments SET end_recorded_at=end_recorded_at-$1::interval WHERE end_recorded_at IS NOT NULL",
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
      // The one sentence about practice names no day; the rule counts the
      // quiet from the last answer.
      assert.ok(
        first.mail[0]!.text.includes(
          "\n\nNobody on your account has practiced in AMP in the last two weeks.\n\n",
        ),
      );
      assert.ok(!first.mail[0]!.text.includes(month(last)));
      assert.equal(
        dayIn(
          quietSince(
            (await readPlaces(pool, STUDY, { accountId: account("a") }))[0]!,
          ),
          zone,
        ),
        last,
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
        "template:study-place-notice-v2",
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
      // Never practiced: the same sentence, and the quiet counted from
      // the day it took its place, 60 days ago.
      assert.ok(
        to("now@example.com").text.includes(
          "Nobody on your account has practiced in AMP in the last two weeks.",
        ),
      );
      assert.equal(
        dayIn(
          quietSince(
            (await readPlaces(pool, STUDY, { accountId: account("now") }))[0]!,
          ),
          null,
        ),
        dayIn(new Date(Date.now() - 60 * DAY), null),
      );
      for (const mail of told.mail)
        assert.doesNotMatch(mail.text, /practiced yet|last practiced/);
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
      // And it lapses on the second notice's days, not the first's. The
      // reminder goes a day late and so names the day two days after it;
      // four days after it that day is over everywhere, at any hour (three
      // days after it is not, from 05:00 to 12:00 UTC).
      await pass(pool, 13);
      const near = await run(pool);
      assert.deepEqual([near.lapsed, near.reminded], [0, 1]);
      await pass(pool, 4);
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
      // It saw the card that named the day: told, with no note to wait for.
      const after = await placeReport(pool, STUDY);
      assert.deepEqual([after.lapsed, after.lapsedUntold], [1, {}]);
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
      // Its 14 days run from this send: 13 days on, held and reminded (a
      // day late, so the reminder names the day two days after it); 17,
      // with that day over everywhere at any hour, lapsed.
      await pass(pool, 13);
      const near = await run(pool);
      assert.deepEqual([near.lapsed, near.reminded], [0, 1]);
      await pass(pool, 4);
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

/** Where the fixture school is: its educator's days are named there, an
 * hour behind the US Eastern of an account with no zone of its own. */
const CLASS_ZONE = "America/Chicago";
const classInput = () => ({
  requestId: randomUUID(),
  schoolName: "Fixture School",
  className: "Math",
  timezone: CLASS_ZONE,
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
        told.mail[0]!.text.includes(
          "Nobody in your class has practiced in AMP in the last two weeks.",
        ),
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
      // Another family's child, taken into the tutor's group the way the
      // product does it: the tutor's link, the parent's approval.
      const pupil = await approved(pool, "tutor", "elsewhere");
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
      assert.ok(
        mail.text.includes(
          "Nobody in your class has practiced in AMP in the last two weeks.",
        ),
      );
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
            "study-place-notice-v2": true,
            "study-place-reminder-v2": true,
            "study-place-lapsed-v2": true,
          },
          ready: true,
          taken: 4,
          holding: 4,
          active: 1,
          heldByRemoval: 0,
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
          removedSinceNotice: 0,
          lapsedUntold: {},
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
        // the account again. After the third it waits, and the report
        // says so before the run closes it.
        const next = await placeReport(pool, STUDY);
        assert.deepEqual(
          [next.toTellAgain, next.waiting],
          attempt < PLACE_NOTICE_TRIES ? [1, {}] : [0, { unsent: 1 }],
          `try ${attempt}`,
        );
        assert.equal(next.accountedFor, true);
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
      // The wait after a try without an answer is over (worker.ts
      // `settleRow`). Only the mail's time moves: with the account's moved
      // back by hours, the day its quiet time began is another one for
      // those hours after midnight US Eastern, and a mail whose words
      // changed since the try without an answer does not go.
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=now() WHERE stage LIKE 'study-place-%'",
      );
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

/** Every table of this schema and how many rows each holds: what a deletion
 * leaves is compared whole, so a table or a row the rule might add shows. */
const tables = async (pool: Pool) =>
  Object.fromEntries(
    (
      await pool.query<{ name: string; n: number }>(
        `SELECT c.relname AS name,(xpath('/row/n/text()',query_to_xml(format('SELECT count(*) AS n FROM %I',c.relname),false,true,'')))[1]::text::int AS n
         FROM pg_class c WHERE c.relnamespace=current_schema()::regnamespace AND c.relkind='r' ORDER BY 1`,
      )
    ).rows.map(({ name, n }) => [name, n]),
  );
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
/** The mail's one sentence about practice. */
const nobody = (mail?: FollowupMail) =>
  mail?.text.match(/Nobody [^.]*\./g)?.join(" ");
/** That sentence. It names no day: a mail is kept after a learner's data
 * is gone, and the day of a last answer would be the learner's. */
const quietWords = (who: string) =>
  `Nobody ${who} has practiced in AMP in the last two weeks.`;
/** For how many days the rule counts the account quiet, to a tenth: an
 * instant, so no zone and no hour of the day changes it. */
const quietDays = async (pool: Pool, id: string) =>
  Math.round(
    (hoursAgo(
      quietSince(
        (await readPlaces(pool, STUDY, { accountId: account(id) }))[0]!,
      ),
    ) /
      24) *
      10,
  ) / 10;
const daysSince = (at: Date | null) =>
  Math.round((hoursAgo(at) / 24) * 10) / 10;
/** Every export line of the account. */
async function exported(pool: Pool, id: string) {
  let out = "";
  for await (const line of new FamilyRepository(pool, false).export(
    account(id),
  ))
    out += line;
  return out;
}
/** Every time the product still holds anywhere, as text, after a deletion:
 * none of them may be an answer's. */
const everyTime = async (pool: Pool) =>
  (
    await pool.query<{ found: string }>(
      `SELECT string_agg((xpath('/table',query_to_xml(format('SELECT * FROM %I',c.relname),false,false,'')))[1]::text,' ') AS found
       FROM pg_class c WHERE c.relnamespace=current_schema()::regnamespace AND c.relkind='r'
         AND c.relname NOT IN ('amp_attempts','amp_instances')`,
    )
  ).rows[0]!.found;
/** An instant as the database writes it in XML, to the millisecond. */
const stamp = (at: Date) => at.toISOString().slice(0, 23);
const approvalKeys = {
  secret: randomBytes(32).toString("base64url"),
  origin: "https://amp.example.com",
};
/** The family's class, made the way the product makes it. */
const familyClass = (pool: Pool, id: string, withoutChildren = true) =>
  new FamilyRepository(pool, false).transaction(account(id), (client) =>
    ensureFamilyClass(client, pool, account(id), {
      converting: false,
      withoutChildren,
    }),
  );
/** Another family's child in tutor `tutor`'s class, the product's way: the
 * tutor's link, the parent opening it, the parent's approval. */
async function approved(pool: Pool, tutor: string, family: string) {
  await familyClass(pool, tutor);
  await signup(pool, family);
  const link = await createApproval(pool, approvalKeys, account(tutor), {
    parentEmail: `${family}@example.com`,
  });
  await openApproval(pool, approvalKeys, account(family), {
    token: new URL(mailedApprovalUrl(approvalKeys, link.id)).hash
      .slice(1)
      .split(/[.~&:]/)[0],
  });
  const child = await approve(pool, account(family), link.id, {
    name: "Rosa",
    birthYear: 2008,
  });
  return { approvalId: link.id, learnerId: child.learnerId };
}
/** A school class the account started, with one student. */
async function classroom(pool: Pool, id: string) {
  const schools = new SchoolRepository(pool);
  const school = await startSchoolClass(schools, account(id), classInput());
  const student = await schools.provisionStudent(school.orgId, {
    givenName: "Ada",
    classId: school.classId,
  });
  return { schools, ...school, student };
}
const answeredAt = async (pool: Pool, learnerId: string) =>
  (
    await pool.query<{ at: Date }>(
      "SELECT max(created_at) AS at FROM amp_attempts WHERE learner_id=$1",
      [learnerId],
    )
  ).rows[0]!.at;

test(
  "a parent removes a child who practiced: the removal itself counts, on its own day, and nothing of an answer is kept anywhere",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const families = new FamilyRepository(pool, false);
      await member(pool, "a", 60);
      const child = await learner(pool, "a");
      await answer(pool, child, 3, "5 days");
      const answered = await answeredAt(pool, child);
      assert.ok(Math.abs(hoursAgo(await lastAt(pool, "a")) - 120) < 1);
      // The parent removes the profile, the way the product does it: the
      // child's problems and answers go.
      await families.deleteLearning(account("a"), child);
      assert.equal(await answers(pool, child), 0);
      // The rule reads the removal, as the product already records it for
      // the account: now, not the answer's time, which is nowhere.
      assert.ok(hoursAgo(await lastAt(pool, "a")) < 0.1);
      assert.doesNotMatch(await everyTime(pool), new RegExp(stamp(answered)));
      assert.doesNotMatch(await exported(pool, "a"), /place-practice/);
      assert.equal(await due(pool, "a"), "active");
      const result = await run(pool);
      assert.deepEqual([result.noticed, result.sent], [0, 0]);
      // Sixteen days after the removal the account is told. The mail says
      // nobody has practiced since that day, which is true; it does not
      // say when anyone practiced, or that nobody has.
      await pass(pool, 16);
      const removed = (await lastAt(pool, "a"))!;
      const told = await run(pool);
      assert.equal(told.noticed, 1);
      assert.equal(nobody(told.mail[0]), quietWords("on your account"));
      assert.equal(daysSince(removed), 16);
      assert.doesNotMatch(told.mail[0]!.text, /practiced yet|last practiced/);
      assert.ok(
        told.mail[0]!.text.includes(
          `held until ${placeDate(dayIn(new Date(Date.now() + 14 * DAY), null))}.`,
        ),
      );
      // The record of a removal is the privacy log's, and goes with it
      // after 90 days: nothing about a removed child is kept without end.
      await pass(pool, 75);
      await purgeExpiredPrivacyRecords(pool);
      assert.equal(await lastAt(pool, "a"), null);
    }),
);

test(
  "practiced, removed, stopped sharing and joined again, or removed before joining: the mail says since the day the place was taken, never that nobody has practiced",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const families = new FamilyRepository(pool, false);
      await member(pool, "a", 60);
      const child = await learner(pool, "a");
      await answer(pool, child, 5, "40 days");
      await pass(pool, 3);
      await families.deleteLearning(account("a"), child);
      // One who practiced and removed the learner before ever joining.
      await signup(pool, "b");
      const early = await learner(pool, "b");
      await answer(pool, early, 2, "9 days");
      await families.deleteLearning(account("b"), early);
      await pass(pool, 3);
      await stopSharing(families, account("a"));
      for (const id of ["a", "b"]) {
        const joined = await joinStudy(families, account(id), {
          application: parent,
          consent: agree,
        });
        assert.equal(joined.full, false);
      }
      await pass(pool, 17);
      const told = await run(pool);
      assert.equal(told.noticed, 2);
      for (const mail of told.mail) {
        assert.equal(nobody(mail), quietWords("on your account"));
        assert.doesNotMatch(mail.text, /practiced yet|last practiced/);
      }
    }),
);

test(
  "merged while off, a deletion does what it did before: the same rows for an account in the study as for one outside it, no new table, and the rule off reads nothing",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const families = new FamilyRepository(pool, false);
      assert.equal(
        (
          await pool.query(
            "SELECT to_regclass('amp_study_place_practice') AS t",
          )
        ).rows[0].t,
        null,
      );
      await member(pool, "in", 60);
      await signup(pool, "out");
      const made: Record<string, Record<string, number>> = {};
      for (const id of ["in", "out"]) {
        const child = await learner(pool, id);
        await answer(pool, child, 1, "1 day");
        const before = await tables(pool);
        await families.deleteLearning(account(id), child);
        const after = await tables(pool);
        made[id] = Object.fromEntries(
          Object.keys(after)
            .filter((name) => after[name] !== before[name])
            .map((name) => [name, after[name]! - before[name]!]),
        );
      }
      // One line in the privacy log each, as on main, and what went.
      // The member's child also had a line among the study's
      // participants, which goes with the child, as it did.
      assert.equal(made.in!.amp_privacy_events, 1);
      assert.deepEqual(made.in, {
        ...made.out,
        amp_research_participants: -1,
      });
      assert.deepEqual(
        (
          await pool.query(
            `SELECT account_id,action,learner_id IS NOT NULL AS learner,affected_learners
             FROM amp_privacy_events WHERE action LIKE '%deleted' ORDER BY account_id`,
          )
        ).rows,
        ["in", "out"].map((id) => ({
          account_id: account(id),
          action: "learner.learning-deleted",
          learner: true,
          affected_learners: 1,
        })),
      );
      // Off: nothing of the rule's is read or written.
      const off = await run(pool, { on: false });
      assert.equal(off.state, "off");
      assert.equal(off.mail.length, 0);
      for (const table of ["amp_study_place_notices", "amp_study_place_lane"])
        assert.equal(
          (await pool.query(`SELECT 1 FROM ${table}`)).rowCount,
          0,
          table,
        );
    }),
);

test(
  "a family deletes all of its learning data: its own place and its tutor's count the deletion's day, and neither the tutor's records nor the export hold the child's answer time",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const families = new FamilyRepository(pool, false);
      await member(pool, "t", 60, researchConsent.version, "educator");
      const { learnerId } = await approved(pool, "t", "f");
      await member(pool, "own", 60);
      const child = await learner(pool, "own");
      await answer(pool, learnerId, 1, "9 days");
      await answer(pool, child, 1, "9 days");
      const times = [
        await answeredAt(pool, learnerId),
        await answeredAt(pool, child),
      ];
      await pass(pool, 0.5);
      await families.deleteLearning(account("f"));
      await families.deleteLearning(account("own"));
      for (const id of ["t", "own"]) {
        assert.ok(hoursAgo(await lastAt(pool, id)) < 0.1, id);
        assert.equal(await due(pool, id), "active");
      }
      const left = `${await everyTime(pool)} ${await exported(pool, "t")} ${await exported(pool, "own")}`;
      for (const at of times)
        assert.doesNotMatch(
          left,
          new RegExp(stamp(new Date(at.getTime() - DAY / 2))),
        );
      assert.doesNotMatch(left, /place-practice/);
      // Seventeen days on, the mail dates nothing to the practice: it
      // says since the deletion's day. The tutor still has the class.
      await pass(pool, 17);
      const told = await run(pool);
      assert.equal(told.noticed, 2);
      const to = (id: string) =>
        told.mail.find((mail) => mail.to === `${id}@example.com`);
      assert.equal(nobody(to("own")), quietWords("on your account"));
      assert.equal(await quietDays(pool, "own"), 17);
      assert.equal(nobody(to("t")), quietWords("on your account"));
      assert.equal(await quietDays(pool, "t"), 17);
    }),
);

test(
  "a school removes a student, and a school deletes everything: the class's practice still keeps the educator's place from the removal's day, and no time of the student's stays",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      // Remove student.
      await member(pool, "t", 60, researchConsent.version, "educator");
      const one = await classroom(pool, "t");
      await answer(pool, one.student.learnerId, 2, "3 days");
      // The whole school's deletion.
      await member(pool, "w", 60, researchConsent.version, "educator");
      const all = await classroom(pool, "w");
      await answer(pool, all.student.learnerId, 2, "3 days");
      const times = [
        await answeredAt(pool, one.student.learnerId),
        await answeredAt(pool, all.student.learnerId),
      ];
      await removeStudent(one.schools, one.orgId, one.student.personId, null);
      const org = (
        await pool.query<{ id: string; path: string[]; name: string }>(
          "SELECT id,path,name FROM amp_orgs WHERE id=$1",
          [all.orgId],
        )
      ).rows[0]!;
      const erased = await eraseBatch(
        all.schools,
        { orgId: org.id, path: org.path },
        { confirm: org.name },
        null,
      );
      assert.equal(erased.remaining, 0);
      for (const learnerId of [one.student.learnerId, all.student.learnerId])
        assert.equal(await answers(pool, learnerId), 0);
      const left = `${await everyTime(pool)} ${await exported(pool, "t")} ${await exported(pool, "w")}`;
      for (const at of times) assert.doesNotMatch(left, new RegExp(stamp(at)));
      for (const id of ["t", "w"]) {
        assert.ok(hoursAgo(await lastAt(pool, id)) < 0.1, id);
        assert.equal(await due(pool, id), "active");
      }
      assert.equal((await run(pool)).noticed, 0);
      // Told 16 days after the removal, about the class, by its day.
      await pass(pool, 16);
      const removed = (await lastAt(pool, "t"))!;
      const told = await run(pool);
      assert.equal(told.noticed, 2);
      for (const mail of told.mail)
        assert.equal(nobody(mail), quietWords("in your class"));
      assert.equal(daysSince(removed), 16);
    }),
);

test(
  "the retention job's purge of a learner quiet for two years leaves no time of an answer: only its own, for 90 days",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 900);
      const child = await learner(pool, "a");
      await answer(pool, child, 1, "800 days");
      await pool.query(
        "UPDATE amp_learners SET created_at=now()-interval '900 days' WHERE id=$1",
        [child],
      );
      await pool.query(
        "UPDATE amp_instances SET created_at=now()-interval '800 days' WHERE learner_id=$1",
        [child],
      );
      const answered = await answeredAt(pool, child);
      const purged = await purgeInactiveLearners(pool);
      assert.equal(purged.expiredLearners, 1);
      assert.doesNotMatch(await everyTime(pool), new RegExp(stamp(answered)));
      assert.ok(hoursAgo(await lastAt(pool, "a")) < 0.1);
      await pass(pool, 91);
      await purgeExpiredPrivacyRecords(pool);
      assert.equal(await lastAt(pool, "a"), null);
    }),
);

test(
  "a family deletes its data while the child's tutor, in the study, deletes the account: both finish, as before the rule",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "t", 60, researchConsent.version, "educator");
      const own = await learner(pool, "t");
      await answer(pool, own, 1, "1 day");
      const { learnerId } = await approved(pool, "t", "f");
      await answer(pool, learnerId, 1, "1 day");
      // Holds the family's deletion in the middle of its work.
      const gate = await pool.connect();
      const settle = (work: Promise<unknown>) =>
        work.then(
          () => "ok",
          (error: { code?: string; message: string }) =>
            error.code ?? error.message,
        );
      try {
        await gate.query("BEGIN");
        await gate.query(
          "SELECT 1 FROM amp_instances WHERE learner_id=$1 FOR UPDATE",
          [learnerId],
        );
        const family = settle(
          new FamilyRepository(pool, false).deleteLearning(account("f")),
        );
        await new Promise((done) => setTimeout(done, 500));
        const tutor = settle(
          deleteAccount(pool, {
            accountId: account("t"),
            via: "self",
            commit: true,
          }),
        );
        await new Promise((done) => setTimeout(done, 1000));
        await gate.query("ROLLBACK");
        assert.deepEqual([await family, await tutor], ["ok", "ok"]);
      } finally {
        gate.release();
      }
    }),
);

test(
  "a tutor removes another family's child from the class the day after the child practiced: the place counts from the removal, and lapses no sooner than 30 days after it",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "t", 60, researchConsent.version, "educator");
      const { approvalId, learnerId } = await approved(pool, "t", "f");
      await answer(pool, learnerId, 1, "1 day");
      assert.equal(await due(pool, "t"), "active");
      await removeApproval(pool, account("t"), approvalId);
      // The child's answers are the family's and stay; the class's link to
      // them is gone, and the roster says when.
      assert.equal(await answers(pool, learnerId), 2);
      assert.ok(hoursAgo(await lastAt(pool, "t")) < 0.1);
      assert.equal(await due(pool, "t"), "active");
      let days = 0;
      let lapsed = 0;
      const said: string[] = [];
      for (; days < 45 && !lapsed; days++) {
        const result = await run(pool);
        lapsed = result.lapsed;
        said.push(...result.mail.map((mail) => nobody(mail) ?? mail.subject));
        if (!lapsed) await pass(pool, 1);
      }
      assert.equal(lapsed, 1);
      assert.ok(days - 1 >= 30, `lapsed ${days - 1} days after the removal`);
      // Told on the sixteenth day after the removal, since its day. No
      // class of others now: the words are about the account.
      assert.equal(said[0], quietWords("on your account"));
    }),
);

test(
  "a school's only admin deletes the account, and a family's first parent does: a co-teacher's and a second parent's places count from that day, by a line that holds an account and a time",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const schools = new SchoolRepository(pool);
      // A school with one admin and a second teacher, who is in the study.
      await signup(pool, "admin");
      const school = await classroom(pool, "admin");
      await pool.query("UPDATE amp_orgs SET solo=false WHERE id=$1", [
        school.orgId,
      ]);
      await schools.addStaff({
        orgId: school.orgId,
        role: "admin",
        givenName: "Al",
        accountId: account("admin"),
      });
      await member(pool, "b", 60, researchConsent.version, "educator");
      await schools.addStaff({
        orgId: school.orgId,
        role: "teacher",
        givenName: "Bo",
        accountId: account("b"),
        classId: school.classId,
      });
      await answer(pool, school.student.learnerId, 1, "1 day");
      assert.equal(await due(pool, "b"), "active");
      // A family whose second parent is in the study.
      await signup(pool, "first");
      const child = await learner(pool, "first");
      await familyClass(pool, "first", false);
      await member(pool, "second", 60);
      const invited = await inviteSecondParent(
        pool,
        approvalKeys,
        account("first"),
        { email: "second@example.com" },
      );
      const [token, proof] = new URL(
        mailedInviteUrl(approvalKeys, invited.credentialId),
      ).hash
        .slice(1)
        .split(".");
      await acceptInvite(schools, account("second"), { token, proof });
      await answer(pool, child, 1, "1 day");
      assert.equal(await due(pool, "second"), "active");
      const before = await tables(pool);

      for (const id of ["admin", "first"]) {
        const done = await deleteAccount(pool, {
          accountId: account(id),
          via: "self",
          commit: true,
        });
        assert.equal(done.committed, true);
      }
      assert.equal(
        (await pool.query("SELECT 1 FROM amp_orgs WHERE id=$1", [school.orgId]))
          .rowCount,
        0,
      );
      // What the two deletions left that was not there: one line each, for
      // the adult who lost the place with it.
      const lines = (
        await pool.query(
          `SELECT account_id,action,learner_id,affected_learners,
             (now()-occurred_at)<interval '1 minute' AS now,
             (expires_at-occurred_at)=interval '90 days' AS ninety
           FROM amp_privacy_events ORDER BY account_id`,
        )
      ).rows;
      assert.deepEqual(
        lines.filter(({ action }) => action === "place.removed"),
        ["b", "second"].map((id) => ({
          account_id: account(id),
          action: "place.removed",
          learner_id: null,
          affected_learners: 0,
          now: true,
          ninety: true,
        })),
      );
      const after = await tables(pool);
      assert.equal(after.amp_privacy_events! - before.amp_privacy_events!, 2);
      for (const id of ["b", "second"]) {
        assert.ok(hoursAgo(await lastAt(pool, id)) < 0.1, id);
        assert.equal(await due(pool, id), "active");
      }
      // Told sixteen days on, about the account: neither has a class now.
      await pass(pool, 16);
      const told = await run(pool);
      assert.equal(told.noticed, 2);
      for (const mail of told.mail)
        assert.equal(nobody(mail), quietWords("on your account"));
      for (const id of ["b", "second"])
        assert.equal(await quietDays(pool, id), 16);
      // The line is the account's own: in its export, gone with it.
      assert.match(await exported(pool, "b"), /place\.removed/);
      await deleteAccount(pool, {
        accountId: account("b"),
        via: "self",
        commit: true,
      });
      assert.equal(
        (
          await pool.query(
            "SELECT 1 FROM amp_privacy_events WHERE account_id=$1",
            [account("b")],
          )
        ).rowCount,
        0,
      );
    }),
);

test(
  "a demo place removed records nothing, and a place whose line cannot be written is still removed",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const schools = new SchoolRepository(pool);
      await signup(pool, "admin");
      const school = await classroom(pool, "admin");
      await pool.query("UPDATE amp_orgs SET solo=false WHERE id=$1", [
        school.orgId,
      ]);
      await schools.addStaff({
        orgId: school.orgId,
        role: "admin",
        givenName: "Al",
        accountId: account("admin"),
      });
      await member(pool, "b", 60, researchConsent.version, "educator");
      await schools.addStaff({
        orgId: school.orgId,
        role: "teacher",
        givenName: "Bo",
        accountId: account("b"),
        classId: school.classId,
      });
      // A demo place is nobody's: removed, it writes no line.
      await signup(pool, "guide");
      const demo = await classroom(pool, "guide");
      await schools.addStaff({
        orgId: demo.orgId,
        role: "teacher",
        givenName: "Bo",
        accountId: account("b"),
        classId: demo.classId,
      });
      await pool.query(
        "UPDATE amp_orgs SET demo=true,demo_kind='class',demo_seen_at=now(),created_by=$2 WHERE id=$1",
        [demo.orgId, account("guide")],
      );
      assert.equal(await removeDemoOrg(pool, demo.orgId), true);
      assert.equal(
        (
          await pool.query(
            "SELECT 1 FROM amp_privacy_events WHERE action='place.removed'",
          )
        ).rowCount,
        0,
      );
      // The log refuses the line (as a database not yet migrated would).
      await pool.query(
        `ALTER TABLE amp_privacy_events ADD CONSTRAINT no_place_lines CHECK(action<>'place.removed')`,
      );
      const logged = console.error;
      const errors: unknown[][] = [];
      console.error = (...line: unknown[]) => errors.push(line);
      try {
        const done = await deleteAccount(pool, {
          accountId: account("admin"),
          via: "self",
          commit: true,
        });
        assert.equal(done.committed, true);
      } finally {
        console.error = logged;
      }
      assert.equal(
        (await pool.query("SELECT 1 FROM amp_orgs WHERE id=$1", [school.orgId]))
          .rowCount,
        0,
      );
      assert.match(String(errors[0]?.[0]), /place removal not recorded/);
      assert.equal(
        (
          await pool.query(
            "SELECT 1 FROM amp_privacy_events WHERE action='place.removed'",
          )
        ).rowCount,
        0,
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
      // The school removes the student, and the answers go. For the
      // teacher who has the class the removal counts, on its own day. For
      // the two who had stopped teaching it, it counts no later than when
      // their teaching ended: never less than the answer gave them, and
      // never the answer's own time.
      await removeStudent(schools, school.orgId, student.personId, null);
      assert.ok(hoursAgo(await lastAt(pool, "owner")) < 0.1);
      for (const id of ["leaver", "mover"]) {
        const hours = hoursAgo(await lastAt(pool, id));
        assert.ok(hours > 12 && hours < 60, `${id} ${hours}`);
        assert.equal(await due(pool, id), "active", id);
      }
      assert.equal((await run(pool)).noticed, 0);
      // Told once 16 days have passed since, not before: about the
      // account, for the one who teaches no class now.
      await pass(pool, 13);
      assert.equal((await run(pool)).noticed, 0);
      await pass(pool, 3);
      const told = await run(pool);
      assert.deepEqual(told.mail.map(({ to }) => to).sort(), [
        "leaver@example.com",
        "mover@example.com",
        "owner@example.com",
      ]);
      const words = (to: string) =>
        told.mail.find((mail) => mail.to === to)!.text;
      assert.ok(
        words("leaver@example.com").includes(
          "Nobody on your account has practiced in AMP in the last two weeks.",
        ),
      );
      for (const to of ["mover@example.com", "owner@example.com"])
        assert.ok(
          words(to).includes(
            "Nobody in your class has practiced in AMP in the last two weeks.",
          ),
          to,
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
      // The student is moved to another class, the roster's own way; and
      // the class is archived, as a roster sync archives one whose section
      // is gone (the only thing that archives a class).
      const other = await schools.createClass(school.orgId, { name: "Art" });
      await setStudentClasses(
        schools,
        school.orgId,
        student.personId,
        { classIds: [other.id] },
        null,
      );
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM amp_enrollments WHERE role='student' AND class_id=$1 AND end_on IS NOT NULL",
            [school.classId],
          )
        ).rows[0].n,
        1,
      );
      await pool.query("UPDATE amp_classes SET archived_at=now() WHERE id=$1", [
        school.classId,
      ]);
      assert.ok(Math.abs(hoursAgo(await lastAt(pool, "t")) - 24) < 1);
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
          "Nobody on your account has practiced in AMP in the last two weeks.",
        ),
      );
      assert.ok(
        words(told.mail, "coach@example.com").includes(
          "Nobody on your account has practiced in AMP in the last two weeks.",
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
            `Your place in the AMP study lapsed on ${placeDate(dayIn(new Date(), null))}, after 30 days without practice, and free study access has ended.`,
          ),
        );
        assert.doesNotMatch(note.text, /your class/);
      }
    }),
);

test(
  "an educator whose only class is the family's own is told about the account; taking in another family's child makes it a class",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "e", 60, researchConsent.version, "educator");
      const child = await learner(pool, "e");
      await familyClass(pool, "e", false);
      await answer(pool, child, 1, "20 days");
      const row = async () =>
        (await readPlaces(pool, STUDY, { accountId: account("e") }))[0]!;
      assert.deepEqual(
        [(await row()).educator, (await row()).in_class],
        [true, false],
      );
      const told = await run(pool);
      assert.equal(nobody(told.mail[0]), quietWords("on your account"));
      assert.equal(await quietDays(pool, "e"), 20);
      assert.doesNotMatch(told.mail[0]!.text, /your class/);
      // Another family's child approved into it: a class of others.
      const { approvalId } = await approved(pool, "e", "f");
      assert.equal((await row()).in_class, true);
      // Removed again: the family's own.
      await removeApproval(pool, account("e"), approvalId);
      assert.equal((await row()).in_class, false);
    }),
);

test(
  "a second parent the first removes keeps what the children answered while she was one",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await signup(pool, "first");
      const child = await learner(pool, "first");
      await familyClass(pool, "first", false);
      await member(pool, "second", 60);
      const invited = await inviteSecondParent(
        pool,
        approvalKeys,
        account("first"),
        { email: "second@example.com" },
      );
      const [token, proof] = new URL(
        mailedInviteUrl(approvalKeys, invited.credentialId),
      ).hash
        .slice(1)
        .split(".");
      await acceptInvite(new SchoolRepository(pool), account("second"), {
        token,
        proof,
      });
      await answer(pool, child, 1, "1 hour");
      await removeSecondParent(pool, account("first"));
      await pass(pool, 3);
      await answer(pool, child, 1);
      // The answer before the removal counts; the one after does not.
      assert.ok(Math.abs(hoursAgo(await lastAt(pool, "second")) - 73) < 1);
      assert.equal(await due(pool, "second"), "active");
    }),
);

/** The day a place mail says the place is held until, as it reads. */
/** Whether `text` names the day `day` ("March 2"). Not `includes`: "March
 * 22" holds the letters of "March 2", and a mail that names the 22nd where
 * the old words named the 2nd is right. (That was every 8th of a month for
 * the test below, the whole day.) */
const namesDay = (text: string, day: string) =>
  new RegExp(`${day}(?!\\d)`).test(text);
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
        assert.ok(!namesDay(mail.text, old[0]!), mail.to);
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
        assert.ok(!namesDay(ledger[0]!.body, old[0]!), id);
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
      // What goes is the mail as it was stored at the first try, whole:
      // markup a deploy changed in between is not sent under the old key.
      await pool.query(
        `UPDATE amp_parent_followup_outbox SET payload=jsonb_set(payload,'{html}',to_jsonb((payload->>'html')||'<!-- as stored -->'))
         WHERE stage LIKE 'study-place-%'`,
      );
      const same = await run(pool, {}, silent);
      assert.equal(same.unclear, 1);
      assert.equal(same.mail[0]!.text, unclear.mail[0]!.text);
      assert.equal(
        same.mail[0]!.html,
        `${unclear.mail[0]!.html}<!-- as stored -->`,
      );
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
  "a lapse note whose first try has no answer still goes when its words have changed: in its current words, under a key of its own, and the record holds what went",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      await run(pool);
      await pass(pool, 12);
      await run(pool);
      await pass(pool, 4);
      const keys: string[] = [];
      const silent: Transport = async (_mail, key) => {
        keys.push(key);
        return null;
      };
      const first = await run(pool, {}, silent);
      assert.deepEqual([first.lapsed, first.unclear], [1, 1]);
      assert.equal((await notices(pool, "a"))[0]!.lapsed, true);
      const again = () =>
        pool.query(
          "UPDATE amp_parent_followup_outbox SET available_at=now() WHERE stage LIKE 'study-place-%' AND accepted_at IS NULL",
        );
      // The same words go again under the same key.
      await again();
      const same = await run(pool, {}, silent);
      assert.equal(same.mail[0]!.text, first.mail[0]!.text);
      assert.equal(keys[1], keys[0]);
      // The member changes the name on the account. The place has lapsed,
      // so the note must still go: it does, greeting the new name.
      await pool.query(
        "UPDATE amp_auth_users SET name='Maria Lopez' WHERE id='a'",
      );
      await again();
      const sent = await run(pool, {}, async (_mail, key) => {
        keys.push(key);
        return { accepted: `re_${randomUUID()}` };
      });
      assert.deepEqual([sent.sent, sent.stopped], [1, {}]);
      assert.match(sent.mail[0]!.text, /Maria/);
      assert.notEqual(sent.mail[0]!.text, first.mail[0]!.text);
      // Words the provider has not seen go under a key it has not seen.
      assert.notEqual(keys[2], keys[0]);
      assert.deepEqual((await stages(pool, "a")).slice(-1), ["lapsed:sent"]);
      const record = (
        await pool.query<{ body: string; status: string }>(
          `SELECT m.body,m.status FROM amp_acquisition_messages m JOIN amp_parent_followup_outbox o ON o.id=m.outbox_id
           WHERE o.user_id='a' AND o.stage LIKE 'study-place-lapsed%'`,
        )
      ).rows;
      assert.deepEqual(record, [{ body: sent.mail[0]!.text, status: "sent" }]);
      // Once only.
      await pass(pool, 1);
      assert.equal((await run(pool)).sent, 0);
    }),
);

test(
  "a second notice run out and not yet closed: the report already counts the account as stuck, not as one to tell again",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 90);
      const refuse: Transport = async (mail) =>
        /held until/.test(mail.subject)
          ? { stopped: "provider-422" }
          : { accepted: `re_${randomUUID()}` };
      for (let round = 0; round < 2; round++) {
        await run(pool, {}, refuse);
        await pass(pool, 12);
        await run(pool, {}, refuse);
        await pass(pool, 12);
        if (round === 0) await run(pool, {}, refuse);
      }
      // The second notice is still open, its days over and unreminded.
      assert.deepEqual(
        (await notices(pool, "a")).map(({ closed_reason }) => closed_reason),
        ["expired", null],
      );
      const before = await placeReport(pool, STUDY);
      assert.deepEqual(
        [before.toTellAgain, before.stuck, before.accountedFor],
        [0, { "reminder-provider-422": 1 }, true],
      );
      // The run closes it and writes to nobody: the report says the same.
      const closing = await run(pool, {}, refuse);
      assert.deepEqual([closing.closed, closing.mail.length], [1, 0]);
      const after = await placeReport(pool, STUDY);
      assert.deepEqual(
        [after.toTellAgain, after.stuck, after.accountedFor],
        [0, { "reminder-provider-422": 1 }, true],
      );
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
      // These families live where the clocks never change. `pass` moves
      // what happened back by whole days of 24 hours, and across a change
      // of the clocks that moves an instant an hour on the wall where its
      // reader is, which real time never does: within an hour of the
      // reader's midnight the day a mail named would become another day,
      // and the count of runs below with it (seen on 14 March 2027 at
      // 04:20 UTC: six runs, 30 told again).
      for (const id of ids) await familyClass(pool, id);
      const zoned = await pool.query(
        `UPDATE amp_orgs SET timezone='Pacific/Honolulu'
         WHERE id IN (SELECT org_id FROM amp_families)`,
      );
      assert.equal(zoned.rowCount, 180);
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
      // A run once the named day is over everywhere, then one a day: 25
      // each, for the seven days a notice can lapse in. Whole days pass:
      // `pass` moves what happened back and leaves the calendar where it
      // is, so a part of a day would put the instant the mails named a day
      // for on another calendar day, at about half the hours of the day
      // (00:00 to 05:00, 08:38 to 12:00 and from 20:38 UTC, in winter),
      // and that day would not be over yet. Up to a day after the named
      // day ends, each of the seven runs is still inside its seven days.
      const decision = decidePlace(
        (await readPlaces(pool, STUDY, { accountId: account("m0") }))[0]!,
      ) as { day: string };
      await pass(
        pool,
        Math.ceil(
          (dayOverEverywhere(decision.day).getTime() - Date.now()) / DAY,
        ),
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

/** As `pass`, for an account whose place has lapsed: its study access
 * ended that much longer ago too. */
async function passLapsed(pool: Pool, days: number) {
  await pass(pool, days);
  await pool.query(
    `UPDATE amp_access_gifts SET ends_at=ends_at-$1::interval,activated_at=activated_at-$1::interval
     WHERE source='research' AND ends_at<=now()+interval '1 day'`,
    [`${days} days`],
  );
}
/** The rule's unsent mails are due now. */
const mailDue = (pool: Pool) =>
  pool.query(
    "UPDATE amp_parent_followup_outbox SET available_at=now() WHERE stage LIKE 'study-place-%' AND accepted_at IS NULL AND stopped_at IS NULL",
  );
/** Told, reminded, and lapsed in a run whose mail the provider answers
 * with `answers`: the lapse note is still to go. */
async function lapseUnsent(pool: Pool, answers: Transport) {
  assert.equal((await run(pool)).noticed, 1);
  await pass(pool, 12);
  assert.equal((await run(pool)).reminded, 1);
  await pass(pool, 4);
  const lapsed = await run(pool, {}, answers);
  assert.deepEqual([lapsed.lapsed, lapsed.sent], [1, 0]);
  return lapsed;
}
/** The zone the days of the account's newest notice are named in. */
const noticeZone = async (pool: Pool, id: string) =>
  (
    await pool.query<{ zone: string }>(
      "SELECT zone FROM amp_study_place_notices WHERE account_id=$1 ORDER BY created_at DESC LIMIT 1",
      [account(id)],
    )
  ).rows[0]!.zone;
const MONTH_DAY =
  /(January|February|March|April|May|June|July|August|September|October|November|December) \d+/g;

test(
  "a learner removed after the notice: the notice row, the export and the stored mail hold no time and no day of an answer",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const families = new FamilyRepository(pool, false);
      // An educator whose student answered 17 days ago, and a parent whose
      // child answered 18 days ago: each is told.
      await member(pool, "t", 60, researchConsent.version, "educator");
      const school = await classroom(pool, "t");
      await answer(pool, school.student.learnerId, 1, "17 days");
      await member(pool, "p", 60);
      const child = await learner(pool, "p");
      await answer(pool, child, 1, "18 days");
      const times = [
        await answeredAt(pool, school.student.learnerId),
        await answeredAt(pool, child),
      ];
      const told = await run(pool);
      assert.deepEqual([told.noticed, told.sent], [2, 2]);
      // The notice keeps no start of the quiet period, from the first.
      const kept = async () =>
        (
          await pool.query<{ quiet_since: Date | null; reason: string | null }>(
            "SELECT quiet_since,closed_reason AS reason FROM amp_study_place_notices ORDER BY account_id",
          )
        ).rows;
      assert.deepEqual(await kept(), [
        { quiet_since: null, reason: null },
        { quiet_since: null, reason: null },
      ]);
      // The mails name one day each, the day the place is held until.
      // Each in the zone its notice was made in: the school's, US Eastern.
      const until: Record<string, string> = {};
      for (const mail of told.mail) {
        const id = mail.to.split("@")[0]!;
        until[id] = placeDate(
          dayIn(new Date(Date.now() + 14 * DAY), await noticeZone(pool, id)),
        );
        assert.deepEqual(mail.text.match(MONTH_DAY), [until[id]], id);
      }
      assert.equal(await noticeZone(pool, "t"), CLASS_ZONE);
      // The student is removed, and the child's learning data deleted.
      await removeStudent(
        school.schools,
        school.orgId,
        school.student.personId,
        null,
      );
      await families.deleteLearning(account("p"), child);
      assert.equal(
        (await pool.query("SELECT 1 FROM amp_attempts")).rowCount,
        0,
      );
      // The removal counts on its own day; the report says it is a
      // removal, not practice.
      const report = await placeReport(pool, STUDY);
      assert.deepEqual(
        [report.removedSinceNotice, report.practicedSinceNotice],
        [2, 0],
      );
      assert.equal(report.accountedFor, true);
      assert.equal((await run(pool)).closed, 2);
      assert.deepEqual(await kept(), [
        { quiet_since: null, reason: "removed" },
        { quiet_since: null, reason: "removed" },
      ]);
      // Nothing the product still holds, anywhere, has an answer's time:
      // every table, both exports. And no stored mail names an answer's
      // day.
      const left = `${await everyTime(pool)} ${await exported(pool, "t")} ${await exported(pool, "p")}`;
      // (A version is a date the product's own words carry, the class
      // agreement's for one, and no time of anything: 17 days after such a
      // date it is the answer's day by chance.)
      const dated = left
        .replace(/<(\w*version)>[^<]*<\/\1>/g, "")
        .replace(/"\w*[Vv]ersion":"[^"]*"/g, "");
      for (const at of times) {
        assert.ok(!left.includes(stamp(at)), stamp(at));
        assert.ok(!namesDay(left, placeDate(dayIn(at, null))));
        assert.ok(!dated.includes(dayIn(at, null)), dayIn(at, null));
      }
      assert.doesNotMatch(left, /quietSince/);
      for (const id of ["t", "p"])
        assert.match(await exported(pool, id), /research-place-notices/);
      const stored = (
        await pool.query<{ body: string; user_id: string }>(
          "SELECT body,user_id FROM amp_acquisition_messages ORDER BY user_id",
        )
      ).rows;
      assert.equal(stored.length, 2);
      for (const { body, user_id } of stored) {
        assert.deepEqual(body.match(MONTH_DAY), [until[user_id]]);
        assert.match(
          body,
          /Nobody [^.]* has practiced in AMP in the last two weeks\./,
        );
      }
    }),
);

test(
  "a lapse note that goes a day late, after the class has practiced again, says nothing untrue",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "t", 60, researchConsent.version, "educator");
      const school = await classroom(pool, "t");
      // The provider's day is spent when the place lapses: the note waits.
      const lapsed = await lapseUnsent(pool, async () => ({
        limited: "quota",
      }));
      assert.equal(lapsed.mailPaused, true);
      // The class practices in the days it has, and a day passes.
      await answer(pool, school.student.learnerId, 2);
      await passLapsed(pool, 1);
      await mailDue(pool);
      const later = await run(pool);
      assert.equal(later.sent, 1);
      const note = later.mail[0]!;
      assert.equal(note.subject, "Your study place has lapsed");
      const zone = await noticeZone(pool, "t");
      assert.equal(zone, CLASS_ZONE);
      // When the place lapsed and why; nothing about the days since.
      assert.ok(
        note.text.includes(
          `Your place in the AMP study lapsed on ${placeDate(dayIn(new Date(Date.now() - DAY), zone))}, after 30 days without practice, and free study access has ended. A lapse deletes nothing.`,
        ),
      );
      assert.doesNotMatch(note.text, /Nobody|last 30 days|more days/);
      // The class's day is one it really has: over everywhere before the
      // class's access ends, and not yet past.
      const ends = (
        await pool.query<{ at: Date }>(
          "SELECT amp_class_study_end($1)+make_interval(days=>$2::int) AS at",
          [school.classId, STUDY_CLASS_GRACE_DAYS],
        )
      ).rows[0]!.at;
      const through = note.text.match(
        /Your class can keep practicing through ([A-Z][a-z]+ \d+)\./,
      )?.[1];
      const days = Array.from({ length: 20 }, (_, i) =>
        dayIn(new Date(Date.now() + i * DAY), "UTC"),
      );
      const day = days.find((d) => placeDate(d) === through)!;
      assert.ok(day, through);
      assert.ok(dayOverEverywhere(day).getTime() <= ends.getTime());
      assert.ok(day >= dayIn(new Date(), zone));
      // About 13 days after the lapse, less the day and a half that makes
      // it over everywhere: at least 10 days on.
      assert.ok(day >= dayIn(new Date(Date.now() + 10 * DAY), "UTC"), day);
    }),
);

/** A lapse note the provider would not take, then the operator's hold
 * for `days`, then released: the note as it goes then. */
async function lapseNoteHeld(pool: Pool, days: number) {
  await member(pool, "t", 60, researchConsent.version, "educator");
  const school = await classroom(pool, "t");
  await lapseUnsent(pool, async () => ({ limited: "rate" }));
  await pool.query(
    "INSERT INTO amp_study_place_holds(id,reason) VALUES(gen_random_uuid(),'x')",
  );
  assert.equal((await run(pool)).state, "held");
  await passLapsed(pool, days);
  await pool.query(
    "UPDATE amp_study_place_holds SET released_at=now(),release_reason='x'",
  );
  await mailDue(pool);
  const later = await run(pool);
  assert.equal(later.sent, 1);
  const text = later.mail[0]!.text;
  assert.ok(
    text.includes(
      `Your place in the AMP study lapsed on ${placeDate(dayIn(new Date(Date.now() - days * DAY), await noticeZone(pool, "t")))}, after 30 days without practice`,
    ),
  );
  assert.doesNotMatch(text, /more days|Nobody|last 30 days/);
  // When the class's access really ends.
  const ends = (
    await pool.query<{ at: Date }>(
      "SELECT amp_class_study_end($1)+make_interval(days=>$2::int) AS at",
      [school.classId, STUDY_CLASS_GRACE_DAYS],
    )
  ).rows[0]!.at;
  return { text, ends };
}

test(
  "a lapse note held 10 days by the operator names a day in the four days the class has left; held past them, it says nothing of the class",
  options,
  async () => {
    await withSchema(async (pool) => {
      await approveAll(pool);
      const { text, ends } = await lapseNoteHeld(pool, 10);
      assert.ok(Math.abs(ends.getTime() - Date.now() - 4 * DAY) < 0.1 * DAY);
      const through = text.match(
        /Your class can keep practicing through ([A-Z][a-z]+ \d+)\./,
      )?.[1];
      // Within three days: four days are left, less the day and a half
      // that makes a day over everywhere.
      const day = [0, 1, 2, 3]
        .map((i) => dayIn(new Date(Date.now() + i * DAY), "UTC"))
        .find((d) => placeDate(d) === through);
      assert.ok(day, through);
      assert.ok(dayOverEverywhere(day).getTime() <= ends.getTime());
      assert.ok(day >= dayIn(new Date(), CLASS_ZONE));
    });
    await withSchema(async (pool) => {
      await approveAll(pool);
      const { text, ends } = await lapseNoteHeld(pool, 15);
      assert.ok(ends.getTime() < Date.now());
      assert.doesNotMatch(text, /Your class/);
    });
  },
);

test(
  "a practice profile's answers are practice: they keep the place, and one answer on a profile after a notice keeps it",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      await answer(pool, await learner(pool, "a"), 1, "24 days");
      const profile = await learner(pool, "a", { adult: true });
      await pool.query("UPDATE amp_learners SET simulation=true WHERE id=$1", [
        profile,
      ]);
      // Five answers on the profile yesterday: active, and not told.
      await answer(pool, profile, 5, "1 day");
      assert.equal(await due(pool, "a"), "active");
      assert.ok(hoursAgo(await lastAt(pool, "a")) < 25);
      const quiet = await run(pool);
      assert.deepEqual([quiet.noticed, quiet.mail.length], [0, 0]);
      // Quiet for 16 days, it is told; "one answered problem before then
      // keeps it" holds for a problem answered on the profile.
      await pass(pool, 16);
      const told = await run(pool);
      assert.equal(told.noticed, 1);
      assert.ok(
        told.mail[0]!.text.includes(
          "One answered problem before then keeps it",
        ),
      );
      await pass(pool, 3);
      await answer(pool, profile, 1);
      const kept = await run(pool);
      assert.equal(kept.closed, 1);
      assert.equal((await notices(pool, "a"))[0]!.closed_reason, "practiced");
      await pass(pool, 40);
      assert.equal(await holds(pool, "a"), true);
      assert.equal((await run(pool)).lapsed, 0);
    }),
);

/** The rule's unsent mails waited `minutes` longer: only the mail's own
 * times move, never the account's, so no day a mail names changes. */
const mailWaited = (pool: Pool, minutes: number) =>
  pool.query(
    `UPDATE amp_parent_followup_outbox SET available_at=available_at-make_interval(mins=>$1::int),
       first_dispatch_at=first_dispatch_at-make_interval(mins=>$1::int)
     WHERE stage LIKE 'study-place-%' AND accepted_at IS NULL AND stopped_at IS NULL`,
    [minutes],
  );
/** Minutes until the unsent lapse note may be tried again. */
const noteWait = async (pool: Pool) =>
  (
    await pool.query<{ minutes: number }>(
      `SELECT ceil(extract(epoch FROM available_at-now())/60)::int AS minutes FROM amp_parent_followup_outbox
       WHERE stage LIKE 'study-place-lapsed-%' AND accepted_at IS NULL AND stopped_at IS NULL`,
    )
  ).rows[0]!.minutes;
const untold = async (pool: Pool) =>
  (await placeReport(pool, STUDY)).lapsedUntold;

test(
  "a lapse note is never given up for want of an answer: eight tries five minutes apart, then one a day, and it goes when the provider is back",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      const silence: Transport = async () => null;
      const first = await lapseUnsent(pool, silence);
      assert.deepEqual([first.unclear, first.failed], [1, false]);
      // Tries two to eight, each five minutes after the one before: forty
      // minutes of a provider that does not answer.
      const waits = [await noteWait(pool)];
      for (let tries = 2; tries <= 8; tries++) {
        await mailWaited(pool, waits.at(-1)!);
        const silent = await run(pool, {}, silence);
        assert.deepEqual(
          [silent.unclear, silent.stopped, silent.failed],
          [1, {}, false],
          `try ${tries}`,
        );
        waits.push(await noteWait(pool));
      }
      // After the eighth it waits a day, not five minutes, and is not
      // stopped: the report counts the account as not told yet.
      assert.deepEqual(waits, [5, 5, 5, 5, 5, 5, 5, 24 * 60]);
      assert.deepEqual(await stages(pool, "a"), [
        "notice:sent",
        "reminder:sent",
        "lapsed:queued",
      ]);
      assert.deepEqual(await untold(pool), { queued: 1 });
      // An hour on, nothing is tried.
      await mailWaited(pool, 60);
      const early = await run(pool, {}, silence);
      assert.deepEqual([early.unclear, early.mail.length], [0, 0]);
      // Three more days of silence: one try a day, never given up.
      for (let day = 1; day <= 3; day++) {
        await mailWaited(pool, await noteWait(pool));
        const silent = await run(pool, {}, silence);
        assert.deepEqual(
          [silent.unclear, silent.mail.length, silent.stopped, silent.failed],
          [1, 1, {}, false],
          `day ${day}`,
        );
        assert.equal(await noteWait(pool), 24 * 60);
      }
      // The provider is back the next day: the note goes.
      await mailWaited(pool, await noteWait(pool));
      const back = await run(pool);
      assert.deepEqual([back.sent, back.stopped, back.failed], [1, {}, false]);
      assert.equal(back.mail[0]!.subject, "Your study place has lapsed");
      assert.deepEqual(await untold(pool), {});
      assert.deepEqual(await stages(pool, "a"), [
        "notice:sent",
        "reminder:sent",
        "lapsed:sent",
      ]);
    }),
);

test(
  "a lapse note the provider's setup refuses also waits a day after its eight tries, and one the provider will not take stops: the run fails so it shows, and the report counts the account until the place is taken back",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      // A key the provider no longer accepts: every try ends the run's
      // mail, loudly, and the note is asked for again later.
      await member(pool, "a", 60);
      const setup: Transport = async () => ({ setup: 401 });
      assert.equal((await run(pool)).noticed, 1);
      await pass(pool, 12);
      assert.equal((await run(pool)).reminded, 1);
      await pass(pool, 4);
      const lapsed = await run(pool, {}, setup);
      assert.deepEqual(
        [lapsed.lapsed, lapsed.sent, lapsed.failed, lapsed.stopped],
        [1, 0, true, {}],
      );
      for (let tries = 2; tries <= 8; tries++) {
        assert.equal(await noteWait(pool), 5, `try ${tries}`);
        await mailWaited(pool, 5);
        const again = await run(pool, {}, setup);
        assert.deepEqual([again.failed, again.stopped], [true, {}]);
      }
      assert.equal(await noteWait(pool), 24 * 60);
      assert.deepEqual(await untold(pool), { queued: 1 });
      await mailWaited(pool, 24 * 60);
      assert.equal((await run(pool)).sent, 1);
      assert.deepEqual(await untold(pool), {});

      // Another account, and an address the provider will not write to:
      // the note stops. The run fails so it shows, and the report counts
      // the account as not told.
      await member(pool, "b", 60);
      const refused = await lapseUnsent(pool, async () => ({
        stopped: "invalid-address",
      }));
      assert.deepEqual(refused.stopped, { "invalid-address": 1 });
      assert.equal(refused.failed, true);
      assert.deepEqual(
        refused.logged.map((line) => JSON.parse(line)),
        [
          {
            event: "study-place-lapse-note-unsent",
            severity: "ERROR",
            reason: "invalid-address",
          },
        ],
      );
      const report = await placeReport(pool, STUDY);
      assert.deepEqual(report.lapsedUntold, { "invalid-address": 1 });
      assert.equal(report.lapsed, 2);
      assert.doesNotMatch(JSON.stringify(report), /example\.com|amp\|/);
      // Said once: the next run has nothing to stop.
      assert.equal((await run(pool)).failed, false);
      // It takes the place back: nobody is left untold.
      await pool.query(
        "UPDATE amp_access_gifts SET ends_at=now()-interval '1 second' WHERE account_id=$1 AND source='research' AND ends_at>now()",
        [account("b")],
      );
      assert.deepEqual(
        await restorePlace(new FamilyRepository(pool, false), account("b")),
        { full: false },
      );
      assert.equal(await holds(pool, "b"), true);
      assert.deepEqual(await untold(pool), {});
    }),
);

test(
  "the report counts everyone who lapsed and was not told: a note still queued while the rule is off, and one the provider took and then failed or bounced",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      await lapseUnsent(pool, async () => ({ limited: "rate" }));
      assert.deepEqual(await untold(pool), { queued: 1 });
      // The rule is switched off the next day, for 61 days.
      await passLapsed(pool, 1);
      assert.equal((await run(pool, { on: false })).state, "off");
      await passLapsed(pool, 60);
      assert.equal((await run(pool, { on: false })).state, "off");
      const off = await placeReport(pool, STUDY);
      assert.deepEqual([off.lapsed, off.lapsedUntold], [1, { queued: 1 }]);
      // On again: the note goes, and says when the place lapsed.
      await mailDue(pool);
      const on = await run(pool);
      assert.equal(on.sent, 1);
      assert.ok(
        on.mail[0]!.text.includes(
          `lapsed on ${placeDate(dayIn(new Date(Date.now() - 61 * DAY), null))}, after 30 days without practice`,
        ),
      );
      assert.deepEqual(await untold(pool), {});
      // The provider took it, and then reports what became of it.
      const became = (status: string) =>
        pool.query(
          "UPDATE amp_parent_followup_outbox SET delivery_status=$1,delivery_status_at=now() WHERE stage LIKE 'study-place-lapsed-%'",
          [status],
        );
      await became("failed");
      assert.deepEqual(await untold(pool), { "delivery-failed": 1 });
      await became("bounced");
      assert.deepEqual(await untold(pool), { "delivery-bounced": 1 });
      for (const arrived of ["delivered", "complained"]) {
        await became(arrived);
        assert.deepEqual(await untold(pool), {}, arrived);
      }
      const report = await placeReport(pool, STUDY);
      assert.equal(report.lapsed, 1);
      assert.doesNotMatch(JSON.stringify(report), /example\.com|amp\|/);
    }),
);

/** `pool`, with `before` run once, right before the last look a send
 * takes at its row (run.ts `deliverStep`): what changed between the claim
 * and the send. */
function beforeLastLook(pool: Pool, before: () => Promise<unknown>) {
  let done = false;
  return new Proxy(pool, {
    get(target, key) {
      const value = Reflect.get(target, key);
      if (key === "query")
        return async (...args: unknown[]) => {
          if (
            !done &&
            typeof args[0] === "string" &&
            args[0].includes("o.lease_id=$2")
          ) {
            done = true;
            await before();
          }
          return (target.query as (...a: unknown[]) => unknown)(...args);
        };
      return typeof value === "function" ? value.bind(target) : value;
    },
  }) as Pool;
}

test(
  "between the claim and the send: a place taken back is not a failure, and a claim that ran out gives the lapse note back for the next run",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      await lapseUnsent(pool, async () => ({ limited: "rate" }));
      await passLapsed(pool, 1);
      await mailDue(pool);
      // The member takes the place back as the note is about to leave.
      const taken = await run(
        beforeLastLook(pool, () =>
          restorePlace(new FamilyRepository(pool, false), account("a")),
        ),
      );
      assert.deepEqual(
        [taken.sent, taken.mail.length, taken.failed, taken.logged],
        [0, 0, false, []],
      );
      assert.deepEqual(taken.stopped, { "preferences-changed": 1 });
      assert.equal(await holds(pool, "a"), true);
      assert.deepEqual(await untold(pool), {});
    }).then(() =>
      withSchema(async (pool) => {
        await approveAll(pool);
        // The run stalls past its claim before the send.
        await member(pool, "b", 60);
        await lapseUnsent(pool, async () => ({ limited: "rate" }));
        await passLapsed(pool, 1);
        await mailDue(pool);
        const stalled = await run(
          beforeLastLook(pool, () =>
            pool.query(
              "UPDATE amp_parent_followup_outbox SET lease_until=now() WHERE stage LIKE 'study-place-lapsed-%' AND lease_until IS NOT NULL",
            ),
          ),
        );
        assert.deepEqual(
          [stalled.sent, stalled.mail.length, stalled.stopped, stalled.failed],
          [0, 0, {}, false],
        );
        assert.deepEqual(stalled.deferred, { "claim-ended": 1 });
        assert.deepEqual(await stages(pool, "b"), [
          "notice:sent",
          "reminder:sent",
          "lapsed:queued",
        ]);
        // The next run sends it.
        await mailDue(pool);
        const next = await run(pool);
        assert.equal(next.sent, 1);
        assert.equal(next.mail[0]!.to, "b@example.com");
        assert.deepEqual(await untold(pool), {});
      }),
    ),
);

test(
  "a lapse note is not sent to an account that has bought or been given other access since: it has nothing to take back",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      await lapseUnsent(pool, async () => ({ limited: "rate" }));
      await pool.query(
        `INSERT INTO amp_access_gifts(id,recipient_email,months,source,reference,campaign,covers,account_id,activated_at,ends_at)
         VALUES(gen_random_uuid(),'a@example.com',12,'manual','test:a','test','family',$1,now(),now()+interval '300 days')`,
        [account("a")],
      );
      await passLapsed(pool, 1);
      await mailDue(pool);
      const later = await run(pool);
      assert.deepEqual(
        [later.sent, later.stopped, later.failed],
        [0, { "other-access": 1 }, false],
      );
      assert.deepEqual(later.logged, []);
      assert.deepEqual((await placeReport(pool, STUDY)).lapsedUntold, {});
    }),
);

test(
  "an adult who practiced alone and deleted it, the privacy log since purged: told what is true, with no day but the day the place is held until",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 150);
      const own = await learner(pool, "a", { adult: true });
      await answer(pool, own, 1, "100 days");
      await new FamilyRepository(pool, false).deleteLearning(account("a"), own);
      await pool.query(
        "UPDATE amp_privacy_events SET occurred_at=now()-interval '95 days',expires_at=now()-interval '5 days'",
      );
      await purgeExpiredPrivacyRecords(pool);
      assert.equal(
        (await pool.query("SELECT 1 FROM amp_privacy_events")).rowCount,
        0,
      );
      const told = await run(pool);
      assert.equal(told.noticed, 1);
      const text = told.mail[0]!.text;
      // It practiced 100 days ago, and nothing records that now. The
      // sentence is true all the same, and names no day.
      assert.equal(nobody(told.mail[0]), quietWords("on your account"));
      assert.doesNotMatch(text, /since [A-Z]|practiced yet|last practiced/);
      assert.deepEqual(text.match(MONTH_DAY), [
        placeDate(dayIn(new Date(Date.now() + 14 * DAY), null)),
      ]);
    }),
);

test(
  "a place kept by removing learning data again and again, with no practice: kept, and the report counts it apart from the places with practice",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      const families = new FamilyRepository(pool, false);
      await member(pool, "a", 10);
      await member(pool, "busy", 10);
      const child = await learner(pool, "busy");
      // Just joined: both are active, by the day the place was taken.
      const fresh = await placeReport(pool, STUDY);
      assert.deepEqual([fresh.active, fresh.heldByRemoval], [2, 0]);
      for (let cycle = 0; cycle < 5; cycle++) {
        await pass(pool, 15);
        await families.deleteLearning(account("a"));
        await answer(pool, child, 1);
        const report = await placeReport(pool, STUDY);
        // One practiced; one only removed.
        assert.deepEqual(
          [report.active, report.heldByRemoval, report.holding],
          [1, 1, 2],
          `cycle ${cycle}`,
        );
        assert.equal(report.accountedFor, true);
        const result = await run(pool);
        assert.deepEqual([result.noticed, result.mail.length], [0, 0]);
        assert.equal(await due(pool, "a"), "active");
      }
      // Who keeps a place is unchanged: 85 days in, never an answer.
      assert.equal(await holds(pool, "a"), true);
      assert.equal(
        (await readPlaces(pool, STUDY, { accountId: account("a") }))[0]!
          .practiced_at,
        null,
      );
      // Once the removals stop it is quiet like any other, and told.
      await pass(pool, 16);
      const report = await placeReport(pool, STUDY);
      assert.deepEqual(
        [
          report.heldByRemoval,
          report.notice.mail,
          report.notice.neverPracticed,
        ],
        [0, 2, 1],
      );
    }),
);

test(
  "a roster import that ends a teacher's enrollment on a date already past: the class's answers until the import still count, and none after it",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "t", 60, researchConsent.version, "educator");
      const repo = new SchoolRepository(pool);
      const district = await repo.createOrg(
        { kind: "district", name: "Fixture district", timezone: "UTC" },
        {
          version: "fixture",
          signerName: "Fixture admin",
          signerTitle: "Admin",
        },
      );
      const school = await repo.createOrg({
        kind: "school",
        name: "Fixture A",
        parentId: district.id,
        timezone: "UTC",
      });
      const keys = {
        secret: "fixture-secret-fixture-secret",
        origin: "https://amp.example.test",
      };
      // The fixture's teacher `t` teaches class `k1`, where student `u`
      // is enrolled; here the student's dates are current.
      const current = (file: string | undefined) =>
        file!
          .replaceAll("2999-01-01", "2020-01-01")
          .replaceAll("2999-12-31", "2099-01-01");
      const fixture = oneRosterFixture();
      const files = {
        ...fixture,
        roles: current(fixture.roles),
        enrollments: current(fixture.enrollments),
      };
      const bring = (over = files) =>
        applyRoster(
          repo,
          keys,
          school.id,
          {
            source: "oneroster",
            rows: oneRosterRows(over, { schoolSourcedId: "a" }).rows,
          },
          null,
        );
      await bring();
      const local = async (sourcedId: string) =>
        (
          await pool.query<{ id: string; learner_id: string | null }>(
            `SELECT p.id,p.learner_id FROM amp_external_refs x JOIN amp_people p ON p.id=x.local_id
             WHERE x.kind='person' AND x.sourced_id=$1`,
            [sourcedId],
          )
        ).rows[0]!;
      // The teacher's row is the study member's.
      await pool.query("UPDATE amp_people SET account_id=$2 WHERE id=$1", [
        (await local("t")).id,
        account("t"),
      ]);
      const student = (await local("u")).learner_id!;
      await answer(pool, student, 1, "1 day");
      assert.equal(await due(pool, "t"), "active");
      const teaching = async () =>
        (
          await pool.query<{ ended: number | null; recorded: boolean }>(
            `SELECT current_date-e.end_on AS ended,e.end_recorded_at IS NOT NULL AS recorded
             FROM amp_enrollments e JOIN amp_external_refs x ON x.local_id=e.class_id AND x.kind='class' AND x.sourced_id='k1'
             WHERE e.person_id=$1 AND e.role='teacher'`,
            [(await local("t")).id],
          )
        ).rows;
      const before = await teaching();
      assert.equal(before.length, 1);
      assert.ok(before[0]!.ended! < 0);
      assert.equal(before[0]!.recorded, false);
      // The next import says the teaching ended 20 days ago.
      const past = new Date(Date.now() - 20 * DAY).toISOString().slice(0, 10);
      const ended = {
        ...files,
        enrollments: files.enrollments.replace(
          "et,t,k1,a,teacher,2020-01-01,2099-01-01",
          `et,t,k1,a,teacher,2020-01-01,${past}`,
        ),
      };
      assert.notEqual(ended.enrollments, files.enrollments);
      await bring(ended);
      const after = await teaching();
      assert.equal(after.length, 1);
      assert.ok(after[0]!.ended! >= 19 && after[0]!.ended! <= 21);
      assert.equal(after[0]!.recorded, true);
      // The class practiced yesterday, while the account taught it in
      // AMP: still active, by that answer.
      assert.equal(await due(pool, "t"), "active");
      assert.ok(hoursAgo(await lastAt(pool, "t")) > 23);
      assert.ok(hoursAgo(await lastAt(pool, "t")) < 26);
      // The same import again changes nothing.
      await bring(ended);
      assert.equal(await due(pool, "t"), "active");
      // What the class answers after the import does not count.
      await answer(pool, student, 1);
      await pass(pool, 16);
      assert.equal(await due(pool, "t"), "notice");
      assert.equal(await quietDays(pool, "t"), 17);
    }),
);

test(
  "practice older than the notice reaches the account while its mail waits (a student moved into the class, a trial taken in at sign in): the notice closes and never says nobody practiced",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      // An educator whose class last answered 17 days ago; in another
      // class of the school, not hers, a student answered 3 days ago.
      await member(pool, "t", 60, researchConsent.version, "educator");
      const school = await classroom(pool, "t");
      await answer(pool, school.student.learnerId, 1, "17 days");
      const other = await school.schools.createClass(school.orgId, {
        name: "Art",
      });
      // (No name: that class has no agreement of its own to hold one.)
      const mover = await school.schools.provisionStudent(school.orgId, {
        classId: other.id,
        birthYear: 2014,
      });
      await answer(pool, mover.learnerId, 1, "3 days");
      // A parent whose child last answered 17 days ago; signed out on
      // another device, the parent's trial was practiced on 5 days ago.
      await member(pool, "p", 60);
      await answer(pool, await learner(pool, "p"), 1, "17 days");
      const trials = new PostgresRepository(
        (pool as unknown as { options: { connectionString: string } }).options
          .connectionString,
      );
      try {
        const trial = await trials.createTrial(2016, account("p"));
        await answer(pool, trial.learnerId, 2, "5 days");
        for (const id of ["t", "p"]) {
          assert.equal(await due(pool, id), "notice", id);
          assert.equal(await quietDays(pool, id), 17, id);
        }
        // Both are told, and the provider takes neither mail yet.
        const waits = await run(pool, {}, async () => ({ limited: "rate" }));
        assert.deepEqual([waits.noticed, waits.sent], [2, 0]);
        assert.deepEqual(await stages(pool, "t"), ["notice:queued"]);
        assert.deepEqual(await stages(pool, "p"), ["notice:queued"]);
        // The student is moved into her class; the parent signs in and
        // the trial's answers come to the account. Nothing is newer than
        // either notice.
        await setStudentClasses(
          school.schools,
          school.orgId,
          mover.personId,
          { classIds: [school.classId] },
          null,
        );
        const client = await pool.connect();
        try {
          assert.equal(await absorbLiveTrial(client, account("p")), 1);
        } finally {
          client.release();
        }
        assert.equal(await quietDays(pool, "t"), 3);
        assert.equal(await quietDays(pool, "p"), 5);
        for (const id of ["t", "p"]) {
          const row = (
            await readPlaces(pool, STUDY, { accountId: account(id) })
          )[0]!;
          assert.ok(row.last_at! < row.notice_created_at!, id);
          assert.deepEqual(
            decidePlace(row),
            { action: "close", reason: "practiced" },
            id,
          );
        }
        // The mails are due again: neither goes, and both notices close
        // (a mail that only stopped would leave the account waiting).
        await mailDue(pool);
        const later = await run(pool);
        assert.deepEqual(
          [later.sent, later.mail.length, later.closed, later.noticed],
          [0, 0, 2, 0],
        );
        for (const id of ["t", "p"]) {
          assert.equal(
            (await notices(pool, id))[0]!.closed_reason,
            "practiced",
            id,
          );
          assert.deepEqual(await stages(pool, id), ["notice:notice-closed"]);
          assert.equal(await due(pool, id), "active", id);
        }
        const report = await placeReport(pool, STUDY);
        assert.deepEqual([report.active, report.waiting], [2, {}]);
        assert.equal(report.accountedFor, true);
      } finally {
        await trials.close();
      }
    }),
);

test(
  "the last look stops a notice whose account is no longer quiet, and a reminder still to go names the later day the place is now held through",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      // The notice's mail is claimed, and the student who practiced three
      // days ago is moved in before it leaves: the last look refuses it.
      await member(pool, "t", 60, researchConsent.version, "educator");
      const school = await classroom(pool, "t");
      const other = await school.schools.createClass(school.orgId, {
        name: "Art",
      });
      // (No name: that class has no agreement of its own to hold one.)
      const mover = await school.schools.provisionStudent(school.orgId, {
        classId: other.id,
        birthYear: 2014,
      });
      await answer(pool, mover.learnerId, 1, "3 days");
      const moveIn = () =>
        setStudentClasses(
          school.schools,
          school.orgId,
          mover.personId,
          { classIds: [school.classId] },
          null,
        );
      const refused = await run(beforeLastLook(pool, moveIn));
      assert.deepEqual(
        [refused.noticed, refused.sent, refused.mail.length],
        [1, 0, 0],
      );
      assert.deepEqual(refused.stopped, { "preferences-changed": 1 });
      assert.equal((await run(pool)).closed, 1);
      assert.equal((await notices(pool, "t"))[0]!.closed_reason, "practiced");
      assert.equal(await due(pool, "t"), "active");

      // A notice that was told stands. Eleven days on its reminder is due
      // and waits; a child who answered 13 days ago, two days before the
      // notice, comes to the account (a trial taken in).
      await member(pool, "p", 60);
      assert.equal((await run(pool)).sent, 1);
      await pass(pool, 11);
      const trials = new PostgresRepository(
        (pool as unknown as { options: { connectionString: string } }).options
          .connectionString,
      );
      try {
        const trial = await trials.createTrial(2016, account("p"));
        await answer(pool, trial.learnerId, 1, "13 days");
        const waits = await run(pool, {}, async () => ({ limited: "rate" }));
        assert.deepEqual([waits.reminded, waits.sent], [1, 0]);
        const client = await pool.connect();
        try {
          assert.equal(await absorbLiveTrial(client, account("p")), 1);
        } finally {
          client.release();
        }
      } finally {
        await trials.close();
      }
      assert.equal(await quietDays(pool, "p"), 13);
      // The place is now held 30 days from that answer: 17 days on. The
      // reminder says so, and the rule holds the place through that day.
      await mailDue(pool);
      const reminded = await run(pool);
      assert.equal(reminded.sent, 1);
      const day = dayIn(new Date(Date.now() + 17 * DAY), null);
      assert.equal(
        reminded.mail[0]!.subject,
        `Your study place is held until ${placeDate(day)}`,
      );
      const decision = decidePlace(
        (await readPlaces(pool, STUDY, { accountId: account("p") }))[0]!,
      );
      assert.equal(decision.action, "held");
      assert.equal(decision.action === "held" && decision.day, day);
      assert.equal((await run(pool)).lapsed, 0);
      assert.equal(await holds(pool, "p"), true);
    }),
);

test(
  "an archived class: neither the notice nor the lapse note says the class can keep practicing",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "t", 60, researchConsent.version, "educator");
      const school = await classroom(pool, "t");
      // A class that is not archived: both mails speak of it.
      await member(pool, "open", 60, researchConsent.version, "educator");
      await classroom(pool, "open");
      await pool.query(
        "UPDATE amp_classes SET archived_at=now()-interval '20 days' WHERE id=$1",
        [school.classId],
      );
      const told = await run(pool);
      assert.equal(told.sent, 2);
      await pass(pool, 12);
      assert.equal((await run(pool)).reminded, 2);
      await pass(pool, 4);
      const lapsed = await run(pool);
      assert.deepEqual([lapsed.lapsed, lapsed.sent], [2, 2]);
      const of = (mails: FollowupMail[], id: string) =>
        mails.find((mail) => mail.to === `${id}@example.com`)!.text;
      for (const mails of [told.mail, lapsed.mail])
        assert.doesNotMatch(of(mails, "t"), /Your class|class can keep/);
      assert.match(
        of(told.mail, "open"),
        /Your class can keep practicing for 14 days after a lapse\./,
      );
      assert.match(
        of(lapsed.mail, "open"),
        /Your class can keep practicing through [A-Z][a-z]+ \d+\./,
      );
    }),
);

test(
  "a parent who deleted all learning data, and a study with every place taken: the three mails say what a lapse does in words true of both",
  options,
  () =>
    withSchema(async (pool) => {
      await approveAll(pool);
      await member(pool, "a", 60);
      await answer(pool, await learner(pool, "a"), 3, "1 day");
      await new FamilyRepository(pool, false).deleteLearning(account("a"));
      assert.equal(
        (await pool.query("SELECT 1 FROM amp_attempts")).rowCount,
        0,
      );
      await pass(pool, 16);
      const told = await run(pool);
      assert.equal(told.sent, 1);
      await pass(pool, 12);
      const reminded = await run(pool);
      assert.equal(reminded.sent, 1);
      await pass(pool, 4);
      const lapsed = await run(pool);
      assert.deepEqual([lapsed.lapsed, lapsed.sent], [1, 1]);
      const [notice, reminder, note] = [told, reminded, lapsed].map(
        (sent) => sent.mail[0]!.text,
      );
      for (const text of [notice!, reminder!, note!]) {
        assert.doesNotMatch(text, /[Pp]rogress/);
        assert.match(text, /A lapse deletes nothing/);
      }
      assert.ok(
        notice!.includes(
          "If the place lapses, free study access ends. A lapse deletes nothing, sharing continues until you stop it, and you can take the place back with one click while places remain.",
        ),
      );
      assert.ok(
        reminder!.includes(
          "A lapse deletes nothing, and you can take the place back while places remain.",
        ),
      );
      assert.ok(
        note!.includes("free study access has ended. A lapse deletes nothing."),
      );
      assert.ok(
        note!.includes(
          "To take the place back while places remain, sign in and choose Take your place back: ",
        ),
      );
    }),
);

test(
  "migration 0214 on a database with enrollments: a row from before reads the migration's time as when its end was recorded, so an end a roster import wrote earlier counts the class's answers until then; no row is rewritten, and a row made after has none",
  options,
  async () => {
    const url = process.env.AMP_TEST_DATABASE_URL!;
    const schema = `automail_${randomUUID().replaceAll("-", "")}`;
    const admin = new Pool({ connectionString: url, max: 1 });
    const scoped = new URL(url);
    scoped.searchParams.set("options", `-c search_path=${schema}`);
    const pool = new Pool({ connectionString: scoped.href, max: 5 });
    // Every migration before it.
    const before = mkdtempSync(join(tmpdir(), "amp-before-0214-"));
    cpSync(new URL("../migrations/", import.meta.url), before, {
      recursive: true,
      filter: (file) => !/\/02(1[4-9]|[2-9]\d)-[^/]*$/.test(file),
    });
    try {
      await admin.query(`CREATE SCHEMA ${schema}`);
      await migrate(scoped.href, { directory: pathToFileURL(`${before}/`) });
      await approveAll(pool);
      // An educator in the study whose class answered yesterday, and whose
      // teaching a roster import ended 20 days ago, before the migration.
      await member(pool, "t", 60, researchConsent.version, "educator");
      const school = await classroom(pool, "t");
      await answer(pool, school.student.learnerId, 1, "1 day");
      await pool.query(
        "UPDATE amp_enrollments SET begin_on=current_date-60,end_on=current_date-20 WHERE class_id=$1 AND role='teacher'",
        [school.classId],
      );
      const file = async () =>
        (
          await pool.query<{ node: string }>(
            "SELECT pg_relation_filenode('amp_enrollments')::text AS node",
          )
        ).rows[0]!.node;
      const node = await file();
      const from = new Date();
      await migrate(scoped.href);
      // Not rewritten, and every row of before reads the migration's time.
      assert.equal(await file(), node);
      const rows = (
        await pool.query<{ role: string; at: Date | null }>(
          "SELECT role,end_recorded_at AS at FROM amp_enrollments ORDER BY role",
        )
      ).rows;
      assert.deepEqual(
        rows.map(({ role }) => role),
        ["student", "teacher"],
      );
      for (const { at } of rows) {
        assert.ok(at && at.getTime() >= from.getTime() - 60_000);
        assert.ok(at && at.getTime() <= Date.now() + 60_000);
      }
      // So yesterday's answer counts, given while the account still
      // taught the class in AMP for all the row can say.
      assert.ok(Math.abs(hoursAgo(await lastAt(pool, "t")) - 24) < 1);
      assert.equal(await due(pool, "t"), "active");
      // What the class answers from here on does not: the end was
      // recorded by now.
      await pass(pool, 3);
      await answer(pool, school.student.learnerId, 1);
      assert.equal(await quietDays(pool, "t"), 4);
      // A row made after the migration has no such time.
      const later = await school.schools.provisionStudent(school.orgId, {
        givenName: "Bo",
        classId: school.classId,
      });
      assert.equal(
        (
          await pool.query(
            "SELECT end_recorded_at FROM amp_enrollments WHERE person_id=$1",
            [later.personId],
          )
        ).rows[0].end_recorded_at,
        null,
      );
    } finally {
      await pool.end();
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await admin.end();
      rmSync(before, { recursive: true, force: true });
    }
  },
);
