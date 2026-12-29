import { shownRange } from "../../../../learning/level-check";
import { rangeInWords } from "../../../../learning/range-words";
import type { StudentRecordResponse } from "../../../../schools/teacher-contracts";

/** Skills shown this recently are news to a family. */
const LATELY_DAYS = 28;
const DAY = 86_400_000;
const minutes = (count: number) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? "minute" : "minutes"}`;
/** Skill titles hold commas of their own ("Sides, angles, and faces"). */
const list = (titles: readonly string[]) => titles.slice(0, 3).join("; ");

/** What a teacher would write back to a family who asks how their child is
 * doing, from what the record shows and nothing else: the time, the level in
 * grade words, what they showed on their own lately and what to practice. A
 * line with nothing to say is left out. The teacher edits it before it goes. */
export function familyNote(
  data: Pick<
    StudentRecordResponse,
    "student" | "weeks" | "level" | "objectives" | "now"
  >,
  link?: string,
  today = Date.now(),
): string {
  const { first } = data.student;
  const [last = 0, now = 0] = [data.weeks.at(-2), data.weeks.at(-1)].map(
    (week) => Math.round(week?.minutes ?? 0),
  );
  // A few quick answers round to 0 minutes: they are still practice.
  const quick = now ? 0 : (data.weeks.at(-1)?.problems ?? 0);
  const time = quick
    ? `${first} has done ${quick} ${quick === 1 ? "problem" : "problems"} of math in AMP this week${last ? `, and did ${minutes(last)} last week` : ""}.`
    : now && last
      ? `${first} has done ${minutes(now)} of math in AMP this week, and did ${minutes(last)} last week.`
      : now
        ? `${first} has done ${minutes(now)} of math in AMP this week.`
        : last
          ? `${first} did ${minutes(last)} of math in AMP last week, and none yet this week.`
          : "";
  const level = data.level
    ? `Overall, ${first}’s likely level is ${rangeInWords(shownRange(data.level.overall))}.`
    : "";
  const shown = data.objectives
    .filter(({ day }) => today - Date.parse(day) <= LATELY_DAYS * DAY)
    .map(({ title }) => title);
  const next = (data.now?.missing ?? []).map(({ title }) => title);
  return [
    time,
    level,
    shown.length ? `Shown without help lately: ${list(shown)}.` : "",
    next.length ? `Good to practice next: ${list(next)}.` : "",
    link ? `See more of ${first}’s progress here: ${link}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}
