import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ArcadeSession, MountOptions } from "../../../../arcade-kit/host";
import { GameTry, type GameTryProps } from "../../rewards/GameTry";
import { GIVE_UP_MS } from "../start";

/* An adult's try-out meets a release rolling out as every player does
   (start.tsx). The public player's tests go through each case
   (public-arcade/__tests__/player.test.tsx). */

let session: ArcadeSession;
const frames: { src: string; frame: HTMLIFrameElement }[] = [];
vi.mock("../../../../arcade-kit/host", async (original) => ({
  ...(await original<typeof import("../../../../arcade-kit/host")>()),
  mountGame: (options: MountOptions) => {
    const own = (session = options.session);
    const frame = document.createElement("iframe");
    frames.push({ src: options.src, frame });
    return {
      frame,
      connected: () => own.state().connected,
      dispose: () => own.dispose(),
    };
  },
}));

const game = {
  manifest: {
    id: "canyon",
    title: "Canyon",
    orientation: "any",
    saves: false,
    skus: {},
    awards: {},
    problems: [],
    events: {},
    multiplayer: "none",
    burn: "standard",
  },
  entry: "/game",
} as unknown as GameTryProps["game"];
const play = (ms: number) =>
  act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const loads = () =>
  act(async () => void frames.at(-1)!.frame.dispatchEvent(new Event("load")));
const phase = () =>
  document.querySelector("[data-game-try]")?.getAttribute("data-phase");

beforeEach(() => {
  vi.useFakeTimers();
  frames.length = 0;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  HTMLDialogElement.prototype.showModal ??= function () {};
  HTMLDialogElement.prototype.close ??= function () {};
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("tried while a release rolls out: the new address, and Try again beside Close", async () => {
  render(
    <GameTry
      game={game}
      read={async () => ({ ...game, entry: "/game-next" })}
      onClose={() => {}}
    />,
  );
  await loads();
  await play(1_000);
  expect(frames.map(({ src }) => src)).toEqual(["/game", "/game-next"]);
  await play(GIVE_UP_MS);
  expect(phase()).toBe("failed");
  expect(screen.getAllByRole("button", { hidden: true }).map((b) => b.textContent).slice(-2)).toEqual(["Try again", "Close"]);
  await act(async () =>
    screen.getByRole("button", { name: "Try again", hidden: true }).click(),
  );
  await act(async () =>
    session.open({ postMessage() {}, start() {}, close() {} } as unknown as MessagePort),
  );
  expect(phase()).toBe("playing");
});
