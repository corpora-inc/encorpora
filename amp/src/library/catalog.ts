import { skills } from "../curriculum/catalog";
import type { Skill } from "../curriculum/types";
import type { GradeBand } from "../curriculum/types";
import { templates } from "../math/engine";
import type { TemplateMetadata } from "../math/contracts";
import { lessons, type Lesson } from "../content/lessons";
import { lessonVideos } from "../content/lesson-videos";
import { gradeBandOrder } from "../content/lesson-text";
import { bandLabel } from "../web/features/pathways/model";
import { strandNames } from "../web/BirthYearPrompt";
import { publicOrigin } from "../web/app/route-head";
import { brand } from "../brand";
import type { LibraryKind } from "./contract";

/*
 * The open library's catalog: the one owner of its URLs, titles,
 * descriptions and links (design §2). Every library document, its structured
 * data and the sitemap read their addresses here, and nothing else builds a
 * library URL. No address carries a query string.
 *
 * Slice 1 builds one page type, the skill page (`/pathways/<skill>`, 336).
 * Other page types join by adding their pages to `libraryPages`: a link to a
 * page appears where the catalog has that page (`hasPage`), so a skill page
 * starts linking a film's watch page or its grade's hub the build those pages
 * ship in, and never before.
 */

export const LIBRARY_ORIGIN = publicOrigin;
/** Answering before an account: the library's one hand-off. */
export const TRY_PATH = "/try-it";
/** The interactive skill map. */
export const MAP_PATH = "/pathways";
/** The document title's suffix, after " | ". */
export const TITLE_SUFFIX = ` | ${brand.name}`;
/** Titles stay within this many characters before the suffix. */
export const TITLE_MAX = 60;
/** Descriptions stay within this many characters. */
export const DESCRIPTION_MAX = 150;

export const skillPath = (id: string) => `/pathways/${id}`;
/** A film's watch page (design §2): its slug is the film id with any
 * `--variant` removed when that is unique. Watch pages are built by the
 * film lane; until a film's page is in `libraryPages`, nothing links it. */
export const filmPath = (slug: string) => `/films/${slug}`;
export const absoluteUrl = (path: string) => `${LIBRARY_ORIGIN}${path}`;

export type Crumb = { label: string; path?: string };

/** What every library page has. */
export type LibraryPageBase = {
  kind: LibraryKind;
  path: string;
  /** The document's `<title>`, suffix included. */
  title: string;
  /** The `<h1>`. */
  heading: string;
  description: string;
  /** Visible breadcrumbs, the page itself last (no path). */
  breadcrumbs: Crumb[];
  band?: GradeBand;
  /** The skill the page is about, for its events. */
  skillId?: string;
};

/** A film that exists as a file: the only kind a page may embed. */
export type LibraryFilm = {
  id: string;
  slug: string;
  title: string;
  durationSeconds: number;
  videoUrl: string;
  posterUrl: string;
  captionsUrl: string;
  width: number;
  height: number;
  transcript: string;
  templateIds: string[];
};

export type SkillLink = { id: string; title: string; path: string; note?: string };

export type SkillPage = LibraryPageBase & {
  kind: "skill";
  skill: Skill;
  band: GradeBand;
  gradeLabel: string;
  strandLabel: string;
  /** The skill's problem types, in catalog order. */
  templates: TemplateMetadata[];
  /** The print lessons that teach this skill, in the order of its types. */
  lessons: Lesson[];
  films: LibraryFilm[];
};

export type LibraryPage = SkillPage;

/** "Grade 5", "Kindergarten", "Algebra 1". */
export const gradeLabel = (band: string) => bandLabel(band);

/** The films that exist as files (design §0.3): the lesson videos with an
 * MP4 (content/lesson-videos.ts). The film lane adds its manifest here. */
export function libraryFilms(): LibraryFilm[] {
  return lessonVideos.map((video) => {
    const asset = (name: string) => {
      const url = video.assets[name]?.url;
      if (!url) throw new Error(`Film ${video.id} has no ${name}`);
      return url;
    };
    return {
      id: video.id,
      slug: video.id.replace(/--[a-z0-9-]+$/, ""),
      title: video.title,
      durationSeconds: video.durationSeconds,
      // The clean landscape cut; its captions are a track, not burned in.
      videoUrl: asset("video"),
      posterUrl: asset("poster"),
      captionsUrl: asset("captions"),
      width: 1920,
      height: 1080,
      transcript: video.transcript,
      templateIds: video.templateIds,
    };
  });
}

