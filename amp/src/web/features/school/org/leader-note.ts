import type {
  OverviewResponse,
  PracticeResponse,
} from "../../../../schools/org-contracts";
import type { StandingCurve } from "../../../../schools/standing-contracts";
import { PRACTICED } from "../../../../schools/practice-rules";
import { gradeSize } from "../../../../learning/level-check";
import { number } from "../classes/teacher-shared";
import { early, splitOf } from "../standing/split";
import { growthWords, TOO_EARLY } from "./growth-words";
import { halfHaveGrown } from "./quiet";

/** The fewest students a note for people outside the school counts: under
 * this, a count could be about a child someone in the room knows. */
export const NOTE_STUDENTS = 10;
/** The fewest finished weeks to speak of. */
const NOTE_WEEKS = 2;
const DAY = 86_400_000;
const day = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

/** A total as a person says it: "about 1,700", never "1,731". */
const about = (value: number) => {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(value)) - 1);
  return `about ${number(Math.round(value / step) * step)}`;
};

/** Every finished week since practice began, the quiet ones too: a week nobody
 * practiced is one of the weeks. The calendar keeps no school breaks, so none
 * is left out. */
function finished(view: OverviewResponse) {
  const weeks = view.trend.filter(
    ({ week }) =>
      Date.parse(`${week}T00:00:00Z`) + 7 * DAY <=
      Date.parse(`${view.today}T00:00:00Z`),
  );
  const first = weeks.findIndex((week) => week.students > 0);
  return first < 0 ? [] : weeks.slice(first);
}
export const hasLeaderNote = (view: OverviewResponse) =>
  view.week.students >= NOTE_STUDENTS && finished(view).length >= NOTE_WEEKS;

/** "Is it working, and what do I say about it?": the term in a few sentences
 * a leader can read out or send. The whole school or district only: no
 * student, class or teacher is named. Each sentence says whom it counts, is
 * called an estimate where it is one, and is left out where the figures do
 * not show it for themselves. */
