import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { z } from "zod";
import type { LessonFilm } from "../../../content/lesson-film-schema";
import { filmClock, mountFilmPlayer } from "../../../../film/player";
import { FocusDialog } from "../../FocusDialog";
import { ReportForm } from "../../ReportForm";
import { request } from "../../lib/api";
import { useSessionOrNull } from "../../lib/session";
import { useFamilyCache } from "../../lib/family-cache";
import { useCurrentLearner } from "../../learner-store";
import { nativeRuntime } from "../../native-runtime";
import type { HelpSource } from "../../../schools/help-contracts";
import { recordFilm } from "../../../library/collect";
import { followFilm } from "../../../library/watched";
import { noteHelp } from "../../lib/help-events";
import { attendWhilePlaying, useHelpSurface } from "../../lib/use-help";
import {
  filmFlagBody,
  filmNoteAllowed,
  filmReportReasons,
  type FilmMoment,
} from "./film-flag";
import { filmDocumentTitle } from "./lesson-film";
import "./film-route.css";

/** A lesson film over the screen it was opened from: the player, its help
 * record and active time, the page title while it shows, and "Report this
 * film". The film's own address (FilmScreen) and a problem over a paused
 * game (features/practice-overlay), which plays it in place, share it.
 *
 * `children` show in its place until the player mounts (a wait, or why it
 * is unavailable). */
export function LessonFilmPlayer({
  templateId,
  problemId,
  film,
  ready = true,
  source,
  close,
  children,
}: {
  templateId: string;
  problemId?: string;
  /** Its manifest, once known. */
  film: LessonFilm | undefined;
  /** False while its way out is still being worked out: the player mounts
   * once, never again for the same film. */
  ready?: boolean;
  /** Where help was opened from. */
  source: HelpSource;
  /** ✕: closes it to where it was opened. */
  close: { href: string; onClose: () => void };
  children?: ReactNode;
}) {
  const host = useRef<HTMLElement>(null);
  const onClose = useRef(close.onClose);
  onClose.current = close.onClose;
  // "Report this film": the moment the flag was pressed, while its sheet is
  // open over the paused film.
  const [reporting, setReporting] = useState<FilmMoment | null>(null);
  const session = useSessionOrNull();
  const signedIn = useRef(!!session);
  signedIn.current = !!session;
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
    if (film) noteHelp({ kind: "video", source, ref: templateId, problemId });
  }, [!!film, templateId, problemId]);
  // Before the film paints, so the title never lags a frame behind it.
  const filmTitle = film?.title;
  useLayoutEffect(() => {
    if (!filmTitle) return;
    const previous = document.title;
    document.title = filmDocumentTitle(filmTitle);
    return () => {
      document.title = previous;
    };
  }, [filmTitle]);
  useEffect(() => {
    if (!film || !ready || !host.current) return;
    let attending: (() => void) | null = null;
    let played = false;
    let completed = false;
    // Its playback, once per opening: started, and played to the end.
    const playback = (kind: "video_play" | "video_complete") =>
      noteHelp({ kind, source, ref: templateId, problemId });
    // With nobody signed in there is no learner's record for it to go to:
    // the film counts as one on a library page does.
    const audio = document.createElement("audio");
    const watching = followFilm(audio, (what) => {
      if (!signedIn.current && !nativeRuntime) recordFilm(film.id, "app", what);
    });
    const dispose = mountFilmPlayer(host.current, {
      ...film,
      audio,
      close: { href: close.href, onClose: () => onClose.current() },
      onPlayingChange: (playing) => {
        attending?.();
        attending = playing ? attendWhilePlaying() : null;
        if (playing) watching.playing();
        if (playing && !played) {
          played = true;
          playback("video_play");
        }
      },
      onEnded: () => {
        watching.ended();
        if (completed) return;
        completed = true;
        playback("video_complete");
      },
      // The native bridge has no report route; never offer one there.
      ...(nativeRuntime ? {} : { report: setReporting }),
    });
    return () => {
      attending?.();
      watching.closed();
      dispose();
    };
  }, [film, ready, close.href, source, templateId, problemId]);
  return (
    <>
      <main className="film-route" ref={host}>
        {children}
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
