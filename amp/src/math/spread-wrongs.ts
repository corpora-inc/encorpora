import type { Random } from "./distribution-practice";

/**
 * Pick three wrong amounts so the answer's rank among the four choices
 * varies. Real mistakes on money questions are mostly larger than the
 * answer, so taking the first three would leave the answer smallest (or, with
 * one smaller mistake always added, always second). This draws how many of
 * the three sit below the answer, then fills from each side. Pass `under` (a
 * count drawn once per problem, before any redraw loop) to fix that number:
 * the caller redraws until it fits, so the answer's rank is uniform. Without
 * it, the count is drawn uniformly from what the candidates allow.
 * Candidates equal to the answer, negative or repeated are dropped. Returns
 * null when the three cannot be found.
 */
export function spreadWrongs<T>(
  r: Random,
  answer: number,
  candidates: readonly (readonly [number, T])[],
  under?: number,
): [number, T][] | null {
  const seen = new Set<number>([answer]);
  const below: [number, T][] = [];
  const above: [number, T][] = [];
  for (const [value, note] of candidates) {
    if (value < 0 || seen.has(value)) continue;
    seen.add(value);
    (value < answer ? below : above).push([value, note]);
  }
  const lo = Math.max(0, 3 - above.length);
  const hi = Math.min(3, below.length);
  if (lo > hi) return null;
  if (under !== undefined && (under < lo || under > hi)) return null;
  const k = under ?? r(lo, hi);
  return [
    ...shuffle(r, below).slice(0, k),
    ...shuffle(r, above).slice(0, 3 - k),
  ];
}

function shuffle<T>(r: Random, xs: readonly T[]): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = r(0, i);
    const swap = out[i]!;
    out[i] = out[j]!;
    out[j] = swap;
  }
  return out;
}
