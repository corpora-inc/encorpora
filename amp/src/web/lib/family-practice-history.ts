import { z } from "zod";
import { studentGrantResource } from "../../schools/contracts";
import { accessSession, notifyDeviceSessionChanged } from "../auth";
import { isLearningPath } from "../features/profiles/practice-mode";
import { marketLearner } from "../features/navigation/shell-frame";
import {
  addressedIdentity,
  namesLearnerByPath,
  practiceFocus,
} from "../features/spaces/identity";
import { childFamily } from "../features/spaces/learner-urls";
import {
  deferIdentity,
  deferredIdentity,
} from "../features/school/join/deferred-identity";
import { request } from "./api";
import { AppError } from "./AppError";
import {
  addressedHandOver,
  navigationEndsHandOver,
  settleHandOver,
  type HandOver,
} from "./hand-over";
import { isRetired } from "./session-generation";
import { meOptions, queryClient, sessionOptions } from "./query";
import {
  clearStudentDevice,
  handedStudentDevice,
  rememberStudentSession,
  studentSession,
  type StudentSession,
} from "./student-device";

const marker = z.object({
  learnerId: z.uuid(),
  returnTo: z
    .string()
    .max(8192)
    .regex(/^\/(?!\/)[^\s\\]*$/),
});
export type FamilyPracticeEntry = z.infer<typeof marker>;
declare module "@tanstack/history" {
  interface HistoryState {
    ampFamilyPractice?: FamilyPracticeEntry;
  }
}
const KEY = "ampFamilyPractice";

/** History records who the practice entry is for, never a session credential.
 * Forward must authorize that child again, not fall back to the adult learner. */
export function familyPracticeEntry(
  state: unknown,
): FamilyPracticeEntry | null {
  const parsed = marker.safeParse(
    state && typeof state === "object"
      ? (state as Record<string, unknown>)[KEY]
      : undefined,
  );
  return parsed.success ? parsed.data : null;
}
export function familyPracticeState(entry: FamilyPracticeEntry) {
  return { [KEY]: entry };
}
/** This child's own market: their games, their studio. */
const marketOf = (pathname: string, learnerId: string | undefined) => {
  const named = marketLearner(pathname);
  return !!named && decodeURIComponent(named) === learnerId;
};
/** Lessons, films and filtered practice belong to the same child session.
 * An address that names someone else never does, nor, while the child's
 * practice is still loading, one the grown-up on screen opens instead. */
export function carryFamilyPractice(
  pathname: string,
  next: object | undefined,
  current: unknown,
): object {
  const result = { ...next } as Record<string, unknown>;
  const here = familyPracticeEntry(current);
  const named = namesLearnerByPath(pathname)
    ? addressedIdentity(pathname)?.id
    : undefined;
  const theirs = named ? named === here?.learnerId : !deferredIdentity();
  const own = familyPracticeEntry(next);
  const entry = own ?? (theirs ? here : null);
  if (
    handedStudentDevice() &&
    entry &&
    // A hand-over straight into the child's games says whose it is.
    (isLearningPath(pathname) || marketOf(pathname, own?.learnerId))
  )
    result[KEY] = entry;
  else delete result[KEY];
  return result;
}

/** The visit this tab was last reconciled for. */
let transition:
  | {
      key: string;
      end: () => void;
      promise: Promise<void>;
      turn: HandOver | null;
    }
  | undefined;
/** A control taking the device back (`takeDeviceBack`), its session on the
 * way: the next navigation, wherever to, ends it. */
let taking: AbortController | undefined;
type Visit = { href: string; pathname: string; state: unknown };
const visitKey = ({ href, state }: Visit) => JSON.stringify([href, state]);

/** A navigation to `location`: a hand-over pressed on the screen it leaves
 * is over, unless this is the child's practice, or their games, it was for
 * (lib/hand-over.ts).
 * The first thing a load does, before anything reads whose device it is
 * (the student's guards, an old address, the router's own waits). */
export function leaveHandOver(location: Visit) {
  const again =
    transition?.key === visitKey(location) && !transition.turn?.signal.aborted
      ? transition
      : undefined;
  if (!again) {
    transition?.end();
    taking?.abort();
  }
  const arriving = familyPracticeEntry(location.state)?.learnerId;
  const ended = navigationEndsHandOver(
    location.pathname,
    isLearningPath(location.pathname) || marketOf(location.pathname, arriving)
      ? arriving
      : undefined,
    again?.turn,
  );
  // The same visit loading again shares its switch. Any other starts anew,
  // and so does this one once a hand-over has been and gone since.
  if (ended || !again) transition = undefined;
}

