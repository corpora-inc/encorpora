import { SchoolError } from "./contracts.js";
import { adultNameSql } from "../account/profile.js";
import type { Pool } from "pg";
import { levelAndRange, levelRange } from "../learning/level-check.js";
import { EARNED_AFTER } from "../learning/earned.js";
import {
  classRoster,
  haveWorked,
  levels,
  perDay,
  perSkill,
  totals,
  type RosterMember,
} from "./evidence.js";
import {
  componentSentence,
  DEFAULT_GRADE_POLICY,
  rangeLetters,
  type GradeComponentId,
  type GradeSuggestion,
} from "./grade-policy.js";
import {
  classContext,
  classSummaryOf,
  countedObjectives,
  courseBand,
  currentTerm,
  gradebookRows,
  objectivesBySpan,
  PERSON_FIRST,
  proposedCurve,
  standardLetters,
  PERSON_NAME,
  skillStrandOf,
  skillBandOf,
  skillTitleOf,
  termById,
  termCurve,
  termRoster,
  termsFor,
  toSuggestionResource,
  weeklyTargetFor,
  workSamples,
  type ClassContext,
  type GainedObjective,
  type Term,
  type TermStudent,
} from "./term-grades.js";
import type {
  ClassSkillResponse,
  StudentSkillResponse,
  EvidenceResponse,
  GradebookResponse,
  MapResponse,
  ProgressRecord,
  ReportCardsResponse,
  StudentRecordResponse,
  StudentTimeResponse,
  TimePeriod,
  TimeResponse,
  TodayResponse,
  WorkItem,
} from "./teacher-contracts.js";
import { shownTeachers } from "./teacher-line.js";
import { visibleToSql } from "./demo/sql.js";
import {
  curveLetters,
  curveSentence,
  type CurveLetter,
} from "./grade-curve.js";
import { helpWeeks } from "./help-events.js";
import { practiceCounts } from "./practice-rules.js";
import { lessonFor } from "./today-lesson.js";
import {
  missedSkills,
  firstDays,
  todayTodos,
  weekStart,
  type RecentOutcome,
  type TodayInput,
  type TodayStudent,
} from "./today.js";

const DAY = 86_400_000;
/** Before any AMP record: a span from here covers every day of one. */
const EVER = "2000-01-01";
const shift = (iso: string, days: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + days * DAY)
    .toISOString()
    .slice(0, 10);

type Named = {
  id: string;
  learnerId: string;
  name: string;
  first: string;
  gradeLevel: number | null;
  identifier: string | null;
};
/** Who is in a class today, with what a screen calls them. */
export async function namedRoster(
  pool: Pool,
  classId: string,
): Promise<Named[]> {
  const roster = await classRoster(pool, classId);
  if (!roster.length) return [];
  const { rows } = await pool.query(
    `SELECT p.id,p.learner_id AS "learnerId",${PERSON_NAME} AS name,${PERSON_FIRST} AS first,
       p.grade_level AS "gradeLevel",p.identifier
     FROM amp_people p WHERE p.id=ANY($1::uuid[]) ORDER BY lower(${PERSON_NAME}),p.id`,
    [roster.map((member) => member.personId)],
  );
  return rows;
}
const members = (named: readonly Named[]): RosterMember[] =>
  named.map(({ id, learnerId }) => ({ personId: id, learnerId }));

const teacherOf = async (pool: Pool, personId: string | null) =>
  personId
    ? ((
        await pool.query(
          `SELECT ${adultNameSql()} AS name FROM amp_people p WHERE p.id=$1`,
          [personId],
        )
      ).rows[0]?.name ?? null)
    : null;

const tenth = (value: number) => Math.round(value * 10) / 10;
const partOfDay = (hour: number): TodayResponse["partOfDay"] =>
  hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";

/** Today for one class: to-dos, the week's facts, from rollups and skill
 * evidence for the roster. No learner locks, no replay. */
