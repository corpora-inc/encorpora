import type { Pool } from "pg";
import { z } from "zod";
import { actorPerson, can, type SchoolTarget } from "../schools/authz.js";
import { SchoolError } from "../schools/contracts.js";
import { gamesAt } from "../schools/classroom-settings.js";
import { recordEvent } from "../schools/events.js";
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
  WITH_SCHOOL,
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
  REWARDS_BROUGHT_IN_KEY,
  REWARDS_LEFT_OFF_KEY,
  REWARDS_START,
  settingsShown,
  switchToStore,
  type RewardSettings,
  type StoredSettings,
} from "./settings.js";
import { REWARDS_START_ON_SQL } from "./start-switch.js";

const CLASS = "/api/v1/school/classes/:class/rewards";
const classParam = ({ params }: { params: Record<string, string> }) =>
  ({ kind: "class", classId: params.class! }) as const;
type ClassTarget = Extract<SchoolTarget, { kind: "class" }>;
type Db = Pick<Pool, "query">;
const followSchema = z.strictObject({ enabled: z.null() });

/** Rewards open to this class (`AMP_REWARDS`), or a 404: a class they aren't
 * open to has no rewards to change or report on. */
function requireAvailable(services: SchoolServices, target: SchoolTarget) {
  const klass = target as ClassTarget;
  if (!rewardsAvailableFor(services.rewards, klass))
    throw new SchoolError(404, "not_found");
  return klass;
}

const listed = (list: unknown) =>
  new Set(Array.isArray(list) ? (list as string[]) : []);
/** Who the class's adults left off rewards (`REWARDS_LEFT_OFF_KEY`), and who
 * they brought in from another family (`REWARDS_BROUGHT_IN_KEY`). */
async function namedIn(db: Db, classId: string) {
  const row = (
    await db.query(
      `SELECT "values"->$2::text AS left_off,"values"->$3::text AS brought_in
       FROM amp_scope_settings WHERE scope_kind='class' AND scope_id=$1`,
      [classId, REWARDS_LEFT_OFF_KEY, REWARDS_BROUGHT_IN_KEY],
    )
  ).rows[0] as { left_off: unknown; brought_in: unknown } | undefined;
  return {
    leftOff: listed(row?.left_off),
    broughtIn: listed(row?.brought_in),
  };
}

type RosterRow = RewardStudent & {
  learnerId: string;
  /** A family's start is theirs (`RewardStore.load`): the family's own
   * account holds them, or its adult brought them in by name. False for
   * everyone in a school's class. */
  starts: boolean;
};
/** The class's students today who practice (they have a learner), named as
 * the class's other lists name them, in name order. */
async function rewardRoster(db: Db, classId: string): Promise<RosterRow[]> {
  const { leftOff, broughtIn } = await namedIn(db, classId);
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
  ).rows as (Omit<RosterRow, "leftOff" | "starts"> & { held: boolean })[];
  return rows.map(({ held, ...row }) => ({
    ...row,
    starts: held || broughtIn.has(row.id),
    leftOff: leftOff.has(row.id),
  }));
}

/**
 * A class's rewards as its adults see them, which is what practice does for
 * each child (`RewardStore.load`): the controls as they were set, else as the
 * class starts. A family that starts on starts its own children only
 * (`RewardsStart`), so an unchosen class that holds both says it in the words
 * the screen has: the switch is on, and each child from another family is
 * left off. `starts`: that is how it stands, its switch unchosen. A class
 * with none of the family's own children starts off.
 *
 * A school's class reads its switch with its school's and its district's
 * (`gamesAt`): `school` is what they say, where any does.
 *
 * `starting`: whether any of that holds yet (start-switch.ts). Until it does,
 * a class has its own stored switch, or is off.
 */
async function classRewards(
  db: Db,
  services: SchoolServices,
  target: ClassTarget,
) {
  const { classId } = target;
  const row = (
    await db.query(
      `SELECT a.starting,s.enabled,s.market_opens,s.market_days,s.practice_answers,s.dials
       FROM (SELECT ${REWARDS_START_ON_SQL} AS starting) a
       LEFT JOIN amp_reward_class_settings s ON s.class_id=$1`,
      [classId],
    )
  ).rows[0] as StoredSettings & { starting: boolean };
  const roster = await rewardRoster(db, classId);
  if (!row.starting)
    return {
      row,
      settings: settingsShown(row, false),
      school: undefined,
      starts: false,
      roster,
    };
  const { family, school } = services.rewardsStart ?? REWARDS_START;
  const inFamily =
    (await db.query("SELECT kind FROM amp_orgs WHERE id=$1", [target.orgId]))
      .rows[0]?.kind === "family";
  const games = await gamesAt(db, target, row.enabled ?? null);
  const above = games.inherited;
  const by = above.lockedBy ?? above.setBy;
  const starts =
    row.enabled == null && family && roster.some((student) => student.starts);
  return {
    row,
    settings: settingsShown(
      { ...row, enabled: games.on },
      starts || (school && !inFamily),
    ),
    school: by
      ? {
          on: above.on ?? school,
          name: by.name,
          locked: above.lockedBy !== null,
          own: row.enabled != null,
        }
      : undefined,
    starts,
    roster: starts
      ? roster.map((student) => ({
          ...student,
          leftOff: student.leftOff || !student.starts,
        }))
      : roster,
  };
}

