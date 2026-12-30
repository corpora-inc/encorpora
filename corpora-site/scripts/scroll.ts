// Scrolls a page from top to bottom in a real browser and says what work the
// browser did while it moved: a page that scrolls well does none on its main
// thread, and decodes no picture late.
//   tsx scripts/scroll.ts <url> [--size 1548x930] [--slow 4]
import { chromium } from "playwright";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const at = args.indexOf(name);
  return at < 0 ? undefined : args.splice(at, 2)[1];
};
const [width, height] = (flag("--size") ?? "1548x930").split("x").map(Number) as [number, number];
const slow = Number(flag("--slow") ?? 4);
const [url] = args;
if (!url) throw new Error("usage: scroll.ts <url> [--size 1548x930] [--slow 4]");

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
const session = await page.context().newCDPSession(page);
await page.goto(url, { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await session.send("Emulation.setCPUThrottlingRate", { rate: slow });

type Event = { name: string; ph: string; dur?: number; ts: number; args?: { data?: { url?: string } } };
const events: Event[] = [];
session.on("Tracing.dataCollected", (chunk) => events.push(...(chunk.value as unknown as Event[])));
await session.send("Tracing.start", {
  transferMode: "ReportEvents",
  traceConfig: { includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "loading"] },
});

// Frame times, as the page itself sees them.
// A string, so the build tool adds nothing the page does not have.
await page.evaluate(`(() => {
  window.frames_ = [];
  let last = performance.now();
  const tick = (now) => { window.frames_.push(now - last); last = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})()`);
const tall = await page.evaluate(() => document.documentElement.scrollHeight);
await page.mouse.move(width / 2, height / 2);
for (let y = 0; y < tall; y += 120) {
  await page.mouse.wheel(0, 120);
  await page.waitForTimeout(16);
}
await page.waitForTimeout(400);
const frames = (await page.evaluate("window.frames_")) as number[];
const done = new Promise((resolve) => session.once("Tracing.tracingComplete", resolve));
await session.send("Tracing.end");
await done;
await browser.close();

const total = new Map<string, { ms: number; count: number }>();
const late: string[] = [];
for (const event of events) {
  if (event.ph !== "X" || !event.dur) continue;
  const at = total.get(event.name) ?? { ms: 0, count: 0 };
  at.ms += event.dur / 1000;
  at.count += 1;
  total.set(event.name, at);
  if (event.name === "Decode Image" && event.dur > 4000) late.push(`${(event.dur / 1000).toFixed(1)}ms`);
}
const watched = ["Layout", "UpdateLayoutTree", "PrePaint", "Paint", "Layerize", "Commit", "RasterTask", "Decode Image", "Decode LazyPixelRef", "FunctionCall", "EventDispatch", "RunTask"];
console.log(`${url} at ${width}x${height}, CPU ${slow}x slower, ${tall}px tall`);
for (const name of watched) {
  const at = total.get(name);
  if (at) console.log(`  ${name.padEnd(20)} ${at.ms.toFixed(1).padStart(8)} ms in ${at.count}`);
}
const sorted = [...frames].sort((a, b) => a - b);
const over = frames.filter((ms) => ms > 25).length;
console.log(`  frames: ${frames.length}, median ${sorted[Math.floor(sorted.length / 2)]?.toFixed(1)} ms, worst ${sorted.at(-1)?.toFixed(1)} ms, over 25 ms: ${over}`);
if (late.length) console.log(`  slow picture decodes: ${late.join(", ")}`);
