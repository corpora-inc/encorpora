import type { EndReason, Json, Save } from "../../../arcade-kit/contract";
import type { HostServices } from "../../../arcade-kit/host";
import type { RewardsOn, SessionReply } from "../market/api";
import type { PracticeOverlayOutcome } from "../practice-overlay";
import type { GameCalls } from "./api";

/**
 * AMP's side of a game's session (the kit's `HostServices`, docs/rewards.md
 * "Games"): every spend, award, save and problem goes to AMP's server,
 * which prices, pays and records it from the game's manifest. The page
 * asks the child (a spend's yes, a problem) and passes the server's answer
 * back. A game never reaches the server itself: its frame has no network.
 */
export type GameHost = {
  readonly calls: GameCalls;
  /** Display points for seconds, as the market shows them. */
  readonly points: (seconds: number) => number;
  /** Shows practice's problem over the paused game, for the visit the
   * server opened it in; the outcome. */
  readonly askProblem: (sessionId: string) => Promise<PracticeOverlayOutcome>;
  /** Asks the child, over the paused game, whether to spend on `sku`. */
  readonly confirmSpend: (sku: string) => Promise<boolean>;
  /** The bank changed: what every screen of the market reads. */
  readonly onBank: () => void;
  /** The server's view of the session, as a check-in answers it. */
  readonly onView: (view: SessionReply) => void;
  /** The page has asked the server to stop the meter for a problem and
   * waits for its view (`true`), or has it (`false`): the bar's count
   * holds still meanwhile. */
  readonly holdMeter: (held: boolean) => void;
  /** A problem is asked for (`true`), from the game's ask until the server
   * has closed it (`false`): the page says away all that time, since a
   * "here" from this page ends the server's hold. */
  readonly onProblem: (open: boolean) => void;
  readonly onEnded: (reason: EndReason) => void;
};

/**
 * Shows practice's problem once its code is here (`load`). Code that cannot
 * load is no problem to show: the game is told `unavailable` at once, never
 * left paused under nothing.
 */
export async function showWhenLoaded(
  load: () => Promise<unknown>,
  show: () => Promise<PracticeOverlayOutcome>,
): Promise<PracticeOverlayOutcome> {
  try {
    await load();
  } catch (error) {
    console.error("The practice problem's code did not load", error);
    return "unavailable";
  }
  return show();
}

/**
 * Whether the page tells the meter the learner is here, in the game: it is
 * playing, not paused by the bar, not asking about a spend, not waiting on
 * "Still playing?" after no one touched it, and no practice problem is asked
 * for or open over it. A problem's time is practice's, never the game's (a
 * lesson's film, a hard problem): the page says away, and the server keeps
 * the visit while it checks in. A "here" while a problem is open would end
 * the server's hold (docs/rewards.md, "Problems inside a game"). The
 * market's hook adds that the page is on screen.
 */
export const hereInGame = (page: {
  phase: "loading" | "playing" | "failed";
  held: boolean;
  asking: boolean;
  problem: boolean;
  idle?: boolean;
}) =>
  page.phase === "playing" &&
  !page.held &&
  !page.asking &&
  !page.problem &&
  !page.idle;

/**
 * What the game must be told when the visit is no longer open under it:
 * `time-up` when time ran out (the bank or the day's limit, after the
 * round's grace: the kit's `timeUp`), `closed` for every other end (saved
 * on another device, away too long, an adult's change, rewards turned off:
 * paused and silenced), or nothing while the visit is open or not read yet.
 */
export function visitStop(view: {
  read: boolean;
  on: RewardsOn | null;
  open: unknown;
}): "time-up" | "closed" | null {
  if (!view.read) return null;
  if (!view.on) return "closed";
  if (view.open) return null;
  return view.on.ended === "bank" || view.on.ended === "daily-limit"
    ? "time-up"
    : "closed";
}

