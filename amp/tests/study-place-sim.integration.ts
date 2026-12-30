/** The place rule over months of random life (docs/research-join.md,
 * "Keeping a place"): 28 accounts of every kind (families, educators with
 * a school class, tutors with another family's child, accounts with no
 * confirmed address), about 125 days a seed. Each day some practice, some
 * remove a learner (a student, an approved child, a child's learning
 * data), some see their card, and to some comes practice of days before
 * (a trial practiced on signed out, taken in at sign in); the rule is off
 * some days; the provider
 * runs out of its day, limits its rate, gives no answer, or refuses.
 *
 * After every mail that arrives and every lapse, what the rule did is held
 * against what happened, kept here apart from the database:
 * - a notice says nobody practiced in the last two weeks, and nobody did;
 * - no mail says when anyone last practiced;
 * - every day a mail names is still to come where its reader is;
 * - a lapse note names the day the place lapsed, and the day it gives a
 *   class is one the class has;
 * - no place lapses within 30 days of its last practice, removal or
 *   joining; none told by mail lapses without a notice 14 days before, or
 *   a reminder, or while a mail that arrived still holds it; none told in
 *   the app lapses before its card was shown 14 days, and 44 quiet days;
 * - no lapse note is given up because a day passed without an answer;
 * - the report's counts add up.
 * Twelve seeds, each in its own schema, a few at a time. `SEEDS=7` runs
 * one; `STEPS` changes its length. */
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import type { Pool } from "pg";
import {
  approve,
  createApproval,
  mailedApprovalUrl,
  openApproval,
  removeApproval,
} from "../src/family/approvals.js";
import { ensureFamilyClass } from "../src/family/family-class.js";
import { FamilyRepository } from "../src/family/repository.js";
import type { FollowupMail } from "../src/parent-followup/mail.js";
import { placeDate } from "../src/parent-followup/study-place/mail.js";
import { runStudyPlaces } from "../src/parent-followup/study-place/run.js";
import type { Transport } from "../src/parent-followup/worker.js";
import { joinStudy } from "../src/research/join.js";
import { researchConsent } from "../src/research/join-terms.js";
import { placeShown } from "../src/research/place.js";
import {
  dayIn,
  dayOverEverywhere,
  placeReport,
} from "../src/research/place-rule.js";
import { AGREEMENT_VERSION } from "../src/schools/agreement.js";
import { STUDY_CLASS_GRACE_DAYS } from "../src/schools/pilot-access.js";
import { startSchoolClass } from "../src/schools/pilots.js";
import { SchoolRepository } from "../src/schools/repository.js";
import { removeStudent } from "../src/schools/roster.js";
import { absorbLiveTrial } from "../src/server/absorb-trial.js";
import { PostgresRepository } from "../src/server/repository.js";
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
const MINUTE = 60_000;
const SEEDS = process.env.SEEDS
  ? process.env.SEEDS.split(",").map(Number)
  : Array.from({ length: 12 }, (_, i) => i + 1);
const STEPS = Number(process.env.STEPS ?? 110);
const account = (id: string) => `amp|${id}`;
const keys = {
  secret: randomBytes(32).toString("base64url"),
  origin: "https://amp.example.com",
};

type Kind = "parent" | "educator" | "tutor" | "app";
const KINDS: Kind[] = [
  "parent",
  "parent",
  "parent",
  "educator",
  "tutor",
  "app",
  "app",
];
interface Told {
  kind: "notice" | "reminder";
  at: number;
  /** When the day it named is over everywhere, in the simulation's time. */
  until: number;
  /** The day it named, where and when (noon UTC of that calendar day). */
  zone: string;
  named: number;
  /** The provider gave no answer, and the mail arrived all the same. */
  maybe: boolean;
}
interface Member {
  id: string;
  kind: Kind;
  /** The simulation's time of the last answer, removal and joining. */
  practiced: number;
  removed: number;
  joined: number;
  learners: { id: string; person?: string; approval?: string }[];
  school?: { schools: SchoolRepository; orgId: string; classId: string };
  shown?: number;
  delivered: Told[];
  lapsedAt?: number;
}

