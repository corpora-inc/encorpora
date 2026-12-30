import { useCallback, useEffect, useRef, useState } from "react";
import {
  createSession,
  mountGame,
  type ArcadeSession,
  type HostServices,
} from "../../../arcade-kit/host";
import type { GameManifest } from "../../../arcade-kit/manifest";
import { lineDue, type BarAsk as BarAskShown } from "../../../public-arcade/asks";
import { count } from "../../../public-arcade/count";
import { localDay } from "../../../public-arcade/free-play";
import { SCHEDULE, type Schedule } from "../../../public-arcade/schedule";
import { Button } from "../../ui/Button";
import { Loading } from "../../ui/Loading";
import { scrimRef } from "../../ui/scrim";
import {
  CloseGlyph,
  MutedGlyph,
  PauseGlyph,
  PlayGlyph,
  safeArea,
  SoundGlyph,
} from "../games/chrome";
import game from "../games/Game.module.css";
import { useGameSound } from "../games/sound";
import { GameNotStarted, GIVE_UP_MS, useGameStart } from "../games/start";
import { Countdown } from "../market/Countdown";
import { Ask, signedInHere } from "./Ask";
import { BarAsk } from "./BarAsk";
import styles from "./PublicArcade.module.css";
import { freeLeftNow, keepSave, keptSave, playedFree } from "./kept";

/** Seconds with no touch before the game waits for one, as in a child's
 * arcade (rewards/variables.ts `games.idleSeconds`): a tab left open spends
 * no free play. */
const IDLE_SECONDS = 120;
/** After a round, or play cut off inside one, long enough to see how it went
 * before anything covers it. */
const AFTER_ROUND_MS = 2500;

/**
 * Signed out, a game has no bank, no problems and no rooms: those are a
 * learner's, on the server. Its save stays in this browser. Nothing here
 * sends a request.
 */
const services = (id: string, onEnded: () => void): HostServices => ({
  askProblem: async () => ({ outcome: "unavailable", secondsAdded: 0 }),
  confirmSpend: async () => false,
  spend: async () => ({ ok: false, code: "unavailable" }),
  award: async () => ({ ok: false, code: "unavailable" }),
  loadSave: async () => keptSave(id),
  storeSave: async (input) => keepSave(id, input),
  report: () => {},
  joinRoom: async () => null,
  ended: onEnded,
});

/** A game as the shelf has it: its manifest, and the document to frame. */
export type PlayedGame = { manifest: GameManifest; entry: string };
type AskNow = { kind: "halfway"; left: number } | { kind: "limit" } | null;

/**
 * A game, signed out (docs/public-arcade.md): the frame, the bar and the
 * session are the ones a child's arcade uses (features/games/GameScreen.tsx,
 * the kit's `mountGame` and `createSession`), on the same file. Only the
 * host differs: the time is this browser's free play for the day, and what
 * asks when is the schedule's (public-arcade/schedule.ts). The bar has a line
 * for the grown-up; one ask pauses play, between rounds; and when the time is
 * gone the kit ends play as it does for a child whose time runs out: an open
 * round gets its last seconds, then `time-up`, on which a game ends its round
 * and saves. An ask is the page's own, beside the screen a landscape game's
 * page turns and never inside it (Ask.tsx).
 */
