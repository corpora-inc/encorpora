import manifest from "./films/manifest.json";
import { filmForClient, filmManifestSchema, type LessonFilm } from "./lesson-film-schema";

export * from "./lesson-film-schema";

export const lessonFilms = filmManifestSchema.parse(manifest);

/** The skill's film and the problem type it was made for, independent of its routing key. */
export function skillFilm(skillId: string): { film: LessonFilm; templateId: string } | undefined {
  const film = Object.values(lessonFilms).find((entry) => entry.skill === skillId);
  return film ? { film, templateId: film.id.split("--")[0]! } : undefined;
}

/** Opt in explicitly: clients predating the player receive written lessons only. */
export function lessonFilmFor(templateId: string, capability?: unknown) {
  return filmForClient(lessonFilms[templateId], capability);
}
