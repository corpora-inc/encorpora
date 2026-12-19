import { cleanup } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { PracticeOverlayOutcome as PracticeOutcome } from "../../practice-overlay";
import type { GameCalls } from "../api";
import { hostServices, showWhenLoaded, type GameHost } from "../host";

/* AMP's side of a game's session (features/games/host.ts): every call goes
   to the server, and the game hears only the server's answer. */

afterEach(cleanup);

const view = (problemHoldSeconds: number | null) => ({
  session: {
    id: "8d0c6f7e-2b1f-4f55-9a43-2d9a3c1b7e10",
    activity: "game:deepswarm",
    active: true,
    standing: "running" as const,
    rate: 1,
    limitLeftSeconds: null,
    ranOut: null,
    graceSeconds: null,
    checkInSeconds: 15,
    problemHoldSeconds,
  },
  ended: null,
  balance: 560,
});

function calls(change: Partial<GameCalls> = {}): GameCalls {
  return {
    spend: vi.fn(async () => ({
      ok: true as const,
      balance: 500,
      owned: ["paint-lime"],
    })),
    award: vi.fn(async () => ({
      ok: true as const,
      seconds: 30,
      balance: 530,
    })),
    loadSave: vi.fn(async () => ({
      save: { data: { level: 2 }, revision: 3 },
    })),
    storeSave: vi.fn(async () => ({ ok: true as const, revision: 4 })),
    openProblem: vi.fn(async () => ({
      ok: true as const,
      sessionId: "8d0c6f7e-2b1f-4f55-9a43-2d9a3c1b7e10",
      problems: { enabled: true, cap: 9, open: true },
      view: view(300),
    })),
    closeProblem: vi.fn(async () => ({
      secondsAdded: 60,
      balance: 560,
      problems: { enabled: true, cap: 9, open: false },
      view: view(null),
    })),
    ...change,
  };
}

function host(change: Partial<GameHost> = {}) {
  const given: GameHost = {
    calls: calls(),
    points: (seconds) => seconds * 2,
    askProblem: vi.fn(async (): Promise<PracticeOutcome> => "correct"),
    confirmSpend: vi.fn(async () => true),
    onBank: vi.fn(),
    onView: vi.fn(),
    holdMeter: vi.fn(),
    onEnded: vi.fn(),
    ...change,
  };
  return { given, services: hostServices(given) };
}

test("a problem: the server opens it, the overlay answers, the server closes it and says what practice added", async () => {
  const { given, services } = host();
  expect(await services.askProblem({ reason: "revive" })).toEqual({
    outcome: "correct",
    secondsAdded: 60,
  });
  expect(given.calls.openProblem).toHaveBeenCalledOnce();
  // The overlay asks practice in the visit the server opened it in.
  expect(given.askProblem).toHaveBeenCalledWith(
    "8d0c6f7e-2b1f-4f55-9a43-2d9a3c1b7e10",
  );
  expect(given.calls.closeProblem).toHaveBeenCalledOnce();
});

test("the meter holds from the ask: the page holds the bar until the server's view of the open problem lands; the closed view lands after the game hears", async () => {
  const order: string[] = [];
  const { services } = host({
    holdMeter: vi.fn((held: boolean) => order.push(`hold ${held}`)),
    onView: vi.fn((reply) =>
      order.push(`view ${reply.session?.problemHoldSeconds ?? "none"}`),
    ),
    askProblem: vi.fn(async (): Promise<PracticeOutcome> => {
      order.push("overlay");
      return "correct";
    }),
  });
  const heard = services.askProblem({ reason: "revive" }).then((result) => {
    order.push(`game hears ${result.secondsAdded}`);
  });
  await heard;
  expect(order).toEqual([
    "hold true",
    "view 300",
    "hold false",
    "overlay",
    "game hears 60",
  ]);
  // The server's view of the closed problem, after the game has added
  // what practice paid to its own clock.
  await new Promise((done) => setTimeout(done));
  expect(order.at(-1)).toBe("view none");
});

