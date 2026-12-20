import { cleanup } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { Json } from "../../../../arcade-kit/contract";
import { createSession, type HostServices } from "../../../../arcade-kit/host";
import { parseManifest } from "../../../../arcade-kit/manifest";
import type { PracticeOverlayOutcome as PracticeOutcome } from "../../practice-overlay";
import type { GameCalls } from "../api";
import {
  AWARD_BURST,
  AWARD_EVERY_MS,
  hereInGame,
  hostServices,
  SAVE_EVERY_MS,
  showWhenLoaded,
  visitStop,
  type GameHost,
} from "../host";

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
    storeSaveAtLeave: vi.fn(async () => ({ ok: true as const, revision: 4 })),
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
    onProblem: vi.fn(),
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

/* A game that floods (features/games/host.ts): the kit lets a game send 120
   messages a second; the server allows a sign-in 600 requests a minute,
   shared with practice's answers. These drive the kit's own session, as a
   game's frame does, through AMP's services. */

const manifest = (() => {
  const parsed = parseManifest({
    schema: 1,
    id: "flood",
    version: "0.1.0",
    title: "Flood",
    pitch: {
      child: "A game that sends too much.",
      adult: "A stand-in game that floods its host, for a test.",
    },
    play: "rounds",
    categories: ["action"],
    bands: ["3-5"],
    math: false,
    contentNotes: [],
    roundSeconds: 30,
    inputs: { touch: true, mouse: true, keyboard: true },
    saves: true,
    multiplayer: "none",
    stage: "internal",
    orientation: "any",
    problems: [],
    skus: { magnet: { price: 30 } },
    awards: { catch: { amount: 20, repeat: "session" } },
    events: {},
    media: { image: "media/card.svg" },
    burn: "standard",
    stress: false,
  });
  if (!parsed.ok) throw new Error(parsed.problems.join("; "));
  return parsed.manifest;
})();

const kitSession = (services: HostServices) =>
  createSession({
    manifest,
    services,
    settings: {
      sound: false,
      reducedMotion: true,
      scheme: "light",
      locale: "en-US",
      safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
      hostClock: true,
    },
    avatar: null,
    remaining: 3600,
    balance: 5000,
    owned: [],
    saves: true,
    problems: { enabled: false, cap: null },
    rooms: [],
  });

/** A server's saves: a store over a stale revision is refused with the
 * newer one, as `PUT /save` does. */
function saveServer() {
  let save: { data: Json; revision: number } = {
    data: { frame: -1 },
    revision: 3,
  };
  const store = async (input: {
    data: unknown;
    base: number;
  }): Promise<
    | { ok: true; revision: number }
    | { ok: false; code: "stale"; save: { data: Json; revision: number } }
  > => {
    if (input.base !== save.revision) return { ok: false, code: "stale", save };
    save = { data: input.data as Json, revision: save.revision + 1 };
    return { ok: true, revision: save.revision };
  };
  return {
    storeSave: vi.fn(store),
    storeSaveAtLeave: vi.fn(store),
    loadSave: vi.fn(async () => ({ save })),
    current: () => save,
  };
}

const FRAME_MS = 1000 / 60;

test("a game that saves every frame for ten seconds: a store reaches the server once every few seconds, always the newest, and leaving sends the last", async () => {
  vi.useFakeTimers();
  try {
    const server = saveServer();
    const { services } = host({ calls: calls(server) });
    const session = kitSession(services);
    // The game stores each frame over the last revision it heard, never
    // waiting for an answer.
    let heard = 3;
    const replies: Promise<unknown>[] = [];
    for (let frame = 0; frame < 600; frame++) {
      replies.push(
        session
          .handle({
            id: frame,
            method: "save.store",
            params: { data: { frame } as Json, revision: heard },
          })
          .then((reply) => {
            const result = reply?.ok
              ? (reply.result as { ok: boolean; revision?: number })
              : null;
            if (result?.ok && result.revision)
              heard = Math.max(heard, result.revision);
            return reply;
          }),
      );
      await vi.advanceTimersByTimeAsync(FRAME_MS);
    }
    const sent = server.storeSave.mock.calls.length;
    expect(sent).toBeLessThanOrEqual(10_000 / SAVE_EVERY_MS + 1);
    expect(sent).toBeGreaterThan(0);
    // The page closes: what waits goes now, and it is the last frame.
    services.flushSave();
    await vi.advanceTimersByTimeAsync(0);
    expect(server.storeSaveAtLeave).toHaveBeenCalledOnce();
    expect(server.current().data).toEqual({ frame: 599 });
    // Every store the game made was answered, and none was stale: the
    // game's own newer saves replace its older ones.
    for (const reply of await Promise.all(replies))
      expect(reply).toMatchObject({ ok: true, result: { ok: true } });
    session.dispose();
  } finally {
    vi.useRealTimers();
  }
});

