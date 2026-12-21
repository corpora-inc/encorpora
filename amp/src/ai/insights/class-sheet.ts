import { gradeName } from "../../learning/level-check";
import { medianOf } from "../../schools/practice-rules";
import {
  inSentence,
  joinNames,
  keepMissing,
  type RecentOutcome,
} from "../../schools/today";
import { fillIn } from "./answer";
import {
  count,
  dayName,
  FEW,
  inOrder,
  latestSkills,
  levelChange,
  levelRows,
  minutes,
  order,
  outOf,
  peopleAskedAbout,
  personRows,
  reviewRow,
  rightRow,
  sheetRows,
  skillRows,
  skillsAskedAbout,
  skillSheetId,
  skillTitle,
  standing,
  standingRows,
  type Conversation,
  type PersonRecords,
  type RecordsSheet,
  type SkillRecord,
  type Standing,
} from "./records";

/** A class's records as one sheet (class-records.ts reads them). */
export type StudentRecords = Omit<PersonRecords, "evidence"> & {
  personId: string;
  /** Their full name, where they go by another. */
  also?: string;
  evidence: readonly (Omit<SkillRecord, "recent"> & {
    recent: readonly RecentOutcome[] | null;
  })[];
  /** By the school's one rule (schools/practice-rules.ts). */
  practicedToday: boolean;
  practicedWeek: boolean;
  /** The latest day with any activity, ever. */
  lastActive: string | null;
};
export type ClassRecords = {
  today: string;
  /** The grades it covers, on the level axis (schools/term-grades.ts). */
  course: { label: string; from: number; to: number } | null;
  targetMinutes: number | null;
  /** As the class's own lists order them. */
  students: readonly StudentRecords[];
  /** Above the course in every strand, by Today's rule: `personId`s. */
  ready: readonly string[];
  lastWeek: { problems: number; activeMinutes: number; practiced: number };
};

/** What a question can cost is bounded, whatever the browser sends and
 * however large the class: this many students with all their records, this
 * many with a few lines, and this many skills. */
const WHOLE_STUDENTS = 8;
const STUDENTS = 40;
const ASKED_SKILLS = 8;
const GAP_SKILLS = 6;
const COMMON_SKILLS = 4;
/** Names in one fact. */
const LISTED = 40;

const evidenceRows = (students: readonly StudentRecords[]) =>
  students.flatMap(({ personId, evidence }) =>
    evidence.map(({ skillId, recent }) => ({
      studentId: personId,
      skillId,
      recent: recent ?? [],
    })),
  );
const sum = <T>(rows: readonly T[], of: (row: T) => number) =>
  rows.reduce((total, row) => total + of(row), 0);

