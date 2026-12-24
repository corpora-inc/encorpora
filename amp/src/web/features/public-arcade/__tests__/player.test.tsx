import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ArcadeSession, MountOptions } from "../../../../arcade-kit/host";
import type { GameManifest } from "../../../../arcade-kit/manifest";
import { SCHEDULES, type Schedule } from "../../../../public-arcade/schedule";
import { GamePlayer, minutesLeft } from "../GamePlayer";
import { freeLeftNow, keptSave, playedFree } from "../kept";

/* The day's ladder (docs/public-arcade.md), on the kit's own session: only
   the frame is made up. A game's messages are the kit's requests. */

const {
  line: { everySeconds: ASK_EVERY_SECONDS },
  pauseAtSeconds: ASK_PAUSE_AT_SECONDS,
  stopAtSeconds: FREE_PLAY_SECONDS,
  lastRoundSeconds: LAST_ROUND_SECONDS,
} = SCHEDULES.eachMinute;

let session: ArcadeSession;
vi.mock("../../../../arcade-kit/host", async (original) => ({
  ...(await original<typeof import("../../../../arcade-kit/host")>()),
  mountGame: (options: MountOptions) => {
    session = options.session;
    return {
      frame: document.createElement("iframe"),
      connected: () => session.state().connected,
      dispose: () => session.dispose(),
    };
  },
}));

const manifest = {
  id: "canyon",
  title: "Canyon",
  play: "levels",
  orientation: "any",
  saves: true,
  skus: {},
  awards: {},
  problems: [],
  events: {},
  multiplayer: "none",
  burn: "standard",
} as unknown as GameManifest;

const counted: { what: string; ask?: string }[] = [];
const sent: string[] = [];
let id = 0;
const say = (method: string, params: object = {}) =>
  act(async () => {
    const reply = await session.handle({ id: ++id, method, params });
    expect(reply).toMatchObject({ ok: true });
  });
const play = (seconds: number) =>
  act(async () => void (await vi.advanceTimersByTimeAsync(seconds * 1000)));
const asked = () => counted.filter(({ what }) => what === "asked").map(({ ask }) => ask);
const over = () => document.querySelector("[data-arcade-ask]")?.getAttribute("data-arcade-ask");
const bar = () => document.querySelector("[data-arcade-bar]")?.getAttribute("data-arcade-bar");

async function open(schedule: Schedule = SCHEDULES.eachMinute) {
  render(
    <GamePlayer manifest={manifest} entry="/game" picture="/card" earns schedule={schedule} onClose={() => {}} />,
  );
  if (freeLeftNow() <= 0) return;
  await act(async () => {
    session.open({
      postMessage: (message: { event?: string }) => void (message.event && sent.push(message.event)),
      start() {},
      close() {},
    } as unknown as MessagePort);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 22, 12) });
  localStorage.clear();
  counted.length = sent.length = 0;
  document.documentElement.removeAttribute("data-ask");
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", async (_: string, init: { body: string }) => {
    counted.push(JSON.parse(init.body) as { what: string; ask?: string });
    return new Response(null, { status: 204 });
  });
  // The page's own links, which the asks lead to (public-arcade/pages.tsx).
  document.body.innerHTML = ["plans", "funds", "study"]
    .map((way) => `<a href="/${way}" data-arcade-way="${way}"></a>`)
    .join("");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("a line for the grown-up each minute, and play goes on under it", async () => {
  await open();
  await say("round.begin");
  await play(ASK_EVERY_SECONDS - 1);
  expect(asked()).toEqual([]);
  expect(bar()).toBe("");
  await play(2);
  expect(asked()).toHaveLength(1);
  expect(bar()).toBe(asked()[0]);
  const link = screen.getByRole("link", { name: "Make a free account" });
  expect(link.getAttribute("href")).toBe("/sign-up#from-games");
  expect(link.getAttribute("target")).toBe("_blank");
  expect(session.state().paused).toEqual([]);
  await play(ASK_EVERY_SECONDS);
  expect(asked()).toHaveLength(2);
  expect(screen.getByRole("link", { name: "Plans and prices" }).getAttribute("href")).toBe("/plans");
  expect(over()).toBeUndefined();
});

test("a keyboard on the line's link keeps its place when the line changes", async () => {
  await open();
  await say("round.begin");
  await play(ASK_EVERY_SECONDS + 1);
  const link = screen.getByRole("link", { name: "Make a free account" });
  link.focus();
  await play(ASK_EVERY_SECONDS);
  const next = screen.getByRole("link", { name: "Plans and prices" });
  expect(next).toBe(link);
  expect(document.activeElement).toBe(next);
});

test("the quiet schedule: one line that stays, the same pause and the same end", async () => {
  await open(SCHEDULES.quiet);
  expect(bar()).toBe("account-earns");
  await say("round.begin");
  await play(ASK_PAUSE_AT_SECONDS + 1);
  await say("round.end");
  await play(3);
  expect(over()).toBe("halfway");
  act(() => screen.getByRole("button", { name: "Keep playing" }).click());
  await play(FREE_PLAY_SECONDS - ASK_PAUSE_AT_SECONDS);
  expect(over()).toBe("limit");
  expect(asked()).toEqual(["account-earns", "halfway", "limit"]);
});

