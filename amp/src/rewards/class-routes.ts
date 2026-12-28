import type { Pool } from "pg";
import { z } from "zod";
import { actorPerson, can, type SchoolTarget } from "../schools/authz.js";
import { SchoolError } from "../schools/contracts.js";
import { rangeSchema } from "../schools/evidence.js";
import { practiceSurfaceSql } from "../learning/practice-time.js";
import { activeToday } from "../schools/principal.js";
import type { defineSchoolRoute, SchoolServices } from "../schools/routes.js";
import { STUDENT_LABEL, STUDENT_NAME } from "../schools/sign-in.js";
import { rewardsAvailableFor } from "./availability.js";
import {
  rewardGameWriteSchema,
  rewardLeaveOffSchema,
  type RewardClass,
  type RewardGames,
  type RewardStudent,
} from "./class-contracts.js";
import {
  gameOnInClass,
  meteredGame,
  meteredGames,
  type GameChoice,
} from "./games.js";
import { GAME_FILES } from "./shelf.js";
import { learnerPolicy } from "./store.js";
import {
  dialIds,
  MS_PER_SECOND,
  resolveRewardValues,
  REPORT_MINUTE_STEPS,
  REPORT_SHARE_STEPS,
  SECONDS_PER_MINUTE,
} from "./variables.js";
import {
  applyRewardSettings,
  DEFAULT_REWARD_SETTINGS,
  REWARDS_LEFT_OFF_KEY,
  REWARDS_START,
  settingsInForce,
  type RewardSettings,
  type SettingsRow,
} from "./settings.js";

const CLASS = "/api/v1/school/classes/:class/rewards";
const classParam = ({ params }: { params: Record<string, string> }) =>
  ({ kind: "class", classId: params.class! }) as const;
type ClassTarget = Extract<SchoolTarget, { kind: "class" }>;
type Db = Pick<Pool, "query">;

/** Rewards open to this class (`AMP_REWARDS`), or a 404: a class they aren't
 * open to has no rewards to change or report on. */
function requireAvailable(services: SchoolServices, target: SchoolTarget) {
  const klass = target as ClassTarget;
  if (!rewardsAvailableFor(services.rewards, klass))
    throw new SchoolError(404, "not_found");
  return klass;
}

/** Who the class's adults left off rewards (`REWARDS_LEFT_OFF_KEY`). */
async function leftOffIn(db: Db, classId: string): Promise<Set<string>> {
  const list = (
    await db.query(
      `SELECT "values"->$2::text AS list FROM amp_scope_settings WHERE scope_kind='class' AND scope_id=$1`,
      [classId, REWARDS_LEFT_OFF_KEY],
    )
  ).rows[0]?.list as unknown;
  return new Set(Array.isArray(list) ? (list as string[]) : []);
}

type RosterRow = RewardStudent & {
  learnerId: string;
  /** The family's own account holds them: a family's start is theirs
   * (`RewardStore.load`). False for everyone in a school's class. */
  held: boolean;
};
/** The class's students today who practice (they have a learner), named as
 * the class's other lists name them, in name order. */
async function rewardRoster(db: Db, classId: string): Promise<RosterRow[]> {
  const left = await leftOffIn(db, classId);
  const rows = (
    await db.query(
      `SELECT p.id,p.learner_id AS "learnerId",${STUDENT_LABEL} AS name,
         EXISTS(SELECT 1 FROM amp_families f JOIN amp_learners h ON h.account_id=f.account_id
           WHERE f.class_id=e.class_id AND h.id=p.learner_id) AS held
       FROM amp_enrollments e
       JOIN amp_classes c ON c.id=e.class_id JOIN amp_orgs o ON o.id=c.org_id
       JOIN amp_people p ON p.id=e.person_id AND p.deleted_at IS NULL AND p.learner_id IS NOT NULL
       WHERE e.class_id=$1 AND e.role='student' AND ${activeToday("e", "o")}
       ORDER BY lower(${STUDENT_NAME}),p.id`,
      [classId],
    )
  ).rows as Omit<RosterRow, "leftOff">[];
  return rows.map((row) => ({ ...row, leftOff: left.has(row.id) }));
}

