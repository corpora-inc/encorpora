import type { Pool, PoolClient } from "pg";
import { skills } from "../curriculum/catalog.js";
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
    db.query<{ frontier: { strands?: Record<string, { level?: number }> } }>(
      "SELECT frontier FROM amp_level_days WHERE learner_id=$1 ORDER BY day DESC LIMIT 1",
      [learnerId],
    ),
  ]);
  const row = work.rows[0]!;
  const strands = level.rows[0]?.frontier?.strands ?? {};
  const answered = new Set(
    row.skills.map((id) => strandOf.get(id)).filter((s) => s !== undefined),
  );
  const levels = ORDER.filter(
    (strand) =>
      answered.has(strand) && typeof strands[strand]?.level === "number",
  ).map((strand) => ({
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
