import type { Pool } from "pg";
import { levelAndRange } from "../../learning/level-check";
import { aiMayReadRecords } from "../../schools/ai-records";
import { SchoolError } from "../../schools/contracts";
import {
  levels,
  perDay,
  totals,
  type LevelEstimate,
} from "../../schools/evidence";
import { practiced } from "../../schools/practice-rules";
import {
  namedRoster,
  readToday,
  strandLabel,
} from "../../schools/teacher-reads";
import { classContext, courseBand } from "../../schools/term-grades";
import { weekStart, type RecentOutcome } from "../../schools/today";
import type { ClassRecords, StudentRecords } from "./class-sheet";
import { resetSince, shiftDay, skillRecords } from "./records";

const byPerson = <T extends { personId: string }>(rows: readonly T[]) =>
  new Map(rows.map((row) => [row.personId, row]));

/** A class's records, from the reads its teacher's own screens use. The one
 * door to them for a model: it asks first whether this class's records may
 * go to one. Its students only, so neither its teachers nor the demo's other
 * visitors are in them. The route decides who may ask. */
export async function classRecords(
  pool: Pool,
  classId: string,
  now?: Date,
): Promise<ClassRecords> {
  if (!(await aiMayReadRecords(pool, classId)))
    throw new SchoolError(404, "not_found");
  const context = await classContext(pool, classId, now);
  const { today } = context;
  const named = await namedRoster(pool, classId);
  const roster = named.map(({ id, learnerId }) => ({
    personId: id,
    learnerId,
  }));
  const learners = roster.map((member) => member.learnerId);
  const monday = weekStart(today);
  const from = shiftDay(today, -27);
  const [board, week, month, last, days, level, before, evidence, reset, full] =
    await Promise.all([
      readToday(pool, context, null),
      totals(pool, roster, { from: monday, to: today }).then(byPerson),
      totals(pool, roster, { from, to: today }).then(byPerson),
      totals(pool, roster, {
        from: shiftDay(monday, -7),
        to: shiftDay(monday, -1),
      }),
      perDay(pool, roster, { from: shiftDay(today, -6), to: today }),
      levels(pool, roster).then(byPerson),
      levels(pool, roster, from).then(byPerson),
      skillRecords<readonly RecentOutcome[] | null>(pool, learners),
      resetSince(pool, learners, from),
      fullNames(
        pool,
        roster.map((member) => member.personId),
      ),
    ]);
  const lately = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6));
  const onToday = new Map(board.students.map((row) => [row.id, row]));
  const none = { problems: 0, independent: 0, activeMinutes: 0, daysActive: 0 };
  const students = named.map((student): StudentRecords => {
    const { id, learnerId, name } = student;
    const row = onToday.get(id);
    const stored = level.get(id);
    const mine = days.filter((day) => day.personId === id);
    const also = full.get(id);
    return {
      personId: id,
      learnerId,
      name,
      ...(also && also !== name ? { also } : {}),
      gradeShown: true,
      week: week.get(id) ?? none,
      month: month.get(id) ?? none,
      daily: lately.map((day) => {
        const did = mine.find((entry) => entry.day === day);
        return {
          day,
          problems: did?.problems ?? 0,
          minutes: did?.activeMinutes ?? 0,
        };
      }),
      level: stored ? levelOf(stored.overall) : null,
      before: reset.has(learnerId)
        ? null
        : (before.get(id)?.overall.level ?? null),
      areas: Object.entries(stored?.strands ?? {})
        .filter(([, estimate]) => estimate.answered > 0)
        .map(([strand, estimate]) => ({
          title: strandLabel(strand),
          level: estimate.level,
        })),
      evidence: evidence.get(learnerId) ?? [],
      practicedToday: practiced(
        row?.todayMinutes ?? 0,
        row?.todayProblems ?? 0,
      ),
      practicedWeek: practiced(row?.weekMinutes ?? 0, row?.weekProblems ?? 0),
      lastActive: row?.lastActive ?? null,
    };
  });
  return {
    today,
    course: courseBand(context.courseBands),
    targetMinutes: board.weeklyTargetMinutes,
    students,
    ready: board.todos.flatMap((todo) =>
      todo.kind === "ready" ? todo.students.map(({ id }) => id) : [],
    ),
    lastWeek: {
      problems: last.reduce((sum, row) => sum + row.problems, 0),
      activeMinutes: last.reduce((sum, row) => sum + row.activeMinutes, 0),
      practiced: last.filter((row) =>
        practiced(row.activeMinutes, row.problems),
      ).length,
    },
  };
}

/** The level as the teacher's screens show it, with its range. */
function levelOf(stored: LevelEstimate) {
  const { level, low = level, high = level } = levelAndRange(stored);
  return { level, low, high, answered: stored.answered };
}

/** What the school's records call a student who goes by another name, so
 * either is hidden. */
async function fullNames(
  pool: Pool,
  people: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  const { rows } = await pool.query<{ id: string; name: string }>(
    `SELECT id,given_name||COALESCE(' '||family_name,'') AS name
     FROM amp_people WHERE id=ANY($1::uuid[]) AND display_name IS NOT NULL`,
    [people],
  );
  return new Map(rows.map((row) => [row.id, row.name]));
}
