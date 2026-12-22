/**
 * The tape fixtures played by the live player in Chrome, desktop and phone, as
 * a learner would: at every tenth of a second each bar is as long as its
 * amount, and whenever nothing is moving no label touches another, leaves the
 * card, or has moved since it arrived.
 */
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, expect, test } from "vitest";
import { secureChromium } from "../browser-security.mjs";
import { evenTiming, tapeFilms } from "./fixtures/tape";

let server: ViteDevServer;
let browser: Browser;
let origin = "";
beforeAll(async () => {
  server = await createServer({
    configFile: fileURLToPath(new URL("./vite.live.config.ts", import.meta.url)),
    logLevel: "error",
    server: { host: "127.0.0.1", port: 0 },
    plugins: [{
      name: "film-tape-fixtures",
      configureServer(s) {
        s.middlewares.use((req, res, next) => {
          const film = tapeFilms.find((f) => `/data/${f.id}.json` === (req.url ?? "").split("?")[0]);
          if (!film) return next();
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ id: film.id, title: film.title, script: film, timing: evenTiming(film), figure: null }));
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

const VIEWS = [{ width: 1280, height: 800, layout: "wide" }, { width: 390, height: 844, layout: "tall" }] as const;
type Box = { l: number; t: number; r: number; b: number };
type Frame = { t: number; moving: boolean; card: Box; labels: ({ key: string; o: number } & Box)[]; pieces: { id: string; n: number; o: number; w: number; h: number }[] };

test.each(tapeFilms.map((f) => [f.id, f] as const))("%s: lengths are true, labels stay apart, on the card and still", async (id, film) => {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    for (const view of VIEWS) {
      await page.setViewportSize({ width: view.width, height: view.height });
      await page.goto(`${origin}/live.html?id=${id}`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector(".live.ready", { timeout: 60_000 });
      await page.waitForFunction((layout) => document.querySelector("#film")?.getAttribute("data-layout") === layout, view.layout);
      const frames: Frame[] = await page.evaluate((end) => {
        const scrub = document.querySelector<HTMLInputElement>(".live-scrub")!;
        const box = (el: Element) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
        const seen = (el: HTMLElement | SVGElement) => (el.style.display === "none" ? 0 : Number(el.style.opacity || 1));
        const out = [];
        for (let t = 0.8; t < end; t += 0.1) {
          scrub.value = String(t);
          scrub.dispatchEvent(new Event("input", { bubbles: true }));
          out.push({
            t, moving: document.querySelector<HTMLElement>(".film-fit")!.dataset.moving === "1", card: box(document.querySelector(".film-figure")!),
            labels: [...document.querySelectorAll<HTMLElement>(".film-tape-label, .film-tape-head, .film-tape-limit")].filter((e) => seen(e) > 0.02 && e.offsetWidth > 0)
              .map((e) => ({ key: e.dataset.label ?? e.dataset.row ?? e.dataset.limit ?? "", o: seen(e), ...box(e) })),
            pieces: [...document.querySelectorAll<SVGElement>(".film-tape-piece")].filter((e) => seen(e) > 0.02)
              .map((e) => { const r = e.querySelector(".film-tape-fill")!.getBoundingClientRect(); return { id: e.dataset.piece!, n: Number(e.dataset.n), o: seen(e), w: r.width, h: r.height }; }),
          });
        }
        return out;
      }, evenTiming(film).duration);
      const where = (f: Frame, what: string) => `${view.layout} at ${f.t.toFixed(1)} s: ${what}`;
      const amounts = new Map<string, number>();
      for (const shot of film.shots) if (shot.figure && "parts" in shot.figure) {
        for (const p of shot.figure.parts) if ("tape" in p) for (const r of p.rows) for (const q of r.pieces) amounts.set(`${r.id}.${q.id}`, q.n);
        for (const a of shot.beats.flatMap((b) => b.do ?? [])) if (a.do === "split" && a.into) {
          const [, row, piece] = a.target.split("."), parts = Object.entries(a.into).map(([k, v]) => [k, typeof v === "object" ? v.n : v] as const);
          const known = parts.reduce((n, [, v]) => n + (v === "rest" ? 0 : v), 0);
          for (const [k, v] of parts) amounts.set(`${row}.${k}`, v === "rest" ? amounts.get(`${row}.${piece}`)! - known : v);
        }
      }
      const upright = film.shots.some((s) => s.figure && "parts" in s.figure && s.figure.parts.some((p) => "tape" in p && p.upright));
      let last: Frame | undefined, measured = 0;
      const perUnit = new Map<string, number>();
      for (const f of frames) {
        // one scale for each tape, the whole film long
        for (const p of f.pieces) {
          // a column's piece is measured up, and one that grows once it is grown
          const n = upright ? (f.moving ? undefined : p.n) : amounts.get(p.id);
          if (n === undefined) continue;
          if (!upright) expect(p.n, `${p.id}'s amount`).toBeCloseTo(n, 6);
          const tape = p.id.startsWith("left.") ? "z" : "main", long = upright ? p.h : p.w, k = long / n;
          if (!perUnit.has(tape)) perUnit.set(tape, k);
          expect(Math.abs(long - n * perUnit.get(tape)!), where(f, `${p.id} is as long as its amount`)).toBeLessThan(0.3);
          measured++;
        }
        if (f.moving) { last = undefined; continue; }
        for (const [i, a] of f.labels.entries()) {
          expect(a.l > f.card.l && a.r < f.card.r && a.t > f.card.t && a.b < f.card.b, where(f, `${a.key} is on the card`)).toBe(true);
          for (const b of f.labels.slice(i + 1)) expect(Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5, where(f, `${a.key} and ${b.key} are apart`)).toBe(false);
          const was = last?.labels.find((l) => l.key === a.key);
          if (was) expect(Math.hypot(was.l - a.l, was.t - a.t), where(f, `${a.key} stays put`)).toBeLessThan(0.5);
        }
        last = f;
      }
      expect(measured).toBeGreaterThan(50);
    }
    expect(errors).toEqual([]);
  } finally {
    await page.close();
  }
}, 180_000);