/** Reconcile a committed navigation before any route reads account data.
 * Preloading a link must never change who's using the device. `onView`: a
 * screen is up meanwhile (not a page's first load), so a child handed the
 * device here shows with their practice, never on that screen. `signal`:
 * the load that asks. The router doesn't stop a load it has let go of, only
 * stops listening: one that was waiting before it came here must not hand
 * the device over for a screen nobody is going to. */
export function restoreFamilyPractice(
  location: Visit,
  { onView = false, signal }: { onView?: boolean; signal?: AbortSignal } = {},
): Promise<void> {
  if (signal?.aborted) return Promise.reject(signal.reason as Error);
  leaveHandOver(location);
  const key = visitKey(location);
  // Changing identity remounts the router. Both loads await the same switch;
  // the remount must not start a second grant or cancel its own session read.
  if (transition?.key === key) return transition.promise;
  // This may hand the device over itself: then it is the tab's one.
  const turn = isLearningPath(location.pathname) ? addressedHandOver() : null;
  const controller = new AbortController();
  const promise = Promise.resolve()
    .then(() =>
      reconcile(location, turn?.signal ?? controller.signal, onView, turn),
    )
    .catch((error) => {
      if (transition?.promise === promise) transition = undefined;
      throw error;
    })
    .finally(() => {
      // One whose child still waits to show is settled as they do.
      if (turn && !deferredIdentity()) settleHandOver(turn);
    });
  const end = () => {
    controller.abort();
    turn?.end();
    if (turn) settleHandOver(turn);
  };
  transition = { key, end, promise, turn };
  return promise;
}
/** What the server says when this adult may not hand the device to this
 * child now (no access yet, or not a child of a family of theirs). */
const REFUSED = new Set(["learner_cannot_practice", "learner_not_found"]);

/**
 * A child's practice named by its address alone, in a tab that is an
 * adult's: `/practice/<child>` typed, bookmarked, on a home screen, in an
 * older link, a plain link in the app, or a first run's last step. A
 * child's practice is always the child's own sign-in, so the address is
 * enough to hand the device over, as "Practice" does; the way back is the
 * child's family. Null for anyone else's practice (the adult's own, a
 * practice profile, a learner this account doesn't read: their screens are
 * unchanged).
 */
async function addressedChild(
  pathname: string,
): Promise<FamilyPracticeEntry | null> {
  if (!namesLearnerByPath(pathname) || !pathname.startsWith("/practice/"))
    return null;
  const learnerId = addressedIdentity(pathname)?.id;
  if (!learnerId) return null;
  const session = await queryClient.ensureQueryData(sessionOptions);
  if (!session || session.accountId.startsWith("school:")) return null;
  const me = await queryClient
    .ensureQueryData(meOptions(session))
    .catch((error: unknown) => {
      console.warn(
        "AMP couldn’t read the account for a child’s practice",
        error,
      );
      return null;
    });
  if (!me?.signedIn) return null;
  const family = childFamily(me, learnerId);
  const entry = marker.safeParse({
    learnerId,
    returnTo: `/family/${family}`,
  });
  return family && entry.success ? entry.data : null;
}

/**
 * The parent takes back the device they handed to their child, with no
 * reload: what the way home does on its way (below), for a control that
 * opens one of the parent's own screens itself ("Continue with AMP" at the
 * free problems' end). Returns the parent's sign-in, or null if it ended.
 * `signal`: the navigation it is for; a control's own is ended by the next
 * navigation (`leaveHandOver`). One left before the session answers shows
 * nobody: the tab may be the child's again by then.
 */
export async function takeDeviceBack(signal?: AbortSignal) {
  if (!signal) {
    taking?.abort();
    taking = new AbortController();
    signal = taking.signal;
  }
  clearStudentDevice();
  const parent = await accessSession();
  signal.throwIfAborted();
  notifyDeviceSessionChanged(parent, { handoff: true });
  return parent;
}

/** Whether a practice address names someone other than this child. */
async function namesAnother(pathname: string, student: StudentSession) {
  if (!pathname.startsWith("/practice/")) return false;
  const named = addressedIdentity(pathname)?.id;
  if (!named) return false;
  const me = await queryClient
    .ensureQueryData(meOptions(student))
    .catch((error: unknown) => {
      console.warn("AMP couldn’t read whose practice this is", error);
      return null;
    });
  return !!me?.signedIn && !!me.learners[0] && me.learners[0].id !== named;
}

