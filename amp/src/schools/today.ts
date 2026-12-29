import {
  DEFAULT_GRADE_POLICY,
  skillsShownWords,
  type CourseBand,
  type GradePolicy,
  type StudentLevel,
} from "./grade-policy.js";
import { minutesWords, PRACTICED, practiced } from "./practice-rules.js";
import type { FirstDays } from "./today-contracts.js";
import type { TodayTodo } from "./teacher-contracts.js";
import {
  gradesAway,
  type MissedType,
  type TodayLesson,
} from "./today-lesson.js";

/** One answer as `amp_skill_evidence` keeps its last five. */
export type RecentOutcome = {
  /** The attempt's id; absent on evidence folded before it was kept. */
  id?: string;
  correct: boolean;
  assisted: boolean;
  createdAt: string;
  templateId?: string;
  evidenceWeight?: number;
};
export type TodayStudent = {
  id: string;
  name: string;
  first: string;
  gradeLevel: number | null;
  level: StudentLevel | null;
  weekMinutes: number;
  weekProblems: number;
  /** Today's work, by the same rule as the week's (practice-rules). */
  todayMinutes: number;
  todayProblems: number;
  /** A typical week before this one, among weeks with any work. */
  usualWeeklyMinutes: number | null;
  /** The latest day with any activity, ever. */
  lastActive: string | null;
  /** Days with any work, ever. */
  daysEver?: number;
  /** Spaced review over the last few weeks. */
  review: number;
  reviewIndependent: number;
  /** Skills gained this week, by the rule of the screen that reads it: a
   * class's as its grade counts them (shown twice on their own, above the
   * reach), a family's as earned (`learning/earned.ts`: right once without
   * help), which is what its week's "skills earned" sums. */
  objectivesThisWeek: number;
};
export type TodayInput = {
  today: string;
  /** A family's class: its children, and each child's own row on Today is
   * how they start, so there's no class to start. */
  family?: boolean;
  students: readonly TodayStudent[];
  skills: readonly {
    studentId: string;
    skillId: string;
    recent: readonly RecentOutcome[];
  }[];
  course: (CourseBand & { label: string }) | null;
  weeklyTargetMinutes: number | null;
  /** What a teacher calls a skill. */
  skillTitle: (skillId: string) => string;
  /** A skill's grade band in the catalog ("5", "6–8"). */
  skillBand?: (skillId: string) => string | undefined;
  /** The lesson to open: the problem type most of them miss, if it has one
   * (`today-lesson.ts`). `grade`: where they work, null when not known. */
  lessonFor: (
    skillId: string,
    misses: readonly MissedType[],
    grade: number | null,
  ) => TodayLesson | null;
};

const DAY = 86_400_000;
const dayOf = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
/** Monday is 0. */
export const dayOfWeek = (iso: string) =>
  (new Date(dayOf(iso)).getUTCDay() + 6) % 7;
export const weekStart = (iso: string) =>
  new Date(dayOf(iso) - dayOfWeek(iso) * DAY).toISOString().slice(0, 10);

