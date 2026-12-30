/**
 * Sets drawn in Chrome by the page `make.ts --dry` uses, in both layouts: the
 * example screenplays pass every check, a member is drawn whole inside its
 * region, a tint stays, and the counts under the box follow the circles.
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
for (const id of ["fd-set-members", "fd-venn-bound"]) for (const layout of ["wide", "tall"] as const) {
  const script = scriptSchema.parse(JSON.parse(readFileSync(new URL(`./fixtures/sets/${id}--sets.json`, import.meta.url), "utf8")));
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
      name: "film-sets",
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
const look = (page: Page, t: number) => page.evaluate((at) => {
  (window as any).__film.seek(at);
  const box = (el: Element) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const named = (sel: string, key: string) => Object.fromEntries([...document.querySelectorAll<HTMLElement>(sel)].map((el) => [el.dataset[key]!, box(el)]));
  return {
    rings: named(".film-sets-ring", "set"), members: named(".film-sets-member", "member"),
    counts: Object.fromEntries([...document.querySelectorAll<HTMLElement>(".film-sets-cell[data-region]")].map((el) => [el.dataset.region!, Number(el.querySelector<HTMLElement>(".film-sets-number")!.dataset.n)])),
    tints: [...document.querySelectorAll<SVGElement>(".film-sets-area:not(.film-em)")].filter((el) => el.style.display !== "none").length,
  };
}, t);
type Box = { l: number; t: number; r: number; b: number };
/** Whether a box lies wholly inside a circle, or wholly outside it. */
const within = (m: Box, c: Box) => {
  const r = (c.r - c.l) / 2, x = (c.l + c.r) / 2, y = (c.t + c.b) / 2, dx = Math.abs((m.l + m.r) / 2 - x), dy = Math.abs((m.t + m.b) / 2 - y), w = (m.r - m.l) / 2, h = (m.b - m.t) / 2;
  if (Math.hypot(dx + w, dy + h) < r) return "in";
  return Math.hypot(Math.max(0, dx - w), Math.max(0, dy - h)) > r ? "out" : "across";
};

describe.each(["wide", "tall"] as const)("%s", (layout) => {
  test("members land whole inside their regions, and the counts agree", async () => {
    const name = `fd-set-members-${layout}`, { page, issues } = await open(name, sizes[layout]);
    try {
      expect(issues).toEqual([]);
      const last = await look(page, CASES[name]!.timing.duration);
      const where = Object.fromEntries(Object.entries(last.members).map(([n, m]) => [n, `${within(m, last.rings.A!)} ${within(m, last.rings.B!)}`]));
      expect(where).toEqual({ 7: "out out", 8: "in in", 9: "in in", 10: "out in", 11: "in in", 12: "in out", 13: "out out", 14: "out out", 15: "out out" });
      expect(last.counts).toEqual({ "only.A": 1, both: 3, "only.B": 1, neither: 4 });
      expect(last.tints).toBe(3);
    } finally { await page.close(); }
  }, 180_000);

  test("the circles slide apart while the total stays", async () => {
    const name = `fd-venn-bound-${layout}`, { page, issues } = await open(name, sizes[layout]);
    try {
      expect(issues).toEqual([]);
      const { timing } = CASES[name]!, seen = new Set<number>();
      for (let t = 0.5; t < timing.duration; t += 0.4) {
        const { counts } = await look(page, t);
        expect(Object.values(counts).reduce((s, n) => s + n, 0), `at ${t}`).toBe(71);
        seen.add(counts.both!);
      }
      expect(seen.size).toBeGreaterThan(5);
      expect((await look(page, timing.duration)).counts).toEqual({ "only.Art": 23, both: 24, "only.Band": 24, neither: 0 });
    } finally { await page.close(); }
  }, 180_000);
});
