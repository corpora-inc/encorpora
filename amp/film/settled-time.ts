/** The player's poster moment, moved to the nearest one where nothing is in
 * motion (a dot in flight, a line half in): on to the end of the film's first
 * shot, else back through it. */
export function settledTime(
  at: number,
  shotEnd: number,
  moving: readonly (readonly [number, number])[],
) {
  const still = (t: number) => !moving.some(([from, to]) => t > from && t < to);
  for (let t = at; t < shotEnd; t += 0.05) if (still(t)) return t;
  for (let t = at; t > at / 2; t -= 0.05) if (still(t)) return t;
  return at;
}
