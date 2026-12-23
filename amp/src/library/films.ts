import { lessonFilms } from "../content/lesson-films";
import type { LibraryFilm } from "./catalog";
import posters from "./posters.json";
import transcripts from "./transcripts.json";

/*
 * The library's films: every lesson film in the app's manifest
 * (content/films/manifest.json), each played on its page by the app's own
 * live player from its published data and narration (web/library-film.ts).
 * No video file: a film is drawn in the browser.
 *
 * Two facts the manifest doesn't carry, each in its own file:
 * - `transcripts.json`: each film's narration as text, read from the
 *   `data.json` it plays (scripts/library-transcripts.ts). A transcript is
 *   used only for the version it was read from, so a page never shows words
 *   its film doesn't say.
 * - `posters.json`: a still for the films that have one, as an image.
 */

type Transcript = { version: string; transcript: string };
type Poster = { url: string; width: number; height: number };

/**
 * A watch page's slug (design §2): the film id without its `--variant`.
 * A slug, once published, never changes: `SLUG_PINS` keeps the ones that
 * aren't the rule's, and a new film whose slug is taken fails the build
 * (pin one of the two here) rather than moving a page that exists.
 */
export const SLUG_PINS: Readonly<Record<string, string>> = {
  // The skill's first watch page was its lesson video's, at this address.
  "add-fractions--sa": "fraction-addition",
  // `/films/unit-rename-larger` is the unit-conversion skill's film, live
  // since before this type had a film of its own.
  "unit-rename-larger--micro": "rename-in-a-larger-unit",
};
export const filmSlug = (id: string) =>
  SLUG_PINS[id] ?? id.replace(/--[a-z0-9-]+$/, "");

let films: LibraryFilm[] | undefined;

/** Every film once, in the manifest's order, each at its own slug. */
export function libraryFilmList(): readonly LibraryFilm[] {
  if (films) return films;
  const byId = new Map<string, LibraryFilm>();
  for (const [templateId, film] of Object.entries(lessonFilms)) {
    const known = byId.get(film.id);
    if (known) {
      known.templateIds.push(templateId);
      known.skillId ??= film.skill;
      continue;
    }
    const transcript = (transcripts as Record<string, Transcript>)[film.id];
    const poster = (posters as Record<string, Poster>)[film.id];
    byId.set(film.id, {
      id: film.id,
      slug: filmSlug(film.id),
      title: film.title,
      version: film.version,
      dataUrl: film.dataUrl,
      audioUrl: film.audioUrl,
      durationSeconds: film.duration,
      templateIds: [templateId],
      ...(film.skill ? { skillId: film.skill } : {}),
      ...(transcript?.version === film.version
        ? { transcript: transcript.transcript }
        : {}),
      ...(poster ? { poster } : {}),
    });
  }
  // `/films/find/<words>` is the films' search (library/search/format.ts).
  const slugs = new Map<string, string>([["find", "the films' search"]]);
  for (const film of byId.values()) {
    const taken = slugs.get(film.slug);
    if (taken)
      throw new Error(
        `Films ${taken} and ${film.id} would share /films/${film.slug}: pin one in library/films.ts SLUG_PINS`,
      );
    slugs.set(film.slug, film.id);
  }
  for (const id of [...Object.keys(posters), ...Object.keys(SLUG_PINS)])
    if (!byId.has(id)) throw new Error(`library/films.ts: no lesson film ${id}`);
  films = [...byId.values()];
  return films;
}
