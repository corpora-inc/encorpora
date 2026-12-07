/**
 * The contract between AMP's page and a game's player frame
 * (docs/rewards.md, "Games").
 *
 * AMP frames the player (`src/games/player.ts`) with `sandbox="allow-scripts"`
 * and no `allow-same-origin`, so the player runs on an opaque origin: no
 * cookies, no storage, no reach into AMP's page. The player frames the game's
 * pack one level deeper and speaks Dynawalla's pack protocol to it. This file
 * is the whole surface between AMP and the player, imported by both sides:
 *
 *   AMP → player   start (which game), pause, resume, time-up, exit
 *   player → AMP   ready, started, ended (the game finished or quit), failed
 *
 * Every message is plain data with `contract` and `type`. Each side checks
 * where a message came from before it reads it: AMP accepts only its own
 * frame's window on the opaque origin (`"null"`); the player accepts only its
 * parent window on the origin its own address names. AMP posts to the player
 * with target origin `"*"`, since no origin names an opaque one; it posts
 * only to its own frame's window, and nothing it says is secret. The player
 * posts to its own address's origin, which is AMP's. Nothing here carries the
 * learner, the balance or the time left: the server decides the time, and
 * AMP's page tells the player only when to stop.
 */

export const CONTRACT = "amp-games/1";

/** Where staged games live. The player frames nothing else. */
const ENTRY = /^\/games\/[a-f0-9]{12}\/[a-z][a-z0-9.-]{0,99}\/pack\.html$/;
const ID = /^[a-z][a-z0-9-]{0,63}$/;
const PACK_ID = /^[a-z][a-z0-9.-]{0,99}$/;
const CAPABILITY = /^[a-z][a-z.]{0,39}$/;

export type StartGame = {
  /** AMP's id for the game (`src/games/shelf.ts`). */
  readonly id: string;
  /** The pack's own id, which the pack is connected as. */
  readonly packId: string;
  /** The staged pack's entry, a path under `/games/`. */
  readonly entry: string;
  /** What the pack's manifest declares; the player grants exactly these. */
  readonly capabilities: readonly string[];
  /** The frame's accessible name. */
  readonly title: string;
};

export type GameSettings = {
  readonly reducedMotion: boolean;
};

export type HostMessage =
  | {
      readonly contract: typeof CONTRACT;
      readonly type: "start";
      readonly game: StartGame;
      readonly settings: GameSettings;
    }
  | {
      readonly contract: typeof CONTRACT;
      readonly type: "pause" | "resume" | "time-up" | "exit";
    };

export type FrameMessage =
  | { readonly contract: typeof CONTRACT; readonly type: "ready" | "started" }
  | {
      readonly contract: typeof CONTRACT;
      readonly type: "ended";
      readonly reason: "finished" | "quit";
    }
  | {
      readonly contract: typeof CONTRACT;
      readonly type: "failed";
      /** A developer's words, for the log. Never shown to a child. */
      readonly reason: string;
    };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const keysAre = (value: Record<string, unknown>, keys: readonly string[]) => {
  const own = Object.keys(value);
  return own.length === keys.length && own.every((key) => keys.includes(key));
};

/** A start's game, or null if any part of it is not what a staged game is. */
export function parseStartGame(value: unknown): StartGame | null {
  if (!isRecord(value)) return null;
  if (!keysAre(value, ["id", "packId", "entry", "capabilities", "title"]))
    return null;
  const { id, packId, entry, capabilities, title } = value;
  if (typeof id !== "string" || !ID.test(id)) return null;
  if (typeof packId !== "string" || !PACK_ID.test(packId)) return null;
  if (typeof entry !== "string" || !ENTRY.test(entry)) return null;
  if (
    !Array.isArray(capabilities) ||
    capabilities.length > 16 ||
    !capabilities.every(
      (capability) =>
        typeof capability === "string" && CAPABILITY.test(capability),
    )
  )
    return null;
  if (typeof title !== "string" || title.length < 1 || title.length > 80)
    return null;
  return { id, packId, entry, capabilities: [...capabilities], title };
}

