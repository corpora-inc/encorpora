// @vitest-environment node
// Node, not jsdom: the catalog draws problems with node:crypto, which the
// browser transform stubs (vite.config.ts). Pages are parsed with jsdom.
/*
 * Watch pages (`/films/<slug>`, design §2.1 and §3.2): one per lesson film
 * in the manifest, each a whole document that reads without JavaScript,
 * with the film's player box (the app's live player, no video file), its
 * transcript, its LearningResource and breadcrumbs, linked from its skill's
 * page. No page names a video file.
 */
import { filmsGradeId } from "../search/format";
import { createRequire } from "node:module";
import { describe, expect, test } from "vitest";
import { templates } from "../../math/engine";
import { lessonFilms } from "../../content/lesson-films";
import { libraryPropsSchemas } from "../../analytics/library-events";
import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  TITLE_MAX,
  TITLE_SUFFIX,
  absoluteUrl,
  filmPath,
  hasPage,
  libraryFilms,
  libraryPages,
  pageAt,
  skillPath,
  type FilmPage,
  type SkillPage,
} from "../catalog";
import { DATA } from "../contract";
import { SLUG_PINS } from "../films";
import type { LibraryAssets } from "../shell";
import { renderSkillPage } from "../skill-page";
import { renderWatchPage } from "../watch-page";

const { JSDOM } = createRequire(import.meta.url)("jsdom") as {
  JSDOM: new (
    text: string,
    options?: { contentType?: string },
  ) => { window: { document: Document } };
};

const assets: LibraryAssets = {
  css: "/assets/library-aaaaaaaa.css",
  mathCss: "/assets/library-katex-aaaaaaaa.css",
  mathFonts: ["/assets/KaTeX_Main-Regular-aaaaaaaa.woff2"],
  gate: "/assets/library-gate-aaaaaaaa.js",
  script: "/assets/library-bbbbbbbb.js",
  filmPlayer: "/assets/library-film-ffffffff.js",
  filmCss: "/assets/library-film-gggggggg.css",
  find: "/assets/library-search-gggggggg.js",
  findIndex: "/assets/library-search-index-gggggggg.json",
  findFilms: "/assets/library-search-films.json", findSaid: "/assets/library-search-said.json",
};
const transcriptUrl = (page: FilmPage) =>
  `/assets/${page.film.slug}-transcript-eeeeeeee.txt`;