/** Stores a class's controls, its switch as `chosen` (null: unchosen still).
 * The caller holds the class's row. */
const saveSettings = (
  client: Db,
  classId: string,
  next: RewardSettings,
  chosen: boolean | null,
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
      chosen,
      next.marketOpens,
      next.marketDays,
      next.practiceAnswers,
      JSON.stringify(next.dials),
      by,
    ],
  );

/** Puts one student on a class's list (`REWARDS_LEFT_OFF_KEY`,
 * `REWARDS_BROUGHT_IN_KEY`), or takes them off it. */
async function changeNamed(
  client: Db,
  classId: string,
  key: string,
  student: string,
  on: boolean,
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
  const list = listed(current[key]);
  if (list.has(student) === on) return;
  if (on) list.add(student);
  else list.delete(student);
  const values = { ...current };
  if (list.size) values[key] = [...list].sort();
  else delete values[key];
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
   * the students with who was left off. What the class's school says goes only
   * to a page that asks (`WITH_SCHOOL`): one loaded before it existed refuses
   * an answer with a field it doesn't know. */
  define({
    method: "GET",
    url: CLASS,
    action: "settings.read",
    target: classParam,
    handler: async ({
      request,
      actor,
      target,
      pool,
      services,
    }): Promise<RewardClass> => {
      const klass = target as ClassTarget;
      if (!rewardsAvailableFor(services.rewards, klass))
        return { available: false };
      const { settings, school, roster } = await classRewards(
        pool,
        services,
        klass,
      );
      return {
        available: true,
        canEdit: can(actor, "settings.write", target),
        settings,
        ...(school && WITH_SCHOOL in (request.query as object)
          ? { school }
          : {}),
        dialDefaults: await dialDefaults(pool, "", [klass.classId]),
        students: roster.map(({ id, name, leftOff }) => ({
          id,
          name,
          leftOff,
        })),
      };
    },
  });
  /** One tap turns rewards on or off; the other controls change alone. The
   * switch is refused while a place above holds it, and `{enabled: null}`
   * gives the class's own choice up and follows the school's. */
  define({
    method: "POST",
    url: CLASS,
    action: "settings.write",
    target: classParam,
    bodyLimit: 1024,
    handler: async ({ request, actor, target, repository, services }) =>
      repository.transaction(async (client) => {
        const klass = requireAvailable(services, target);
        await client.query("SELECT 1 FROM amp_classes WHERE id=$1 FOR UPDATE", [
          target.classId,
        ]);
        const before = await classRewards(client, services, klass);
        const body = (request.body ?? {}) as { enabled?: unknown };
        if (before.school?.locked && body.enabled !== undefined)
          throw new SchoolError(409, "setting_locked");
        const follow =
          before.school !== undefined && followSchema.safeParse(body).success;
        const next = follow
          ? { ...before.settings, enabled: before.school!.on }
          : applyRewardSettings(before.settings, body);
        // A word about the switch is about the whole class. A limit says
        // nothing of it: each child, one who joins later too, stays as they
        // start. (Where nothing starts on yet, it stores the switch as it
        // stood, as the release before did.)
        await saveSettings(
          client,
          target.classId,
          next,
          follow
            ? null
            : before.row.starting
              ? switchToStore(before.row, body)
              : next.enabled,
          actorPerson(actor, target),
        );
        // The school's log says who turned games on or off, and when.
        const was = before.settings;
        const switched = was.enabled !== next.enabled;
        if (switched || JSON.stringify(was) !== JSON.stringify(next))
          await recordEvent(client, {
            orgId: target.orgId,
            actorPersonId: actorPerson(actor, target),
            action: switched ? "games.switched" : "games.limits",
            targetKind: "class",
            targetId: target.classId,
            ...(switched
              ? {
                  detail: {
                    before: { on: was.enabled },
                    after: { on: next.enabled },
                  },
                }
              : {}),
          });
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
        const before = await classRewards(client, services, klass);
        const member = before.roster.find((row) => row.id === student);
        if (!member) throw new SchoolError(404, "not_found");
        await changeNamed(
          client,
          klass.classId,
          REWARDS_LEFT_OFF_KEY,
          student,
          leftOff,
        );
        // A child from another family brought in while the switch is
        // unchosen: this adult's word is about that child, and no other.
        if (before.starts && !member.starts && !leftOff)
          await changeNamed(
            client,
            klass.classId,
            REWARDS_BROUGHT_IN_KEY,
            student,
            true,
          );
        if (member.leftOff !== leftOff)
          await recordEvent(client, {
            orgId: klass.orgId,
            actorPersonId: actorPerson(actor, target),
            action: "games.student",
            targetKind: "person",
            targetId: student,
            detail: { after: { leftOff, classId: klass.classId } },
          });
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
    handler: async ({ request, actor, target, repository, services }) => {
      const { classId, orgId } = requireAvailable(services, target);
      const { id, manifest } = shelfGame(request.params);
      const { on } = rewardGameWriteSchema.parse(request.body);
      return repository.transaction(async (client) => {
        const { rowCount } = await client.query(
          `INSERT INTO amp_reward_game_choices(class_id,game_id,allowed,updated_by) VALUES($1,$2,$3,$4)
           ON CONFLICT(class_id,game_id) WHERE person_id IS NULL
           DO UPDATE SET allowed=EXCLUDED.allowed,updated_by=EXCLUDED.updated_by,updated_at=clock_timestamp()
           WHERE amp_reward_game_choices.allowed<>EXCLUDED.allowed`,
          [classId, id, on, actorPerson(actor, target)],
        );
        if (rowCount)
          await recordEvent(client, {
            orgId,
            actorPersonId: actorPerson(actor, target),
            action: "games.game",
            targetKind: "class",
            targetId: classId,
            detail: { after: { on, game: manifest.title } },
          });
        return { id, on };
      });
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
    handler: async ({ request, actor, target, repository, services }) => {
      const { classId, orgId } = requireAvailable(services, target);
      const { id, manifest } = shelfGame(request.params);
      const { student } = z.object({ student: z.uuid() }).parse(request.params);
      const { leftOff } = rewardLeaveOffSchema.parse(request.body);
      return repository.transaction(async (client) => {
        if (
          !(await rewardRoster(client, classId)).some(
            (row) => row.id === student,
          )
        )
          throw new SchoolError(404, "not_found");
        const { rowCount } = await client.query(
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
        if (rowCount)
          await recordEvent(client, {
            orgId,
            actorPersonId: actorPerson(actor, target),
            action: "games.student",
            targetKind: "person",
            targetId: student,
            detail: { after: { leftOff, classId, game: manifest.title } },
          });
        return { id, student, leftOff };
      });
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
        target as ClassTarget,
      );
      const rows = (
        await pool.query(
          `SELECT r.person_id,r.learner_id,
             COALESCE(l.earned,0)::int AS earned,(COALESCE(l.bought,0)+COALESCE(v.charged,0))::int AS spent,
             GREATEST(COALESCE(b.ledger,0)-COALESCE(o.charged,0),0)::int AS balance,
             COALESCE(v.seconds,0)::float8 AS market_seconds,
             COALESCE(v.game_seconds,0)::float8 AS game_seconds,
             COALESCE(a.ms,0)::float8 AS practice_ms,p.answered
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
           LEFT JOIN LATERAL (SELECT EXISTS(SELECT 1 FROM amp_attempts WHERE learner_id=r.learner_id
               AND created_at>=($3::date::timestamp AT TIME ZONE amp_learner_zone(r.learner_id))
               AND created_at<(($4::date+1)::timestamp AT TIME ZONE amp_learner_zone(r.learner_id))) AS answered) p ON true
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
          // Any answer is practice: too little to measure reads as the
          // least there is ("under 1 min"), never as none.
          const measured = minutes(row.practice_ms / MS_PER_SECOND);
          const practice = measured || (row.answered ? 1 / tenths : 0);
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
             * practice, both as measured, to a thousandth. Null before
             * either. The least practice said above is not in it: a share
             * is of time that was measured, as it always was. */
            rewardShare:
              market + measured > 0
                ? Math.round(
                    (market / (market + measured)) * REPORT_SHARE_STEPS,
                  ) / REPORT_SHARE_STEPS
                : null,
          };
        }),
      };
    },
  });
}
