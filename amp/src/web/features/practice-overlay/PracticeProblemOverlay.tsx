import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import type { Lesson } from "../../../content/lessons";
import type { Outcome } from "../../../server/repository";
import type { Step } from "../../../math/scene/timeline";
import { requestMessage } from "../../feedback";
import { learningCatalogOptions } from "../../learning-transport";
import { useFamilyCache } from "../../lib/family-cache";
import type { HintedProblem } from "../../lib/problem-hints";
import { useSessionOrNull } from "../../lib/session";
import { LayerToolsProvider } from "../../lib/shell-tools";
import { showHelpSurface } from "../../lib/student-activity";
import { watchVisualFrame } from "../../lib/visual-frame";
import bar from "../../ui/AppBar.module.css";
import { Button } from "../../ui/Button";
import layer from "../../ui/LayerControls.module.css";
import { Loading } from "../../ui/Loading";
import { scrimRef } from "../../ui/scrim";
import { LessonFilmPlayer } from "../films/LessonFilmPlayer";
import { lessonFilmOptions } from "../films/lesson-film";
import { loadDress, useLook } from "../practice/look";
import { openProblem, rememberOpenProblem } from "../practice/open-problem";
import {
  PracticeProblem,
  type ProblemCatalog,
} from "../practice/PracticeProblem";
import { practiceSettingsOptions } from "../practice/practice-settings";
import {
  allowanceEnded,
  attemptFor,
  frontierMoved,
  HttpError,
  learningApi,
  requestGameProblem,
  sendAttempt,
  sendSkip,
  type Attempt,
  type ProblemBatch,
} from "../practice/problem-requests";
import { preloadPracticePoints } from "../practice/RewardsSeam";
import type {
  PracticeOverlayContext,
  PracticeOverlayOutcome,
  PracticeProblemOverlayProps,
} from "./types";
import styles from "./PracticeProblemOverlay.module.css";

type Shown = { problem: HintedProblem; lesson: Lesson | null };
type Phase = "loading" | "unavailable" | Shown;
type Reply =
  | (ProblemBatch & { game: PracticeOverlayContext })
  | {
      unavailable: string;
    };

/** One ask per game session in flight: a remount while it is on its way
 * (development's double effects) waits for the same problem rather than
 * asking for a second. */
const asking = new Map<string, Promise<Reply>>();

/** What an answer, or none, says to the game. */
const ended = (outcome: Outcome | null): PracticeOverlayOutcome =>
  !outcome || outcome.skipped
    ? "declined"
    : outcome.correct
      ? "correct"
      : "incorrect";

const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

/**
 * Practice's next problem over a paused game (index.tsx). The problem is the
 * one practice would give now, asked for with the game's context
 * (`POST …/rewards/game-problem`), and drawn by practice's own surface
 * (practice/PracticeProblem): the same workspace, hint, lesson, film, AI
 * help, calculator, report, celebration and answer, every request the
 * same, the answer recorded as practice's with the game named on it. After
 * it, one way back to the game; never a next problem.
 *
 * An AMP overlay: one ✕, Escape, focus held inside and given back, the page
 * behind inert, full screen on a phone and a wide sheet from 768 px.
 */
