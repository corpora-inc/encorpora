import { areas, strandAreas, type AreaId } from "../../../curriculum/areas";
import {
  areaEstimate,
  areaLevels,
  type DashboardLevel,
} from "../../../learning/area-levels";
import { fitScale, scaleAt, type RangeScale } from "../../ui/level-range/scale";
import type { VisitResultData } from "./api";

/** A skill the visit asked, once, and whether any answer to it was right. */
export type PathwaySkill = { title: string; right: boolean };

/** One area of math on the visit's result, placed on a scale that has no
 * grade names: where practice starts in it, and the skills the visit asked
 * there. */
export type PathwayRow = {
  area: AreaId;
  title: string;
  /** 0 (easier) to 1 (harder). Null: no answer placed this area yet;
   * practice starts it. */
  at: number | null;
  skills: PathwaySkill[];
  /** The next problem is in this area. */
  next: boolean;
};

/** Room past the furthest likely range, so every pathway shows road ahead. */
const AHEAD = 1;

/**
 * The visit's result as pathways: the five areas in order, each placed on
 * one scale shared by all five (so they compare), from the result's own
 * levels and answers. The scale is the data's, never K to 12: it carries no
 * grade names, and nothing on it says how anyone compares with a grade.
 */
export function visitPathways(result: VisitResultData): PathwayRow[] {
  const levels = areaLevels(
    result.frontier.strands,
    (strand) => strandAreas[strand],
  );
  const placed = Object.values(levels).filter(
    (level): level is DashboardLevel => !!level,
  );
  const fitted = fitScale(placed.map(areaEstimate), { minSpan: 4 });
  const scale: RangeScale = { lo: fitted.lo, hi: fitted.hi + AHEAD };
  return areas.map(({ id, title }): PathwayRow => {
    const level = levels[id];
    const skills: PathwaySkill[] = [];
    for (const answer of result.answers) {
      if (answer.area !== id || !answer.skill) continue;
      const known = skills.find((skill) => skill.title === answer.skill);
      if (known) known.right ||= answer.correct;
      else skills.push({ title: answer.skill, right: answer.correct });
    }
    return {
      area: id,
      title,
      at: level ? scaleAt(scale, level.level) : null,
      skills,
      next: result.upNextArea === id,
    };
  });
}
