import type { PracticeResponse } from "../../../../schools/org-contracts";
import type { Growth } from "./growth-words";

/** The fewest students a group cited for its growth may have. */
const GROUP_STUDENTS = 10;

type Quarter = NonNullable<PracticeResponse["dose"]["quartiles"]>[number];
/** A quarter of the students by practice time, and what it has grown. */
export type QuarterNow = Pick<Quarter, "from" | "to"> & {
  /** Its students, and how many of them this reading covers. */
  students: number;
  n: number;
  mean: number;
  sd: number;
};
export type QuartersNow = {
  /** The week read, and whether it is the one we are in. */
  week: string;
  current: boolean;
  quarters: QuarterNow[];
};

/** The quarters of students by practice time, least first, all read at the
 * same week: this one, or the last where this one says too little yet, which
 * a screen then has to say. Null without both the least and the most. */
export function quartersNow({
  dose,
  weeks,
  current,
}: PracticeResponse): QuartersNow | null {
  const quarters = (dose.quartiles ?? []).filter((quarter) => quarter.n > 0);
  const [least, most] = [quarters[0], quarters.at(-1)];
  if (!least || !most || least === most) return null;
  const last = weeks.indexOf(current);
  const at = [last, last - 1].find(
    (week) => least.weeks[week] && most.weeks[week],
  );
  if (at === undefined) return null;
  return {
    week: weeks[at]!,
    current: at === last,
    quarters: quarters.flatMap(({ from, to, n: students, weeks: read }) => {
      const now = read[at];
      return now
        ? [{ from, to, students, n: now.n, mean: now.mean, sd: now.sd }]
        : [];
    }),
  };
}

const errorOf = ({ sd, n }: QuarterNow) => sd / Math.sqrt(n);
/** A quarter's growth and where it sits (95%), for `growthWords`. */
export const quarterGrowth = (quarter: QuarterNow): Growth => ({
  growth: quarter.mean,
  growthLow: quarter.mean - 1.96 * errorOf(quarter),
  growthHigh: quarter.mean + 1.96 * errorOf(quarter),
});
/** Growth in half grades, as the words round it. */
const halves = (growth: number) =>
  Math.sign(growth) * Math.round(Math.abs(growth) * 2);

/** Whether more practice went with more growth (or less), as every screen and
 * the summary say it: only where the quarters shown show it themselves, read
 * this week, over at least half of the most and of the least. Those two are a
 * clear way apart, in the words too, and no step between them goes the other
 * way. A line through all the students can slope while the groups under the
 * sentence do not. */
export function practiceLink(data: PracticeResponse): "more" | "less" | null {
  const fit = data.dose.studentFit;
  const now = quartersNow(data);
  if (!fit || !now?.current) return null;
  const { quarters } = now;
  const [least, most] = [quarters[0]!, quarters.at(-1)!];
  const way = fit.rLow > 0 ? 1 : fit.rHigh < 0 ? -1 : 0;
  if (!way) return null;
  for (const { n, students } of [least, most])
    if (n < GROUP_STUDENTS || n * 2 < students) return null;
  const apart = way * (most.mean - least.mean);
  if (apart <= 2 * Math.hypot(errorOf(least), errorOf(most))) return null;
  const steps = quarters.map(({ mean }) => way * halves(mean));
  if (steps.at(-1)! <= steps[0]!) return null;
  if (steps.some((step, index) => index > 0 && step < steps[index - 1]!))
    return null;
  return way > 0 ? "more" : "less";
}

/** What the term says so far about practice and growth: never as a cause. */
export function practiceFinding(data: PracticeResponse): string {
  if (!data.dose.studentFit) return "Practice and growth";
  const link = practiceLink(data);
  return link
    ? `Students who practiced more grew ${link}`
    : "Practice time and growth, no clear link yet";
}