/**
 * A class's rewards as its adults see them, which is what practice does for
 * each child (`RewardStore.load`): the controls as they were set, else as the
 * class starts. A family that starts on starts its own children only
 * (`RewardsStart`), so an unchosen class that holds both says it in the words
 * the screen has: the switch is on, and each child from another family is
 * left off. `starts`: that is how it stands, with nothing stored yet. A class
 * with none of the family's own children starts off, as a school's does.
 */
async function classRewards(db: Db, services: SchoolServices, classId: string) {
  const row = (
    await db.query(
      "SELECT enabled,market_opens,market_days,practice_answers,dials FROM amp_reward_class_settings WHERE class_id=$1",
      [classId],
    )
  ).rows[0] as SettingsRow | undefined;
  const roster = await rewardRoster(db, classId);
  const { family } = services.rewardsStart ?? REWARDS_START;
  const starts = !row && family && roster.some((student) => student.held);
  return {
    settings: settingsInForce(row, starts) ?? { ...DEFAULT_REWARD_SETTINGS },
    starts,
    roster: starts
      ? roster.map((student) => ({
          ...student,
          leftOff: student.leftOff || !student.held,
        }))
      : roster,
  };
}

const idsLeftOff = (roster: readonly RewardStudent[]) =>
  roster.filter((student) => student.leftOff).map((student) => student.id);

/** Stores a class's controls. The caller holds the class's row. */
const saveSettings = (
  client: Db,
  classId: string,
  next: RewardSettings,
  by: string | null,
) =>
  client.query(
    `INSERT INTO amp_reward_class_settings(class_id,enabled,market_opens,market_days,practice_answers,dials,updated_by)
     VALUES($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT(class_id) DO UPDATE SET enabled=EXCLUDED.enabled,market_opens=EXCLUDED.market_opens,
       market_days=EXCLUDED.market_days,practice_answers=EXCLUDED.practice_answers,
       dials=EXCLUDED.dials,updated_by=EXCLUDED.updated_by,updated_at=now()`,
    [
      classId,
      next.enabled,
      next.marketOpens,
      next.marketDays,
      next.practiceAnswers,
      JSON.stringify(next.dials),
      by,
    ],
  );

/** Leaves these students off the class's rewards, and brings these back. */
async function changeLeftOff(
  client: Db,
  classId: string,
  change: { off?: readonly string[]; back?: readonly string[] },
) {
  await client.query(
    `INSERT INTO amp_scope_settings(scope_kind,scope_id) VALUES('class',$1)
     ON CONFLICT(scope_kind,scope_id) DO NOTHING`,
    [classId],
  );
  const current = (
    await client.query(
      `SELECT "values" FROM amp_scope_settings WHERE scope_kind='class' AND scope_id=$1 FOR UPDATE`,
      [classId],
    )
  ).rows[0].values as Record<string, unknown>;
  const listed = current[REWARDS_LEFT_OFF_KEY];
  const before = new Set(Array.isArray(listed) ? (listed as string[]) : []);
  const list = new Set([...before, ...(change.off ?? [])]);
  for (const id of change.back ?? []) list.delete(id);
  if (list.size === before.size && [...list].every((id) => before.has(id)))
    return;
  const values = { ...current };
  if (list.size) values[REWARDS_LEFT_OFF_KEY] = [...list].sort();
  else delete values[REWARDS_LEFT_OFF_KEY];
  await client.query(
    `UPDATE amp_scope_settings SET "values"=$2,updated_at=now() WHERE scope_kind='class' AND scope_id=$1`,
    [classId, JSON.stringify(values)],
  );
}

/** What the class's adults chose about games. */
async function gameChoices(db: Db, classId: string): Promise<GameChoice[]> {
  const rows = (
    await db.query(
      `SELECT person_id,game_id,allowed,updated_at FROM amp_reward_game_choices
       WHERE class_id=$1 ORDER BY person_id`,
      [classId],
    )
  ).rows as {
    person_id: string | null;
    game_id: string;
    allowed: boolean;
    updated_at: Date;
  }[];
  return rows.map((row) => ({
    classId,
    personId: row.person_id,
    gameId: row.game_id,
    allowed: row.allowed,
    since: row.updated_at.getTime(),
  }));
}

