import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Link, useRouter } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppError } from "../../lib/AppError";
import { sessionOptions } from "../../lib/query";
import { useSession } from "../../lib/session";
import { useShellSlots } from "../../lib/shell-slots";
import { closeTo, previousEntry, stepTo } from "../../lib/return-to";
import { Button, buttonClass } from "../../ui/Button";
import { Dialog } from "../../ui/Dialog";
import { Meter } from "../../ui/Meter";
import { useErrorToast } from "../../ui/useErrorToast";
import {
  checkIn,
  checkInWord,
  checkOut,
  endSession,
  heldSince,
  invalidateRewards,
  putSession,
  rewardsStateOptions,
  startSession,
  type CheckInWord,
  type RewardsOn,
} from "./api";
import {
  carriedPractice,
  isMarketScreen,
  marketPath,
  PRACTICE_FROM,
  practiceReturn,
} from "./paths";
import { clockText, shownWords, spokenTime } from "./units";
import styles from "./Visit.module.css";

const MS_PER_SECOND = 1000;

/** Whether this page is on screen, and since when by this device's clock
 * (taken as the browser says so, not at the next render): a hidden tab
 * spends nothing. */
type Shown = { readonly visible: boolean; readonly since: number };
let shown: Shown = { visible: true, since: 0 };
function readShown(): Shown {
  const visible = document.visibilityState === "visible";
  if (visible !== shown.visible) shown = { visible, since: Date.now() };
  return shown;
}
function subscribeVisibility(change: () => void) {
  const changed = () => {
    readShown();
    change();
  };
  document.addEventListener("visibilitychange", changed);
  return () => document.removeEventListener("visibilitychange", changed);
}
const SERVER_SHOWN: Shown = { visible: true, since: 0 };
const usePageShown = () =>
  useSyncExternalStore(subscribeVisibility, readShown, () => SERVER_SHOWN);
export const usePageVisible = () => usePageShown().visible;

/** This device's clock, read again every second while `active`, and at
 * once when the page is shown again: a hidden tab's timers barely run, so
 * the last tick may be minutes old. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const read = () => setNow(Date.now());
    const id = window.setInterval(read, MS_PER_SECOND);
    document.addEventListener("visibilitychange", read);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", read);
    };
  }, [active]);
  return now;
}

/** A stretch of time this page said the learner was away, by this
 * device's clock (ms): from `from` to `to`, or still (`to` null). */
export type AwaySpan = { from: number; to: number | null };

/** What this page is saying now (`here`), and when it said away since the
 * server's last answer (`away`). The one record the bar's count reads for
 * every pause: the bar's button, the idle cover, a hidden page, loading, a
 * spend's question, a problem asked for or open. */
export type PageWord = { here: boolean; away: readonly AwaySpan[] };

/** The page's word after it changes to `here` at `at`. Spans that ended
 * before the server's last answer (`readAt`) are dropped: that answer
 * counts them already. */
export function pageWordAfter(
  word: PageWord,
  here: boolean,
  at: number,
  readAt: number,
): PageWord {
  const kept = word.away.filter((span) => span.to === null || span.to > readAt);
  if (here)
    return {
      here,
      away: kept.map((span) =>
        span.to === null ? { ...span, to: Math.max(span.from, at) } : span,
      ),
    };
  const last = kept.at(-1)?.to ?? Number.NEGATIVE_INFINITY;
  return { here, away: [...kept, { from: Math.max(at, last), to: null }] };
}

/** Milliseconds of [`from`, `to`] in which the page said the learner was
 * here. */
export function hereMs(
  from: number,
  to: number,
  away: readonly AwaySpan[],
): number {
  if (to <= from) return 0;
  let here = to - from;
  for (const span of away) {
    const start = Math.max(from, span.from);
    const end = Math.min(to, span.to ?? to);
    if (end > start) here -= end - start;
  }
  return here;
}

/**
 * Time left at this place, as this device counts between check-ins: the
 * bank less what the server's rate has spent since its last answer, over
 * the rate; or the day's limit, if that is nearer. The count is only a
 * view: the server charges, and its next answer wins.
 *
 * It falls only while the server's meter runs and this page says the
 * learner is here: in a running session the learner is in, past what an
 * open problem still holds (`problemHoldSeconds`), and never in a stretch
 * this page said away (`word`), whatever its last answer said. The server
 * charges nothing for those, so the count holds exactly where it was and
 * goes on from there. `counting` says whether it is falling now;
 * `startsIn`, the seconds after the read at which it falls (null: not
 * before the next answer).
 */
