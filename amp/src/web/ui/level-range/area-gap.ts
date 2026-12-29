import { shownGrades } from "../../../learning/level-check";
import { likelyRange, type Estimate } from "./scale";

/** Grades a likely range may span and still say something: "Grade 2 to
 * Grade 4". A wider one is mostly the starting guess. */
const NARROW = 3;

/**
 * The two areas a learner's answers have clearly set apart, "Further along in
 * operations than in fractions": the highest and the lowest best guess among
 * the areas with a narrow likely range, only where those two ranges, in the
 * whole grades the page shows, do not meet. It compares a learner with
 * nobody but themselves. Null where the answers don't settle it.
 */
export function areaGap(
  areas: readonly { label: string; estimate: Estimate | null }[],
): string | null {
  const sure = areas
    .flatMap(({ label, estimate }) =>
      estimate
        ? [
            {
              label,
              level: estimate.level,
              range: shownGrades(likelyRange(estimate)),
            },
          ]
        : [],
    )
    .filter(({ range }) => range.to - range.from < NARROW && !range.openHigh)
    .sort((a, b) => a.level - b.level);
  const low = sure[0];
  const high = sure.at(-1);
  if (!low || !high || high.range.from <= low.range.to) return null;
  return `Further along in ${high.label.toLowerCase()} than in ${low.label.toLowerCase()}.`;
}
