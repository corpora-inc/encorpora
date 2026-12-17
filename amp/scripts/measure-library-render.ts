/**
 * What a slow computer pays to show a library page: the production build,
 * served as nginx serves it (lib/dist-server.ts), in Chromium with its CPU
 * slowed 6×, at 1280 × 900 and 390 × 844. For each page, the median of
 * `--runs` loads:
 * - first contentful paint;
 * - total blocking time from navigation until the load event (long tasks'
 *   time over 50 ms);
 * - the time spent on style and layout through the load and a scroll to
 *   the end;
 * - frame times while the page scrolls to the end, 600 px a frame (median,
 *   95th percentile, longest);
 * - DOM nodes, and the HTML's size raw and gzipped.
 *
 *     npm run build && npx tsx scripts/measure-library-render.ts
 *       [--dist dist] [--port 4822] [--runs 3]
 *       [--pages /pathways/rational-exponents,/pathways/linear-systems]
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { chromium as rawChromium } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { distServer } from "./lib/dist-server";

const chromium = secureChromium(rawChromium);
const argument = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const dist = resolve(argument("dist") ?? "dist");
const port = Number(argument("port") ?? 4822);
const runs = Number(argument("runs") ?? 3);
const pages = (
  argument("pages") ??
  "/pathways/rational-exponents,/pathways/linear-systems,/pathways/quadratic-equations"
).split(",");
const viewports = [
  { width: 1280, height: 900 },
  { width: 390, height: 844 },
];

const server = distServer({ dist, port });
await server.listen();
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
const ms = (value: number) => Math.round(value);

const browser = await chromium.launch();
try {
  for (const path of pages) {
    const file = readFileSync(join(dist, path, "index.html"));
    console.log(
      `${path}: HTML ${Math.round(file.length / 1024)} KB raw, ${Math.round(gzipSync(file, { level: 6 }).length / 1024)} KB gzip`,
    );
    for (const viewport of viewports) {
      const rows: Record<string, number>[] = [];
      for (let run = 0; run < runs; run++) {
        const context = await browser.newContext({ viewport });
        // The card's state is the reader's: shown.
        await context.addInitScript(() => {
          const w = window as unknown as { __long: number };
          w.__long = 0;
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries())
              w.__long += Math.max(0, entry.duration - 50);
          }).observe({ type: "longtask", buffered: true });
        });
        const page = await context.newPage();
        const cdp = await context.newCDPSession(page);
        await cdp.send("Performance.enable");
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
        await page.goto(`${server.origin}${path}`, { waitUntil: "load" });
        const loaded = await page.evaluate(() => ({
          fcp:
            performance.getEntriesByName("first-contentful-paint")[0]
              ?.startTime ?? -1,
          tbt: (window as unknown as { __long: number }).__long,
          nodes: document.getElementsByTagName("*").length,
        }));
        const frames = await page.evaluate(async () => {
          const times: number[] = [];
          let last = performance.now();
          for (let y = 0; y < document.documentElement.scrollHeight; y += 600) {
            scrollTo(0, y);
            await new Promise((done) =>
              requestAnimationFrame(() => done(null)),
            );
            const now = performance.now();
            times.push(now - last);
            last = now;
          }
          return times;
        });
        const metrics = Object.fromEntries(
          (
            (await cdp.send("Performance.getMetrics")) as {
              metrics: { name: string; value: number }[];
            }
          ).metrics.map((m) => [m.name, m.value]),
        );
        frames.sort((a, b) => a - b);
        rows.push({
          fcp: loaded.fcp,
          tbt: loaded.tbt,
          styleLayout:
            ((metrics.RecalcStyleDuration ?? 0) +
              (metrics.LayoutDuration ?? 0)) *
            1000,
          frameMedian: frames[Math.floor(frames.length / 2)] ?? 0,
          frame95: frames[Math.floor(frames.length * 0.95)] ?? 0,
          frameMax: frames.at(-1) ?? 0,
          nodes: loaded.nodes,
          height: await page.evaluate(
            () => document.documentElement.scrollHeight,
          ),
        });
        await context.close();
      }
      const at = (key: string) => ms(median(rows.map((row) => row[key]!)));
      console.log(
        `  ${viewport.width}: FCP ${at("fcp")} ms, TBT ${at("tbt")} ms, style+layout ${at("styleLayout")} ms, scroll frames ${at("frameMedian")}/${at("frame95")}/${at("frameMax")} ms (median/p95/max), ${at("nodes")} nodes, ${at("height")} px tall`,
      );
    }
  }
} finally {
  await browser.close();
  await server.close();
}