/** The watch pages the library first published, at addresses that stay. */
const SLUGS = [
  "count-objects",
  "make-ten-remainder",
  "array-add-rows-total",
  "rectangle-area",
  "compare-unlike-fractions",
  "fraction-addition",
  "triangle-area-base-height",
  "two-step-word-problem",
  "line-slope",
  "quadratic-vertex",
  "fl-trapezoid-consequences",
  "rational-two-denominators",
  "complex-plane-forms",
];
const CDN = /^https:\/\/d38iwc9748jekz\.cloudfront\.net\/amp\/[^?#]+$/;

const filmPages = () =>
  libraryPages().filter((page): page is FilmPage => page.kind === "film");

function parse(html: string) {
  return new JSDOM(html).window.document;
}
function graph(doc: Document) {
  const scripts = doc.querySelectorAll('script[type="application/ld+json"]');
  expect(scripts.length).toBe(1);
  return JSON.parse(scripts[0]!.textContent!)["@graph"] as Record<
    string,
    unknown
  >[];
}

describe("the catalog", () => {
  test("has one watch page per lesson film in the manifest, at /films/<slug>", () => {
    const ids = new Set(Object.values(lessonFilms).map((film) => film.id));
    expect(filmPages().map((page) => page.film.id).sort()).toEqual([...ids].sort());
    for (const slug of SLUGS) {
      expect(hasPage(filmPath(slug)), slug).toBe(true);
      expect(pageAt(filmPath(slug))?.kind).toBe("film");
    }
  });

  test("a film is listed once, at a slug of its own", () => {
    const films = libraryFilms();
    expect(new Set(films.map((film) => film.slug)).size).toBe(films.length);
    expect(new Set(films.map((film) => film.id)).size).toBe(films.length);
    for (const film of films) {
      expect(film.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      // The film id without its `--variant`, unless pinned.
      expect(film.slug).toBe(
        SLUG_PINS[film.id] ?? film.id.replace(/--[a-z0-9-]+$/, ""),
      );
    }
    // A later film of the same name takes a pinned slug; the page that was
    // there first keeps its address.
    expect(libraryFilms().find((film) => film.slug === "unit-rename-larger")?.id).toBe(
      "unit-rename-larger--su",
    );
    // The first watch page of fraction addition keeps its address.
    expect(libraryFilms().find((film) => film.id === "add-fractions--sa")?.slug).toBe(
      "fraction-addition",
    );
  });

  test("a film plays from the manifest's published files, with the words it says", () => {
    for (const film of libraryFilms()) {
      const published = Object.values(lessonFilms).find((entry) => entry.id === film.id)!;
      expect(film.dataUrl).toBe(published.dataUrl);
      expect(film.audioUrl).toBe(published.audioUrl);
      expect(film.version).toBe(published.version);
      expect(film.durationSeconds).toBe(published.duration);
      expect(film.dataUrl).toMatch(CDN);
      expect(film.audioUrl).toMatch(CDN);
      if (film.poster) {
        expect(film.poster.url).toMatch(CDN);
        expect(film.poster.url).toMatch(/\.(?:jpg|png|webp)$/);
      }
    }
    // Every film has its transcript (scripts/library-transcripts.ts), read
    // from the version it plays.
    expect(libraryFilms().filter((film) => !film.transcript).map((film) => film.id)).toEqual([]);
  });

  test("a watch page teaches the skills of the problem types that play its film", () => {
    const skillOf = new Map(templates.map((t) => [t.id, t.skillId]));
    for (const page of filmPages()) {
      const taught = new Set(
        [page.film.skillId, ...page.film.templateIds.map((id) => skillOf.get(id))].filter(
          (id): id is string => !!id,
        ),
      );
      expect(page.skills.map((skill) => skill.id).sort()).toEqual(
        [...taught].sort(),
      );
      expect(page.skills[0]!.id).toBe(page.skillId);
      for (const skill of page.skills) expect(hasPage(skill.path)).toBe(true);
    }
  });

  test("titles and descriptions fit, and no library page repeats another's", () => {
    const pages = libraryPages();
    expect(new Set(pages.map((page) => page.title)).size).toBe(pages.length);
    expect(new Set(pages.map((page) => page.description)).size).toBe(
      pages.length,
    );
    for (const page of filmPages()) {
      expect(page.title.endsWith(TITLE_SUFFIX)).toBe(true);
      expect(page.title.length - TITLE_SUFFIX.length).toBeLessThanOrEqual(
        TITLE_MAX,
      );
      expect(page.description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    }
    for (const page of pages)
      expect(page.description.length, page.path).toBeGreaterThanOrEqual(
        DESCRIPTION_MIN,
      );
  });

  test("every skill whose problem types play a film shows one", () => {
    const filmed = new Set(
      Object.keys(lessonFilms).map((id) => templates.find((t) => t.id === id)?.skillId),
    );
    for (const page of libraryPages())
      if (page.kind === "skill")
        expect(page.films.length > 0, page.skillId).toBe(filmed.has(page.skillId));
  });
});

describe("a watch page", () => {
  for (const page of filmPages()) {
    test(`${page.path} reads whole without JavaScript, and names no video file`, () => {
      const html = renderWatchPage(page, assets, {
        transcript: transcriptUrl(page),
      });
      expect(html.startsWith("<!doctype html>")).toBe(true);
      const doc = parse(html);
      const film = page.film;

      expect(doc.querySelector("h1")?.textContent).toBe(film.title);
      expect(doc.title).toBe(page.title);
      expect(doc.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe(
        absoluteUrl(page.path),
      );
      expect(
        doc.querySelector(`main[${DATA.kind}]`)?.getAttribute(DATA.kind),
      ).toBe("film");

      // One film box, with what the player needs baked in; no video.
      expect(doc.querySelector("video, source, track")).toBeNull();
      expect(html).not.toMatch(/\.mp4|\.vtt|VideoObject|video\/mp4/);
      const boxes = doc.querySelectorAll(`[${DATA.film}]`);
      expect(boxes.length).toBe(1);
      const box = boxes[0]!;
      expect(box.getAttribute(DATA.film)).toBe(film.id);
      expect(box.getAttribute(DATA.filmData)).toBe(film.dataUrl);
      expect(box.getAttribute(DATA.filmAudio)).toBe(film.audioUrl);
      expect(box.getAttribute(DATA.filmTitle)).toBe(film.title);
      expect(Number(box.getAttribute(DATA.filmDuration))).toBe(film.durationSeconds);
      expect(box.querySelector(`[${DATA.filmStage}]`)).not.toBeNull();
      const start = box.querySelector(`button[${DATA.filmStart}]`)!;
      expect(start.getAttribute("type")).toBe("button");
      expect(start.getAttribute("aria-label")).toContain(film.title);
      // The player's files are named, never loaded by the document.
      expect(
        doc.querySelector(`meta[name="${DATA.filmPlayerMeta}"]`)?.getAttribute("content"),
      ).toBe(assets.filmPlayer);
      expect(
        [...doc.querySelectorAll(`meta[name="${DATA.filmCssMeta}"]`)].map((meta) =>
          meta.getAttribute("content"),
        ),
      ).toEqual([assets.filmCss, assets.mathCss]);
      expect(html).not.toMatch(/<(?:script|link)[^>]+library-film-/);
      // Its play and end are reported by the library's events, whose
      // schema takes this film id.
      expect(
        libraryPropsSchemas.library_video.safeParse({
          film: film.id,
          place: "film",
          step: "play",
        }).success,
      ).toBe(true);

      // A still where the film has one, shown (and fetched, first) in the
      // light theme only: the dark theme shows the card.
      const preload = doc.querySelector('link[rel="preload"][as="image"]');
      const still = box.querySelector<HTMLElement>(".library-player-still");
      expect(box.querySelector("img")).toBeNull();
      expect(box.classList.contains("library-player--still")).toBe(!!film.poster);
      if (film.poster) {
        expect(still?.getAttribute("style")).toBe(`--library-still:url("${film.poster.url}")`);
        expect(still?.getAttribute("aria-hidden")).toBe("true");
        expect(preload?.getAttribute("href")).toBe(film.poster.url);
        expect(preload?.getAttribute("fetchpriority")).toBe("high");
        expect(preload?.getAttribute("media")).toBe("(prefers-color-scheme: light)");
        expect(
          doc.querySelector('meta[property="og:image"]')?.getAttribute("content"),
        ).toBe(film.poster.url);
      } else {
        expect(still).toBeNull();
        expect(preload).toBeNull();
      }

      // The transcript, as text in the page, and as a file.
      const transcript = doc.querySelector("#library-transcript")!
        .closest("section")!;
      const paragraphs = [...transcript.querySelectorAll("p.library-transcript-text")];
      expect(paragraphs.map((p) => p.textContent).join("\n\n")).toBe(
        film.transcript,
      );
      expect(
        transcript.querySelector("a[download]")?.getAttribute("href"),
      ).toBe(transcriptUrl(page));

      // The skills it teaches, as links to their pages, then its grade's films.
      const practice = [
        ...doc.querySelectorAll<HTMLAnchorElement>(
          'section[aria-labelledby="library-practice"] a',
        ),
      ].map((a) => a.getAttribute("href"));
      expect(practice).toEqual([
        ...page.skills.map((skill) => skillPath(skill.id)),
        `/films#${filmsGradeId(page.band!)}`,
      ]);

      // Breadcrumbs: the map, the skill, the film.
      const crumbs = [...doc.querySelectorAll(".library-crumbs li")];
      expect(crumbs.map((li) => li.textContent)).toEqual(
        page.breadcrumbs.map((crumb) => crumb.label),
      );
      expect(crumbs[1]!.querySelector("a")?.getAttribute("href")).toBe(
        skillPath(page.skillId),
      );
      expect(crumbs.at(-1)!.querySelector('[aria-current="page"]')).not.toBeNull();

      // The pitch and its hand-off, shared with the lesson pages.
      expect(doc.querySelector(`[${DATA.pitch}] h2`)?.textContent).toBe(
        "What AMP adds to this film",
      );
      expect(doc.querySelector(`a[${DATA.tryLink}="pitch"]`)?.getAttribute("href")).toBe(
        "/try-it",
      );
      expect(doc.querySelector(`a[${DATA.tryLink}="page"]`)?.getAttribute("href")).toBe(
        "/try-it",
      );

      // No app, no third-party player, no query strings, no prices.
      expect(html).not.toMatch(/<script type="module"[^>]*src="\/assets\/index-/);
      expect(doc.querySelector("iframe, embed, object")).toBeNull();
      expect(html).not.toMatch(/youtube|youtu\.be|vimeo/i);
      for (const a of doc.querySelectorAll("a[href]"))
        expect(a.getAttribute("href")).not.toContain("?");
      // A price only in the pitch's terms.
      const terms = doc.querySelector(".library-pitch-terms")!;
      expect(terms.textContent).toMatch(/\$\d/);
      terms.remove();
      expect(doc.documentElement.outerHTML).not.toMatch(/\$\d/);
    });

    test(`${page.path} is a LearningResource, part of its skill's lesson`, () => {
      const doc = parse(
        renderWatchPage(page, assets, { transcript: transcriptUrl(page) }),
      );
      const nodes = graph(doc);
      expect(nodes.map((node) => node["@type"]).sort()).toEqual([
        "BreadcrumbList",
        "LearningResource",
      ]);
      const resource = nodes.find((node) => node["@type"] === "LearningResource")!;
      const film = page.film;
      expect(resource["@id"]).toBe(`${absoluteUrl(page.path)}#film`);
      expect(resource.name).toBe(film.title);
      expect(resource.description).toBe(page.description);
      expect(resource.timeRequired).toMatch(/^PT(?:\d+M)?\d+S$/);
      const [, m, s] = /^PT(?:(\d+)M)?(\d+)S$/.exec(String(resource.timeRequired))!;
      expect(Number(m ?? 0) * 60 + Number(s)).toBe(
        Math.round(film.durationSeconds),
      );
      if (film.poster) expect(resource.image).toBe(film.poster.url);
      for (const key of ["contentUrl", "embedUrl", "thumbnailUrl", "uploadDate", "video"])
        expect(resource).not.toHaveProperty(key);
      expect(resource.isPartOf).toEqual({
        "@id": `${absoluteUrl(skillPath(page.skillId))}#lesson`,
      });

      const crumbs = nodes.find((node) => node["@type"] === "BreadcrumbList")!;
      const items = crumbs.itemListElement as { name: string; item: string }[];
      expect(items.map((item) => item.name)).toEqual(
        page.breadcrumbs.map((crumb) => crumb.label),
      );
      expect(items.at(-1)!.item).toBe(absoluteUrl(page.path));
    });
  }
});

test("a skill page plays its film and links the film's watch page, by the catalog", () => {
  const film = filmPages().find((page) => page.film.slug === "rectangle-area")!;
  const skill = pageAt(skillPath(film.skillId)) as SkillPage;
  expect(skill.films[0]?.slug).toBe("rectangle-area");
  const html = renderSkillPage(skill, assets);
  const doc = parse(html);
  expect(doc.querySelector(`[${DATA.film}]`)?.getAttribute(DATA.film)).toBe(film.film.id);
  expect(doc.querySelector("video")).toBeNull();
  expect(html).not.toMatch(/\.mp4|VideoObject/);
  expect(doc.querySelector(`meta[name="${DATA.filmPlayerMeta}"]`)).not.toBeNull();
  const watch = doc.querySelector<HTMLAnchorElement>(
    `a[href="${filmPath("rectangle-area")}"]`,
  );
  expect(watch?.textContent).toBe("Watch with transcript");
  const lesson = graph(doc).find((node) => node["@type"] === "LearningResource")!;
  expect(lesson.hasPart).toEqual(
    skill.films.map((f) => ({ "@id": `${absoluteUrl(filmPath(f.slug))}#film` })),
  );
  expect(lesson).not.toHaveProperty("video");
});

test("a skill page with no film names no film player", () => {
  const skill = libraryPages().find(
    (page): page is SkillPage => page.kind === "skill" && !page.films.length,
  )!;
  const doc = parse(renderSkillPage(skill, assets));
  expect(doc.querySelector(`[${DATA.film}]`)).toBeNull();
  expect(doc.querySelector(`meta[name="${DATA.filmPlayerMeta}"]`)).toBeNull();
});
