/**
 * The contract between AMP's page and a game's player (src/games/contract.ts)
 * and AMP's side of it (src/games/host.ts): each side reads only its own
 * frame's messages, only in the contract's shape, and the host's commands
 * keep their meaning whatever order the player and the screen arrive in.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  CONTRACT,
  frameMessage,
  fromHost,
  fromPlayer,
  hostMessage,
  parseFrameMessage,
  parseHostMessage,
  parseStartGame,
  type HostMessage,
  type StartGame,
} from "../src/games/contract";
import { connectPlayer, type MessageTarget } from "../src/games/host";
import staged from "../src/games/staged.json";
import { shelf } from "../src/games/shelf";

const game: StartGame = {
  id: "math-ninja",
  packId: "dynawalla.slice",
  entry: "/games/0123456789ab/dynawalla.slice/pack.html",
  capabilities: ["items", "items.reveal", "haptics"],
  title: "Math Ninja",
};

test("a start names a staged game and nothing else", () => {
  assert.deepEqual(parseStartGame(game), game);
  for (const entry of [
    "https://evil.example/games/0123456789ab/x/pack.html",
    "//evil.example/games/0123456789ab/x/pack.html",
    "/games/0123456789ab/dynawalla.slice/../../api/pack.html",
    "/games/0123456789ab/dynawalla.slice/index.html",
    "/games/0123/dynawalla.slice/pack.html",
    "javascript:alert(1)",
    "/api/v1/learners",
  ])
    assert.equal(parseStartGame({ ...game, entry }), null, entry);
  assert.equal(parseStartGame({ ...game, extra: 1 }), null);
  assert.equal(parseStartGame({ ...game, capabilities: ["items", 4] }), null);
  assert.equal(parseStartGame({ ...game, title: "" }), null);
  assert.equal(parseStartGame({ ...game, id: "Math Ninja" }), null);
});

test("every staged shelf game is a start the player accepts", () => {
  for (const entry of shelf) {
    const built = (staged.games as Record<string, { packId: string; entry: string; capabilities: string[] }>)[entry.id];
    assert.ok(built, `${entry.id} is staged`);
    assert.ok(
      parseStartGame({
        id: entry.id,
        packId: built.packId,
        entry: built.entry,
        capabilities: built.capabilities,
        title: entry.title,
      }),
      entry.id,
    );
  }
});

test("host messages parse only in the contract's shape", () => {
  const start = hostMessage.start(game, { reducedMotion: true });
  assert.deepEqual(parseHostMessage(start), start);
  for (const make of [
    hostMessage.pause,
    hostMessage.resume,
    hostMessage.timeUp,
    hostMessage.exit,
  ])
    assert.deepEqual(parseHostMessage(make()), make());
  assert.equal(parseHostMessage({ ...hostMessage.pause(), contract: "amp-games/0" }), null);
  assert.equal(parseHostMessage({ contract: CONTRACT, type: "navigate", to: "/" }), null);
  assert.equal(parseHostMessage({ ...hostMessage.pause(), extra: true }), null);
  assert.equal(
    parseHostMessage({ ...start, settings: { reducedMotion: "yes" } }),
    null,
  );
  assert.equal(parseHostMessage(null), null);
  assert.equal(parseHostMessage("pause"), null);
});

test("frame messages parse only in the contract's shape", () => {
  for (const message of [
    frameMessage.ready(),
    frameMessage.started(),
    frameMessage.ended("finished"),
    frameMessage.ended("quit"),
    frameMessage.failed("no stage"),
  ])
    assert.deepEqual(parseFrameMessage(message), message);
  assert.equal(
    parseFrameMessage({ contract: CONTRACT, type: "ended", reason: "won" }),
    null,
  );
  assert.equal(
    parseFrameMessage({ contract: CONTRACT, type: "balance", points: 999 }),
    null,
  );
  const long = parseFrameMessage({
    contract: CONTRACT,
    type: "failed",
    reason: "x".repeat(5000),
  });
  assert.equal(long?.type === "failed" && long.reason.length, 300);
});

test("each side reads only its own counterpart's window, on the right origin", () => {
  const frame = {};
  const parent = {};
  assert.equal(fromPlayer({ source: frame, origin: "null" }, frame), true);
  // Another window, or a frame that is not sandboxed (a real origin).
  assert.equal(fromPlayer({ source: {}, origin: "null" }, frame), false);
  assert.equal(
    fromPlayer({ source: frame, origin: "https://amp.corpora.inc" }, frame),
    false,
  );
  assert.equal(fromPlayer({ source: null, origin: "null" }, null), false);
  const amp = "https://amp.corpora.inc";
  assert.equal(fromHost({ source: parent, origin: amp }, parent, amp), true);
  assert.equal(
    fromHost({ source: parent, origin: "https://evil.example" }, parent, amp),
    false,
  );
  assert.equal(fromHost({ source: {}, origin: amp }, parent, amp), false);
  assert.equal(fromHost({ source: parent, origin: "null" }, parent, "null"), false);
});

/** A window that collects what is posted to it, and AMP's window. */
function fixture() {
  const sent: { message: HostMessage; origin: string }[] = [];
  const frame = {
    postMessage: (message: HostMessage, origin: string) =>
      sent.push({ message, origin }),
  };
  type Listener = Parameters<MessageTarget["addEventListener"]>[1];
  const listeners = new Set<Listener>();
  const target: MessageTarget = {
    addEventListener: (_type, listener) => listeners.add(listener),
    removeEventListener: (_type, listener) => listeners.delete(listener),
  };
  const fromFrame = (data: unknown, source: unknown = frame, origin = "null") => {
    for (const listener of listeners) listener({ source, origin, data });
  };
  return { sent, frame, target, fromFrame, listeners };
}
const types = (sent: { message: HostMessage }[]) =>
  sent.map(({ message }) => message.type);