export async function readToday(
  pool: Pool,
  context: ClassContext,
  actorPersonId: string | null,
  /** Authorized ownership projection; IDs key children, not class persons.
   * Its aggregates and tasks must be computed before any presentation. */
  projection?: { children: Named[]; weeklyTargetMinutes: number | null },
): Promise<Omit<TodayResponse, "canPrint">> {
  const named = projection?.children ?? (await namedRoster(pool, context.id));
  const roster = members(named);
  const policy = DEFAULT_GRADE_POLICY;
  const today = context.today;
  const from = weekStart(today);
  const horizon = shift(today, -policy.today.recentDays);
  const lookback = shift(from, -28);
  const [
    week,
    month,
    day,
    level,
    target,
    teacherName,
    evidence,
    objectives,
    skillsThisWeek,
  ] = await Promise.all([
    totals(pool, roster, { from, to: today }),
    totals(pool, roster, { from: lookback, to: today }),
    totals(pool, roster, { from: today, to: today }),
    levels(pool, roster),
    projection
      ? Promise.resolve({ minutes: projection.weeklyTargetMinutes })
      : weeklyTargetFor(pool, context),
    teacherOf(pool, actorPersonId),
    pool
      .query(
        `SELECT learner_id,skill_id,state->'recentOutcomes' AS recent FROM amp_skill_evidence
           WHERE learner_id=ANY($1::text[]) AND (state->'recentOutcomes'->-1->>'createdAt')::timestamptz>=$2::date`,
        [roster.map((member) => member.learnerId), horizon],
      )
      .then(
        (result) =>
          result.rows as {
            learner_id: string;
            skill_id: string;
            recent: RecentOutcome[];
          }[],
      ),
    objectivesBySpan(
      pool,
      named.map((student): TermStudent => ({
        ...student,
        from,
        to: today,
        beginOn: from,
        endOn: null,
      })),
      policy,
      // A family's week counts what its children earned, as their pages and
      // Pathways do (learning/earned.ts); a class counts a grade's objectives.
      projection ? EARNED_AFTER : undefined,
    ),
    perSkill(pool, roster, { from, to: today }),
  ]);
  const byPerson = <T extends { personId: string }>(rows: readonly T[]) =>
    new Map(rows.map((row) => [row.personId, row]));
  const weekRows = byPerson(week);
  const monthRows = byPerson(month);
  const dayRows = byPerson(day);
  const levelRows = byPerson(level);
  const learnerToPerson = new Map(
    named.map((student) => [student.learnerId, student.id]),
  );
  const students = named.map((student): TodayStudent => {
    const thisWeek = weekRows.get(student.id);
    const lately = monthRows.get(student.id);
    const stored = levelRows.get(student.id);
    const earlierMinutes =
      (lately?.activeMinutes ?? 0) - (thisWeek?.activeMinutes ?? 0);
    return {
      id: student.id,
      name: student.name,
      first: student.first,
      gradeLevel: student.gradeLevel,
      level: stored
        ? { overall: stored.overall, strands: stored.strands }
        : null,
      weekMinutes: thisWeek?.activeMinutes ?? 0,
      weekProblems: thisWeek?.problems ?? 0,
      todayMinutes: dayRows.get(student.id)?.activeMinutes ?? 0,
      todayProblems: dayRows.get(student.id)?.problems ?? 0,
      usualWeeklyMinutes: earlierMinutes > 0 ? earlierMinutes / 4 : null,
      lastActive: lately?.lastActive ?? null,
      daysEver: lately?.daysEver ?? 0,
      review: lately?.review ?? 0,
      reviewIndependent: lately?.reviewIndependent ?? 0,
      objectivesThisWeek: countedObjectives(
        objectives.get(student.id) ?? [],
        projection ? null : stored?.overall.level,
        policy,
      ).length,
    };
  });
  const course = courseBand(context.courseBands);
  const family = context.orgKind === "family";
  const input: TodayInput = {
    today,
    family,
    students,
    skills: evidence.map((row) => ({
      studentId: learnerToPerson.get(row.learner_id)!,
      skillId: row.skill_id,
      recent: row.recent,
    })),
    course,
    weeklyTargetMinutes: target.minutes,
    skillTitle: skillTitleOf,
    skillBand: skillBandOf,
    lessonFor,
  };
  const todos = todayTodos(input, policy);
  return {
    class: classSummaryOf(context),
    family,
    weeklyTargetMinutes: target.minutes,
    students: named.map((student, index) => {
      const stored = levelRows.get(student.id);
      const day = dayRows.get(student.id);
      return {
        id: student.id,
        // A family's own children are matched to their learners on screen.
        ...(family ? { learnerId: student.learnerId } : {}),
        name: student.name,
        gradeLevel: student.gradeLevel,
        level: stored ? levelAndRange(stored.overall) : null,
        provisional: !stored || stored.overall.answered < PROVISIONAL_ANSWERS,
        // To a tenth, as the rollup keeps them: a screen rounds, so a
        // class of 20-second sessions reads "<1", never a median of 0.
        todayMinutes: tenth(day?.activeMinutes ?? 0),
        todayProblems: day?.problems ?? 0,
        weekMinutes: tenth(students[index]!.weekMinutes),
        weekProblems: students[index]!.weekProblems,
        lastActive: students[index]!.lastActive,
      };
    }),
    teacherName,
    today,
    partOfDay: partOfDay(context.hour),
    todos,
    firstDays: firstDays(input, todos, policy),
    week: {
      from,
      minutes: tenth(week.reduce((sum, row) => sum + row.activeMinutes, 0)),
      problems: week.reduce((sum, row) => sum + row.problems, 0),
      skills: new Set(
        skillsThisWeek.filter((row) => row.skillId).map((row) => row.skillId),
      ).size,
      objectives: students.reduce(
        (sum, student) => sum + student.objectivesThisWeek,
        0,
      ),
      // By the rule Today's "practiced today" uses, over the same rows.
      working: practiceCounts(students).week,
      students: named.length,
    },
  };
}