/** A save from the server, as the kit's `Save`. */
const asSave = (
  save: { data: unknown; revision: number } | null,
): Save | null =>
  save ? { data: save.data as Json, revision: save.revision } : null;

/**
 * How often a game's calls may reach AMP's server. The kit lets a game send
 * 120 messages a second; the server allows a learner's sign-in 600 requests
 * a minute, shared with practice's answers and the market's check-ins. A
 * game that saves every frame, or claims an award in a loop, must never
 * use that up, so the page holds it to a small share:
 *
 * - Saves: at most one store every `SAVE_EVERY_MS`. Only the newest waits;
 *   an older one waiting is replaced, and its caller hears the newer one's
 *   answer. The page sends the waiting save at once when it hides, pauses
 *   or closes (`flushSave`), so a save is never lost to a normal close.
 *   Loads at once share one request, and a load within `SAVE_EVERY_MS` of
 *   the last answer about the save is answered from it.
 * - Awards: `AWARD_BURST` at once, then one more every `AWARD_EVERY_MS`.
 *   Past that the game is told `unavailable`, the kit's own word, and
 *   nothing reaches the server.
 * - Spends need the child's yes each time, and the kit asks one at a time,
 *   so they come at the child's pace and need no limit here.
 */
export const SAVE_EVERY_MS = 5_000;
export const AWARD_BURST = 4;
export const AWARD_EVERY_MS = 5_000;

type StoreAnswer = { ok: true; revision: number } | { ok: false; save: Save };
type Waiter = {
  resolve: (answer: StoreAnswer) => void;
  reject: (error: unknown) => void;
};
type StoreInput = { data: Json; base: number };

/** A game's saves, coalesced (above). */
function saveQueue(calls: GameCalls) {
  let waiting: (StoreInput & { waiters: Waiter[] }) | null = null;
  /** The store on its way, and the base it was made over. */
  let sending: { base: number } | null = null;
  let sentAt = Number.NEGATIVE_INFINITY;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** The save as the server last said it, and when. */
  let known: { save: Save | null; at: number } | null = null;
  let loading: Promise<Save | null> | null = null;

  const send = (leaving: boolean) => {
    if (!waiting) return;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    const { waiters, ...input } = waiting;
    waiting = null;
    sentAt = Date.now();
    const mine = { base: input.base };
    sending = mine;
    void (leaving ? calls.storeSaveAtLeave(input) : calls.storeSave(input))
      .then((result) => {
        if (result.ok) {
          known = {
            save: { data: input.data, revision: result.revision },
            at: Date.now(),
          };
          // A newer save made over the same revision while this one was on
          // its way is the game's own later state: it goes on over the
          // revision this one got.
          if (waiting && waiting.base === mine.base)
            waiting.base = result.revision;
          for (const waiter of waiters)
            waiter.resolve({ ok: true, revision: result.revision });
        } else if (result.code === "stale") {
          const save = asSave(result.save)!;
          known = { save, at: Date.now() };
          for (const waiter of waiters) waiter.resolve({ ok: false, save });
        }
        // The kit refuses an oversize save before it asks; the server's
        // own bound agreeing is no news.
        else throw new Error("The server refused a save as too large");
      })
      .catch((error: unknown) => {
        console.error("A game's save did not reach the server", error);
        for (const waiter of waiters) waiter.reject(error);
      })
      .finally(() => {
        if (sending === mine) sending = null;
        schedule();
      });
  };
  const schedule = () => {
    if (!waiting || sending || timer !== null) return;
    const wait = sentAt + SAVE_EVERY_MS - Date.now();
    if (wait <= 0) send(false);
    else
      timer = setTimeout(() => {
        timer = null;
        send(false);
      }, wait);
  };
  return {
    store(input: StoreInput): Promise<StoreAnswer> {
      return new Promise<StoreAnswer>((resolve, reject) => {
        waiting = {
          ...input,
          waiters: [...(waiting?.waiters ?? []), { resolve, reject }],
        };
        schedule();
      });
    },
    async load(): Promise<Save | null> {
      if (known && Date.now() - known.at < SAVE_EVERY_MS) return known.save;
      loading ??= calls
        .loadSave()
        .then(({ save }) => {
          const loaded = asSave(save);
          known = { save: loaded, at: Date.now() };
          return loaded;
        })
        .finally(() => {
          loading = null;
        });
      return loading;
    },
    /** The page hides, pauses or closes: the waiting save goes now, sent to
     * outlive the page. One made over the store still on its way goes over
     * the revision that store will get (the server takes a learner's
     * requests one at a time, and a store adds one to the revision). */
    flush() {
      if (!waiting) return;
      if (sending && waiting.base === sending.base) waiting.base += 1;
      send(true);
    },
  };
}

