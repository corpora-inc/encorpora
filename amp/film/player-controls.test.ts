/**
 * The player's speed, captions and full screen controls say what the film does.
 *
 * The speed a film shows is the speed it plays, from its first frame. The
 * chosen speed is kept between visits; a film mounted later (a reload, a
 * second film, the library's player loaded on demand with a narration
 * element made in the press) reads it back and must play at it. Loading the
 * narration resets an element's speed to its default speed, so the player
 * once showed 1.5× and played at 1×. Real Chrome, real narration: the
 * element's own speed and the stage clock (the narration's time, which
 * draws the picture) are both measured.
 *
 * The full screen button is an icon whose name and corners follow the real
 * state, however full screen was left (Esc, the browser's own exit).
 *
 * Captions are a switch: off until asked for, kept between films, and the
 * words under the picture are the narration's words for the film's moment
 * (WCAG 1.2.2), the same cues as the caption file.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import type { Browser, Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, expect, test } from "vitest";
import { secureChromium } from "../browser-security.mjs";
import { captionCues } from "./captions";
import type { Timing } from "./schema";

const lesson = readFileSync(
  fileURLToPath(new URL("./fixtures/frame/bar-chart-total.json", import.meta.url)),
);
const timing = (JSON.parse(lesson.toString()) as { timing: Timing }).timing;
const duration = timing.duration;

/** Silent 8 kHz mono PCM, as long as the film: narration the browser plays. */
function silence(seconds: number) {
  const rate = 8000;
  const bytes = Math.ceil(seconds * rate) * 2;
  const wav = Buffer.alloc(44 + bytes);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + bytes, 4);
  wav.write("WAVE", 8);
  wav.write("fmt ", 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(bytes, 40);
  return wav;
}
const narration = silence(duration);

let server: ViteDevServer;
let browser: Browser;
let origin = "";

beforeAll(async () => {
  server = await createServer({
    configFile: fileURLToPath(new URL("./vite.live.config.ts", import.meta.url)),
    logLevel: "error",
    server: { host: "127.0.0.1", port: 0 },
  });
  await server.listen();
  const addr = server.httpServer?.address();
  origin = `http://127.0.0.1:${addr && typeof addr === "object" ? addr.port : 0}`;
  browser = await secureChromium(chromium).launch();
}, 120_000);

afterAll(async () => {
  await browser?.close();
  await server?.close();
}, 30_000);

async function page(stored: string) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript((stored) => localStorage.setItem("live-speed", stored), stored);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/speed-test/*.json", (route) =>
    route.fulfill({ body: lesson, contentType: "application/json" }),
  );
  await page.route("**/speed-test/*.wav", (route) =>
    route.fulfill({ body: narration, contentType: "audio/wav" }),
  );
  // The kit's own page, for its styles and fonts; the player it mounts is not used.
  await page.goto(`${origin}/live.html`, { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    const load = (path: string) => (0, eval)(`import(${JSON.stringify(path)})`);
    const player = (await load("/player.ts")) as typeof import("./player");
    document.body.replaceChildren();
    (window as unknown as { player: typeof player }).player = player;
  });
  return { page, errors, close: () => context.close() };
}

/** Mounts a film (with a narration element of the host's own, as the
 * library's player is given one, when `hostAudio`), plays it, and measures
 * the speed the narration and the stage clock run at. */
async function measure(page: Page, id: string, hostAudio: boolean) {
  await page.evaluate(
    ({ id, hostAudio }) => {
      const { mountFilmPlayer } = (window as unknown as { player: typeof import("./player") })
        .player;
      const host = document.createElement("div");
      host.className = "speed-host";
      document.body.append(host);
      const audio = hostAudio ? document.createElement("audio") : undefined;
      (window as unknown as { dispose: () => void }).dispose = mountFilmPlayer(host, {
        dataUrl: `/speed-test/${id}.json`,
        audioUrl: `/speed-test/${id}.wav`,
        audio,
      });
    },
    { id, hostAudio },
  );
  await page.waitForFunction(() => {
    const button = document.querySelector<HTMLButtonElement>(".live-toggle");
    return !!button && !button.disabled;
  });
  const shown = await page.locator(".live-speed").textContent();
  await page.locator(".live-toggle").click();
  await page.waitForFunction(() => (document.querySelector("audio")?.currentTime ?? 0) > 0.2);
  const clock = await page.evaluate(async () => {
    const audio = document.querySelector("audio")!;
    const scrub = document.querySelector<HTMLInputElement>(".live-bar input[type=range]")!;
    const wall0 = performance.now();
    const audio0 = audio.currentTime;
    const stage0 = Number(scrub.value);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const wall = (performance.now() - wall0) / 1000;
    return {
      element: audio.playbackRate,
      narration: (audio.currentTime - audio0) / wall,
      stage: (Number(scrub.value) - stage0) / wall,
    };
  });
  await page.evaluate(() => (window as unknown as { dispose: () => void }).dispose());
  return { shown, ...clock };
}