async function member(pool: Pool, id: string, educator: boolean) {
  await signup(pool, id);
  await joinStudy(new FamilyRepository(pool, false), account(id), {
    application: {
      role: educator ? "educator" : "parent",
      learners: 1,
      bands: ["3-5"],
      setting: "home",
      place: "GA",
      tests: [],
    },
    consent: { version: researchConsent.version, agreed: true as const },
  });
}
const familyClass = (pool: Pool, id: string, withoutChildren = true) =>
  new FamilyRepository(pool, false).transaction(account(id), (client) =>
    ensureFamilyClass(client, pool, account(id), {
      converting: false,
      withoutChildren,
    }),
  );
/** Another family's child in the tutor's class, the product's way. */
async function approved(pool: Pool, tutor: string, family: string) {
  await familyClass(pool, tutor);
  await signup(pool, family);
  const link = await createApproval(pool, keys, account(tutor), {
    parentEmail: `${family}@example.com`,
  });
  await openApproval(pool, keys, account(family), {
    token: new URL(mailedApprovalUrl(keys, link.id)).hash
      .slice(1)
      .split(/[.~&:]/)[0],
  });
  const child = await approve(pool, account(family), link.id, {
    name: "Rosa",
    birthYear: 2008,
  });
  return { approval: link.id, id: child.learnerId };
}

/** As if `days` had passed: everything that happened moves back, by that
 * many times 24 hours. Where the clocks changed in between, an instant
 * moved back is an hour off on the wall where its reader is, so the
 * calendar day it falls on can be another one (`clockChanged`). */
async function pass(pool: Pool, days: number) {
  const by = [`${days} days`];
  for (const statement of [
    "UPDATE amp_research_consents SET consented_at=consented_at-$1::interval",
    "UPDATE amp_access_gifts SET activated_at=activated_at-$1::interval WHERE source='research' AND ends_at>now()+interval '1 day'",
    // Study access a lapse ended, ended that much longer ago.
    `UPDATE amp_access_gifts SET ends_at=ends_at-$1::interval,activated_at=activated_at-$1::interval
       WHERE source='research' AND ends_at<=now()+interval '1 day'`,
    "UPDATE amp_attempts SET created_at=created_at-$1::interval",
    `UPDATE amp_study_place_notices SET created_at=created_at-$1::interval,noticed_at=noticed_at-$1::interval,
       reminded_at=reminded_at-$1::interval,lapsed_at=lapsed_at-$1::interval,restored_at=restored_at-$1::interval,
       closed_at=closed_at-$1::interval`,
    `UPDATE amp_parent_followup_outbox SET accepted_at=accepted_at-$1::interval,available_at=available_at-$1::interval,
       send_by=send_by-$1::interval,first_dispatch_at=first_dispatch_at-$1::interval,moment_at=moment_at-$1::interval`,
    "UPDATE amp_acquisition_messages SET sent_at=sent_at-$1::interval,claimed_at=claimed_at-$1::interval",
    "UPDATE amp_privacy_events SET occurred_at=occurred_at-$1::interval,expires_at=expires_at-$1::interval",
    "UPDATE amp_people SET deleted_at=deleted_at-$1::interval WHERE deleted_at IS NOT NULL",
    "UPDATE amp_study_place_lane SET mail_paused_until=mail_paused_until-$1::interval",
  ])
    await pool.query(statement, by);
}

/** Minutes `zone` is ahead of UTC at an instant. */
function offset(zone: string, at: number) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    })
      .formatToParts(new Date(at))
      .map(({ type, value }) => [type, Number(value)]),
  );
  return Math.round(
    (Date.UTC(
      parts.year!,
      parts.month! - 1,
      parts.day!,
      parts.hour!,
      parts.minute!,
    ) -
      at) /
      MINUTE,
  );
}
/** Whether `pass` carried a mail's day across a change of the clocks where
 * its reader is: the zone is not as far from UTC on the day the mail named
 * as on that day moved back by the time passed since. Only then is the
 * day the rule reads, from instants moved back, possibly not the day the
 * mail named less the days passed: the helper's doing, which no account
 * meets, since real time does not move back. */
const clockChanged = (mail: Told, now: number) =>
  [-DAY, 0, DAY].some(
    (near) =>
      offset(mail.zone, mail.named + near) !==
      offset(mail.zone, mail.named + near - (now - mail.at)),
  );

