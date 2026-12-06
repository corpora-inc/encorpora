/**
 * Low-end measurements for AMP's films and videos: lesson films (opened from
 * a lesson on the map, from practice, and by their own address), the lesson
 * video (MP4) and the pitch film on the home page. Also the first load of a
 * few screens and memory over a practice session.
 *
 * Runs the real app and API against a scratch database (the app-shell
 * fixture), the built bundle by default (`npx vite build --sourcemap` first;
 * maps let stacks name source files), real CDN media (plain GETs only), with
 * the CPU and network slowed through the DevTools protocol and a trace kept.
 *
 *   AMP_TEST_DATABASE_URL=postgres://… npx tsx scripts/perf-films.ts \
 *     --out /tmp/perf --label before --cpu 6 --net dsl \
 *     --entries pathways,practice,direct,video,pitch \
 *     --films count-objects,multiply-facts --runs 3 [--no-gpu] [--dev]
 *   … --entries pages --cpu 6 --net dsl       first load of four screens
 *   … --entries session                       heap over 30 problems
 *   … --frames                                still frames of two films
 *   npx tsx scripts/perf-films.ts --compare <dirA> <dirB>   same pixels?
 *
 * For each run it records every main-thread task over 50 ms (its length,
 * what it spent its time on, its heaviest stacks), the longest task, total
 * blocking time, click to first frame and to audio, heap before and after,
 * bytes and requests, JSON parse time of the film's data, dropped frames
 * and the audio/picture lag over the first 10 s of playback. Results are
 * JSON (one file per run plus `summary.json` with medians) and the raw
 * traces.
 */
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { SourceMapConsumer } from "source-map-js";
import {
  chromium as rawChromium,
  type Browser,
  type BrowserContext,
  type CDPSession,
  type Page,
} from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { startShellFixture, type ShellFixture } from "./app-shell-fixture";
import { lessonFilms } from "../src/content/lesson-films";

const argv = process.argv.slice(2);
const flag = (key: string) => argv.includes(`--${key}`);
const option = (key: string, fallback?: string) => {
  const i = argv.indexOf(`--${key}`);
  return i >= 0 ? argv[i + 1]! : fallback;
};
const list = (key: string, fallback: string) =>
  option(key, fallback)!.split(",").filter(Boolean);

if (flag("compare")) {
  await compare(argv[argv.indexOf("--compare") + 1]!, argv[argv.indexOf("--compare") + 2]!);
  process.exit(0);
}

const out = option("out", "artifacts/perf-films")!;
const label = option("label", "run")!;
const runs = Number(option("runs", "1"));
const cpus = list("cpu", "6").map(Number);
const nets = list("net", "dsl");
const entries = list("entries", "pathways");
const films = list("films", "count-objects");
const noGpu = flag("no-gpu");
const viewport = (() => {
  const [width, height] = option("viewport", "1280x800")!.split("x").map(Number);
  return { width: width!, height: height! };
})();
const runDir = join(out, label);
await mkdir(runDir, { recursive: true });

/** Network profiles (download/upload in bytes per second, latency in ms). */
const NETWORKS: Record<string, { latency: number; down: number; up: number }> = {
  // A slow DSL line: 1.5 Mbit/s down, 384 kbit/s up, 60 ms.
  dsl: { latency: 60, down: (1.5 * 1024 * 1024) / 8, up: (384 * 1024) / 8 },
  // A good home connection: 50 Mbit/s down, 10 up, 10 ms.
  fast: { latency: 10, down: (50 * 1024 * 1024) / 8, up: (10 * 1024 * 1024) / 8 },
};
const TRACE_CATEGORIES = [
  "devtools.timeline",
  "disabled-by-default-devtools.timeline",
  "disabled-by-default-devtools.timeline.frame",
  "v8.execute",
  "v8",
  "disabled-by-default-v8.cpu_profiler",
  "blink.user_timing",
  "loading",
  "latencyInfo",
].join(",");

type Task = {
  start: number;
  ms: number;
  /** Time by kind inside the task: script, layout, style, gc, paint, parse. */
  kinds: Record<string, number>;
  self: { fn: string; ms: number }[];
  total: { fn: string; ms: number }[];
  stack: string[];
};
type Result = Record<string, unknown>;

// ---------------------------------------------------------------- tracing --

async function startTrace(cdp: CDPSession) {
  await cdp.send("Tracing.start", {
    categories: TRACE_CATEGORIES,
    transferMode: "ReturnAsStream",
    options: "sampling-frequency=10000",
  } as never);
}
async function stopTrace(cdp: CDPSession): Promise<any[]> {
  const done = new Promise<string>((resolve) =>
    cdp.once("Tracing.tracingComplete", (event: any) => resolve(event.stream)),
  );
  await cdp.send("Tracing.end");
  const stream = await done;
  let text = "";
  for (;;) {
    const chunk: any = await cdp.send("IO.read", { handle: stream, size: 1 << 22 });
    text += chunk.base64Encoded ? Buffer.from(chunk.data, "base64").toString() : chunk.data;
    if (chunk.eof) break;
  }
  await cdp.send("IO.close", { handle: stream });
  const parsed = JSON.parse(text);
  return Array.isArray(parsed) ? parsed : parsed.traceEvents;
}