const STRAND_LABELS: Record<string, string> = {
  number: "Numbers",
  operations: "Operations",
  fractions: "Fractions",
  decimals: "Decimals",
  ratio: "Ratios",
  algebra: "Algebra",
  functions: "Functions",
  geometry: "Geometry",
  measurement: "Measurement",
  data: "Data",
  probability: "Probability",
  modeling: "Modeling",
  reasoning: "Reasoning",
  trigonometry: "Trigonometry",
};
export const strandLabel = (id: string) =>
  STRAND_LABELS[id] ?? id[0]!.toUpperCase() + id.slice(1);

/** Fewer answers than this and a level is mostly its starting guess. */
const PROVISIONAL_ANSWERS = 20;
type StoredLevel = Awaited<ReturnType<typeof levels>>[number];
const mapLevel = (row: StoredLevel | undefined) => ({
  provisional: !row || row.overall.answered < PROVISIONAL_ANSWERS,
  level: row
    ? {
        overall: {
          ...levelAndRange(row.overall),
          answered: row.overall.answered,
        },
        strands: Object.fromEntries(
          Object.entries(row.strands).map(([id, estimate]) => [
            id,
            levelAndRange(estimate),
          ]),
        ),
      }
    : null,
});
/** Every student's stored level, on the ground they're graded against, and
 * each teacher who practices and shows here as a line of their own. The
 * strands are the students': a teacher's work never adds a column.
 * `readerAccountId` marks the reader's own line. */
export async function readMap(
  pool: Pool,
  context: ClassContext,
  readerAccountId: string | null = null,
): Promise<MapResponse> {
  const [named, teachers] = await Promise.all([
    namedRoster(pool, context.id),
    shownTeachers(pool, context.id, readerAccountId),
  ]);
  const [levelRows, worked] = await Promise.all([
    levels(pool, [...members(named), ...teachers]),
    haveWorked(
      pool,
      members(named).map((member) => member.learnerId),
    ),
  ]);
  const stored = new Map(levelRows.map((row) => [row.personId, row]));
  const course = courseBand(context.courseBands);
  const evidence = new Map<string, number>();
  for (const student of named)
    for (const [id, estimate] of Object.entries(
      stored.get(student.id)?.strands ?? {},
    ))
      evidence.set(id, (evidence.get(id) ?? 0) + estimate.answered);
  return {
    class: classSummaryOf(context),
    strands: [...evidence.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([id]) => ({ id, label: strandLabel(id) })),
    students: named.map((student) => ({
      id: student.id,
      name: student.name,
      first: student.first,
      gradeLevel: student.gradeLevel,
      ...mapLevel(stored.get(student.id)),
      started: worked.has(student.learnerId),
      reference: course
        ? { from: course.from, to: course.to }
        : student.gradeLevel === null
          ? null
          : { from: student.gradeLevel - 0.5, to: student.gradeLevel + 0.5 },
    })),
    teachers: teachers.map((teacher) => ({
      id: teacher.personId,
      name: teacher.name,
      adultName: teacher.adultName,
      first: teacher.first,
      you: teacher.accountId === readerAccountId,
      ...mapLevel(stored.get(teacher.personId)),
      reference: course ? { from: course.from, to: course.to } : null,
    })),
  };
}

export async function readGradebook(
  pool: Pool,
  context: ClassContext,
  requestedTerm: string | undefined,
  canEdit: boolean,
): Promise<Omit<GradebookResponse, "lms">> {
  const terms = await termsFor(pool, context);
  const term = requestedTerm
    ? termById(terms, requestedTerm)
    : currentTerm(terms, context.today);
  const target = await weeklyTargetFor(pool, context);
  const rows = term ? await gradebookRows(pool, context, term, target) : [];
  const own = term ? await termCurve(pool, context, term, rows) : null;
  return {
    class: classSummaryOf(context),
    terms,
    term,
    weeklyTargetMinutes: target.minutes,
    targetLocked: target.locked,
    targetOwn: target.own,
    inheritedTargetMinutes: target.inherited,
    canEdit,
    students: rows.map(({ student, suggestion, final, revision }) => ({
      id: student.id,
      name: student.name,
      first: student.first,
      identifier: student.identifier,
      suggestion: toSuggestionResource(suggestion),
      final,
      revision,
    })),
    curve:
      term && rows.length
        ? {
            own,
            proposed: proposedCurve(rows),
            standard: Object.fromEntries(
              curveLetters.map((letter) => [
                letter,
                standardLetters(rows).filter((found) => found === letter)
                  .length,
              ]),
            ) as Record<CurveLetter, number>,
          }
        : null,
  };
}

