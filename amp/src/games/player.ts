/**
 * A game's player: the document AMP frames, which frames the game.
 *
 * It runs on an opaque origin (AMP's frame is `sandbox="allow-scripts"`), so
 * it holds nothing of AMP's: no session, no learner, no storage. It frames
 * the staged pack one level deeper with Dynawalla's own mount
 * (`dynawalla-app/src/packs/frame.ts`) and answers the pack protocol with
 * Dynawalla's own bridge and item service, the code the Dynawalla app runs.
 * The game is unchanged; this is the host it expects.
 *
 * What differs from the Dynawalla app, on purpose:
 *
 * - Answers in a game are play, not AMP practice. The item service judges
 *   them for the game and records nothing anywhere; its ladder lives as long
 *   as this page.
 * - Nothing persists. A pack's `storage` is a map that ends with the page.
 * - No haptics and no host cue sounds: a browser frame has no motor, and the
 *   games make their own sound.
 *
 * AMP's page drives it through `src/games/contract.ts`: start one game,
 * pause, resume, time-up (pause for good), exit (take the game down).
 *
 * Built by `scripts/build-games.ts` (esbuild, one file), never by AMP's Vite
 * build: none of this is in AMP's own bundle.
 */
import type {
  Capability,
  Settings,
} from "../../../dynawalla/packs/sdk/src/index.ts";
import {
  CAPABILITY_IDS,
  isNativeBacked,
} from "../../../dynawalla/packs/sdk/src/index.ts";
import type { HostServices } from "../../../dynawalla/dynawalla-app/src/packs/bridge.ts";
import { mountPack } from "../../../dynawalla/dynawalla-app/src/packs/frame.ts";
import type { MountedPack } from "../../../dynawalla/dynawalla-app/src/packs/frame.ts";
import { createItemService } from "../../../dynawalla/dynawalla-app/src/packs/items.ts";
import {
  frameMessage,
  fromHost,
  parseHostMessage,
  type FrameMessage,
  type GameSettings,
  type StartGame,
} from "./contract";

/** What this host is, as the pack's handshake reports it. */
const HOST_VERSION = "0.1.0-amp";

const origin = location.origin;
const say = (message: FrameMessage) => {
  // To AMP's page only: the player's own address names its origin.
  window.parent.postMessage(message, origin);
};

/** Granted, and answered here (nothing native). */
function grantsFor(game: StartGame): Capability[] {
  return CAPABILITY_IDS.filter(
    (capability) =>
      game.capabilities.includes(capability) && !isNativeBacked(capability),
  );
}

function seed(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function servicesFor(
  game: StartGame,
  settings: GameSettings,
  onConnect: () => void,
): HostServices {
  const items = createItemService({ profileId: seed(), record: () => {} });
  const stored = new Map<string, string>();
  const granted = grantsFor(game);
  const current: Settings = {
    locale: "en",
    reducedMotion: settings.reducedMotion,
    quality: "medium",
    textScale: 1,
    colorScheme: "dark",
    sound: true,
    haptics: false,
    safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
  };
  let connected = false;
  return {
    nextItem: (input) => Promise.resolve(items.next(input)),
    judge: (input) => Promise.resolve(items.judge(input)),
    skip: (input) => {
      items.skip(input.itemId);
      return Promise.resolve();
    },
    reveal: (input) => Promise.resolve(items.reveal(input.itemId)),
    learnerSummary: () => Promise.resolve(items.summary()),
    haptic: () => Promise.resolve(),
    sound: () => Promise.resolve(),
    milestone: () => Promise.resolve(),
    storage: {
      get: ({ key }) => Promise.resolve(stored.get(key) ?? null),
      set: ({ key, value }) => {
        stored.set(key, value);
        return Promise.resolve();
      },
      remove: ({ key }) => {
        stored.delete(key);
        return Promise.resolve();
      },
      keys: () => Promise.resolve([...stored.keys()].sort()),
    },
    sensors: { orientation: () => Promise.resolve(null) },
    available: () => granted,
    progress: () => {},
    end: ({ reason }) => say(frameMessage.ended(reason)),
    transition: () => {},
    // Read once, at the handshake: the moment the pack is connected.
    settings: () => {
      if (!connected) {
        connected = true;
        onConnect();
      }
      return current;
    },
  };
}

let mounted: MountedPack | null = null;
let started = false;
let over = false;

function start(game: StartGame, settings: GameSettings) {
  if (started) return;
  started = true;
  const stage = document.getElementById("stage");
  if (!stage) {
    say(frameMessage.failed("The player has no stage."));
    return;
  }
  mounted = mountPack({
    container: stage,
    packId: game.packId,
    entryUrl: game.entry,
    granted: grantsFor(game),
    services: servicesFor(game, settings, () => say(frameMessage.started())),
    hostVersion: HOST_VERSION,
    title: game.title,
    onError: (reason) => {
      console.error(`[amp-games] ${game.id}: ${reason}`);
      say(frameMessage.failed(reason));
    },
  });
}

window.addEventListener("message", (event) => {
  if (!fromHost(event, window.parent, origin)) return;
  const message = parseHostMessage(event.data);
  if (!message) {
    console.error("[amp-games] ignored a message that is not the contract");
    return;
  }
  switch (message.type) {
    case "start":
      start(message.game, message.settings);
      return;
    case "pause":
      mounted?.send("pause");
      return;
    case "resume":
      // Time that is up stays up: nothing resumes it.
      if (!over) mounted?.send("resume");
      return;
    case "time-up":
      over = true;
      mounted?.send("pause");
      return;
    case "exit":
      mounted?.dispose();
      mounted = null;
      return;
  }
});

say(frameMessage.ready());