async function reconcile(
  location: { pathname: string; state: unknown },
  signal: AbortSignal,
  onView: boolean,
  turn: HandOver | null,
): Promise<void> {
  const marked = isLearningPath(location.pathname)
    ? familyPracticeEntry(location.state)
    : null;
  const student = studentSession();
  const handed = handedStudentDevice();
  // Back past the family to a practice that is not this child's (the
  // grown-up's own): theirs, on their own sign-in, as any screen of theirs
  // is. An answer there never goes to the child.
  if (
    !marked &&
    handed &&
    student &&
    (await namesAnother(location.pathname, student))
  ) {
    signal.throwIfAborted();
    await takeDeviceBack(signal);
    return reconcile(location, signal, onView, turn);
  }
  // No hand-over recorded and nobody's sign-in in this tab but the adult's:
  // the address may still name a child of theirs.
  const named =
    !marked && !student ? await addressedChild(location.pathname) : null;
  signal.throwIfAborted();
  const wanted = marked ?? named;
  if (wanted && student) {
    const me = await queryClient.ensureQueryData(meOptions(student));
    signal.throwIfAborted();
    if (handed && me.signedIn && me.learners[0]?.id === wanted.learnerId)
      return;
    if (!handed)
      throw new AppError(
        "permission",
        "This practice belongs to a different learner.",
        false,
      );
  }
  // The handed child's own market (the hub, the studio, the arcade) is
  // theirs, as their practice is: the device stays handed, and the menu and
  // its Sign out stay the child's (founder, 2026-12-18).
  const market = handed && student ? marketLearner(location.pathname) : null;
  let ownMarket = false;
  if (market && student) {
    const me = await queryClient.ensureQueryData(meOptions(student));
    signal.throwIfAborted();
    ownMarket =
      me.signedIn && me.learners[0]?.id === decodeURIComponent(market);
  }
  // A parent landing on their own screen ends the device handoff. A school's
  // independent student session does not gain the parent's cookie this way.
  const leaving =
    handed && !ownMarket && (!isLearningPath(location.pathname) || !!wanted);
  const interruptedReturn =
    !student &&
    queryClient
      .getQueryData(sessionOptions.queryKey)
      ?.accountId.startsWith("school:");
  if (!wanted && !leaving && !interruptedReturn) return;
  if (leaving) clearStudentDevice();
  signal.throwIfAborted();
  const parent = await accessSession();
  signal.throwIfAborted();
  // The parent takes back the device they handed over (or a return that was
  // interrupted finishes): a family handoff. A tab that was the adult's all
  // along (an address alone) has nothing to take back.
  if (marked || leaving || interruptedReturn)
    notifyDeviceSessionChanged(parent, { handoff: true });
  if (!wanted) return;
  if (!parent || parent.accountId.startsWith("school:"))
    throw new AppError(
      "authentication",
      "Sign in to open this child's practice.",
      true,
    );
  const grant = await request(
    `/family/learners/${wanted.learnerId}/practice-here`,
    studentGrantResource,
    { token: parent.token, body: {}, signal },
  ).catch((failure: unknown) => {
    // An address this adult may not hand over (the child has no access
    // yet): the screen opens on the adult's sign-in and says so, as it
    // always did. Never a dead end.
    if (
      named &&
      failure instanceof AppError &&
      failure.code &&
      REFUSED.has(failure.code)
    ) {
      console.warn("This child’s practice wasn’t handed over", failure.code);
      return null;
    }
    throw failure;
  });
  if (!grant) return;
  // Still the navigation on its way, and still that parent's tab: asked
  // before anything of the child's is let go or installed.
  const check = () => {
    signal.throwIfAborted();
    if (isRetired(parent.token))
      throw new DOMException("The parent's sign-in changed", "AbortError");
  };
  check();
  const session = { accountId: grant.accountId, token: grant.token };
  // An address with no skill, type or area in it is the child's Practice
  // button: mixed practice. (Back and Forward are the visit they return to.)
  if (named && !Object.keys(practiceFocus(location.pathname)).length) {
    const { startMixed } = await import("../features/practice/start-mixed");
    await startMixed(
      {
        identity: session.accountId,
        learnerId: named.learnerId,
        token: session.token,
      },
      check,
    );
    check();
  }
  rememberStudentSession(session, grant.mode, true, wanted.returnTo);
  // As the button does (join/api.ts): the child shows with practice, whose
  // loaders read who is waiting. Other learning screens' loaders read the
  // session itself, so there the child is shown first.
  if (onView && turn && location.pathname.startsWith("/practice/"))
    deferIdentity(session, turn, () => settleHandOver(turn));
  else notifyDeviceSessionChanged(session, { handoff: true });
  await queryClient.ensureQueryData(meOptions(session));
  signal.throwIfAborted();
}
