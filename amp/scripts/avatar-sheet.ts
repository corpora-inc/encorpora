/**
 * Screenshots of the avatar contact sheet (scripts/avatar-sheet/sheet.ts):
 * the current look's avatars, badges, flat drawings and every item.
 *
 *   npx tsx scripts/avatar-sheet.ts                      # every mode
 *   npx tsx scripts/avatar-sheet.ts --modes avatars,items
 *   npx tsx scripts/avatar-sheet.ts --hash "mode=one&outfit=hair-afro-black"
 *   npx tsx scripts/avatar-sheet.ts --perf               # frame timing
 *   npx tsx scripts/avatar-sheet.ts --soft               # software GL
 *   npx tsx scripts/avatar-sheet.ts --modes reactions --pages 4
 *                                       # every reaction, 22 to a page
 *
 * Shots go to artifacts/avatar/sheet-<mode>.png (`--out` to move them).
 */
import { createServer } from "vite";
import { chromium as rawChromium } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const here = fileURLToPath(new URL("./avatar-sheet/", import.meta.url));
const argument = (key: string, fallback: string) => {
  const i = process.argv.indexOf(`--${key}`);
  return i >= 0 ? process.argv[i + 1]! : fallback;
};
const out = argument("out", fileURLToPath(new URL("../artifacts/avatar/", import.meta.url)));
await mkdir(out, { recursive: true });
const soft = process.argv.includes("--soft");
const perf = process.argv.includes("--perf");
const custom = argument("hash", "");
const pages = Number(argument("pages", "4"));
const modes = (custom ? ["custom"] : argument("modes", "avatars,react,badges,flat,items").split(",")).flatMap((m) =>
  m === "reactions" ? Array.from({ length: pages }, (_, i) => `reactions-${i}`) : [m],
);

const server = await createServer({
  configFile: join(here, "vite.config.ts"),
  logLevel: "error",
  server: { port: 0 },
});
await server.listen();
const address = server.httpServer!.address();
const port = typeof address === "object" && address ? address.port : 4791;
const browser = await secureChromium(rawChromium).launch({
  args: soft
    ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
    : ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"],
});
try {
  for (const mode of modes) {
    const page = await browser.newPage({
      viewport: { width: mode === "items" ? 1280 : mode.startsWith("reactions") ? 1560 : 1640, height: 900 },
      deviceScaleFactor: perf ? 1 : 2,
    });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => {
      if (m.type() === "error" || m.type() === "warning") errors.push(m.text());
    });
    const hash = custom || (mode.startsWith("reactions-") ? `mode=reactions&page=${mode.slice(10)}` : `mode=${mode}`);
    await page.goto(`http://127.0.0.1:${port}/#${hash}`);
    await page.waitForFunction(() => window.__sheet?.ready || window.__sheet?.error, null, { timeout: 600_000 });
    const error = await page.evaluate(() => window.__sheet.error);
    if (error) throw new Error(error);
    if (perf) await page.waitForTimeout(5000);
    const stats = await page.evaluate(() =>
      (window as unknown as { __ampAvatar?: () => unknown }).__ampAvatar?.(),
    );
    const file = join(out, `sheet-${mode}.png`);
    await page.screenshot({ path: file, fullPage: true });
    console.log(file, JSON.stringify(stats ?? null));
    if (errors.length) console.log("  console:", errors.slice(0, 6).join(" | "));
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
