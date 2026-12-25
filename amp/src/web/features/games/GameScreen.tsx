import { useParams, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { isBurnRate } from "../../../arcade-kit/contract";
import {
  createSession,
  mountGame,
  type ArcadeSession,
} from "../../../arcade-kit/host";
import type { GameManifest } from "../../../arcade-kit/manifest";
import { useSession } from "../../lib/session";
import { Button } from "../../ui/Button";
import { Dialog } from "../../ui/house";
import { Loading } from "../../ui/Loading";
import { invalidateRewards, putSession, type RewardsOn } from "../market/api";
import { arcadePath } from "../market/paths";
import {
  goWithinMarket,
  ClosedVisit,
  TimeLeft,
  usePageVisible,
  useMarketSession,
} from "../market/session";
import { shownWords } from "../market/units";
import {
  PracticeProblemOverlay,
  preloadPracticeProblemOverlay,
  type PracticeOverlayOutcome,
} from "../practice-overlay";
import { gameCalls, shelvedGameOptions, type ShelvedGame } from "./api";
import { bringSave } from "./brought";
import { logAhead } from "../../lib/ahead";
import { hereInGame, hostServices, showWhenLoaded, visitStop } from "./host";
import {
  CloseGlyph,
  MutedGlyph,
  PauseGlyph,
  PlayGlyph,
  safeArea,
  SoundGlyph,
} from "./chrome";
import { useGameSound } from "./sound";
import { GameNotStarted, GIVE_UP_MS, useGameStart } from "./start";
import { scrimRef } from "../../ui/scrim";
import styles from "./Game.module.css";

/**
 * A game in play (`/learners/<learner>/arcade/<game>`, docs/rewards.md
 * "Games"): AMP's bar (the time left by the server's meter, pause, sound,
 * and one ✕ back to the arcade) and the game's frame filling the rest.
 *
 * A landscape game on an upright phone is drawn a quarter turn round,
 * filling the phone, its bar turned with it (Game.module.css): the child
 * turns the phone. Practice's problem over it opens upright, over the page.
 *
 * The frame is the kit's (`mountGame`): sandboxed with an opaque origin,
 * its files served by AMP under a policy that keeps it off the network.
 * Its session is the kit's (`createSession`) with AMP's services
 * (features/games/host.ts): every spend, award, save and problem goes to
 * AMP's server, which prices and pays it from the game's manifest.
 *
 * What the meter charges: the page tells the server the learner is here
 * (`active`) only while the game is connected, on screen, not paused by
 * the bar, not waiting on a spend's yes and touched within its idle
 * seconds. Loading, a game that never started, the bar's pause, "Still
 * playing?" and a hidden page are checked in as away, which the server
 * charges nothing for up to the day's allowance (and closes the visit after
 * its resume window). From the game's ask for a practice problem until the
 * server has closed it the page says away too: a "here" from it would end
 * the server's hold. The server does not take the page's word for more
 * than that (docs/rewards.md, "What the meter charges in a game").
 *
 * Every end of the visit reaches the game: time up through the kit's
 * `timeUp`, any other end (saved elsewhere, away too long, an adult's
 * change, rewards off) paused and silenced, under the market's own line
 * with its one way on.
 */
export function GameScreen() {
  const { learnerId, gameId } = useParams({ strict: false }) as {
    learnerId: string;
    gameId: string;
  };
  const session = useSession();
  // The loader read it, and found it on this learner's shelf.
  const game = useQuery(shelvedGameOptions(session, learnerId, gameId)).data;
  if (!game) return null;
  return <GameStage key={game.id} learnerId={learnerId} game={game} />;
}

function GameStage({
  learnerId,
  game: first,
}: {
  learnerId: string;
  game: ShelvedGame;
}) {
  const router = useRouter();
  const session = useSession();
  const client = useQueryClient();
  const start = useGameStart(first.id, first, () =>
    client.fetchQuery(shelvedGameOptions(session, learnerId, first.id)),
  );
  const { game, phase, turn } = start;
  const manifest = game.manifest as unknown as GameManifest;
  const [held, setHeld] = useState(false);
  const [problem, setProblem] = useState<{
    sessionId: string;
    done: (outcome: PracticeOverlayOutcome) => void;
  } | null>(null);
  const [asking, setAsking] = useState<{
    sku: string;
    answer: (yes: boolean) => void;
  } | null>(null);
  /** From the game's ask for a problem until the server has closed it; the
   * ref is read as each check-in is made, before React renders. */
  const [asked, setAsked] = useState(false);
  const away = useRef(false);
  /** No one touched the game for its idle seconds: the kit paused it. */
  const [idle, setIdle] = useState(false);
  const sound = useGameSound(learnerId);
  const visible = usePageVisible();
  const view = useMarketSession(learnerId, `game:${game.id}`, {
    active: hereInGame({
      phase,
      held,
      asking: !!asking,
      problem: !!problem || asked,
      idle,
    }),
    away,
  });
  const frame = useRef<HTMLDivElement>(null);
  // The turned screen holds AMP's own sheets over the game.
  const [screen, setScreen] = useState<HTMLDivElement | null>(null);
  const kit = useRef<ArcadeSession | null>(null);
  const flushSave = useRef<(() => void) | null>(null);

  // What the kit's callbacks read now, not as they were at mount.
  const latest = useRef({ view, sound: sound.on });
  latest.current = { view, sound: sound.on };
  const display = view.on?.display;
  const points = useCallback(
    (seconds: number) => Math.floor(seconds * (display?.pointsPerSecond ?? 1)),
    [display?.pointsPerSecond],
  );

  const toArcade = useCallback(
    () =>
      goWithinMarket(
        router as never,
        arcadePath(learnerId),
        latest.current.view.practice,
      ),
    [router, learnerId],
  );

  // AMP's own bar lies under the game's page, which covers it
  // (Game.module.css): while a game is up it is out of reach of Tab and of
  // a screen reader, as it is out of sight. The game's bar is the way out.
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>("header[data-app-bar]");
    if (!bar) return;
    bar.inert = true;
    return () => {
      bar.inert = false;
    };
  }, []);

  // The game's frame and session: once for each try at starting it, so once
  // for the whole of play.
  useEffect(() => {
    const container = frame.current;
    if (!container) return;
    const on = latest.current.view.on;
    let connected = false;
    const services = hostServices({
      calls: bringSave(gameCalls(session, learnerId, game.id), game.id),
      points,
      // Practice's problem over the paused game. Its code is preloaded
      // as the game connects; one that cannot load is no problem to
      // show, and the game is told so rather than left waiting.
      askProblem: (sessionId) =>
        showWhenLoaded(
          preloadPracticeProblemOverlay,
          () =>
            new Promise<PracticeOverlayOutcome>((done) =>
              setProblem({ sessionId, done }),
            ),
        ),
      confirmSpend: (sku) =>
        new Promise<boolean>((answer) => setAsking({ sku, answer })),
      onBank: () => void invalidateRewards(client, session, learnerId),
      onView: (view) => putSession(client, session, learnerId, view),
      onProblem: (open) => {
        away.current = open;
        setAsked(open);
      },
      // Finished, or quit from inside the game: the arcade takes the
      // screen back.
      onEnded: () => toArcade(),
    });
    flushSave.current = services.flushSave;
    const kitSession = createSession({
      manifest,
      services,
      settings: {
        sound: latest.current.sound,
        reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
        scheme: getComputedStyle(document.documentElement).colorScheme.includes(
          "dark",
        )
          ? "dark"
          : "light",
        locale: document.documentElement.lang || "en-US",
        safeArea: safeArea(container),
        // The bar above the game shows the time left: the game draws no
        // second clock of its own.
        hostClock: true,
      },
      avatar: null,
      remaining: on ? bankLeft(on) : 0,
      ...(isBurnRate(game.rate) ? { rate: game.rate } : {}),
      balance: on ? points(on.balance) : 0,
      owned: game.owned,
      saves: manifest.saves,
      problems: { enabled: game.problems.enabled, cap: game.problems.cap },
      rooms: [],
      graceSeconds: game.graceSeconds,
      // An older server names none: the page never asks.
      idleSeconds: game.idleSeconds ?? null,
      points,
      onChange: () => {
        if (!mounted.connected()) return;
        setIdle(kitSession.state().paused.includes("idle"));
        if (connected) return;
        connected = true;
        start.connected();
        // A game that may ask for a problem: its code is on its way now, so
        // the first ask opens at once.
        if (manifest.problems.length > 0 && game.problems.enabled)
          void preloadPracticeProblemOverlay().catch((error: unknown) =>
            logAhead("The practice problem's code did not preload", error),
          );
      },
    });
    const mounted = mountGame({
      container,
      src: game.entry,
      title: manifest.title,
      session: kitSession,
      onError: start.silent,
      handshakeMs: GIVE_UP_MS,
    });
    const unwatch = start.watch(mounted.frame);
    kit.current = kitSession;
    // A turned or resized screen moves the notch: the game is told.
    const measure = () =>
      kitSession.setSettings({ safeArea: safeArea(container) });
    window.addEventListener("resize", measure);
    // A save the game made waits a few seconds (features/games/host.ts):
    // a closing page sends it at once.
    window.addEventListener("pagehide", services.flushSave);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("pagehide", services.flushSave);
      services.flushSave();
      flushSave.current = null;
      kit.current = null;
      unwatch();
      mounted.dispose();
    };
    // The values a session starts with are read from `latest`; every later
    // change goes to it below, and how things stand to each new session.
  }, [game.id, turn]);

  // The server's meter, each time it answers: the time left and the bank.
  const on = view.on;
  const open = view.open;
  useEffect(() => {
    const current = kit.current;
    if (!current || !on) return;
    // While a problem is open the kit holds the game's clock and adds what
    // practice paid as it closes; the server's number goes to it again
    // once the problem is closed.
    if (open && open.problemHoldSeconds === null)
      current.setRemaining(open.rate === 0 ? null : bankLeft(on));
    current.setBalance(points(on.balance));
  }, [on, open, points, turn]);

  // The visit is no longer open under the game. Time up (after the round's
  // grace): play ends now. Any other end: paused and silent under the
  // market's line, and on again with the sound as it was if the visit
  // opens again from it.
  const stop = visitStop(view);
  useEffect(() => {
    const current = kit.current;
    if (!current) return;
    if (stop === "time-up") current.timeUp();
    if (stop === "closed") {
      current.pause("closed");
      current.setSettings({ sound: false });
      flushSave.current?.();
    } else if (current.state().paused.includes("closed")) {
      current.setSettings({ sound: latest.current.sound });
      current.resume("closed");
    }
  }, [stop, turn]);

  // Paused: the bar's button, or the page hidden.
  useEffect(() => {
    const current = kit.current;
    if (!current) return;
    if (held) current.pause("host");
    else current.resume("host");
    if (held) flushSave.current?.();
  }, [held]);
  useEffect(() => {
    const current = kit.current;
    if (!current) return;
    if (visible) current.resume("hidden");
    else current.pause("hidden");
    if (!visible) flushSave.current?.();
  }, [visible, turn]);
  useEffect(() => {
    // Closed under the game, it stays silent until the visit opens again.
    if (kit.current?.state().paused.includes("closed")) return;
    kit.current?.setSettings({ sound: sound.on });
  }, [sound.on]);

  const answerProblem = useCallback(
    (outcome: PracticeOverlayOutcome) => {
      problem?.done(outcome);
      setProblem(null);
    },
    [problem],
  );
  const answerSpend = (yes: boolean) => {
    asking?.answer(yes);
    setAsking(null);
  };
  const price = asking ? (manifest.skus[asking.sku]?.price ?? 0) : 0;

  return (
    <div
      className={styles.game}
      data-game-page={game.id}
      data-phase={phase}
      // The game's declared orientation: on an upright phone a landscape
      // game's screen is turned (Game.module.css, docs/rewards.md "A
      // game's page").
      data-orientation={manifest.orientation}
    >
      <div className={styles.screen} ref={setScreen} data-game-screen>
        <div
          className={styles.bar}
          role="group"
          aria-label="Game"
          data-game-bar
        >
          <div className={styles.time}>
            {open && view.left ? <TimeLeft view={view} /> : null}
          </div>
          <div className={styles.controls}>
            <button
              type="button"
              className={styles.control}
              aria-label={held ? "Play" : "Pause"}
              data-game-pause
              disabled={phase !== "playing"}
              onClick={() => setHeld((was) => !was)}
            >
              {held ? <PlayGlyph /> : <PauseGlyph />}
            </button>
            <button
              type="button"
              className={styles.control}
              aria-label="Sound"
              aria-pressed={sound.on}
              data-game-sound
              onClick={() => sound.set(!sound.on)}
            >
              {sound.on ? <SoundGlyph /> : <MutedGlyph />}
            </button>
            <button
              type="button"
              className={styles.control}
              aria-label="Close"
              data-game-close
              onClick={toArcade}
            >
              <CloseGlyph />
            </button>
          </div>
        </div>
        <div className={styles.stage}>
          <div ref={frame} className={styles.frame} />
          {phase === "loading" ? (
            <div className={styles.cover}>
              <Loading />
            </div>
          ) : null}
          {phase === "failed" ? (
            <GameNotStarted
              onAgain={start.again}
              out="Arcade"
              onOut={toArcade}
            />
          ) : null}
          {held && phase === "playing" ? (
            <div
              className={styles.held}
              data-game-held
              data-scrim=""
              ref={scrimRef}
            >
              <Button variant="primary" onClick={() => setHeld(false)}>
                Play
              </Button>
            </div>
          ) : null}
          {idle && phase === "playing" && stop === null ? (
            // No one touched the game for a while: it is paused, the meter
            // told away. A touch anywhere on the cover plays on.
            <div
              className={styles.held}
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
          {stop !== null ? (
            // The visit closed under the page (time's up, saved elsewhere,
            // away too long, rewards off): the market's own line, with what
            // opens it again or the way back to practice.
            <div className={styles.cover} data-game-closed={stop}>
              {view.refused && view.open ? (
                // An adult turned the game off, and the visit went on
                // elsewhere: the way on is the rest of the arcade.
                <>
                  <p className={styles.coverLine}>
                    That game isn’t in the arcade.
                  </p>
                  <Button variant="primary" onClick={toArcade}>
                    Arcade
                  </Button>
                </>
              ) : (
                <div className={styles.status}>
                  <ClosedVisit view={view} />
                </div>
              )}
            </div>
          ) : null}
        </div>
        <Dialog
          open={!!asking}
          // Escape, or a touch outside it: not now.
          onClose={() => answerSpend(false)}
          title={`Spend ${display ? shownWords(price, display) : ""}?`}
          // Its two buttons are its ways out.
          close={null}
          // Asked inside the game's screen: turned with it. The house's
          // dialog is placed by no transform of its own, so it stands in
          // the middle of that screen whichever way up the screen is.
          container={screen}
          scrimRef={scrimRef}
          className={styles.spend}
        >
          <div className={styles.ask}>
            <Button variant="primary" onClick={() => answerSpend(true)}>
              Spend
            </Button>
            <Button variant="secondary" onClick={() => answerSpend(false)}>
              Not now
            </Button>
          </div>
        </Dialog>
      </div>
      {problem ? (
        // Over the page, never turned: a problem is read upright.
        <PracticeProblemOverlay
          learnerId={learnerId}
          context={{
            kind: "game",
            gameId: game.id,
            sessionId: problem.sessionId,
          }}
          onDone={answerProblem}
        />
      ) : null}
    </div>
  );
}

/** Seconds of the bank the game may still spend: the bank, or the day's
 * limit if nearer. */
function bankLeft(on: RewardsOn): number {
  const limit = on.session?.limitLeftSeconds ?? null;
  return limit === null ? on.balance : Math.min(on.balance, limit);
}
