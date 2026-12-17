/**
 * A stack on a phone, drawn in Chrome by the page `make.ts --dry` uses.
 *
 * A stack is measured by its own grid, not by the card-wide line it spills
 * out of, so the column's type shrinks until the whole stack fits the board.
 * A chart still too wide at the smallest type gives each place only its own
 * name's width (snug), and tries again from the top. A line the phone would
 * hide whole (it crosses the board's edge) is a problem the dry check names,
 * so it can never pass silently. The 16:9 film of a stack that already fits
 * is unchanged.
 */
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import type { Browser, Page } from "playwright";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, expect, test } from "vitest";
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

/** Five places under their names (12.485 + 3.7), then four (6 - 2.375): each under its problem card, the whole frame. */
const decimals: Script = scriptSchema.parse({
  id: "stack-fit-decimals", title: "Stacks on a phone",
  shots: [
    { beats: [
      { say: "Add twelve point four eight five and three point seven.", do: [{ do: "problem", text: "Find $12.485+3.7$." }] },
      { say: "Stack them with the points lined up: ones over ones, tenths over tenths.", do: [{ do: "stack", rows: ["12.485", "3.7"], op: "+", headers: true, id: "sa", at: "Stack" }, { do: "places", of: "sa", place: "ones", at: "ones" }, { do: "places", of: "sa", place: "tenths", at: "tenths" }] },
      { say: "Three point seven has no hundredths or thousandths: write zeros.", do: [{ do: "zeros", of: "sa", at: "zeros" }] },
      { say: "Thousandths: five plus zero is five. Hundredths: eight plus zero is eight.", do: [{ do: "column", of: "sa", at: "Thousandths", write: "is" }, { do: "column", of: "sa", at: "Hundredths", write: "is" }] },
      { say: "Tenths: four plus seven is eleven. Write one, carry one.", do: [{ do: "column", of: "sa", at: "Tenths", write: "Write" }] },
      { say: "Ones: two plus three plus one is six. Tens: one.", do: [{ do: "column", of: "sa", at: "Ones", write: "six" }, { do: "column", of: "sa", at: "Tens", write: "one", nth: 1 }] },
      { say: "Sixteen point one eight five.", do: [{ do: "answer", tex: "16.185", at: "Sixteen" }] },
    ] },
    { beats: [
      { say: "Next, subtract: six minus two point three seven five.", do: [{ do: "clear" }, { do: "problem", text: "Find $6-2.375$." }] },
      { say: "Stack them, points lined up, and write zeros.", do: [{ do: "stack", rows: ["6", "2.375"], op: "-", headers: true, id: "ss", at: "Stack" }, { do: "zeros", of: "ss", at: "zeros" }] },
      { say: "Thousandths: trade down. Ten minus five is five.", do: [{ do: "column", of: "ss", at: "Thousandths", trade: "trade", write: "is" }] },
      { say: "Hundredths: nine minus seven is two. Tenths: nine minus three is six.", do: [{ do: "column", of: "ss", at: "Hundredths", write: "is" }, { do: "column", of: "ss", at: "Tenths", write: "is" }] },
      { say: "Ones: five minus two is three.", do: [{ do: "column", of: "ss", at: "Ones", write: "is" }] },
      { say: "Three point six two five.", do: [{ do: "answer", tex: "3.625", at: "Three" }] },
    ] },
  ],
});
/** A count chanted a word at a time, each tall line its own column: the phone's camera never settles on one, so none is ever shown whole. */
const NUMS = ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];
const DOTS = `\\begin{matrix}${Array.from({ length: 12 }, () => "\\bullet").join("\\\\")}\\\\1\\times12=12\\end{matrix}`;
const chant: Script = scriptSchema.parse({
  id: "stack-fit-chant", title: "A chant too fast for a phone",
  shots: [{ beats: [
    { say: "Count with us. The ones.", do: [{ do: "clear" }, { do: "header", tex: "\\text{Ones}" }] },
    { say: `${NUMS.join(", ")}.`, do: [{ do: "header", off: true, at: "One" }, ...NUMS.flatMap((n) => [{ do: "clear", at: n }, { do: "write", tex: DOTS, at: n, dur: 0.12, fresh: true }])] },
  ] }],
});