export function timeLeftOf(
  on: RewardsOn,
  readAt: number,
  now: number,
  word: PageWord = { here: true, away: [] },
): {
  seconds: number | null;
  bank: number;
  grace: number | null;
  counting: boolean;
  startsIn: number | null;
} {
  const open = on.session;
  const elapsed = Math.max(0, now - readAt) / MS_PER_SECOND;
  if (!open)
    return {
      seconds: null,
      bank: on.balance,
      grace: null,
      counting: false,
      startsIn: null,
    };
  if (open.standing === "grace")
    return {
      seconds: 0,
      bank: 0,
      grace: Math.max(0, (open.graceSeconds ?? 0) - elapsed),
      counting: false,
      startsIn: null,
    };
  // The server last heard away, and the page has said here since: the
  // count goes on from that moment, before the answer to its word lands.
  const backAt =
    !open.active && word.here
      ? word.away.reduce<number | null>(
          (last, span) =>
            span.to !== null && span.to > readAt
              ? Math.max(last ?? span.to, span.to)
              : last,
          null,
        )
      : null;
  const startsIn =
    open.standing === "running" && (open.active || backAt !== null)
      ? (open.problemHoldSeconds ?? 0)
      : null;
  const from =
    startsIn === null
      ? now
      : Math.max(readAt + startsIn * MS_PER_SECOND, backAt ?? readAt);
  const charged =
    startsIn === null
      ? 0
      : (open.rate * hereMs(from, now, word.away)) / MS_PER_SECOND;
  const counting = startsIn !== null && word.here && now >= from;
  const bank = Math.max(0, on.balance - charged);
  if (open.rate === 0)
    return { seconds: null, bank, grace: null, counting, startsIn };
  const limit =
    open.limitLeftSeconds === null
      ? Number.POSITIVE_INFINITY
      : Math.max(0, open.limitLeftSeconds - charged);
  return {
    seconds: Math.min(bank, limit) / open.rate,
    bank,
    grace: null,
    counting,
    startsIn,
  };
}

/** When this device's count reaches zero, by its clock: the moment the
 * server's meter starts after the read, plus the time left then, plus the
 * stretches the page said away after that. Null while the page says away,
 * or when the count does not fall. */
export function zeroAtOf(
  on: RewardsOn,
  readAt: number,
  word: PageWord,
): number | null {
  const atRead = timeLeftOf(on, readAt, readAt);
  if (atRead.grace !== null)
    return readAt + Math.ceil(atRead.grace) * MS_PER_SECOND;
  if (!word.here || atRead.seconds === null || atRead.startsIn === null)
    return null;
  const starts = readAt + atRead.startsIn * MS_PER_SECOND;
  const away = word.away.reduce(
    (sum, span) =>
      sum + Math.max(0, (span.to ?? starts) - Math.max(starts, span.from)),
    0,
  );
  return starts + Math.ceil(atRead.seconds) * MS_PER_SECOND + away;
}

/**
 * One market session as each of its screens runs it (docs/rewards.md, "The
 * meter"): the learner's state from the one cache, and a check-in now and
 * every `checkInSeconds`, saying where the learner is (`activity`) and
 * whether they are there (the page on screen, and `here.active`: a game
 * page says no while its game loads, is paused or has failed). The server
 * spends; this only reports.
 */
