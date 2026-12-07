/**
 * AMP's side of the player contract (`src/games/contract.ts`): one framed
 * player, driven from AMP's page.
 *
 * It answers the player's `ready` with the game to start, and from then on
 * sends pause, resume, time-up and exit as the screen asks. It reads only
 * messages from this frame's own window on the opaque origin, and only
 * messages the contract parses; anything else is ignored and logged once.
 *
 * Commands given before the player is ready are not lost: the latest pause or
 * time-up is sent right after `start`, so a game that loads while the screen
 * is already paused (a sheet open, time just up) never runs a frame.
 * After time-up nothing resumes the game, and after exit nothing more is sent.
 */
import {
  fromPlayer,
  hostMessage,
  parseFrameMessage,
  type GameSettings,
  type HostMessage,
  type MessageSource,
  type StartGame,
} from "./contract";

/** The little of a window the host needs: where messages arrive. */
export type MessageTarget = {
  addEventListener(
    type: "message",
    listener: (event: MessageSource & { data: unknown }) => void,
  ): void;
  removeEventListener(
    type: "message",
    listener: (event: MessageSource & { data: unknown }) => void,
  ): void;
};
/** The player frame's window, as far as the host writes to it. */
export type PlayerWindow = {
  postMessage(message: HostMessage, targetOrigin: string): void;
};

export type PlayerEvents = {
  /** The game is connected and running in its frame. */
  onStarted?: () => void;
  /** The game said it finished, or the child quit it from inside. */
  onEnded?: (reason: "finished" | "quit") => void;
  /** The player could not start the game. `reason` is for the log. */
  onFailed?: (reason: string) => void;
};

export type PlayerHost = {
  pause(): void;
  resume(): void;
  /** Stops the game for good: it stays paused, and resume does nothing. */
  timeUp(): void;
  /** Takes the game down. Nothing is sent after it. */
  exit(): void;
  /** Stops listening. Sends exit first if the player was started. */
  dispose(): void;
};

export function connectPlayer(options: {
  /** Where the player's messages arrive (AMP's window). */
  target: MessageTarget;
  /** The player frame's window, once it exists. */
  frame: () => PlayerWindow | null;
  game: StartGame;
  settings: GameSettings;
  events?: PlayerEvents;
}): PlayerHost {
  const { target, game, settings, events = {} } = options;
  let ready = false;
  let paused = false;
  let over = false;
  let exited = false;
  let warned = false;

  // `*`: the player's origin is opaque, so no origin can be named. The
  // message carries nothing private; only this frame's window receives it.
  const send = (message: HostMessage) => {
    if (exited) return;
    options.frame()?.postMessage(message, "*");
  };

  const listener = (event: MessageSource & { data: unknown }) => {
    if (exited || !fromPlayer(event, options.frame())) return;
    const message = parseFrameMessage(event.data);
    if (!message) {
      if (!warned) console.error("[amp-games] ignored a message from the player that is not the contract");
      warned = true;
      return;
    }
    switch (message.type) {
      case "ready":
        if (ready) return;
        ready = true;
        send(hostMessage.start(game, settings));
        if (over) send(hostMessage.timeUp());
        else if (paused) send(hostMessage.pause());
        return;
      case "started":
        events.onStarted?.();
        return;
      case "ended":
        events.onEnded?.(message.reason);
        return;
      case "failed":
        console.error(`[amp-games] ${game.id} did not start: ${message.reason}`);
        events.onFailed?.(message.reason);
        return;
    }
  };
  target.addEventListener("message", listener);

  const exit = () => {
    if (exited) return;
    if (ready) send(hostMessage.exit());
    exited = true;
  };
  return {
    pause() {
      if (over || paused) return;
      paused = true;
      if (ready) send(hostMessage.pause());
    },
    resume() {
      if (over || !paused) return;
      paused = false;
      if (ready) send(hostMessage.resume());
    },
    timeUp() {
      if (over) return;
      over = true;
      if (ready) send(hostMessage.timeUp());
    },
    exit,
    dispose() {
      exit();
      target.removeEventListener("message", listener);
    },
  };
}
