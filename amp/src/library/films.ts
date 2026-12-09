import { lessonFilms } from "../content/lesson-films";
import type { LibraryFilm } from "./catalog";
import { SLUG_PINS, filmSlug } from "./paths";
import posters from "./posters.json";
import transcripts from "./transcripts.json";

export { filmSlug };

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
  const slugs = new Map<string, string>();
  for (const film of byId.values()) {
    const taken = slugs.get(film.slug);
    if (taken)
      throw new Error(
        `Films ${taken} and ${film.id} would share /films/${film.slug}: pin one in library/paths.ts SLUG_PINS`,
      );
    slugs.set(film.slug, film.id);
  }
  for (const id of [...Object.keys(posters), ...Object.keys(SLUG_PINS)])
    if (!byId.has(id)) throw new Error(`library/films.ts: no lesson film ${id}`);
  films = [...byId.values()];
  return films;
}