export function useMarketSession(
  learnerId: string,
  activity: string,
  here: {
    active?: boolean;
    /** Says away whatever `active` says, read as each word is made: set
     * where a render would come too late (a game's ask for a problem). */
    away?: { readonly current: boolean };
  } = {},
) {
  const router = useRouter();
  const session = useSession();
  const client = useQueryClient();
  const state = useQuery(rewardsStateOptions(session, learnerId));
  const on = state.data?.enabled ? state.data : null;
  const open = on?.session ?? null;
  const page = usePageShown();
  const visible = page.visible;
  const active = visible && (here.active ?? true);
  const now = useNow(!!open);
  const readAt = state.dataUpdatedAt;
  // What the page says, and when it said away since the server's last
  // answer: kept as it changes, by the clock the count reads, so the count
  // holds at the very number it showed.
  const [word, setWord] = useState<PageWord>(() => ({
    here: active,
    away: active ? [] : [{ from: now, to: null }],
  }));
  // When: the last tick (what the bar showed), or the moment the page was
  // hidden or shown, if later.
  if (word.here !== active)
    setWord(pageWordAfter(word, active, Math.max(now, page.since), readAt));

  const historyState = router.history.location.state;
  // Carried from screen to screen of the market, else the entry it was
  // opened from.
  const practice =
    carriedPractice(historyState) ??
    practiceReturn(previousEntry(historyState), learnerId);

  // The place the server would not let this page into: a game its adults
  // turned off (docs/rewards.md, "Adults choose the games").
  const [refusedAt, setRefusedAt] = useState<string | null>(null);
  const tick = useMutation({
    mutationFn: (word: CheckInWord) => checkIn(session, learnerId, word),
    onSuccess: (reply) => {
      setRefusedAt(null);
      putSession(client, session, learnerId, reply);
    },
    onError: (error, word) => {
      console.error("A market check-in failed", error);
      if (error instanceof AppError && error.code === "game-not-found")
        setRefusedAt(word.activity);
      // Rewards turned off, or the market closed under the page: read the
      // state again, and the screen says so.
      if (error instanceof AppError && error.status === 409)
        void invalidateRewards(client, session, learnerId);
    },
  });
  // The word is made as it is said, so its place in the tab's order is
  // this moment's, whenever the request starts.
  const mutate = tick.mutate;
  const away = here.away;
  const send = useCallback(
    (input: { activity: string; active: boolean }) =>
      mutate(
        checkInWord(
          { ...input, active: input.active && !away?.current },
          heldSince(client, session, learnerId),
        ),
      ),
    [mutate, client, session, learnerId, away],
  );
  const sessionId = open?.id ?? null;
  const every = open?.checkInSeconds ?? null;
  // The server is an outside system: a check-in now (a new place, the page
  // shown), then one every `checkInSeconds`. Hidden, the first word goes
  // with `keepalive`, so it reaches the server as the page goes.
  useEffect(() => {
    if (!sessionId || !every) return;
    // Paused on screen: an answer comes back and goes in the cache. Hidden:
    // the page may be going.
    if (active || visible) send({ activity, active });
    else
      checkOut(
        session,
        learnerId,
        activity,
        heldSince(client, session, learnerId),
      );
    const id = window.setInterval(
      () => send({ activity, active }),
      every * MS_PER_SECOND,
    );
    return () => window.clearInterval(id);
  }, [
    sessionId,
    every,
    activity,
    active,
    visible,
    send,
    session,
    learnerId,
    client,
  ]);
  // Leaving the market (for practice, or anywhere else): the learner is not
  // here. Keyed on there being a session, not on its id, so a session split
  // at midnight or by an adult's change goes on without a word between.
  // Said by the tab's sign-in as it is when the screen goes: practice on a
  // handed device is the learner's own, and the screen's may have ended
  // with it. Signed out, there is no one to say it. Another screen of this
  // learner's market (the arcade to a game, a game back to the arcade)
  // says where the learner is in its first word: this screen says nothing,
  // so a game never opens behind a word that the learner left.
  const inSession = sessionId !== null;
  useEffect(() => {
    if (!inSession) return;
    return () => {
      if (isMarketScreen(router.state.location.pathname, learnerId)) return;
      const now = client.getQueryData(sessionOptions.queryKey);
      if (now)
        checkOut(now, learnerId, activity, heldSince(client, now, learnerId));
    };
  }, [inSession, client, learnerId, activity, router]);

  // When this device's count reaches zero, ask the server at once rather
  // than at the next check-in.
  const left = on ? timeLeftOf(on, readAt, now, word) : null;
  const zeroAt = on ? zeroAtOf(on, readAt, word) : null;
  useEffect(() => {
    if (zeroAt === null || !sessionId) return;
    const timer = window.setTimeout(
      () => send({ activity, active }),
      Math.max(0, zeroAt - Date.now()) + MS_PER_SECOND / 4,
    );
    return () => window.clearTimeout(timer);
  }, [zeroAt, sessionId, activity, active, send]);

  return {
    learnerId,
    activity,
    /** Rewards on: the state. Off (turned off under the page): null. */
    on,
    /** Whether the state was read at all (the loader read it). */
    read: state.data !== undefined,
    open,
    /** This game is off for the learner, and the visit is not in it. */
    refused: refusedAt === activity,
    left,
    practice,
  };
}
export type MarketView = ReturnType<typeof useMarketSession>;

/** Moves to another screen of the market, carrying where practice was. */
export function goWithinMarket(
  router: Parameters<typeof stepTo>[0],
  target: string,
  practice: string,
) {
  stepTo(router, target, { [PRACTICE_FROM]: practice });
}