/** "January 28" as the calendar day nearest `near`. */
function dayNamed(words: string, near: number) {
  const year = new Date(near).getUTCFullYear();
  const at = [year - 1, year, year + 1]
    .map((y) => Date.parse(`${words} ${y} UTC`))
    .sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0]!;
  return new Date(at).toISOString().slice(0, 10);
}
const heldUntil = (mail: FollowupMail) =>
  mail.text.match(/held until ([A-Z][a-z]+ \d+)/)?.[1] ??
  mail.text.match(/problem by ([A-Z][a-z]+ \d+)/)?.[1];

/** One seed's months. Returns what went wrong, and what happened. */
async function simulate(pool: Pool, start: number) {
  let seed = start;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const families = new FamilyRepository(pool, false);
  /** For trials, the product's way (it makes its own pool). */
  const trials = new PostgresRepository(
    (pool as unknown as { options: { connectionString: string } }).options
      .connectionString,
  );
  const members: Member[] = [];
  for (let i = 0; i < 28; i++) {
    const kind = KINDS[i % KINDS.length]!;
    const id = `u${i}`;
    await member(pool, id, kind === "educator" || kind === "tutor");
    const made: Member = {
      id,
      kind,
      practiced: -Infinity,
      removed: -Infinity,
      joined: 0,
      learners: [],
      delivered: [],
    };
    if (kind === "educator") {
      const schools = new SchoolRepository(pool);
      const school = await startSchoolClass(schools, account(id), {
        requestId: randomUUID(),
        schoolName: "Oak",
        className: "Math",
        timezone: "UTC",
        signerName: "T",
        agreementVersion: AGREEMENT_VERSION,
        authorized: true,
      });
      // Every other school has more teachers than one.
      if (i % 2)
        await pool.query("UPDATE amp_orgs SET solo=false WHERE id=$1", [
          school.orgId,
        ]);
      const student = await schools.provisionStudent(school.orgId, {
        givenName: "Ada",
        classId: school.classId,
      });
      made.school = { schools, orgId: school.orgId, classId: school.classId };
      made.learners.push({ id: student.learnerId, person: student.personId });
    } else if (kind === "tutor")
      made.learners.push(await approved(pool, id, `f${i}`));
    else made.learners.push({ id: await learner(pool, id) });
    if (kind === "app")
      await pool.query(
        `UPDATE amp_auth_users SET "emailVerified"=false WHERE id=$1`,
        [id],
      );
    if (kind === "parent" && rnd() < 0.4) {
      await familyClass(pool, id, false);
      await pool.query(
        "UPDATE amp_orgs SET timezone=$2 WHERE id=(SELECT org_id FROM amp_families WHERE account_id=$1)",
        [
          account(id),
          ["Pacific/Honolulu", "Asia/Tokyo", "America/Los_Angeles"][
            Math.floor(rnd() * 3)
          ],
        ],
      );
    }
    members.push(made);
  }
  const by = new Map(members.map((made) => [made.id, made]));
  const bad: string[] = [];
  const seen = { mails: 0, lapses: 0, removals: 0, notes: 0, absorbed: 0 };
  let clock = 0;
  const openNotice = async (id: string) =>
    (
      await pool.query<{ noticed_at: Date | null }>(
        "SELECT noticed_at FROM amp_study_place_notices WHERE account_id=$1 AND closed_at IS NULL AND channel='app'",
        [account(id)],
      )
    ).rows[0];
  for (let step = 0; step < STEPS; step++) {
    const now = clock;
    for (const one of members) {
      const x = rnd();
      if (x < 0.02 && one.learners.length) {
        await answer(pool, one.learners[0]!.id, 1);
        one.practiced = now;
      } else if (x < 0.035 && one.learners.length) {
        const left = one.learners.pop()!;
        seen.removals++;
        // Half of them answered that very day.
        if (rnd() < 0.5) {
          await answer(pool, left.id, 1);
          one.practiced = now;
        }
        if (left.person)
          await removeStudent(
            one.school!.schools,
            one.school!.orgId,
            left.person,
            null,
          );
        else if (left.approval)
          await removeApproval(pool, account(one.id), left.approval);
        else await families.deleteLearning(account(one.id), left.id);
        one.removed = now;
      } else if (x < 0.05 && !one.learners.length && one.kind === "parent")
        one.learners.push({ id: await learner(pool, one.id) });
      else if (x < 0.065 && one.kind === "parent" && !one.lapsedAt) {
        // Practice of up to 12 days ago reaches the account today: a
        // trial practiced on signed out, taken in at sign in. It may be
        // older than a notice whose mail still waits.
        const days = 1 + Math.floor(rnd() * 12);
        const trial = await trials.createTrial(2016, account(one.id));
        await answer(pool, trial.learnerId, 1, `${days} days`);
        const client = await pool.connect();
        try {
          if (await absorbLiveTrial(client, account(one.id))) {
            one.learners.push({ id: trial.learnerId });
            one.practiced = Math.max(one.practiced, now - days * DAY);
            seen.absorbed++;
          }
        } finally {
          client.release();
        }
      }
      if (one.kind === "app" && rnd() < 0.05) {
        const before = await openNotice(one.id);
        await placeShown(families, account(one.id));
        const after = await openNotice(one.id);
        if (before && !before.noticed_at && after?.noticed_at) one.shown = now;
      }
    }
    const mode = rnd();
    const on = mode > 0.06;
    const quota = mode > 0.94;
    if (rnd() < 0.5)
      await pool.query(
        "UPDATE amp_parent_followup_outbox SET available_at=now() WHERE stage LIKE 'study-place-%' AND accepted_at IS NULL",
      );
    const real = Date.now();
    /** A calendar instant, in the simulation's time. */
    const simulated = (at: number) => at - real + now;
    const provider: Transport = async (mail) => {
      const id = mail.to.split("@")[0]!;
      const one = by.get(id)!;
      const y = rnd();
      const out =
        quota && y < 0.2
          ? { limited: "quota" as const }
          : y < 0.08
            ? { limited: "rate" as const }
            : y < 0.2
              ? null
              : y < 0.23
                ? { stopped: "provider-422" }
                : { accepted: `re_${randomUUID()}` };
      // A mail the provider gave no answer for arrives half the time.
      const arrived = out === null ? rnd() < 0.5 : "accepted" in out;
      if (!arrived) return out;
      seen.mails++;
      const notice = (
        await pool.query<{ zone: string; lapsed_at: Date | null }>(
          "SELECT zone,lapsed_at FROM amp_study_place_notices WHERE account_id=$1 ORDER BY created_at DESC LIMIT 1",
          [account(id)],
        )
      ).rows[0]!;
      const today = dayIn(new Date(real), notice.zone);
      const where = `step ${step} ${id} ${one.kind}`;
      if (/since [A-Z]|last practiced|practiced yet/.test(mail.text))
        bad.push(`${where}: says when someone practiced`);
      if (mail.subject === "Keep your place in the AMP study") {
        if (
          !/Nobody [^.]* has practiced in AMP in the last two weeks\./.test(
            mail.text,
          )
        )
          bad.push(`${where}: a notice without its sentence`);
        if (now - one.practiced < 14 * DAY)
          bad.push(
            `${where}: told nobody practiced in two weeks, practiced ${((now - one.practiced) / DAY).toFixed(1)} days ago`,
          );
      }
      if (mail.subject === "Your study place has lapsed") {
        seen.notes++;
        if (/Nobody|last 30 days|more days/.test(mail.text))
          bad.push(`${where}: a lapse note about the days since`);
        const on = mail.text.match(/lapsed on ([A-Z][a-z]+ \d+),/)?.[1];
        const lapsedOn =
          notice.lapsed_at && placeDate(dayIn(notice.lapsed_at, notice.zone));
        if (!on || on !== lapsedOn)
          bad.push(`${where}: lapse note says ${on}, lapsed ${lapsedOn}`);
        const through = mail.text.match(
          /Your class can keep practicing through ([A-Z][a-z]+ \d+)\./,
        )?.[1];
        if (through) {
          const day = dayNamed(through, real);
          const ends = one.school
            ? (
                await pool.query<{ at: Date | null }>(
                  "SELECT amp_class_study_end($1)+make_interval(days=>$2::int) AS at",
                  [one.school.classId, STUDY_CLASS_GRACE_DAYS],
                )
              ).rows[0]!.at
            : null;
          if (
            !ends ||
            day < today ||
            dayOverEverywhere(day).getTime() > ends.getTime()
          )
            bad.push(
              `${where}: class through ${day}, today ${today}, its access ends ${ends?.toISOString()}`,
            );
        }
      }
      const until = heldUntil(mail);
      if (until) {
        const day = dayNamed(until, real);
        if (day <= today) bad.push(`${where}: names ${day}, today ${today}`);
        one.delivered.push({
          kind: mail.subject.startsWith("Keep your place")
            ? "notice"
            : "reminder",
          at: now,
          until: simulated(dayOverEverywhere(day).getTime()),
          zone: notice.zone,
          named: Date.parse(`${day}T12:00:00Z`),
          maybe: out === null,
        });
      }
      return out;
    };
    for (let twice = 0; twice < 2; twice++)
      await runStudyPlaces(pool, config, provider, {
        on,
        slice: null,
        spacingMs: 0,
        live: true,
        mails: 60,
        log: () => {},
      });
    const gone = (
      await pool.query<{ account_id: string; channel: "mail" | "app" }>(
        "SELECT account_id,channel FROM amp_study_place_notices WHERE lapsed_at>now()-interval '6 hours' AND closed_at IS NULL",
      )
    ).rows;
    for (const lapsed of gone) {
      const one = by.get(lapsed.account_id.slice(4))!;
      if (one.lapsedAt !== undefined && now - one.lapsedAt < DAY / 4 + 1)
        continue;
      one.lapsedAt = now;
      seen.lapses++;
      const where = `step ${step} ${one.id} ${one.kind}`;
      const active = Math.max(one.practiced, one.removed, one.joined);
      if (now - active < 30 * DAY - MINUTE)
        bad.push(
          `${where}: lapsed ${((now - active) / DAY).toFixed(2)} days after its last activity`,
        );
      if (lapsed.channel === "mail") {
        const told = one.delivered.filter((mail) => mail.at >= active);
        if (
          !told.some(
            (mail) =>
              mail.kind === "notice" && now - mail.at >= 14 * DAY - MINUTE,
          )
        )
          bad.push(`${where}: lapsed with no notice 14 days before`);
        // Held through the day a mail named; where `pass` moved that day
        // across a change of the clocks, through the day before it.
        for (const mail of told)
          if (mail.until > now + MINUTE + (clockChanged(mail, now) ? DAY : 0))
            bad.push(
              `${where}: lapsed though a ${mail.kind} (${mail.maybe ? "maybe " : ""}delivered) holds it ${((mail.until - now) / DAY).toFixed(2)} days more`,
            );
        if (!told.some((mail) => mail.kind === "reminder"))
          bad.push(`${where}: lapsed with no reminder`);
      } else if (
        one.shown === undefined ||
        now - one.shown < 14 * DAY - MINUTE ||
        now - active < 44 * DAY - MINUTE
      )
        bad.push(
          `${where}: lapsed in the app, shown ${one.shown === undefined ? "never" : ((now - one.shown) / DAY).toFixed(1)}, quiet ${((now - active) / DAY).toFixed(1)}`,
        );
    }
    if (step % 10 === 0 && !(await placeReport(pool, STUDY)).accountedFor)
      bad.push(`step ${step}: the report does not add up`);
    const days = rnd() < 0.12 ? 2 : 1;
    await pass(pool, days);
    clock += days * DAY;
  }
  const report = await placeReport(pool, STUDY);
  if (!report.accountedFor) bad.push("the report does not add up at the end");
  const givenUp = (
    await pool.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM amp_parent_followup_outbox WHERE stage LIKE 'study-place-lapsed-%' AND stopped_reason='retry-window-ended'",
    )
  ).rows[0]!.n;
  if (givenUp) bad.push(`${givenUp} lapse notes given up after a day`);
  await trials.close();
  return { bad, days: clock / DAY, ...seen };
}

test(
  "months of random practice, removals, zones, outages and provider failures: no mail says anything untrue and no place lapses that should not",
  { ...options, concurrency: 4 },
  async (t) => {
    const totals = { mails: 0, lapses: 0, removals: 0, notes: 0, absorbed: 0 };
    await Promise.all(
      SEEDS.map((seed) =>
        t.test(`seed ${seed}`, () =>
          withSchema(async (pool) => {
            await approveAll(pool);
            const result = await simulate(pool, seed);
            assert.deepEqual(result.bad, []);
            assert.ok(result.mails > 0, "no mail arrived");
            for (const key of Object.keys(totals) as (keyof typeof totals)[])
              totals[key] += result[key];
          }),
        ),
      ),
    );
    // The seeds together exercise every part: mails, lapses, removals,
    // lapse notes and practice taken in from before all happened.
    if (SEEDS.length >= 12)
      for (const [what, count] of Object.entries(totals))
        assert.ok(count > 20, `${what}: ${count}`);
    t.diagnostic(JSON.stringify(totals));
  },
);
