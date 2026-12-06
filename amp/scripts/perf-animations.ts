import { secureChromium } from "../browser-security.mjs";
/**
 * Every animation a learner meets in practice, measured on a slow machine.
 *
 * A Colorful learner answers a run of problems (typed, so every answer is
 * the same gesture) while the DevTools protocol slows the CPU and records a
 * trace around each step: the first problem arriving, each answer's feedback
 * and celebration (Earned, a streak of 3 and 5, Strong, a miss, the tenth
 * point), each new problem and its world turning, the menu's sheet, the
 * first result's sheet, and a few seconds of reading with nothing touched.
 * For each step it reports, from the trace: frames wanted, presented and
 * dropped with the frame-interval percentiles and the worst gap, long tasks
 * (over 50 ms) with what filled them, style recalcs, layouts and forced
 * reflows, paint and raster time, animations the compositor could not run
 * (with Chrome's reasons), and from the page: the JS heap and the
 * protocol's own task counters.
 *
 * It serves a production build (the app as learners get it). Build it first,
 * then run (heavy: through the machine's slot runner):
 *
 *   npx vite build --outDir artifacts/perf-animations/dist
 *   AMP_TEST_DATABASE_URL=postgres://…/amp_scratch_x \
 *     npx tsx scripts/perf-animations.ts [options]
 *
 *   --dist <dir>         the build to serve (default artifacts/perf-animations/dist)
 *   --dev                serve the Vite dev server instead (not representative)
 *   --throttle 4,6,20    CPU slow-down factors (default 6)
 *   --render gpu,software  software: --disable-gpu, a weak integrated GPU's stand-in
 *   --repeat 3           runs per configuration (medians are reported)
 *   --viewport 1366x768  a common budget laptop's screen
 *   --look bold|calm     the learner's look (default bold: Colorful)
 *   --steps a,b          only the named steps (still played in order)
 *   --layers             also count composited layers per step (LayerTree;
 *                        a separate pass, its timings are not used)
 *   --shots <dir>        instead of timing: screenshots of each animation
 *                        paused at fixed times into it (before/after checks;
 *                        ids are fixed, so each needs a new scratch database:
 *                        school event history keeps them)
 *   --keep-traces        keep each step's raw trace (gzip)
 *   --categories a,b     more trace categories, for a kept trace (stack
 *                        capture is left out by default: it slows every
 *                        timer and layout the page starts)
 *   --profile            sample JavaScript too: each long task names the
 *                        functions it spent most time in (an unminified
 *                        build, --minify false, gives readable names)
 *   --without-rules <re> experiments only: take out the style rules whose
 *                        selector matches, after the first problem
 *   --out <dir>          where results go
 *                        (default artifacts/perf-animations/run-<time>)
 *
 * Writes <out>/results.json (every run, every step) and <out>/summary.md
 * (medians per configuration and step).
 */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { cpus, loadavg } from "node:os";
import { resolve } from "node:path";
import { createRequire, syncBuiltinESMExports } from "node:module";
import {
  chromium as rawChromium,
  type BrowserContext,
  type CDPSession,
  type Page,
} from "playwright";
import { createServer, preview } from "vite";
import { buildApp } from "../src/server/app";
import { PostgresRepository } from "../src/server/repository";
import { ApiError } from "../src/server/repository";
import { registerFamilyRoutes } from "../src/family/routes.js";
import { registerSchoolRoutes } from "../src/schools/routes.js";
import { migrate } from "./migrate";
import { practicePath } from "../src/web/features/spaces/identity";

const chromium = secureChromium(rawChromium);
const url = process.env.AMP_TEST_DATABASE_URL;
if (!url) throw Error("AMP_TEST_DATABASE_URL is required");

// ── Options ────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const option = (name: string, fallback: string) => {
  const at = argv.indexOf(`--${name}`);
  return at >= 0 && argv[at + 1] ? argv[at + 1]! : fallback;
};
const flag = (name: string) => argv.includes(`--${name}`);
const here = new URL("../", import.meta.url).pathname;
const dev = flag("dev");
const dist = resolve(here, option("dist", "artifacts/perf-animations/dist"));
const throttles = option("throttle", "6").split(",").map(Number);
const renders = option("render", "gpu").split(",") as ("gpu" | "software")[];
const repeat = Number(option("repeat", "1"));
const [vw, vh] = option("viewport", "1366x768").split("x").map(Number) as [
  number,
  number,
];
const look = option("look", "bold") as "bold" | "calm";
const only = option("steps", "").split(",").filter(Boolean);
const layersPass = flag("layers");
const shotsDir = argv.includes("--shots")
  ? resolve(option("shots", "artifacts/perf-animations/shots"))
  : null;
const keepTraces = flag("keep-traces");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const out = resolve(
  here,
  option("out", `artifacts/perf-animations/run-${stamp}`),
);
await mkdir(out, { recursive: true });
if (!dev && !existsSync(`${dist}/index.html`))
  throw Error(
    `No build at ${dist}: npx vite build --outDir ${dist} (or pass --dev)`,
  );

// ── The app: its API on a scratch database, the build in front of it ───
const WEB = Number(process.env.AMP_PERF_WEB_PORT ?? 4876);
const API = WEB + 1;
/** The account this check signs in as: AMP's own accounts, answered by the
 * page's session route below, and by this loopback-only authenticator. */