test("one ask pauses play, once its time has come and the round has ended", async () => {
  playedFree(ASK_PAUSE_AT_SECONDS - 5);
  await open();
  await say("round.begin");
  await play(20);
  expect(over(), "never inside a round").toBeUndefined();
  await say("round.end");
  await play(4);
  expect(over()).toBe("halfway");
  expect(session.state().paused).toEqual(["closed"]);
  act(() => screen.getByRole("button", { name: "Keep playing" }).click());
  expect(session.state().paused).toEqual([]);
  await say("round.begin");
  await say("round.end");
  await play(5);
  expect(over(), "once").toBeUndefined();
});

test("ten minutes is the end: a round that goes on is stopped, and can still save", async () => {
  playedFree(FREE_PLAY_SECONDS - 10);
  await open();
  await say("round.begin");
  await play(10 + LAST_ROUND_SECONDS - 1);
  expect(sent).not.toContain("time-up");
  expect(over()).toBeUndefined();
  await play(1.5);
  expect(sent).toContain("time-up");
  expect(over(), "the game's own ending is seen first").toBeUndefined();
  await say("save.store", { data: { best: 4 }, revision: 0 });
  await say("round.end", { score: 4 });
  await play(3);
  expect(over()).toBe("limit");
  expect(keptSave("canyon")?.data).toEqual({ best: 4 });
  expect(bar(), "the last screen says it all").toBe("");
  for (const [name, href] of [
    ["Make a free account", "/sign-up#from-games"],
    ["Plans and prices", "/plans"],
    ["Pay with ESA funds", "/funds"],
    ["Join the study", "/study"],
    ["Sign in", "/sign-in#from-games"],
  ] as const)
    expect(screen.getByRole("link", { name }).getAttribute("href")).toBe(href);
  screen.getByRole("button", { name: "Done" });
  expect(freeLeftNow()).toBe(0);
});

test("a game that never ends its round is covered all the same", async () => {
  playedFree(FREE_PLAY_SECONDS - 1);
  await open();
  await say("round.begin");
  await play(1 + LAST_ROUND_SECONDS + 4);
  expect(over()).toBe("limit");
});

test("with no round open, the end is at once; the same day, no game loads", async () => {
  playedFree(FREE_PLAY_SECONDS - 2);
  await open();
  await play(2.5);
  expect(over()).toBe("limit");
  cleanup();
  session = undefined as unknown as ArcadeSession;
  await open();
  expect(over()).toBe("limit");
  expect(session).toBeUndefined();
});

/* An ask is for the grown-up, and leads to upright pages: it is the page's
   own, over the whole player, never inside the screen a landscape game's
   page turns on an upright phone (features/games/Game.module.css). What it
   covers is out of reach while it is up. `npm run test:public-arcade-ui`
   measures it in a browser. */
test("an ask is outside the screen that turns, which is out of reach under it", async () => {
  const turns = () => document.querySelector<HTMLElement>("[data-game-screen]")!;
  const upright = (kind: string) => {
    const ask = document.querySelector<HTMLElement>(`[data-arcade-ask=${kind}]`)!;
    expect(ask.closest("[data-game-screen]"), `${kind}: not in the turned screen`).toBeNull();
    expect(ask.closest("[data-game-page]"), `${kind}: in the player`).not.toBeNull();
    // The house's dialog: it holds the focus while it is up.
    expect(ask.getAttribute("role")).toBe("dialog");
    expect(ask.contains(document.activeElement), `${kind}: the focus is in it`).toBe(true);
    expect(turns().hasAttribute("inert"), `${kind}: the bar and the game are out of reach`).toBe(true);
  };
  playedFree(ASK_PAUSE_AT_SECONDS - 5);
  render(
    <GamePlayer
      manifest={{ ...manifest, orientation: "landscape" }}
      entry="/game"
      picture="/card"
      earns
      schedule={SCHEDULES.eachMinute}
      onClose={() => {}}
    />,
  );
  await act(async () => {
    session.open({ postMessage() {}, start() {}, close() {} } as unknown as MessagePort);
  });
  expect(turns().hasAttribute("inert")).toBe(false);
  await say("round.begin");
  await play(10);
  await say("round.end");
  await play(4);
  upright("halfway");
  act(() => screen.getByRole("button", { name: "Keep playing" }).click());
  expect(turns().hasAttribute("inert"), "play goes on").toBe(false);
  await play(FREE_PLAY_SECONDS - ASK_PAUSE_AT_SECONDS);
  upright("limit");
  // The same day: the last screen at once, over the game's picture.
  cleanup();
  await open();
  upright("limit");
});

test("a browser signed in to AMP gets no line and no pause, and its last ask is practice", async () => {
  document.documentElement.setAttribute("data-ask", "member");
  await open();
  await say("round.begin");
  await play(ASK_PAUSE_AT_SECONDS + 5);
  await say("round.end");
  await play(5);
  expect(asked()).toEqual([]);
  expect(bar()).toBeUndefined();
  await play(FREE_PLAY_SECONDS);
  expect(asked()).toEqual(["member"]);
  screen.getByRole("link", { name: "Practice in AMP" });
  expect(screen.queryByRole("link", { name: "Plans and prices" })).toBeNull();
});

test("the time left is said in whole minutes", () => {
  expect(minutesLeft(300)).toBe("5 minutes of free play left today");
  expect(minutesLeft(89)).toBe("1 minute of free play left today");
  expect(minutesLeft(5)).toBe("1 minute of free play left today");
});
