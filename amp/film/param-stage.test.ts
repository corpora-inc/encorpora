/**
 * Curves in t, circles through a point, arcs and the polar grid, drawn in
 * Chrome by the page `make.ts --dry` uses, in both layouts: the examples pass
 * every check, the traced end is on the point that traces it, a circle keeps
 * passing through its point and touching the directrix, and a mistake is
 * reported in words an author can act on.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import type { Browser, Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { secureChromium } from "../browser-security.mjs";
import { resolveCast, voiceBindings } from "./cast";
import { scriptSchema, type Script, type Timing } from "./schema";
import { TALL, WIDE } from "./stage";

/** An even pace: 0.4 s a word. */
function evenTiming(script: Script): Timing {
  let t = 0.5;
  const shots = script.shots.map((shot) => shot.beats.map((b) => {
    const words = b.say.split(/\s+/).map((text) => { const w = { text, start: t, end: t + 0.36 }; t += 0.4; return w; });
    t += (b.pause ?? 0) + 0.3;
    return { start: words[0]!.start, end: words[words.length - 1]!.end, words };
  }));
  return { duration: t + 1.8, shots, voices: voiceBindings(resolveCast(script, {})) };
}
const example = (id: string) => scriptSchema.parse(JSON.parse(readFileSync(new URL(`./fixtures/param-plot/${id}--param-plot.json`, import.meta.url), "utf8")));
const rose = example("polar-graph-identify"), touch = example("parabola-point-equidistance"), path = example("parametric-rectangular-convert");
const O = { O: [0, 0], A: [3, 0] };
const one = (id: string, points: object, parts: object[], actions: object[] = []): Script =>
  scriptSchema.parse({ id, title: id, shots: [{ figure: { points: { ...O, ...points }, parts }, beats: [{ say: "Look at this picture now.", do: actions }] }] });
const curve = { id: "c", plot: { x: "t", y: "t^2" }, from: -2, to: 2, start: true };
const WRONG: Record<string, [Script, RegExp]> = {
  "bad-x": [one("bad-x", { P: { on: "c", x: 1 } }, [curve]), /P is on "c", a curve in t\. Place it with t/],
  "bad-glide": [one("bad-glide", { P: { on: "c", t: 0 } }, [curve], [{ do: "glide", point: "P", x: 1 }]), /glide it with t, not x/],
  "bad-end": [one("bad-end", { P: { on: "c", t: 0 } }, [curve], [{ do: "glide", point: "P", t: 5 }]), /glide P: t = 5 is off the curve/],
  "bad-upto": [one("bad-upto", {}, [{ ...curve, upto: "A" }]), /"upto" must name a point on this curve/],
  "bad-radius": [one("bad-radius", {}, [{ id: "k", circle: "O", r: 2, through: "A" }]), /give "r" .* or "through"/],
  "bad-loop": [one("bad-loop", { Q: { on: "k", deg: 0 }, M: { mid: ["Q", "A"] } }, [{ id: "k", circle: "O", through: "M" }]), /sits on the circle itself/],
  "bad-arc": [one("bad-arc", {}, [{ id: "k", circle: "O", r: 2, arc: [90, 30] }]), /counterclockwise.*\[90, 390\]/],
  "bad-read": [one("bad-read", {}, [{ id: "l", label: "t=@t", at: "A", start: true }]), /Label l: @t reads a point placed with t/],
};
/** An arc whose end is a point that turns once round; a compass arc between two directions. */
const arcs = one("arcs", { B: [0, 3], R: { on: "k2", deg: 90 } }, [
  { id: "k", circle: "O", r: 3, start: true },
  { id: "k2", circle: "O", r: 2, arc: [0, "R"], start: true },
  { id: "swing", circle: "O", through: "A", arc: ["A", "B"], start: true },
], [{ do: "glide", point: "R", deg: 360, at: "at", dur: 0.6 }]);

const CASES: Record<string, { script: Script; timing: Timing; layout: "wide" | "tall" }> = {};
for (const s of [rose, touch, path]) for (const layout of ["wide", "tall"] as const) CASES[`${s.id}-${layout}`] = { script: s, timing: evenTiming(s), layout };
for (const s of [arcs, ...Object.values(WRONG).map(([x]) => x)]) CASES[s.id] = { script: s, timing: evenTiming(s), layout: "wide" };