const ACCOUNT = "amp|perf-animations";
const TOKEN = "perf-animations-token";
const authenticate = async (request: {
  ip: string;
  headers: Record<string, unknown>;
}) => {
  if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(request.ip))
    throw new ApiError(403, "Loopback only");
  if (request.headers.authorization !== `Bearer ${TOKEN}`)
    throw new ApiError(401, "Sign in to continue");
  return ACCOUNT;
};
await migrate(url);
const repository = new PostgresRepository(url, { development: true });
const app = buildApp({ repository, authenticate, development: true });
await registerFamilyRoutes(app, {
  pool: repository.pool,
  authenticate,
  development: true,
});
await registerSchoolRoutes(app, { pool: repository.pool, authenticate });
await app.listen({ host: "127.0.0.1", port: API });
const origin = `http://127.0.0.1:${WEB}`;
const proxy = { "/api": { target: `http://127.0.0.1:${API}` } };
const web = dev
  ? await createServer({
      root: here,
      configFile: `${here}vite.config.ts`,
      cacheDir: `${here}artifacts/perf-animations/vite-cache`,
      logLevel: "error",
      server: { host: "127.0.0.1", port: WEB, strictPort: true, proxy },
    })
  : await preview({
      root: here,
      configFile: `${here}vite.config.ts`,
      logLevel: "error",
      build: { outDir: dist },
      preview: { host: "127.0.0.1", port: WEB, strictPort: true, proxy },
    });
if ("listen" in web) await web.listen();

// ── What the trace records ─────────────────────────────────────────────
const CATEGORIES = [
  "devtools.timeline",
  "disabled-by-default-devtools.timeline",
  "disabled-by-default-devtools.timeline.frame",
  "blink.animations",
  "blink.user_timing",
  "benchmark",
  "toplevel",
  "cc",
  "gpu",
  "viz",
  "v8.execute",
  "loading",
  ...(flag("profile") ? ["disabled-by-default-v8.cpu_profiler"] : []),
  // Anything else to record (kept traces only), e.g.
  // disabled-by-default-devtools.timeline.invalidationTracking.
  ...option("categories", "").split(",").filter(Boolean),
];
type TraceEvent = {
  name: string;
  cat: string;
  ph: string;
  ts: number;
  dur?: number;
  pid: number;
  tid: number;
  id?: string;
  id2?: { local?: string; global?: string };
  args?: Record<string, any>;
};

async function startTrace(cdp: CDPSession) {
  await cdp.send("Tracing.start", {
    transferMode: "ReturnAsStream",
    traceConfig: {
      includedCategories: CATEGORIES,
      recordMode: "recordAsMuchAsPossible",
    },
  });
}
async function endTrace(cdp: CDPSession): Promise<TraceEvent[]> {
  const done = new Promise<string>((resolveStream) =>
    cdp.once("Tracing.tracingComplete", (event) =>
      resolveStream(event.stream as string),
    ),
  );
  await cdp.send("Tracing.end");
  const handle = await done;
  let text = "";
  for (;;) {
    const chunk = await cdp.send("IO.read", { handle });
    text += chunk.base64Encoded
      ? Buffer.from(chunk.data, "base64").toString()
      : chunk.data;
    if (chunk.eof) break;
  }
  await cdp.send("IO.close", { handle });
  const parsed = JSON.parse(text) as
    TraceEvent[] | { traceEvents: TraceEvent[] };
  return Array.isArray(parsed) ? parsed : parsed.traceEvents;
}

// ── Reading a trace ────────────────────────────────────────────────────
const ms = (us: number) => Math.round(us / 100) / 10;
const pct = (values: number[], p: number) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[
    Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))
  ]!;
};
const median = (values: number[]) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2
    ? sorted[mid]!
    : (sorted[mid - 1]! + sorted[mid]!) / 2;
};
/** Bits of Chrome's `compositeFailed` (third_party/blink/.../
 * compositor_animations.h, FailureReason). */
const FAILURES: Record<number, string> = {
  0: "accelerated animations disabled",
  1: "effect suppressed by devtools",
  2: "invalid animation or effect",
  3: "unsupported timing parameters",
  4: "non-replace composite mode",
  5: "target has invalid compositing state",
  6: "target has incompatible animations",
  7: "target has CSS offset",
  9: "target has multiple transform properties",
  10: "animation affects non-CSS properties",
  11: "transform-related property cannot be accelerated on target",
  12: "filter-related property may move pixels",
  13: "unsupported CSS property",
  15: "mixed keyframe value types",
  16: "timeline source has invalid compositing state",
  17: "animation has no visible change",
  18: "affects !important property",
  19: "SVG target has independent transform property",
};
const reasons = (bits: number) =>
  Object.entries(FAILURES)
    .filter(([bit]) => bits & (1 << Number(bit)))
    .map(([, reason]) => reason);

type Step = {
  step: string;
  ms: number;
  frames: {
    wanted: number;
    presented: number;
    dropped: number;
    partial: number;
    p50: number;
    p95: number;
    p99: number;
    worst: number;
    source: string;
  };
  longTasks: { ms: number; top: string[] }[];
  main: {
    busyMs: number;
    recalcs: number;
    recalcMs: number;
    recalcElements: number;
    layouts: number;
    layoutMs: number;
    forced: number;
    forcedMs: number;
    paints: number;
    paintMs: number;
    scriptMs: number;
    decodeMs: number;
  };
  rasterMs: number;
  gpuMs: number;
  notComposited: { name: string; reasons: string[]; properties: string[] }[];
  metrics: Record<string, number>;
  heapMB: number;
  layers?: { count: number; areaMP: number };
};

/** The sampling profiler's samples on the main thread: each with its
 * leaf function and the nearest enclosing React component (a capitalised
 * function name), when the trace has them (--profile). */
