import { areaOf, areas, type AreaId } from "../curriculum/areas";
import { skills } from "../curriculum/catalog";
import type { GradeBand, Skill } from "../curriculum/types";
import { gradeBandOrder } from "../content/lesson-text";
import { PUBLIC_GRADES } from "../workbook/public-edition";
import { visitAnswersWord } from "./shell";
import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  TITLE_MAX,
  TITLE_SUFFIX,
  gradeLabel,
  type LibraryPageBase,
} from "./catalog";

/*
 * The search pages (docs/seo.md, "Search pages"): whole library documents
 * for what people search for and then try AMP. Each one is built from AMP's
 * own catalog, lessons, films and workbook composer, so it says what the
 * product does for that search and nothing a page for another search would
 * say in its place.
 *
 * - `/worksheets/<grade>`: a grade's or course's skills, its films, and a
 *   sample workbook AMP's composer made for a learner starting there.
 * - `/worksheets`: every grade's page.
 * - Guides: the free placement, AMP's use of AI, and the order to learn
 *   algebra in.
 *
 * The one owner of their addresses, titles and descriptions, as the
 * library's catalog is of its own (catalog.ts).
 */

export const WORKSHEETS_PATH = "/worksheets";

/** "Kindergarten", "1st grade" … "8th grade", "Algebra 1": a grade as a
 * search names it. */
export function gradeName(band: GradeBand): string {
  if (!/^\d+$/.test(band)) return gradeLabel(band);
  const n = Number(band);
  const suffix = n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th";
  return `${n}${suffix} grade`;
}

/** A course is named alone ("Algebra 1 worksheets"); a grade with "math". */
const isCourse = (band: GradeBand) => band !== "K" && !/^\d+$/.test(band);
/** "6th grade math", "Algebra 1". */
export const gradeSubject = (band: GradeBand) =>
  isCourse(band) ? gradeName(band) : `${gradeName(band)} math`;

/** `/worksheets/kindergarten`, `/worksheets/6th-grade`,
 * `/worksheets/algebra-1`. */
export const worksheetPath = (band: GradeBand) =>
  `${WORKSHEETS_PATH}/${
    band === "K"
      ? "kindergarten"
      : /^\d+$/.test(band)
        ? gradeName(band).replace(" ", "-")
        : band
  }`;

/** A share card's words and the skills it lights on the map. */
export type SearchCard = {
  /** One to three lines of at most 20 characters. */
  lines: string[];
  /** At most 40 characters. */
  subtitle: string;
  /** Skills lit on the card's map. */
  skills: string[];
  alt: string;
};

type SearchBase = LibraryPageBase & {
  /** The search the page answers. */
  query: string;
  card: SearchCard;
};

export type WorksheetPage = SearchBase & {
  kind: "worksheet";
  band: GradeBand;
  /** "6th grade", "Algebra 1". */
  gradeName: string;
  /** The grade's skills, in catalog order. */
  skills: Skill[];
  /** The areas they fall in, in the areas' order. */
  areas: { id: AreaId; title: string; skills: Skill[] }[];
};

export type WorksheetHubPage = SearchBase & { kind: "hub" };

export const GUIDES = ["placement", "math-ai", "algebra"] as const;
export type GuideId = (typeof GUIDES)[number];

export type GuidePage = SearchBase & { kind: "guide"; guide: GuideId };

export type SearchPage = WorksheetPage | WorksheetHubPage | GuidePage;

const home = { label: "AMP", path: "/" };
const title = (text: string) => {
  if (text.length > TITLE_MAX)
    throw new Error(`Title over ${TITLE_MAX}: ${text}`);
  return text + TITLE_SUFFIX;
};
const description = (text: string) => {
  if (text.length < DESCRIPTION_MIN || text.length > DESCRIPTION_MAX)
    throw new Error(`Description ${text.length} characters: ${text}`);
  return text;
};
/** The first description that fits. */
const fitDescription = (candidates: readonly string[]) =>
  candidates.find((text) => text.length <= DESCRIPTION_MAX) ??
  candidates.at(-1)!;
/** "A, B and C". */
export const listed = (names: readonly string[]) =>
  names.length > 1
    ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
    : (names[0] ?? "");

/** A grade's skills by area, in the areas' order. */
function byArea(list: readonly Skill[]) {
  return areas
    .map((area) => ({
      id: area.id,
      title: area.title,
      skills: list.filter((skill) => areaOf(skill) === area.id),
    }))
    .filter((area) => area.skills.length > 0);
}

function worksheetPage(band: GradeBand): WorksheetPage {
  const own = skills.filter((skill) => skill.gradeBand === band);
  if (!own.length) throw new Error(`No skills in ${band}`);
  const name = gradeName(band);
  const subject = gradeSubject(band);
  const heading = `${subject} worksheets, made for one learner`;
  return {
    kind: "worksheet",
    path: worksheetPath(band),
    band,
    gradeName: name,
    skills: own,
    areas: byArea(own),
    query: `${subject.toLowerCase()} worksheets`,
    heading,
    title: title(heading),
    description: description(
      fitDescription([
        `${subject} in AMP: ${own.length} skills in ${listed(byArea(own).map((area) => area.id))}, each with a free lesson. See a sample workbook, made for one learner, with answers.`,
        `${subject} in AMP: ${own.length} skills in ${listed(byArea(own).map((area) => area.id))}, each with a free lesson, and a sample workbook with answers.`,
      ]),
    ),
    breadcrumbs: [
      home,
      { label: "Worksheets", path: WORKSHEETS_PATH },
      { label: name },
    ],
    card: {
      lines: subject.length <= 20 ? [subject] : [name, "math"],
      subtitle: "Infinite, personalized workbooks",
      skills: own.map((skill) => skill.id),
      alt: `${subject}: ${own.length} skills, lit on AMP's map of math skills.`,
    },
  };
}