const maps = new Map<string, SourceMapConsumer | null>();
async function sourceMap(url: string, origin: string) {
  if (!url.startsWith(origin) || !url.endsWith(".js")) return null;
  if (maps.has(url)) return maps.get(url)!;
  let consumer: SourceMapConsumer | null = null;
  try {
    const response = await fetch(`${url}.map`);
    if (response.ok) consumer = new SourceMapConsumer(await response.json());
  } catch (error) {
    console.warn(`No source map for ${url}`, error);
  }
  maps.set(url, consumer);
  return consumer;
}
async function frameName(frame: any, origin: string) {
  const { functionName, url, lineNumber, columnNumber } = frame;
  if (!url) return functionName || "(native)";
  const map = await sourceMap(url, origin);
  if (map) {
    const at = map.originalPositionFor({ line: lineNumber + 1, column: columnNumber });
    if (at.source)
      return `${at.name || functionName || "(anonymous)"} ${at.source.replace(/^.*?\/amp\//, "").replace(/^\.\.\//, "")}:${at.line}`;
  }
  return `${functionName || "(anonymous)"} ${url.replace(origin, "").replace(/^https?:\/\//, "")}:${lineNumber + 1}`;
}

const KIND: Record<string, string> = {
  FunctionCall: "script",
  EvaluateScript: "script",
  "v8.compile": "compile",
  "v8.compileModule": "compile",
  "V8.CompileCode": "compile",
  CompileScript: "compile",
  "v8.parseOnBackground": "compile",
  TimerFire: "script",
  EventDispatch: "script",
  FireAnimationFrame: "script",
  RunMicrotasks: "script",
  "v8.evaluateModule": "script",
  Layout: "layout",
  UpdateLayoutTree: "style",
  "Document::rebuildLayoutTree": "style",
  ParseHTML: "parse",
  ParseAuthorStyleSheet: "parse",
  MinorGC: "gc",
  MajorGC: "gc",
  "V8.GC_SCAVENGER": "gc",
  "BlinkGC.AtomicPhase": "gc",
  Paint: "paint",
  PrePaint: "paint",
  Layerize: "paint",
  UpdateLayer: "paint",
  "Decode Image": "decode",
  "ImageDecodeTask": "decode",
};

/** Main-thread tasks over 50 ms inside [from, to] (trace µs), with what they did. */
async function analyse(events: any[], origin: string, from: number, to: number) {
  // The renderer main thread with the most task time is the page's.
  const mains = events.filter(
    (e) => e.ph === "M" && e.name === "thread_name" && e.args?.name === "CrRendererMain",
  );
  let best: { pid: number; tid: number } | undefined, most = -1;
  for (const m of mains) {
    const busy = events
      .filter((e) => e.pid === m.pid && e.tid === m.tid && e.name === "RunTask" && e.dur)
      .reduce((s, e) => s + e.dur, 0);
    if (busy > most) {
      most = busy;
      best = { pid: m.pid, tid: m.tid };
    }
  }
  if (!best) return { tasks: [] as Task[], tbt: 0, longest: 0, busy: 0 };
  const on = events.filter((e) => e.pid === best!.pid && e.tid === best!.tid);
  const runTasks = on
    .filter((e) => e.name === "RunTask" && e.ph === "X" && e.ts >= from && e.ts <= to)
    .sort((a, b) => a.ts - b.ts);
  // The CPU profile of this thread.
  const nodes = new Map<number, any>();
  const samples: { t: number; node: number }[] = [];
  const profiles = events.filter((e) => e.name === "Profile" && e.pid === best!.pid);
  const ids = new Set(profiles.map((p) => p.id));
  let clock = new Map<string, number>(profiles.map((p) => [p.id, p.args.data.startTime]));
  for (const e of events) {
    if (e.name !== "ProfileChunk" || !ids.has(e.id)) continue;
    const cpu = e.args.data.cpuProfile ?? {};
    for (const n of cpu.nodes ?? []) nodes.set(n.id, n);
    const deltas: number[] = e.args.data.timeDeltas ?? [];
    let t = clock.get(e.id)!;
    (cpu.samples ?? []).forEach((s: number, i: number) => {
      t += deltas[i] ?? 0;
      samples.push({ t, node: s });
    });
    clock.set(e.id, t);
  }
  samples.sort((a, b) => a.t - b.t);
  const stackOf = (id: number) => {
    const frames: any[] = [];
    for (let n = nodes.get(id); n; n = nodes.get(n.parent)) frames.push(n.callFrame);
    return frames;
  };
  const tasks: Task[] = [];
  let tbt = 0,
    longest = 0,
    busy = 0;
  for (const task of runTasks) {
    const ms = task.dur / 1000;
    busy += ms;
    longest = Math.max(longest, ms);
    if (ms <= 50) continue;
    tbt += ms - 50;
    const end = task.ts + task.dur;
    const kinds: Record<string, number> = {};
    for (const e of on) {
      if (e.ph !== "X" || !e.dur || e.ts < task.ts || e.ts > end) continue;
      const kind = KIND[e.name];
      if (kind) kinds[kind] = (kinds[kind] ?? 0) + e.dur / 1000;
    }
    const inside = samples.filter((s) => s.t >= task.ts && s.t <= end);
    const self = new Map<string, number>(),
      total = new Map<string, number>(),
      stacks = new Map<string, { n: number; frames: string[] }>();
    const per = inside.length ? ms / inside.length : 0;
    for (const s of inside) {
      const frames = stackOf(s.node).filter(
        (f) => f && f.functionName !== "(root)" && f.functionName !== "(program)" && f.functionName !== "(idle)",
      );
      if (!frames.length) continue;
      const names = await Promise.all(frames.slice(0, 40).map((f) => frameName(f, origin)));
      self.set(names[0]!, (self.get(names[0]!) ?? 0) + per);
      for (const name of new Set(names)) total.set(name, (total.get(name) ?? 0) + per);
      const appFrames = names.filter((n) => !/^\(|node_modules|^[a-zA-Z_$]+ [^ ]*\/react-dom/.test(n)).slice(0, 8);
      const key = appFrames.join(" < ");
      const seen = stacks.get(key) ?? { n: 0, frames: appFrames };
      seen.n++;
      stacks.set(key, seen);
    }
    const top = (m: Map<string, number>, k: number) =>
      [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([fn, v]) => ({ fn, ms: Math.round(v) }));
    const heaviest = [...stacks.values()].sort((a, b) => b.n - a.n)[0];
    tasks.push({
      start: Math.round((task.ts - from) / 1000),
      ms: Math.round(ms),
      kinds: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, Math.round(v)])),
      self: top(self, 6),
      total: top(total, 14),
      stack: heaviest?.frames ?? [],
    });
  }
  return { tasks, tbt: Math.round(tbt), longest: Math.round(longest), busy: Math.round(busy) };
}
const markAt = (events: any[], name: string) =>
  events.find((e) => e.name === name && (e.cat ?? "").includes("blink.user_timing"))?.ts as
    | number
    | undefined;