function jsSamples(events: TraceEvent[], pid: number, tid: number | undefined) {
  const nodes = new Map<
    number,
    { name: string; url: string; line: number; parent?: number }
  >();
  const samples: { ts: number; leaf: string; component?: string }[] = [];
  const starts = new Map<string, number>();
  // The main thread's profile; its chunks come from the profiler's thread.
  for (const event of events)
    if (event.name === "Profile" && event.pid === pid && event.tid === tid)
      starts.set(
        String(event.id ?? event.id2?.local ?? ""),
        Number(event.args?.data?.startTime ?? event.ts),
      );
  for (const event of events) {
    const id = String(event.id ?? event.id2?.local ?? "");
    if (event.name !== "ProfileChunk" || event.pid !== pid || !starts.has(id))
      continue;
    const profile = event.args?.data?.cpuProfile ?? {};
    for (const node of profile.nodes ?? [])
      nodes.set(node.id, {
        name: node.callFrame?.functionName || "(anonymous)",
        url: String(node.callFrame?.url ?? "").replace(/^.*\//, ""),
        line: Number(node.callFrame?.lineNumber ?? 0) + 1,
        parent: node.parent,
      });
    let time = starts.get(id) ?? event.ts;
    const deltas: number[] = event.args?.data?.timeDeltas ?? [];
    (profile.samples ?? []).forEach((node: number, index: number) => {
      time += deltas[index] ?? 0;
      samples.push({ ts: time, leaf: String(node) });
    });
    starts.set(id, time);
  }
  return samples
    .map((sample) => {
      let node = nodes.get(Number(sample.leaf));
      if (
        !node ||
        /^\((idle|program|garbage collector|root)\)$/.test(node.name)
      )
        return null;
      const leaf = `${node.name} ${node.url}:${node.line}`;
      let component: string | undefined;
      for (
        let at = node;
        at;
        at = at.parent ? nodes.get(at.parent)! : undefined!
      )
        if (/^[A-Z][A-Za-z0-9]+$/.test(at.name) && at.url) {
          component = `${at.name} ${at.url}`;
          break;
        }
      void node;
      node = undefined;
      return { ts: sample.ts, leaf, component };
    })
    .filter(
      (
        sample,
      ): sample is {
        ts: number;
        leaf: string;
        component: string | undefined;
      } => !!sample,
    );
}

/** Reads one step's window (between its two user-timing marks). */
function analyse(
  events: TraceEvent[],
  name: string,
  metrics: Record<string, number>,
  heapMB: number,
): Step {
  const marks = events.filter(
    (event) =>
      event.cat.includes("blink.user_timing") &&
      (event.name === `perf:${name}:start` ||
        event.name === `perf:${name}:end`),
  );
  const start = marks.find((event) => event.name.endsWith(":start"))?.ts;
  const end = marks.find((event) => event.name.endsWith(":end"))?.ts;
  assert.ok(start && end, `step ${name}: its marks are in the trace`);
  const pid = marks[0]!.pid;
  const threads = new Map<number, string>();
  for (const event of events)
    if (event.ph === "M" && event.name === "thread_name")
      threads.set(event.tid, String(event.args?.name));
  const mainTid = [...threads].find(
    ([tid, threadName]) =>
      threadName === "CrRendererMain" &&
      events.some((event) => event.pid === pid && event.tid === tid),
  )?.[0];
  const inWindow = (event: TraceEvent) => event.ts >= start && event.ts <= end;
  const main = events
    .filter(
      (event) =>
        event.pid === pid &&
        event.tid === mainTid &&
        event.ph === "X" &&
        inWindow(event),
    )
    .sort((a, b) => a.ts - b.ts);
  const sum = (list: TraceEvent[]) =>
    list.reduce((total, event) => total + (event.dur ?? 0), 0);
  const named = (...names: string[]) =>
    main.filter((event) => names.includes(event.name));

  // Long tasks and what filled them.
  const allTasks = named("RunTask", "ThreadControllerImpl::RunTask");
  // Top-level tasks only (a task's own RunTask nests inside the
  // controller's).
  const topTasks = allTasks.filter(
    (task) =>
      !allTasks.some(
        (outer) =>
          outer !== task &&
          outer.ts <= task.ts &&
          outer.ts + (outer.dur ?? 0) >= task.ts + (task.dur ?? 0) &&
          (outer.dur ?? 0) > (task.dur ?? 0),
      ),
  );
  const tasks = topTasks.filter((event) => (event.dur ?? 0) > 50_000);
  const samples = jsSamples(events, pid, mainTid);
  const longTasks = tasks.map((task) => {
    const inside = main.filter(
      (event) =>
        event !== task &&
        event.ts >= task.ts &&
        event.ts + (event.dur ?? 0) <= task.ts + (task.dur ?? 0),
    );
    // Self time by kind: what the task itself did, not what it contained.
    const nested = [task, ...inside].sort(
      (a, b) => a.ts - b.ts || (b.dur ?? 0) - (a.dur ?? 0),
    );
    const own = new Map(nested.map((event) => [event, event.dur ?? 0]));
    const open: TraceEvent[] = [];
    for (const event of nested) {
      while (
        open.length &&
        open.at(-1)!.ts + (open.at(-1)!.dur ?? 0) <= event.ts
      )
        open.pop();
      const parent = open.at(-1);
      if (parent) own.set(parent, own.get(parent)! - (event.dur ?? 0));
      open.push(event);
    }
    const totals = new Map<string, number>();
    for (const [event, time] of own) {
      let label = event.name;
      if (event.name === "FunctionCall") label = "JavaScript";
      else if (/compile|Compile|Parse/.test(event.name)) label = "compile";
      totals.set(label, (totals.get(label) ?? 0) + time);
    }
    const elements = inside
      .filter((event) => event.name === "UpdateLayoutTree")
      .map(
        (event) => event.args?.elementCount ?? event.args?.data?.elementCount,
      );
    const top = [...totals]
      .filter(
        ([label, time]) =>
          time > 500 && !/^(RunTask|ThreadControllerImpl)/.test(label),
      )
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([label, time]) => `${label} ${ms(time)}ms`);
    if (elements.length) top.push(`styled elements [${elements.join(",")}]`);
    // JavaScript by function (self), from the sampling profiler.
    const sampled = samples.filter(
      (sample) =>
        sample.ts >= task.ts && sample.ts <= task.ts + (task.dur ?? 0),
    );
    if (sampled.length) {
      const byFunction = new Map<string, number>();
      for (const sample of sampled)
        byFunction.set(sample.leaf, (byFunction.get(sample.leaf) ?? 0) + 1);
      const byComponent = new Map<string, number>();
      for (const sample of sampled)
        if (sample.component)
          byComponent.set(
            sample.component,
            (byComponent.get(sample.component) ?? 0) + 1,
          );
      const share = (count: number) =>
        `${Math.round((100 * count) / sampled.length)}%`;
      top.push(
        `js: ${[...byFunction]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6)
          .map(([fn, count]) => `${fn} ${share(count)}`)
          .join(", ")}`,
      );
      if (byComponent.size)
        top.push(
          `components: ${[...byComponent]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([fn, count]) => `${fn} ${share(count)}`)
            .join(", ")}`,
        );
    }
    return { ms: ms(task.dur ?? 0), top };
  });

  // Style, layout and the ones JavaScript forced.
  const scripts = named(
    "FunctionCall",
    "EvaluateScript",
    "TimerFire",
    "FireAnimationFrame",
    "EventDispatch",
    "v8.callFunction",
  );
  const forcedBy = (event: TraceEvent) =>
    !!event.args?.beginData?.stackTrace ||
    scripts.some(
      (script) =>
        script.ts <= event.ts &&
        script.ts + (script.dur ?? 0) >= event.ts + (event.dur ?? 0),
    );
  const recalcs = named("UpdateLayoutTree", "RecalculateStyles");
  const layouts = named("Layout");
  const forced = [...recalcs, ...layouts].filter(forcedBy);
  const paints = named("Paint", "PaintImage");
  const decodes = events.filter(
    (event) =>
      event.pid === pid &&
      event.ph === "X" &&
      inWindow(event) &&
      /^(Decode Image|ImageDecodeTask|Decode LazyPixelRef)$/.test(event.name),
  );
  const raster = events.filter(
    (event) =>
      event.pid === pid &&
      event.ph === "X" &&
      inWindow(event) &&
      (event.name === "RasterTask" || event.name === "Rasterize"),
  );
  const gpu = events.filter(
    (event) => event.ph === "X" && inWindow(event) && event.name === "GPUTask",
  );

  // Frames: Chrome's own frame reporter in this renderer, else its draws.
  const reporters = events.filter(
    (event) =>
      event.name === "PipelineReporter" &&
      event.pid === pid &&
      event.ph === "b" &&
      inWindow(event),
  );
  const endsById = new Map<string, number>();
  for (const event of events)
    if (
      event.name === "PipelineReporter" &&
      event.ph === "e" &&
      event.pid === pid
    )
      endsById.set(
        `${event.id ?? event.id2?.local ?? event.id2?.global}`,
        event.ts,
      );
  let frames: Step["frames"];
  if (reporters.length) {
    // One frame per sequence number (a frame forked into a main and an
    // impl report counts once): presented if any report presented it.
    const RANK: Record<string, number> = {
      STATE_PRESENTED_ALL: 3,
      STATE_PRESENTED_PARTIAL: 2,
      STATE_DROPPED: 1,
      STATE_NO_UPDATE_DESIRED: 0,
    };
    const bySequence = new Map<
      number,
      { ts: number; end: number; state: string; smooth: boolean }
    >();
    for (const event of reporters) {
      const report =
        event.args?.frame_reporter ?? event.args?.chrome_frame_reporter ?? {};
      const sequence = Number(report.frame_sequence);
      const state = String(report.state ?? "");
      const end =
        endsById.get(`${event.id ?? event.id2?.local ?? event.id2?.global}`) ??
        event.ts;
      const known = bySequence.get(sequence);
      if (!known || (RANK[state] ?? -1) > (RANK[known.state] ?? -1))
        bySequence.set(sequence, {
          ts: event.ts,
          end,
          state,
          smooth: !!report.affects_smoothness || known?.smooth === true,
        });
      else if (report.affects_smoothness) known.smooth = true;
    }
    const list = [...bySequence.values()].sort((a, b) => a.ts - b.ts);
    const wanted = list.filter(
      (frame) => frame.state && frame.state !== "STATE_NO_UPDATE_DESIRED",
    );
    const presented = wanted.filter((frame) =>
      /PRESENTED_(ALL|PARTIAL)/.test(frame.state),
    );
    const dropped = wanted.filter((frame) => frame.state === "STATE_DROPPED");
    const partial = wanted.filter(
      (frame) => frame.state === "STATE_PRESENTED_PARTIAL",
    );
    // Intervals between presented frames, only across frames that were
    // wanted (an idle stretch with nothing to draw is not a slow frame).
    const intervals: number[] = [];
    let last: number | null = null;
    for (const frame of list) {
      if (frame.state === "STATE_NO_UPDATE_DESIRED" || !frame.state) {
        last = null;
        continue;
      }
      if (/PRESENTED/.test(frame.state)) {
        if (last !== null) intervals.push((frame.ts - last) / 1000);
        last = frame.ts;
      }
    }
    frames = {
      wanted: wanted.length,
      presented: presented.length,
      dropped: dropped.length,
      partial: partial.length,
      p50: Math.round(pct(intervals, 50) * 10) / 10,
      p95: Math.round(pct(intervals, 95) * 10) / 10,
      p99: Math.round(pct(intervals, 99) * 10) / 10,
      worst: Math.round(Math.max(0, ...intervals) * 10) / 10,
      source: "PipelineReporter",
    };
  } else {
    const draws = events
      .filter(
        (event) =>
          event.pid === pid && event.name === "DrawFrame" && inWindow(event),
      )
      .map((event) => event.ts)
      .sort((a, b) => a - b);
    const droppedFrames = events.filter(
      (event) =>
        event.pid === pid && event.name === "DroppedFrame" && inWindow(event),
    ).length;
    const intervals = draws.slice(1).map((ts, i) => (ts - draws[i]!) / 1000);
    frames = {
      wanted: draws.length + droppedFrames,
      presented: draws.length,
      dropped: droppedFrames,
      partial: 0,
      p50: Math.round(pct(intervals, 50) * 10) / 10,
      p95: Math.round(pct(intervals, 95) * 10) / 10,
      p99: Math.round(pct(intervals, 99) * 10) / 10,
      worst: Math.round(Math.max(0, ...intervals) * 10) / 10,
      source: "DrawFrame",
    };
  }

  // Animations the compositor could not take, and why.
  const notComposited = new Map<string, Step["notComposited"][number]>();
  const begun = events
    .filter(
      (event) =>
        event.name === "Animation" && event.ph === "b" && event.pid === pid,
    )
    .sort((a, b) => a.ts - b.ts);
  for (const event of events) {
    if (event.name !== "Animation" || event.pid !== pid || !inWindow(event))
      continue;
    const data = event.args?.data;
    if (!data?.compositeFailed) continue;
    const local = event.id2?.local ?? event.id;
    const owner = begun
      .filter(
        (start) =>
          (start.id2?.local ?? start.id) === local && start.ts <= event.ts,
      )
      .at(-1)?.args?.data;
    const key = `${owner?.displayName ?? "?"} on ${owner?.nodeName ?? "?"}`;
    notComposited.set(key, {
      name: key,
      reasons: reasons(Number(data.compositeFailed)),
      properties: data.unsupportedProperties ?? [],
    });
  }

  return {
    step: name,
    ms: ms(end - start),
    frames,
    longTasks,
    main: {
      busyMs: ms(sum(topTasks)),
      recalcs: recalcs.length,
      recalcMs: ms(sum(recalcs)),
      recalcElements: recalcs.reduce(
        (total, event) =>
          total +
          Number(
            event.args?.elementCount ?? event.args?.data?.elementCount ?? 0,
          ),
        0,
      ),
      layouts: layouts.length,
      layoutMs: ms(sum(layouts)),
      forced: forced.length,
      forcedMs: ms(sum(forced)),
      paints: paints.length,
      paintMs: ms(sum(paints)),
      scriptMs: ms(
        sum(
          named(
            "FunctionCall",
            "EvaluateScript",
            "v8.compile",
            "v8.compileModule",
          ),
        ),
      ),
      decodeMs: ms(sum(decodes)),
    },
    rasterMs: ms(sum(raster)),
    gpuMs: ms(sum(gpu)),
    notComposited: [...notComposited.values()],
    metrics,
    heapMB,
  };
}