export function leaderNote(
  view: OverviewResponse,
  practice: PracticeResponse | undefined,
  levels: StandingCurve | undefined,
  demo = false,
): string {
  return [
    `Math practice with AMP at ${view.org.name}${demo ? " (a demo school: its students are made up)" : ""}, as of ${day(view.today)}`,
    practiceLine(view),
    practice ? growthLine(view, practice) : "",
    levels ? levelsLine(levels) : "",
    practice ? moreGrewMore(practice) : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Who is here, and how many of them practiced in at least half the weeks.
 * No minutes a student: the weeks' minutes are everyone's, and their students
 * only those who practiced enough to count (schools/practice-rules.ts). */
function practiceLine(view: OverviewResponse) {
  const weeks = finished(view);
  const schools = (view.schools ?? []).filter((row) => row.students > 0).length;
  const all = view.week.students;
  const lines = [
    `${number(all)} students are enrolled${schools > 1 ? ` at ${number(schools)} schools` : ""}.`,
  ];
  if (weeks.length) {
    const since = `${number(weeks.length)} full calendar weeks since ${day(weeks[0]!.week)}`;
    // The lower middle: at least half the weeks had this many or more.
    const middle = weeks.map((week) => week.students).sort((a, b) => a - b)[
      Math.floor((weeks.length - 1) / 2)
    ]!;
    const rule = `at least ${PRACTICED.minutes} minutes or ${PRACTICED.problems} problems in the week`;
    lines.push(
      middle > 0
        ? `In at least half of the ${since}, ${middle >= all ? "all" : `${number(middle)} or more`} of them practiced (${rule}).`
        : `At least one of them practiced (${rule}) in ${number(weeks.filter((week) => week.students > 0).length)} of the ${since}.`,
    );
    const hours = Math.round(
      weeks.reduce((sum, week) => sum + week.minutes, 0) / 60,
    );
    if (hours >= 2)
      lines.push(
        `Together they practiced for ${about(hours)} hours in those weeks.`,
      );
  }
  return lines.join(" ");
}

/** How far at least half of the students with a growth estimate have come,
 * naming how many those are: never half the school from a few of it. Nothing
 * where most of them are in classes (or schools) whose own growth is too
 * early to know. The Overview says this same line. */
export function growthLine(
  view: OverviewResponse,
  practice: PracticeResponse,
): string {
  const grown = halfHaveGrown(practice);
  if (grown === null) return "";
  const rows = [...(view.classes ?? []), ...(view.schools ?? [])].filter(
    (row) => row.placed > 0,
  );
  const placed = rows.reduce((sum, row) => sum + row.placed, 0);
  const known = rows
    .filter((row) => growthWords(row) !== TOO_EARLY)
    .reduce((sum, row) => sum + row.placed, 0);
  if (known * 2 < placed) return "";
  const [measured, all] = [practice.dose.students.length, view.week.students];
  return measured >= all
    ? `By AMP’s estimate, at least half of the ${number(measured)} students have grown ${gradeSize(grown)} or more this term.`
    : `AMP can estimate growth this term for ${number(measured)} of the ${number(all)} students so far. At least half of those ${number(measured)} have grown ${gradeSize(grown)} or more.`;
}

/** Students at grade level or ahead, of those with enough answers for a
 * level. The curve also holds a starting guess for everyone without one, most
 * of them at their own grade; each could add at most one to the count, so
 * that many are taken away and the rest is "at least". */
function levelsLine(curve: StandingCurve) {
  const found = curve.n - curve.settling;
  if (early(curve) || found < NOTE_STUDENTS) return "";
  // With no guesses, the whole students the Levels view counts.
  const whole = splitOf(curve);
  const there = curve.settling
    ? Math.floor(curve.within + curve.ahead + 1e-6 - curve.settling)
    : whole.within + whole.ahead;
  if (there <= 0) return "";
  // Never a count that could be one child, in either group: "1 of 10 work at
  // grade level" tells whoever knows the other nine about the tenth.
  const rest = found - there;
  if (there < NOTE_STUDENTS || (rest > 0 && rest < NOTE_STUDENTS)) return "";
  return `By AMP’s estimate, ${curve.settling ? "at least " : ""}about ${number(there)} of ${curve.settling ? `the ${number(found)} students with enough answers for a level` : `${number(found)} students`} work at grade level (within half a grade) or ahead.`;
}

/** The quarter who practiced most beside the quarter who practiced least,
 * among students with a growth estimate: only where these two groups, read
 * this week, themselves show more growth with more practice, by more than
 * their own scatter. A link over all students can hold while they do not. */
function moreGrewMore({ dose, weeks, current }: PracticeResponse) {
  const [least, most] = [dose.quartiles?.[0], dose.quartiles?.at(-1)];
  if (!least || !most || least === most) return "";
  if (!dose.studentFit || dose.studentFit.rLow <= 0) return "";
  // This week's reading of both groups, covering at least half of each, or
  // nothing: last week's few are not the students the sentence would be read
  // as describing today.
  const at = weeks.indexOf(current);
  const [low, high] = [least.weeks[at], most.weeks[at]];
  if (!low || !high) return "";
  if (low.n < NOTE_STUDENTS || high.n < NOTE_STUDENTS) return "";
  if (low.n * 2 < least.n || high.n * 2 < most.n) return "";
  const error = Math.hypot(
    low.sd / Math.sqrt(low.n),
    high.sd / Math.sqrt(high.n),
  );
  if (low.mean < 0 || high.mean - low.mean <= 2 * error) return "";
  const [lowSize, highSize] = [gradeSize(low.mean), gradeSize(high.mean)];
  if (!highSize || lowSize === highSize) return "";
  const range = (group: { from: number; to: number }) =>
    `${number(Math.round(group.from))} to ${number(Math.round(group.to))} minutes a week`;
  return `Among students with a growth estimate, those who practiced most (${range(most)}) have grown about ${highSize} on average, and those who practiced least (${range(least)}) ${lowSize ? `about ${lowSize}` : "under half a grade"}.`;
}