const COMPONENT_LABELS: Record<GradeComponentId, string> = {
  course: "Course progress",
  growth: "Growth",
  practice: "Practice",
  retention: "Retention",
};
const WORK_PAGE = 12;
/** "Why a B?", or "Why B to A−?" when the range spans letters. */
function whyQuestion(
  letters: string | null,
  status: GradeSuggestion["status"],
): string {
  if (status === "facts-only") return "What the work shows";
  if (!letters) return "Why no range yet?";
  if (letters.includes(" to ")) return `Why ${letters}?`;
  return `Why ${/^[AF]/.test(letters) ? "an" : "a"} ${letters}?`;
}

/** Why a student's grade reads as it does: each component in one sentence with
 * its number, objectives with their dates, and the actual problems. */
export async function readEvidence(
  pool: Pool,
  context: ClassContext,
  termId: string,
  personId: string,
  offset: number,
  canEdit: boolean,
): Promise<EvidenceResponse | null> {
  const terms = await termsFor(pool, context);
  const term = termById(terms, termId);
  const target = await weeklyTargetFor(pool, context);
  const rows = await gradebookRows(pool, context, term, target);
  const row = rows.find((entry) => entry.student.id === personId);
  if (!row) return null;
  const span = { from: row.from, to: row.to };
  // A removed student's frozen grade stands; their learning data has gone.
  const learner = row.learnerId;
  const [objectives, work]: [GainedObjective[], WorkItem[]] = learner
    ? await Promise.all([
        objectivesBySpan(pool, [
          {
            ...row.student,
            learnerId: learner,
            gradeLevel: null,
            ...span,
            beginOn: span.from,
            endOn: null,
          },
        ]).then((found) => found.get(row.student.id) ?? []),
        workSamples(
          pool,
          learner,
          span,
          context.timezone,
          WORK_PAGE + 1,
          offset,
        ),
      ])
    : [[], []];
  const resource = toSuggestionResource(row.suggestion);
  return {
    student: {
      id: row.student.id,
      name: row.student.name,
      first: row.student.first,
    },
    class: classSummaryOf(context),
    term,
    canEdit: canEdit && term.state === "open",
    final: row.final,
    suggestion: resource,
    question: whyQuestion(rangeLetters(row.suggestion), row.suggestion.status),
    basis:
      row.suggestion.curve && row.suggestion.status === "ready"
        ? curveSentence({
            ...row.suggestion.curve,
            letterHigh: row.suggestion.letterHigh!,
            letterLow: row.suggestion.letterLow!,
          })
        : null,
    lines: row.suggestion.components.map((component, index) => ({
      id: component.id,
      label: COMPONENT_LABELS[component.id],
      weight: component.weight,
      score: resource.components[index]!.score,
      sentence: componentSentence(component),
    })),
    joined: row.beginOn && row.beginOn > term.startsOn ? row.beginOn : null,
    left:
      row.endOn && row.endOn <= term.endsOn && row.endOn <= context.today
        ? row.endOn
        : null,
    objectives: countedObjectives(
      objectives,
      row.suggestion.inputs.startLevel?.level,
    ).map(({ skillId, day }) => ({
      skillId,
      day,
      title: skillTitleOf(skillId),
      strand: skillStrandOf(skillId),
    })),
    work: work.slice(0, WORK_PAGE),
    nextOffset: work.length > WORK_PAGE ? offset + WORK_PAGE : null,
  };
}

/** Inclusive calendar days; shared by every Time JSON and CSV reader. */
export const MAX_TIME_DAYS = 400;

/** The dates a report covers, in the school's timezone. */
export async function periodRange(
  pool: Pool,
  context: ClassContext,
  period: TimePeriod,
  from?: string,
): Promise<{ from: string; to: string }> {
  const today = context.today;
  let range: { from: string; to: string };
  if (period === "week") range = { from: weekStart(today), to: today };
  else if (period === "month")
    range = { from: shift(weekStart(today), -21), to: today };
  else {
    const term = context.sessionId
      ? currentTerm(await termsFor(pool, context), today)
      : null;
    range =
      term && term.startsOn <= today
        ? {
            from: term.startsOn,
            to: term.endsOn < today ? term.endsOn : today,
          }
        : { from: shift(weekStart(today), -21), to: today };
  }
  if (from !== undefined) range.from = from;
  if (range.from > range.to) throw new SchoolError(400, "invalid_time_range");
  const days =
    (Date.parse(`${range.to}T00:00:00Z`) -
      Date.parse(`${range.from}T00:00:00Z`)) /
      86_400_000 +
    1;
  if (days > MAX_TIME_DAYS) throw new SchoolError(400, "time_range_too_long");
  return range;
}

