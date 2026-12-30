/**
 * Two demonstration lessons with a network, drawn by the live player in Chrome,
 * phone and desktop: nothing overlaps or shifts, decisions last, and a frame
 * is the same whichever way the film was sought.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, expect, test } from "vitest";
import { secureChromium } from "../browser-security.mjs";
import { filmCapability } from "./publication";
import { scriptSchema, type Script, type Timing } from "./schema";

const load = (name: string): Script => scriptSchema.parse(JSON.parse(readFileSync(new URL(`./fixtures/network/${name}.json`, import.meta.url), "utf8")));
const films = [load("spanning-cost"), load("decision-leaves")];
/** Words at an even pace, a second between beats. */
const timingOf = (script: Script): Timing => {
  let t = 1;
  const shots = script.shots.map((s) => s.beats.map((b) => {
    const words = b.say.split(/\s+/).map((text) => { const w = { text, start: t, end: t + 0.3 }; t += 0.4; return w; });
    t += 1;
    return { start: words[0]!.start, end: words[words.length - 1]!.end, words };
  }));
  return { duration: t + 1, shots };
};
let server: ViteDevServer, browser: Browser, origin = "";
beforeAll(async () => {
  server = await createServer({
    configFile: fileURLToPath(new URL("./vite.live.config.ts", import.meta.url)),
    logLevel: "error",
    server: { host: "127.0.0.1", port: 0 },
    plugins: [{
      name: "film-network-demo",
      configureServer(s) {
        s.middlewares.use((req, res, next) => {
          const script = films.find((f) => (req.url ?? "").split("?")[0] === `/data/${f.id}.json`);
          if (!script) return next();
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ id: script.id, title: script.title, script, timing: timingOf(script), figure: null }));
        });
      },
    }],
  });
  await server.listen();
  const addr = server.httpServer?.address();
  origin = `http://127.0.0.1:${addr && typeof addr === "object" ? addr.port : 0}`;
  browser = await secureChromium(chromium).launch();
}, 120_000);
afterAll(async () => { await browser?.close(); await server?.close(); }, 60_000);

test("a film with a network needs the v6 player", () => {
  for (const f of films) expect(filmCapability(f)).toBe("lesson-film-v6");
});

test("networks draw clear of themselves, keep their places, and seek in any order", async () => {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const frame = (t: number) => page.evaluate((time) => {
    const scrub = document.querySelector<HTMLInputElement>(".live-scrub")!;
    scrub.value = String(time);
    scrub.dispatchEvent(new Event("input", { bubbles: true }));
    const on = (el: Element) => { const s = (el as HTMLElement).style; return s.display !== "none" && Number(s.opacity || 1) > 0.3; };
    const box = (el: Element) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
    const all = (q: string) => [...document.querySelectorAll(`.film-shot ${q}`)].filter(on).map(box);
    return {
      html: document.querySelector(".film-shot .film-fit")!.outerHTML,
      dots: all(".film-net-dot"), pills: all(".film-net-pill"), names: all(".film-net-name"),
      weights: all(".film-net-weight"), taken: all(".film-net-take").length, card: box(document.querySelector(".film-shot .film-figure")!),
    };
  }, t);
  type Box = { l: number; t: number; r: number; b: number };
  const meet = (a: Box, b: Box) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5;
  try {
    for (const view of [{ width: 1280, height: 800, layout: "wide" }, { width: 390, height: 844, layout: "tall" }]) {
      await page.setViewportSize(view);
      for (const film of films) {
        await page.goto(`${origin}/live.html?id=${film.id}`, { waitUntil: "domcontentloaded" });
        await page.waitForSelector(".live.ready", { timeout: 60_000 });
        await page.waitForFunction((layout) => document.querySelector("#film")?.getAttribute("data-layout") === layout, view.layout);
        const { duration } = timingOf(film), times = [0.2, 0.4, 0.6, 0.8, 1].map((f) => f * (duration - 0.2));
        const first = [];
        for (const t of times) first.push(await frame(t));
        for (const [i, f] of first.entries()) {
          const where = `${film.id} ${view.layout} at ${times[i]!.toFixed(1)}`;
          expect(f.dots.length, where).toBeGreaterThan(0);
          const solid = [...f.dots, ...f.pills];
          solid.forEach((a, x) => solid.slice(x + 1).forEach((b) => expect(meet(a, b), `${where}: two marks overlap`).toBe(false)));
          for (const b of [...solid, ...f.names]) expect(b.l >= f.card.l && b.r <= f.card.r && b.t >= f.card.t && b.b <= f.card.b, `${where}: inside the card`).toBe(true);
          f.weights.forEach((w, k) => expect(w.l >= f.pills[k]!.l && w.r <= f.pills[k]!.r, `${where}: a weight inside its pill`).toBe(true));
          // a dot that is on screen never moves
          for (const d of first[Math.max(0, i - 1)]!.dots) expect(f.dots.some((e) => Math.hypot(e.l - d.l, e.t - d.t) < 0.5), `${where}: a dot moved`).toBe(true);
        }
        if (film === films[0]) expect(first.at(-1)!.taken).toBe(3);
        else expect([first[0]!.dots.length < 24, first.at(-1)!.dots.length]).toEqual([true, 23]);
        // backwards, the same pictures
        expect((await frame(times[1]!)).html === first[1]!.html, `${film.id} ${view.layout}: a frame depends on the way there`).toBe(true);
      }
    }
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
}, 240_000);