test("a problem the server will not open releases the page's hold at once", async () => {
  const holdMeter = vi.fn();
  const { services } = host({
    holdMeter,
    calls: calls({
      openProblem: vi.fn(async () => ({
        ok: false as const,
        code: "unavailable" as const,
      })),
    }),
  });
  await services.askProblem({ reason: "revive" });
  expect(holdMeter.mock.calls).toEqual([[true], [false]]);
  const failing = host({
    holdMeter,
    calls: calls({
      openProblem: vi.fn(async () => {
        throw new Error("offline");
      }),
    }),
  });
  holdMeter.mockClear();
  await expect(
    failing.services.askProblem({ reason: "revive" }),
  ).rejects.toThrow("offline");
  expect(holdMeter.mock.calls).toEqual([[true], [false]]);
});

test("a problem the server refuses (the adult's switch, the visit's cap) is never shown", async () => {
  const { given, services } = host({
    calls: calls({
      openProblem: vi.fn(async () => ({
        ok: false as const,
        code: "unavailable" as const,
      })),
    }),
  });
  expect(await services.askProblem({ reason: "revive" })).toEqual({
    outcome: "unavailable",
    secondsAdded: 0,
  });
  expect(given.askProblem).not.toHaveBeenCalled();
  expect(given.calls.closeProblem).not.toHaveBeenCalled();
});

test("an overlay with nothing to show, or one that fails, adds nothing, and the meter runs again", async () => {
  for (const askProblem of [
    vi.fn(async (): Promise<PracticeOutcome> => "unavailable"),
    vi.fn(async (): Promise<PracticeOutcome> => {
      throw new Error("overlay broke");
    }),
  ]) {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { given, services } = host({ askProblem });
    expect(await services.askProblem({ reason: "revive" })).toEqual({
      outcome: "unavailable",
      secondsAdded: 0,
    });
    expect(given.calls.closeProblem).toHaveBeenCalledOnce();
    error.mockRestore();
  }
});

test("a spend asks the child, then the server; the game hears the bank in points and what is owned", async () => {
  const { given, services } = host();
  expect(await services.confirmSpend({ sku: "paint-lime", points: 240 })).toBe(
    true,
  );
  expect(given.confirmSpend).toHaveBeenCalledWith("paint-lime");
  expect(await services.spend({ sku: "paint-lime", seconds: 120 })).toEqual({
    ok: true,
    balance: 1000,
    owned: ["paint-lime"],
  });
  const [input] = vi.mocked(given.calls.spend).mock.calls[0]!;
  expect(input.sku).toBe("paint-lime");
  expect(input.requestId).toMatch(/^[0-9a-f-]{36}$/);
  const refused = host({
    calls: calls({
      spend: vi.fn(async () => ({
        ok: false as const,
        code: "insufficient" as const,
      })),
    }),
  });
  expect(
    await refused.services.spend({ sku: "wheels-gold", seconds: 1200 }),
  ).toEqual({ ok: false, code: "insufficient" });
});

test("awards and saves pass the server's answers on", async () => {
  const { services } = host();
  expect(
    await services.award({ name: "first-flip", seconds: 30, repeat: "once" }),
  ).toEqual({ ok: true, balance: 1060 });
  expect(await services.loadSave()).toEqual({
    data: { level: 2 },
    revision: 3,
  });
  expect(await services.storeSave({ data: { level: 3 }, base: 3 })).toEqual({
    ok: true,
    revision: 4,
  });
  const stale = host({
    calls: calls({
      storeSave: vi.fn(async () => ({
        ok: false as const,
        code: "stale" as const,
        save: { data: { level: 5 }, revision: 6 },
      })),
      award: vi.fn(async () => ({
        ok: false as const,
        code: "repeat" as const,
      })),
    }),
  });
  expect(await stale.services.storeSave({ data: {}, base: 3 })).toEqual({
    ok: false,
    save: { data: { level: 5 }, revision: 6 },
  });
  expect(
    await stale.services.award({
      name: "first-flip",
      seconds: 30,
      repeat: "once",
    }),
  ).toEqual({ ok: false, code: "repeat" });
  // No room is offered yet.
  expect(await services.joinRoom({ scope: "class", avatar: null })).toBeNull();
});

test("the overlay's code that cannot load is no problem: the game hears unavailable, nothing is shown", async () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const show = vi.fn(async (): Promise<PracticeOutcome> => "correct");
  expect(
    await showWhenLoaded(async () => {
      throw new Error("chunk gone");
    }, show),
  ).toBe("unavailable");
  expect(show).not.toHaveBeenCalled();
  expect(error).toHaveBeenCalled();
  error.mockRestore();
  expect(await showWhenLoaded(async () => {}, show)).toBe("correct");
});