test("the host starts the game when the player is ready, once", () => {
  const f = fixture();
  const events: string[] = [];
  connectPlayer({
    target: f.target,
    frame: () => f.frame,
    game,
    settings: { reducedMotion: false },
    events: {
      onStarted: () => events.push("started"),
      onEnded: (reason) => events.push(`ended:${reason}`),
      onFailed: (reason) => events.push(`failed:${reason}`),
    },
  });
  assert.equal(f.sent.length, 0);
  f.fromFrame(frameMessage.ready());
  f.fromFrame(frameMessage.ready());
  assert.deepEqual(types(f.sent), ["start"]);
  // To an opaque origin, which no origin names.
  assert.equal(f.sent[0]!.origin, "*");
  f.fromFrame(frameMessage.started());
  f.fromFrame(frameMessage.ended("finished"));
  f.fromFrame(frameMessage.failed("no stage"));
  assert.deepEqual(events, ["started", "ended:finished", "failed:no stage"]);
});

test("the host ignores other windows, real origins and messages off the contract", () => {
  const f = fixture();
  const errors: unknown[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => errors.push(args);
  try {
    connectPlayer({
      target: f.target,
      frame: () => f.frame,
      game,
      settings: { reducedMotion: false },
    });
    f.fromFrame(frameMessage.ready(), {});
    f.fromFrame(frameMessage.ready(), f.frame, "https://amp.corpora.inc");
    f.fromFrame({ contract: CONTRACT, type: "ready", more: 1 });
    f.fromFrame({ type: "ready" });
    assert.deepEqual(f.sent, []);
    // Said once, not per message.
    assert.equal(errors.length, 1);
  } finally {
    console.error = original;
  }
});

test("pause, resume and time-up reach a started game, and time-up is final", () => {
  const f = fixture();
  const host = connectPlayer({
    target: f.target,
    frame: () => f.frame,
    game,
    settings: { reducedMotion: false },
  });
  f.fromFrame(frameMessage.ready());
  host.pause();
  host.pause();
  host.resume();
  host.resume();
  host.timeUp();
  host.resume();
  host.pause();
  host.timeUp();
  assert.deepEqual(types(f.sent), ["start", "pause", "resume", "time-up"]);
});

test("a pause or time-up given before the player is ready follows the start", () => {
  const paused = fixture();
  const a = connectPlayer({
    target: paused.target,
    frame: () => paused.frame,
    game,
    settings: { reducedMotion: false },
  });
  a.pause();
  paused.fromFrame(frameMessage.ready());
  assert.deepEqual(types(paused.sent), ["start", "pause"]);

  const up = fixture();
  const b = connectPlayer({
    target: up.target,
    frame: () => up.frame,
    game,
    settings: { reducedMotion: false },
  });
  b.pause();
  b.timeUp();
  up.fromFrame(frameMessage.ready());
  assert.deepEqual(types(up.sent), ["start", "time-up"]);
});

test("exit is the last word, and dispose stops listening", () => {
  const f = fixture();
  const host = connectPlayer({
    target: f.target,
    frame: () => f.frame,
    game,
    settings: { reducedMotion: false },
  });
  f.fromFrame(frameMessage.ready());
  host.dispose();
  host.pause();
  host.exit();
  f.fromFrame(frameMessage.ready());
  assert.deepEqual(types(f.sent), ["start", "exit"]);
  assert.equal(f.listeners.size, 0);

  // A player that never said ready is told nothing at all.
  const silent = fixture();
  connectPlayer({
    target: silent.target,
    frame: () => silent.frame,
    game,
    settings: { reducedMotion: false },
  }).dispose();
  assert.deepEqual(silent.sent, []);
});