// ---------------------------------------------------------------- page ----

/** The shell fixture's layout-shift recorder (app-shell-probe.ts) walks the
 * whole page every frame; measured here it would be counted as the app's
 * own work. Its frames are dropped; every other frame callback runs. */
const withoutShiftRecorder = () => {
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback: FrameRequestCallback) =>
    String(callback).includes("blankAfterContent") ? 0 : raf(callback);
};

/** In the page: frame times, the film's milestones and the audio/picture lag. */
const probe = () => {
  const w = window as any;
  if (w.__pf) return;
  const pf = (w.__pf = {
    frames: [] as number[],
    lag: [] as number[],
    marks: {} as Record<string, number>,
    recording: false,
  });
  const mark = (name: string) => {
    if (pf.marks[name] !== undefined) return;
    pf.marks[name] = performance.now();
    performance.mark(`pf:${name}`);
  };
  w.__pfMark = mark;
  const frame = (t: number) => {
    if (pf.recording) pf.frames.push(t);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  document.addEventListener(
    "click",
    (event) => {
      const target = event.target as HTMLElement;
      if (target.closest?.("[data-film-link], a[href*='/watch']")) mark("click");
      if (target.closest?.(".live-cover, .live-toggle")) mark("play-click");
      if (target.closest?.(".lesson-video-toggle")) mark("click");
    },
    true,
  );
  document.addEventListener(
    "playing",
    () => {
      mark("playing");
    },
    true,
  );
  // Cheap: the shell is found once, then only its own class and its toggle's
  // state are watched, so the probe never walks a large film's DOM.
  let shell: Element | null = null,
    toggle: HTMLButtonElement | null = null,
    audio: HTMLMediaElement | null = null,
    scrub: HTMLInputElement | null = null;
  const check = () => {
    if (!shell?.classList.contains("ready")) return;
    if (pf.marks.ready === undefined) {
      mark("ready");
      requestAnimationFrame(() => setTimeout(() => mark("first-frame")));
    }
    if (toggle && !toggle.disabled) {
      mark("controls");
      watch.disconnect();
    }
  };
  const watch = new MutationObserver(check);
  const find = new MutationObserver((records) => {
    for (const r of records)
      for (const n of r.addedNodes)
        if (n instanceof HTMLElement && n.classList.contains("live")) {
          shell = n;
          mark("shell");
          toggle = n.querySelector(".live-toggle");
          audio = n.querySelector("audio");
          scrub = n.querySelector(".live-scrub");
          (window as any).__pfCover = n.querySelector(".live-cover");
          find.disconnect();
          watch.observe(n, { attributes: true, attributeFilter: ["class"] });
          if (toggle) watch.observe(toggle, { attributes: true, attributeFilter: ["disabled"] });
          return;
        }
  });
  find.observe(document, { subtree: true, childList: true });
  setInterval(() => {
    if (!pf.recording) return;
    if (audio && scrub && !audio.paused)
      pf.lag.push(audio.currentTime - Number(scrub.value));
  }, 50);
};

async function heap(cdp: CDPSession) {
  await cdp.send("HeapProfiler.collectGarbage");
  const { metrics } = (await cdp.send("Performance.getMetrics")) as any;
  const get = (name: string) => metrics.find((m: any) => m.name === name)?.value ?? 0;
  return {
    usedMB: +(get("JSHeapUsedSize") / 1048576).toFixed(1),
    nodes: get("Nodes"),
    listeners: get("JSEventListeners"),
  };
}

/** Bytes and requests, by kind, as the network saw them. */
function network(cdp: CDPSession) {
  const requests = new Map<
    string,
    { url: string; type: string; bytes: number; status?: number; cache?: string; encoding?: string; mime?: string; fromCache?: boolean; t: number }
  >();
  let counting = false;
  cdp.on("Network.requestWillBeSent", (e: any) => {
    if (!counting) return;
    requests.set(e.requestId, { url: e.request.url, type: e.type ?? "", bytes: 0, t: e.timestamp });
  });
  cdp.on("Network.responseReceived", (e: any) => {
    const r = requests.get(e.requestId);
    if (!r) return;
    const h = Object.fromEntries(
      Object.entries(e.response.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]),
    );
    r.status = e.response.status;
    r.cache = h["cache-control"];
    r.encoding = h["content-encoding"];
    r.mime = e.response.mimeType;
    r.fromCache = e.response.fromDiskCache || e.response.fromServiceWorker;
  });
  cdp.on("Network.dataReceived", (e: any) => {
    const r = requests.get(e.requestId);
    if (r) r.bytes += e.encodedDataLength;
  });
  cdp.on("Network.loadingFinished", (e: any) => {
    const r = requests.get(e.requestId);
    if (r && e.encodedDataLength > r.bytes) r.bytes = e.encodedDataLength;
  });
  return {
    start() {
      requests.clear();
      counting = true;
    },
    stop() {
      counting = false;
      const all = [...requests.values()];
      const kind = (r: (typeof all)[number]) =>
        /\/amp\/films\/.*data\.json/.test(r.url)
          ? "film-data"
          : /\.(m4a|mp4|webm)(\?|$)/.test(r.url)
            ? "media"
            : /\.js(\?|$)/.test(r.url)
              ? "js"
              : /\.css(\?|$)/.test(r.url)
                ? "css"
                : /\.(woff2?|ttf)(\?|$)/.test(r.url)
                  ? "font"
                  : /\.(png|jpe?g|webp|avif|svg|gif)(\?|$)/.test(r.url)
                    ? "image"
                    : /\/api\//.test(r.url)
                      ? "api"
                      : "other";
      const by: Record<string, { n: number; kB: number }> = {};
      for (const r of all) {
        const k = kind(r);
        by[k] ??= { n: 0, kB: 0 };
        by[k]!.n++;
        by[k]!.kB += r.bytes / 1024;
      }
      for (const v of Object.values(by)) v.kB = Math.round(v.kB);
      return {
        requests: all.length,
        kB: Math.round(all.reduce((s, r) => s + r.bytes, 0) / 1024),
        byKind: by,
        list: all.map((r) => ({
          url: r.url.replace(/^https?:\/\/[^/]+/, ""),
          host: new URL(r.url).host,
          kind: kind(r),
          kB: +(r.bytes / 1024).toFixed(1),
          status: r.status,
          cache: r.cache,
          encoding: r.encoding,
        })),
      };
    },
  };
}

