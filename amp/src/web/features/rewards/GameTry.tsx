import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
import { Button } from "../../ui/Button";
import { Loading } from "../../ui/Loading";
import { holdScrim } from "../../ui/scrim";
import { CloseGlyph, MutedGlyph, safeArea, SoundGlyph } from "../games/chrome";
import game from "../games/Game.module.css";
import { useGameSound } from "../games/sound";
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
  onClose: () => void;
};

/**
 * A game an adult tries from Settings → Rewards: the child's own game screen
 * (features/games/GameScreen.tsx: its bar, its frame, turned on an upright
 * phone), in the top layer, with no meter and no learner.
 */
export function GameTry({ game: { manifest, entry }, onClose }: GameTryProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const kit = useRef<ArcadeSession | null>(null);
  const [phase, setPhase] = useState<"loading" | "playing" | "failed">(
    "loading",
  );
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
        if (mounted.connected()) setPhase("playing");
      },
    });
    const mounted = mountGame({
      container,
      src: entry,
      title: manifest.title,
      session,
      onError: (reason) => {
        console.error(`[arcade] ${manifest.id} did not start: ${reason}`);
        setPhase("failed");
      },
    });
    kit.current = session;
    const measure = () =>
      session.setSettings({ safeArea: safeArea(container) });
    const seen = () =>
      document.visibilityState === "visible"
        ? session.resume("hidden")
        : session.pause("hidden");
    window.addEventListener("resize", measure);
    document.addEventListener("visibilitychange", seen);
    return () => {
      window.removeEventListener("resize", measure);
      document.removeEventListener("visibilitychange", seen);
      kit.current = null;
      mounted.dispose();
    };
    // One session for the game's life; `latest` holds what changes.
  }, [entry]);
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
            <div className={game.cover}>
              <p className={game.coverLine}>This game didn’t start.</p>
              <Button variant="primary" onClick={onClose}>
                Close
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