function mondays({ from, to }: { from: string; to: string }): string[] {
  const weeks: string[] = [];
  for (let week = weekStart(from); week <= to; week = shift(week, 7))
    weeks.push(week);
  return weeks;
}
const asMembers = (students: readonly TermStudent[]): RosterMember[] =>
  students.map(({ id, learnerId }) => ({ personId: id, learnerId }));

export async function readTime(
  pool: Pool,
  context: ClassContext,
  period: TimePeriod,
  from?: string,
): Promise<TimeResponse> {
  const range = await periodRange(pool, context, period, from);
  const students = await termRoster(pool, context.id, range);
  const roster = asMembers(students);
  const weeks = mondays(range);
  const [days, skills, target, help] = await Promise.all([
    perDay(pool, roster, range),
    perSkill(pool, roster, range),
    weeklyTargetFor(pool, context),
    helpWeeks(
      pool,
      students.map((student) => ({
        learnerId: student.learnerId,
        from: student.from,
        to: student.to,
      })),
      weeks,
    ),
  ]);
  const spanOf = new Map(students.map((student) => [student.id, student]));
  const enrolled = days.filter((row) => {
    const span = spanOf.get(row.personId)!;
    return row.day >= span.from && row.day <= span.to;
  });
  const skillTotals = new Map<string, { minutes: number; problems: number }>();
  for (const row of skills) {
    if (!row.skillId) continue;
    const entry = skillTotals.get(row.skillId) ?? { minutes: 0, problems: 0 };
    entry.minutes += row.activeMinutes;
    entry.problems += row.problems;
    skillTotals.set(row.skillId, entry);
  }
  return {
    class: classSummaryOf(context),
    period,
    range,
    weeks,
    weeklyTargetMinutes: target.minutes,
    help,
    students: students.map((student) => {
      const rows = enrolled.filter((row) => row.personId === student.id);
      return {
        id: student.id,
        name: student.name,
        first: student.first,
        minutes: Math.round(
          rows.reduce((sum, row) => sum + row.activeMinutes, 0),
        ),
        problems: rows.reduce((sum, row) => sum + row.problems, 0),
        from: student.from,
        to: student.to,
        days: rows.map((row) => ({
          day: row.day,
          minutes: row.activeMinutes,
          problems: row.problems,
        })),
      };
    }),
    skills: [...skillTotals.entries()]
      .sort(
        (a, b) => b[1].minutes - a[1].minutes || b[1].problems - a[1].problems,
      )
      .slice(0, 12)
      .map(([skillId, entry]) => ({
        skillId,
        title: skillTitleOf(skillId),
        strand: skillStrandOf(skillId),
        minutes: Math.round(entry.minutes),
        problems: entry.problems,
      })),
  };
}

/** One student's days and skills, bound to this class's roster. */
export async function readStudentTime(
  pool: Pool,
  context: ClassContext,
  period: TimePeriod,
  personId: string,
  from?: string,
): Promise<StudentTimeResponse | null> {
  const range = await periodRange(pool, context, period, from);
  const student = (await termRoster(pool, context.id, range)).find(
    (entry) => entry.id === personId,
  );
  if (!student) return null;
  const span = { from: student.from, to: student.to };
  const roster = asMembers([student]);
  const [days, skills] = await Promise.all([
    perDay(pool, roster, span),
    perSkill(pool, roster, span),
  ]);
  return {
    student: { id: student.id, name: student.name, first: student.first },
    range: span,
    days: days.map((row) => ({
      day: row.day,
      minutes: row.activeMinutes,
      problems: row.problems,
    })),
    skills: skills
      .filter((row) => row.skillId)
      .sort(
        (a, b) => b.activeMinutes - a.activeMinutes || b.problems - a.problems,
      )
      .slice(0, 8)
      .map((row) => ({
        skillId: row.skillId,
        title: skillTitleOf(row.skillId),
        strand: skillStrandOf(row.skillId),
        minutes: Math.round(row.activeMinutes),
        problems: row.problems,
      })),
  };
}

/** The class's teachers by name; another visitor of a shared demo than
 * `viewer` (an account) isn't named. */
export async function teachersOf(
  pool: Pool,
  context: ClassContext,
  viewer: string | null = null,
) {
  const { rows } = await pool.query(
    `SELECT ${adultNameSql()} AS name FROM amp_enrollments e JOIN amp_people p ON p.id=e.person_id
     WHERE e.class_id=$1 AND e.role='teacher' AND p.deleted_at IS NULL
       AND e.begin_on<=$2::date AND (e.end_on IS NULL OR e.end_on>$2::date)
       AND ${visibleToSql("p", "$3::text")}
     ORDER BY e.begin_on,p.id`,
    [context.id, context.today, viewer],
  );
  return rows.map((row) => row.name as string | null);
}

