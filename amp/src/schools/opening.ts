/**
 * Where a school opens for one person (docs/design/ia.md, "Places and
 * navigation"): the one rule the places read, the school's guard and the
 * drawer share, so none of them offers a school that opens somewhere else.
 *
 * - `class`: they see exactly one class there (this year, as the classes read
 *   answers them) and either can't read the overview or the school is "just
 *   my class" (`solo`): the school is that class. Its Today, never a list of
 *   one.
 * - `overview`: otherwise, where they read the overview. A solo school's
 *   second class brings the school back, overview and all.
 * - `classes`: otherwise, the list of their classes (none yet, or several).
 */
export type SchoolOpening = "overview" | "class" | "classes";

type Reader = {
  /** "Just my class" for this reader (a solo school, a shared demo's visitor). */
  solo: boolean;
  /** They may read the school's overview (`overview.read`). */
  overview: boolean;
};

/** Whether where it opens depends on how many classes they see there: only
 * then are they counted (`schoolOpening`'s first question). */
export const opensByClasses = ({ solo, overview }: Reader) => !overview || solo;

export const schoolOpening = ({
  solo,
  overview,
  classes,
}: Reader & {
  /** How many classes they see there this year (two means "more than one"). */
  classes: number;
}): SchoolOpening =>
  overview && !solo
    ? "overview"
    : classes === 1
      ? "class"
      : overview && classes > 1
        ? "overview"
        : "classes";
