import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { familyDashboard } from "../../family/projection";
import { gradeName } from "../../learning/level-check";
import {
  levels,
  totals,
  type ActivityTotals,
  type LevelDay,
} from "../../schools/evidence";
import {
  count,
  dayName,
  FEW,
  inOrder,
  latestSkills,
  beforeReset,
  levelMove,
  minutes,
  order,
  outOf,
  peopleAskedAbout,
  resetSince,
  rightLately,
  sheetRows,
  shiftDay,
  skillRecords,
  skillRows,
  skillsAskedAbout,
  skillSheetId,
  standing,
  standings,
  type Conversation,
  type PersonRecords,
  type RecordsSheet,
  type SheetRows,
} from "./records";

/** A family's records as one sheet. A child's right answers are counted in
 * all, as Today counts them, and by how each came about. */
type Right = {
  correct: number;
  /** Right after a hint, a lesson, a film or an example was opened, or with
   * someone beside them: the answer's own `assisted`. */
  helped: number;
  /** Done on paper and marked right or not yet by hand
   * (`PAPER_MARK_WEIGHT`, workbook/results.ts). Not counted as without help,
   * and nobody said there was any. An answer typed in from paper is checked
   * by AMP and counts like any other. */
  paper: { right: number; marked: number };
};
export type ChildRecords = PersonRecords & {
  week: PersonRecords["week"] & Right;
  month: PersonRecords["month"] & Right;
};

/** At most this many children with all their records on one sheet, and this
 * many skills from the conversation: what a question can cost is bounded
 * whatever the browser sends and however many children there are. */
const WHOLE_CHILDREN = 20;
const ASKED_SKILLS = 16;

export function familySheet(
  today: string,
  children: readonly ChildRecords[],
  conversation: Conversation,
): RecordsSheet {
  const rows = sheetRows();
  const people = children.map(({ name }, i) => ({
    label: `Student ${i + 1}`,
    name,
  }));
  // A very large family: the children asked about and the most active have
  // all their records on the sheet, the rest one line each.
  const named = new Set(peopleAskedAbout(conversation, people));
  const whole = new Set(
    children
      .map((child, i) => ({
        label: people[i]!.label,
        first: named.has(people[i]!.label) ? 1 : 0,
        problems: child.month.problems,
      }))
      .sort((a, b) => b.first - a.first || b.problems - a.problems)
      .slice(0, WHOLE_CHILDREN)
      .map((child) => child.label),
  );
  const asking = new Set(
    skillsAskedAbout(conversation, children).slice(0, ASKED_SKILLS),
  );
  const [working, strong] =
    children.length <= 3 ? [8, 4] : children.length <= 8 ? [4, 2] : [2, 1];
  // And each child's latest.
  const listed = inOrder([
    ...asking,
    ...children
      .filter((_, i) => whole.has(people[i]!.label))
      // What they keep missing first, however long ago the latest answer.
      .flatMap((child) => [
        ...mostMissed(child).slice(0, working),
        ...latestSkills(child, working, strong),
      ]),
  ]);

  children.forEach((child, i) => {
    const who = people[i]!.label;
    rows.action(`a${i + 1}`, `Open ${who}'s progress`, {
      label: `${child.name}’s progress`,
      to: { kind: "child", learner: child.learnerId },
    });
    if (whole.has(who)) childRows(rows, i + 1, child, listed, asking);
    else
      rows.fact(
        i + 1,
        12,
        "problems in the last 28 days",
        count(child.month.problems, "problem"),
      );
  });
  return {
    targets: rows.targets,
    sheet: {
      scope: "family",
      today: dayName(today, "date"),
      people,
      skills: skillRows(rows, listed),
      facts: rows.facts,
      actions: rows.actions,
    },
  };
}

/** Missed again and again, with no right answer among the latest: what Today
 * says they keep missing. A question about what to work on starts there. */
const MISSES = 3;
const keepsMissing = ({ recent }: PersonRecords["evidence"][number]) =>
  !!recent &&
  recent.length >= MISSES &&
  recent.every((answer) => !answer.correct);
/** Those skills, the most missed first, then the latest. */
const mostMissed = ({ evidence }: PersonRecords) =>
  evidence
    .filter(keepsMissing)
    .sort(
      (a, b) =>
        b.recent!.length - a.recent!.length ||
        (b.lastPracticed ?? "").localeCompare(a.lastPracticed ?? ""),
    )
    .map((e) => e.skillId);

/** A count to say, or "none": a parent is never told "0 of the last 5". */
const some = (right: number, all: string) => (right ? all : "none");
/** Time practiced, as Today says it: any answer is practice, however quick,
 * and work done on paper has no clock. */