let server: ViteDevServer, browser: Browser, origin = "";
beforeAll(async () => {
  server = await createServer({
    root: fileURLToPath(new URL("..", import.meta.url)), logLevel: "error",
    server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
    plugins: [{
      name: "film-param",
      configureServer(vite) {
        vite.middlewares.use(async (req, res, next) => {
          const c = CASES[(req.url ?? "").match(/^\/__film\?case=([\w-]+)$/)?.[1] ?? ""];
          if (!c) return next();
          const payload = JSON.stringify({ script: c.script, timing: c.timing, figure: null, still: 30, layout: c.layout }).replace(/</g, "\\u003c");
          res.setHeader("Content-Type", "text/html");
          res.end(await vite.transformIndexHtml(req.url!, `<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body><div id="film"></div><script>window.__filmData=${payload}</script><script type="module" src="/film/page.tsx"></script></body></html>`));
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

/** Opens a case; `fault` is what building the film threw, if it did. */
async function open(name: string): Promise<{ page: Page; fault: string }> {
  const L = CASES[name]!.layout === "wide" ? WIDE : TALL;
  const page = await browser.newPage({ viewport: { width: L.w, height: L.h }, deviceScaleFactor: 1 });
  await page.goto(`${origin}/__film?case=${name}`);
  await page.waitForFunction(() => !!(window as any).__film, undefined, { timeout: 60_000 });
  return { page, fault: await page.evaluate(() => (window as any).__film.ready.then(() => "", (e: Error) => String(e?.message ?? e))) };
}
/** Points of a part's path and a dot's centre, in the figure's own pixels. */
const look = (page: Page, t: number, part: string, dot = "") => page.evaluate(([at, id, d]) => {
  (window as any).__film.seek(at);
  const el = document.querySelector<SVGElement>(`.film-geo [data-part="${id}"]`)!, c = d ? document.querySelector(`.film-geo [data-part="${d}"]`)! : null;
  const xy = [...(el.getAttribute("d") ?? "").matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as [number, number]);
  return { xy, dot: c ? [Number(c.getAttribute("cx")), Number(c.getAttribute("cy"))] as [number, number] : null };
}, [t, part, dot] as const);
const gap = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);

describe.each(["wide", "tall"] as const)("%s", (layout) => {
  test("the examples pass every check, and no angle's name moves while the curve is traced", async () => {
    for (const s of [rose, touch, path]) {
      const { page, fault } = await open(`${s.id}-${layout}`);
      try {
        expect(fault).toBe("");
        expect(await page.evaluate(() => (window as any).__film.issues), s.id).toEqual([]);
        if (s !== rose) continue;
        const names = (t: number) => page.evaluate((at) => { (window as any).__film.seek(at); return [...document.querySelectorAll<HTMLElement>(".film-axis-num")].map((e) => e.style.transform); }, t);
        const first = await names(3), end = CASES[`${s.id}-${layout}`]!.timing.duration - 0.5;
        expect(first).toHaveLength(15);
        for (let t = 4; t < end; t += 3) expect(await names(t)).toEqual(first);
      } finally { await page.close(); }
    }
  }, 180_000);

  test("the trace ends on its point, and the circle through the focus touches the directrix all the way", async () => {
    const name = `${touch.id}-${layout}`, last = CASES[name]!.timing.shots[0]![4]!;
    const { page } = await open(name);
    try {
      for (let t = last.start + 1.2; t < last.end + 3; t += 0.7) {
        const p = await look(page, t, "para", "dQ"), k = await look(page, t, "disc", "dF"), line = await look(page, t, "dir");
        if (p.xy.length) expect(gap(p.xy[p.xy.length - 1]!, p.dot!)).toBeLessThan(1);
        const r = gap(k.xy[0]!, p.dot!);
        expect(Math.abs(r - gap(k.dot!, p.dot!)), "through the focus").toBeLessThan(1);
        expect(Math.abs(Math.max(...k.xy.map((q) => q[1])) - line.xy[0]![1]), "touching the line").toBeLessThan(1);
      }
    } finally { await page.close(); }
  }, 120_000);
});

test("an arc follows its end, and a full turn is a full circle", async () => {
  const { page, fault } = await open("arcs");
  try {
    expect(fault).toBe("");
    const quarter = (await look(page, 0.8, "k2")).xy, full = (await look(page, 4, "k2")).xy, swing = (await look(page, 4, "swing")).xy;
    expect(quarter[0]![1]).toBeGreaterThan(quarter[quarter.length - 1]![1]);
    expect(gap(full[0]!, full[full.length - 1]!)).toBeLessThan(0.5);
    expect(full.length).toBeGreaterThan(90);
    expect(Math.abs(swing[0]![0] - swing[swing.length - 1]![0])).toBeCloseTo(Math.abs(swing[0]![1] - swing[swing.length - 1]![1]), 0);
  } finally { await page.close(); }
}, 120_000);

test("a mistake is reported in words an author can act on", async () => {
  for (const [name, [, want]] of Object.entries(WRONG)) {
    const { page, fault } = await open(name);
    await page.close();
    expect(fault, name).toMatch(want);
  }
}, 180_000);