test("a save made while the last is on its way goes, as the page closes, over the revision that one will get", async () => {
  const server = saveServer();
  let release = () => {};
  // The server takes a learner's requests one at a time, in the order they
  // came; the first is still on its way.
  let line = new Promise<void>((done) => (release = done));
  const inTurn = (store: typeof server.storeSave) =>
    vi.fn((input: { data: unknown; base: number }) => {
      const answer = line.then(() => store(input));
      line = answer.then(() => {});
      return answer;
    });
  const storeSave = inTurn(server.storeSave);
  const storeSaveAtLeave = inTurn(server.storeSaveAtLeave);
  const { services } = host({
    calls: calls({ ...server, storeSave, storeSaveAtLeave }),
  });
  const first = services.storeSave({ data: { frame: 1 }, base: 3 });
  const second = services.storeSave({ data: { frame: 2 }, base: 3 });
  services.flushSave();
  expect(storeSaveAtLeave).toHaveBeenCalledWith({
    data: { frame: 2 },
    base: 4,
  });
  release();
  expect(await first).toEqual({ ok: true, revision: 4 });
  expect(await second).toEqual({ ok: true, revision: 5 });
  expect(server.current()).toEqual({ data: { frame: 2 }, revision: 5 });
});

test("a game that loads its save every frame: the server is asked once every few seconds", async () => {
  vi.useFakeTimers();
  try {
    const server = saveServer();
    const { services } = host({ calls: calls(server) });
    const session = kitSession(services);
    const replies: Promise<unknown>[] = [];
    for (let frame = 0; frame < 600; frame++) {
      replies.push(
        session.handle({ id: frame, method: "save.load", params: {} }),
      );
      await vi.advanceTimersByTimeAsync(FRAME_MS);
    }
    expect(server.loadSave.mock.calls.length).toBeLessThanOrEqual(
      10_000 / SAVE_EVERY_MS + 1,
    );
    for (const reply of await Promise.all(replies))
      expect(reply).toMatchObject({
        ok: true,
        result: { ok: true, save: { data: { frame: -1 }, revision: 3 } },
      });
    session.dispose();
  } finally {
    vi.useRealTimers();
  }
});

test("a game that claims an award every frame: a few reach the server, the rest are told unavailable", async () => {
  vi.useFakeTimers();
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const award = vi.fn(async () => ({
      ok: false as const,
      code: "repeat" as const,
    }));
    const { services } = host({ calls: calls({ award }) });
    const session = kitSession(services);
    const replies: Promise<unknown>[] = [];
    for (let frame = 0; frame < 600; frame++) {
      replies.push(
        session.handle({
          id: frame,
          method: "wallet.award",
          params: { name: "catch" },
        }),
      );
      await vi.advanceTimersByTimeAsync(FRAME_MS);
    }
    expect(award.mock.calls.length).toBeLessThanOrEqual(
      AWARD_BURST + 10_000 / AWARD_EVERY_MS + 1,
    );
    const results = (await Promise.all(replies)).map(
      (reply) => (reply as { result: { code: string } }).result.code,
    );
    expect(results.filter((code) => code === "repeat")).toHaveLength(
      award.mock.calls.length,
    );
    expect(new Set(results)).toEqual(new Set(["repeat", "unavailable"]));
    // Logged once for the flood, not once a message.
    expect(error.mock.calls.length).toBeLessThan(10);
    session.dispose();
  } finally {
    error.mockRestore();
    vi.useRealTimers();
  }
});