// ── The learner, and the run they play ──────────────────────────────────
/** Each run is a new learner's first session: a learner who has played a
 * run has used their free problems, and the next run would meet the
 * checkpoint instead of a problem. */
let learner = await repository.create(ACCOUNT, "Perf check", 2017);
let runs = 0;
async function freshLearner(always = false) {
  if (runs++ === 0 && !always) return;
  await repository.pool.query("DELETE FROM amp_learners WHERE id=$1", [
    learner.id,
  ]);
  learner = await repository.create(ACCOUNT, "Perf check", 2017);
}

async function chooseLook(page: Page) {
  const path = `${origin}/api/v1/learners/${learner.id}/practice-state`;
  const headers = { origin, authorization: `Bearer ${TOKEN}` };
  const state = (await (await page.request.get(path, { headers })).json()) as {
    revision: number;
  };
  const changed = await page.request.post(path, {
    data: {
      kind: "look",
      look,
      revision: state.revision,
      requestId: crypto.randomUUID(),
    },
    headers,
  });
  assert.equal(changed.status(), 200, await changed.text());
}

/** Signs the page in as the check's account (AMP's own accounts), and
 * plays the run's answers: every answer right without help, except where a
 * step asks for a miss, with the skill's record as the run makes it. */
let state = { wrong: false, answered: 0, turned: 0 };
async function rig(page: Page) {
  state = { wrong: false, answered: 0, turned: 0 };
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/v1/auth-config")
      return route.fulfill({
        json: { mode: "accounts", passwords: true, providers: [] },
      });
    if (path === "/api/auth/get-session")
      return route.fulfill({
        json: {
          user: {
            id: "perf-animations",
            email: "perf@example.test",
            emailVerified: true,
            name: "Perf check",
          },
          session: {
            id: "perf-session",
            token: TOKEN,
            userId: "perf-animations",
            expiresAt: "2099-01-01T00:00:00.000Z",
          },
        },
      });
    if (path.startsWith("/api/auth/")) return route.fulfill({ json: {} });
    if (path.endsWith("/batches") && route.request().method() === "POST")
      return route.continue({
        postData: JSON.stringify({
          ...route.request().postDataJSON(),
          templateId: "mean-data",
        }),
      });
    if (path.endsWith("/attempts") && route.request().method() === "POST") {
      const response = await route.fetch();
      const body = await response.json();
      const correct = !state.wrong;
      if (correct && !(body.correct && !body.assisted)) state.turned++;
      if (correct) state.answered++;
      return route.fulfill({
        response,
        json: { ...body, correct, assisted: false },
      });
    }
    if (
      path.endsWith("/practice-state") &&
      route.request().method() === "GET"
    ) {
      const counted = state.turned;
      const response = await route.fetch();
      const body = await response.json();
      return route.fulfill({
        response,
        json:
          typeof body.points === "number"
            ? { ...body, points: body.points + counted }
            : body,
      });
    }
    if (path.endsWith("/progress")) {
      const skill = new URL(route.request().url()).searchParams.get("skill");
      const n = state.answered;
      return route.fulfill({
        json: {
          asOf: new Date().toISOString(),
          skills: [
            {
              skillId: skill,
              attempts: n,
              independentCorrect: n,
              recentIndependentCorrect: Math.min(n, 5),
              independentOccasions: 1,
              status: n >= 5 ? "review-ready" : "practicing",
              lastPracticedAt: new Date().toISOString(),
              reviewDueAt: null,
              recent: Array.from({ length: Math.min(n, 5) }, () => ({
                correct: true,
                assisted: false,
                at: new Date().toISOString(),
              })),
            },
          ],
        },
      });
    }
    return route.continue();
  });
}