/** A game on the arcade's shelf, or a 404. */
export function shelfGame(params: unknown) {
  const { game } = z.object({ game: z.string() }).parse(params);
  const shelved = meteredGame(game)?.shelved;
  if (!shelved) throw new SchoolError(404, "not_found");
  return { id: game, ...shelved };
}

/** Every game on the shelf, as its chooser sees it, with what `scope` (a
 * class, or an own learner: own.ts) chose about each. */
export const shelfFor = (
  choices: readonly GameChoice[],
  scope: string,
): RewardGames => ({
  games: meteredGames().flatMap(({ id, shelved }) =>
    shelved
      ? [
          {
            id,
            title: shelved.manifest.title,
            line: shelved.manifest.pitch.adult,
            image: `${GAME_FILES}/${id}/${shelved.hash}/${shelved.manifest.media.image}`,
            on: gameOnInClass(choices, scope, id),
            leftOff: choices.flatMap((choice) =>
              choice.gameId === id && choice.personId ? [choice.personId] : [],
            ),
          },
        ]
      : [],
  ),
});

/** What each dial is while no one has chosen it: the policy's value (the
 * learner's latest assignment, else the classes'), else the default. */
export async function dialDefaults(
  db: Pick<Pool, "query">,
  learnerId: string,
  classIds: readonly string[],
) {
  const policy = await learnerPolicy(db, learnerId, classIds);
  const values = resolveRewardValues({ policy: policy.values, dials: [] });
  return Object.fromEntries(dialIds.map((id) => [id, values[id]]));
}

/**
 * A class's reward controls and what its students did with them. The class
 * route table (`defineSchoolRoute`) authorizes every call with `can`: a
 * teacher reaches only the classes they teach, a family's parent only their
 * family's class, and a student never.
 */
