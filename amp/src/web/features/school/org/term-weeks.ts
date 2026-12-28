/** A term this long or shorter shows its weeks to come, so its length is
 * plain. A whole year would be mostly weeks nobody has reached. */
const WHOLE_TERM = 26;

/** Weeks to come kept after this one: room for its "so far", and a sign
 * that the year goes on. */
const AHEAD = 3;

/** The weeks worth drawing: from the first with practice, to the term's end,
 * or just past this week when the term is a whole year. As [from, to) indexes. */
export function weeksToShow(
  practiced: readonly boolean[],
  current: number,
): [number, number] {
  const first = practiced.indexOf(true);
  const from = first < 0 ? 0 : first;
  const to =
    practiced.length > WHOLE_TERM && current >= 0
      ? Math.min(practiced.length, current + 1 + AHEAD)
      : practiced.length;
  return [Math.min(from, Math.max(0, to - 1)), to];
}
