/**
 * Matrices drawn in Chrome by the page `make.ts --dry` uses, in both layouts:
 * the example screenplays pass every check, a turning row stays stiff, the
 * matrices never move, a sum lands on its entry, and a coefficient leaves its
 * own place on the board at the board's size.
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

const example = (id: string) => scriptSchema.parse(JSON.parse(readFileSync(new URL(`./fixtures/matrix/${id}--matrix.json`, import.meta.url), "utf8")));
const laws = example("matrix-laws"), system = example("system-to-matrix-equation"), inverse = example("matrix-inverse-determinant");
const CASES: Record<string, { script: Script; timing: Timing; layout: "wide" | "tall"; theme: "light" | "dark" }> = {};
for (const script of [laws, system, inverse]) for (const layout of ["wide", "tall"] as const)
  CASES[`${script.id}-${layout}`] = { script, timing: dryTiming(script), layout, theme: "light" };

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
      name: "film-matrix",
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
const said = (name: string, beat: number, word: string) => CASES[name]!.timing.shots[0]![beat]!.words.find((w) => w.text.replace(/\W/g, "") === word)!.start;
const look = (page: Page, t: number) => page.evaluate((at) => {
  (window as any).__film.seek(at);
  const shot = document.querySelector(".film-shot")!;
  const on = (sel: string, root: Element | Document = shot) => [...root.querySelectorAll<HTMLElement>(sel)].filter((e) => e.style.display !== "none" && Number(e.style.opacity || 1) > 0.5);
  const mid = (e: Element) => { const r = e.getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; };
  return {
    cards: on(".film-matrix-card").map((e) => ({ along: parseFloat(e.style.width), across: parseFloat(e.style.height), deg: Number(e.style.transform.match(/rotate\(([-\d.]+)/)![1]) })),
    brackets: [...shot.querySelectorAll(".film-matrix-bracket")].map(mid),
    entries: on(".film-matrix-entry").map((e) => ({ ...mid(e), text: (e.textContent ?? "").replace("\u2212", "-") })),
    courier: on(".film-matrix-courier").map(mid),
    arriving: on(".film-arrival", document).map((e) => ({ ...mid(e), px: parseFloat(e.style.fontSize) })),
    board: on(".film-math", document).map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }),
  };
}, t);

describe.each(["wide", "tall"] as const)("%s", (layout) => {
  test("the examples pass every check", async () => {
    for (const script of [laws, system, inverse]) {
      const { page, issues } = await open(`${script.id}-${layout}`, sizes[layout]);
      await page.close();
      expect(issues, script.id).toEqual([]);
    }
  }, 180_000);

  test("a row turns without shrinking, nothing else moves, and the sum lands on its entry", async () => {
    const name = `${laws.id}-${layout}`, { page } = await open(name, sizes[layout]);
    try {
      const t0 = said(name, 1, "Lift"), still = await look(page, t0 - 0.1);
      let turned = false;
      for (const dt of [0.3, 0.5, 0.65, 0.8, 1, 1.4]) {
        const now = await look(page, t0 + dt), row = now.cards[0]!, column = now.cards[1]!;
        expect(row.along / column.along, `at ${dt}`).toBeGreaterThan(0.95);
        expect(row.along).toBeGreaterThan(row.across * 1.5);
        if (row.deg > 20 && row.deg < 70) turned = true;
        expect(now.brackets).toEqual(still.brackets);
      }
      expect(turned, "seen partway round").toBe(true);
      const later = await look(page, CASES[name]!.timing.shots[0]![2]!.start - 0.1);
      expect(later.brackets).toEqual(still.brackets);
      expect(later.entries).toHaveLength(9);
      const end = await look(page, CASES[name]!.timing.duration - 0.1);
      expect(end.entries.map((e) => e.text).slice(-4)).toEqual(["-1", "1", "-1", "5"]);
    } finally { await page.close(); }
  }, 120_000);

  test("a coefficient leaves its line on the board and lands as the entry", async () => {
    const name = `${system.id}-${layout}`, { page } = await open(name, sizes[layout]);
    try {
      const t0 = said(name, 1, "fills"), first = await look(page, t0 + 0.12);
      expect(first.arriving).toHaveLength(1);
      const from = first.arriving[0]!, line = first.board[0]!;
      expect(from.x > line.l && from.x < (line.l + line.r) / 2, "over the first half of its line").toBe(true);
      expect(Math.abs(from.y - (line.t + line.b) / 2)).toBeLessThan(40);
      for (const dt of [0.3, 0.5, 0.7]) for (const a of (await look(page, t0 + dt)).arriving) expect(a.px > 25 && a.px < 130, `type ${a.px}`).toBe(true);
      const last = (await look(page, t0 + 0.89)).arriving[0]!, landed = (await look(page, t0 + 1.0)).entries.find((e) => e.text === "-4")!;
      expect(Math.hypot(last.x - landed.x, last.y - landed.y)).toBeLessThan(3);
    } finally { await page.close(); }
  }, 120_000);
});