async function slow(cdp: CDPSession, cpu: number, net: string) {
  const n = NETWORKS[net]!;
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: n.latency,
    downloadThroughput: n.down,
    uploadThroughput: n.up,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
}

const quiet = (page: Page, ms = 1500) =>
  page.evaluate(
    (ms) =>
      new Promise<void>((resolve) => {
        let last = performance.now();
        new PerformanceObserver(() => (last = performance.now())).observe({
          type: "resource",
          buffered: false,
        });
        const check = () =>
          performance.now() - last > ms ? resolve() : setTimeout(check, 200);
        check();
      }),
    ms,
  );

/** The film's data parsed as the player parses it (JSON from the response), timed. */
async function parseTime(page: Page, url: string) {
  return page.evaluate(async (url) => {
    const text = await (await fetch(url, { credentials: "omit" })).text();
    const times: number[] = [];
    for (let i = 0; i < 3; i++) {
      const t = performance.now();
      JSON.parse(text);
      times.push(performance.now() - t);
    }
    times.sort((a, b) => a - b);
    return { ms: +times[1]!.toFixed(1), kB: Math.round(text.length / 1024) };
  }, url);
}

const median = (xs: number[]) => {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)]! : NaN;
};
const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))]! : NaN;
};
function dropped(frames: number[]) {
  let drops = 0,
    worst = 0;
  for (let i = 1; i < frames.length; i++) {
    const gap = frames[i]! - frames[i - 1]!;
    worst = Math.max(worst, gap);
    drops += Math.max(0, Math.round(gap / (1000 / 60)) - 1);
  }
  return { frames: frames.length, dropped: drops, worstGapMs: Math.round(worst) };
}

// ---------------------------------------------------------------- films ---

function filmKey(name: string) {
  const film = lessonFilms[name] ?? Object.values(lessonFilms).find((f) => f.id === name);
  if (!film) throw new Error(`No film ${name}`);
  const key = lessonFilms[name] ? name : Object.keys(lessonFilms).find((k) => lessonFilms[k] === film)!;
  return { key, film };
}