type Action = {
  name: string;
  /** What the learner does; resolves when the step's visible change has
   * started. */
  act: (page: Page) => Promise<void>;
  /** How long the step's animations run after that. */
  settle: number;
  /** Where its paused frames are taken (ms into each animation). */
  shots?: number[];
};

const answer = (name: string, opts: { wrong?: boolean } = {}): Action => ({
  name,
  act: async (page) => {
    state.wrong = !!opts.wrong;
    await page.getByRole("button", { name: "Check" }).click();
    await page.locator(".feedback").waitFor();
  },
  settle: 2200,
  shots: [0, 60, 120, 240, 400, 600, 900],
});
const next = (name: string): Action => ({
  name,
  act: async (page) => {
    await page.getByRole("button", { name: /^Next/ }).click();
    await page.locator(".feedback").waitFor({ state: "detached" });
    await page.locator("#answer").waitFor();
  },
  settle: 1000,
  shots: [0, 50, 110, 200, 300, 450],
});
const idle = (name: string): Action => ({
  name,
  act: async () => {},
  settle: 3000,
});
const fill = async (page: Page) => {
  const field = page.locator("#answer");
  if (await field.count()) await field.fill("1");
};

/** The run, in order. A fill before each answer is outside its window. */
function plan(): { action: Action; before?: (page: Page) => Promise<void> }[] {
  const steps: { action: Action; before?: (page: Page) => Promise<void> }[] =
    [];
  steps.push({ action: idle("idle-problem") });
  const sequence: [string, boolean][] = [
    ["answer-1", false], // Earned, the first burst, +1, the chip
    ["answer-2", false],
    ["answer-3", false], // streak 3: the combo, the chip's ring
    ["answer-4", false],
    ["answer-5", false], // streak 5, Strong: confetti and the badge
    ["answer-miss", true],
    ["answer-7", false],
    ["answer-8", false], // the first result's sheet
    ["answer-9", false],
    ["answer-10", false],
    ["answer-11", false], // the tenth point
  ];
  sequence.forEach(([name, wrong], index) => {
    steps.push({ action: answer(name, { wrong }), before: fill });
    if (index === 0) steps.push({ action: idle("idle-feedback") });
    steps.push({ action: next(`next-${index + 1}`) });
    if (index === 1) {
      steps.push({
        action: {
          name: "menu-open",
          act: async (page) => {
            await page.getByRole("button", { name: "Open AMP menu" }).click();
            await page
              .getByRole("dialog", { name: "Adaptive Math Pathways" })
              .waitFor();
          },
          settle: 600,
          shots: [0, 40, 90, 160],
        },
      });
      steps.push({
        action: {
          name: "menu-close",
          act: async (page) => {
            await page.keyboard.press("Escape");
            await page
              .getByRole("dialog", { name: "Adaptive Math Pathways" })
              .waitFor({ state: "detached" });
          },
          settle: 600,
        },
      });
    }
  });
  return steps;
}