const timeOf = ({ activeMinutes, problems, paper }: ChildRecords["week"]) =>
  !problems || activeMinutes >= 0.5
    ? minutes(activeMinutes)
    : paper.marked
      ? "not timed, work on paper"
      : "under 1 minute";
/** All of one child's records. `about` are the skills the conversation is
 * about: each has a line even when it was never asked, so that can be said.
 * A row keeps its number for good: an open tab's earlier replies cite it. */
function childRows(
  rows: SheetRows,
  person: number,
  records: ChildRecords,
  listed: readonly string[],
  about: ReadonlySet<string>,
) {
  const add = (row: number, what: string, value: string, thin = false) =>
    rows.fact(person, row, what, value, thin);
  for (const [start, period, activity] of [
    [0, "this week", records.week],
    [10, "in the last 28 days", records.month],
  ] as const) {
    const { problems, correct, independent, helped, paper } = activity;
    add(start, `days practiced ${period}`, count(activity.daysActive, "day"));
    add(start + 1, `time ${period}`, timeOf(activity));
    add(start + 2, `problems ${period}`, count(problems, "problem"));
    if (problems) {
      const few = problems < FEW;
      add(
        start + 3,
        `right without help ${period}`,
        some(independent, outOf(independent, problems)),
        few,
      );
      add(
        start + 4,
        `right with help ${period}`,
        some(helped, outOf(helped, problems)),
        few,
      );
      add(
        start + 5,
        `right in all ${period}`,
        some(correct, outOf(correct, problems)),
        few,
      );
      if (paper.marked)
        add(
          start + 6,
          `right on paper, marked by hand, ${period}`,
          outOf(paper.right, paper.marked),
          paper.marked < FEW,
        );
    }
  }
  records.daily.forEach((day, at) =>
    add(
      20 + at,
      `practice on ${dayName(day.day, "long")}`,
      day.problems || day.minutes
        ? [
            count(day.problems, "problem"),
            // Beside work on paper, the minutes are not those problems'.
            ...(records.week.paper.marked && day.problems
              ? []
              : [minutes(day.minutes)]),
          ].join(", ")
        : "none",
    ),
  );
  // The reader is the parent: the child's own "Show grade level" switch is
  // about what the child sees.
  if (records.level) {
    const { level, low, high, answered } = records.level;
    const few = answered < FEW;
    add(30, "likely level", gradeName(level), few);
    const range = [gradeName(low), gradeName(high)];
    if (range[0] !== range[1])
      add(31, "level could be anywhere in", range.join(" to "), few);
    const move = levelMove(records.level, records.before);
    if (move) add(32, "level change in 28 days", move.words, few);
    records.areas.forEach((area, at) => {
      if (area.level !== null)
        add(40 + at, `level in ${area.title}`, gradeName(area.level));
    });
  }
  const mine = records.evidence.map(standing);
  standings.forEach((word, at) =>
    add(
      50 + at,
      `skills ${word}`,
      count(mine.filter((s) => s === word).length, "skill"),
    ),
  );
  const evidenceOf = new Map(records.evidence.map((e) => [e.skillId, e]));
  for (const skill of listed) {
    const at = order.get(skill)!;
    const evidence = evidenceOf.get(skill);
    if (!evidence?.attempts && !about.has(skill)) continue;
    const id = skillSheetId(skill);
    add(
      1000 + at,
      `${id} state`,
      evidence && keepsMissing(evidence)
        ? skill === mostMissed(records)[0]
          ? "Keeps missing, most of all"
          : "Keeps missing"
        : standing(evidence),
    );
    const recent = evidence?.recent ?? [];
    if (recent.length) {
      const lately = rightLately(recent);
      add(
        2000 + at,
        `${id} latest answers right without help`,
        // Of none right there is no count to give a parent: only how it is.
        lately.startsWith("0 ") ? "none" : lately,
        recent.length < 5,
      );
    }
    const onPaper = recent.filter((r) => (r.evidenceWeight ?? 1) < 1);
    if (onPaper.length)
      add(
        3000 + at,
        `${id} latest answers marked right from paper`,
        `${onPaper.filter((r) => r.correct).length} of the last ${recent.length}`,
        recent.length < 5,
      );
  }
}

/** The week in AMP's own words, when there is no AI answer. */
export const weekInWords = (children: readonly ChildRecords[]) =>
  children
    .map(({ name, week }) =>
      week.problems
        ? `${name}: ${count(week.problems, "problem")} on ${count(week.daysActive, "day")} this week, ${timeOf(week)}${week.activeMinutes >= 0.5 ? " in all" : ""}. ${week.correct} of ${week.problems} right, ${week.independent} without help${week.paper.right ? `, ${week.paper.right} marked from paper` : ""}.`
        : `${name}: no practice yet this week.`,
    )
    .join("\n");