export async function readReportCards(
  pool: Pool,
  context: ClassContext,
  termId: string,
  viewer: string | null = null,
): Promise<ReportCardsResponse> {
  const terms = await termsFor(pool, context);
  const term = termById(terms, termId);
  const target = await weeklyTargetFor(pool, context);
  const [rows, teachers] = await Promise.all([
    gradebookRows(pool, context, term, target),
    teachersOf(pool, context, viewer),
  ]);
  const course = courseBand(context.courseBands);
  return {
    ...(context.orgKind === "family"
      ? {
          family: {
            displayName: context.familyDisplayName ?? null,
            parentName: context.parentName ?? null,
          },
        }
      : {}),
    school: context.orgName,
    class: { name: context.name, course: course?.label ?? context.name },
    term,
    teacherNames: teachers,
    teachers: teachers.filter((name): name is string => name !== null),
    students: rows.map(({ student, suggestion, final }) => {
      const end = suggestion.inputs.endLevel;
      return {
        id: student.id,
        name: student.name,
        identifier: student.identifier,
        final,
        minutes: Math.round(suggestion.inputs.activeMinutes),
        objectivesGained: suggestion.inputs.objectivesGained,
        // The likely range every other screen and report gives.
        levelFrom: end ? levelRange(end)[0] : null,
        levelTo: end ? levelRange(end)[1] : null,
      };
    }),
  };
}

/** One learner's own progress as a record shows it: levels on every strand,
 * the last 12 weeks of time, objectives gained over the last year and recent
 * work. A teacher's student record and an adult's own record both read this,
 * from the same rollups. `member.personId` keys the rollup reads; an adult
 * learner, who has no person row, passes its learner id. */
export async function readProgress(
  pool: Pool,
  member: RosterMember & { gradeLevel: number | null },
  timezone: string,
  today: string,
  reference: { from: number; to: number } | null,
  /** "counted": objectives as a grade counts them (shown twice on their
   * own, above the student's working level less the reach, this year).
   * "all": every skill earned (learning/earned.ts), ever, for a family's or
   * an adult's own record, where something earned never disappears: the
   * same skills Pathways lights. */
  objectiveList: "counted" | "all" = "counted",
): Promise<ProgressRecord> {
  const roster: RosterMember[] = [
    { personId: member.personId, learnerId: member.learnerId },
  ];
  const firstWeek = shift(weekStart(today), -7 * 11);
  const lastTerm = shift(today, -365);
  const all = objectiveList === "all";
  // Earned stays earned: the whole record, not this year's.
  const since = all ? EVER : lastTerm;
  const [stored, days, objectives, work] = await Promise.all([
    levels(pool, roster),
    perDay(pool, roster, { from: firstWeek, to: today }),
    objectivesBySpan(
      pool,
      [
        {
          id: member.personId,
          learnerId: member.learnerId,
          name: "",
          first: "",
          identifier: null,
          gradeLevel: member.gradeLevel,
          from: since,
          to: today,
          beginOn: since,
          endOn: null,
        },
      ],
      DEFAULT_GRADE_POLICY,
      all ? EARNED_AFTER : undefined,
    ),
    workSamples(
      pool,
      member.learnerId,
      { from: lastTerm, to: today },
      timezone,
      8,
    ),
  ]);
  const level = stored[0] ?? null;
  const gained = countedObjectives(
    objectives.get(member.personId) ?? [],
    level && !all ? level.overall.level - 1 : null,
  );
  const weekly = new Map<string, number>();
  const answers = new Map<string, number>();
  for (const row of days) {
    const week = weekStart(row.day);
    weekly.set(week, (weekly.get(week) ?? 0) + row.activeMinutes);
    answers.set(week, (answers.get(week) ?? 0) + row.problems);
  }
  return {
    level: level
      ? {
          overall: {
            ...levelAndRange(level.overall),
            answered: level.overall.answered,
          },
          strands: Object.fromEntries(
            Object.entries(level.strands).map(([id, estimate]) => [
              id,
              levelAndRange(estimate),
            ]),
          ),
        }
      : null,
    reference,
    strands: level
      ? Object.entries(level.strands)
          .sort(
            (a, b) => b[1].answered - a[1].answered || a[0].localeCompare(b[0]),
          )
          .map(([id]) => ({ id, label: strandLabel(id) }))
      : [],
    // A family's or an adult's own record: exact minutes, rounded once as
    // they are shown (web/lib/practice-minutes.ts), so a week of 40 seconds
    // is "<1 min" here as on Today. A teacher's record keeps whole minutes.
    weeks: mondays({ from: firstWeek, to: today }).map((week) => ({
      week,
      minutes: all
        ? (weekly.get(week) ?? 0)
        : Math.round(weekly.get(week) ?? 0),
      problems: answers.get(week) ?? 0,
    })),
    // Counted before the list below is cut to the latest.
    ...(all ? { earned: gained.length } : { gained: gained.length }),
    objectives: gained.slice(0, 10).map(({ skillId, day }) => ({
      skillId,
      day,
      title: skillTitleOf(skillId),
      strand: skillStrandOf(skillId),
    })),
    work,
  };
}
export const shiftDay = shift;