/** Waits for the first result's sheet if it opened, and closes it. */
async function closeResultSheet(page: Page) {
  const keep = page.getByRole("button", { name: "Keep going" });
  if (await keep.isVisible().catch(() => false)) {
    await keep.click();
    await keep
      .waitFor({ state: "detached" })
      .catch((error: unknown) =>
        console.warn("The result sheet stayed", error),
      );
  }
}

async function metricsOf(cdp: CDPSession) {
  const { metrics } = await cdp.send("Performance.getMetrics");
  return Object.fromEntries(
    metrics.map((entry: { name: string; value: number }) => [
      entry.name,
      entry.value,
    ]),
  ) as Record<string, number>;
}
const COUNTERS = [
  "LayoutCount",
  "RecalcStyleCount",
  "LayoutDuration",
  "RecalcStyleDuration",
  "ScriptDuration",
  "TaskDuration",
];

async function layerCount(cdp: CDPSession, during: Promise<void>) {
  let max = { count: 0, areaMP: 0 };
  const seen = (event: {
    layers?: { width: number; height: number; drawsContent: boolean }[];
  }) => {
    const layers = event.layers ?? [];
    const drawing = layers.filter((layer) => layer.drawsContent);
    const area =
      drawing.reduce((total, layer) => total + layer.width * layer.height, 0) /
      1e6;
    if (drawing.length > max.count)
      max = { count: drawing.length, areaMP: Math.round(area * 100) / 100 };
  };
  cdp.on("LayerTree.layerTreeDidChange", seen);
  await cdp.send("LayerTree.enable");
  await during;
  await cdp.send("LayerTree.disable");
  cdp.off("LayerTree.layerTreeDidChange", seen);
  return max;
}

