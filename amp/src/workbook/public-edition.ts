import { skills } from "../curriculum/catalog";
import type { GradeBand } from "../curriculum/types";
import { lessons } from "../content/lessons";
import { gradeNumber, type Frontier } from "../learning/frontier";
import { profileStrands } from "../learning/practice-profiles";
import { templates } from "../math/engine";
import type { TemplateMetadata } from "../math/contracts";
import {
  composeWorkbook,
  printable,
  workbookMinutes,
  type WorkbookMinutes,
  type WorkbookSpec,
} from "./compose";

/*
 * A public workbook edition: the workbook AMP's real composer makes for an
 * anonymous learner who starts at a grade or course, with no answers yet.
 * The free grade editions (scripts/regenerate-free-workbooks.ts) and the
 * worksheet pages' samples (library/search-pages.tsx) are both made here.
 * No account, database or network.
 */

/** Every grade and course an edition is made for, in order. */
export const PUBLIC_GRADES: readonly GradeBand[] = [
  "K",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "algebra-1",
  "geometry",
  "algebra-2",
  "precalculus",
];

const skillById = new Map(skills.map((skill) => [skill.id, skill]));

// Skills can span several grades. These template families use later
// mathematics than the skill's earliest grade: percentages, minute precision,
// circle-based surface area, and inequalities with variables on both sides.
// Public editions use the narrower grade appropriate to every variant in each
// family.
const publicGradeOverrides: Readonly<Record<string, GradeBand>> = {
  "categorical-summary": "6",
  "clock-minute-match": "3",
  "cylinder-prism-surface-area": "8",
  "grouped-linear-inequality": "8",
};

/** The grade a template's public problems belong to, or none when it stays
 * out of public editions. */
export function publicGrade(template: TemplateMetadata): GradeBand | undefined {
  // The variable-angle choice can have a valid counterexample at a special x.
  // Keep it out of public editions until its generator is fixed (issue #2361).
  if (template.id === "angle-claim-reasoning") return undefined;
  return (
    publicGradeOverrides[template.id] ??
    skillById.get(template.skillId)?.gradeBand
  );
}

/** The problem types a grade's edition draws from: its own, that print. */
export const publicEditionPool = (grade: GradeBand) =>
  templates.filter(
    (template) => publicGrade(template) === grade && printable(template),
  );

/** A learner at the start of `grade`, with no answers: every area at the
 * grade's level. */
export function publicFrontier(grade: GradeBand): Frontier {
  const level = gradeNumber[grade];
  const estimate = { level, sd: 0.5, answered: 0, independent: 0 };
  return {
    expected: level,
    overall: estimate,
    strands: Object.fromEntries(
      profileStrands.map((strand) => [strand, { ...estimate }]),
    ),
  };
}

/** Seeds tried, in order, for an edition that fills its length. */
const VARIATIONS = 32;

/** A grade's edition: the first seed whose workbook runs within 2.5
 * minutes of `minutes`, or undefined when none in `VARIATIONS` does. The
 * same inputs make the same workbook. */
export function composePublicEdition(options: {
  grade: GradeBand;
  date: string;
  minutes: WorkbookMinutes;
  seed: string;
}): { spec: WorkbookSpec; editionSeed: string } | undefined {
  const { grade, date, minutes, seed } = options;
  const pool = publicEditionPool(grade);
  const frontier = publicFrontier(grade);
  for (let variation = 0; variation < VARIATIONS; variation++) {
    const editionSeed = `public:${seed}:${grade}${variation ? `:${variation}` : ""}`;
    const spec = composeWorkbook({
      templates: pool,
      skills,
      lessons,
      frontier,
      evidence: [],
      date,
      minutes,
      learnerKey: editionSeed,
      now: Date.parse(`${date}T12:00:00Z`),
    });
    if (workbookMinutes(spec) >= minutes - 2.5) return { spec, editionSeed };
  }
  return undefined;
}