export function classSheet(
  records: ClassRecords,
  conversation: Conversation,
): RecordsSheet {
  const { students, today } = records;
  const rows = sheetRows();
  const people = students.map(({ name, also }, i) => ({
    label: `Student ${i + 1}`,
    name,
    ...(also ? { also } : {}),
  }));
  const label = new Map(
    students.map(({ personId }, i) => [personId, people[i]!.label]),
  );
  const all = students.length;
  /** How many of the class, and who. */
  const group = (
    row: number,
    what: string,
    who: readonly StudentRecords[],
    whoRow = row + 1,
  ) => {
    rows.fact(0, row, what, `${outOf(who.length, all)} students`);
    if (who.length)
      rows.fact(
        0,
        whoRow,
        `${what}, who`,
        joinNames(
          who.map((student) => label.get(student.personId)!),
          LISTED,
        ),
      );
  };
  classRows(records, rows, group);

  const mine = new Map(
    students.map((student) => [
      student.personId,
      new Map(student.evidence.map((e) => [e.skillId, standing(e)])),
    ]),
  );
  const at = (skill: string, word: Standing) =>
    students.filter(
      (student) =>
        (mine.get(student.personId)!.get(skill) ?? "Not asked yet") === word,
    );
  const missing = keepMissing(evidenceRows(students), today);
  const asking = new Set(
    skillsAskedAbout(conversation, students).slice(0, ASKED_SKILLS),
  );
  const classSkills = inOrder([
    ...asking,
    ...[...missing.keys()].slice(0, GAP_SKILLS),
    ...mostCommon(students, "Tried"),
    ...mostCommon(students, "Strong"),
  ]);
  for (const skill of classSkills) {
    const id = skillSheetId(skill);
    // Its place in the catalog, after the row's kind: never a zero before
    // the last three digits (records.ts, `skillsAskedAbout`).
    const row = (kind: number) => kind * 1000 + order.get(skill)!;
    const kinds = [
      [1, "Strong"],
      [3, "Earned"],
      [5, "Tried"],
      [7, "Not asked yet"],
    ] as const;
    for (const [kind, word] of kinds) {
      const who = at(skill, word);
      if (asking.has(skill)) group(row(kind), `${id} ${word}`, who);
      else if (who.length && word !== "Not asked yet")
        rows.fact(
          0,
          row(kind),
          `${id} ${word}`,
          `${outOf(who.length, all)} students`,
        );
    }
    const stuck = new Set(missing.get(skill));
    if (stuck.size)
      group(
        row(9),
        `${id} keep missing`,
        students.filter((student) => stuck.has(student.personId)),
        row(11),
      );
  }

  // Who the conversation is about: a name, or a group an answer gave as one
  // fact ("{who} keep missing it", then "what else do they need?").
  const cited = {
    people: people.map((person) => ({
      label: person.label,
      name: person.label,
    })),
    facts: rows.facts,
    skills: [],
  };
  const named = peopleAskedAbout(conversation, people, (text) =>
    fillIn(cited, text),
  );
  const whole = new Set(named.slice(0, WHOLE_STUDENTS));
  const shown = new Set(
    students
      .map((student, i) => ({
        label: people[i]!.label,
        first: whole.has(people[i]!.label) ? 1 : 0,
        problems: student.month.problems,
      }))
      .sort((a, b) => b.first - a.first || b.problems - a.problems)
      .slice(0, STUDENTS)
      .map((student) => student.label),
  );
  const [working, strong] = whole.size <= 3 ? [6, 3] : [3, 1];
  const listed = inOrder([
    ...classSkills,
    ...students
      .filter((_, i) => whole.has(people[i]!.label))
      .flatMap((student) => latestSkills(student, working, strong)),
  ]);
  students.forEach((student, i) => {
    const person = i + 1;
    const who = people[i]!.label;
    rows.action(`a${person}`, `Open ${who}'s progress`, {
      label: `${student.name}’s progress`,
      to: { kind: "student", person: student.personId },
    });
    if (!shown.has(who)) return;
    if (!student.week.problems)
      rows.fact(
        person,
        15,
        "last practiced",
        student.lastActive ? dayName(student.lastActive, "date") : "never",
      );
    if (whole.has(who)) personRows(rows, person, student, listed, asking);
    else shortRows(rows, person, student);
  });
  return {
    targets: rows.targets,
    sheet: {
      scope: "class",
      today: dayName(today, "date"),
      people,
      skills: skillRows(rows, listed),
      facts: rows.facts,
      actions: rows.actions,
    },
  };
}

type Rows = ReturnType<typeof sheetRows>;
const MONTH = "in the last 28 days";

/** A student the question is not about. */
function shortRows(rows: Rows, person: number, student: StudentRecords) {
  const { week, month } = student;
  rows.fact(person, 1, "time this week", minutes(week.activeMinutes));
  rows.fact(person, 2, "problems this week", count(week.problems, "problem"));
  rightRow(rows, person, 13, MONTH, month);
  reviewRow(rows, person, month);
  levelRows(rows, person, student, false);
  standingRows(rows, person, student);
}

