import type { Pool, PoolClient } from "pg";
import { skills, skillTitle } from "../curriculum/catalog.js";
import { strandAreas } from "../curriculum/areas.js";
import { levelName } from "../learning/practice-profiles.js";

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
      "SELECT sum(active_ms) AS ms FROM amp_active_days WHERE learner_id=$1",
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

/** A learner's work so far, for the progress note and the free-start-finished
 * note: the first session's facts over every answer, the days practiced, the
 * skills practiced, and the level in each strand answered with where it
 * stood after the first day of practice when it has risen since (never a
 * fall: a level settling lower is the estimate learning, as at the
 * checkpoints, server/checkpoint.ts). All read from the learner's own
 * records: attempts, active time, the first and latest level days. */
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
  /** "Fractions: Grade 4", in the five areas' order; `from` the first day's
   * level when the level has risen a grade or more since. */
  levels: { area: string; level: string; from: string | null }[];
}

const titleOf = (id: string) =>
  skills.find((skill) => skill.id === id)?.title ?? skillTitle(id);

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
       FROM amp_active_days WHERE learner_id=$1`,
    [learnerId],
  );
  const level = await db.query<{
    first: LevelFrontier | null;
    latest: LevelFrontier | null;
    spans: boolean;
  }>(
    `SELECT (SELECT frontier FROM amp_level_days WHERE learner_id=$1 ORDER BY day LIMIT 1) AS first,
         (SELECT frontier FROM amp_level_days WHERE learner_id=$1 ORDER BY day DESC LIMIT 1) AS latest,
         (SELECT count(*)>1 FROM amp_level_days WHERE learner_id=$1) AS spans`,
    [learnerId],
  );
  const row = work.rows[0]!;
  const ids = bySkill.rows.map((skill) => skill.id);
  const latest = level.rows[0]?.latest?.strands ?? {};
  const first = level.rows[0]?.spans
    ? (level.rows[0]?.first?.strands ?? {})
    : {};
  const levels = answeredStrands(ids, latest).map((strand) => {
    const now = latest[strand]!.level!;
    const then = first[strand]?.level;
    return {
      area: STRAND_TITLES[strand] ?? strand,
      level: levelName(now),
      from:
        typeof then === "number" && Math.round(now) > Math.round(then)
          ? levelName(then)
          : null,
    };
  });
  return {
    answers: row.answers,
    correct: row.correct,
    minutes: Number(time.rows[0]?.ms ?? 0) / 60_000,
    days: time.rows[0]?.days ?? 0,
    skills: ids.length,
    practiced: ids.slice(0, 3).map(titleOf),
    levels,
  };
}