export function PracticeProblemOverlay({
  learnerId,
  context,
  onDone,
}: PracticeProblemOverlayProps) {
  const session = useSessionOrNull();
  const token = useRef(session?.token ?? null);
  token.current = session?.token ?? null;
  const api = useMemo(() => learningApi(() => token.current), []);
  const scope = session
    ? { identity: session.accountId, learnerId, token: session.token }
    : null;
  const look = useLook(scope ?? { identity: "", learnerId }, !!scope);
  const settings = useQuery({
    ...practiceSettingsOptions(scope ?? { identity: "", learnerId }),
    enabled: !!scope,
  });
  const catalog = useQuery(learningCatalogOptions);
  const family = useFamilyCache(session?.accountId ?? null);
  const learner = family?.learners.find((entry) => entry.id === learnerId) ?? {
    id: learnerId,
  };

  const [phase, setPhase] = useState<Phase>("loading");
  const [response, setResponse] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [hint, setHint] = useState("");
  const [hintCue, setHintCue] = useState<{
    problemId: string;
    steps: Step[];
  } | null>(null);
  const [pending, setPending] = useState<Attempt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** The lesson film playing in place, by its problem type. */
  const [film, setFilm] = useState<string | null>(null);
  const [dressed, setDressed] = useState(false);
  const [tools, setTools] = useState<HTMLElement | null>(null);

  const root = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const live = useRef(true);
  const done = useRef(false);
  const report = useRef(onDone);
  report.current = onDone;
  /** Said once: the first way out wins. */
  const finish = (result: PracticeOverlayOutcome) => {
    if (done.current) return;
    done.current = true;
    report.current(result);
  };
  const shown = typeof phase === "object" ? phase : null;
  const problemId = shown?.problem.id;
  /** An answer or a skip on its way: closing waits for what it records. */
  const sending = useRef(false);
  const leaving = useRef(false);
  /** ✕ and Escape: what happened, or nothing (`declined`). */
  const close = () => {
    if (sending.current) leaving.current = true;
    else finish(phase === "unavailable" ? "unavailable" : ended(outcome));
  };
  /** Sends an answer or a skip; if the overlay was closed meanwhile, says
   * what was recorded. */
  async function send(run: () => Promise<Outcome | null>) {
    sending.current = true;
    let result: Outcome | null = null;
    try {
      result = await run();
    } finally {
      sending.current = false;
      if (leaving.current) finish(ended(result));
    }
  }
  const closeRef = useRef(close);
  closeRef.current = close;
  const filmOpen = useRef(false);
  filmOpen.current = !!film;

  // The problem: the open one again (this tab's, as practice keeps it),
  // else practice's next.
  useEffect(() => {
    live.current = true;
    if (!session) {
      console.error("A game asked for a problem with no one signed in.");
      setPhase("unavailable");
      return;
    }
    const key = `${learnerId}\u0000${context.sessionId}`;
    let ask = asking.get(key);
    if (!ask) {
      ask = requestGameProblem(
        api,
        learnerId,
        { context, resumeProblemId: openProblem(learnerId) },
        () => live.current,
      );
      asking.set(key, ask);
      const forget = () => asking.delete(key);
      ask.then(forget, forget);
    }
    // Rewards are on wherever a problem is offered: the badge's code comes
    // with the problem, so it is in the bar from the problem's first frame.
    const badge = preloadPracticePoints().catch((failure: unknown) =>
      console.warn("The points badge didn't load", failure),
    );
    void Promise.all([ask, badge]).then(
      ([reply]) => {
        if (!live.current) return;
        if ("unavailable" in reply) {
          console.info(`No problem for the game: ${reply.unavailable}`);
          setPhase("unavailable");
          return;
        }
        const problem = reply.problems[0];
        if (!problem) {
          console.error("The game's problem came back empty.", reply);
          setPhase("unavailable");
          return;
        }
        rememberOpenProblem(learnerId, problem.id);
        setPhase({ problem, lesson: reply.lesson });
      },
      (failure: unknown) => {
        console.error("A problem for the game could not load", failure);
        if (live.current) setPhase("unavailable");
      },
    );
    return () => {
      live.current = false;
    };
  }, []);

  // Colorful's dress is on before the problem's first frame.
  useEffect(() => {
    if (look.look !== "bold") return;
    let gone = false;
    loadDress().then(
      () => !gone && setDressed(true),
      (failure: unknown) => {
        console.warn("Colorful's dress didn’t load", failure);
        if (!gone) setDressed(true);
      },
    );
    return () => {
      gone = true;
    };
  }, [look.look]);
  const lookKnown =
    !scope || (!settings.isPending && (look.look !== "bold" || dressed));
  const ready = !!shown && lookKnown && !catalog.isPending;
  const state = ready ? "problem" : phase === "unavailable" ? phase : "loading";

  // Its time is practice time, on its problem's skill, while it is open.
  useEffect(
    () => showHelpSurface({ surface: "practice", problemId }),
    [problemId],
  );

  // The page behind is inert and still; focus starts in the sheet and goes
  // back where it was.
  useLayoutEffect(() => {
    const element = root.current!;
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const stilled: Element[] = [];
    for (const child of Array.from(document.body.children))
      if (
        child !== element &&
        !(child instanceof HTMLScriptElement) &&
        !child.hasAttribute("inert")
      ) {
        child.setAttribute("inert", "");
        stilled.push(child);
      }
    const html = document.documentElement;
    const held = !html.classList.contains("practice-open");
    if (held) html.classList.add("practice-open");
    const stop = watchVisualFrame((height, top) => {
      element.style.setProperty("--practice-height", `${height}px`);
      element.style.setProperty("--practice-top", `${top}px`);
    });
    sheet.current?.focus({ preventScroll: true });
    return () => {
      stop();
      if (held) html.classList.remove("practice-open");
      for (const child of stilled) child.removeAttribute("inert");
      if (opener?.isConnected && opener !== document.body)
        opener.focus({ preventScroll: true });
    };
  }, []);

  // Escape: after everything inside has had it (a menu, the calculator, a
  // tip each take their own), a hint or lesson closes itself, the film
  // closes to the problem, and otherwise the overlay closes.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (event.isComposing) return;
      if (sheet.current?.querySelector("dialog[open]")) return;
      event.preventDefault();
      if (filmOpen.current) setFilm(null);
      else closeRef.current();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  // No problem to give: its one way back takes focus.
  useEffect(() => {
    if (state === "unavailable")
      root.current
        ?.querySelector<HTMLElement>("[data-overlay-unavailable] button")
        ?.focus({ preventScroll: true });
  }, [state]);

  // The film over the problem: focus goes back where it was when it closes.
  useLayoutEffect(() => {
    if (!film) return;
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    sheet.current?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected && opener !== document.body)
        opener.focus({ preventScroll: true });
      else sheet.current?.focus({ preventScroll: true });
    };
  }, [film]);
  const filmData = useQuery({
    ...lessonFilmOptions(film ?? ""),
    enabled: !!film,
  });

  /** Focus held inside: Tab past either end comes round to the other. */
  const wrap = (to: "first" | "last") => {
    const within = Array.from(
      sheet.current?.querySelectorAll<HTMLElement>(TABBABLE) ?? [],
    ).filter(
      (element) =>
        element.tabIndex >= 0 &&
        !element.closest("[inert]") &&
        element.getClientRects().length > 0,
    );
    (to === "first" ? within[0] : within.at(-1))?.focus();
  };

  async function action(run: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await run();
    } catch (failure) {
      console.error("A practice problem over a game failed", failure);
      if (live.current)
        setError(
          failure instanceof HttpError
            ? requestMessage(failure.message, "Your request")
            : "Your request failed. Check your connection and try again.",
        );
    } finally {
      if (live.current) setBusy(false);
    }
  }
  /** The answer, as practice sends it, with the game named on it. */
  async function submit(): Promise<Outcome | null> {
    if (!shown || !session) return null;
    const { problem } = shown;
    // A retry sends the same answer, under the same request id.
    const attempt =
      pending ??
      attemptFor(problem, { response, hint, look: look.shown, context });
    setPending(attempt);
    try {
      const result = await sendAttempt(api, learnerId, problem.id, attempt);
      if (!live.current) return result;
      setOutcome(result);
      setPending(null);
      frontierMoved(session, learnerId);
      return result;
    } catch (failure) {
      if (!live.current) return null;
      if (
        failure instanceof HttpError &&
        failure.status >= 400 &&
        failure.status < 500
      )
        setPending(null);
      if (allowanceEnded(failure)) {
        console.info("The free problems ended under a game's problem.");
        setPhase("unavailable");
        return null;
      }
      throw failure;
    }
  }
  /** Practice's Skip: no answer recorded and nothing paid; the worked
   * answer shows, and the problem is no longer open. */
  async function skip(): Promise<Outcome | null> {
    if (!shown || !session) return null;
    try {
      const result = await sendSkip(api, learnerId, shown.problem.id);
      if (!live.current) return result;
      setOutcome(result);
      frontierMoved(session, learnerId);
      return result;
    } catch (failure) {
      if (live.current && allowanceEnded(failure)) {
        console.info("The free problems ended under a game's problem.");
        setPhase("unavailable");
        return null;
      }
      throw failure;
    }
  }

  return createPortal(
    <div
      ref={root}
      className={styles.root}
      data-practice-overlay={state}
      data-game={context.gameId}
    >
      <div className={styles.scrim} data-scrim="" ref={scrimRef} />
      <span
        className={styles.guard}
        tabIndex={0}
        aria-hidden="true"
        data-focus-guard="start"
        onFocus={() => wrap("last")}
      />
      <div
        ref={sheet}
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-label="Practice problem"
        tabIndex={-1}
      >
        <header
          className={`${bar.bar} ${styles.bar}`}
          inert={film ? true : undefined}
        >
          {/* Practice's topic, grade, calculator and points come here,
              as they go to the app bar on the practice screen. */}
          <div className={bar.tools} ref={setTools} data-shell-tools="" />
          <div className={bar.action}>
            <button
              type="button"
              className={layer.close}
              aria-label="Close"
              data-overlay-close=""
              onClick={close}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        </header>
        <div className={styles.body} inert={film ? true : undefined}>
          {ready && shown ? (
            <LayerToolsProvider value={tools}>
              <div className="shell app-shell practice-shell immersive">
                <PracticeProblem
                  learner={learner}
                  student={session?.accountId.startsWith("school:") === true}
                  accountId={session?.accountId ?? null}
                  catalog={(catalog.data as ProblemCatalog | undefined) ?? null}
                  lesson={shown.lesson}
                  problem={shown.problem}
                  api={api}
                  action={(run) => void action(run)}
                  navigation={<></>}
                  toolbarInFrame
                  rewards="picture"
                  exit={close}
                  exitHref=""
                  error={error}
                  clearError={() => setError("")}
                  response={response}
                  setResponse={setResponse}
                  outcome={outcome}
                  hint={hint}
                  hintCue={hintCue}
                  showHint={(next) => {
                    setHint(next.hint);
                    setHintCue(next.cue);
                  }}
                  busy={busy}
                  pending={!!pending}
                  submit={() => void action(() => send(submit))}
                  skip={() => void action(() => send(skip))}
                  next={() => finish(ended(outcome))}
                  nextLabel="Back to the game"
                  playFilm={setFilm}
                />
              </div>
            </LayerToolsProvider>
          ) : state === "unavailable" ? (
            <div className={styles.note} data-overlay-unavailable="">
              <p>There’s no problem to work on right now.</p>
              <Button variant="primary" onClick={() => finish("unavailable")}>
                Back to the game
              </Button>
            </div>
          ) : (
            <div className={styles.wait}>
              <Loading />
            </div>
          )}
        </div>
        {film && (
          <LessonFilmPlayer
            templateId={film}
            problemId={problemId}
            film={filmData.data?.lesson.film}
            source="practice"
            close={{
              href: location.pathname,
              onClose: () => setFilm(null),
            }}
          >
            {filmData.isPending || filmData.data?.lesson.film ? (
              <Loading>Opening lesson film…</Loading>
            ) : (
              <div className="film-unavailable">
                <h2>Film unavailable</h2>
                <p>
                  {filmData.isError
                    ? "The lesson could not load. Check your connection and retry."
                    : "You can read this problem type’s written lesson."}
                </p>
                <button onClick={() => setFilm(null)}>Close</button>
              </div>
            )}
          </LessonFilmPlayer>
        )}
      </div>
      <span
        className={styles.guard}
        tabIndex={0}
        aria-hidden="true"
        data-focus-guard="end"
        onFocus={() => wrap("first")}
      />
    </div>,
    document.body,
  );
}