/** `AWARD_BURST` at once, then one more every `AWARD_EVERY_MS`. */
function awardBucket() {
  let tokens = AWARD_BURST;
  let at = Date.now();
  let refusing = false;
  return () => {
    const now = Date.now();
    tokens = Math.min(AWARD_BURST, tokens + (now - at) / AWARD_EVERY_MS);
    at = now;
    if (tokens < 1) {
      // Once per flood, not once per message.
      if (!refusing)
        console.error(
          "[arcade] a game claimed awards faster than the page sends them; it is told unavailable",
        );
      refusing = true;
      return false;
    }
    refusing = false;
    tokens -= 1;
    return true;
  };
}

/** The kit's services, and the page's way to send a waiting save now. */
export type GameServices = HostServices & { flushSave(): void };

export function hostServices(host: GameHost): GameServices {
  const { calls, points } = host;
  const saves = saveQueue(calls);
  const awardAllowed = awardBucket();
  return {
    flushSave: () => saves.flush(),
    async askProblem() {
      // The meter stops from the ask: the bar holds while the server opens
      // the problem, then shows the server's view, which holds it. The page
      // says away from now until the server has closed it.
      host.onProblem(true);
      host.holdMeter(true);
      const opened = await calls.openProblem().catch((error: unknown) => {
        host.holdMeter(false);
        host.onProblem(false);
        throw error;
      });
      if (!opened.ok) {
        host.holdMeter(false);
        host.onProblem(false);
        return { outcome: "unavailable", secondsAdded: 0 };
      }
      host.onView(opened.view);
      host.holdMeter(false);
      const outcome = await host
        .askProblem(opened.sessionId)
        .catch((error: unknown) => {
          console.error("The practice problem over the game failed", error);
          return "unavailable" as const;
        });
      // Whatever happened, the meter runs again; the server gives the
      // count back for a problem that was not answered.
      const closed = await calls
        .closeProblem()
        .finally(() => host.onProblem(false));
      // The kit adds what practice paid to the game's clock as it hears
      // the result; the server's view, which counts it already, lands
      // after that, so the game's clock is never told it twice.
      setTimeout(() => host.onView(closed.view));
      return {
        outcome,
        secondsAdded: outcome === "unavailable" ? 0 : closed.secondsAdded,
      };
    },
    confirmSpend: ({ sku }) => host.confirmSpend(sku),
    async spend({ sku }) {
      const result = await calls.spend({ requestId: crypto.randomUUID(), sku });
      host.onBank();
      return result.ok
        ? { ok: true, balance: points(result.balance), owned: result.owned }
        : result;
    },
    async award({ name }) {
      if (!awardAllowed()) return { ok: false, code: "unavailable" };
      const result = await calls.award(name);
      if (!result.ok) return result;
      host.onBank();
      return { ok: true, balance: points(result.balance) };
    },
    loadSave: () => saves.load(),
    storeSave: (input) => saves.store(input),
    // The adult's report reads minutes in games from the meter; a game's
    // own events are not kept (docs/rewards.md, "Games").
    report: () => {},
    // Rooms are not offered yet: a game that asks plays alone.
    joinRoom: async () => null,
    ended: (reason) => host.onEnded(reason),
  };
}