function hubPage(): WorksheetHubPage {
  const heading = "Math worksheets by grade, made for one learner";
  return {
    kind: "hub",
    path: WORKSHEETS_PATH,
    query: "math worksheets by grade",
    heading,
    title: title(heading),
    description: description(
      "Math workbooks from kindergarten to precalculus, each made fresh for one learner at their level. See a real sample for every grade, with answers.",
    ),
    breadcrumbs: [home, { label: "Worksheets" }],
    card: {
      lines: ["Math worksheets", "by grade"],
      subtitle: "Infinite, personalized workbooks",
      skills: [],
      alt: "Math worksheets by grade, on AMP's map of math skills.",
    },
  };
}

/** The algebra path's skills: the algebra strand through Algebra 2, by
 * grade, each after the skills it needs (library/search-page.tsx). */
export function algebraSkills(): Skill[] {
  const last = gradeBandOrder.indexOf("algebra-2");
  const inPath = skills.filter(
    (skill) =>
      skill.strand === "algebra" &&
      gradeBandOrder.indexOf(skill.gradeBand) <= last,
  );
  const ids = new Set(inPath.map((skill) => skill.id));
  const placed = new Set<string>();
  const ordered: Skill[] = [];
  for (const band of gradeBandOrder) {
    let left = inPath.filter((skill) => skill.gradeBand === band);
    while (left.length) {
      // The first in catalog order whose prerequisites in the path come
      // earlier; a cycle (none ready) keeps catalog order.
      const ready =
        left.find((skill) =>
          skill.prerequisites.every((id) => !ids.has(id) || placed.has(id)),
        ) ?? left[0]!;
      ordered.push(ready);
      placed.add(ready.id);
      left = left.filter((skill) => skill !== ready);
    }
  }
  return ordered;
}

function guidePage(guide: GuideId): GuidePage {
  switch (guide) {
    case "placement": {
      const heading = "Free math placement test";
      const answers = visitAnswersWord();
      const Answers = answers[0]!.toUpperCase() + answers.slice(1);
      return {
        kind: "guide",
        guide,
        path: "/math-placement-test",
        query: "free math placement test",
        heading,
        title: title(`${heading}: ${answers} questions, no account`),
        description: description(
          `${Answers} questions find where math practice should start, from kindergarten to precalculus. Free, with no account. See sample questions.`,
        ),
        breadcrumbs: [home, { label: "Placement test" }],
        card: {
          lines: ["Free math", "placement test"],
          subtitle: `${Answers} questions. No account.`,
          skills: [],
          alt: "A free math placement test, on AMP's map of math skills.",
        },
      };
    }
    case "math-ai": {
      const heading = "Math AI that adapts to every answer";
      return {
        kind: "guide",
        guide,
        path: "/math-ai",
        query: "math ai",
        heading,
        title: title(heading),
        description: description(
          "AMP is a math course built with AI and checked by code. It reads every answer and picks what comes next, from kindergarten to precalculus.",
        ),
        breadcrumbs: [home, { label: "Math AI" }],
        card: {
          lines: ["Math AI that adapts", "to every answer"],
          subtitle: "Built with AI. Checked by code.",
          skills: [],
          alt: "Math AI that adapts to every answer, on AMP's map of math skills.",
        },
      };
    }
    case "algebra": {
      const heading = "How to learn algebra, one skill at a time";
      const path = algebraSkills();
      return {
        kind: "guide",
        guide,
        path: "/learn-algebra",
        query: "how to learn algebra",
        heading,
        title: title(heading),
        description: description(
          `The order to learn algebra in, from first equations to Algebra 2: ${path.length} skills, each with a free lesson, worked examples and problems.`,
        ),
        breadcrumbs: [home, { label: "Learn algebra" }],
        card: {
          lines: ["How to learn", "algebra"],
          subtitle: "One skill at a time",
          skills: path.map((skill) => skill.id),
          alt: "The algebra path, lit on AMP's map of math skills.",
        },
      };
    }
  }
}

let built: readonly SearchPage[] | null = null;

/** Every search page, in sitemap order: the hub, each grade's page, then
 * the guides. */
export function searchPages(): readonly SearchPage[] {
  built ??= [
    hubPage(),
    ...PUBLIC_GRADES.map(worksheetPage),
    ...GUIDES.map(guidePage),
  ];
  return built;
}

export const searchPagePaths = () => searchPages().map((page) => page.path);

export const worksheetPages = () =>
  searchPages().filter(
    (page): page is WorksheetPage => page.kind === "worksheet",
  );

export const guidePagePath = (guide: GuideId) =>
  searchPages().find(
    (page): page is GuidePage => page.kind === "guide" && page.guide === guide,
  )!.path;
