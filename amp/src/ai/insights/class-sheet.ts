import { gradeName } from "../../learning/level-check";
import { medianOf } from "../../schools/practice-rules";
import {
  inSentence,
  joinNames,
  weekStart,
  keepMissing,
  type RecentOutcome,
} from "../../schools/today";
import { fillIn } from "./answer";
import {
  gapGroups,
  groupsAskedFor,
  levelGroups,
  practiceEnds,
  sharedGaps,
  toCheckIn,
  workWords,
  type Gaps,
} from "./class-groups";
import {
  count,
  dayName,
  FEW,
  inOrder,
  latestSkills,
  levelMove,
  minutes,
  number,
  order,
  outOf,
  peopleAskedAbout,
  rightLately,
  shiftDay,
  sheetRows,
  skillRows,
  skillsAskedAbout,
  skillSheetId,
  skillTitle,
  standing,
  standings,
  type Activity,
  type Conversation,
  type PersonRecords,
  type RecordsSheet,
  type SheetRows,
  type SkillRecord,
  type Standing,
} from "./records";

/** A class's records as one sheet (class-records.ts reads them).
 *
 * An answer shows a value exactly as it stands here, so each reads right in
 * a sentence by itself: with its unit and its time, a class's as a clause
 * ("16 of 24 students practiced today"), a group as names to use whole. */
type Review = { review?: number; reviewIndependent?: number };
export type StudentRecords = Omit<
  PersonRecords,
  "evidence" | "week" | "month"
