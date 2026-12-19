import { useParams, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { skillCatalogOptions } from "../../lib/learning-view";
import { lessonFilmOptions } from "./lesson-film";
import { LessonFilmPlayer } from "./LessonFilmPlayer";
import { Loading } from "../../ui/Loading";
import {
  closesBack,
  closeTo,
  previousEntry,
  returnTarget,
  type ClosingRouter,
} from "../../lib/return-to";
import { OWN_MAP, skillOnMap } from "../../nav/map-sheet";

/** Where the film was opened (the entry before it in this tab's history):
 * a path inside this app, never a film itself (lib/return-to.ts). */
/** Where help opened from, by the screen the film was opened over. */
const sourceOf = (back: string) =>
  back.startsWith("/practice")
    ? "practice"
    : back.startsWith("/lessons")
      ? "lessons"
      : "pathways";

export function filmFrom(value: unknown) {
  const from = returnTarget(value);
  return from && !/^\/lessons\/[^/?#]+\/watch(?:[?#]|$)/.test(from)
    ? from
    : undefined;
}
/** Where closing the film goes: where it was opened, or else the map with
 * its skill open (the map, while its skill isn't known). */
export function filmReturn(
  value: unknown,
  skill?: string,
): { href: string; state?: object } {
  const from = filmFrom(value);
  return from ? { href: from } : skill ? skillOnMap(skill) : { href: OWN_MAP };
}
/** Closes the film: Back where it was opened (closeTo); with nothing to go
 * Back to, to its target with that target's state (the map with the
 * skill's sheet open). */
export function closeFilm(
  router: ClosingRouter,
  target: { href: string; state?: object },
) {
  if (target.state && !closesBack(router.history.location, target.href))
    void router.navigate({ ...target, replace: true } as never);
  else closeTo(router, target.href);
}
export function FilmScreen() {
  // `/lessons/<type>/watch`, or `…/watch/<problem>` when the film is help
  // for one problem.
  const { templateId, problem } = useParams({ strict: false }) as {
    templateId: string;
    problem?: string;
  };
  const router = useRouter();
  // Where it was opened: the screen before it in this tab's history (the
  // app records each entry's predecessor, lib/return-to.ts), else its own
  // lesson. Closing goes Back there (closeTo).
  const opener = previousEntry(router.history.location.state);
  const metadata = useQuery(lessonFilmOptions(templateId));
  // The current server decides which edition is published, even in an older open tab.
  const film = metadata.data?.lesson.film;
  // The skill the film teaches, for closing to it when nothing opened it
  // here: the film names its skill, else the catalog's problem type does.
  const catalog = useQuery({ ...skillCatalogOptions, enabled: !opener });
  const skill =
    film?.skill ??
    catalog.data?.templates.find((type) => type.id === templateId)?.skillId;
  // The player mounts once its way out is known, so it never remounts.
  const ready = !!film && (!!opener || !!film.skill || !catalog.isPending);
  const way = filmReturn(opener, skill);
  const back = way.href;
  return (
    <LessonFilmPlayer
      templateId={templateId}
      problemId={problem}
      film={film}
      ready={ready}
      source={sourceOf(back)}
      // An overlay over where it was opened: ✕ closes to it, as the
      // browser's Back does.
      close={{
        href: back,
        onClose: () => closeFilm(router, filmReturn(opener, skill)),
      }}
    >
      {metadata.isPending || film ? (
        <Loading>Opening lesson film…</Loading>
      ) : (
        <div className="film-unavailable">
          <h1>Film unavailable</h1>
          <p>
            {metadata.isError
              ? "The lesson could not load. Check your connection and retry."
              : "You can read this problem type’s written lesson."}
          </p>
          {metadata.isError && (
            <button onClick={() => void metadata.refetch()}>Retry</button>
          )}
          <a
            href={back}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey) return;
              event.preventDefault();
              closeFilm(router, way);
            }}
          >
            Close
          </a>
        </div>
      )}
    </LessonFilmPlayer>
  );
}
