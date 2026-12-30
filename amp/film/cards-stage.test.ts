/**
 * Cards drawn in Chrome by the page `make.ts --dry` uses, in both layouts: the
 * example screenplays pass every check, a card keeps its size and its line
 * breaks wherever it goes, it lands on its slot, and a struck card stays struck.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import type { Browser, Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { secureChromium } from "../browser-security.mjs";
import { resolveCast, runsOf, TURN_GAP, voiceBindings } from "./cast";
import { scriptSchema, type Script, type Timing } from "./schema";
import { TALL, WIDE } from "./stage";

/** The same word-timing guess `make.ts --dry` uses. */
function dryTiming(script: Script): Timing {
  const cast = resolveCast(script, {});
  const runs = runsOf(script, cast);
  let t = 0.5;
  const shots: Timing["shots"] = [];
  for (const shot of script.shots) {
    const out: Timing["shots"][number] = [];
    shot.beats.forEach((b, bi) => {
      if (bi && runs.some((r) => r.shot === shots.length && r.from === bi)) t += TURN_GAP;
      const words: Timing["shots"][number][number]["words"] = [];
      for (const raw of b.say.split(/\s+/).filter(Boolean)) {
        const d = 0.087 + 0.0487 * raw.replace(/[^\p{L}\p{N}]/gu, "").length;
        words.push({ text: raw, start: t, end: t + d });
        t += d + 0.035 + (/[.?!:]$/.test(raw) ? 0.35 : /[,;]$/.test(raw) ? 0.14 : 0);
      }
      out.push({ start: words[0]!.start, end: words[words.length - 1]!.end, words });
      t += (b.pause ?? 0) + 0.25;
    });
    shots.push(out);
    t += 0.45;
  }
  return { duration: t + 1.8, shots, voices: voiceBindings(cast) };
}

const CASES: Record<string, { script: Script; timing: Timing; layout: "wide" | "tall"; theme: "light" | "dark" }> = {};
for (const id of ["fd-assemble-proof", "two-column-angle-proof"]) for (const layout of ["wide", "tall"] as const) {
  const script = scriptSchema.parse(JSON.parse(readFileSync(new URL(`./fixtures/cards/${id}--cards.json`, import.meta.url), "utf8")));
  CASES[`${id}-${layout}`] = { script, timing: dryTiming(script), layout, theme: layout === "tall" ? "dark" : "light" };
}

let server: ViteDevServer;
let browser: Browser;
let origin = "";

beforeAll(async () => {
  // the dry check's own page (make.ts): the film in one layout, the other built beside it for its problems
  server = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)),
    logLevel: "error",
    server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
    plugins: [{
      name: "film-cards",
      configureServer(vite) {
        vite.middlewares.use(async (req, res, next) => {
          const name = (req.url ?? "").match(/^\/__film\?case=([\w-]+)$/)?.[1];
          const c = name ? CASES[name] : undefined;
          if (!c) return next();
          const payload = JSON.stringify({ script: c.script, timing: c.timing, figure: null, still: 6, layout: c.layout }).replace(/</g, "\\u003c");
          res.setHeader("Content-Type", "text/html");
          res.end(await vite.transformIndexHtml(req.url!, `<!doctype html><html lang="en" data-theme="${c.theme}"><head><meta charset="utf-8"></head><body><div id="film"></div><script>window.__filmData=${payload}</script><script type="module" src="/film/page.tsx"></script></body></html>`));
        });
      },
    }],
  });
  await server.listen();
  const addr = server.httpServer?.address();
  origin = `http://127.0.0.1:${addr && typeof addr === "object" ? addr.port : 0}`;
  browser = await secureChromium(chromium).launch();
}, 120_000);

afterAll(async () => {
  await browser?.close();
  await server?.close();
}, 60_000);

async function open(name: string, size: { width: number; height: number }): Promise<{ page: Page; issues: string[] }> {
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1 });
  await page.goto(`${origin}/__film?case=${name}`);
  await page.waitForFunction(() => !!(window as any).__film, undefined, { timeout: 60_000 });
  await page.evaluate(() => (window as any).__film.ready);
  return { page, issues: await page.evaluate(() => (window as any).__film.issues as string[]) };
}

const sizes = { wide: { width: WIDE.w, height: WIDE.h }, tall: { width: TALL.w, height: TALL.h } };
type Box = { x: number; y: number; w: number; h: number };
const look = (page: Page, t: number) => page.evaluate((at) => {
  (window as any).__film.seek(at);
  const box = (el: Element) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  const named = (sel: string, key: string) => Object.fromEntries([...document.querySelectorAll<HTMLElement>(sel)].map((el) => [el.dataset[key]!, box(el)]));
  return {
    figure: box(document.querySelector(".film-figure")!),
    cards: named(".film-card", "card") as Record<string, Box>,
    slots: named(".film-card-slot", "place") as Record<string, Box>,
    struck: [...document.querySelectorAll<HTMLElement>(".film-card")].filter((el) => el.querySelector<SVGElement>(".film-card-cross")!.style.visibility === "visible").map((el) => el.dataset.card),
  };
}, t);
const landed = (c: Box, s: Box) => Math.max(Math.abs(c.x + c.w / 2 - s.x - s.w / 2), Math.abs(c.y + c.h / 2 - s.y - s.h / 2));

describe.each(["wide", "tall"] as const)("%s", (layout) => {
  test("a list is put in order, and no card changes size", async () => {
    const name = `fd-assemble-proof-${layout}`, { page, issues } = await open(name, sizes[layout]);
    try {
      expect(issues).toEqual([]);
      const { timing } = CASES[name]!, first = await look(page, 1);
      for (let t = 1; t < timing.duration; t += 0.9) {
        const now = await look(page, t);
        for (const [id, c] of Object.entries(now.cards)) {
          expect(Math.abs(c.w - first.cards[id]!.w) + Math.abs(c.h - first.cards[id]!.h), `${id} at ${t}`).toBeLessThan(0.2);
          expect(c.x > now.figure.x && c.x + c.w < now.figure.x + now.figure.w && c.y > now.figure.y && c.y + c.h < now.figure.y + now.figure.h, `${id} on the card at ${t}`).toBe(true);
        }
      }
      const last = await look(page, timing.duration);
      ["take", "write", "then", "since"].forEach((id, i) => expect(landed(last.cards[id]!, last.slots[`slot.${i + 1}`]!), id).toBeLessThan(1.5));
    } finally { await page.close(); }
  }, 180_000);

  test("reasons land beside their statements, and the wrong one goes back struck", async () => {
    const name = `two-column-angle-proof-${layout}`, { page, issues } = await open(name, sizes[layout]);
    try {
      expect(issues).toEqual([]);
      const last = await look(page, CASES[name]!.timing.duration);
      ["given", "vertical", "corr", "trans"].forEach((id, i) => expect(landed(last.cards[id]!, last.slots[`slot.${i + 1}`]!), id).toBeLessThan(1.5));
      expect(last.struck).toEqual(["linear"]);
      expect(last.cards.linear!.y).toBeGreaterThan(last.slots["slot.4"]!.y + last.slots["slot.4"]!.h);
    } finally { await page.close(); }
  }, 180_000);
});
