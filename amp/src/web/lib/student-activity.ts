import { requestFetch } from "./request-transport";
import { EngagementClock } from "../../analytics/engagement";
import { screenForPath } from "../../analytics/engagement";
import type { Me } from "../../account/contracts";
import type { AuthSession } from "../auth";
import { currentLearner, useLearnerStore } from "../learner-store";
import { nativeRuntime } from "../native-runtime";
import { meKey, queryClient, sessionOptions } from "./query";
import { isStudentDevice, studentSession } from "./student-device";
import { HelpQueue, onHelp } from "./help-events";
import type { HelpEvent } from "../../schools/help-contracts";
import {
  isPracticeSurface,
  THINKING_MS,
  type ActivitySurface,
} from "../../learning/practice-time";

/** Active time for a learner's own record, credited to whoever the tab is
 * (lib/student-device.ts: one tab is one person):
 *
 * - A student's tab, a child's own sign-in or a device a parent handed over
 *   ("Practice"), sends the child's time to the school's activity route.
 * - An adult's tab sends only the adult's own: their own practice, or a
 *   practice profile of theirs, when that is the learner chosen. It never
 *   sends for a child, whatever is on screen: a parent reading a child's
 *   page, Pathways, a lesson or a film with that child chosen is not the
 *   child. The server holds the same line (`recordLearnerActivity`).
 *
 * Not analytics: it is the learner's record, so it ignores DNT and GPC, and
 * it carries no identifiers beyond the sign-in and the learner. Time counts
 * only while the page is visible and the learner has touched it within the
 * last minute; with a problem on screen, the quiet time before a touch that
 * goes on with the work counts too (learning/practice-time.ts, where
 * practice time is defined). Every stretch is labelled with what was on
 * screen, so a game's or the market's time is never read as practice. */
type Surface = ActivitySurface;
/** What is showing over the route, so its time is its own: help, or a
 * practice problem over a paused game (features/practice-overlay), whose
 * time is practice time. */
type HelpSurface = "practice" | "lesson" | "hint" | "video" | "example";
type Overlay = { surface: HelpSurface; problemId?: string; skillId?: string };
/** Where the time goes now, or null to let it go uncounted. */
type Destination = { url: string; token: string } | null;
type Activity = {
  navigate(path: string): void;
  /** Sends what is counted so far to `to`, the destination it was counted
   * for, before the destination changes. */
  flush(to: Destination): void;
  stop(): void;
};
const idle: Activity = { navigate: () => {}, flush: () => {}, stop() {} };
const SEND_EVERY_MS = 30_000;
/** Help reaches the server this soon after it is opened, not at the next
 * heartbeat: a teacher's live screen shows it as it happens. */
export const HELP_SEND_AFTER_MS = 1_500;
const MAX_DELTAS = 10;
/** The longest stretch one delta names (the server's own bound,
 * `HEARTBEAT_DELTA_MAX_MS`); a longer one, a stretch of thought, goes as
 * several. */
const DELTA_MAX_MS = 90_000;

export function surfaceOf(path: string): Surface {
  if (path === "/") return "practice";
  const screen = screenForPath(path);
  if (screen === "practice") return "practice";
  if (screen === "lesson") return "lesson";
  if (screen === "pathways") return "map";
  return "other";
}

type Watcher = {
  noteProblem(id: string): void;
  overlay(): void;
  attend(): void;
};
const running = new Set<Watcher>();
/** The problem now showing, so time lands on its skill. A no-op when no one's
 * time is counted. */
export function noteActiveProblem(problemId: string) {
  for (const clock of running) clock.noteProblem(problemId);
}
/** Help (or a practice problem) showing over the route, innermost last. */
const overlays: Overlay[] = [];
/** While help shows (a hint, a lesson, a video, a worked explanation), active
 * time counts under its surface, on its problem's skill: the same clock, idle
 * rule and server cap as all active time. Returns the call that ends it. */
export function showHelpSurface(overlay: Overlay): () => void {
  const entry = { ...overlay };
  for (const clock of running) clock.overlay();
  overlays.push(entry);
  return () => {
    const at = overlays.indexOf(entry);
    if (at < 0) return;
    for (const clock of running) clock.overlay();
    overlays.splice(at, 1);
  };
}
/** Playing media holds attention without a touch: a video that plays counts
 * like input, still only while the page is visible and focused. */
export function noteAttention() {
  for (const clock of running) clock.attend();
}

/** A school student's time in class. The clock runs from boot whoever is
 * signed in, and sends only while a student is: a student session often
 * begins without a reload ("Let Aug practice here", a class code typed in the
 * app), and a clock decided once at boot never counted it. */