const CASES: Record<string, { script: Script; timing: Timing; layout: "wide" | "tall" }> = {};
for (const [script, layout] of [[decimals, "tall"], [decimals, "wide"], [chant, "wide"]] as const)
  CASES[`${script.id}-${layout}`] = { script, timing: dryTiming(script), layout };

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
      name: "film-stack-fit",
      configureServer(vite) {
        vite.middlewares.use(async (req, res, next) => {
          const name = (req.url ?? "").match(/^\/__film\?case=([\w-]+)$/)?.[1];
          const c = name ? CASES[name] : undefined;
          if (!c) return next();
          const payload = JSON.stringify({ script: c.script, timing: c.timing, figure: null, still: 6, layout: c.layout }).replace(/</g, "\\u003c");
          res.setHeader("Content-Type", "text/html");
          res.end(await vite.transformIndexHtml(req.url!, `<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8"></head><body><div id="film"></div><script>window.__filmData=${payload}</script><script type="module" src="/film/page.tsx"></script></body></html>`));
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

/** Each stack as it is seen: once it is fully worked, while it is still the newest line, and earlier, as its first column is worked. */
function moments(script: Script, timing: Timing) {
  const out: { id: string; t: number }[] = [];
  script.shots.forEach((shot, si) => shot.beats.forEach((b, bi) => {
    const st = b.do?.find((a) => a.do === "stack") as { id: string } | undefined;
    if (!st) return;
    const beats = timing.shots[si]!;
    const last = shot.beats.findIndex((x, k) => k > bi && x.do?.some((a) => a.do === "answer"));
    out.push({ id: st.id, t: beats[bi + 2]!.start + 0.4 }, { id: st.id, t: beats[last]!.start - 0.05 });
  }));
  return out;
}

test("on a phone, each headed stack shows whole on the board, at a type that still reads", async () => {
  const c = CASES["stack-fit-decimals-tall"]!;
  const { page, issues } = await open("stack-fit-decimals-tall", { width: TALL.w, height: TALL.h });
  try {
    expect(issues).toEqual([]);
    for (const m of moments(c.script, c.timing)) {
      const got = await page.evaluate(({ t, n }) => {
        (window as any).__film.seek(t);
        const stacks = [...document.querySelectorAll<HTMLElement>(".film-stack")];
        const stack = stacks[n]!;
        const line = stack.closest<HTMLElement>(".film-line")!;
        const col = stack.closest<HTMLElement>(".film-col")!;
        // the stack's ink: its grid inside the padding at its sides (that padding holds only an outer column's shade)
        const g = stack.getBoundingClientRect(), k = g.width / stack.offsetWidth, cs = getComputedStyle(stack);
        const r = { left: g.left + parseFloat(cs.paddingLeft) * k, right: g.right - parseFloat(cs.paddingRight) * k, top: g.top, bottom: g.bottom };
        const b = document.querySelector(".film-board")!.getBoundingClientRect();
        const heads = [...stack.querySelectorAll(".film-stack-cell.head")].map((h) => h.getBoundingClientRect()).map((h) => [h.left, h.right]);
        return {
          shown: line.style.visibility !== "hidden" && Number(line.style.opacity || "1") > 0.9 && Number(col.style.opacity || "1") > 0.9,
          inside: r.left >= b.left - 1 && r.right <= b.right + 1 && r.top >= b.top - 1 && r.bottom <= b.bottom + 1,
          type: parseFloat(col.style.getPropertyValue("--film-math")),
          heads,
          overflow: document.documentElement.scrollWidth > 1080,
        };
      }, { t: m.t, n: m.id === "sa" ? 0 : 1 });
      const at = `stack ${m.id} at ${m.t.toFixed(1)} s`;
      expect(got.shown, `${at}: shown`).toBe(true);
      expect(got.inside, `${at}: whole on the board`).toBe(true);
      expect(got.type, `${at}: type`).toBeGreaterThanOrEqual(TALL.minType);
      expect(got.overflow, `${at}: the frame does not scroll`).toBe(false);
      // the place names never touch
      for (let k = 1; k < got.heads.length; k++) expect(got.heads[k]![0]!, `${at}: place name ${k} clear of the one before`).toBeGreaterThan(got.heads[k - 1]![1]!);
    }
  } finally {
    await page.close();
  }
}, 180_000);

test("in the 16:9 film a stack keeps its full type and its column gaps unless it would not fit", async () => {
  const c = CASES["stack-fit-decimals-wide"]!;
  const { page, issues } = await open("stack-fit-decimals-wide", { width: WIDE.w, height: WIDE.h });
  try {
    expect(issues).toEqual([]);
    for (const m of moments(c.script, c.timing)) {
      const got = await page.evaluate(({ t, n }) => {
        (window as any).__film.seek(t);
        const s = [...document.querySelectorAll<HTMLElement>("#film .film-stack")][n]!;
        const g = s.getBoundingClientRect(), k = g.width / s.offsetWidth, cs = getComputedStyle(s);
        const r = { left: g.left + parseFloat(cs.paddingLeft) * k, right: g.right - parseFloat(cs.paddingRight) * k };
        const b = document.querySelector("#film .film-board")!.getBoundingClientRect();
        const col = s.closest<HTMLElement>(".film-col")!;
        const type = parseFloat(col.style.getPropertyValue("--film-math"));
        const gap = parseFloat(getComputedStyle(s).columnGap);
        // the ink's width in stage pixels at full type, where the board's room is counted
        col.style.setProperty("--film-math", "84px");
        const pad = parseFloat(getComputedStyle(s).paddingLeft) + parseFloat(getComputedStyle(s).paddingRight);
        const full = s.offsetWidth - pad;
        col.style.setProperty("--film-math", `${type}px`);
        return { type, gap, full, snug: s.classList.contains("snug"), inside: r.left >= b.left - 1 && r.right <= b.right + 1 };
      }, { t: m.t, n: m.id === "sa" ? 0 : 1 });
      const at = `stack ${m.id} at ${m.t.toFixed(1)} s`;
      expect(got.snug, `${at}: snug`).toBe(false);
      // the gap between columns is a line's height and 8 px, as it always was
      expect(got.gap, `${at}: gap`).toBeCloseTo(2 * (0.64 * got.type + 4), 2);
      expect(got.inside, `${at}: whole on the board`).toBe(true);
      // full size, unless at full size it would not fit the board (a wide face, as on Linux)
      if (got.type !== 84) expect(got.full, `${at}: at ${got.type} px, though ${got.full.toFixed(0)} px wide at 84 px`).toBeGreaterThan(WIDE.full.w - 24);
      expect(got.type, `${at}: type`).toBeGreaterThanOrEqual(76);
    }
  } finally {
    await page.close();
  }
}, 180_000);

test("the dry check names a line a phone would hide whole", async () => {
  const { page, issues } = await open("stack-fit-chant-wide", { width: WIDE.w, height: WIDE.h });
  try {
    const hidden = issues.filter((i) => /is hidden on the phone/.test(i));
    expect(hidden.length, issues.join("\n")).toBeGreaterThan(0);
    for (const h of hidden) expect(h).toMatch(/^On a phone held upright: Shot 1, at 0:0\d: the write "[^"]+" is hidden on the phone: it reaches past the (side|top|bottom) of the board, so it never shows\./);
  } finally {
    await page.close();
  }
}, 180_000);
