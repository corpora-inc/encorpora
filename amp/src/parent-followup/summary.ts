import type { Pool, PoolClient } from "pg";
import { skills, skillTitle } from "../curriculum/catalog.js";
import { areas, strandAreas, type AreaId } from "../curriculum/areas.js";
import {
  areaLevels,
  dashboardLevel,
  type DashboardLevel,
} from "../learning/area-levels.js";
import { levelName } from "../learning/practice-profiles.js";
import { practiceSurfaceSql } from "../learning/practice-time.js";

/** The first session's facts for its note: answers, how many right, active
 * minutes, and the starting level in each strand it answered, read from the
 * learner's own records (attempts, active time, the latest level day). */
export interface FirstSession {
  answers: number;
  correct: number;
  minutes: number;
  /** "Fractions: Grade 3", in the five areas' order. */
  levels: { area: string; level: string }[];
}

const strandOf = new Map(skills.map((skill) => [skill.id, skill.strand]));
/** The strand names a family sees (`schools/teacher-reads.ts`). */
const STRAND_TITLES: Readonly<Record<string, string>> = {
  number: "Numbers",
  operations: "Operations",
  fractions: "Fractions",
  decimals: "Decimals",
  ratio: "Ratios",
  algebra: "Algebra",
  functions: "Functions",
  geometry: "Geometry",
  trigonometry: "Trigonometry",
  measurement: "Measurement",
  data: "Data",
  probability: "Probability",
};
const ORDER = Object.keys(strandAreas);

type Strands = Record<string, { level?: number }>;
type LevelFrontier = { strands?: Strands };

/** The strands a learner answered, in the five areas' order, that have a
 * level. */
const answeredStrands = (skillIds: readonly string[], strands: Strands) => {
  const answered = new Set(
    skillIds.map((id) => strandOf.get(id)).filter((s) => s !== undefined),
  );
  return ORDER.filter(
    (strand) =>
      answered.has(strand) && typeof strands[strand]?.level === "number",
  );
};

export async function firstSession(
  db: Pool | PoolClient,
  learnerId: string,
): Promise<FirstSession> {
  const [work, time, level] = await Promise.all([
    db.query<{ answers: number; correct: number; skills: string[] }>(
      `SELECT count(*)::int AS answers,
         count(*) FILTER (WHERE outcome->>'correct'='true')::int AS correct,
         COALESCE(array_agg(DISTINCT outcome->>'skillId') FILTER (WHERE outcome->>'skillId' IS NOT NULL),'{}') AS skills
       FROM amp_attempts WHERE learner_id=$1`,
      [learnerId],
    ),
    db.query<{ ms: string | null }>(
      `SELECT sum(active_ms) AS ms FROM amp_active_days WHERE learner_id=$1 AND ${practiceSurfaceSql("surface")}`,
      [learnerId],
    ),
    db.query<{ frontier: LevelFrontier }>(
      "SELECT frontier FROM amp_level_days WHERE learner_id=$1 ORDER BY day DESC LIMIT 1",
      [learnerId],
    ),
  ]);
  const row = work.rows[0]!;
  const strands = level.rows[0]?.frontier?.strands ?? {};
  const levels = answeredStrands(row.skills, strands).map((strand) => ({
    area: STRAND_TITLES[strand] ?? strand,
    level: levelName(strands[strand]!.level!),
  }));
  return {
    answers: row.answers,
    correct: row.correct,
    minutes: Number(time.rows[0]?.ms ?? 0) / 60_000,
    levels,
  };
}

/** One area of math in a learner's progress: its level in words, the
 * numbers its bar is drawn from (`areaLevels`, as the app's level by area
 * reads them), and where it stood after the first day of practice when it has
 * risen a grade or more since. */
export interface ProgressArea {
  area: AreaId;
  /** "Number & operations" (curriculum/areas.ts). */
  title: string;
  /** "Grade 4". */
  level: string;
  /** The first day's level in words, when it has risen since; else null. */
  from: string | null;
  /** The best guess, the likely range and the answers behind it. */
  estimate: DashboardLevel;
  /** The first day's level on the grade axis, when `from` is set. */
  then: number | null;
}

/** A learner's work so far, for the progress note and the free-start-finished
 * note: the first session's facts over every answer, the days practiced, the
 * skills practiced, and the level in each area answered with where it stood
 * after the first day of practice when it has risen since (never a fall: a
 * level settling lower is the estimate learning, as at the checkpoints,
 * server/checkpoint.ts). All read from the learner's own records: attempts,
 * active time, the first and latest level days. */
export interface LearnerProgress {
  answers: number;
  correct: number;
  minutes: number;
  /** Days with practice time. */
  days: number;
  /** Skills answered at least once. */
  skills: number;
  /** The three skills answered most, by name. */
  practiced: string[];
  /** The areas with answers, in the five areas' order. */
  levels: ProgressArea[];
  /** The overall level, which the app's scale also holds; null before an
   * answer. */
  overall: DashboardLevel | null;
}