test("a game that spends every frame: the kit asks the child one at a time, so nothing reaches the server until a yes", async () => {
  // The child has not answered the first ask.
  const confirmSpend = vi.fn(() => new Promise<boolean>(() => {}));
  const { given, services } = host({ confirmSpend });
  const session = kitSession(services);
  void session.handle({
    id: 0,
    method: "wallet.spend",
    params: { sku: "magnet" },
  });
  const rest = await Promise.all(
    Array.from({ length: 99 }, (_, i) =>
      session.handle({
        id: i + 1,
        method: "wallet.spend",
        params: { sku: "magnet" },
      }),
    ),
  );
  for (const reply of rest)
    expect(reply).toMatchObject({
      ok: true,
      result: { ok: false, code: "unavailable" },
    });
  expect(confirmSpend).toHaveBeenCalledOnce();
  expect(given.calls.spend).not.toHaveBeenCalled();
  session.dispose();
});

test("a practice problem over the game: the page says the learner is away from the game, so its rate is never charged", () => {
  const page = { phase: "playing" as const, held: false, asking: false };
  expect(hereInGame({ ...page, problem: false })).toBe(true);
  expect(hereInGame({ ...page, problem: true })).toBe(false);
  expect(hereInGame({ ...page, held: true, problem: false })).toBe(false);
  expect(hereInGame({ ...page, asking: true, problem: false })).toBe(false);
  expect(hereInGame({ ...page, phase: "loading", problem: false })).toBe(false);
});

test("idle: a game no one has touched says away, as the bar's pause does", () => {
  const page = {
    phase: "playing" as const,
    held: false,
    asking: false,
    problem: false,
  };
  expect(hereInGame({ ...page, idle: false })).toBe(true);
  expect(hereInGame({ ...page, idle: true })).toBe(false);
});

test("the page says away from the game's ask until the server has closed the problem, whatever happens on the way", async () => {
  const order: string[] = [];
  const onProblem = vi.fn((open: boolean) => order.push(`problem ${open}`));
  const { services } = host({
    onProblem,
    calls: calls({
      openProblem: vi.fn(async () => {
        order.push("open");
        return {
          ok: true as const,
          sessionId: "8d0c6f7e-2b1f-4f55-9a43-2d9a3c1b7e10",
          problems: { enabled: true, cap: 9, open: true },
          view: view(300),
        };
      }),
      closeProblem: vi.fn(async () => {
        order.push("close");
        return {
          secondsAdded: 60,
          balance: 560,
          problems: { enabled: true, cap: 9, open: false },
          view: view(null),
        };
      }),
    }),
  });
  await services.askProblem({ reason: "revive" });
  expect(order).toEqual(["problem true", "open", "close", "problem false"]);
  // Refused, or failed on the way: the page is here again.
  for (const openProblem of [
    vi.fn(async () => ({ ok: false as const, code: "unavailable" as const })),
    vi.fn(async () => {
      throw new Error("offline");
    }),
  ]) {
    const said = vi.fn();
    const { services: again } = host({
      onProblem: said,
      calls: calls({ openProblem: openProblem as never }),
    });
    await again.askProblem({ reason: "revive" }).catch(() => {});
    expect(said.mock.calls).toEqual([[true], [false]]);
  }
  const said = vi.fn();
  const { services: closing } = host({
    onProblem: said,
    calls: calls({
      closeProblem: vi.fn(async () => {
        throw new Error("offline");
      }),
    }),
  });
  await closing.askProblem({ reason: "revive" }).catch(() => {});
  expect(said.mock.calls).toEqual([[true], [false]]);
});

test("every end of the visit reaches the game: time up for the bank or the day's limit, closed for every other", () => {
  const on = (ended: string | null) =>
    ({ enabled: true, ended, balance: 0 }) as never;
  const open = { id: "visit" };
  expect(visitStop({ read: false, on: null, open: null })).toBe(null);
  expect(visitStop({ read: true, on: on(null), open })).toBe(null);
  expect(visitStop({ read: true, on: on("bank"), open: null })).toBe("time-up");
  expect(visitStop({ read: true, on: on("daily-limit"), open: null })).toBe(
    "time-up",
  );
  for (const ended of [
    "lapsed",
    "saved",
    "terms",
    "midnight",
    "replaced",
    null,
  ])
    expect(
      visitStop({ read: true, on: on(ended), open: null }),
      String(ended),
    ).toBe("closed");
  // Rewards turned off under the page.
  expect(visitStop({ read: true, on: null, open: null })).toBe("closed");
});
