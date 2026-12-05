// @vitest-environment node
// Node, not jsdom: the catalog draws problems with node:crypto, which the
// browser transform stubs (vite.config.ts). Pages are parsed with jsdom.
/*
 * Watch pages (`/films/<slug>`, design §2.1 and §3.2): one per film that
 * exists as a file, each a whole document that reads without JavaScript,
 * with its VideoObject and breadcrumbs, linked from its skill's page.
 */
import { createRequire } from "node:module";
import { describe, expect, test } from "vitest";
import { templates } from "../../math/engine";
import { libraryPropsSchemas } from "../../analytics/library-events";
import {
  DESCRIPTION_MAX,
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
  appEntry: "/assets/index-cccccccc.js",
  appCss: ["/assets/index-dddddddd.css"],
};
const transcriptUrl = (page: FilmPage) =>
  `/assets/${page.film.slug}-transcript-eeeeeeee.txt`;

/** The films with a real MP4 (design §0.3): corpora.inc's 13 levels, one
 * of which is the app's own fraction-addition lesson video. */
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
  test("has one watch page per film file, at /films/<slug>", () => {
    expect(filmPages().map((page) => page.film.slug).sort()).toEqual(
      [...SLUGS].sort(),
    );
    for (const slug of SLUGS) {
      expect(hasPage(filmPath(slug)), slug).toBe(true);
      expect(pageAt(filmPath(slug))?.kind).toBe("film");
    }
  });

  test("a film is listed once, by slug and by file", () => {
    const films = libraryFilms();
    expect(new Set(films.map((film) => film.slug)).size).toBe(films.length);
    expect(new Set(films.map((film) => film.sha256)).size).toBe(films.length);
    for (const film of films) {
      // The slug is the film id without its `--variant`.
      expect(film.slug).toBe(film.id.replace(/--[a-z0-9-]+$/, ""));
      expect(film.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    }
  });

  test("a film's facts are files on the CDN, with a timezone on the date", () => {
    for (const film of libraryFilms()) {
      for (const url of [film.videoUrl, film.posterUrl, film.captionsUrl])
        expect(url, film.slug).toMatch(
          /^https:\/\/d38iwc9748jekz\.cloudfront\.net\/amp\/[^?#]+$/,
        );
      expect(film.videoUrl).toMatch(/\.mp4$/);
      expect(film.captionsUrl).toMatch(/\.vtt$/);
      expect(film.uploadDate).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/,
      );
      expect(film.width / film.height).toBeCloseTo(16 / 9, 2);
      expect(film.durationSeconds).toBeGreaterThan(1);
      expect(film.transcript.length).toBeGreaterThan(100);
    }
  });

  test("a watch page teaches the skills of the problem types that play its film", () => {
    const skillOf = new Map(templates.map((t) => [t.id, t.skillId]));
    for (const page of filmPages()) {
      const taught = new Set(page.film.templateIds.map((id) => skillOf.get(id)));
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
      expect(page.description).not.toMatch(/\?.*\?.*\?/);
    }
  });
});

