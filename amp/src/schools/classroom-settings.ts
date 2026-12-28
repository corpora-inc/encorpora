import type { PoolClient } from "pg";
import { classSwitchSql, gamesValue } from "../rewards/school-switch.js";
import type { Actor, SchoolTarget } from "./authz.js";
import { can } from "./authz.js";
import {
  classExperienceWriteSchema,
  classLockable,
  experienceKeys,
  leaveOffSchema,
  orgExperienceWriteSchema,
  orgWeeklyTargetWriteSchema,
  teacherShownSchema,
  type Experience,
  type ExperienceKey,
  type NamedScope,
  type OrgWeeklyTarget,
} from "./classroom-contracts.js";
import { DEFAULT_WEEKLY_TARGET_MINUTES } from "./practice-rules.js";
import { SchoolError } from "./contracts.js";
import { recordEvent } from "./events.js";
import { noteScopeSettings } from "./live/events.js";
import { activeToday } from "./principal.js";
import type { SchoolRepository } from "./repository.js";
import {
  assertSettingsWritable,
  resolveSettings,
  storedLook,
  SettingLockedError,
  standingsScopes,
  type SchoolSettings,
  type ScopeRef,
  type SettingsScope,
} from "./settings.js";
import { STUDENT_LABEL, STUDENT_NAME } from "./sign-in.js";
import { clearStandingsCache } from "./standings.js";
import { classTeachers, TEACHERS_HIDDEN_KEY } from "./teacher-line.js";
import { YEAR_IN_USE } from "./years.js";

type Database = Pick<PoolClient, "query">;
type Target = Extract<SchoolTarget, { kind: "org" | "class" }>;

/** The class-scope key listing students a teacher left off standings. Beside the
 * settings in `amp_scope_settings`, read by `standings.ts`; `resolveSettings`
 * only reads its own keys. */
export const LEFT_OFF_KEY = "leftOff";

const scopeId = (target: Target) =>
  target.kind === "class" ? target.classId : target.orgId;

/** Everything above this scope, then this scope, in the order that resolves. */
async function chainFor(db: Database, target: Target) {
  const orgIds =
    target.kind === "org"
      ? target.path.slice(0, target.path.indexOf(target.orgId))
      : target.path;
  const stored = await db.query(
    `SELECT scope_kind AS kind,scope_id AS id,"values",locked FROM amp_scope_settings
     WHERE (scope_kind='org' AND scope_id=ANY($1::uuid[])) OR (scope_kind=$2 AND scope_id=$3)`,
    [orgIds, target.kind, scopeId(target)],
  );
  const rows = stored.rows as (SettingsScope & { id: string })[];
  const above = orgIds.flatMap((id) =>
    rows.filter((row) => row.kind === "org" && row.id === id),
  );
  const here = rows.find(
    (row) => row.kind === target.kind && row.id === scopeId(target),
  );
  return { above, here: here ?? null };
}

/** Shared by the class entry point and every subsequent request. */
export async function classAiEnabled(
  db: Database,
  target: Extract<Target, { kind: "class" }>,
) {
  const { above, here } = await chainFor(db, target);
  return resolveSettings(here ? [...above, here] : above).aiHelp.value === "on";
}

/** Games as they stand at a scope: the switch (null: no one has chosen), and
 * who set or locked it. A class's own choice (`own`) is with its other rewards
 * settings, so it joins the chain here. */
export async function gamesAt(
  db: Database,
  target: Target,
  own: boolean | null = null,
) {
  const { above, here } = await chainFor(db, target);
  const chain =
    target.kind === "class"
      ? [
          ...above,
          {
            kind: "class",
            id: target.classId,
            values: own === null ? {} : { games: gamesValue(own) },
            locked: [],
          } as SettingsScope,
        ]
      : here
        ? [...above, here]
        : above;
  const names = await scopeNames(db, target);
  const named = (ref: ScopeRef | null): NamedScope | null =>
    ref && { kind: ref.kind, id: ref.id, name: names.get(ref.id) ?? "" };
  const read = (from: readonly SettingsScope[]) => {
    const { value, setBy, lockedBy } = resolveSettings(from).games;
    return {
      on: value === undefined ? null : value === "on",
      setBy: named(setBy),
      lockedBy: named(lockedBy),
    };
  };
  return {
    ...read(chain),
    inherited: read(above),
    own: target.kind === "org" && here?.values.games !== undefined,
  };
}

