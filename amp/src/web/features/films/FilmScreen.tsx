import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import {
  lessonFilmSchema,
  FILM_CAPABILITY,
} from "../../../content/lesson-film-schema";
import { request } from "../../lib/api";
import { qk } from "../../lib/keys";
import { skillCatalogOptions } from "../../lib/learning-view";
import { filmClock, mountFilmPlayer } from "../../../../film/player";
import { FocusDialog } from "../../FocusDialog";
import { ReportForm } from "../../ReportForm";
import { useSessionOrNull } from "../../lib/session";
import { useFamilyCache } from "../../lib/family-cache";
import { useCurrentLearner } from "../../learner-store";
import { nativeRuntime } from "../../native-runtime";
import {
  filmFlagBody,
  filmNoteAllowed,
  filmReportReasons,
  type FilmMoment,
} from "./film-flag";
import { Loading } from "../../ui/Loading";
import { noteHelp } from "../../lib/help-events";
import { attendWhilePlaying, useHelpSurface } from "../../lib/use-help";
import {
  closesBack,
  closeTo,
  previousEntry,
  returnTarget,
  type ClosingRouter,
} from "../../lib/return-to";
import { OWN_MAP, skillOnMap } from "../../nav/map-sheet";
import "./film-route.css";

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
  const host = useRef<HTMLDivElement>(null);
  const metadata = useQuery({
    queryKey: qk.lessonFilm(templateId),
    queryFn: ({ signal }) =>
      request(
        `/problem-lessons/${encodeURIComponent(templateId)}?film=${FILM_CAPABILITY}`,
        z.object({ lesson: z.object({ film: lessonFilmSchema.optional() }) }),
        { signal },
      ),
    staleTime: 0,
  });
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
  const problemId = problem;
  // "Report this film": the moment the flag was pressed, while its sheet is
  // open over the paused film.
  const [reporting, setReporting] = useState<FilmMoment | null>(null);
  const session = useSessionOrNull();
  const family = useFamilyCache(session?.accountId ?? null);
  const chosen = useCurrentLearner();
  // A learner's session is for one learner: the one chosen, else its only one.
  const learners = family?.learners.filter((entry) => !entry.deletedAt) ?? [];
  const learner =
    learners.find((entry) => entry.id === chosen) ??
    (learners.length === 1 ? learners[0]! : null);
  // A film is help: opening it is recorded, and its time is video time,
  // counted while it plays even without a touch.
  useHelpSurface(!!film, "video", problemId);
  useEffect(() => {
    if (film)
      noteHelp({
        kind: "video",
        source: sourceOf(back),
        ref: templateId,
        problemId,
      });
  }, [!!film, templateId, problemId]);
  useEffect(() => {
    if (!film || !ready || !host.current) return;
    const previous = document.title;
    document.title = `${film.title} · AMP`;
    let attending: (() => void) | null = null;
    let played = false;
    let completed = false;
    // Its playback, once per opening: started, and played to the end.
    const playback = (kind: "video_play" | "video_complete") =>
      noteHelp({ kind, source: sourceOf(back), ref: templateId, problemId });
    const dispose = mountFilmPlayer(host.current, {
      ...film,
      // An overlay over where it was opened: ✕ closes to it, as the
      // browser's Back does.
      close: {
        href: back,
        onClose: () => closeFilm(router, filmReturn(opener, skill)),
      },
      onPlayingChange: (playing) => {
        attending?.();
        attending = playing ? attendWhilePlaying() : null;
        if (playing && !played) {
          played = true;
          playback("video_play");
        }
      },
      onEnded: () => {
        if (completed) return;
        completed = true;
        playback("video_complete");
      },
      // The native bridge has no report route; never offer one there.
      ...(nativeRuntime ? {} : { report: setReporting }),
    });
    return () => {
      attending?.();
      dispose();
      document.title = previous;
    };
  }, [film, ready, back, opener, skill, router, templateId, problemId]);
  return (
    <>
      <main className="film-route" ref={host}>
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
      </main>
      {reporting && film && (
        <FocusDialog
          className="report-dialog"
          title="Report this film"
          // Closing returns to the paused film; it never navigates.
          close={() => setReporting(null)}
        >
          <ReportForm
            label={`What’s wrong at ${filmClock(reporting.seconds)}?`}
            reasons={filmReportReasons}
            allowNote={filmNoteAllowed(session, learner)}
            send={async (report, requestId) =>
              request(
                "/film-flags",
                z.object({ id: z.string(), recorded: z.literal(true) }),
                {
                  token: session?.token ?? null,
                  body: await filmFlagBody(
                    { templateId, version: film.version, problemId },
                    reporting,
                    requestId,
                    report,
                  ),
                },
              )
            }
            thanks="Thank you. Your report was sent."
            done={() => setReporting(null)}
            what="film"
          />
        </FocusDialog>
      )}
    </>
  );
}