/** The way from the studio or the arcade to the market's hub. */
export function ToMarket({ view }: { view: MarketView }) {
  const router = useRouter();
  const hub = marketPath(view.learnerId);
  return (
    <Link
      to={hub as never}
      state={{ [PRACTICE_FROM]: view.practice } as never}
      className={buttonClass("secondary")}
      onClick={(event) => {
        // A modified click opens the hub in a new tab as usual.
        if (
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        event.preventDefault();
        goWithinMarket(router as never, hub, view.practice);
      }}
    >
      Market
    </Link>
  );
}

/** Rewards turned off while a market screen was open: no market, and the
 * one step that works. */
export function RewardsOffNotice({ practice }: { practice: string }) {
  return (
    <section className={styles.status} aria-label="Market" data-rewards-off>
      <div className={styles.statusRow}>
        <p className={styles.statusText}>
          The market is closed. Practice is ready.
        </p>
        <Link to={practice as never} className={buttonClass("primary")}>
          Return to practice
        </Link>
      </div>
    </section>
  );
}

/**
 * The end of the app's bar on every screen of the market (the hub, the
 * studio, the arcade), and nothing in the screen's own content: the time
 * left here, counted calmly, and the one way back to practice (founder,
 * 2026-12-18). Its words are the learner's values' (`copy.backToPractice`,
 * "Earn more" unless an experiment says otherwise); it ends the visit and
 * returns to the problem that was open, the rest of the bank kept. With no
 * visit (it closed while the page was away), the screen says why in an
 * overlay with the step that works. When time runs out, "Time's up",
 * kindly, and back to practice with the learner's place kept.
 */
export function MarketBar({ view }: { view: MarketView }) {
  const router = useRouter();
  const session = useSession();
  const client = useQueryClient();
  const errors = useErrorToast();
  const slot = useShellSlots((state) => state.marketEnd);
  const { learnerId, practice, on, open } = view;
  const back = () => closeTo(router, practice, practice);
  const save = useMutation({
    mutationFn: () => endSession(session, learnerId),
    onSuccess: (reply) => {
      putSession(client, session, learnerId, reply);
      back();
    },
    onError: (error) => errors.report(error, "save your time"),
  });
  // Rewards turned off under the page: the screen says so, with its one
  // way back, and the bar's end is empty.
  if (!on) return null;
  const wordsId = `${learnerId}-back-words`;
  const end = (
    <div className={styles.barEnd} data-market-bar>
      <span
        className={styles.barTime}
        // Held in place, unseen, while no visit runs: opening one moves
        // nothing.
        data-market-time={open ? "" : "none"}
        aria-hidden={open ? undefined : true}
      >
        {open && view.left ? (
          <TimeLeft view={view} />
        ) : (
          <Countdown seconds={0} label="Time left" />
        )}
      </span>
      <Button
        variant="primary"
        className={styles.barButton}
        aria-busy={save.isPending || undefined}
        aria-describedby={wordsId}
        data-market-back
        onClick={() => {
          if (save.isPending) return;
          // No visit to end: straight back to practice.
          if (open) save.mutate();
          else back();
        }}
      >
        {on.copy.backToPractice}
      </Button>
      {/* What the button does, for a screen reader: no number that ticks. */}
      <span id={wordsId} className={styles.hiddenWords}>
        Ends market time and goes back to math. What is left stays in the bank.
      </span>
    </div>
  );
  return (
    <>
      {slot ? createPortal(end, slot) : null}
      <TimeUpNote view={view} />
      {/* Leaving for practice: the visit's end is not news to show. */}
      <ClosedNote view={view} leaving={save.isPending || save.isSuccess} />
      {errors.toast}
    </>
  );
}

/** No visit open on a screen of the market, and not because time ran out
 * (that is "Time's up"): an overlay says why, with the one step that
 * works. Closing it goes back to practice. */
function ClosedNote({ view, leaving }: { view: MarketView; leaving: boolean }) {
  const router = useRouter();
  const { practice, on, open } = view;
  const back = () => closeTo(router, practice, practice);
  const reopen = useReopen(view);
  const timeUp =
    !!on && !open && (on.ended === "bank" || on.ended === "daily-limit");
  const shown = !!on && !open && !timeUp && !leaving;
  return (
    <>
      <Dialog open={shown} onOpenChange={back} title="Market">
        <div className={styles.closed} data-market-closed>
          {on ? (
            <GateLine
              state={on}
              practice={practice}
              opening={reopen.opening}
              onOpen={reopen.open}
            />
          ) : null}
        </div>
      </Dialog>
      {reopen.toast}
    </>
  );
}

/** Opens the market again from a screen of it. */
function useReopen(view: MarketView) {
  const session = useSession();
  const client = useQueryClient();
  const errors = useErrorToast();
  const { learnerId } = view;
  const reopen = useMutation({
    mutationFn: () => startSession(session, learnerId, view.activity),
    onSuccess: (reply) => putSession(client, session, learnerId, reply),
    onError: (error) => {
      errors.report(error, "open the market");
      void invalidateRewards(client, session, learnerId);
    },
  });
  return {
    opening: reopen.isPending,
    open: () => {
      if (!reopen.isPending) reopen.mutate();
    },
    toast: errors.toast,
  };
}

/**
 * A game's page, when its visit closed under it (time's up, ended
 * elsewhere, away too long): the market's line over the game, with what
 * opens it again. The game's own bar keeps the time and its ✕.
 */
export function ClosedVisit({ view }: { view: MarketView }) {
  const reopen = useReopen(view);
  const { on, practice } = view;
  if (!on) return <RewardsOffNotice practice={practice} />;
  return (
    <>
      <section className={styles.status} aria-label="Market" data-closed-visit>
        <GateLine
          state={on}
          practice={practice}
          opening={reopen.opening}
          onOpen={reopen.open}
        />
      </section>
      <TimeUpNote view={view} />
      {reopen.toast}
    </>
  );
}

/** When time runs out: "Time's up", kindly, and back to practice with the
 * learner's place kept. Every screen of the market shows it, a game's
 * page too (after the round's grace). */
export function TimeUpNote({ view }: { view: MarketView }) {
  const router = useRouter();
  const { practice, on, open } = view;
  const back = () => closeTo(router, practice, practice);
  const timeUp =
    !!on && !open && (on.ended === "bank" || on.ended === "daily-limit");
  return (
    <Dialog open={timeUp} onOpenChange={back} title="Time’s up">
      <div className={styles.timeUp} data-time-up>
        <p>
          {on?.ended === "daily-limit"
            ? "That’s today’s market time. Your bank is saved for tomorrow."
            : "You used all your time. Nice! Practice is right where you left it."}
        </p>
        <div className={styles.timeUpActions}>
          <Button variant="primary" onClick={back}>
            Return to practice
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** The time left here: a countdown in fixed-width figures, or "Free here"
 * where nothing is spent, or the last round's grace. */
export function TimeLeft({ view }: { view: MarketView }) {
  const left = view.left!;
  if (left.grace !== null)
    return <Countdown seconds={left.grace} label="Last round" />;
  if (left.seconds === null)
    return (
      <span className={styles.countdown}>
        <span className={styles.countdownLabel}>Time here</span>
        <span className={styles.countdownTime}>Free</span>
      </span>
    );
  return (
    <Countdown
      seconds={left.seconds}
      label={left.counting ? "Time left" : "Paused"}
    />
  );
}

/** A calm countdown: fixed-width figures in a box sized for its longest
 * value, so it never moves what is beside it. A screen reader hears it as
 * a timer, labelled in words, not read aloud every second. */
export function Countdown({
  seconds,
  label,
}: {
  seconds: number;
  label: string;
}) {
  return (
    <span className={styles.countdown}>
      <span className={styles.countdownLabel}>{label}</span>
      <span
        className={styles.countdownTime}
        role="timer"
        aria-label={`${label}: ${spokenTime(seconds)}`}
      >
        {clockText(seconds)}
      </span>
    </span>
  );
}

/** No session: open one, or what opens one. Each with a step that works. */
function GateLine({
  state,
  practice,
  opening,
  onOpen,
}: {
  state: RewardsOn;
  practice: string;
  opening: boolean;
  onOpen: () => void;
}) {
  if (state.market.open)
    return (
      <div className={styles.statusRow}>
        <p className={styles.statusText}>
          {shownWords(state.balance, state.display)} in your bank.
        </p>
        <Button
          variant="primary"
          aria-busy={opening || undefined}
          onClick={onOpen}
        >
          Open the market
        </Button>
      </div>
    );
  if (state.market.reason === "market-locked") {
    const short = Math.max(0, state.entrySeconds - state.balance);
    return (
      <div className={styles.statusRow}>
        <div className={styles.statusText}>
          <p>{shownWords(short, state.display)} more open the market.</p>
          <Meter
            value={Math.min(state.balance, state.entrySeconds)}
            max={Math.max(1, state.entrySeconds)}
            label="Toward the market"
            bare
          />
        </div>
        <Link to={practice as never} className={buttonClass("primary")}>
          {state.copy.backToPractice}
        </Link>
      </div>
    );
  }
  return (
    <div className={styles.statusRow}>
      <p className={styles.statusText}>
        {state.market.reason === "daily-limit"
          ? "That’s today’s market time. It opens again tomorrow."
          : "The market is closed right now."}
      </p>
      <Link to={practice as never} className={buttonClass("primary")}>
        {state.copy.backToPractice}
      </Link>
    </div>
  );
}