type VisibleClass = { id: string; orgId: string; path: string[] };
/** Everything about one student the actor may see: levels and time are the
 * student's; grades are read only for classes in `classes`. */
export async function readStudentRecord(
  pool: Pool,
  personId: string,
  classes: readonly VisibleClass[],
  grades: (classId: string) => boolean,
): Promise<StudentRecordResponse | null> {
  const person = (
    await pool.query(
      `SELECT p.id,p.learner_id AS "learnerId",${PERSON_NAME} AS name,${PERSON_FIRST} AS first,
         p.grade_level AS "gradeLevel",p.identifier,p.timezone,
         (SELECT o.name FROM amp_org_roles r JOIN amp_orgs o ON o.id=r.org_id
          WHERE r.person_id=p.id AND r.role='student' ORDER BY r.begin_on DESC,o.id LIMIT 1) AS "orgName"
       FROM amp_people p WHERE p.id=$1 AND p.deleted_at IS NULL AND p.learner_id IS NOT NULL`,
      [personId],
    )
  ).rows[0];
  if (!person) return null;
  const today = (
    await pool.query(
      "SELECT to_char(now() AT TIME ZONE $1,'YYYY-MM-DD') AS today",
      [person.timezone],
    )
  ).rows[0].today as string;
  const contexts = await Promise.all(
    classes.map((entry) => classContext(pool, entry.id)),
  );
  const course =
    contexts.map((context) => courseBand(context.courseBands)).find(Boolean) ??
    null;
  const helpWeekList = mondays({
    from: shift(weekStart(today), -7 * 11),
    to: today,
  });
  const [progress, signIn, gradeRows, help, targets, evidence] =
    await Promise.all([
      readProgress(
        pool,
        {
          personId: person.id,
          learnerId: person.learnerId,
          gradeLevel: person.gradeLevel,
        },
        person.timezone,
        today,
        course
          ? { from: course.from, to: course.to }
          : person.gradeLevel === null
            ? null
            : { from: person.gradeLevel - 0.5, to: person.gradeLevel + 0.5 },
      ),
      pool.query(
        `SELECT
         (SELECT max(k.created_at) FROM amp_person_credentials k
          WHERE k.person_id=$1 AND k.kind='card' AND k.revoked_at IS NULL AND (k.expires_at IS NULL OR k.expires_at>now())) AS "cardIssuedAt",
         EXISTS(SELECT 1 FROM amp_person_credentials k WHERE k.person_id=$1 AND k.kind='picture' AND k.revoked_at IS NULL) AS "picturesSet",
         EXISTS(SELECT 1 FROM amp_person_credentials k WHERE k.person_id=$1 AND k.kind='picture' AND k.revoked_at IS NULL AND k.locked_until>now()) AS locked,
         (SELECT count(*)::int FROM amp_student_sessions s WHERE s.person_id=$1 AND s.revoked_at IS NULL AND s.expires_at>now()) AS "activeSessions",
         (SELECT max(s.last_seen_at) FROM amp_student_sessions s WHERE s.person_id=$1) AS "lastSeenAt"`,
        [personId],
      ),
      Promise.all(
        contexts
          .filter((context) => grades(context.id))
          .map(async (context) => {
            const target = await weeklyTargetFor(pool, context);
            const terms = (await termsFor(pool, context)).filter(
              (term): term is Term & { state: "open" | "closed" } =>
                term.state !== "upcoming",
            );
            return Promise.all(
              terms.map(async (term) => {
                const row = (
                  await gradebookRows(pool, context, term, target)
                ).find((entry) => entry.student.id === personId);
                return row
                  ? [
                      {
                        classId: context.id,
                        className: context.name,
                        ...(context.orgKind === "family"
                          ? {
                              family: {
                                displayName: context.familyDisplayName ?? null,
                                parentName: context.parentName ?? null,
                              },
                            }
                          : {}),
                        termId: term.id,
                        termName: term.name,
                        state: term.state,
                        suggestion: toSuggestionResource(row.suggestion),
                        final: row.final,
                      },
                    ]
                  : [];
              }),
            );
          }),
      ),
      helpWeeks(
        pool,
        [{ learnerId: person.learnerId, from: helpWeekList[0]!, to: today }],
        helpWeekList,
      ),
      Promise.all(contexts.map((context) => weeklyTargetFor(pool, context))),
      pool.query(
        `SELECT skill_id AS "skillId",state->'recentOutcomes' AS recent FROM amp_skill_evidence
       WHERE learner_id=$1 AND (state->'recentOutcomes'->-1->>'createdAt')::timestamptz>=$2::date`,
        [
          person.learnerId,
          shift(today, -DEFAULT_GRADE_POLICY.today.recentDays),
        ],
      ),
    ]);
  const flags = signIn.rows[0];
  return {
    student: {
      id: person.id,
      name: person.name,
      first: person.first,
      gradeLevel: person.gradeLevel,
      identifier: person.identifier,
    },
    orgName: person.orgName ?? "",
    classes: contexts.map((context) => ({
      id: context.id,
      name: context.name,
      ...(context.orgKind === "family"
        ? { familyDisplayName: context.familyDisplayName ?? null }
        : {}),
      course: courseBand(context.courseBands),
    })),
    ...progress,
    grades: gradeRows.flat(2),
    now: {
      targetMinutes:
        targets.map((target) => target.minutes).find((m) => m !== null) ?? null,
      missing: missedSkills(
        evidence.rows as { skillId: string; recent: RecentOutcome[] }[],
        today,
      )
        .slice(0, 3)
        .map((skillId) => ({ skillId, title: skillTitleOf(skillId) })),
    },
    help,
    signIn: {
      cardIssuedAt: flags.cardIssuedAt?.toISOString() ?? null,
      picturesSet: flags.picturesSet,
      locked: flags.locked,
      activeSessions: flags.activeSessions,
      lastSeenAt: flags.lastSeenAt?.toISOString() ?? null,
    },
  };
}