export function startStudentActivity(): Activity {
  return startActivity(() => {
    const session = studentSession();
    return session
      ? { url: "/api/v1/school/student/activity", token: session.token }
      : null;
  });
}

/** Where an adult's tab sends time: the learner it has chosen (or `pick`
 * picks), when that learner is the adult's own, their adult practice or a
 * practice profile of theirs. A child of the account is never one: a child's
 * time is sent only by a tab that is the child's. A student session's time
 * is the session's, never the account's. */
function chosenLearner(
  pick: (accountId: string) => string | null = currentLearner,
): Destination {
  if (studentSession()) return null;
  const session = queryClient.getQueryData<AuthSession | null>(
    sessionOptions.queryKey,
  );
  if (!session) return null;
  const me = queryClient.getQueryData<Me>(meKey(session.accountId));
  const learnerId = pick(session.accountId);
  if (!me?.signedIn || !learnerId) return null;
  // The adult's own, by id alone; `me.learners` are its children.
  return me.adultPractice?.learner?.id === learnerId ||
    !!me.practiceProfiles?.some((profile) => profile.id === learnerId)
    ? {
        url: `/api/v1/learners/${encodeURIComponent(learnerId)}/activity`,
        token: session.token,
      }
    : null;
}

/** An adult's own time on their account: practice, lessons, help and the
 * map, while their own learner (or a practice profile) is the one chosen.
 * The family's screens, a school's and a record are not practice. Choosing
 * another learner first sends the time so far to the one it was counted
 * for. The native app sends its answers through its own session, which has
 * no activity route yet, so its time is not counted. */
export function startLearnerActivity(): Activity {
  if (isStudentDevice() || nativeRuntime) return idle;
  const activity = startActivity(
    () => chosenLearner(),
    (surface) => surface !== "other",
  );
  const unsubscribe = useLearnerStore.subscribe((state, previous) => {
    const before = chosenLearner((id) => previous.learners[id] ?? null);
    const after = chosenLearner((id) => state.learners[id] ?? null);
    if (before?.url !== after?.url) activity.flush(before);
  });
  return {
    navigate: activity.navigate,
    flush: activity.flush,
    stop() {
      unsubscribe();
      activity.stop();
    },
  };
}