export function GamePlayer({
  game: first,
  read,
  picture,
  earns,
  onClose,
  schedule = SCHEDULE,
}: {
  game: PlayedGame;
  /** The same game, off the shelf as it is now (features/games/start.tsx). */
  read: () => Promise<PlayedGame>;
  /** The page's own picture of the game, under the ask when no game loads. */
  picture: string;
  earns: boolean;
  onClose: () => void;
  schedule?: Schedule;
}) {
  const { id } = first.manifest;
  const start = useGameStart(id, first, read);
  const { phase, turn } = start;
  const { manifest, entry } = start.game;
  // Read once: a day already played out asks at once, and loads no game.
  const [spent] = useState(() => freeLeftNow() <= 0);
  const [held, setHeld] = useState(false);
  const [idle, setIdle] = useState(false);
  const [left, setLeft] = useState(() => freeLeftNow());
  const [lastRound, setLastRound] = useState(false);
  const [ask, setAsk] = useState<AskNow>(spent ? { kind: "limit" } : null);
  // The player itself, for an ask to open in (Ask.tsx).
  const [player, setPlayer] = useState<HTMLDivElement | null>(null);
  // A browser signed in to AMP has what the lines are about.
  const [member] = useState(signedInHere);
  const [line, setLine] = useState<BarAskShown | null>(() =>
    member || spent ? null : lineDue(schedule, null, 0, localDay(new Date()), earns),
  );
  const sound = useGameSound("web");
  const frame = useRef<HTMLDivElement>(null);
  const kit = useRef<ArcadeSession | null>(null);
  const latest = useRef({ sound: sound.on, onClose });
  latest.current = { sound: sound.on, onClose };

  useEffect(() => {
    const container = frame.current;
    if (!container || spent) return;
    let remaining: number = freeLeftNow();
    let rounds = 0;
    const pauseLeft = schedule.stopAtSeconds - schedule.pauseAtSeconds;
    let asked = remaining <= pauseLeft || member;
    let started = false;
    let ending = false;
    let waiting: ReturnType<typeof setTimeout> | null = null;
    const later = (put: () => void) => {
      if (waiting !== null) clearTimeout(waiting);
      waiting = setTimeout(put, AFTER_ROUND_MS);
    };
    const changed = () => {
      if (!mounted.connected()) return;
      if (!started) {
        started = true;
        count({ page: id, what: "started" });
        start.connected();
      }
      const now = session.state();
      setIdle(now.paused.includes("idle"));
      setLastRound(now.clock.grace);
      // What was played since the last look goes to the day's total, with
      // whatever another tab played.
      const shown = now.clock.remaining ?? 0;
      if (shown < remaining) {
        const before = schedule.stopAtSeconds - remaining;
        const total = playedFree(remaining - shown);
        remaining = shown;
        if (total < shown - 1) {
          remaining = total;
          session.setRemaining(total);
        }
        const due = lineDue(
          schedule,
          before,
          schedule.stopAtSeconds - remaining,
          localDay(new Date()),
          earns,
        );
        if (due && !member) setLine(due);
      }
      setLeft(remaining);
      if (now.over) {
        // Play is over: at once where no round was open, else once the
        // game's own ending has been seen.
        if (ending) return;
        ending = true;
        const put = () => setAsk({ kind: "limit" });
        if (now.round.open || now.round.ended > rounds || waiting !== null) later(put);
        else put();
        return;
      }
      if (now.round.ended > rounds) {
        rounds = now.round.ended;
        if (!asked && remaining <= pauseLeft)
          later(() => {
            waiting = null;
            const then = session.state();
            // The next round has begun: after that one.
            if (then.round.open || then.over || asked) return;
            asked = true;
            session.pause("closed");
            setAsk({ kind: "halfway", left: remaining });
          });
      }
    };
    const session = createSession({
      manifest,
      services: services(id, () => latest.current.onClose()),
      settings: {
        sound: latest.current.sound,
        reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
        scheme: matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
        locale: document.documentElement.lang || "en-US",
        safeArea: safeArea(container),
        hostClock: true,
      },
      avatar: null,
      remaining,
      // Every game's minute is a minute here, whatever a bank would charge.
      rate: 1,
      balance: null,
      owned: null,
      saves: manifest.saves,
      problems: { enabled: false, cap: null },
      rooms: [],
      graceSeconds: schedule.lastRoundSeconds,
      idleSeconds: IDLE_SECONDS,
      onChange: changed,
    });
    const mounted = mountGame({
      container,
      src: entry,
      title: manifest.title,
      session,
      onError: start.silent,
      handshakeMs: GIVE_UP_MS,
    });
    const unwatch = start.watch(mounted.frame);
    kit.current = session;
    const measure = () => session.setSettings({ safeArea: safeArea(container) });
    window.addEventListener("resize", measure);
    const seen = () =>
      document.visibilityState === "visible"
        ? session.resume("hidden")
        : session.pause("hidden");
    document.addEventListener("visibilitychange", seen);
    seen();
    return () => {
      if (waiting !== null) clearTimeout(waiting);
      window.removeEventListener("resize", measure);
      document.removeEventListener("visibilitychange", seen);
      kit.current = null;
      unwatch();
      mounted.dispose();
    };
    // One session for each try at starting, so one for the whole of play;
    // `latest` holds what changes.
  }, [id, turn]);

  useEffect(() => {
    if (held) kit.current?.pause("host");
    else kit.current?.resume("host");
  }, [held]);
  useEffect(() => {
    kit.current?.setSettings({ sound: sound.on });
  }, [sound.on]);

  // Whatever was over the game is gone: keys go to it again, as when it
  // opened (the kit's `mountGame`).
  const clear = phase === "playing" && !held && !idle && !ask;
  useEffect(() => {
    if (clear)
      frame.current?.querySelector("iframe")?.focus({ preventScroll: true });
  }, [clear]);

  const playOn = useCallback(() => {
    setAsk(null);
    kit.current?.resume("closed");
  }, []);

  return (
    <div
      ref={setPlayer}
      className={game.game}
      data-game-page={id}
      data-phase={spent ? "spent" : phase}
      data-orientation={manifest.orientation}
    >
      <div className={game.screen} data-game-screen inert={ask !== null}>
        <div
          className={`${game.bar} ${member ? "" : styles.askingBar}`}
          role="group"
          aria-label="Game"
          data-game-bar
        >
          <div className={game.time}>
            <Countdown
              seconds={left}
              label={lastRound ? "Last round" : "Free today"}
            />
          </div>
          {member ? null : (
            <BarAsk
              page={id}
              ask={ask?.kind === "limit" ? null : line}
              earns={earns}
            />
          )}
          <div className={game.controls}>
            <button
              type="button"
              className={game.control}
              aria-label={held ? "Play" : "Pause"}
              data-game-pause
              disabled={phase !== "playing" || ask !== null}
              onClick={() => setHeld((was) => !was)}
            >
              {held ? <PlayGlyph /> : <PauseGlyph />}
            </button>
            <button
              type="button"
              className={game.control}
              aria-label="Sound"
              aria-pressed={sound.on}
              data-game-sound
              onClick={() => sound.set(!sound.on)}
            >
              {sound.on ? <SoundGlyph /> : <MutedGlyph />}
            </button>
            <button
              type="button"
              className={game.control}
              aria-label="Close"
              data-game-close
              onClick={onClose}
            >
              <CloseGlyph />
            </button>
          </div>
        </div>
        <div className={game.stage}>
          <div ref={frame} className={game.frame} />
          {spent ? <img className={styles.picture} src={picture} alt="" /> : null}
          {phase === "loading" && !spent ? (
            <div className={game.cover}>
              <Loading />
            </div>
          ) : null}
          {phase === "failed" ? (
            <GameNotStarted onAgain={start.again} out="Close" onOut={onClose} />
          ) : null}
          {held && phase === "playing" && !ask ? (
            <div className={game.held} data-game-held data-scrim="" ref={scrimRef}>
              <Button variant="primary" onClick={() => setHeld(false)}>
                Play
              </Button>
            </div>
          ) : null}
          {idle && phase === "playing" && !held && !ask ? (
            <div
              className={game.held}
              data-game-idle
              data-scrim=""
              ref={scrimRef}
              onPointerDown={(event) => {
                if (event.target === event.currentTarget)
                  kit.current?.resume("idle");
              }}
            >
              <Button
                variant="primary"
                autoFocus
                onClick={() => kit.current?.resume("idle")}
              >
                Still playing?
              </Button>
            </div>
          ) : null}
        </div>
      </div>
      {ask?.kind === "halfway" ? (
        <Ask
          page={id}
          kind="halfway"
          title={minutesLeft(ask.left)}
          earns={earns ? "right answers in math earn more" : null}
          on="Keep playing"
          onOn={playOn}
          within={player}
        />
      ) : null}
      {ask?.kind === "limit" ? (
        <Ask
          page={id}
          kind="limit"
          title="Great playing! That’s all for today."
          earns={earns ? "right answers in math earn more play" : null}
          after="The games are back tomorrow."
          on="Done"
          onOn={onClose}
          within={player}
        />
      ) : null}
    </div>
  );
}

/** "5 minutes of free play left today". */
export function minutesLeft(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `${minutes} minute${minutes === 1 ? "" : "s"} of free play left today`;
}