> & {
  week: Activity;
  month: Activity & Review;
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
const WEEK = "this week";
const MONTH = "in the last 28 days";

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
  const name = (student: StudentRecords) => label.get(student.personId)!;
  /** How many of the class, and the same with who. */
  const group: Group = (row, what, who, [one, many], whoRow = row + 1) => {
    const said = clause(who.length, all, one, many);
    rows.fact(0, row, what, said);
    if (who.length)
      rows.fact(
        0,
        whoRow,
        `${what}, who`,
        `${said}: ${joinNames(who.map(name), LISTED)}`,
      );
  };
  const missing = keepMissing(evidenceRows(students), today);
  classRows(records, rows, group);
  groupRows(students, conversation, missing, rows, name);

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
  const asking = new Set(
    skillsAskedAbout(conversation, students).slice(0, ASKED_SKILLS),
  );
  const common = {
    Strong: mostCommon(students, "Strong"),
    Tried: mostCommon(students, "Tried"),
  };
  const classSkills = inOrder([
    ...asking,
    ...[...missing.keys()].slice(0, GAP_SKILLS),
    ...common.Strong,
    ...common.Tried,
  ]);
  for (const skill of classSkills) {
    const id = skillSheetId(skill);
    // Its place in the catalog, after the row's kind: never a zero before
    // the last three digits (records.ts, `skillsAskedAbout`).
    const row = (kind: number) => kind * 1000 + order.get(skill)!;
    const title = inSentence(skillTitle(skill));
    // Said once, not as four lists of no one and everyone.
    const unasked = all > 0 && at(skill, "Not asked yet").length === all;
    if (unasked)
      rows.fact(
        0,
        row(7),
        `${id} Not asked yet`,
        `no student has been asked ${title} yet`,
      );
    for (const [kind, word, one, many] of unasked ? [] : standingWords(title)) {
      const who = at(skill, word);
      if (asking.has(skill))
        group(row(kind), `${id} ${word}`, who, [one, many], row(kind + 1));
      else if (
        (word === "Strong" || word === "Tried") &&
        common[word].includes(skill)
      )
        rows.fact(
          0,
          row(kind),
          `${id} ${word}`,
          clause(who.length, all, one, many),
        );
    }
    const stuck = new Set(missing.get(skill));
    if (stuck.size)
      group(
        row(9),
        `${id} keep missing`,
        students.filter((student) => stuck.has(student.personId)),
        [`keeps missing ${title}`, `keep missing ${title}`],
        row(11),
      );
  }

  // Who the conversation is about: a name, or a group an answer gave as one
  // fact ("{who} keep missing it", then "what else do they need?"). A fact
  // that names more than have all their records here is about the class.
  const cited = {
    people: people.map((person) => ({
      label: person.label,
      name: person.label,
    })),
    facts: rows.facts.filter(
      ({ value }) =>
        (value.match(/Student \d+/g)?.length ?? 0) <= WHOLE_STUDENTS,
    ),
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
  const byArea = areasAskedAbout(conversation, students);
  students.forEach((student, i) => {
    const person = i + 1;
    const who = people[i]!.label;
    rows.action(`a${person}`, `Open ${who}'s progress`, {
      label: `${student.name}’s progress`,
      to: { kind: "student", person: student.personId },
    });
    if (!shown.has(who)) return;
    studentRows(rows, person, student);
    if (whole.has(who))
      moreRows(rows, person, student, listed, asking, missing, today, byArea);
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

/** Whether any question here is about levels, or about parts of math. */
function areasAskedAbout(
  { question, earlier }: Conversation,
  students: readonly StudentRecords[],
) {
  const asked = [question, ...earlier.map((turn) => turn.question)]
    .join(" ")
    .toLowerCase();
  return (
    /\b(?:levels?|grades?|areas?|strands?|parts?|topics?|subjects?|strong\w*|weak\w*|ahead|behind)\b/.test(
      asked,
    ) ||
    students.some(({ areas }) =>
      areas.some(({ title }) => asked.includes(title.toLowerCase())),
    )
  );
}

type Group = (
  row: number,
  what: string,
  who: readonly StudentRecords[],
  /** What one of them does, and what several do. */
  does: readonly [one: string, many: string],
  whoRow?: number,
) => void;

/** "3 of 24 students keep missing it", as a sentence of its own. */
const clause = (n: number, all: number, one: string, many: string) =>
  n === 0
    ? `no student ${one}`
    : n === all && all > 1
      ? `all ${all} students ${many}`
      : `${outOf(n, all)} students ${n === 1 ? one : many}`;

/** Where students are on a skill: its row, and how one or many read. */
const standingWords = (title: string) =>
  [
    [1, "Strong", `is Strong in ${title}`, `are Strong in ${title}`],
    [3, "Earned", `has Earned ${title}`, `have Earned ${title}`],
    [
      5,
      "Tried",
      `has tried ${title} and not yet got it right without help`,
      `have tried ${title} and not yet got it right without help`,
    ],
    [
      7,
      "Not asked yet",
      `has not been asked ${title} yet`,
      `have not been asked ${title} yet`,
    ],
  ] as const;

/** "did 10 problems in 27 minutes on 1 day this week (7 right without help)". */
const didWords = (
  { problems, independent, activeMinutes, daysActive }: Activity,
  period: string,
) =>
  problems
    ? `did ${workWords(problems, activeMinutes)} on ${period === MONTH ? `${daysActive} of the last 28 days` : `${count(daysActive, "day")} ${period}`} (${number(independent)} right without help)`
    : activeMinutes
      ? `spent ${minutes(activeMinutes)} in AMP ${period} and has no answers yet`
      : `did not practice ${period}`;
const onDay = (day: string, today: string) =>
  day === today
    ? "so far today"
    : day === shiftDay(today, -1)
      ? "yesterday"
      : `on ${dayName(day, "long")}`;
const reviewWords = ({ review = 0, reviewIndependent = 0 }: Review) =>
  `got ${outOf(reviewIndependent, review)} review problems right without help ${MONTH}`;

/** The lines every student has. A row keeps its number whether or not the
 * question is about the student, so an earlier answer still reads right. */
function studentRows(rows: SheetRows, person: number, student: StudentRecords) {
  const add = (row: number, what: string, value: string, thin = false) =>
    rows.fact(person, row, what, value, thin);
  const { week, month, level, before, gradeShown, evidence } = student;
  add(1, "practice, this week", didWords(week, WEEK));
  if (!week.problems)
    add(
      2,
      "last practiced",
      student.lastActive
        ? `last practiced on ${dayName(student.lastActive, "date")}`
        : "has never practiced",
    );
  add(
    3,
    "practice, 28 days",
    didWords(month, MONTH),
    month.problems > 0 && month.problems < FEW,
  );
  if (level && gradeShown) {
    const move = levelMove(level, before);
    add(
      4,
      "likely level",
      `has a likely level of ${gradeName(level.level)}${
        !move || move.early
          ? ""
          : move.way
            ? ` (${move.words} in 28 days)`
            : " (about the same as 28 days ago)"
      }`,
      level.answered < FEW,
    );
  }
  const mine = evidence.map(standing);
  const at = (word: Standing) => mine.filter((s) => s === word).length;
  const [strong, earned, tried] = standings.map(at) as [number, number, number];
  add(
    5,
    "skills",
    `has ${strong ? count(strong, "skill") : "no skills"} Strong, ${earned} Earned and ${tried} Tried`,
  );
}

/** The rest of a student's records, for one the question is about. `about`
 * are the skills it is about: each has a line even when it was never asked,
 * so that can be said. */
function moreRows(
  rows: SheetRows,
  person: number,
  student: StudentRecords,
  listed: readonly string[],
  about: ReadonlySet<string>,
  gaps: Gaps,
  today: string,
  byArea: boolean,
) {
  const add = (row: number, what: string, value: string, thin = false) =>
    rows.fact(person, row, what, value, thin);
  const { month, level, areas, daily, gradeShown } = student;
  if (month.review) add(6, "review", reviewWords(month), month.review < FEW);
  const missed = [...gaps]
    .filter(([, who]) => who.includes(student.personId))
    .map(([skill]) => inSentence(skillTitle(skill)));
  add(
    7,
    "keeps missing",
    missed.length
      ? `keeps missing ${joinNames(missed, 4)}`
      : "is not stuck on any skill right now",
  );
  if (level && gradeShown) {
    const [low, high] = [gradeName(level.low), gradeName(level.high)];
    if (low !== high)
      add(
        8,
        "how sure the level is",
        `could be anywhere from ${low} to ${high}`,
        level.answered < FEW,
      );
    // Said where it is asked about, never beside every level.
    const move = levelMove(level, student.before);
    if (move?.early)
      add(
        9,
        "level change, 28 days",
        `has a level that is ${move.words} in 28 days`,
      );
    // Eleven levels in a row answered "How is Ana doing?": each part of math
    // only where the conversation is about levels or parts.
    areas.forEach((area, at) => {
      if (area.level !== null && byArea)
        add(
          60 + at,
          area.title,
          `has a likely level of ${gradeName(area.level)} in ${area.title}`,
        );
    });
  }
  daily.forEach((day, at) => {
    const on = onDay(day.day, today);
    add(
      20 + at,
      on,
      day.problems || day.minutes
        ? `did ${workWords(day.problems, day.minutes)} ${on}`
        : `did not practice ${on}`,
    );
  });
  const mine = new Map(student.evidence.map((e) => [e.skillId, e]));
  for (const skill of listed) {
    const at = order.get(skill)!;
    const evidence = mine.get(skill);
    if (!evidence?.attempts && !about.has(skill)) continue;
    const id = skillSheetId(skill);
    const title = inSentence(skillTitle(skill));
    const word = standing(evidence);
    add(
      1000 + at,
      `${id} ${word}`,
      standingWords(title).find(([, state]) => state === word)![2],
    );
    const recent = evidence?.recent ?? [];
    if (recent.length)
      add(
        2000 + at,
        `${id} latest answers`,
        recent.length === 1
          ? `has 1 answer so far on ${title}, ${rightLately(recent).startsWith("1") ? "right" : "not right"} without help`
          : `got ${rightLately(recent)} answers on ${title} right without help`,
        recent.length < 5,
      );
  }
}

/** Groups to use whole (class-groups.ts). */
function groupRows(
  students: readonly StudentRecords[],
  { question, earlier }: Conversation,
  gaps: Gaps,
  rows: SheetRows,
  name: (student: StudentRecords) => string,
) {
  const add = (row: number, what: string, value: string | null) => {
    if (value) rows.fact(0, row, what, value);
  };
  // Each number of groups has a row of its own, so an earlier answer's
  // groups are still what they were.
  const wanted = [question, ...earlier.map((turn) => turn.question)].map(
    (text) => groupsAskedFor(text, students.length),
  );
  for (const groups of new Set(wanted))
    add(
      110 + groups,
      `the class in ${count(groups, "group")} by level, every student once, with what to work on`,
      levelGroups(students, groups, gaps, name),
    );
  add(
    101,
    "small groups by a skill they keep missing, each student once",
    gapGroups(students, gaps, name),
  );
  add(
    105,
    "what several students keep missing, and who, most students first",
    sharedGaps(students, gaps, name),
  );
  const { little, most } = practiceEnds(students, name);
  add(102, "who practiced little or not at all this week", little);
  add(103, "most practice this week, most first", most);
  add(
    104,
    "to check in with first, and why, most reasons first",
    toCheckIn(students, gaps, name),
  );
}

/** The class as a whole. */
function classRows(
  { today, course, targetMinutes, students, ready, lastWeek }: ClassRecords,
  rows: SheetRows,
  group: Group,
) {
  const all = students.length;
  const add = (row: number, what: string, value: string, thin = false) =>
    rows.fact(0, row, what, value, thin);
  add(1, "students", `the class has ${count(all, "student")}`);
  if (course)
    add(
      2,
      "course",
      `this is ${/^[AEIOU]/.test(course.label) ? "an" : "a"} ${course.label} course`,
    );
  // "The week is almost over" was once said on a Monday.
  add(
    10,
    "this week",
    `this week began ${weekStart(today) === today ? "today" : `on ${dayName(weekStart(today), "long")}`}`,
  );
  group(
    3,
    "practiced today",
    students.filter((s) => s.practicedToday),
    ["practiced today", "practiced today"],
  );
  group(
    5,
    "practiced this week",
    students.filter((s) => s.practicedWeek),
    ["practiced this week", "practiced this week"],
  );
  group(
    7,
    "no answers yet this week",
    students.filter((s) => !s.week.problems),
    ["has no answers yet this week", "have no answers yet this week"],
  );
  const never = students.filter((s) => !s.lastActive);
  if (never.length)
    group(9, "never practiced", never, [
      "has never practiced",
      "have never practiced",
    ]);
  if (targetMinutes) {
    const target = `the target of ${minutes(targetMinutes)} this week`;
    group(
      12,
      "reached the weekly time target",
      students.filter((s) => s.week.activeMinutes >= targetMinutes),
      [`has reached ${target}`, `have reached ${target}`],
    );
  }

  const total = (period: "week" | "month", of: keyof (Activity & Review)) =>
    sum(students, (s) => (s[period] as Activity & Review)[of] ?? 0);
  for (const [row, period, words] of [
    [20, "week", WEEK],
    [24, "month", MONTH],
  ] as const) {
    const problems = total(period, "problems");
    add(
      row,
      `class practice, ${period === "week" ? WEEK : "28 days"}`,
      problems
        ? `the class did ${workWords(problems, total(period, "activeMinutes"))} ${words} (${number(total(period, "independent"))} right without help)`
        : `no one practiced ${words}`,
      problems > 0 && problems < FEW,
    );
  }
  add(
    30,
    "the class last week",
    lastWeek.problems
      ? `the class did ${workWords(lastWeek.problems, lastWeek.activeMinutes)} last week`
      : "no one practiced last week",
  );
  add(
    32,
    "practiced last week",
    clause(
      lastWeek.practiced,
      all,
      "practiced last week",
      "practiced last week",
    ),
  );
  const review = total("month", "review");
  if (review)
    add(
      14,
      "review",
      `the class ${reviewWords({
        review,
        reviewIndependent: total("month", "reviewIndependent"),
      })}`,
      review < FEW,
    );
  const days = [
    ...new Set(students.flatMap((s) => s.daily.map((d) => d.day))),
  ].sort();
  days.slice(-7).forEach((day, i) => {
    const worked = students.flatMap((s) =>
      s.daily.filter((d) => d.day === day && (d.problems || d.minutes)),
    );
    const on = onDay(day, today);
    add(
      40 + i,
      `the class ${on}`,
      worked.length
        ? `${count(worked.length, "student")} did ${count(
            sum(worked, (d) => d.problems),
            "problem",
          )} ${on}`
        : `no one practiced ${on}`,
    );
  });

  // A level that rests on a few answers counts for nothing here.
  const placed = students.filter((s) => (s.level?.answered ?? 0) >= FEW);
  const middle = medianOf(placed.map((s) => s.level!.level));
  if (middle !== null)
    add(60, "middle level", `the class’s middle level is ${gradeName(middle)}`);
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
      add(
        70 + i,
        `middle level in ${title}`,
        `the class’s middle level in ${title} is ${gradeName(level)}`,
      );
  });
  // The largest change first.
  const moved = (way: 1 | -1) => {
    const by = (s: StudentRecords) => {
      const move = levelMove(s.level!, s.before);
      return move?.way === way ? move.by : 0;
    };
    return placed.filter((s) => by(s) > 0).sort((a, b) => by(b) - by(a));
  };
  group(61, "level up in 28 days, the most first", moved(1), [
    "went up in level in the last 28 days",
    "went up in level in the last 28 days",
  ]);
  group(63, "level down in 28 days, the most first", moved(-1), [
    "went down in level in the last 28 days",
    "went down in level in the last 28 days",
  ]);
  const above = `above ${course?.label ?? "their own grade"} in every strand`;
  group(
    65,
    `ready for more: ${above}`,
    students.filter((s) => ready.includes(s.personId)),
    [`is ${above}`, `are ${above}`],
  );
  if (course)
    for (const [row, where, inBand] of [
      [90, "above", (level: number) => level >= course.to],
      [92, "below", (level: number) => level < course.from],
      [94, "at", (level: number) => level >= course.from && level < course.to],
    ] as const) {
      const words = `a likely level ${where} ${course.label}`;
      group(
        row,
        `likely level ${where} ${course.label}`,
        placed.filter((s) => inBand(s.level!.level)),
        [`has ${words}`, `have ${words}`],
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