/** A school's or district's games, for its Settings: its choice, its lock and
 * how this year's classes stand. `startsOn`: where a class starts with nothing chosen
 * (rewards/settings.ts). */
export async function orgGamesView(
  db: Database,
  target: Extract<Target, { kind: "org" }>,
  startsOn: boolean,
): Promise<Experience["games"]> {
  const games = await gamesAt(db, target);
  const { on, total } = (
    await db.query(
      `SELECT count(*)::int AS total,count(*) FILTER (WHERE COALESCE(${classSwitchSql("o.path", "s.enabled")},$2))::int AS on
       FROM amp_classes c JOIN amp_orgs o ON o.id=c.org_id
       JOIN amp_academic_sessions cs ON cs.id=c.session_id
       LEFT JOIN amp_reward_class_settings s ON s.class_id=c.id
       WHERE o.path @> ARRAY[$1]::uuid[] AND c.archived_at IS NULL AND ${YEAR_IN_USE}`,
      [target.orgId, startsOn],
    )
  ).rows[0] as { on: number; total: number };
  return {
    value: gamesValue(games.on ?? startsOn),
    setBy: games.setBy,
    lockedBy: games.lockedBy,
    own: games.own,
    inherited: {
      value: gamesValue(games.inherited.on ?? startsOn),
      from: games.inherited.setBy,
    },
    classes: { on, off: total - on },
  };
}

async function scopeNames(db: Database, target: Target) {
  const names = new Map<string, string>();
  const orgs = await db.query(
    "SELECT id,name FROM amp_orgs WHERE id=ANY($1::uuid[])",
    [target.path],
  );
  for (const org of orgs.rows) names.set(org.id, org.name);
  if (target.kind === "class") {
    const klass = await db.query("SELECT name FROM amp_classes WHERE id=$1", [
      target.classId,
    ]);
    names.set(target.classId, klass.rows[0]?.name ?? "");
  }
  return names;
}

/** What a scope is showing, who set each thing, and what it can change. */
export async function experienceView(
  db: Database,
  actor: Actor,
  target: Target,
): Promise<Experience> {
  const { above, here } = await chainFor(db, target);
  const names = await scopeNames(db, target);
  const named = (ref: ScopeRef | null): NamedScope | null =>
    ref && { kind: ref.kind, id: ref.id, name: names.get(ref.id) ?? "" };
  const resolved = resolveSettings(here ? [...above, here] : above);
  const inherited = resolveSettings(above);
  const setting = <K extends ExperienceKey>(key: K) => ({
    value: resolved[key].value,
    setBy: named(resolved[key].setBy),
    lockedBy: named(resolved[key].lockedBy),
    own: here?.values[key] !== undefined,
    inherited: {
      value: inherited[key].value,
      from: named(inherited[key].setBy),
    },
  });
  // A student is on a district board only if there is a district above them.
  const org = (
    await db.query("SELECT kind FROM amp_orgs WHERE id=$1", [target.orgId])
  ).rows[0];
  const hasDistrict = target.path.length > 1 || org?.kind !== "school";
  const students =
    target.kind === "class" ? await classRows(db, target, here) : undefined;
  const own =
    target.kind === "class" ? await ownLine(db, actor, target) : undefined;
  const edit = can(actor, "settings.write", target);
  return {
    scope: {
      kind: target.kind,
      id: scopeId(target),
      name: names.get(scopeId(target)) ?? "",
    },
    canEdit: edit,
    canLock: edit && target.kind === "org",
    lockable: !edit
      ? []
      : target.kind === "org"
        ? [...experienceKeys]
        : [...classLockable],
    // A family's or tutor's class has only its own board: there is no
    // school or district around it.
    standingsOptions: standingsScopes.filter((scope) =>
      org?.kind === "family"
        ? scope === "off" || scope === "class"
        : scope !== "district" || hasDistrict,
    ),
    settings: {
      levels: setting("levels"),
      standings: setting("standings"),
      measure: setting("measure"),
      deviceMode: setting("deviceMode"),
      look: setting("look"),
      aiHelp: setting("aiHelp"),
    },
    ...(students ? { students } : {}),
    ...(own ? { teacherLine: { shown: own.shown } } : {}),
  };
}