/** "Noor, Diego and Lena"; past six, "and 3 more", so a line stays a line. */
export function joinNames(names: readonly string[], limit = 6): string {
  const shown = names.slice(0, limit);
  const more = names.length - shown.length;
  if (more > 0) return `${shown.join(", ")} and ${more} more`;
  if (shown.length < 2) return shown[0] ?? "";
  return `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
}
const possessive = (name: string) => `${name}’s`;
/** A catalog title inside a sentence: "fraction addition", "a fraction
 * times a whole number". An acronym (two or more capitals: "GCF") and a
 * proper noun keep their capital; a lone "A" is the article. */
export function inSentence(title: string): string {
  const first = title.split(" ")[0]!;
  const acronym = first.length > 1 && first === first.toUpperCase();
  if (acronym || PROPER.test(first)) return title;
  return title[0]!.toLowerCase() + title.slice(1);
}
/** Title words named for people or places: they keep their capital. */
const PROPER = /^(?:Pythagorean|Cartesian|Venn|Euclid)/;
const people = (students: readonly TodayStudent[]) =>
  students.map(({ id, name }) => ({ id, name }));

/** The misses that say a student is stuck on a skill right now. A miss
 * counts only unassisted and at full weight, and only after the last right
 * answer without help: the line beside the count says "none right since",
 * and a miss before that right answer would make it untrue. */
function stuckMisses(
  recent: readonly RecentOutcome[],
  today: string,
  policy: GradePolicy,
): readonly RecentOutcome[] {
  const horizon = dayOf(today) - policy.today.recentDays * DAY;
  const fresh = recent.filter(
    (outcome) => Date.parse(outcome.createdAt) >= horizon,
  );
  const independentRight = (outcome: RecentOutcome) =>
    outcome.correct && !outcome.assisted && (outcome.evidenceWeight ?? 1) >= 1;
  const since = fresh.slice(fresh.map(independentRight).lastIndexOf(true) + 1);
  return since.filter(
    (outcome) =>
      !outcome.correct &&
      !outcome.assisted &&
      (outcome.evidenceWeight ?? 1) >= 1,
  );
}
const stuckOn = (...of: Parameters<typeof stuckMisses>) =>
  stuckMisses(...of).length;
/** Those misses' problem types, for the lesson that answers them. */
const missedTypes = (
  studentId: string,
  misses: readonly RecentOutcome[],
): MissedType[] =>
  misses.flatMap(({ templateId }) =>
    templateId ? [{ studentId, templateId }] : [],
  );
/** The grade a lesson for these students should suit: the course's, else
 * the middle of their own. */
function gradeOf(students: readonly TodayStudent[], input: TodayInput) {
  if (input.course) return (input.course.from + input.course.to) / 2;
  const grades = students
    .flatMap(({ gradeLevel }) => (gradeLevel === null ? [] : [gradeLevel]))
    .sort((a, b) => a - b);
  return grades[Math.floor((grades.length - 1) / 2)] ?? null;
}
/** How far a skill is from the class's grade: skills that tie go nearest
 * first, so a grade 5 class is given its own work before another grade's. */
function awayFrom(input: TodayInput) {
  const grade = gradeOf(input.students, input);
  return (skillId: string) => {
    const band = input.skillBand?.(skillId);
    return band ? gradesAway(band, grade) : 0;
  };
}
/** The action that opens a lesson, saying which one it opens. */
const openLesson = (
  { templateId, title, missed }: TodayLesson,
  skillId: string,
): TodayTodo["action"] => ({
  kind: "lesson",
  templateId,
  skillId,
  label: "Open the lesson",
  lesson: { title, missed },
});

/** Who keeps missing what, by Today's own rules: a skill enough students
 * share, or one a student is stuck on alone. The most shared first. */
export function keepMissing(
  rows: TodayInput["skills"],
  today: string,
  policy: GradePolicy = DEFAULT_GRADE_POLICY,
): ReadonlyMap<string, readonly string[]> {
  const {
    sharedGapMisses,
    sharedGapStudents,
    stuckMisses: aloneMisses,
  } = policy.today;
  const bySkill = new Map<string, { studentId: string; misses: number }[]>();
  for (const { studentId, skillId, recent } of rows) {
    const misses = stuckOn(recent, today, policy);
    if (misses >= Math.min(sharedGapMisses, aloneMisses))
      bySkill.set(skillId, [
        ...(bySkill.get(skillId) ?? []),
        { studentId, misses },
      ]);
  }
  return new Map(
    [...bySkill]
      .map(([skillId, all]): [string, string[]] => {
        const group = all.filter((s) => s.misses >= sharedGapMisses);
        return [
          skillId,
          (group.length >= sharedGapStudents
            ? group
            : all.filter((s) => s.misses >= aloneMisses)
          ).map((s) => s.studentId),
        ];
      })
      .filter(([, who]) => who.length)
      .sort(([a, x], [b, y]) => y.length - x.length || a.localeCompare(b)),
  );
}

/** Days of work a class is still new for. */
const FIRST_DAYS = 2;
/** A class in its first days: at least half of those who have practiced
 * did so on one or two days. A family's class is never one. */
export function inFirstDays({ family, students }: TodayInput): boolean {
  const begun = students.filter(({ daysEver }) => daysEver);
  return (
    !family &&
    begun.length > 0 &&
    begun.filter(({ daysEver }) => daysEver! <= FIRST_DAYS).length * 2 >=
      begun.length
  );
}

/** What a new class has shown it can do, in one sentence: the skill most of
 * its students got right without help, and only when nearly all who tried it
 * did, those who needed help among them. Never a guess: with too few answers
 * it says so, and when to look. */
export function firstDays(
  input: TodayInput,
  todos: readonly TodayTodo[],
  policy: GradePolicy = DEFAULT_GRADE_POLICY,
): FirstDays | null {
  if (!inFirstDays(input)) return null;
  const { sharedGapStudents, readyReviewShare } = policy.today;
  const known = new Set(input.students.map(({ id }) => id));
  const horizon = dayOf(input.today) - policy.today.recentDays * DAY;
  const skills = new Map<string, { tried: number; right: number }>();
  for (const { studentId, skillId, recent } of input.skills) {
    if (!known.has(studentId)) continue;
    const lately = recent.filter(
      ({ createdAt }) => Date.parse(createdAt) >= horizon,
    );
    if (!lately.length) continue;
    const alone = lately.filter(
      ({ assisted, evidenceWeight }) => !assisted && (evidenceWeight ?? 1) >= 1,
    );
    const entry = skills.get(skillId) ?? { tried: 0, right: 0 };
    entry.tried++;
    if (alone.length && alone.every(({ correct }) => correct)) entry.right++;
    skills.set(skillId, entry);
  }
  const away = awayFrom(input);
  const [best] = [...skills]
    .filter(
      ([, { tried, right }]) =>
        right >= sharedGapStudents && right / tried >= readyReviewShare,
    )
    .sort(
      ([a, x], [b, y]) =>
        y.right - x.right || away(a) - away(b) || a.localeCompare(b),
    );
  const teach = todos.some(({ kind }) => kind === "shared-gap");
  if (!best)
    return {
      title: "Too early to say what the class can do",
      detail: `After a few more sessions, Today says what they know${teach ? "" : " and what to teach"}.`,
    };
  const [skillId, { tried, right }] = best;
  const skill = inSentence(input.skillTitle(skillId));
  return {
    title:
      right === tried
        ? `All ${tried} students who tried ${skill} were right without help`
        : `${right} of the ${tried} students who tried ${skill} were right without help`,
    detail: teach
      ? ""
      : "No skill stands out to teach yet. A few more sessions will show one.",
  };
}

/** The skills one student keeps missing right now, the most missed first:
 * what counts toward a shared gap on Today. */
export function missedSkills(
  rows: readonly { skillId: string; recent: readonly RecentOutcome[] }[],
  today: string,
  policy: GradePolicy = DEFAULT_GRADE_POLICY,
): readonly string[] {
  return rows
    .map(({ skillId, recent }) => ({
      skillId,
      misses: stuckOn(recent, today, policy),
    }))
    .filter(({ misses }) => misses >= policy.today.sharedGapMisses)
    .sort((a, b) => b.misses - a.misses || a.skillId.localeCompare(b.skillId))
    .map(({ skillId }) => skillId);
}

/** The latest miss without help, to replay from a "keeps missing" item. */
function latestMiss(
  studentId: string,
  skillId: string,
  recent: readonly RecentOutcome[],
) {
  const miss = [...recent]
    .reverse()
    .find(
      (outcome) =>
        !outcome.correct &&
        !outcome.assisted &&
        (outcome.evidenceWeight ?? 1) >= 1 &&
        typeof outcome.id === "string",
    );
  return miss ? [{ personId: studentId, attempt: miss.id!, skillId }] : [];
}

const reference = (student: TodayStudent, input: TodayInput) =>
  input.course ??
  (student.gradeLevel === null
    ? null
    : {
        from: student.gradeLevel - 0.5,
        to: student.gradeLevel + 0.5,
        label: `their grade`,
      });

function readyForMore(
  student: TodayStudent,
  input: TodayInput,
  policy: GradePolicy,
): boolean {
  const band = reference(student, input);
  if (!band || !student.level) return false;
  const { readyMargin, readyMinimumReviews, readyReviewShare } = policy.today;
  const strands = Object.values(student.level.strands);
  const past = (level: number) => level > band.to + readyMargin;
  return (
    past(student.level.overall.level) &&
    strands.length > 0 &&
    strands.every((estimate) => past(estimate.level)) &&
    student.review >= readyMinimumReviews &&
    student.reviewIndependent / student.review >= readyReviewShare
  );
}

const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1);
/** A family's count of skills, in the word its Today defines once (the
 * key's "Earned: right once without help") and its week sums: "1 skill
 * earned", "10 skills earned". A family's count is the earned count, never
 * a grade's "shown twice on their own" (`skillsShownWords`). */
export const skillsEarnedWords = (count: number) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? "skill" : "skills"} earned`;
/** A child's week in a line. Under a minute, the problems are what they did:
 * never "0 minutes" beside work done. */
function weekSoFar(student: TodayStudent): string {
  const { weekMinutes, weekProblems, todayMinutes } = student;
  // The week's first day: its minutes are in the title already.
  const said = todayMinutes >= 1 && todayMinutes === weekMinutes;
  if ((weekMinutes >= 1 && !said) || !weekProblems)
    return `${capital(minutesWords(weekMinutes))} so far this week.`;
  return `${weekProblems} ${weekProblems === 1 ? "problem" : "problems"} so far this week${weekMinutes > 0 && weekMinutes < 1 ? ", in under a minute" : ""}.`;
}
/** A family's day, as a parent reads it: everyone worked, or each child who
 * did, by name. */
function familyDay(
  students: readonly TodayStudent[],
  worked: readonly TodayStudent[],
  minutesToday: number,
): TodayTodo[] {
  if (worked.length >= 2 && worked.length === students.length)
    return [
      {
        id: "good-day",
        kind: "good-day",
        title:
          worked.length === 2
            ? "Both children worked today"
            : `All ${worked.length} children worked today`,
        detail:
          minutesToday > 0
            ? `${capital(minutesWords(minutesToday, "active minute"))}.`
            : "",
        students: people(worked),
        action: { kind: "tab", tab: "time", label: "See the time report" },
      },
    ];
  return worked.map((student) => {
    return {
      id: `worked:${student.id}`,
      kind: "good-day",
      title:
        student.todayMinutes > 0
          ? `${student.first} practiced ${minutesWords(student.todayMinutes)} today`
          : `${student.first} practiced today`,
      detail: student.objectivesThisWeek
        ? `${skillsEarnedWords(student.objectivesThisWeek)} this week.`
        : weekSoFar(student),
      students: people([student]),
      action: {
        kind: "student",
        personId: student.id,
        label: `See ${possessive(student.first)} work`,
      },
    };
  });
}

/**
 * What needs the teacher today, most useful first, each with one action. Pure.
 * A list of deficits isn't a day anyone wants to open: what's going well keeps
 * its place even when there's plenty to fix.
 */
export function todayTodos(
  input: TodayInput,
  policy: GradePolicy = DEFAULT_GRADE_POLICY,
): TodayTodo[] {
  const { students } = input;
  const rules = policy.today;
  /** Who is in the class, as its teacher says it. */
  const plural = input.family ? "children" : "students";
  if (input.family && students.every((student) => !student.lastActive))
    return [];
  if (students.length === 0)
    return [
      {
        id: "add-students",
        kind: "start",
        title: "Add your students",
        detail: "",
        students: [],
        action: { kind: "tab", tab: "settings", label: "Add students" },
      },
    ];
  const started = students.filter((student) => student.lastActive !== null);
  if (started.length === 0)
    return [
      {
        id: "start-class",
        kind: "start",
        title: "Start class",
        detail: "Put the class code on the board.",
        students: people(students),
        action: { kind: "tab", tab: "start", label: "Start class" },
      },
    ];
  const byId = new Map(students.map((student) => [student.id, student]));
  const covered = new Set<string>();

  // Shared gaps: the same skill, enough students, repeatedly on their own.
  // In a class's first days each student has met a skill about once, so one
  // miss each is what there is to teach from, and is said as that.
  const early = inFirstDays(input);
  const gapMisses = early ? 1 : rules.sharedGapMisses;
  const missing = new Map<
    string,
    {
      students: Set<string>;
      types: MissedType[];
      misses: ReturnType<typeof latestMiss>;
    }
  >();
  for (const row of input.skills) {
    if (!byId.has(row.studentId)) continue;
    const counted = stuckMisses(row.recent, input.today, policy);
    if (counted.length < gapMisses) continue;
    const entry = missing.get(row.skillId) ?? {
      students: new Set<string>(),
      types: [],
      misses: [],
    };
    entry.students.add(row.studentId);
    entry.misses.push(...latestMiss(row.studentId, row.skillId, row.recent));
    entry.types.push(...missedTypes(row.studentId, counted));
    missing.set(row.skillId, entry);
  }
  const away = awayFrom(input);
  const shared = [...missing.entries()]
    .filter(([, entry]) => entry.students.size >= rules.sharedGapStudents)
    .sort(
      ([a, left], [b, right]) =>
        right.students.size - left.students.size ||
        away(a) - away(b) ||
        a.localeCompare(b),
    );
  // A new class is given one skill to teach. The others as many missed are
  // named, and why this one leads, so choosing another is the teacher's.
  const tied = early
    ? shared
        .slice(1)
        .filter(
          ([, entry]) => entry.students.size === shared[0]![1].students.size,
        )
        .map(([skillId]) => skillId)
    : [];
  // Titles hold "and" and commas of their own, so they part at semicolons.
  const others = tied.slice(0, 2).map((id) => inSentence(input.skillTitle(id)));
  if (tied.length > 2) others.push(`${tied.length - 2} more`);
  const tiedLine = tied.length
    ? `As many missed ${tied.length === 1 ? "one other" : `${tied.length} others`}: ${others.join("; ")}.${away(shared[0]![0]) < away(tied[0]!) ? " This one is closest to the class’s grade." : ""}`
    : "";
  const gaps = shared
    .slice(0, early ? 1 : rules.maximumSharedGaps)
    .map(([skillId, entry]): TodayTodo => {
      const group = [...entry.students].map((id) => byId.get(id)!);
      for (const student of group) covered.add(`${student.id}:${skillId}`);
      const skill = inSentence(input.skillTitle(skillId));
      const lesson = input.lessonFor(
        skillId,
        entry.types,
        gradeOf(group, input),
      );
      return {
        id: `gap:${skillId}`,
        kind: "shared-gap",
        title: `${group.length} ${plural} ${early ? "missed" : "keep missing"} ${skill}`,
        // The faces and each one's misses below say who; the rule is a tap away.
        detail: tiedLine,
        rule: early
          ? "Each missed it without help, with no right answer since."
          : `Each has ${rules.sharedGapMisses} or more misses without help in the last ${rules.recentDays} days, and no right answer since.`,
        students: people(group),
        action: lesson
          ? openLesson(lesson, skillId)
          : { kind: "skill", skillId, label: "Open this skill" },
        groupSheet: { skillId, label: "Print a group sheet" },
        ...(entry.misses.length ? { misses: entry.misses } : {}),
      };
    });

  // One student stuck, and not already in a group above.
  const stuck = input.skills
    .filter(
      (row) =>
        byId.has(row.studentId) &&
        !covered.has(`${row.studentId}:${row.skillId}`) &&
        stuckOn(row.recent, input.today, policy) >= rules.stuckMisses,
    )
    .sort(
      (a, b) =>
        stuckOn(b.recent, input.today, policy) -
          stuckOn(a.recent, input.today, policy) ||
        a.studentId.localeCompare(b.studentId) ||
        a.skillId.localeCompare(b.skillId),
    )
    .slice(0, rules.maximumStuck)
    .map((row): TodayTodo => {
      const student = byId.get(row.studentId)!;
      const misses = stuckOn(row.recent, input.today, policy);
      const title = `${student.first} keeps missing ${inSentence(input.skillTitle(row.skillId))}`;
      const latest = latestMiss(row.studentId, row.skillId, row.recent);
      const replay = latest.length ? { misses: latest } : {};
      const detail = `${misses} misses without help in ${rules.recentDays} days, none right since.`;
      // A parent's: the lesson, and a sheet on paper.
      if (input.family) {
        const lesson = input.lessonFor(
          row.skillId,
          missedTypes(
            row.studentId,
            stuckMisses(row.recent, input.today, policy),
          ),
          gradeOf([student], input),
        );
        return {
          id: `stuck:${row.studentId}:${row.skillId}`,
          kind: "stuck",
          title,
          detail,
          students: people([student]),
          action: lesson
            ? openLesson(lesson, row.skillId)
            : {
                kind: "student",
                personId: student.id,
                label: `See ${possessive(student.first)} work`,
              },
          groupSheet: { skillId: row.skillId, label: "Print a sheet" },
          ...replay,
        };
      }
      return {
        id: `stuck:${row.studentId}:${row.skillId}`,
        kind: "stuck",
        title,
        detail,
        students: people([student]),
        action: {
          kind: "student",
          personId: student.id,
          label: latest.length
            ? `See ${possessive(student.first)} misses`
            : `See ${possessive(student.first)} work`,
        },
        ...replay,
      };
    });

  // On the roster, but they've never signed in.
  const waiting = students.filter((student) => student.lastActive === null);
  const notStarted: TodayTodo[] =
    waiting.length === 0 || input.family
      ? []
      : [
          {
            id: "not-started",
            kind: "start",
            title:
              waiting.length === 1
                ? `${waiting[0]!.first} hasn’t started yet`
                : `${waiting.length} students haven’t started yet`,
            detail: "They sign in with the class code and three pictures.",
            students: people(waiting),
            action: { kind: "tab", tab: "start", label: "Start class" },
          },
        ];

  // What's going well.
  const ready = students.filter((student) =>
    readyForMore(student, input, policy),
  );
  const readyTodo: TodayTodo[] =
    ready.length === 0
      ? []
      : [
          {
            id: "ready",
            kind: "ready",
            title: `${joinNames(ready.map((student) => student.first))}: above ${input.course?.label ?? "their own grade"} in every strand`,
            detail: "",
            rule: `Spaced review right without help in ${Math.round(rules.readyReviewShare * 100)}% or more of at least ${rules.readyMinimumReviews} reviews.`,
            students: people(ready),
            action:
              ready.length === 1
                ? {
                    kind: "student",
                    personId: ready[0]!.id,
                    label: `See ${possessive(ready[0]!.first)} work`,
                  }
                : { kind: "tab", tab: "map", label: "See the class map" },
          },
        ];
  // A class's "N of M practiced today" sits beside the week's "practiced"
  // count: the same rule, so today never counts someone the week doesn't
  // (practice-rules `practiceCounts`). A family's lines name each child who
  // did any work today, and no family screen counts "practiced".
  const worked = students.filter((student) =>
    input.family
      ? student.todayMinutes > 0 || student.todayProblems > 0
      : practiced(student.todayMinutes, student.todayProblems),
  );
  const minutesToday = worked.reduce(
    (sum, student) => sum + student.todayMinutes,
    0,
  );
  const gained = students
    .filter((student) => student.objectivesThisWeek > 0)
    .sort((a, b) => b.objectivesThisWeek - a.objectivesThisWeek);
  const objectives = gained.reduce(
    (sum, student) => sum + student.objectivesThisWeek,
    0,
  );
  const goodDay =
    worked.length >= rules.goodDayStudents &&
    worked.length / students.length >= rules.goodDayShare;
  const going: TodayTodo[] = input.family
    ? familyDay(students, worked, minutesToday)
    : goodDay
      ? [
          {
            id: "good-day",
            kind: "good-day",
            title: `${worked.length} of ${students.length} ${plural} practiced today`,
            detail:
              minutesToday > 0
                ? `${capital(minutesWords(minutesToday, "active minute"))}.`
                : "",
            rule: `Practiced: at least ${PRACTICED.minutes} active minutes or ${PRACTICED.problems} problems.`,
            students: people(worked),
            action: { kind: "tab", tab: "time", label: "See the time report" },
          },
        ]
      : objectives > 0
        ? [
            {
              id: "going-well",
              kind: "good-day",
              title: `${skillsShownWords(objectives)} this week`,
              detail: `${joinNames(
                gained.map(
                  (student) => `${student.first} ${student.objectivesThisWeek}`,
                ),
                4,
              )}.`,
              students: people(gained.slice(0, 6)),
              action: { kind: "tab", tab: "map", label: "See the class map" },
            },
          ]
        : [];

  const positives = [...readyTodo, ...going];
  // One of each kind before a second of any: a teacher can act on a shared gap
  // and a quiet week today, and a second gap can wait for the next list.
  const deficits = [
    ...gaps.slice(0, 1),
    ...stuck,
    ...notStarted,
    ...gaps.slice(1),
  ];
  return [
    ...deficits.slice(0, Math.max(0, rules.maximumTodos - positives.length)),
    ...positives,
  ].slice(0, rules.maximumTodos);
}