/** A title within TITLE_MAX, trimmed at a word boundary, never mid-word. */
export function fitTitle(candidates: string[]): string {
  const fits = candidates.find((title) => title.length <= TITLE_MAX);
  if (fits) return fits;
  const last = candidates.at(-1)!;
  const cut = last.slice(0, TITLE_MAX - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,:;·-]+$/, "")}…`;
}

/** The first sentence of a text, without math or markup left open. */
export function firstSentence(text: string): string {
  const plain = text.replace(/\s+/g, " ").trim();
  const match = /^(.+?[.!?])(?:\s|$)/.exec(plain);
  return match ? match[1]! : plain;
}

/** A description within DESCRIPTION_MAX: the lead, then what the page
 * holds, shortened only by dropping words from the lead's end. */
function describe(lead: string, holds: string): string {
  const room = DESCRIPTION_MAX - holds.length - 1;
  let first = lead.replace(/\$[^$]*\$/g, "").replace(/\s+/g, " ").trim();
  if (first.length > room) {
    const cut = first.slice(0, room - 1);
    first = `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,:;-]+$/, "")}…`;
  }
  return `${first} ${holds}`;
}

const byBand = new Map(gradeBandOrder.map((band, index) => [band, index]));
const lessonsByTemplate = new Map<string, Lesson[]>();
for (const lesson of lessons)
  for (const id of lesson.templateIds) {
    const list = lessonsByTemplate.get(id) ?? [];
    list.push(lesson);
    lessonsByTemplate.set(id, list);
  }

function skillPage(skill: Skill, films: LibraryFilm[]): SkillPage {
  const own = templates.filter((template) => template.skillId === skill.id);
  const seen = new Set<string>();
  const taught = own
    .flatMap((template) => lessonsByTemplate.get(template.id) ?? [])
    .filter((lesson) => !seen.has(lesson.id) && !!seen.add(lesson.id));
  const ownFilms = films.filter((film) =>
    film.templateIds.some((id) => own.some((template) => template.id === id)),
  );
  const grade = gradeLabel(skill.gradeBand);
  const path = skillPath(skill.id);
  // The skill's own words: lessons are shared between skills, so a
  // lesson's would repeat across pages.
  const lead = firstSentence(skill.description);
  return {
    kind: "skill",
    path,
    skill,
    skillId: skill.id,
    band: skill.gradeBand,
    gradeLabel: grade,
    strandLabel: strandNames[skill.strand] ?? skill.strand,
    templates: own,
    lessons: taught,
    films: ownFilms,
    heading: skill.title,
    title:
      fitTitle([
        `${skill.title}: lesson and worked examples · ${grade}`,
        `${skill.title}: lesson and examples · ${grade}`,
        `${skill.title}: lesson · ${grade}`,
        `${skill.title} · ${grade}`,
        skill.title,
      ]) + TITLE_SUFFIX,
    description: describe(
      lead,
      ownFilms.length
        ? "A free lesson, a video, worked examples and problems with answers."
        : "A free lesson, worked examples and problems with answers.",
    ),
    breadcrumbs: [
      { label: "Pathways", path: MAP_PATH },
      { label: skill.title },
    ],
  };
}

let built: { pages: LibraryPage[]; byPath: Map<string, LibraryPage> } | null =
  null;

/** Every library page, in sitemap order (grade, then the catalog's order). */
export function libraryPages(): readonly LibraryPage[] {
  if (built) return built.pages;
  const films = libraryFilms();
  const pages = [...skills]
    .sort(
      (a, b) =>
        (byBand.get(a.gradeBand) ?? 99) - (byBand.get(b.gradeBand) ?? 99),
    )
    .map((skill) => skillPage(skill, films));
  built = { pages, byPath: new Map(pages.map((page) => [page.path, page])) };
  return pages;
}

/** Whether the library has a page at this path. */
export function hasPage(path: string): boolean {
  libraryPages();
  return built!.byPath.has(path);
}
export function pageAt(path: string): LibraryPage | undefined {
  libraryPages();
  return built!.byPath.get(path);
}

/** A skill's catalog entry, by id. */
const skillById = new Map(skills.map((skill) => [skill.id, skill]));
export function skillLink(id: string, note?: string): SkillLink | undefined {
  const skill = skillById.get(id);
  return skill
    ? { id, title: skill.title, path: skillPath(id), ...(note ? { note } : {}) }
    : undefined;
}

/** The documents the library writes, for the build and its route check. */
export const libraryDocumentPaths = () => libraryPages().map((page) => page.path);