/** The reader's own line in this class: theirs only while they teach it and
 * practice themselves. An admin who doesn't teach it has none. */
async function ownLine(
  db: Database,
  actor: Actor,
  target: Extract<Target, { kind: "class" }>,
) {
  const personId = actor.classes.find(
    (entry) => entry.classId === target.classId && entry.role === "teacher",
  )?.personId;
  if (!personId) return null;
  return (
    (await classTeachers(db, target.classId, actor.accountId)).find(
      (teacher) => teacher.personId === personId,
    ) ?? null
  );
}

const leftOffIn = (scope: SettingsScope | null) => {
  const list = (scope?.values as Record<string, unknown> | undefined)?.[
    LEFT_OFF_KEY
  ];
  return new Set(Array.isArray(list) ? (list as string[]) : []);
};

async function classRows(
  db: Database,
  target: Extract<Target, { kind: "class" }>,
  here: SettingsScope | null,
) {
  const left = leftOffIn(here);
  const rows = await db.query(
    `SELECT p.id,${STUDENT_LABEL} AS name FROM amp_enrollments e
     JOIN amp_classes c ON c.id=e.class_id JOIN amp_orgs o ON o.id=c.org_id
     JOIN amp_people p ON p.id=e.person_id AND p.deleted_at IS NULL
     WHERE e.class_id=$1 AND e.role='student' AND ${activeToday("e", "o")}
     ORDER BY lower(${STUDENT_NAME}),p.id`,
    [target.classId],
  );
  return rows.rows.map((row) => ({
    id: row.id,
    name: row.name,
    leftOff: left.has(row.id),
  }));
}

async function lockedRow(client: PoolClient, target: Target) {
  await client.query(
    `INSERT INTO amp_scope_settings(scope_kind,scope_id) VALUES($1,$2)
     ON CONFLICT(scope_kind,scope_id) DO NOTHING`,
    [target.kind, scopeId(target)],
  );
  const row = await client.query(
    `SELECT "values",locked FROM amp_scope_settings WHERE scope_kind=$1 AND scope_id=$2 FOR UPDATE`,
    [target.kind, scopeId(target)],
  );
  return row.rows[0] as {
    values: Record<string, unknown>;
    locked: string[];
  };
}
const eventScope = (target: Target) => ({
  orgId: target.orgId,
  targetKind: target.kind,
  targetId: scopeId(target),
});

/** A class's teacher or a school's admin changes this scope's own settings. A
 * value locked above is refused, and a lock sets a rule for everyone below. */
