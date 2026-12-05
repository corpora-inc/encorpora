import { lessonFilms } from "../content/lesson-films";
import { lessonVideos } from "../content/lesson-videos";
import type { LibraryFilm } from "./catalog";
import published from "./videos.json";

/*
 * The films that exist as files (design §0.3), the only films a library
 * page may embed. Two sources, each the one owner of its facts:
 *
 * - `videos.json`, keyed by watch-page slug: the MP4s rendered from the
 *   app's lesson films (content/films/manifest.json) and published on the
 *   CDN, with their poster, captions, upload time and transcript. A film's
 *   title and the problem types that play it are the film manifest's.
 * - the app's lesson videos (content/lesson-videos.ts), which own their
 *   own files; when each was published is the library's fact
 *   (`LESSON_VIDEO_UPLOADS`), kept out of the app's code.
 *
 * The same file is never listed twice (corpora.inc published the fraction
 * lesson video again, byte for byte, under its own address).
 */

type PublishedFilm = {
  /** The lesson film's id (content/films/manifest.json `id`). */
  film: string;
  videoUrl: string;
  posterUrl: string;
  captionsUrl: string;
  width: number;
  height: number;
  durationSeconds: number;
  sha256: string;
  uploadDate: string;
  /** Paragraphs, one per shot, separated by a blank line. */
  transcript: string;
};

/** A watch page's slug: the film id without its `--variant` (design §2). */
export const filmSlug = (id: string) => id.replace(/--[a-z0-9-]+$/, "");

const bindings = new Map<string, string[]>();
for (const [templateId, film] of Object.entries(lessonFilms))
  bindings.set(film.id, [...(bindings.get(film.id) ?? []), templateId]);

function fromManifest(slug: string, entry: PublishedFilm): LibraryFilm {
  const templateIds = bindings.get(entry.film);
  const film = templateIds && lessonFilms[templateIds[0]!];
  if (!film) throw new Error(`videos.json ${slug}: no lesson film ${entry.film}`);
  return {
    id: film.id,
    slug,
    title: film.title,
    skillId: film.skill,
    durationSeconds: entry.durationSeconds,
    videoUrl: entry.videoUrl,
    posterUrl: entry.posterUrl,
    captionsUrl: entry.captionsUrl,
    width: entry.width,
    height: entry.height,
    transcript: entry.transcript,
    templateIds,
    uploadDate: entry.uploadDate,
    sha256: entry.sha256,
  };
}

function fromLessonVideo(video: (typeof lessonVideos)[number]): LibraryFilm {
  const asset = (name: string) => {
    const file = video.assets[name];
    if (!file) throw new Error(`Film ${video.id} has no ${name}`);
    return file;
  };
  const uploadDate = LESSON_VIDEO_UPLOADS[video.id];
  if (!uploadDate) throw new Error(`Film ${video.id} has no upload date`);
  return {
    id: video.id,
    slug: filmSlug(video.id),
    title: video.title,
    durationSeconds: video.durationSeconds,
    // The clean landscape cut; its captions are a track, not burned in.
    videoUrl: asset("video").url,
    posterUrl: asset("poster").url,
    captionsUrl: asset("captions").url,
    width: 1920,
    height: 1080,
    transcript: video.transcript,
    templateIds: video.templateIds,
    uploadDate,
    sha256: asset("video").sha256,
  };
}

/** When each lesson video's file was first published on the CDN (its
 * Last-Modified): a watch page's `uploadDate`, ISO 8601 with a timezone. */
const LESSON_VIDEO_UPLOADS: Record<string, string> = {
  "fraction-addition": "2026-10-30T22:23:37Z",
};

let films: LibraryFilm[] | undefined;

/** Every film file, the lesson videos first; each slug and file once. */
export function publishedFilms(): readonly LibraryFilm[] {
  if (films) return films;
  const all = [
    ...lessonVideos.map(fromLessonVideo),
    ...Object.entries(published as Record<string, PublishedFilm>).map(
      ([slug, entry]) => fromManifest(slug, entry),
    ),
  ];
  const slugs = new Set<string>();
  const files = new Set<string>();
  for (const film of all) {
    if (film.slug !== filmSlug(film.id))
      throw new Error(`Film ${film.id}: slug ${film.slug} is not its own`);
    if (slugs.has(film.slug)) throw new Error(`Two films at ${film.slug}`);
    if (files.has(film.sha256)) throw new Error(`${film.slug}: a file listed twice`);
    slugs.add(film.slug);
    files.add(film.sha256);
  }
  films = all;
  return films;
}
