import type { PracticeResponse } from "../../../../schools/org-contracts";

const DAY = 86_400_000;
const dayAt = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** What makes a class (or, in a district, a school) quiet. Relative to the
 * rest as well as to its own target, so a holiday week, when everyone
 * practices less, names nobody. */
export const QUIET = {
  /** Finished weeks looked at, and the fewest that say anything. */
  weeks: 4,
  fewest: 2,
  /** Under this share of its weekly target. */
  ofTarget: 1 / 2,
  /** And under this share of what everyone here practices. */
  ofEveryone: 2 / 3,
  /** Nobody yet this week counts from this day of it (0 Monday). */
  stoppedFrom: 2,
  /** And only once this share of everyone here has practiced this week. */
  everyoneActive: 1 / 3,
} as const;

export type Quiet = {
  id: string;
  name: string;
  /** `quiet`: well under its target for weeks. `stopped`: nobody in it has
   * practiced this week while the rest have. `well`: the one to praise. */
  why: "quiet" | "stopped" | "well";
  /** Active minutes a student a week over `weeks` finished weeks. */
  minutes: number;
  target: number;
  weeks: number;
};

/** Each class with students, and what it practiced over the last finished
 * weeks: how many weeks, the students counted in them, their minutes, and how
 * many of those students practiced. */
function recentOf(data: PracticeResponse) {
  const current = data.weeks.indexOf(data.current);
  const finished = data.weeks.flatMap((_, index) =>
    index < current ? [index] : [],
  );
  const recent = finished.slice(-QUIET.weeks);
  const averageOf = (cells: PracticeResponse["rows"][number]["cells"]) => {
    const counted = recent.flatMap((index) => cells[index] ?? []);
    const students = counted.reduce((sum, cell) => sum + cell.n, 0);
    const minutes = counted.reduce(
      (sum, cell) => sum + cell.n * cell.minutes.mean,
      0,
    );
    const practiced = counted.reduce((sum, cell) => sum + cell.practiced, 0);
    return { weeks: counted.length, students, minutes, practiced };
  };
  return data.rows
    .filter((row) => row.students > 0)
    .map((row) => ({ row, average: averageOf(row.cells) }));
}

/** The class a leader can praise: of several, the one furthest past its own
 * weekly target over the same weeks, most of its students practicing, so one
 * keen student never speaks for a class. Null when none reached its target. */
export function doingWell(data: PracticeResponse): Quiet | null {
  const rows = recentOf(data);
  if (rows.length < 2) return null;
  const best = rows
    .filter(
      ({ row, average }) =>
        average.weeks >= QUIET.fewest &&
        average.minutes >= row.target * average.students &&
        average.practiced > average.students / 2,
    )
    .map(({ row, average }) => ({
      id: row.id,
      name: row.name,
      why: "well" as const,
      minutes: average.minutes / average.students,
      target: row.target,
      weeks: average.weeks,
    }))
    .sort((a, b) => b.minutes / b.target - a.minutes / a.target)[0];
  return best && !quietRows(data).some((row) => row.id === best.id)
    ? best
    : null;
}

/** The classes a school's leader would want to ask about, quietest first. */
export function quietRows(data: PracticeResponse): Quiet[] {
  const current = data.weeks.indexOf(data.current);
  const rows = recentOf(data);
  const students = rows.reduce((sum, { average }) => sum + average.students, 0);
  const everyone = students
    ? rows.reduce((sum, { average }) => sum + average.minutes, 0) / students
    : 0;
  const now = rows.flatMap(({ row }) => row.cells[current] ?? []);
  const here = now.reduce((sum, cell) => sum + cell.n, 0);
  const active = now.reduce((sum, cell) => sum + cell.practiced, 0);
  const underway =
    (dayAt(data.today) - dayAt(data.current)) / DAY >= QUIET.stoppedFrom &&
    here > 0 &&
    active / here >= QUIET.everyoneActive;
  return rows
    .flatMap(({ row, average }): Quiet[] => {
      const minutes = average.students ? average.minutes / average.students : 0;
      const quiet =
        average.weeks >= QUIET.fewest &&
        minutes < row.target * QUIET.ofTarget &&
        minutes < everyone * QUIET.ofEveryone;
      const stopped = underway && row.cells[current]?.practiced === 0;
      return quiet || stopped
        ? [
            {
              id: row.id,
              name: row.name,
              why: quiet ? "quiet" : "stopped",
              minutes,
              target: row.target,
              weeks: average.weeks,
            },
          ]
        : [];
    })
    .sort((a, b) => a.minutes / a.target - b.minutes / b.target);
}

/** The growth at least half of the measured students have reached this term,
 * in tenths of a grade, rounded down so the sentence is never more than the
 * figures say. Null with too few measured, or under a tenth. */
export function halfHaveGrown(data: PracticeResponse): number | null {
  const { students, minimum } = data.dose;
  if (students.length < minimum.students) return null;
  const growths = students.map(([, growth]) => growth).sort((a, b) => a - b);
  const lower = growths[Math.floor((growths.length - 1) / 2)]!;
  const tenths = Math.floor(lower * 10 + 1e-9) / 10;
  return tenths >= 0.1 ? tenths : null;
}