export async function writeExperience(
  repository: SchoolRepository,
  actor: Actor,
  target: Target,
  raw: unknown,
  actorPersonId: string | null,
): Promise<Experience> {
  const input =
    target.kind === "org"
      ? orgExperienceWriteSchema.parse(raw)
      : classExperienceWriteSchema.parse(raw);
  type Key = ExperienceKey | "games";
  const values: Partial<Record<Key, unknown>> = input.values ?? {};
  const locks: Partial<Record<Key, boolean>> = input.locks ?? {};
  const touched = ([...experienceKeys, "games"] as const).filter(
    (key) => values[key] !== undefined || locks[key] !== undefined,
  );
  return repository.transaction(async (client) => {
    const { above } = await chainFor(client, target);
    try {
      assertSettingsWritable(
        above,
        Object.fromEntries(
          touched.map((key) => [key, true]),
        ) as Partial<SchoolSettings>,
      );
    } catch (error) {
      if (error instanceof SettingLockedError)
        throw new SchoolError(409, "setting_locked");
      throw error;
    }
    const current = await lockedRow(client, target);
    const nextValues = { ...current.values };
    const nextLocked = new Set(current.locked);
    for (const key of touched) {
      const value = values[key];
      if (value === null) delete nextValues[key];
      else if (value !== undefined) nextValues[key] = value;
      if (locks[key] === true) nextLocked.add(key);
      if (locks[key] === false) nextLocked.delete(key);
    }
    // The look is "Allow Colorful": a scope keeps Calm, held (off), or
    // nothing. A hold sent with Colorful is dropped, and choosing Colorful
    // over a held Calm frees it in the same write (settings.ts `storedLook`).
    if (touched.includes("look")) {
      const look = storedLook(
        nextValues.look,
        nextLocked.has("look"),
        resolveSettings(above).look.value,
      );
      if (look.held) {
        nextValues.look = look.value;
        nextLocked.add("look");
      } else {
        delete nextValues.look;
        nextLocked.delete("look");
      }
    }
    const pick = (from: Record<string, unknown>) =>
      Object.fromEntries(touched.map((key) => [key, from[key] ?? null]));
    const lockedKeys = [...nextLocked].sort();
    const changed =
      JSON.stringify(pick(current.values)) !==
        JSON.stringify(pick(nextValues)) ||
      JSON.stringify([...current.locked].sort()) !== JSON.stringify(lockedKeys);
    if (changed) {
      await client.query(
        `UPDATE amp_scope_settings SET "values"=$3,locked=$4,updated_at=now() WHERE scope_kind=$1 AND scope_id=$2`,
        [target.kind, scopeId(target), JSON.stringify(nextValues), lockedKeys],
      );
      await recordEvent(client, {
        ...eventScope(target),
        actorPersonId,
        action: "settings.changed",
        detail: {
          before: { values: pick(current.values), locked: current.locked },
          after: { values: pick(nextValues), locked: lockedKeys },
        },
      });
      clearStandingsCache();
      // "Allow Colorful" reaches the screens already open: every student
      // at or under this scope reads their settings again (live/events.ts).
      if (touched.includes("look"))
        await noteScopeSettings(
          client,
          target.kind === "class"
            ? { kind: "class", classId: target.classId }
            : { kind: "org", orgId: target.orgId },
        );
    }
    return experienceView(client, actor, target);
  });
}

/** Leaves a student off this class's board and every wider one. */
export async function setLeftOff(
  repository: SchoolRepository,
  actor: Actor,
  target: Extract<Target, { kind: "class" }>,
  studentId: string,
  raw: unknown,
  actorPersonId: string | null,
): Promise<Experience> {
  const { leftOff } = leaveOffSchema.parse(raw);
  return repository.transaction(async (client) => {
    const { here } = await chainFor(client, target);
    const onRoster = (await classRows(client, target, here)).some(
      (row) => row.id === studentId,
    );
    if (!onRoster) throw new SchoolError(404, "not_found");
    const current = await lockedRow(client, target);
    const list = leftOffIn({
      kind: "class",
      id: target.classId,
      values: current.values,
      locked: [],
    });
    if (list.has(studentId) !== leftOff) {
      if (leftOff) list.add(studentId);
      else list.delete(studentId);
      await client.query(
        `UPDATE amp_scope_settings SET "values"=$3,updated_at=now() WHERE scope_kind=$1 AND scope_id=$2`,
        [
          "class",
          target.classId,
          JSON.stringify({
            ...current.values,
            [LEFT_OFF_KEY]: [...list].sort(),
          }),
        ],
      );
      await recordEvent(client, {
        orgId: target.orgId,
        actorPersonId,
        action: "standings.left_off",
        targetKind: "person",
        targetId: studentId,
        detail: { before: { leftOff: !leftOff }, after: { leftOff } },
      });
      clearStandingsCache();
    }
    return experienceView(client, actor, target);
  });
}

/** A teacher shows or hides their own line on this class's map and board. Only
 * their own: anyone else who reads these settings is told it isn't there. */
