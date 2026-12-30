/**
 * Solids, drawn in Chrome by the page `make.ts --dry` uses, in both layouts:
 * the example screenplays pass every check, the flat slice is as large as its
 * number says, and nothing beside a solid moves while it fills or is cut.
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

const example = (id: string) => scriptSchema.parse(JSON.parse(readFileSync(new URL(`./fixtures/solid/${id}--solid.json`, import.meta.url), "utf8")));
const conic = example("cone-section-name"), equal = example("cavalieri-slice-area-check");
const tank: Script = scriptSchema.parse({ id: "tank", title: "tank", shots: [{
  figure: { points: { O: [0, 0] }, parts: [{ id: "k", solid: "prism", at: "O", w: 80, d: 40, h: 45, level: 0, dims: { w: "80", d: "40", h: "45", level: "@l" }, start: true }] },
  beats: [{ say: "Water fills the tank until it is forty one centimeters deep.", do: [{ do: "fill", target: "k", to: 41, at: "fills" }] }],
}] });
const CASES: Record<string, { script: Script; timing: Timing; layout: "wide" | "tall"; theme: "light" | "dark" }> = {};
for (const script of [conic, equal, tank]) for (const layout of ["wide", "tall"] as const)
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
      name: "film-solid",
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
/** Each solid's labels and flat slice at time t, in the figure's own pixels. */
const look = (page: Page, t: number) => page.evaluate((at) => {
  (window as any).__film.seek(at);
  const shot = document.querySelector(".film-shot")!;
  return {
    labels: [...shot.querySelectorAll<HTMLElement>(".film-solid-label")].filter((el) => el.style.display !== "none").map((el) => ({ text: el.textContent!, at: el.style.transform })),
    // the flat slice is the last cut face of each solid
    flats: [...shot.querySelectorAll(".film-solid")].map((g) => { const b = ([...g.querySelectorAll(".film-solid-cut")].at(-1) as SVGGraphicsElement | undefined)?.getBBox(); return { w: b?.width ?? 0, h: b?.height ?? 0 }; }),
  };
}, t);

describe.each(["wide", "tall"] as const)("%s", (layout) => {
  test("the examples pass every check", async () => {
    for (const script of [conic, equal]) {
      const { page, issues } = await open(`${script.id}-${layout}`, sizes[layout]);
      await page.close();
      expect(issues, script.id).toEqual([]);
    }
  }, 180_000);

  test("the two flat slices have one area, drawn to one scale", async () => {
    const name = `${equal.id}-${layout}`, { page } = await open(name, sizes[layout]);
    try {
      const [square, disc] = (await look(page, CASES[name]!.timing.shots[0]![2]!.end)).flats;
      expect(Math.abs(square!.w - square!.h)).toBeLessThan(0.5);
      expect((square!.w * square!.h) / ((Math.PI * disc!.w * disc!.h) / 4)).toBeCloseTo(1, 1);
    } finally { await page.close(); }
  }, 120_000);

  test("the labels of a tank stand still while its water rises", async () => {
    const name = `tank-${layout}`, { page } = await open(name, sizes[layout]);
    try {
      const beat = CASES[name]!.timing.shots[0]![0]!, fixed = (l: { text: string; at: string }[]) => l.slice(0, 3);
      const first = await look(page, beat.start + 0.1), last = await look(page, beat.end + 1.5);
      expect(first.labels.length).toBeGreaterThanOrEqual(3);
      expect(fixed(last.labels)).toEqual(fixed(first.labels));
      expect(last.labels.at(-1)!.text).toContain("41");
    } finally { await page.close(); }
  }, 120_000);
});