/** A message from AMP's page, or null. The player reads nothing else. */
export function parseHostMessage(data: unknown): HostMessage | null {
  if (!isRecord(data) || data.contract !== CONTRACT) return null;
  switch (data.type) {
    case "start": {
      if (!keysAre(data, ["contract", "type", "game", "settings"])) return null;
      const game = parseStartGame(data.game);
      const settings = data.settings;
      if (
        !game ||
        !isRecord(settings) ||
        !keysAre(settings, ["reducedMotion"]) ||
        typeof settings.reducedMotion !== "boolean"
      )
        return null;
      return {
        contract: CONTRACT,
        type: "start",
        game,
        settings: { reducedMotion: settings.reducedMotion },
      };
    }
    case "pause":
    case "resume":
    case "time-up":
    case "exit":
      return keysAre(data, ["contract", "type"])
        ? { contract: CONTRACT, type: data.type }
        : null;
    default:
      return null;
  }
}

/** A message from the player, or null. AMP's page reads nothing else. */
export function parseFrameMessage(data: unknown): FrameMessage | null {
  if (!isRecord(data) || data.contract !== CONTRACT) return null;
  switch (data.type) {
    case "ready":
    case "started":
      return keysAre(data, ["contract", "type"])
        ? { contract: CONTRACT, type: data.type }
        : null;
    case "ended":
      return keysAre(data, ["contract", "type", "reason"]) &&
        (data.reason === "finished" || data.reason === "quit")
        ? { contract: CONTRACT, type: "ended", reason: data.reason }
        : null;
    case "failed":
      return keysAre(data, ["contract", "type", "reason"]) &&
        typeof data.reason === "string"
        ? {
            contract: CONTRACT,
            type: "failed",
            reason: data.reason.slice(0, 300),
          }
        : null;
    default:
      return null;
  }
}

/** What a message event needs to be judged by where it came from. */
export type MessageSource = {
  readonly source: unknown;
  readonly origin: string;
};

/**
 * Whether AMP's page should read a message: it came from this player frame's
 * window, and that window is on an opaque origin (`"null"`), which is what a
 * frame sandboxed without `allow-same-origin` always is. A frame that somehow
 * had AMP's own origin would not be sandboxed, so it is refused too.
 */
export function fromPlayer(event: MessageSource, frame: unknown): boolean {
  return frame != null && event.source === frame && event.origin === "null";
}

/**
 * Whether the player should read a message: it came from its parent window,
 * on the origin the player's own address names (AMP serves the player, so
 * its page has the same origin as the player's address).
 */
export function fromHost(
  event: MessageSource,
  parent: unknown,
  origin: string,
): boolean {
  return (
    parent != null &&
    event.source === parent &&
    origin !== "null" &&
    event.origin === origin
  );
}

export const hostMessage = {
  start: (game: StartGame, settings: GameSettings): HostMessage => ({
    contract: CONTRACT,
    type: "start",
    game,
    settings,
  }),
  pause: (): HostMessage => ({ contract: CONTRACT, type: "pause" }),
  resume: (): HostMessage => ({ contract: CONTRACT, type: "resume" }),
  timeUp: (): HostMessage => ({ contract: CONTRACT, type: "time-up" }),
  exit: (): HostMessage => ({ contract: CONTRACT, type: "exit" }),
};

export const frameMessage = {
  ready: (): FrameMessage => ({ contract: CONTRACT, type: "ready" }),
  started: (): FrameMessage => ({ contract: CONTRACT, type: "started" }),
  ended: (reason: "finished" | "quit"): FrameMessage => ({
    contract: CONTRACT,
    type: "ended",
    reason,
  }),
  failed: (reason: string): FrameMessage => ({
    contract: CONTRACT,
    type: "failed",
    reason: reason.slice(0, 300),
  }),
};