describe("a watch page", () => {
  for (const page of filmPages()) {
    test(`${page.path} reads whole without JavaScript`, () => {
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

      // One video, its box reserved before the poster loads, nothing fetched
      // before a tap, captions as a track, the file from our CDN.
      const videos = doc.querySelectorAll("video");
      expect(videos.length).toBe(1);
      const video = videos[0]!;
      expect(video.getAttribute("poster")).toBe(film.posterUrl);
      expect(video.getAttribute("width")).toBe(String(film.width));
      expect(video.getAttribute("height")).toBe(String(film.height));
      expect(video.getAttribute("preload")).toBe("none");
      expect(video.hasAttribute("controls")).toBe(true);
      expect(video.getAttribute(DATA.video)).toBe(film.id);
      expect(video.querySelector("source")?.getAttribute("src")).toBe(film.videoUrl);
      const track = video.querySelector("track")!;
      expect(track.getAttribute("kind")).toBe("captions");
      expect(track.getAttribute("src")).toBe(film.captionsUrl);
      expect(track.getAttribute("srclang")).toBe("en");
      expect(track.hasAttribute("default")).toBe(true);
      // Its play and end are reported by the library's events, whose
      // schema takes this film id.
      expect(
        libraryPropsSchemas.library_video.safeParse({
          film: film.id,
          place: "film",
          step: "play",
        }).success,
      ).toBe(true);

      // The poster is the page's first image: fetched early, one URL.
      const preload = doc.querySelector('link[rel="preload"][as="image"]');
      expect(preload?.getAttribute("href")).toBe(film.posterUrl);
      expect(preload?.getAttribute("fetchpriority")).toBe("high");
      // Fetched as the video fetches its poster, or the browser fetches twice.
      expect(preload?.getAttribute("crossorigin")).toBe(
        video.getAttribute("crossorigin"),
      );
      expect(
        doc.querySelector('meta[property="og:image"]')?.getAttribute("content"),
      ).toBe(film.posterUrl);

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

      // The skills it teaches, as links to their pages.
      const practice = [
        ...doc.querySelectorAll<HTMLAnchorElement>(
          'section[aria-labelledby="library-practice"] a',
        ),
      ].map((a) => a.getAttribute("href"));
      expect(practice).toEqual(page.skills.map((skill) => skillPath(skill.id)));

      // Breadcrumbs: the map, the skill, the film.
      const crumbs = [...doc.querySelectorAll(".library-crumbs li")];
      expect(crumbs.map((li) => li.textContent)).toEqual(
        page.breadcrumbs.map((crumb) => crumb.label),
      );
      expect(crumbs[1]!.querySelector("a")?.getAttribute("href")).toBe(
        skillPath(page.skillId),
      );
      expect(crumbs.at(-1)!.querySelector('[aria-current="page"]')).not.toBeNull();

      // The hand-off and the ask, from the shared shell.
      expect(doc.querySelector(`a[${DATA.tryLink}="page"]`)?.getAttribute("href")).toBe(
        "/try-it",
      );
      expect(doc.querySelector(`[${DATA.askSlot}]`)).not.toBeNull();

      // No app, no third-party player, no query strings, no prices.
      expect(html).not.toMatch(/<script type="module"[^>]*src="\/assets\/index-/);
      expect(doc.querySelector("iframe, embed, object")).toBeNull();
      expect(html).not.toMatch(/youtube|youtu\.be|vimeo/i);
      for (const a of doc.querySelectorAll("a[href]"))
        expect(a.getAttribute("href")).not.toContain("?");
      expect(html).not.toMatch(/\$\d/);
    });

    test(`${page.path} describes its video as Google's video docs ask`, () => {
      const doc = parse(
        renderWatchPage(page, assets, { transcript: transcriptUrl(page) }),
      );
      const nodes = graph(doc);
      const video = nodes.find((node) => node["@type"] === "VideoObject")!;
      const film = page.film;
      expect(video["@id"]).toBe(`${absoluteUrl(page.path)}#video`);
      expect(video.name).toBe(film.title);
      expect(video.description).toBe(page.description);
      expect(video.thumbnailUrl).toBe(film.posterUrl);
      expect(video.contentUrl).toBe(film.videoUrl);
      expect(video.uploadDate).toBe(film.uploadDate);
      expect(String(video.uploadDate)).toMatch(/(?:Z|[+-]\d{2}:\d{2})$/);
      expect(video.duration).toMatch(/^PT(?:\d+M)?\d+S$/);
      const [, m, s] = /^PT(?:(\d+)M)?(\d+)S$/.exec(String(video.duration))!;
      expect(Number(m ?? 0) * 60 + Number(s)).toBe(
        Math.round(film.durationSeconds),
      );
      expect(video.transcript).toBe(film.transcript);
      expect(video).not.toHaveProperty("embedUrl");
      expect(video.isPartOf).toEqual({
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

test("a skill page links its film's watch page, by the catalog", () => {
  const film = filmPages().find((page) => page.film.slug === "rectangle-area")!;
  const skill = pageAt(skillPath(film.skillId)) as SkillPage;
  expect(skill.films.map((f) => f.slug)).toContain("rectangle-area");
  const doc = parse(renderSkillPage(skill, assets));
  const watch = doc.querySelector<HTMLAnchorElement>(
    `a[href="${filmPath("rectangle-area")}"]`,
  );
  expect(watch?.textContent).toBe("Watch with transcript");
  const lesson = graph(doc).find((node) => node["@type"] === "LearningResource")!;
  expect(lesson.video).toEqual([
    { "@id": `${absoluteUrl(filmPath("rectangle-area"))}#video` },
  ]);
});
