import { skills } from "../curriculum/catalog";
import type { Skill } from "../curriculum/types";
import type { GradeBand } from "../curriculum/types";
import { templates } from "../math/engine";
import type { TemplateMetadata } from "../math/contracts";
import { lessons, type Lesson } from "../content/lessons";
import { gradeBandOrder } from "../content/lesson-text";
import { bandLabel } from "../web/features/pathways/model";
import { strandNames } from "../web/lib/curriculum-names";
import { publicOrigin } from "../web/app/route-head";
import { brand } from "../brand";
import type { LibraryKind } from "./contract";
import { libraryFilmList } from "./films";

/*
 * The open library's catalog: the one owner of its URLs, titles,
 * descriptions and links (design §2). Every library document, its structured
 * data and the sitemap read their addresses here, and nothing else builds a
 * library URL. No address carries a query string.
 *
 * Two page types: the skill page (`/pathways/<skill>`, 336) and a film's
 * watch page (`/films/<slug>`, one per lesson film). Other page types join
 * by adding their pages to `libraryPages`: a link to a page appears where
 * the catalog has that page (`hasPage`), and never before.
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
/** And say at least this much: a search result shows a shorter one as thin,
 * or writes its own. */
export const DESCRIPTION_MIN = 70;

export const skillPath = (id: string) => `/pathways/${id}`;
/** A film's watch page (design §2); its slug is library/films.ts `filmSlug`. */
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

/** A lesson film, as a page plays it: the app's live player draws it from
 * its published data and narration (no video file). */
export type LibraryFilm = {
  id: string;
  slug: string;
  title: string;
  /** The published version, which `dataUrl` and `audioUrl` name. */
  version: string;
  dataUrl: string;
  audioUrl: string;
  durationSeconds: number;
  /** Its narration as text, paragraphs separated by a blank line, when it
   * was read from this version (library/films.ts). */
  transcript?: string;
  /** A still from the film, where one exists. */
  poster?: { url: string; width: number; height: number };
  /** The problem types that play it, in the manifest's order. */
  templateIds: string[];
  /** The skill the film was made for, when its manifest names one. */
  skillId?: string;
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

/** A film's watch page, `/films/<slug>` (design §2.1). */
export type FilmPage = LibraryPageBase & {
  kind: "film";
  film: LibraryFilm;
  band: GradeBand;
  gradeLabel: string;
  /** The film's own skill: its breadcrumb, and the first of `skills`. */
  skillId: string;
  /** The skills whose problem types play this film, each with its grade. */
  skills: SkillLink[];
};

export type LibraryPage = SkillPage | FilmPage;

/** "Grade 5", "Kindergarten", "Algebra 1". */
export const gradeLabel = (band: string) => bandLabel(band);

/** Every lesson film (library/films.ts). */
export const libraryFilms = (): readonly LibraryFilm[] => libraryFilmList();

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

function skillPage(skill: Skill, films: readonly LibraryFilm[]): SkillPage {
  const own = templates.filter((template) => template.skillId === skill.id);
  const seen = new Set<string>();
  const taught = own
    .flatMap((template) => lessonsByTemplate.get(template.id) ?? [])
    .filter((lesson) => !seen.has(lesson.id) && !!seen.add(lesson.id));
  // The films its problem types play, the one made for this skill first.
  const ownIds = new Set(own.map((template) => template.id));
  const ownFilms = films
    .filter((film) => film.templateIds.some((id) => ownIds.has(id)))
    .sort(
      (a, b) =>
        Number(b.skillId === skill.id) - Number(a.skillId === skill.id),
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

/** "m:ss". */
export const clockTime = (seconds: number) => {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/** A film page's descriptions, best first (the first one no other page
 * has is its own): the opening of its transcript within DESCRIPTION_MAX
 * (two sentences, or one, or the first cut short at a word), then its title
 * before that opening, then its title, its skill and its length. */
function filmDescriptions(film: LibraryFilm, skill: Skill): string[] {
  const own = describe(
    `${film.title}: ${firstSentence(skill.description)}`,
    `A ${clockTime(film.durationSeconds)} lesson film.`,
  );
  if (!film.transcript) return [own];
  const plain = film.transcript.replace(/\s+/g, " ").trim();
  const first = firstSentence(plain);
  const two = `${first} ${firstSentence(plain.slice(first.length).trim())}`;
  const cut = (text: string) => {
    if (text.length <= DESCRIPTION_MAX) return text;
    const short = text.slice(0, DESCRIPTION_MAX - 1);
    return `${short.slice(0, short.lastIndexOf(" ")).replace(/[\s,:;-]+$/, "")}…`;
  };
  // An opening too short to describe the film ("How many ducks? Let us
  // count.") goes on with what the film teaches.
  const opening = two.length <= DESCRIPTION_MAX ? two : cut(first);
  return [
    opening.length < DESCRIPTION_MIN
      ? cut(`${opening} ${film.title}: ${firstSentence(skill.description)}`)
      : opening,
    cut(`${film.title}. ${first}`),
    own,
  ];
}

const skillOfTemplate = new Map(
  templates.map((template) => [template.id, template.skillId]),
);

function filmPage(film: LibraryFilm, taken: Set<string>): FilmPage {
  const taught = [
    ...new Set(
      [film.skillId, ...film.templateIds.map((id) => skillOfTemplate.get(id))]
        .filter((id): id is string => !!id && skillById.has(id)),
    ),
  ];
  const own = skillById.get(taught[0] ?? "");
  if (!own) throw new Error(`Film ${film.id} teaches no skill in the catalog`);
  const grade = gradeLabel(own.gradeBand);
  const time = clockTime(film.durationSeconds);
  return {
    kind: "film",
    path: filmPath(film.slug),
    film,
    band: own.gradeBand,
    gradeLabel: grade,
    skillId: own.id,
    skills: taught.map(
      (id) => skillLink(id, gradeLabel(skillById.get(id)!.gradeBand))!,
    ),
    heading: film.title,
    title:
      fitTitle([
        `${film.title} (video, ${time})`,
        `${film.title} (video)`,
        film.title,
      ]) + TITLE_SUFFIX,
    description: (() => {
      const options = filmDescriptions(film, own);
      const free = options.find((text) => !taken.has(text)) ?? options[0]!;
      taken.add(free);
      return free;
    })(),
    breadcrumbs: [
      { label: "Pathways", path: MAP_PATH },
      { label: own.title, path: skillPath(own.id) },
      { label: film.title },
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
    .map((skill): LibraryPage => skillPage(skill, films));
  // Watch pages, in their skills' order.
  const order = new Map(pages.map((page, i) => [page.skillId, i]));
  const taken = new Set(pages.map((page) => page.description));
  pages.push(
    ...films
      .map((film) => filmPage(film, taken))
      .sort((a, b) => (order.get(a.skillId) ?? 0) - (order.get(b.skillId) ?? 0)),
  );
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