async function filmRun(
  fixture: ShellFixture,
  browser: Browser,
  entry: string,
  name: string,
  cpu: number,
  net: string,
): Promise<Result> {
  const { key, film } = filmKey(name);
  const context = await fixture.context(browser, "paid", { viewport });
  const page = await context.newPage();
  page.setDefaultTimeout(240_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.addInitScript(withoutShiftRecorder);
  await page.addInitScript(probe);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  const net0 = network(cdp);
  await cdp.send("Network.enable");
  // Load the screen the film opens from, quickly, then slow everything down.
  let watch;
  if (entry === "pathways") {
    await page.goto(`${fixture.origin}/lessons?topic=${key}`);
    await page.waitForURL((url) => url.pathname.endsWith("/pathways"));
    watch = page.getByRole("link", { name: /Watch lesson/ }).first();
  } else if (entry === "practice") {
    const skill = Object.values(lessonFilms).length && film.skill;
    await page.goto(
      `${fixture.origin}/practice?${skill ? `skill=${skill}&` : ""}template=${key.split("--")[0]}`,
    );
    await page.locator("[data-problem-id]").waitFor();
    await page.getByRole("button", { name: "Lesson", exact: true }).click();
    watch = page.getByRole("dialog").getByRole("link", { name: /Watch lesson/ });
  } else {
    // Its own address, as a shared link or a reload: the whole app loads slowed.
    await page.goto(`${fixture.origin}/pathways`);
  }
  if (watch) await watch.waitFor();
  await quiet(page);
  const before = await heap(cdp);
  await slow(cdp, cpu, net);
  await startTrace(cdp);
  net0.start();
  if (watch) {
    await watch.click();
  } else {
    await page.evaluate(() => (window as any).__pfMark("click"));
    await page.goto(`${fixture.origin}/lessons/${key}/watch`);
    await page.evaluate(() => (window as any).__pfMark("click"));
  }
  await page.waitForFunction(() => (window as any).__pf.marks.controls !== undefined, undefined, { polling: 100 });
  // The cover's centre, read from the element the probe kept (no query over
  // the film's DOM), clicked as a person does.
  const cover = await page.evaluate(() => {
    const r = (window as any).__pfCover.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.click(cover.x, cover.y);
  await page.waitForFunction(() => (window as any).__pf.marks.playing !== undefined, undefined, { polling: 100 });
  await page.evaluate(() => ((window as any).__pf.recording = true));
  await page.waitForTimeout(10_000);
  await page.evaluate(() => ((window as any).__pf.recording = false));
  const pf = await page.evaluate(() => (window as any).__pf);
  const events = await stopTrace(cdp);
  const bytes = net0.stop();
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  const parse = await parseTime(page, film.dataUrl);
  const playingHeap = await heap(cdp);
  await page.getByRole("link", { name: "Close film", exact: true }).click();
  await page.waitForFunction(() => !document.querySelector(".live"));
  await page.waitForTimeout(500);
  const closed = await heap(cdp);
  const origin = fixture.origin;
  const click = markAt(events, "pf:click") ?? events.find((e) => e.ts)!.ts;
  const playing = markAt(events, "pf:playing")!;
  const opening = await analyse(events, origin, click, playing);
  const steady = await analyse(events, origin, playing, playing + 10_000_000);
  const traceFile = join(runDir, `trace-${entry}-${key}-cpu${cpu}-${net}${noGpu ? "-nogpu" : ""}-${Date.now()}.json.gz`);
  await writeFile(traceFile, gzipSync(JSON.stringify(events)));
  await context.close();
  const m = pf.marks;
  return {
    entry,
    film: film.id,
    key,
    cpu,
    net,
    gpu: !noGpu,
    durationS: film.duration,
    clickToShellMs: Math.round(m.shell - m.click),
    clickToFirstFrameMs: Math.round(m["first-frame"] - m.click),
    clickToControlsMs: Math.round(m.controls - m.click),
    playClickToAudioMs: Math.round(m.playing - m["play-click"]),
    clickToAudioMs: Math.round(m.playing - m.click),
    opening: { longestMs: opening.longest, tbtMs: opening.tbt, busyMs: opening.busy, tasks: opening.tasks },
    steady: { longestMs: steady.longest, tbtMs: steady.tbt, tasks: steady.tasks },
    playback: dropped(pf.frames),
    lagMs: {
      median: Math.round(median(pf.lag) * 1000),
      p95: Math.round(pct(pf.lag, 0.95) * 1000),
      max: Math.round(Math.max(...pf.lag) * 1000),
    },
    heap: { before, playing: playingHeap, closed },
    dataParse: parse,
    network: bytes,
    errors,
    trace: traceFile,
  };
}

/** The lesson video (MP4) in the add-fractions lesson, opened and played. */
async function videoRun(fixture: ShellFixture, browser: Browser, cpu: number, net: string) {
  const context = await fixture.context(browser, "paid", { viewport });
  const page = await context.newPage();
  page.setDefaultTimeout(240_000);
  await page.addInitScript(withoutShiftRecorder);
  await page.addInitScript(probe);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  const net0 = network(cdp);
  await page.goto(`${fixture.origin}/lessons?topic=add-fractions`);
  await page.waitForURL((url) => url.pathname.endsWith("/pathways"));
  const toggle = page.getByRole("button", { name: /Watch an example/ });
  await toggle.waitFor();
  await quiet(page);
  const before = await heap(cdp);
  await slow(cdp, cpu, net);
  await startTrace(cdp);
  net0.start();
  await toggle.click();
  const video = page.locator(".lesson-video video");
  await video.waitFor();
  await page.evaluate(() => {
    const v = document.querySelector<HTMLVideoElement>(".lesson-video video")!;
    (window as any).__pfMark("play-click");
    void v.play();
  });
  await page.waitForFunction(() => (window as any).__pf.marks.playing !== undefined, undefined, { polling: 100 });
  await page.evaluate(() => ((window as any).__pf.recording = true));
  await page.waitForTimeout(10_000);
  const pf = await page.evaluate(() => (window as any).__pf);
  const q = await page.evaluate(() => {
    const v = document.querySelector<HTMLVideoElement>(".lesson-video video")!;
    return v.getVideoPlaybackQuality?.();
  });
  const events = await stopTrace(cdp);
  const bytes = net0.stop();
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  const after = await heap(cdp);
  const click = markAt(events, "pf:click")!;
  const playing = markAt(events, "pf:playing")!;
  const opening = await analyse(events, fixture.origin, click, playing);
  const steady = await analyse(events, fixture.origin, playing, playing + 10_000_000);
  const traceFile = join(runDir, `trace-video-cpu${cpu}-${net}${noGpu ? "-nogpu" : ""}-${Date.now()}.json.gz`);
  await writeFile(traceFile, gzipSync(JSON.stringify(events)));
  await context.close();
  return {
    entry: "video",
    cpu,
    net,
    gpu: !noGpu,
    clickToAudioMs: Math.round(pf.marks.playing - pf.marks.click),
    playClickToAudioMs: Math.round(pf.marks.playing - pf.marks["play-click"]),
    opening: { longestMs: opening.longest, tbtMs: opening.tbt, tasks: opening.tasks },
    steady: { longestMs: steady.longest, tbtMs: steady.tbt, tasks: steady.tasks },
    playback: dropped(pf.frames),
    videoQuality: q && { total: q.totalVideoFrames, dropped: q.droppedVideoFrames },
    heap: { before, after },
    network: bytes,
    trace: traceFile,
  };
}

/** The pitch film on the home page, as a new visitor: poster, tap, play. */
async function pitchRun(fixture: ShellFixture, browser: Browser, cpu: number, net: string) {
  const context = await fixture.context(browser, "guest", { viewport });
  const page = await context.newPage();
  page.setDefaultTimeout(240_000);
  await page.addInitScript(withoutShiftRecorder);
  await page.addInitScript(probe);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  const net0 = network(cdp);
  await page.goto(`${fixture.origin}/`);
  const play = page.getByRole("button", { name: /^Play video/ });
  await play.waitFor();
  await quiet(page);
  const before = await heap(cdp);
  await slow(cdp, cpu, net);
  await startTrace(cdp);
  net0.start();
  await page.evaluate(() => (window as any).__pfMark("click"));
  await play.click();
  await page.waitForFunction(() => (window as any).__pf.marks.playing !== undefined, undefined, { polling: 100 });
  await page.evaluate(() => ((window as any).__pf.recording = true));
  await page.waitForTimeout(10_000);
  const pf = await page.evaluate(() => (window as any).__pf);
  const q = await page.evaluate(() => {
    const v = document.querySelector<HTMLVideoElement>("figure video")!;
    return v.getVideoPlaybackQuality?.();
  });
  const events = await stopTrace(cdp);
  const bytes = net0.stop();
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  const after = await heap(cdp);
  const click = markAt(events, "pf:click")!;
  const playing = markAt(events, "pf:playing")!;
  const opening = await analyse(events, fixture.origin, click, playing);
  const steady = await analyse(events, fixture.origin, playing, playing + 10_000_000);
  const traceFile = join(runDir, `trace-pitch-cpu${cpu}-${net}${noGpu ? "-nogpu" : ""}-${Date.now()}.json.gz`);
  await writeFile(traceFile, gzipSync(JSON.stringify(events)));
  await context.close();
  return {
    entry: "pitch",
    cpu,
    net,
    gpu: !noGpu,
    clickToAudioMs: Math.round(pf.marks.playing - pf.marks.click),
    opening: { longestMs: opening.longest, tbtMs: opening.tbt, tasks: opening.tasks },
    steady: { longestMs: steady.longest, tbtMs: steady.tbt, tasks: steady.tasks },
    playback: dropped(pf.frames),
    videoQuality: q && { total: q.totalVideoFrames, dropped: q.droppedVideoFrames },
    heap: { before, after },
    network: bytes,
    trace: traceFile,
  };
}

// ---------------------------------------------------------------- pages ---

const vitals = () => {
  const w = window as any;
  w.__vitals = { lcp: 0, cls: 0, lcpEl: "" };
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as any[]) {
      w.__vitals.lcp = e.startTime;
      w.__vitals.lcpEl = `${e.element?.tagName ?? ""}.${e.element?.className ?? ""} ${e.url ?? ""}`.slice(0, 120);
    }
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as any[]) if (!e.hadRecentInput) w.__vitals.cls += e.value;
  }).observe({ type: "layout-shift", buffered: true });
};

