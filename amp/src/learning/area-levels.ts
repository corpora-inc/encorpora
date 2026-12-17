import { areas, type AreaId } from "../curriculum/areas.js";
import { levelRange } from "./level-check.js";

/** A stored estimate: the level, its width and the answers behind it, with
 * the likely range when the server reported one. */
type LevelEstimate = {
  level: number;
  sd: number;
  answered: number;
  independent?: number;
  low?: number;
  high?: number;
};

export type DashboardLevel = {
  level: number;
  low: number;
  high: number;
  answered: number;
};
/** A stored estimate as the dashboard carries it, its likely range from
 * `levelRange` (the posterior's own, else level ± z·sd). Null before an
 * answer. */
export function dashboardLevel(
  estimate: LevelEstimate | undefined,
): DashboardLevel | null {
  if (!estimate || !(estimate.answered > 0)) return null;
  const [low, high] = levelRange(estimate);
  return { level: estimate.level, low, high, answered: estimate.answered };
}

/** Fewer answers than this behind an area's level: drawn as an estimate
 * (the app's level by area and the automatic mail's picture alike). */
export const FEW_ANSWERS = 10;

/** An area's level as a bar draws it (web ui/level-range `Estimate`): the
 * best guess, a width from the likely range, and the range itself. */
export const areaEstimate = (level: DashboardLevel) => ({
  level: level.level,
  sd: Math.max(0.1, (level.high - level.low) / 4),
  low: level.low,
  high: level.high,
});

/** Each area's level from the engine's strands (`strandAreas` through
 * `areaOf`'s table): the answered-weighted mean of the level and of each end
 * of the likely range over the area's strands with answers, and their
 * answers summed. Modeling and reasoning are not areas and add nothing. An
 * area with no answers has none. */
export function areaLevels(
  strands: Readonly<Record<string, LevelEstimate>>,
  areaOfStrand: (strand: string) => AreaId | undefined,
): Record<AreaId, DashboardLevel | null> {
  const sums = new Map<AreaId, DashboardLevel>();
  for (const [strand, estimate] of Object.entries(strands)) {
    const area = areaOfStrand(strand);
    const level = dashboardLevel(estimate);
    if (!area || !level) continue;
    const sum = sums.get(area) ?? { level: 0, low: 0, high: 0, answered: 0 };
    const n = level.answered;
    sums.set(area, {
      level: sum.level + level.level * n,
      low: sum.low + level.low * n,
      high: sum.high + level.high * n,
      answered: sum.answered + n,
    });
  }
  return Object.fromEntries(
    areas.map(({ id }) => {
      const sum = sums.get(id);
      return [
        id,
        sum
          ? {
              level: sum.level / sum.answered,
              low: sum.low / sum.answered,
              high: sum.high / sum.answered,
              answered: sum.answered,
            }
          : null,
      ];
    }),
  ) as Record<AreaId, DashboardLevel | null>;
}