/** A learner's counts on one skill, as the engine keeps them. */
type SkillCounts = StudentSkillResponse["evidence"];
const NO_EVIDENCE: SkillCounts = {
  attempts: 0,
  independentCorrect: 0,
  status: "new",
  lastPracticedAt: null,
};
async function skillCounts(
  pool: Pick<Pool, "query">,
  learnerIds: readonly string[],
  skillId: string,
): Promise<Map<string, SkillCounts>> {
  if (!learnerIds.length) return new Map();
  const { rows } = await pool.query(
    `SELECT learner_id,
       COALESCE((state->>'attempts')::numeric,0) AS attempts,
       COALESCE((state->>'independentCorrect')::numeric,0) AS "independentCorrect",
       COALESCE(state->>'status','new') AS status,
       state->>'lastPracticedAt' AS "lastPracticedAt"
     FROM amp_skill_evidence WHERE learner_id=ANY($1::text[]) AND skill_id=$2`,
    [learnerIds, skillId],
  );
  return new Map(
    rows.map((row) => [
      row.learner_id as string,
      {
        attempts: Number(row.attempts),
        independentCorrect: Number(row.independentCorrect),
        status: row.status as string,
        lastPracticedAt: (row.lastPracticedAt as string | null) ?? null,
      },
    ]),
  );
}

/** One student on one skill (a skill layer over their record): the
 * engine's counts and their latest answers on it. */
export async function readStudentSkill(
  pool: Pool,
  personId: string,
  skillId: string,
): Promise<StudentSkillResponse | null> {
  const person = (
    await pool.query(
      `SELECT learner_id AS "learnerId",COALESCE(timezone,'America/New_York') AS timezone
       FROM amp_people WHERE id=$1 AND deleted_at IS NULL`,
      [personId],
    )
  ).rows[0] as { learnerId: string | null; timezone: string } | undefined;
  if (!person) return null;
  if (!person.learnerId) return { skillId, evidence: NO_EVIDENCE, work: [] };
  return readLearnerSkill(pool, person.learnerId, person.timezone, skillId);
}

/** A learner on one skill, by their learner id: a student's (above), or a
 * learner's own (a skill layer over Pathways). The counts and answers come
 * one after the other, so a transaction's one connection can read them. */
export async function readLearnerSkill(
  db: Pick<Pool, "query">,
  learnerId: string,
  timezone: string,
  skillId: string,
): Promise<StudentSkillResponse> {
  const counts = await skillCounts(db, [learnerId], skillId);
  const work = await workSamples(
    db,
    learnerId,
    { from: "2000-01-01", to: "2100-01-01" },
    timezone,
    WORK_PAGE,
    0,
    skillId,
  );
  return { skillId, evidence: counts.get(learnerId) ?? NO_EVIDENCE, work };
}

/** A class on one skill (a skill layer over a class page): each student's
 * counts, in roster order. */
export async function readClassSkill(
  pool: Pool,
  classId: string,
  skillId: string,
): Promise<ClassSkillResponse> {
  const named = await namedRoster(pool, classId);
  const counts = await skillCounts(
    pool,
    named.map((student) => student.learnerId).filter(Boolean),
    skillId,
  );
  return {
    skillId,
    students: named.map((student) => ({
      id: student.id,
      name: student.name,
      first: student.first,
      evidence: counts.get(student.learnerId) ?? NO_EVIDENCE,
    })),
  };
}
