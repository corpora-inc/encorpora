// Takes pictures of pages of a running preview, so a change can be looked at
// at several window sizes before anyone else sees it.
//   tsx scripts/look.ts <base url> <out dir> [path ...] [--sizes 1713x1000,390x844] [--fold]
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const at = args.indexOf(name);
  return at < 0 ? undefined : args.splice(at, 2)[1];
};
const sizes = (flag("--sizes") ?? "1713x1000,390x844").split(",").map((s) => s.split("x").map(Number) as [number, number]);
const foldAt = args.indexOf("--fold");
const fold = foldAt >= 0;
if (fold) args.splice(foldAt, 1);
const [base, out, ...paths] = args;
if (!base || !out) throw new Error("usage: look.ts <base url> <out dir> [path ...]");
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
for (const [width, height] of sizes) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width < 700 ? 2 : 1 });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  for (const path of paths.length ? paths : ["/"]) {
    await page.goto(new URL(path, base).href, { waitUntil: "networkidle" });
    // Pictures below the first screen load as they near it: walk the page once.
    await page.evaluate(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
      scrollTo(0, 0);
    });
    if (!fold) {
      // Pictures below the window load as they come near: walk the page down once.
      await page.evaluate(async () => {
        for (let y = 0; y < document.documentElement.scrollHeight; y += 600) {
          window.scrollTo(0, y);
          await new Promise((done) => setTimeout(done, 60));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForLoadState("networkidle");
      await page.evaluate(() =>
        Promise.all(
          [...document.images].map((image) => {
            image.loading = "eager";
            return image.complete ? null : new Promise((done) => { image.onload = image.onerror = done; });
          }),
        ),
      );
    }
    await page.waitForTimeout(300);
    const name = `${(path.replace(/\W+/g, "-").replace(/^-|-$/g, "") || "home")}-${width}`;
    await page.screenshot({ path: `${out}/${name}${fold ? "-fold" : ""}.png`, fullPage: !fold });
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    console.log(`${name}: ${wide > 0 ? `overflows by ${wide}px` : "fits"}${errors.length ? `; errors: ${errors.join(" | ")}` : ""}`);
    errors.length = 0;
  }
  await context.close();
}
await browser.close();