/** The first load of a screen, slowed, from navigation to quiet. */
async function pageRun(
  fixture: ShellFixture,
  browser: Browser,
  name: string,
  state: "guest" | "paid",
  path: string,
  ready: (page: Page) => Promise<unknown>,
  cpu: number,
  net: string,
) {
  const context = await fixture.context(browser, state, { viewport });
  const page = await context.newPage();
  page.setDefaultTimeout(240_000);
  await page.addInitScript(withoutShiftRecorder);
  await page.addInitScript(vitals);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  const net0 = network(cdp);
  await slow(cdp, cpu, net);
  await page.goto("about:blank");
  await startTrace(cdp);
  net0.start();
  const t0 = Date.now();
  await page.goto(`${fixture.origin}${path}`);
  await ready(page);
  const readyMs = Date.now() - t0;
  await quiet(page, 2000);
  const v = await page.evaluate(() => (window as any).__vitals);
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
    return { dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd) };
  });
  const events = await stopTrace(cdp);
  const bytes = net0.stop();
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  const h = await heap(cdp);
  const navStart =
    events.find((e) => e.name === "navigationStart" && e.args?.data?.documentLoaderURL?.startsWith(fixture.origin))?.ts ??
    events.find((e) => e.ts)!.ts;
  const a = await analyse(events, fixture.origin, navStart, Infinity);
  const traceFile = join(runDir, `trace-page-${name}-cpu${cpu}-${net}${noGpu ? "-nogpu" : ""}-${Date.now()}.json.gz`);
  await writeFile(traceFile, gzipSync(JSON.stringify(events)));
  await context.close();
  return {
    entry: `page:${name}`,
    cpu,
    net,
    gpu: !noGpu,
    readyMs,
    lcpMs: Math.round(v.lcp),
    lcpElement: v.lcpEl,
    cls: +v.cls.toFixed(4),
    ...nav,
    longestMs: a.longest,
    tbtMs: a.tbt,
    tasks: a.tasks,
    heap: h,
    network: bytes,
    trace: traceFile,
  };
}