const titleOf = (id: string) =>
  skills.find((skill) => skill.id === id)?.title ?? skillTitle(id);

type StoredFrontier = {
  overall?: Parameters<typeof dashboardLevel>[0];
  strands?: Parameters<typeof areaLevels>[0];
};

export async function learnerProgress(
  db: Pool | PoolClient,
  learnerId: string,
): Promise<LearnerProgress> {
  // One after another: `db` may be one client inside the worker's
  // transaction, which runs one query at a time.
  const work = await db.query<{ answers: number; correct: number }>(
    `SELECT count(*)::int AS answers,
         count(*) FILTER (WHERE outcome->>'correct'='true')::int AS correct
       FROM amp_attempts WHERE learner_id=$1`,
    [learnerId],
  );
  const bySkill = await db.query<{ id: string; n: number }>(
    `SELECT outcome->>'skillId' AS id,count(*)::int AS n FROM amp_attempts
       WHERE learner_id=$1 AND outcome->>'skillId' IS NOT NULL
       GROUP BY 1 ORDER BY 2 DESC,1`,
    [learnerId],
  );
  const time = await db.query<{ ms: string | null; days: number }>(
    `SELECT sum(active_ms) AS ms,count(DISTINCT day) FILTER (WHERE active_ms>0)::int AS days
       FROM amp_active_days WHERE learner_id=$1 AND ${practiceSurfaceSql("surface")}`,
    [learnerId],
  );
  const level = await db.query<{
    first: StoredFrontier | null;
    latest: StoredFrontier | null;
    spans: boolean;
  }>(
    `SELECT (SELECT frontier FROM amp_level_days WHERE learner_id=$1 ORDER BY day LIMIT 1) AS first,
         (SELECT frontier FROM amp_level_days WHERE learner_id=$1 ORDER BY day DESC LIMIT 1) AS latest,
         (SELECT count(*)>1 FROM amp_level_days WHERE learner_id=$1) AS spans`,
    [learnerId],
  );
  const row = work.rows[0]!;
  const ids = bySkill.rows.map((skill) => skill.id);
  const stored = level.rows[0];
  // Each area as the app reads it: the answered-weighted mean of its
  // strands, from the stored estimates (level, likely range, answers).
  const areaOf = (strand: string) => strandAreas[strand];
  const latest = areaLevels(stored?.latest?.strands ?? {}, areaOf);
  const first = stored?.spans
    ? areaLevels(stored.first?.strands ?? {}, areaOf)
    : null;
  const levels = areas.flatMap(({ id, title }): ProgressArea[] => {
    const now = latest[id];
    if (!now) return [];
    const then = first?.[id]?.level;
    const rose =
      typeof then === "number" && Math.round(now.level) > Math.round(then);
    return [
      {
        area: id,
        title,
        level: levelName(now.level),
        from: rose ? levelName(then) : null,
        estimate: now,
        then: rose ? then : null,
      },
    ];
  });
  return {
    answers: row.answers,
    correct: row.correct,
    minutes: Number(time.rows[0]?.ms ?? 0) / 60_000,
    days: time.rows[0]?.days ?? 0,
    skills: ids.length,
    practiced: ids.slice(0, 3).map(titleOf),
    levels,
    overall: dashboardLevel(stored?.latest?.overall),
  };
}

/**
 * The skill a learner left off at, by its title, or null: the problem on
 * screen when they stopped. Practice serves the next problem as soon as an
 * answer is recorded (server/practice-serve.ts `serveBatch`), so the newest
 * problem practice served, still unanswered and unskipped, is that one, and
 * the app's own "Up next" (features/level/FirstResult) is its skill. Only
 * under the learner's current practice settings, the epoch and revision the
 * app's resume checks (`resumeProblemId`): a problem from before a reset or
 * a change of practice is not where they are now. Null when nothing is
 * open. It says where the learner was, never what comes next: the app
 * resumes that problem only in the same tab, and a new tab or the phone
 * plans a fresh one.
 */
export async function nextSkill(
  db: Pool | PoolClient,
  learnerId: string,
): Promise<string | null> {
  const open = await db.query<{ skill: string | null }>(
    `SELECT CASE WHEN NOT COALESCE((i.content->>'skipped')::boolean,false)
         AND NOT EXISTS(SELECT 1 FROM amp_attempts a WHERE a.problem_id=i.id)
         AND COALESCE((i.content->>'practiceEpoch')::int,0)=COALESCE((s.state->>'epoch')::int,0)
         AND COALESCE((i.content->>'practiceRevision')::int,0)=COALESCE((s.state->>'revision')::int,0)
       THEN i.content->'public'->>'skillId' END AS skill
       FROM amp_instances i
       LEFT JOIN amp_practice_settings s ON s.learner_id=i.learner_id
       WHERE i.learner_id=$1 AND i.content ? 'selection'
       ORDER BY i.created_at DESC LIMIT 1`,
    [learnerId],
  );
  const id = open.rows[0]?.skill;
  return id ? (skills.find((skill) => skill.id === id)?.title ?? null) : null;
}