export function defineRewardClassRoutes(define: typeof defineSchoolRoute) {
  /** Not open to this class: only that, so its adults' screens show nothing
   * of rewards. Open: the controls, whether this reader may change them, and
   * the students with who was left off. */
  define({
    method: "GET",
    url: CLASS,
    action: "settings.read",
    target: classParam,
    handler: async ({
      actor,
      target,
      pool,
      services,
    }): Promise<RewardClass> => {
      const klass = target as ClassTarget;
      if (!rewardsAvailableFor(services.rewards, klass))
        return { available: false };
      const { settings, roster } = await classRewards(
        pool,
        services,
        klass.classId,
      );
      return {
        available: true,
        canEdit: can(actor, "settings.write", target),
        settings,
        dialDefaults: await dialDefaults(pool, "", [klass.classId]),
        students: roster.map(({ id, name, leftOff }) => ({
          id,
          name,
          leftOff,
        })),
      };
    },
  });
  /** One tap turns rewards on or off; the other controls change alone. */
  define({
    method: "POST",
    url: CLASS,
    action: "settings.write",
    target: classParam,
    bodyLimit: 1024,
    handler: async ({ request, actor, target, repository, services }) =>
      repository.transaction(async (client) => {
        requireAvailable(services, target);
        await client.query("SELECT 1 FROM amp_classes WHERE id=$1 FOR UPDATE", [
          target.classId,
        ]);
        const before = await classRewards(client, services, target.classId);
        const next = applyRewardSettings(before.settings, request.body);
        // Saving a limit stores the switch as it stood, for each child as it
        // stood: the other families' children stay left off. A word about
        // the switch itself is about the whole class.
        const word = request.body as Partial<RewardSettings>;
        if (before.starts && word.enabled === undefined)
          await changeLeftOff(client, target.classId, {
            off: idsLeftOff(before.roster),
          });
        await saveSettings(
          client,
          target.classId,
          next,
          actorPerson(actor, target),
        );
        return { settings: next };
      }),
  });
  /** Leaves one student off rewards in this class, or brings them back.
   * Off, they earn nothing and see no market, whatever the class's switch
   * says; their points and items stay theirs. */
  define({
    method: "POST",
    url: `${CLASS}/students/:student`,
    action: "settings.write",
    target: classParam,
    bodyLimit: 256,
    handler: async ({ request, actor, target, repository, services }) => {
      const klass = requireAvailable(services, target);
      const { student } = z
        .strictObject({ class: z.string(), student: z.uuid() })
        .parse(request.params);
      const { leftOff } = rewardLeaveOffSchema.parse(request.body);
      return repository.transaction(async (client) => {
        await client.query("SELECT 1 FROM amp_classes WHERE id=$1 FOR UPDATE", [
          klass.classId,
        ]);
        const before = await classRewards(client, services, klass.classId);
        const member = before.roster.find((row) => row.id === student);
        if (!member) throw new SchoolError(404, "not_found");
        // A child from another family brought in where nothing was stored:
        // the switch is on for them by this adult's word, so it is stored,
        // and the class's other such children stay left off.
        if (before.starts && !member.held && !leftOff) {
          await saveSettings(
            client,
            klass.classId,
            before.settings,
            actorPerson(actor, target),
          );
          await changeLeftOff(client, klass.classId, {
            off: idsLeftOff(before.roster),
            back: [student],
          });
        } else
          await changeLeftOff(
            client,
            klass.classId,
            leftOff ? { off: [student] } : { back: [student] },
          );
        return { id: student, leftOff };
      });
    },
  });
  /** Every game on the shelf, as an adult sees it, with what this class
   * chose. No shelf: none. */
  define({
    method: "GET",
    url: `${CLASS}/games`,
    action: "settings.read",
    target: classParam,
    handler: async ({ target, pool, services }): Promise<RewardGames> => {
      const { classId } = requireAvailable(services, target);
      return shelfFor(await gameChoices(pool, classId), classId);
    },
  });
  /** One game's files, for an adult to try it: the page plays it with no
   * learner, so nothing is earned, spent or saved. */
  define({
    method: "GET",
    url: `${CLASS}/games/:game`,
    action: "settings.read",
    target: classParam,
    handler: async ({ request, target, services }) => {
      requireAvailable(services, target);
      const game = shelfGame(request.params);
      return { manifest: game.manifest, entry: `${GAME_FILES}/${game.entry}` };
    },
  });
  /** Turns one game on or off for the class. A child playing it goes on to
   * the end of that visit (store.ts, `enter`); nothing they bought or saved
   * is deleted. */
  define({
    method: "POST",
    url: `${CLASS}/games/:game`,
    action: "settings.write",
    target: classParam,
    bodyLimit: 256,
    handler: async ({ request, actor, target, pool, services }) => {
      const { classId } = requireAvailable(services, target);
      const { id } = shelfGame(request.params);
      const { on } = rewardGameWriteSchema.parse(request.body);
      await pool.query(
        `INSERT INTO amp_reward_game_choices(class_id,game_id,allowed,updated_by) VALUES($1,$2,$3,$4)
         ON CONFLICT(class_id,game_id) WHERE person_id IS NULL
         DO UPDATE SET allowed=EXCLUDED.allowed,updated_by=EXCLUDED.updated_by,updated_at=clock_timestamp()
         WHERE amp_reward_game_choices.allowed<>EXCLUDED.allowed`,
        [classId, id, on, actorPerson(actor, target)],
      );
      return { id, on };
    },
  });
  /** Leaves one student off one game, or brings them back to what the class
   * has. */
  define({
    method: "POST",
    url: `${CLASS}/games/:game/students/:student`,
    action: "settings.write",
    target: classParam,
    bodyLimit: 256,
    handler: async ({ request, actor, target, pool, services }) => {
      const { classId } = requireAvailable(services, target);
      const { id } = shelfGame(request.params);
      const { student } = z.object({ student: z.uuid() }).parse(request.params);
      const { leftOff } = rewardLeaveOffSchema.parse(request.body);
      if (
        !(await rewardRoster(pool, classId)).some((row) => row.id === student)
      )
        throw new SchoolError(404, "not_found");
      await pool.query(
        leftOff
          ? `INSERT INTO amp_reward_game_choices(class_id,person_id,game_id,allowed,updated_by) VALUES($1,$2,$3,false,$4)
             ON CONFLICT(person_id,class_id,game_id) WHERE person_id IS NOT NULL DO NOTHING`
          : `DELETE FROM amp_reward_game_choices WHERE class_id=$1 AND person_id=$2 AND game_id=$3`,
        [
          classId,
          student,
          id,
          ...(leftOff ? [actorPerson(actor, target)] : []),
        ],
      );
      return { id, student, leftOff };
    },
  });
  /** Per student over `from`–`to` (their own days): seconds earned and
   * spent, minutes active in the market (games included) and in games,
   * against minutes practicing. */
  define({
    method: "GET",
    url: `${CLASS}/students`,
    action: "grades.read",
    target: classParam,
    handler: async ({ request, target, pool, services }) => {
      requireAvailable(services, target);
      const range = rangeSchema.parse(request.query);
      const { settings, roster } = await classRewards(
        pool,
        services,
        (target as ClassTarget).classId,
      );
      const rows = (
        await pool.query(
          `SELECT r.person_id,r.learner_id,
             COALESCE(l.earned,0)::int AS earned,(COALESCE(l.bought,0)+COALESCE(v.charged,0))::int AS spent,
             GREATEST(COALESCE(b.ledger,0)-COALESCE(o.charged,0),0)::int AS balance,
             COALESCE(v.seconds,0)::float8 AS market_seconds,
             COALESCE(v.game_seconds,0)::float8 AS game_seconds,
             COALESCE(a.ms,0)::float8 AS practice_ms
           FROM unnest($1::uuid[],$2::text[]) AS r(person_id,learner_id)
           -- Earned, and bought, on the learner's day the ledger row was
           -- written (its stored day, read from its index).
           LEFT JOIN LATERAL (SELECT sum(amount) FILTER (WHERE amount>0) AS earned,
               -sum(amount) FILTER (WHERE amount<0 AND reason<>'market') AS bought
             FROM amp_reward_ledger WHERE learner_id=r.learner_id
               AND day BETWEEN $3::date AND $4::date) l ON true
           -- The bank as the learner sees it: the ledger less an open session's charge.
           LEFT JOIN LATERAL (SELECT sum(amount) AS ledger FROM amp_reward_ledger WHERE learner_id=r.learner_id) b ON true
           LEFT JOIN LATERAL (SELECT floor(charged) AS charged FROM amp_reward_sessions
             WHERE learner_id=r.learner_id AND ended_at IS NULL) o ON true
           -- Market time on the session's own day, open sessions included:
           -- what it charged is its ledger row, or will be.
           LEFT JOIN LATERAL (SELECT sum(active_seconds) AS seconds,sum(game_seconds) AS game_seconds,
               sum(floor(charged)) AS charged
             FROM amp_reward_sessions WHERE learner_id=r.learner_id AND day BETWEEN $3::date AND $4::date) v ON true
           LEFT JOIN LATERAL (SELECT sum(active_ms) AS ms FROM amp_active_days
             WHERE learner_id=r.learner_id AND ${practiceSurfaceSql("surface")}
               AND day BETWEEN $3::date AND $4::date) a ON true
           ORDER BY r.person_id`,
          [
            roster.map((m) => m.id),
            roster.map((m) => m.learnerId),
            range.from,
            range.to,
          ],
        )
      ).rows;
      // Minutes to a tenth.
      const tenths = REPORT_MINUTE_STEPS;
      const minutes = (seconds: number) =>
        Math.round((seconds / SECONDS_PER_MINUTE) * tenths) / tenths;
      const byPerson = new Map(rows.map((row) => [row.person_id, row]));
      return {
        range,
        settings,
        // The roster's order: by name.
        students: roster.map((member) => {
          const row = byPerson.get(member.id)!;
          const market = minutes(row.market_seconds);
          const practice = minutes(row.practice_ms / MS_PER_SECOND);
          return {
            personId: row.person_id,
            name: member.name,
            leftOff: member.leftOff,
            earnedSeconds: row.earned,
            spentSeconds: row.spent,
            balanceSeconds: row.balance,
            marketMinutes: market,
            gameMinutes: minutes(row.game_seconds),
            practiceMinutes: practice,
            /** The market's share of the time: market over market plus
             * practice, to a thousandth. Null before either. */
            rewardShare:
              market + practice > 0
                ? Math.round(
                    (market / (market + practice)) * REPORT_SHARE_STEPS,
                  ) / REPORT_SHARE_STEPS
                : null,
          };
        }),
      };
    },
  });
}