/** The class as a whole. */
function classRows(
  { today, course, targetMinutes, students, ready, lastWeek }: ClassRecords,
  rows: Rows,
  group: (row: number, what: string, who: readonly StudentRecords[]) => void,
) {
  const add = (row: number, what: string, value: string) =>
    rows.fact(0, row, what, value);
  add(1, "students", count(students.length, "student"));
  if (course) add(2, "course", course.label);
  group(
    3,
    "practiced today",
    students.filter((s) => s.practicedToday),
  );
  group(
    5,
    "practiced this week",
    students.filter((s) => s.practicedWeek),
  );
  group(
    7,
    "no answers yet this week",
    students.filter((s) => !s.week.problems),
  );
  const never = students.filter((s) => !s.lastActive);
  if (never.length) group(9, "never practiced", never);
  if (targetMinutes) {
    add(11, "weekly time target", minutes(targetMinutes));
    group(
      12,
      "reached the time target this week",
      students.filter((s) => s.week.activeMinutes >= targetMinutes),
    );
  }

  const total = (period: "week" | "month", of: keyof StudentRecords["week"]) =>
    sum(students, (s) => s[period][of] ?? 0);
  for (const [row, period, words] of [
    [20, "week", "this week"],
    [24, "month", MONTH],
  ] as const) {
    const problems = total(period, "problems");
    add(row, `time ${words}`, minutes(total(period, "activeMinutes")));
    add(row + 1, `problems ${words}`, count(problems, "problem"));
    rightRow(rows, 0, row + 2, words, {
      problems,
      independent: total(period, "independent"),
    });
  }
  add(30, "time last week", minutes(lastWeek.activeMinutes));
  add(31, "problems last week", count(lastWeek.problems, "problem"));
  add(
    32,
    "practiced last week",
    `${outOf(lastWeek.practiced, students.length)} students`,
  );
  reviewRow(rows, 0, {
    review: total("month", "review"),
    reviewIndependent: total("month", "reviewIndependent"),
  });
  const days = [
    ...new Set(students.flatMap((s) => s.daily.map((d) => d.day))),
  ].sort();
  days.slice(-7).forEach((day, i) => {
    const worked = students.flatMap((s) =>
      s.daily.filter((d) => d.day === day && (d.problems || d.minutes)),
    );
    add(
      40 + i,
      `practice on ${dayName(day, "long")}`,
      worked.length
        ? `${count(
            sum(worked, (d) => d.problems),
            "problem",
          )} by ${count(worked.length, "student")}`
        : "none",
    );
  });

  // A level that rests on a few answers counts for nothing here.
  const placed = students.filter((s) => (s.level?.answered ?? 0) >= FEW);
  const middle = medianOf(placed.map((s) => s.level!.level));
  if (middle !== null) add(60, "middle likely level", gradeName(middle));
  const strands = [
    ...new Set(students.flatMap((s) => s.areas.map((area) => area.title))),
  ].sort();
  strands.forEach((title, i) => {
    const level = medianOf(
      placed.flatMap(
        (s) => s.areas.find((area) => area.title === title)?.level ?? [],
      ),
    );
    if (level !== null)
      add(70 + i, `middle level in ${title}`, gradeName(level));
  });
  const moved = (way: 1 | -1) =>
    placed.filter(
      (s) => (levelChange(s.level!.level, s.before) ?? 0) * way > 0,
    );
  group(61, "level up in 28 days", moved(1));
  group(63, "level down in 28 days", moved(-1));
  group(
    65,
    `above ${course?.label ?? "their own grade"} in every strand`,
    students.filter((s) => ready.includes(s.personId)),
  );
  if (course) {
    group(
      90,
      `likely level above ${course.label}`,
      placed.filter((s) => s.level!.level >= course.to),
    );
    group(
      92,
      `likely level below ${course.label}`,
      placed.filter((s) => s.level!.level < course.from),
    );
  }
}

/** The skills most students are at this standing in. */
function mostCommon(
  students: readonly StudentRecords[],
  word: Standing,
): string[] {
  const tally = new Map<string, number>();
  for (const { evidence } of students)
    for (const e of evidence)
      if (standing(e) === word)
        tally.set(e.skillId, (tally.get(e.skillId) ?? 0) + 1);
  return [...tally]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .slice(0, COMMON_SKILLS)
    .map(([skill]) => skill);
}

/** The class's week in AMP's own words, when there is no AI answer. */
export function classInWords({ today, students }: ClassRecords): string {
  const active = students.filter((s) => s.practicedWeek).length;
  const total = (of: "problems" | "independent" | "activeMinutes") =>
    sum(students, (s) => s.week[of]);
  const problems = total("problems");
  const none = students.filter((s) => !s.week.problems);
  const names = new Map(students.map((s) => [s.personId, s.name]));
  const gaps = [...keepMissing(evidenceRows(students), today)].slice(0, 2);
  return [
    problems
      ? `${outOf(active, students.length)} students practiced this week: ${count(problems, "problem")}, ${minutes(total("activeMinutes"))} in all. ${outOf(total("independent"), problems)} right without help.`
      : "No practice yet this week.",
    ...(problems && none.length
      ? [`No answers yet this week: ${joinNames(none.map((s) => s.name))}.`]
      : []),
    ...gaps.map(
      ([skill, who]) =>
        `${joinNames(who.map((id) => names.get(id)!))} ${who.length === 1 ? "keeps" : "keep"} missing ${inSentence(skillTitle(skill))}.`,
    ),
  ].join("\n");
}
