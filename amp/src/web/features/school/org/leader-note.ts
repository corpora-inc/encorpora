import type {
  OverviewResponse,
  PracticeResponse,
} from "../../../../schools/org-contracts";
import type { StandingCurve } from "../../../../schools/standing-contracts";
import { gradeSize } from "../../../../learning/level-check";
import { number } from "../classes/teacher-shared";
import { early, splitOf } from "../standing/split";
import { growthWords } from "./growth-words";
import { halfHaveGrown } from "./quiet";

/** The fewest students a note for people outside the school counts: under
 * this, a count could be about a child someone in the room knows. */
export const NOTE_STUDENTS = 10;
/** The fewest finished weeks that make a usual one. */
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

/** The finished weeks someone practiced in. */
const finished = (view: OverviewResponse) =>
  view.trend.filter(
    ({ week, minutes }) =>
      minutes > 0 &&
      Date.parse(`${week}T00:00:00Z`) + 7 * DAY <=
        Date.parse(`${view.today}T00:00:00Z`),
  );
export const hasLeaderNote = (view: OverviewResponse) =>
  view.week.students >= NOTE_STUDENTS && finished(view).length >= NOTE_WEEKS;

/** "Is it working, and what do I say about it?": the term in a few sentences
 * a leader can read out or send, from the same figures and by the same rules
 * as the screens they come from. The whole school or district only: no
 * student, class or teacher is named. */
export function leaderNote(
  view: OverviewResponse,
  practice: PracticeResponse | undefined,
  levels: StandingCurve | undefined,
  demo = false,
): string {
  const weeks = finished(view);
  const from = day(weeks[0]!.week);
  const sorted = weeks.map((week) => week.students).sort((a, b) => a - b);
  const usual = sorted[Math.floor((sorted.length - 1) / 2)]!;
  const minutes = weeks.reduce((sum, week) => sum + week.minutes, 0);
  const visits = weeks.reduce((sum, week) => sum + week.students, 0);
  const each = Math.round(minutes / Math.max(1, visits));
  const hours = Math.round(minutes / 60);
  const schools = (view.schools ?? []).filter((row) => row.students > 0).length;
  const students = number(view.week.students);
  const grown = practice ? halfHaveGrown(practice) : null;
  const split = levels && !early(levels) ? splitOf(levels) : null;
  return [
    `Math practice with AMP at ${view.org.name}${demo ? " (a demo school: its students are made up)" : ""}, ${from} to ${day(view.today)}`,
    `${students} students${schools > 1 ? ` at ${number(schools)} schools` : ""} use AMP. In a usual week ${usual >= view.week.students ? "all" : number(usual)} of them practice, for about ${number(each)} ${each === 1 ? "minute" : "minutes"} each.${hours >= 2 ? ` That is ${about(hours)} hours of math since ${from}.` : ""}`,
    grown === null
      ? ""
      : `Half the students have grown at least ${gradeSize(grown)} this term.`,
    split && levels!.n >= NOTE_STUDENTS
      ? `About ${number(split.within + split.ahead)} of ${number(levels!.n)} work at grade level or ahead.`
      : "",
    practice ? moreGrewMore(practice) : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** What the Practice view's bars show, in one sentence, only where its title
 * says it too, and the most and the least differ in grade words. */
function moreGrewMore({ dose, weeks, current }: PracticeResponse) {
  const last = weeks.indexOf(current);
  const groups = (dose.quartiles ?? []).flatMap((group) => {
    const now = group.weeks[last] ?? group.weeks[last - 1];
    return now && group.n >= NOTE_STUDENTS
      ? [
          {
            range: `${Math.round(group.from)} to ${Math.round(group.to)} minutes a week`,
            words: growthWords({
              growth: now.mean,
              growthLow: null,
              growthHigh: null,
            }).toLowerCase(),
          },
        ]
      : [];
  });
  const [least, most] = [groups[0], groups.at(-1)];
  if (!dose.studentFit || dose.studentFit.rLow <= 0) return "";
  if (!least || !most || least.words === most.words) return "";
  return `Students who practiced more grew more: ${most.words} for those at ${most.range}, ${least.words} for those at ${least.range}.`;
}