/** One configuration, once: the whole run, every step measured. */
async function runOnce(throttle: number, render: "gpu" | "software") {
  await freshLearner();
  const browser = await chromium.launch({
    args:
      render === "software"
        ? ["--disable-gpu", "--disable-gpu-compositing"]
        : ["--enable-gpu", "--ignore-gpu-blocklist"],
  });
  const context: BrowserContext = await browser.newContext({
    viewport: { width: vw, height: vh },
    reducedMotion: "no-preference",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000 * Math.max(1, throttle / 6));
  page.on("pageerror", (error) => console.error("page error:", error.message));
  await page.addInitScript("window.__name = (fn) => fn");
  await rig(page);
  await chooseLook(page);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable", { timeDomain: "timeTicks" });
  const browserCdp = await browser.newBrowserCDPSession();
  const info = await browserCdp.send("SystemInfo.getInfo").catch(() => null);
  const gpu = info
    ? {
        compositing: info.gpu.featureStatus?.gpu_compositing,
        rasterization: info.gpu.featureStatus?.rasterization,
        device: info.gpu.devices?.[0]?.deviceString,
      }
    : null;

  // The parent's home, then the child's practice on this device.
  await page.goto(`${origin}/`);
  await page.waitForFunction(
    () =>
      location.pathname !== "/" ||
      !!document.querySelector("[data-launcher] [data-launch]"),
  );
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
  const steps: Step[] = [];
  const mark = (label: string) =>
    page.evaluate((text) => performance.mark(text), label);
  const measure = async (
    name: string,
    act: () => Promise<void>,
    settle: number,
  ) => {
    if (only.length && !only.includes(name)) {
      await act();
      await page.waitForTimeout(settle);
      return;
    }
    if (layersPass) {
      const counted = layerCount(
        cdp,
        (async () => {
          await act();
          await page.waitForTimeout(settle);
        })(),
      );
      const layers = await counted;
      steps.push({ step: name, layers } as Step);
      return;
    }
    await startTrace(cdp);
    const before = await metricsOf(cdp);
    await mark(`perf:${name}:start`);
    await act();
    await page.waitForTimeout(settle);
    await mark(`perf:${name}:end`);
    const after = await metricsOf(cdp);
    const events = await endTrace(cdp);
    if (keepTraces)
      await writeFile(
        `${out}/trace-${throttle}x-${render}-${name}.json.gz`,
        gzipSync(JSON.stringify(events)),
      );
    const deltas = Object.fromEntries(
      COUNTERS.map((key) => [
        key,
        Math.round(((after[key] ?? 0) - (before[key] ?? 0)) * 1000) / 1000,
      ]),
    );
    const result = analyse(
      events,
      name,
      deltas,
      Math.round((after.JSHeapUsedSize ?? 0) / 1e5) / 10,
    );
    steps.push(result);
    console.log(
      `  ${name}: frames ${result.frames.presented}/${result.frames.wanted} dropped ${result.frames.dropped} worst ${result.frames.worst}ms; long tasks ${JSON.stringify(result.longTasks.map((task) => task.ms))}; recalcs ${result.main.recalcs} (${result.main.recalcMs}ms) paint ${result.main.paintMs}ms raster ${result.rasterMs}ms`,
    );
  };

  // The first problem arrives (the practice route and its code load here).
  await measure(
    "open",
    async () => {
      await page.goto(origin + practicePath(learner.id));
      await page.locator("#answer").waitFor();
    },
    1500,
  );
  // Experiments only: take out every style rule whose selector matches, to
  // see what a rule costs (the page no longer looks as it should).
  const without = option("without-rules", "");
  if (without)
    console.log(
      `  (experiment) rules taken out: ${await page.evaluate((pattern) => {
        const match = new RegExp(pattern);
        let taken = 0;
        const sweep = (list: CSSStyleSheet | CSSGroupingRule) => {
          for (let i = list.cssRules.length - 1; i >= 0; i--) {
            const rule = list.cssRules[i]!;
            if (rule instanceof CSSGroupingRule) sweep(rule);
            else if (
              rule instanceof CSSStyleRule &&
              match.test(rule.selectorText)
            ) {
              list.deleteRule(i);
              taken++;
            }
          }
        };
        for (const sheet of document.styleSheets)
          try {
            sweep(sheet);
          } catch (error) {
            console.warn("A stylesheet was not read", error);
          }
        return taken;
      }, without)}`,
    );
  for (const { action, before } of plan()) {
    await closeResultSheet(page);
    if (before) await before(page);
    await measure(action.name, () => action.act(page), action.settle);
  }
  await browser.close();
  return { steps, gpu };
}

/** The same ids from here on, every time: the learner's id sets their
 * Colorful hues (celebration/hue.ts) and each problem's seed sets its
 * numbers, so two builds' screenshots show the same problems in the same
 * colors and can be compared pixel for pixel. */
function sameIdsEveryRun() {
  const crypto = createRequire(import.meta.url)("node:crypto") as {
    randomUUID: () => string;
  };
  let n = 0;
  crypto.randomUUID = () =>
    `00000000-0000-4000-8000-${(++n).toString(16).padStart(12, "0")}`;
  syncBuiltinESMExports();
}

/** Screenshots of each step's animations paused at fixed times into them,
 * so a change can be compared frame for frame. Throttling off: the pause
 * makes it deterministic. */
async function shoot(dir: string) {
  sameIdsEveryRun();
  await freshLearner(true);
  await mkdir(dir, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: vw, height: vh },
    reducedMotion: "no-preference",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  await page.addInitScript("window.__name = (fn) => fn");
  await rig(page);
  await chooseLook(page);
  await page.goto(`${origin}/`);
  await page.goto(origin + practicePath(learner.id));
  await page.locator("#answer").waitFor();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${dir}/open-rest.png` });
  for (const { action, before } of plan()) {
    await closeResultSheet(page);
    if (before) await before(page);
    if (only.length && !only.includes(action.name)) {
      await action.act(page);
      await page.waitForTimeout(action.settle);
      continue;
    }
    if (action.shots) {
      // Hold every animation as it starts: the moments start a frame
      // after the verdict, so wait for them, then pause all at once.
      await action.act(page);
      await page.waitForTimeout(80);
      await page.evaluate(() => {
        for (const animation of document.getAnimations()) animation.pause();
      });
      for (const at of action.shots) {
        await page.evaluate((time) => {
          for (const animation of document.getAnimations())
            animation.currentTime = time;
        }, at);
        await page.screenshot({ path: `${dir}/${action.name}-${at}ms.png` });
      }
      await page.evaluate(() => {
        for (const animation of document.getAnimations()) animation.play();
      });
    } else await action.act(page);
    await page.waitForTimeout(action.settle);
    await page.screenshot({
      path: `${dir}/${action.name}-rest.png`,
      animations: "disabled",
      caret: "hide",
    });
  }
  await browser.close();
}

// ── Run ────────────────────────────────────────────────────────────────
let failed = false;
try {
  if (shotsDir) {
    await shoot(shotsDir);
    console.log(`perf-animations: screenshots in ${shotsDir}`);
  } else {
    const results: {
      throttle: number;
      render: string;
      run: number;
      gpu: unknown;
      load: number[];
      steps: Step[];
    }[] = [];
    for (const throttle of throttles)
      for (const render of renders)
        for (let run = 0; run < repeat; run++) {
          console.log(
            `${throttle}x CPU, ${render} rendering, run ${run + 1}/${repeat} (load ${loadavg()
              .map((value) => value.toFixed(1))
              .join(" ")} on ${cpus().length} cores)`,
          );
          const load = loadavg();
          const { steps, gpu } = await runOnce(throttle, render);
          results.push({ throttle, render, run, gpu, load, steps });
          await writeFile(
            `${out}/results.json`,
            JSON.stringify(results, null, 1),
          );
        }
    await writeFile(`${out}/summary.md`, summarise(results));
    console.log(`perf-animations: results in ${out}`);
  }
} catch (error) {
  failed = true;
  console.error(error);
} finally {
  await web.close();
  await app.close();
  await repository.pool.query("DELETE FROM amp_learners WHERE id=$1", [
    learner.id,
  ]);
  await repository.pool.end();
}
process.exit(failed ? 1 : 0);

function summarise(
  results: { throttle: number; render: string; gpu: unknown; steps: Step[] }[],
) {
  const lines = [
    `# Practice animations, ${look === "bold" ? "Colorful" : "Calm"}, ${vw}x${vh}, ${dev ? "dev server" : "production build"}`,
    "",
    "Medians over runs. Frames: presented/wanted, dropped, frame-interval p95 and worst (ms). Long: tasks over 50 ms (count, longest ms). Main thread: busy, style recalcs (count, ms), forced reflows, paint ms; raster ms on tile workers.",
    "",
  ];
  const configs = [
    ...new Set(results.map((result) => `${result.throttle}|${result.render}`)),
  ];
  for (const config of configs) {
    const [throttle, render] = config.split("|");
    const runs = results.filter(
      (result) => `${result.throttle}|${result.render}` === config,
    );
    lines.push(
      `## ${throttle}x CPU, ${render} rendering (${runs.length} runs; GPU ${JSON.stringify(runs[0]?.gpu)})`,
      "",
      "| step | frames | dropped | p95 | worst | long (n, max) | busy | recalcs | recalc ms | forced | paint ms | raster ms | not composited |",
      "|---|---|---|---|---|---|---|---|---|---|---|---|---|",
    );
    for (const name of runs[0]!.steps.map((step) => step.step)) {
      const all = runs
        .map((run) => run.steps.find((step) => step.step === name))
        .filter((step): step is Step => !!step && !!step.frames);
      if (!all.length) continue;
      const m = (pick: (step: Step) => number) =>
        Math.round(median(all.map(pick)) * 10) / 10;
      const failing = [
        ...new Set(
          all.flatMap((step) =>
            step.notComposited.map(
              (entry) =>
                `${entry.name} (${entry.reasons.join("; ")}${entry.properties.length ? `: ${entry.properties.join(",")}` : ""})`,
            ),
          ),
        ),
      ];
      lines.push(
        `| ${name} | ${m((s) => s.frames.presented)}/${m((s) => s.frames.wanted)} | ${m((s) => s.frames.dropped)} | ${m((s) => s.frames.p95)} | ${m((s) => s.frames.worst)} | ${m((s) => s.longTasks.length)}, ${m((s) => Math.max(0, ...s.longTasks.map((t) => t.ms)))} | ${m((s) => s.main.busyMs)} | ${m((s) => s.main.recalcs)} | ${m((s) => s.main.recalcMs)} | ${m((s) => s.main.forced)} | ${m((s) => s.main.paintMs)} | ${m((s) => s.rasterMs)} | ${failing.join("<br>")} |`,
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}