/** Heap over a 30-problem practice session (skips: every problem shown and left). */
async function sessionRun(fixture: ShellFixture, browser: Browser) {
  const context = await fixture.context(browser, "starter", { viewport });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  await page.goto(`${fixture.origin}/practice`);
  await page.locator("[data-problem-id]").waitFor();
  const samples: { problem: number; usedMB: number; nodes: number; listeners: number }[] = [];
  samples.push({ problem: 0, ...(await heap(cdp)) });
  let shown = 0;
  // A sheet that opens over practice (a first result, a plan) is closed as
  // a person closes it, with Escape, before the next problem.
  const sheets: string[] = [];
  // A probe that fails reads as "no": logged, never fatal.
  const no = <T,>(what: string, value: T) => (error: Error) => {
    console.error(`session: ${what}: ${error.message.split("\n")[0]}`);
    return value;
  };
  const clear = async () => {
    const open = page.locator("[role=dialog][data-state=open], dialog[open]");
    for (let k = 0; k < 4 && (await open.count()); k++) {
      const name = ((await open.first().getAttribute("aria-label")) ?? (await open.first().locator("h1,h2,h3").first().textContent().catch(no("sheet title", ""))) ?? "").trim();
      if (!sheets.includes(name)) sheets.push(name);
      if (k < 2) await page.keyboard.press("Escape");
      else {
        const close = open.first().getByRole("button", { name: /^(Close|Not now|Later|Done|Continue|Keep practicing|Back to practice)/i }).first();
        if (await close.count()) await close.click();
        else await page.keyboard.press("Escape");
      }
      await page.waitForTimeout(400);
    }
  };
  for (let i = 1; i <= 30; i++) {
    await clear();
    const skip = page.getByRole("button", { name: /^Skip/ });
    // A count of problems done opens as a sheet a moment after Next.
    for (let k = 0; k < 6 && !(await skip.isEnabled().catch(no("Skip enabled", false))); k++) {
      const keep = page.getByRole("button", { name: /^Keep practicing/ });
      if (await keep.isVisible().catch(no("Keep practicing shown", false))) {
        sheets.push("Keep practicing");
        await keep.click();
      } else await clear();
      await page.waitForTimeout(500);
    }
    if (!(await skip.isEnabled().catch(no("Skip enabled", false)))) break;
    await skip.click();
    await clear();
    await page.getByRole("button", { name: /^Next/ }).click();
    await page.locator("[data-problem-id]").waitFor();
    shown = i;
    if (i % 5 === 0) samples.push({ problem: i, ...(await heap(cdp)) });
  }
  if (shown < 30) {
    await page.screenshot({ path: join(runDir, "session-stopped.png") });
    console.error(`session stopped after ${shown} problems; sheets seen: ${JSON.stringify(sheets)}`);
  }
  await context.close();
  return { entry: "session", problems: shown, samples, sheets };
}

// ---------------------------------------------------------------- frames --

/** Still frames of a film at fixed moments, in both layouts, unthrottled. */
async function frames(fixture: ShellFixture, browser: Browser, names: string[]) {
  const dir = join(runDir, "frames");
  await mkdir(dir, { recursive: true });
  for (const name of names) {
    const { key, film } = filmKey(name);
    for (const vp of [
      { width: 1280, height: 800 },
      { width: 390, height: 844 },
    ]) {
      const context = await fixture.context(browser, "paid", { viewport: vp });
      const page = await context.newPage();
      page.setDefaultTimeout(120_000);
      await page.goto(`${fixture.origin}/lessons/${key}/watch`);
      await page.waitForFunction(() => {
        const t = document.querySelector<HTMLButtonElement>(".live-toggle");
        return t && !t.disabled;
      });
      await page.evaluate(() => document.fonts.ready);
      // The poster, as it first shows; with --settle, once the page has had
      // that long to finish its idle work (a lazy film fits its shots then).
      await page.waitForTimeout(Number(option("settle", "300")));
      await page.locator(".live-frame").screenshot({ path: join(dir, `${film.id}-${vp.width}-poster.png`), animations: "disabled" });
      const d = film.duration;
      for (const t of [0.5, 2, 7.3, d * 0.25, d * 0.5, d * 0.75, d - 1].map((x) => +x.toFixed(1))) {
        await page.getByRole("slider", { name: "Film position" }).fill(String(t));
        await page.waitForFunction(
          (t) => Math.abs((document.querySelector("audio")?.currentTime ?? -1) - t) < 0.2,
          t,
        );
        // the frame is drawn from the slider's input; settle a frame
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        await page.locator(".live-frame").screenshot({ path: join(dir, `${film.id}-${vp.width}-${t}.png`), animations: "disabled" });
      }
      await context.close();
    }
  }
}
async function compare(a: string, b: string) {
  const names = (await readdir(a)).filter((n) => n.endsWith(".png"));
  let same = 0;
  const differ: string[] = [];
  // Byte-equal files are the same picture; any others are decoded and
  // compared pixel by pixel in the browser.
  const browser = await secureChromium(rawChromium).launch();
  const page = await browser.newPage();
  // tsx names the functions it sends to the page with a helper the page lacks.
  await page.evaluate("globalThis.__name ??= (f) => f");
  for (const n of names) {
    if (!existsSync(join(b, n))) {
      differ.push(`${n}: missing in ${b}`);
      continue;
    }
    const x = await readFile(join(a, n)),
      y = await readFile(join(b, n));
    if (x.equals(y)) {
      same++;
      continue;
    }
    const off = await page.evaluate(
      async ([x, y]) => {
        const pixels = async (src: string) => {
          const image = new Image();
          image.src = src;
          await image.decode();
          const canvas = new OffscreenCanvas(image.width, image.height);
          const pen = canvas.getContext("2d")!;
          pen.drawImage(image, 0, 0);
          return pen.getImageData(0, 0, image.width, image.height);
        };
        const p = await pixels(x!),
          q = await pixels(y!);
        if (p.width !== q.width || p.height !== q.height) return -1;
        let n = 0;
        for (let i = 0; i < p.data.length; i += 4)
          if (p.data[i] !== q.data[i] || p.data[i + 1] !== q.data[i + 1] || p.data[i + 2] !== q.data[i + 2] || p.data[i + 3] !== q.data[i + 3]) n++;
        return n;
      },
      [`data:image/png;base64,${x.toString("base64")}`, `data:image/png;base64,${y.toString("base64")}`],
    );
    if (off) differ.push(`${n}: ${off < 0 ? "size differs" : `${off} pixels differ`}`);
    else same++;
  }
  await browser.close();
  console.log(JSON.stringify({ compared: names.length, identical: same, differ }, null, 1));
}

