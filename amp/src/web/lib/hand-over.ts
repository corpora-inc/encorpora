import { startingPractice } from "./practice-starting";
import { currentSessionToken } from "./session-generation";

/**
 * This tab's one hand-over: a grown-up giving the device to a child
 * ("Practice"), from the press until practice is on screen
 * (docs/architecture/spaces.md, "One tab, one person").
 *
 * It takes several answers from the server, and the parent may do something
 * else meanwhile. While one is on its way no other begins: the first child
 * pressed is the one who practices. It may change this device only for the
 * session that began it and on the screen it began on, so every
 * step that does asks `check` first, after its last wait. One that is over
 * stops there, quietly: nothing cleared, nobody signed in, no navigation.
 *
 * Small on purpose: the app's entry carries it (the router, sign-out).
 */
export class HandOver {
  private readonly ended = new AbortController();
  /** The adult's session it was begun by (lib/session-generation.ts). */
  private readonly by = currentSessionToken();
  private readonly from = window.location.pathname;
  /** The device is the child's from here: practice is on its way in. */
  committed = false;
  /** Whose practice, where the navigation to it says so. */
  learnerId: string | undefined;

  get signal() {
    return this.ended.signal;
  }
  /** The parent went elsewhere, or signed out. */
  end() {
    this.ended.abort();
  }
  /** Whether `pathname` is another screen than the one it began on. */
  leftFor(pathname: string) {
    return pathname !== this.from;
  }
  over() {
    if (
      !this.committed &&
      (currentSessionToken() !== this.by ||
        this.leftFor(window.location.pathname))
    )
      this.end();
    return this.signal.aborted;
  }
  check = () => {
    if (this.over()) this.signal.throwIfAborted();
  };
  /** The last word: right before the child's session is installed. */
  commit(learnerId?: string) {
    this.check();
    this.committed = true;
    this.learnerId = learnerId;
  }
}
let latest: HandOver | null = null;

/**
 * Runs a hand-over from its press. False: it was over before it finished
 * (or never began), and changed nothing. A failure of one still wanted is
 * thrown. While one is on its way another press begins nothing, and the
 * screens disable their other ways to start one (`usePracticeStarting`).
 */
export async function handingOver(
  work: (turn: HandOver) => Promise<void>,
): Promise<boolean> {
  if (latest && !latest.over()) return false;
  const turn = new HandOver();
  latest = turn;
  try {
    await startingPractice(() => work(turn));
    return !turn.signal.aborted;
  } catch (error) {
    if (turn.over()) return false;
    throw error;
  } finally {
    if (latest === turn) latest = null;
  }
}

/** The parent did something else (signed out, went to another screen): the
 * hand-over on its way is over. True: its practice was already opening. */
export function endHandOver() {
  const opening = !!latest?.committed;
  latest?.end();
  latest = null;
  return opening;
}

/**
 * A navigation in this tab to `pathname`: the hand-over on its way is over,
 * unless this is the same screen it began on, or its own arrival, which
 * names its child in history (`learnerId`), or the very load that is handing
 * the device over (`mine`, `addressedHandOver`). Whether it ended one.
 */
export function navigationEndsHandOver(
  pathname: string,
  learnerId?: string,
  mine?: HandOver | null,
) {
  if (!latest || latest === mine) return false;
  const ends = latest.committed
    ? latest.learnerId !== learnerId
    : latest.leftFor(pathname);
  if (ends) endHandOver();
  return ends;
}

/**
 * A hand-over the address itself asks for (lib/family-practice-history.ts):
 * the tab is already on its way to that child's practice, so it is past the
 * point where another press on the screen it is leaving counts. Null while
 * the hand-over on its way is this one arriving.
 */
export function addressedHandOver(): HandOver | null {
  if (latest) return null;
  latest = new HandOver();
  latest.committed = true;
  return latest;
}
/** That one is finished with, however it went. */
export function settleHandOver(turn: HandOver) {
  if (latest === turn) latest = null;
}