/** One learner's heartbeat to `destination` (exported for its tests). */
export function startActivity(
  destination: () => Destination,
  /** Which surfaces count; every one when absent. */
  counts: (surface: Surface) => boolean = () => true,
): Activity {
  let routeSurface: Surface = surfaceOf(location.pathname);
  let routeProblem: string | undefined;
  /** What is showing: the innermost help, else the route and its problem. */
  const showing = (): {
    surface: Surface;
    problemId?: string;
    skillId?: string;
  } => {
    const top = overlays.at(-1);
    return top
      ? {
          surface: top.surface,
          problemId: top.problemId ?? routeProblem,
          skillId: top.skillId,
        }
      : { surface: routeSurface, problemId: routeProblem };
  };
  let stopped = false;
  type Delta = {
    surface: Surface;
    problemId?: string;
    skillId?: string;
    activeMs: number;
  };
  const queue: Delta[] = [];
  const help = new HelpQueue();
  /** The early send for help, when one is waiting. */
  let helpTimer: ReturnType<typeof setTimeout> | undefined;
  /** Help sends within `HELP_SEND_AFTER_MS` of the first note since the last
   * send, so several opens go in one request. It is the heartbeat itself
   * (`send`): the deltas counted so far ride with it and the server's clock
   * moves with them, so a learner's credit is the same whenever it is sent. */
  function sendHelpSoon() {
    if (helpTimer !== undefined || stopped) return;
    helpTimer = setTimeout(() => {
      helpTimer = undefined;
      void send(false);
    }, HELP_SEND_AFTER_MS);
  }
  const unsubscribe = onHelp((note, at) => {
    help.push(note, at);
    sendHelpSoon();
  });
  const visible = () =>
    document.visibilityState === "visible" && document.hasFocus();
  const clock = new EngagementClock(performance.now(), visible(), THINKING_MS);
  let banked = 0;
  /** Moves the clock's active time into the queue, under what is showing now. */
  function bank() {
    clock.sample(performance.now(), visible());
    const total = Math.floor(clock.activeMs);
    const fresh = total - banked;
    banked = total;
    const { surface, problemId, skillId } = showing();
    // Quiet time with no problem showing (a game, the market, any other
    // screen) is not thought about one: no later touch counts it.
    if (!working()) clock.restartQuiet();
    if (fresh <= 0 || !counts(surface)) return;
    const last = queue[queue.length - 1];
    if (
      last &&
      last.surface === surface &&
      last.problemId === problemId &&
      last.skillId === skillId
    )
      last.activeMs += fresh;
    else
      queue.push({
        surface,
        ...(problemId ? { problemId } : {}),
        ...(skillId && !problemId ? { skillId } : {}),
        activeMs: fresh,
      });
  }
  /** Sends what is counted to the destination it was counted for. A flush
   * (`to` given: another learner is about to be chosen) takes everything
   * counted so far at once, so none of it is sent later to the next one. */
  async function send(leaving: boolean, to?: Destination) {
    bank();
    const flushing = to !== undefined;
    const target = flushing ? to : destination();
    if (!target || (!queue.length && !help.size)) {
      if (!target) {
        queue.length = 0;
        help.clear();
      }
      return;
    }
    // Anything sent now answers the early send that was waiting.
    if (helpTimer !== undefined) {
      clearTimeout(helpTimer);
      helpTimer = undefined;
    }
    const takenAt = performance.now();
    const batches: { deltas: Delta[]; events: HelpEvent[] }[] = [];
    do batches.push({ deltas: takeDeltas(), events: help.take(takenAt) });
    while (flushing && (queue.length || help.size));
    // More help than one request carries goes in the next early send.
    if (!flushing && help.size) sendHelpSoon();
    for (const { deltas, events } of batches)
      try {
        const response = await requestFetch(target.url, {
          method: "POST",
          keepalive: leaving,
          credentials: "same-origin",
          headers: {
            ...(target.token
              ? { Authorization: `Bearer ${target.token}` }
              : {}),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            deltas,
            ...(events.length ? { events } : {}),
          }),
        });
        // Lost time is a wrong record for a teacher and a family: every
        // refusal is said aloud, with the server's reason.
        if (!response.ok)
          console.error(
            "Active time not saved",
            response.status,
            await response
              .json()
              .then((body: { error?: unknown }) => body?.error ?? null)
              .catch((error: unknown) => {
                console.warn("The refusal's reason wasn’t readable", error);
                return null;
              }),
          );
      } catch (error) {
        // Offline: the help waits for the next heartbeat (time already
        // passed can't be claimed again, so its deltas are not kept). A
        // flushed learner's help would go to the next learner, so it goes.
        if (!flushing) help.restore(events, takenAt);
        console.error("Active time not saved", error);
      }
  }
  /** One request's deltas from the front of the queue: at most
   * `MAX_DELTAS`, none over `DELTA_MAX_MS`. */
  function takeDeltas(): Delta[] {
    const taken: Delta[] = [];
    while (queue.length && taken.length < MAX_DELTAS) {
      const next = queue[0]!;
      if (next.activeMs <= DELTA_MAX_MS) taken.push(queue.shift()!);
      else {
        taken.push({ ...next, activeMs: DELTA_MAX_MS });
        next.activeMs -= DELTA_MAX_MS;
      }
    }
    return taken;
  }
  /** A problem is on screen, or its help: quiet time here can be thought. */
  const working = () => {
    const { surface, problemId } = showing();
    return isPracticeSurface(surface) && problemId !== undefined;
  };
  /** A touch. With a problem on screen it goes on with the work, so the
   * quiet time before it was thought (`THINKING_MS`). */
  const interact = () =>
    clock.sample(performance.now(), visible(), true, working());
  const leave = () => void send(true);
  const interactions = [
    "pointerdown",
    "keydown",
    "scroll",
    "touchstart",
  ] as const;
  for (const e of interactions)
    window.addEventListener(e, interact, { passive: true });
  window.addEventListener("focus", interact);
  window.addEventListener("blur", leave);
  window.addEventListener("pagehide", leave);
  document.addEventListener("visibilitychange", leave);
  const timer = setInterval(() => void send(false), SEND_EVERY_MS);
  const watcher: Watcher = {
    noteProblem(id: string) {
      if (id === routeProblem) return;
      bank();
      routeProblem = id;
    },
    overlay: bank,
    attend: interact,
  };
  running.add(watcher);
  return {
    flush(to: Destination) {
      void send(true, to);
      // Another learner is next. The quiet time so far was this one's, who
      // did not go on with it: none of it is the next learner's thought.
      clock.restartQuiet();
    },
    navigate(path: string) {
      const next = surfaceOf(path.split(/[?#]/)[0]);
      if (next === routeSurface) return;
      bank();
      routeSurface = next;
      routeProblem = undefined;
    },
    stop() {
      if (stopped) return;
      stopped = true;
      running.delete(watcher);
      unsubscribe();
      clearInterval(timer);
      if (helpTimer !== undefined) clearTimeout(helpTimer);
      for (const e of interactions) window.removeEventListener(e, interact);
      window.removeEventListener("focus", interact);
      window.removeEventListener("blur", leave);
      window.removeEventListener("pagehide", leave);
      document.removeEventListener("visibilitychange", leave);
      void send(true);
    },
  };
}