export async function setTeacherShown(
  repository: SchoolRepository,
  actor: Actor,
  target: Extract<Target, { kind: "class" }>,
  raw: unknown,
): Promise<Experience> {
  const { shown } = teacherShownSchema.parse(raw);
  return repository.transaction(async (client) => {
    const own = await ownLine(client, actor, target);
    if (!own) throw new SchoolError(404, "not_found");
    if (own.shown !== shown) {
      const current = await lockedRow(client, target);
      const listed = current.values[TEACHERS_HIDDEN_KEY];
      const hidden = new Set(Array.isArray(listed) ? (listed as string[]) : []);
      if (shown) hidden.delete(own.personId);
      else hidden.add(own.personId);
      const values = { ...current.values };
      if (hidden.size) values[TEACHERS_HIDDEN_KEY] = [...hidden].sort();
      else delete values[TEACHERS_HIDDEN_KEY];
      await client.query(
        `UPDATE amp_scope_settings SET "values"=$3,updated_at=now() WHERE scope_kind=$1 AND scope_id=$2`,
        ["class", target.classId, JSON.stringify(values)],
      );
      await recordEvent(client, {
        orgId: target.orgId,
        actorPersonId: own.personId,
        action: "standings.teacher_shown",
        targetKind: "class",
        targetId: target.classId,
        detail: { before: { shown: !shown }, after: { shown } },
      });
    }
    return experienceView(client, actor, target);
  });
}

/** A school's or district's weekly practice target: what it is, who set it,
 * and whether this person can change it. Unset, it follows the org above, then
 * AMP's default (`practice-rules.ts`). */
export async function orgWeeklyTargetView(
  db: Database,
  actor: Actor,
  target: Extract<Target, { kind: "org" }>,
): Promise<OrgWeeklyTarget> {
  const { above, here } = await chainFor(db, target);
  const names = await scopeNames(db, target);
  const family =
    (await db.query("SELECT kind FROM amp_orgs WHERE id=$1", [target.orgId]))
      .rows[0]?.kind === "family";
  const fallback = family ? null : DEFAULT_WEEKLY_TARGET_MINUTES;
  const inherited = resolveSettings(above).weeklyTargetMinutes;
  const resolved = resolveSettings(
    here ? [...above, here] : above,
  ).weeklyTargetMinutes;
  const name = (ref: ScopeRef | null) =>
    ref ? (names.get(ref.id) ?? "") : null;
  return {
    minutes: resolved.value ?? fallback,
    own: here?.values.weeklyTargetMinutes !== undefined,
    inherited: inherited.value ?? fallback,
    setBy: name(resolved.setBy),
    lockedBy:
      resolved.lockedBy?.id === target.orgId ? null : name(resolved.lockedBy),
    canEdit: can(actor, "settings.write", target),
  };
}

/** Sets this org's weekly target, or clears it back to the one above. A
 * target locked above is refused. */
export async function writeOrgWeeklyTarget(
  repository: SchoolRepository,
  actor: Actor,
  target: Extract<Target, { kind: "org" }>,
  raw: unknown,
  actorPersonId: string | null,
): Promise<OrgWeeklyTarget> {
  const { minutes } = orgWeeklyTargetWriteSchema.parse(raw);
  return repository.transaction(async (client) => {
    const { above } = await chainFor(client, target);
    try {
      assertSettingsWritable(above, { weeklyTargetMinutes: 1 });
    } catch (error) {
      if (error instanceof SettingLockedError)
        throw new SchoolError(409, "setting_locked");
      throw error;
    }
    const current = await lockedRow(client, target);
    const before = current.values.weeklyTargetMinutes ?? null;
    if (before !== minutes) {
      const values = { ...current.values };
      if (minutes === null) delete values.weeklyTargetMinutes;
      else values.weeklyTargetMinutes = minutes;
      await client.query(
        `UPDATE amp_scope_settings SET "values"=$3,updated_at=now() WHERE scope_kind=$1 AND scope_id=$2`,
        ["org", target.orgId, JSON.stringify(values)],
      );
      await recordEvent(client, {
        ...eventScope(target),
        actorPersonId,
        action: "settings.changed",
        detail: {
          before: { weeklyTargetMinutes: before },
          after: { weeklyTargetMinutes: minutes },
        },
      });
    }
    return orgWeeklyTargetView(client, actor, target);
  });
}
