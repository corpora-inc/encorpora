import { gradeSize, SAID_CHANGE_SD } from "../../../../learning/level-check";

/** A group's growth this term and where it sits (95%), in grades. */
export type Growth = {
  growth: number | null;
  growthLow: number | null;
  growthHigh: number | null;
};

/** The figure's range is wider than a grade either way, or the figure itself
 * could as well be the other way: nobody can say yet. */
const early = ({ growth, growthLow: low, growthHigh: high }: Growth) =>
  growth === null ||
  (low !== null &&
    high !== null &&
    ((high - low) / 2 > SAID_CHANGE_SD ||
      (gradeSize(growth) !== null && low <= 0 && high >= 0)));

export const TOO_EARLY = "Too early to know";
const capital = (words: string) => words[0]!.toUpperCase() + words.slice(1);
const amount = (change: number) => {
  const size = gradeSize(change);
  return !size ? "no change" : change < 0 ? `${size} lower` : size;
};

/** Growth as every screen says a level: in grade words to the nearest half
 * grade ("Half a grade"), or that it is too early to know. */
export const growthWords = (row: Growth) =>
  early(row)
    ? TOO_EARLY
    : capital(
        gradeSize(row.growth!) ? amount(row.growth!) : "under half a grade",
      );

/** The same where a phone's column has no room for words: "½ grade". */
export function growthShort(row: Growth) {
  if (early(row)) return "Too early";
  const halves = Math.round(Math.abs(row.growth!) * 2);
  if (!halves) return "<½ grade";
  const whole = Math.floor(halves / 2);
  return `${row.growth! < 0 ? "−" : ""}${whole || ""}${halves % 2 ? "½" : ""} ${halves > 2 ? "grades" : "grade"}`;
}

/** Where it likely sits, in the same words: "Half a grade to a grade". */
export function growthRangeWords({ growthLow: low, growthHigh: high }: Growth) {
  if (low === null || high === null) return null;
  const [from, to] = [amount(low), amount(high)];
  return capital(from === to ? from : `${from} to ${to}`);
}