function expectSpeed(got: Awaited<ReturnType<typeof measure>>, rate: number) {
  expect(got.shown).toBe(`${rate}×`);
  expect(got.element).toBe(rate);
  // A clock read between frames: within a tenth of the speed.
  expect(Math.abs(got.narration - rate)).toBeLessThan(0.1 * rate + 0.05);
  expect(Math.abs(got.stage - rate)).toBeLessThan(0.1 * rate + 0.05);
}

test("a stored speed plays from the first mount, and on a film opened second", async () => {
  const { page: tab, errors, close } = await page("1.5");
  try {
    expectSpeed(await measure(tab, "first", false), 1.5);
    expectSpeed(await measure(tab, "second", false), 1.5);
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
}, 120_000);

test("a stored speed plays on a narration element the host made", async () => {
  const { page: tab, errors, close } = await page("2");
  try {
    expectSpeed(await measure(tab, "library", true), 2);
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
}, 120_000);

test("a speed chosen in the menu plays, and the next film plays at it", async () => {
  const { page: tab, errors, close } = await page("1");
  try {
    await tab.evaluate(() => {
      const { mountFilmPlayer } = (window as unknown as { player: typeof import("./player") })
        .player;
      const host = document.createElement("div");
      document.body.append(host);
      (window as unknown as { dispose: () => void }).dispose = mountFilmPlayer(host, {
        dataUrl: "/speed-test/menu.json",
        audioUrl: "/speed-test/menu.wav",
      });
    });
    await tab.waitForFunction(() => {
      const button = document.querySelector<HTMLButtonElement>(".live-toggle");
      return !!button && !button.disabled;
    });
    await tab.locator(".live-speed").click();
    await tab.getByRole("menuitemradio", { name: "1.25×" }).click();
    expect(await tab.evaluate(() => document.querySelector("audio")!.playbackRate)).toBe(1.25);
    await tab.evaluate(() => (window as unknown as { dispose: () => void }).dispose());
    expectSpeed(await measure(tab, "after-menu", false), 1.25);
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
}, 120_000);

test("full screen is an icon whose name follows the real state", async () => {
  const { page: tab, errors, close } = await page("1");
  try {
    await tab.evaluate(() => {
      const { mountFilmPlayer } = (window as unknown as { player: typeof import("./player") })
        .player;
      const host = document.createElement("div");
      document.body.append(host);
      (window as unknown as { dispose: () => void }).dispose = mountFilmPlayer(host, {
        dataUrl: "/speed-test/full.json",
        audioUrl: "/speed-test/full.wav",
      });
    });
    await tab.waitForFunction(() => {
      const button = document.querySelector<HTMLButtonElement>(".live-toggle");
      return !!button && !button.disabled;
    });
    const button = tab.locator(".live-fullscreen");
    const state = () =>
      button.evaluate((node) => ({
        name: node.getAttribute("aria-label"),
        text: node.textContent,
        corners: node.querySelector("path")?.getAttribute("d"),
        full: document.fullscreenElement === node.closest(".live"),
      }));
    const box = await button.boundingBox();
    expect(box && box.width >= 44 && box.height >= 44).toBe(true);
    const out = await state();
    expect(out).toMatchObject({ name: "Full screen", text: "", full: false });
    await tab.getByRole("button", { name: "Full screen", exact: true }).click();
    await tab.waitForFunction(() => !!document.fullscreenElement);
    await tab.getByRole("button", { name: "Exit full screen", exact: true }).waitFor();
    const inside = await state();
    expect(inside).toMatchObject({ name: "Exit full screen", full: true });
    expect(inside.corners).not.toBe(out.corners);
    // Left by the browser (Esc), not by the button.
    await tab.evaluate(() => document.exitFullscreen());
    await tab.waitForFunction(() => !document.fullscreenElement);
    await tab.getByRole("button", { name: "Full screen", exact: true }).waitFor();
    expect(await state()).toEqual(out);
    // The button itself leaves full screen too.
    await tab.getByRole("button", { name: "Full screen", exact: true }).click();
    await tab.waitForFunction(() => !!document.fullscreenElement);
    await tab.getByRole("button", { name: "Exit full screen", exact: true }).waitFor();
    await tab.getByRole("button", { name: "Exit full screen", exact: true }).click();
    await tab.waitForFunction(() => !document.fullscreenElement);
    await tab.getByRole("button", { name: "Full screen", exact: true }).waitFor();
    expect(await state()).toEqual(out);
    // Safari before 16.4 says full screen only with the webkit prefix.
    await tab.evaluate(() => {
      const shell = document.querySelector(".live")!;
      Object.defineProperty(document, "webkitFullscreenElement", {
        configurable: true,
        get: () => shell,
      });
      document.dispatchEvent(new Event("webkitfullscreenchange"));
    });
    expect((await state()).name).toBe("Exit full screen");
    await tab.evaluate(() => {
      Object.defineProperty(document, "webkitFullscreenElement", {
        configurable: true,
        get: () => null,
      });
      document.dispatchEvent(new Event("webkitfullscreenchange"));
    });
    expect((await state()).name).toBe("Full screen");
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
}, 120_000);

test("captions are a kept switch, and show the narration's words for the moment", async () => {
  const { page: tab, errors, close } = await page("1");
  const mount = async (id: string) => {
    await tab.evaluate((id) => {
      const { mountFilmPlayer } = (window as unknown as { player: typeof import("./player") })
        .player;
      const host = document.createElement("div");
      document.body.append(host);
      (window as unknown as { dispose: () => void }).dispose = mountFilmPlayer(host, {
        dataUrl: `/speed-test/${id}.json`,
        audioUrl: `/speed-test/${id}.wav`,
      });
    }, id);
    await tab.waitForFunction(() => {
      const button = document.querySelector<HTMLButtonElement>(".live-toggle");
      return !!button && !button.disabled;
    });
  };
  // Narration a browser can seek in: the scrubber moves the film by its clock.
  await tab.route("**/speed-test/captions*.wav", (route) => {
    const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? "");
    const from = range ? Number(range[1]) : 0;
    const to = range?.[2] ? Number(range[2]) : narration.length - 1;
    return route.fulfill({
      status: range ? 206 : 200,
      body: narration.subarray(from, to + 1),
      headers: {
        "accept-ranges": "bytes",
        "content-type": "audio/wav",
        ...(range ? { "content-range": `bytes ${from}-${to}/${narration.length}` } : {}),
      },
    });
  });
  /** Moves the film as the scrubber does, and reads the words under it. */
  const wordsAt = async (seconds: number) => {
    await tab.evaluate((seconds) => {
      const scrub = document.querySelector<HTMLInputElement>(".live-scrub")!;
      scrub.value = String(seconds);
      scrub.dispatchEvent(new Event("input"));
    }, seconds);
    await tab.waitForFunction(
      (seconds) =>
        Math.abs(Number(document.querySelector<HTMLInputElement>(".live-scrub")!.value) - seconds) < 0.11,
      seconds,
    );
    return tab.locator(".live-captions").textContent();
  };
  // Cues long enough that the scrubber's tenth of a second lands inside them.
  const cues = captionCues(timing).filter((cue) => cue.end - cue.start > 1);
  const middle = (cue: (typeof cues)[number]) => Math.round(5 * (cue.start + cue.end)) / 10;
  expect(cues.length).toBeGreaterThan(2);
  try {
    await mount("captions");
    const cc = tab.getByRole("button", { name: "Captions", exact: true });
    const band = tab.locator(".live-captions");
    const box = await cc.boundingBox();
    expect(box && box.width >= 44 && box.height >= 44).toBe(true);
    expect(await cc.getAttribute("aria-pressed")).toBe("false");
    expect(await band.isVisible()).toBe(false);
    await cc.click();
    expect(await cc.getAttribute("aria-pressed")).toBe("true");
    expect(await band.isVisible()).toBe(true);
    expect(await wordsAt(middle(cues[1]!))).toBe(cues[1]!.text);
    const picture = await tab.locator(".live-frame").boundingBox();
    // Forward, then back: the words follow the film, and the picture holds still.
    expect(await wordsAt(middle(cues.at(-1)!))).toBe(cues.at(-1)!.text);
    expect(await wordsAt(middle(cues[0]!))).toBe(cues[0]!.text);
    expect(await tab.locator(".live-frame").boundingBox()).toEqual(picture);
    // The band is under the picture, over none of it.
    const under = await band.boundingBox();
    expect(under!.y).toBeGreaterThanOrEqual(picture!.y + picture!.height - 0.5);
    // The next film opens with captions on; off is kept too.
    await tab.evaluate(() => (window as unknown as { dispose: () => void }).dispose());
    await mount("captions-next");
    expect(await cc.getAttribute("aria-pressed")).toBe("true");
    expect(await wordsAt(middle(cues[1]!))).toBe(cues[1]!.text);
    await cc.click();
    expect(await band.isVisible()).toBe(false);
    await tab.evaluate(() => (window as unknown as { dispose: () => void }).dispose());
    await mount("captions-off");
    expect(await cc.getAttribute("aria-pressed")).toBe("false");
    expect(errors).toEqual([]);
  } finally {
    await close();
  }
}, 120_000);
