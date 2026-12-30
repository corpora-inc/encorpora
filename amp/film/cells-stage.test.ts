/**
 * A grid's own cells, drawn in Chrome by the page `make.ts --dry` uses, in both
 * layouts: the example screenplays pass every check, a tint stays after its
 * beat, one type size serves the grid and never changes, every text sits
 * inside its cell, a search's frame lands on its run, and a grid too fine to
 * read is refused with the largest one that fits.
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

const example = (id: string) => scriptSchema.parse(JSON.parse(readFileSync(new URL(`./fixtures/cells/${id}--cells.json`, import.meta.url), "utf8")));
const claim = example("fd-counterexample"), search = example("dm-binary-checks"), truth = example("fd-truth-table");
const one = (id: string, grid: object, action: object): Script => scriptSchema.parse({
  id, title: id, shots: [{ figure: { points: { T: [0, 0] }, parts: [{ id: "s", at: "T", ...grid }] }, beats: [{ say: "Look at these numbers now.", do: [action] }] }],
});
const tint = { do: "tint", target: "s.2", fill: "violet-fill", at: "these" };
const fine = one("too-fine", { grid: [20, 5], cells: { from: 101 }, start: true }, tint);
const unshown = one("never-shown", { grid: [5, 2], cells: { from: 1 } }, tint);
const violet = one("violet", { grid: [5, 2], cells: { from: 1 }, start: true }, tint);

const CASES: Record<string, { script: Script; timing: Timing; layout: "wide" | "tall"; theme: "light" | "dark" }> = {};
for (const script of [claim, search, truth, fine, unshown]) for (const layout of ["wide", "tall"] as const)
  CASES[`${script.id}-${layout}`] = { script, timing: dryTiming(script), layout, theme: "light" };
CASES["violet-dark"] = { script: violet, timing: dryTiming(violet), layout: "tall", theme: "dark" };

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
      name: "film-cells",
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
/** Every written cell of the first shot's grid at time t, and what surrounds it. */
const look = (page: Page, t: number) => page.evaluate((at) => {
  (window as any).__film.seek(at);
  const shot = document.querySelector(".film-shot")!;
  const box = (el: Element) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const frame = shot.querySelector<SVGElement>(".film-grid-frame");
  return {
    grid: box(shot.querySelector(".film-grid-outline")!),
    frame: frame && frame.style.display !== "none" ? box(frame) : null,
    cells: Object.fromEntries([...shot.querySelectorAll<HTMLElement>(".film-label[data-cell]")].map((el) => [el.dataset.cell!, { ...box(el), px: getComputedStyle(el).fontSize, o: Number(el.style.opacity), color: getComputedStyle(el).color }])),
    tints: Object.fromEntries([...shot.querySelectorAll<SVGElement>(".film-grid-tint[data-cell]")].map((el) => [el.dataset.cell!, el.style.fill])),
  };
}, t);
const endOf = (name: string, beat: number) => CASES[name]!.timing.shots[0]![beat]!.end + 0.2;

describe.each(["wide", "tall"] as const)("%s", (layout) => {
  test("the examples pass every check", async () => {
    for (const script of [claim, search, truth]) {
      const { page, issues } = await open(`${script.id}-${layout}`, sizes[layout]);
      await page.close();
      expect(issues, script.id).toEqual([]);
    }
  }, 180_000);

  test("a tint stays, the type keeps one size, and every number stays in the middle of its cell", async () => {
    const name = `${claim.id}-${layout}`;
    const { page } = await open(name, sizes[layout]);
    try {
      const first = await look(page, endOf(name, 0));
      expect(Object.keys(first.cells)).toHaveLength(23);
      expect(first.tints["s.6"]).toBe("none");
      const w = (first.grid.r - first.grid.l) / 8, h = (first.grid.b - first.grid.t) / 3;
      for (const beat of [0, 1, 2, 3, 4]) {
        const now = await look(page, endOf(name, beat));
        expect(new Set(Object.values(now.cells).map((c) => c.px)), "one type size").toEqual(new Set([first.cells["s.1"]!.px]));
        for (const [id, c] of Object.entries(now.cells)) {
          const n = Number(id.split(".")[1]) - 1, l = first.grid.l + (n % 8) * w, t = first.grid.t + Math.floor(n / 8) * h;
          expect(Math.abs((c.l + c.r) / 2 - (l + w / 2)), `${id} centred`).toBeLessThan(1.5);
          expect(Math.abs((c.t + c.b) / 2 - (t + h / 2)), `${id} centred`).toBeLessThan(1.5);
          expect(c.l > l && c.r < l + w && c.t > t && c.b < t + h, `${id} inside its cell`).toBe(true);
        }
      }
      const last = await look(page, endOf(name, 4));
      expect(last.tints["s.6"]).toContain("warm-fill");
      expect(last.tints["s.14"]).toContain("gold-fill");
      expect(last.cells["s.1"]!.o).toBeCloseTo(0.35);
      expect(last.cells["s.6"]!.o).toBe(1);
    } finally { await page.close(); }
  }, 120_000);

  test("the frame of a search lands on what is left", async () => {
    const name = `${search.id}-${layout}`;
    const { page } = await open(name, sizes[layout]);
    try {
      for (const [beat, first, last] of [[0, 1, 14], [1, 8, 14], [2, 12, 14], [3, 14, 14]] as const) {
        // a beat's last word starts the slide: look just before the next one
        const { grid, frame, cells } = await look(page, CASES[name]!.timing.shots[0]![beat + 1]!.start + 0.35);
        const w = (grid.r - grid.l) / 7, h = (grid.b - grid.t) / 2;
        expect(Math.abs(frame!.l - (grid.l + ((first - 1) % 7) * w)), `beat ${beat}`).toBeLessThan(1.5);
        expect(Math.abs(frame!.t - (grid.t + Math.floor((first - 1) / 7) * h)), `beat ${beat}`).toBeLessThan(1.5);
        expect(Math.abs(frame!.r - grid.r) + Math.abs(frame!.b - grid.b), `beat ${beat}`).toBeLessThan(3);
        for (let n = 1; n <= 14; n++) expect(cells[`s.${n}`]!.o > 0.9, `beat ${beat}, ${n}`).toBe(n >= first && n <= last);
      }
    } finally { await page.close(); }
  }, 120_000);

  test("cells too small to read name the largest grid that fits; cells of a grid never shown are reported", async () => {
    const a = await open(`${fine.id}-${layout}`, sizes[layout]);
    await a.page.close();
    expect(a.issues.join("\n")).toMatch(/too small to read\. Its longest text needs cells of \d+ by \d+ px: at most \d+ columns by \d+ rows/);
    const b = await open(`${unshown.id}-${layout}`, sizes[layout]);
    await b.page.close();
    expect(b.issues.join("\n")).toMatch(/the grid itself is never shown/);
  }, 120_000);
});

test("text on a fill that does not follow the theme stays dark in the dark theme", async () => {
  const { page } = await open("violet-dark", sizes.tall);
  try {
    const { cells } = await look(page, endOf("violet-dark", 0));
    expect(cells["s.2"]!.color).toBe("rgb(23, 48, 43)");
    expect(cells["s.1"]!.color).not.toBe(cells["s.2"]!.color);
  } finally { await page.close(); }
}, 120_000);
