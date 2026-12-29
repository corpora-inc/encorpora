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
import { practiceLink, quartersNow } from "./practice-growth";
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
 * level: the Levels view's own count (standing/split.ts). */
function levelsLine(curve: StandingCurve) {
  const { found, unknown, within, ahead } = splitOf(curve);
  // Null: an older server's counts, starting guesses in them.
  if (found === null || early(curve) || found < NOTE_STUDENTS) return "";
  const there = within + ahead;
  // Never a count that could be one child, in either group: "1 of 10 work at
  // grade level" tells whoever knows the other nine about the tenth.
  const rest = found - there;
  if (there < NOTE_STUDENTS || (rest > 0 && rest < NOTE_STUDENTS)) return "";
  return `By AMP’s estimate, about ${number(there)} of ${unknown ? `the ${number(found)} students with enough answers for a level` : `${number(found)} students`} work at grade level (within half a grade) or ahead.`;
}

/** The quarter who practiced most beside the quarter who practiced least,
 * among students with a growth estimate, where the Practice view says the two
 * went together (practice-growth.ts): read this week, never last week's few. */
function moreGrewMore(practice: PracticeResponse) {
  if (practiceLink(practice) !== "more") return "";
  const { quarters } = quartersNow(practice)!;
  const [least, most] = [quarters[0]!, quarters.at(-1)!];
  if (least.mean < 0) return "";
  const [lowSize, highSize] = [gradeSize(least.mean), gradeSize(most.mean)];
  const range = (group: { from: number; to: number }) =>
    `${number(Math.round(group.from))} to ${number(Math.round(group.to))} minutes a week`;
  return `Among students with a growth estimate, those who practiced most (${range(most)}) have grown about ${highSize} on average, and those who practiced least (${range(least)}) ${lowSize ? `about ${lowSize}` : "under half a grade"}.`;
}