// ---------------------------------------------------------------- main ----

const fixture = await startShellFixture({
  webPort: Number(option("port", "4993")),
  production: !flag("dev"),
});
const browser = await secureChromium(rawChromium).launch({
  args: noGpu ? ["--disable-gpu", "--use-gl=swiftshader", "--disable-gpu-compositing"] : [],
});
const results: Result[] = [];
const save = async () =>
  writeFile(join(runDir, "results.json"), JSON.stringify(results, null, 1));
try {
  if (flag("frames")) {
    await frames(fixture, browser, films);
  } else {
    for (const cpu of cpus)
      for (const net of nets)
        for (let run = 0; run < runs; run++)
          for (const entry of entries) {
            const one = async (fn: () => Promise<Result>, what: string) => {
              try {
                const r = await fn();
                results.push({ run, ...r });
                const o: any = r;
                console.log(
                  `${label} ${what} cpu${cpu} ${net} run${run}: longest ${o.opening?.longestMs ?? o.longestMs} ms, TBT ${o.opening?.tbtMs ?? o.tbtMs} ms` +
                    (o.clickToFirstFrameMs !== undefined ? `, first frame ${o.clickToFirstFrameMs} ms, audio ${o.clickToAudioMs} ms, steady longest ${o.steady.longestMs} ms, dropped ${o.playback.dropped}` : "") +
                    (o.lcpMs !== undefined ? `, LCP ${o.lcpMs} ms, CLS ${o.cls}, ${o.network.kB} kB/${o.network.requests} req` : ""),
                );
              } catch (error) {
                console.error(`${label} ${what} cpu${cpu} ${net} run${run} failed`, error);
                results.push({ run, entry: what, cpu, net, failed: String(error) });
              }
              await save();
            };
            if (["pathways", "practice", "direct"].includes(entry))
              for (const film of films)
                await one(() => filmRun(fixture, browser, entry, film, cpu, net), `${entry}:${film}`);
            else if (entry === "video") await one(() => videoRun(fixture, browser, cpu, net), "video");
            else if (entry === "pitch") await one(() => pitchRun(fixture, browser, cpu, net), "pitch");
            else if (entry === "pages") {
              const pages: [string, "guest" | "paid", string, (p: Page) => Promise<unknown>][] = [
                ["home", "guest", "/", (p) => p.getByRole("button", { name: /^Play video/ }).waitFor()],
                ["sign-in", "guest", "/sign-in", (p) => p.locator("input[type=email], input[name=email]").first().waitFor()],
                ["practice", "paid", "/practice", (p) => p.locator("[data-problem-id]").waitFor()],
                ["pathways", "paid", "/pathways", (p) => p.locator("[data-layer-frame], main h1, main").first().waitFor()],
              ];
              for (const [name, state, path, ready] of pages)
                await one(() => pageRun(fixture, browser, name, state, path, ready, cpu, net), `page:${name}`);
            } else if (entry === "session") await one(() => sessionRun(fixture, browser), "session");
          }
    // Medians over runs, per entry, film, cpu and network.
    const groups = new Map<string, any[]>();
    for (const r of results as any[]) {
      if (r.failed) continue;
      const k = `${r.entry}|${r.film ?? ""}|${r.cpu}|${r.net}`;
      groups.set(k, [...(groups.get(k) ?? []), r]);
    }
    const summary = [...groups].map(([k, rs]) => {
      const m = (f: (r: any) => number) => median(rs.map(f));
      return {
        key: k,
        runs: rs.length,
        longestOpenMs: m((r) => r.opening?.longestMs ?? r.longestMs),
        tbtOpenMs: m((r) => r.opening?.tbtMs ?? r.tbtMs),
        clickToFirstFrameMs: m((r) => r.clickToFirstFrameMs),
        clickToControlsMs: m((r) => r.clickToControlsMs),
        clickToAudioMs: m((r) => r.clickToAudioMs),
        steadyLongestMs: m((r) => r.steady?.longestMs),
        steadyTbtMs: m((r) => r.steady?.tbtMs),
        droppedFrames: m((r) => r.playback?.dropped),
        lagMedianMs: m((r) => r.lagMs?.median),
        lagP95Ms: m((r) => r.lagMs?.p95),
        heapBeforeMB: m((r) => r.heap?.before?.usedMB),
        heapPlayingMB: m((r) => r.heap?.playing?.usedMB ?? r.heap?.after?.usedMB),
        heapClosedMB: m((r) => r.heap?.closed?.usedMB),
        kB: m((r) => r.network?.kB),
        requests: m((r) => r.network?.requests),
        lcpMs: m((r) => r.lcpMs),
        cls: m((r) => r.cls),
        dataParseMs: m((r) => r.dataParse?.ms),
      };
    });
    await writeFile(join(runDir, "summary.json"), JSON.stringify(summary, null, 1));
    console.table(summary);
  }
} finally {
  await browser.close().catch((error) => console.error("browser close", error));
  await fixture.close().catch((error) => console.error("fixture close", error));
}
process.exit(0);
