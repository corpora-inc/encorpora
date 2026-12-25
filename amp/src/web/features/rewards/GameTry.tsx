import { useEffect, useLayoutEffect, useRef } from "react";
import type { z } from "zod";
import type { Save } from "../../../arcade-kit/contract";
import {
  createSession,
  mountGame,
  type ArcadeSession,
  type HostServices,
} from "../../../arcade-kit/host";
import type { GameManifest } from "../../../arcade-kit/manifest";
import type { rewardGameResource } from "../../../rewards/class-contracts";
import { Loading } from "../../ui/Loading";
import { holdScrim } from "../../ui/scrim";
import { CloseGlyph, MutedGlyph, safeArea, SoundGlyph } from "../games/chrome";
import game from "../games/Game.module.css";
import { useGameSound } from "../games/sound";
import { GameNotStarted, GIVE_UP_MS, useGameStart } from "../games/start";
import styles from "./Rewards.module.css";

/** Trying a game, there is no learner: no bank, no problems, no rooms, and
 * nothing is sent to the server. What the game saves lasts until it closes. */
function tryServices(onEnded: () => void): HostServices {
  let save: Save | null = null;
  return {
    askProblem: async () => ({ outcome: "unavailable", secondsAdded: 0 }),
    confirmSpend: async () => false,
    spend: async () => ({ ok: false, code: "unavailable" }),
    award: async () => ({ ok: false, code: "unavailable" }),
    loadSave: async () => save,
    storeSave: async ({ data }) => {
      save = { data, revision: (save?.revision ?? 0) + 1 };
      return { ok: true, revision: save.revision };
    },
    report: () => {},
    joinRoom: async () => null,
    ended: onEnded,
  };
}

export type GameTryProps = {
  game: z.infer<typeof rewardGameResource>;
  /** The same game, read again (features/games/start.tsx). */
  read: () => Promise<z.infer<typeof rewardGameResource>>;
  onClose: () => void;
};

/**
 * A game an adult tries from Settings → Rewards: the child's own game screen
 * (features/games/GameScreen.tsx: its bar, its frame, turned on an upright
 * phone), in the top layer, with no meter and no learner.
 */
export function GameTry({ game: first, read, onClose }: GameTryProps) {
  const start = useGameStart(first.manifest.id, first, read);
  const { phase, turn } = start;
  const { manifest, entry } = start.game;
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const kit = useRef<ArcadeSession | null>(null);
  const sound = useGameSound("adult");
  const latest = useRef({ sound: sound.on, onClose });
  latest.current = { sound: sound.on, onClose };

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    const release = holdScrim(element);
    return () => {
      release();
      element.close();
    };
  }, []);

  useEffect(() => {
    const container = frame.current;
    if (!container) return;
    const session = createSession({
      manifest: manifest as unknown as GameManifest,
      services: tryServices(() => latest.current.onClose()),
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
        hostClock: true,
      },
      avatar: null,
      remaining: null,
      balance: null,
      owned: null,
      saves: manifest.saves === true,
      problems: { enabled: false, cap: null },
      rooms: [],
      onChange: () => {
        if (mounted.connected()) start.connected();
      },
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
    const measure = () =>
      session.setSettings({ safeArea: safeArea(container) });
    const seen = () =>
      document.visibilityState === "visible"
        ? session.resume("hidden")
        : session.pause("hidden");
    window.addEventListener("resize", measure);
    document.addEventListener("visibilitychange", seen);
    seen();
    return () => {
      window.removeEventListener("resize", measure);
      document.removeEventListener("visibilitychange", seen);
      kit.current = null;
      unwatch();
      mounted.dispose();
    };
    // One session for each try at starting, so one for the whole of play;
    // `latest` holds what changes.
  }, [turn]);
  useEffect(() => {
    kit.current?.setSettings({ sound: sound.on });
  }, [sound.on]);

  return (
    <dialog
      ref={dialog}
      className={`${game.game} ${styles.try}`}
      aria-label={manifest.title}
      data-game-try={manifest.id}
      data-phase={phase}
      data-orientation={manifest.orientation}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <div className={game.screen}>
        <div className={game.bar}>
          <h2 className={styles.tryTitle}>{manifest.title}</h2>
          <div className={game.controls}>
            <button
              type="button"
              className={game.control}
              aria-label="Sound"
              aria-pressed={sound.on}
              onClick={() => sound.set(!sound.on)}
            >
              {sound.on ? <SoundGlyph /> : <MutedGlyph />}
            </button>
            <button
              type="button"
              className={game.control}
              aria-label="Close"
              onClick={onClose}
            >
              <CloseGlyph />
            </button>
          </div>
        </div>
        <div className={game.stage}>
          <div ref={frame} className={game.frame} />
          {phase === "loading" ? (
            <div className={game.cover}>
              <Loading />
            </div>
          ) : null}
          {phase === "failed" ? (
            <GameNotStarted onAgain={start.again} out="Close" onOut={onClose} />
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
