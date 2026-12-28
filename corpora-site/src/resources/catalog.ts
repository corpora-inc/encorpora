import { skills } from "../../../amp/src/curriculum/catalog.js";
import { templates } from "../../../amp/src/math/engine.js";
import { lessons } from "../../../amp/src/content/lessons.js";
import { levels, type Level } from "./levels.js";
import { workbookManifest } from "./workbook-manifest.js";
import { ampSite, retired, type Moved } from "../retired.js";

export { levels, workbookManifest };
export type Workbook = (typeof workbookManifest.editions)[number];
export type ResourceMeta = {
  path: string;
  label: string;
  title: string;
  description: string;
};
export type Resource = ResourceMeta &
  ({ kind: "hub" } | { kind: "workbook"; level: Level; workbook: Workbook });
export const workbookPath = (level: Level) => `/workbooks/${level.slug}/`;
const skillById = new Map(skills.map((s) => [s.id, s]));
export const skillsFor = (level: Level) =>
  skills.filter(
    (s) =>
      s.gradeBand === level.grade && templates.some((t) => t.skillId === s.id),
  );
// AMP's own site carries each level's skills, lesson films and written
// lessons. The pages here link straight to them.
/** A level on AMP's site: what it covers, a sample workbook and its films. */
export const levelGuide = (level: Level) =>
  `${ampSite}/worksheets/${
    level.grade === "K"
      ? "kindergarten"
      : /^\d$/.test(level.grade)
        ? `${level.grade}${["st", "nd", "rd"][Number(level.grade) - 1] ?? "th"}-grade`
        : level.slug
  }`;
const films: Record<string, string> = {
  K: "count-objects",
  "1": "make-ten-remainder",
  "2": "array-add-rows-total",
  "3": "rectangle-area",
  "4": "compare-unlike-fractions",
  "5": "fraction-addition",
  "6": "triangle-area-base-height",
  "7": "two-step-word-problem",
  "8": "line-slope",
  "algebra-1": "quadratic-vertex",
  geometry: "fl-trapezoid-consequences",
  "algebra-2": "rational-two-denominators",
  precalculus: "complex-plane-forms",
};
/** One lesson film for a level, on AMP's site: where the level's video page
 * here went. */
export const filmFor = (level: Level): Moved => {
  const film = retired[`/videos/${films[level.grade]}/`];
  if (!film) throw new Error(`Missing film for ${level.grade}`);
  return film;
};
const secondLessons: Record<string, string> = {
  K: "sort-and-count",
  "1": "open-number-line-to-120",
  "2": "coin-name-and-cent-value",
  "3": "area-tiling-distributive",
  "4": "grade4-place-value",
  "5": "decimal-area-models",
  "6": "prime-factorization-powers",
  "7": "median-data",
  "8": "negative-integer-power",
  "algebra-1": "exponential-time-scale",
  geometry: "similar-solid-volume",
  "algebra-2": "degree-radian-conversion",
  precalculus: "parametric-to-rectangular",
};
/** Two written lessons for a level, each as the pathway of the skill it
 * teaches there: AMP's site publishes a lesson on its skill's page. Two
 * lessons on one skill make one link. */
export const pathwaysFor = (level: Level): Moved[] => {
  const pathways = [
    lessons.find((l) => l.templateIds.includes(level.sample)),
    lessons.find((l) => l.id === secondLessons[level.grade]),
  ].map((lesson) => {
    const template = templates.find(
      (t) =>
        lesson?.templateIds.includes(t.id) &&
        skillById.get(t.skillId)?.gradeBand === level.grade,
    );
    const skill = template && skillById.get(template.skillId);
    if (!skill) throw new Error(`Missing public lessons for ${level.grade}`);
    return { to: `${ampSite}/pathways/${skill.id}`, label: skill.title };
  });
  return pathways.filter(
    (pathway, i) => pathways.findIndex((p) => p.to === pathway.to) === i,
  );
};
export const workbookFor = (level: Level) => {
  const workbook = workbookManifest.editions.find(
    (e) => e.grade === level.grade,
  );
  if (!workbook) throw new Error(`Missing public workbook: ${level.grade}`);
  return workbook;
};
export const resources: Resource[] = [
  {
    kind: "hub",
    path: "/workbooks/",
    label: "Free printable math workbooks",
    title: "Fresh mathematics. Ready for paper.",
    description:
      "Download free AMP math workbooks for kindergarten through precalculus, with worked answer keys in US Letter and A4.",
  },
  ...levels.map((level) => ({
    kind: "workbook" as const,
    level,
    workbook: workbookFor(level),
    path: workbookPath(level),
    label: `${level.label} math workbook`,
    title: `A free ${level.label.toLowerCase()} math workbook.`,
    description: `Print a free ${level.label.toLowerCase()} AMP math workbook with mixed practice and worked answers. Download US Letter or A4, then create personalized practice in AMP.`,
  })),
];
export const resourceByPath = new Map(resources.map((r) => [r.path, r]));
if (resourceByPath.size !== resources.length)
  throw new Error("Duplicate public resource URL");
