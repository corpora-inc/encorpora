import { absoluteUrl, type FilmPage } from "./catalog";
import { escapeXml } from "./sitemap";

/*
 * The video sitemap (design §3.3): one `<url>` per watch page, each with
 * the one video it shows. Every value is the page's own: the file is the
 * VideoObject's `contentUrl`, the thumbnail its poster (one URL per video
 * everywhere), the title its `<h1>`, the description its meta description,
 * which opens its transcript. Tags as Google's video sitemap docs list
 * them; no `player_loc`, since the file plays on the watch page itself.
 */

/** The file's name under the sitemap index (library/sitemap.ts). */
export const VIDEO_SITEMAP = "video-sitemap.xml";

const VIDEO_NS = "http://www.google.com/schemas/sitemap-video/1.1";

export function videoSitemap(pages: readonly FilmPage[]): string {
  const entries = pages.map(({ path, film, description }) => {
    const seconds = Math.min(28800, Math.max(1, Math.round(film.durationSeconds)));
    return [
      "  <url>",
      `    <loc>${escapeXml(absoluteUrl(path))}</loc>`,
      "    <video:video>",
      `      <video:thumbnail_loc>${escapeXml(film.posterUrl)}</video:thumbnail_loc>`,
      `      <video:title>${escapeXml(film.title)}</video:title>`,
      `      <video:description>${escapeXml(description)}</video:description>`,
      `      <video:content_loc>${escapeXml(film.videoUrl)}</video:content_loc>`,
      `      <video:duration>${seconds}</video:duration>`,
      `      <video:publication_date>${escapeXml(film.uploadDate)}</video:publication_date>`,
      "      <video:family_friendly>yes</video:family_friendly>",
      "    </video:video>",
      "  </url>",
    ].join("\n");
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="${VIDEO_NS}">\n${entries.join("\n")}\n</urlset>\n`;
}
