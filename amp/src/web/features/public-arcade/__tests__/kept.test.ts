import { beforeEach, expect, test, vi } from "vitest";
import { FREE_PLAY_SECONDS } from "../../../../public-arcade/free-play";
import { bringSave } from "../../games/brought";
import type { GameCalls } from "../../games/api";
import {
  broughtLook,
  broughtSave,
  freeLeftNow,
  freePlayNow,
  keepLook,
  keepSave,
  keptSave,
  playedFree,
  takeAlong,
} from "../kept";

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

test("a save goes over the one the game had; a stale one is given the newer", () => {
  expect(keptSave("canyon")).toBeNull();
  expect(keepSave("canyon", { data: { best: 3 }, base: 0 })).toEqual({ ok: true, revision: 1 });
  expect(keepSave("canyon", { data: { best: 5 }, base: 1 })).toEqual({ ok: true, revision: 2 });
  // Another tab, still over the first.
  expect(keepSave("canyon", { data: { best: 4 }, base: 1 })).toEqual({
    ok: false,
    save: { data: { best: 5 }, revision: 2 },
  });
  expect(keptSave("other")).toBeNull();
});

test("today's free play adds up over every tab, and tomorrow is a new day", () => {
  const today = new Date(2026, 11, 21, 12);
  expect(playedFree(100, today)).toBe(FREE_PLAY_SECONDS - 100);
  expect(playedFree(50, today)).toBe(FREE_PLAY_SECONDS - 150);
  expect(playedFree(1e6, today)).toBe(0);
  expect(freePlayNow(new Date(2026, 11, 22, 0, 1)).used).toBe(0);
});

test("a browser that keeps nothing still counts the page's play", () => {
  const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  playedFree(FREE_PLAY_SECONDS);
  expect(freeLeftNow()).toBe(0);
  expect(warned).toHaveBeenCalled();
  // As it was for the tests after this one.
  vi.restoreAllMocks();
  playedFree(0);
});

/** The server's side of a learner's save, in memory. */
function account(save: { data: unknown; revision: number } | null) {
  const stored: { data: unknown; base: number }[] = [];
  const store = async (input: { data: unknown; base: number }) => {
    stored.push(input);
    return { ok: true as const, revision: input.base + 1 };
  };
  return {
    stored,
    calls: {
      loadSave: async () => ({ save }),
      storeSave: store,
      storeSaveAtLeave: store,
    } as unknown as GameCalls,
  };
}

test("a game's save goes into the account once an ask was taken, and only there", async () => {
  keepSave("canyon", { data: { best: 7 }, base: 0 });
  const learner = account(null);
  const calls = bringSave(learner.calls, "canyon");
  // No ask taken here: this score is some other visitor's.
  expect(await calls.loadSave()).toEqual({ save: null });

  takeAlong();
  const brought = await calls.loadSave();
  expect(brought.save).toEqual({ data: { best: 7 }, revision: 0 });
  // The game's first store is over revision 0: the server's first save.
  await calls.storeSave({ data: { best: 8 }, base: brought.save!.revision });
  expect(learner.stored).toEqual([{ data: { best: 8 }, base: 0 }]);
  expect(keptSave("canyon")).toBeNull();
});

test("a learner's own save is never replaced", async () => {
  keepSave("canyon", { data: { best: 7 }, base: 0 });
  takeAlong();
  const calls = bringSave(account({ data: { best: 99 }, revision: 4 }).calls, "canyon");
  expect((await calls.loadSave()).save).toEqual({ data: { best: 99 }, revision: 4 });
  expect(keptSave("canyon")).not.toBeNull();
});

test("the avatar goes along the same way", () => {
  keepLook({ hair: "hair-coils-black" });
  expect(broughtLook()).toEqual({});
  takeAlong();
  expect(broughtLook()).toEqual({ hair: "hair-coils-black" });
});

test("an ask taken and left there brings nothing to whoever learns here another day", () => {
  keepSave("canyon", { data: { best: 7 }, base: 0 });
  takeAlong(new Date(2027, 0, 4, 20));
  expect(broughtSave("canyon", new Date(2027, 0, 4, 23))?.data).toEqual({ best: 7 });
  expect(broughtSave("canyon", new Date(2027, 0, 5, 8))).toBeNull();
});

test("a learner's store forgets this browser's save only when it is the one that was brought", async () => {
  keepSave("canyon", { data: { best: 7 }, base: 0 });
  // No ask taken: a learner here with a game of their own to start.
  const calls = bringSave(account(null).calls, "canyon");
  await calls.loadSave();
  await calls.storeSave({ data: { best: 1 }, base: 0 });
  expect(keptSave("canyon")?.data).toEqual({ best: 7 });
});