/** Of the right answers in the 28 days to `today` and in this week, those
 * with help and those marked from paper. The daily rollups keep neither: they
 * hold what was right and what was right without help, and the difference is
 * both. */
async function helpAndPaper(
  pool: Pool,
  learners: readonly string[],
  { from, week, today }: { from: string; week: string; today: string },
) {
  type Counts = Pick<Right, "helped"> & { right: number; marked: number };
  const { rows } = await pool.query<{
    learner: string;
    week: Counts;
    month: Counts;
  }>(
    `WITH answers AS (
       SELECT a.learner_id AS learner,
         ((a.outcome->>'createdAt')::timestamptz AT TIME ZONE l.zone)::date AS day,
         COALESCE((a.outcome->>'correct')::boolean,false) AS correct,
         COALESCE((a.outcome->>'assisted')::boolean,false) AS assisted,
         COALESCE((a.outcome->>'evidenceWeight')::numeric,1)<1 AS paper
       FROM (SELECT id,amp_learner_zone(id) AS zone FROM unnest($1::text[]) id) l
       JOIN amp_attempts a ON a.learner_id=l.id AND a.created_at>=$2::date-2
     ), counted AS (
       SELECT learner,p.week,
         jsonb_build_object(
           'helped',count(*) FILTER (WHERE correct AND assisted AND NOT paper),
           'right',count(*) FILTER (WHERE correct AND paper),
           'marked',count(*) FILTER (WHERE paper)) AS counts
       FROM answers CROSS JOIN (VALUES (true),(false)) p(week)
       WHERE day BETWEEN CASE WHEN p.week THEN $3::date ELSE $2::date END AND $4::date
       GROUP BY learner,p.week
     )
     SELECT learner,(array_agg(counts) FILTER (WHERE week))[1] AS week,
       (array_agg(counts) FILTER (WHERE NOT week))[1] AS month
     FROM counted GROUP BY learner`,
    [learners, from, week, today],
  );
  const of = new Map(rows.map((row) => [row.learner, row]));
  return (learner: string, period: "week" | "month") => {
    const { helped, right, marked } = of.get(learner)?.[period] ?? {
      helped: 0,
      right: 0,
      marked: 0,
    };
    return { helped, paper: { right, marked } };
  };
}

/** The family's records. `familyDashboard` decides who may read them: its
 * own parents, never a co-teacher. */
export async function familyRecords(
  pool: Pool,
  account: string,
  family: string,
): Promise<{ today: string; children: ChildRecords[] }> {
  const board = await familyDashboard(pool, account, family);
  const roster = board.children.map((child) => ({
    personId: randomUUID() as string,
    learnerId: child.id,
  }));
  const from = shiftDay(board.today, -27);
  const learners = roster.map((member) => member.learnerId);
  const [month, before, evidence, reset, split] = await Promise.all([
    totals(pool, roster, { from, to: board.today }),
    levels(pool, roster, from),
    skillRecords(pool, learners),
    resetSince(pool, learners, from),
    helpAndPaper(pool, learners, {
      from,
      week: board.week.from,
      today: board.today,
    }),
  ]);
  const rowOf = <T extends ActivityTotals | LevelDay>(
    rows: readonly T[],
    learner: string,
  ) =>
    rows.find(
      (row) =>
        row.personId ===
        roster.find((member) => member.learnerId === learner)!.personId,
    );
  const none = {
    problems: 0,
    correct: 0,
    independent: 0,
    activeMinutes: 0,
    daysActive: 0,
  };
  return {
    today: board.today,
    children: board.children.map((child) => ({
      learnerId: child.id,
      name: child.name,
      gradeShown: true,
      week: {
        problems: child.week.problems,
        correct: child.week.correct,
        independent: child.week.independent,
        activeMinutes: child.week.minutes,
        daysActive: child.week.days,
        ...split(child.id, "week"),
      },
      month: {
        ...(rowOf(month, child.id) ?? none),
        ...split(child.id, "month"),
      },
      daily: child.daily,
      level: child.level,
      before: beforeReset(
        reset.has(child.id),
        rowOf(before, child.id)?.overall,
      ),
      areas: child.areas.map((area) => ({
        title: area.title,
        level: area.level?.level ?? null,
      })),
      evidence: evidence.get(child.id) ?? [],
    })),
  };
}
