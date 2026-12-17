/**
 * Overlays over overlays, in a real browser (Skylar, 2026-12-04): the kit's
 * select is a list anchored to its field, the page is dimmed once however
 * many layers are open, and a layer's wait sits in the middle of the layer.
 *
 * From the design gallery's specimens (fixtures only, no API or database),
 * at 320, 390, 768 and 1280 px, light and dark:
 *
 * 1. Selects (`/design/specimen/select`, `select-sheet`). Opening one shows a
 *    listbox (never a dialog, never a scrim) that starts at the field's left
 *    edge, at least as wide as the field, inside the viewport, under the
 *    field, or above it when the field sits at the screen's foot. Its first
 *    painted frame is its last place (no move after it appears). A long list
 *    is no taller than 360 px, scrolls inside itself, and shows the chosen
 *    row. Opening, choosing and closing move nothing on the page (no layout
 *    shift, the field's box unchanged). In a sheet the list is drawn over the
 *    sheet, uncut. Escape puts focus back on the field.
 * 2. One scrim (`dialog-over-sheet` against `sheet`). Exactly one backdrop
 *    dims; the page's pixels under a dialog over a sheet are as dark as under
 *    the sheet alone, within 2 of 255 per channel.
 * 3. A wait in a layer (`sheet-loading`, `sheet-wait`). The wave's centre is
 *    the centre of the sheet's body, within 1.5 px.
 *
 *   npx tsx scripts/verify-overlay-layers-ui.ts [--origin http://127.0.0.1:4934]
 *     [--port 4934] [--widths 390,1280] [--shots <dir>]   (each state's
 *     screenshot)
 */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium as rawChromium, type Page } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { startFixtureServer } from "./fixture-server";

const chromium = secureChromium(rawChromium);
const arg = (name: string) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : undefined;
};
const WIDTHS = (arg("--widths") ?? "320,390,768,1280").split(",").map(Number);
const THEMES = ["light", "dark"] as const;
const HEIGHT = (width: number) =>
  width >= 1024 ? 800 : width >= 768 ? 1024 : 844;
const shots = arg("--shots");
if (shots) await mkdir(shots, { recursive: true });

let vite: Awaited<ReturnType<typeof startFixtureServer>> | undefined;
let origin = arg("--origin");
if (!origin) {
  vite = await startFixtureServer({
    port: Number(arg("--port") ?? 4934),
    name: "overlay-layers",
  });
  origin = vite.origin;
}

type Box = { x: number; y: number; width: number; height: number };
const failures: string[] = [];
const check = (ok: boolean, message: string) => {
  if (!ok) failures.push(message);
};

const frames = (page: Page, count = 2) =>
  page.evaluate(
    (count) =>
      new Promise<void>((resolve) => {
        let left = count;
        const tick = () =>
          --left <= 0 ? resolve() : requestAnimationFrame(tick);
        requestAnimationFrame(tick);
      }),
    count,
  );

async function open(page: Page, specimen: string) {
  await page.addInitScript("globalThis.__name ??= (f) => f");
  await page.goto(`${origin}/design/specimen/${specimen}`);
  await page.evaluate(() => document.fonts.ready);
  await frames(page, 3);
}

/** Records layout shifts from now on (`window.__shifts`). */
const recordShifts = (page: Page) =>
  page.evaluate(() => {
    const store = window as unknown as { __shifts: number };
    store.__shifts = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value: number;
      })[])
        store.__shifts += entry.value;
    }).observe({ type: "layout-shift", buffered: false });
  });
const shifts = (page: Page) =>
  page.evaluate(() => (window as unknown as { __shifts: number }).__shifts);

const field = (page: Page, label: string) =>
  page.getByRole("button", { name: label, exact: true });

/**
 * Opens a field's list, watching every frame from the press until it has
 * settled: the list's box in each frame it is on screen.
 */
async function openList(page: Page, label: string) {
  const trigger = field(page, label);
  await trigger.scrollIntoViewIfNeeded();
  const before = (await trigger.boundingBox())!;
  const watch = page.evaluate(
    () =>
      new Promise<Box[]>((resolve) => {
        const seen: Box[] = [];
        let left = 24;
        const tick = () => {
          const list = document.querySelector("[data-select-list]");
          if (list) {
            const r = list.getBoundingClientRect();
            const shown =
              r.bottom > 0 &&
              r.top < innerHeight &&
              getComputedStyle(list).visibility !== "hidden";
            if (shown)
              seen.push({ x: r.x, y: r.y, width: r.width, height: r.height });
          }
          if (--left <= 0) resolve(seen);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
  );
  await trigger.click();
  const seen = await watch;
  const list = page.getByRole("listbox", { name: label, exact: true });
  await list.waitFor();
  await frames(page, 2);
  return { trigger, before, seen, list };
}

async function selects(
  width: number,
  theme: (typeof THEMES)[number],
  page: Page,
) {
  const at = `${width} ${theme}`;
  const shot = async (name: string) => {
    if (shots)
      await page.screenshot({ path: `${shots}/${name}-${width}-${theme}.png` });
  };
  await open(page, "select");
  await field(page, "Minutes a day").waitFor();
  // The page's arrival has finished fading in.
  await page.waitForFunction(() =>
    document.getAnimations().every((motion) => motion.playState !== "running"),
  );
  await shot("select-closed");
  await recordShifts(page);
  const viewport = page.viewportSize()!;
  for (const label of ["Minutes a day", "State", "How often"]) {
    const { trigger, before, seen, list } = await openList(page, label);
    const box = (await page.locator("[data-select-list]").boundingBox())!;
    const placed = (await trigger.boundingBox())!;
    const name = `${at} ${label}`;
    // A list, not a dialog; nothing dims.
    check(
      (await page.getByRole("dialog").count()) === 0,
      `${name}: a dialog opened`,
    );
    check(
      (await page.locator("[data-scrim]").count()) === 0,
      `${name}: a scrim is drawn`,
    );
    check(
      Math.abs(placed.y - before.y) < 0.5 &&
        Math.abs(placed.x - before.x) < 0.5,
      `${name}: the field moved as its list opened`,
    );
    check(
      Math.abs(box.x - placed.x) <= 1,
      `${name}: list not at the field's left edge (${box.x} vs ${placed.x})`,
    );
    check(
      box.width + 0.5 >= placed.width,
      `${name}: list narrower than its field`,
    );
    check(
      box.x >= 0 && box.x + box.width <= viewport.width + 0.5,
      `${name}: list leaves the viewport sideways`,
    );
    check(
      box.y >= 0 && box.y + box.height <= viewport.height + 0.5,
      `${name}: list leaves the viewport (${box.y}, ${box.height})`,
    );
    const below = box.y >= placed.y + placed.height - 0.5;
    const above = box.y + box.height <= placed.y + 0.5;
    if (label === "How often")
      check(
        above,
        `${name}: at the screen's foot the list does not open above`,
      );
    else check(below, `${name}: the list does not open under its field`);
    // The first frame it is seen in is where it stays.
    check(seen.length > 0, `${name}: the list was never seen while opening`);
    const moved = seen.filter(
      (frame) =>
        Math.abs(frame.x - box.x) > 0.5 || Math.abs(frame.y - box.y) > 0.5,
    );
    check(
      !moved.length,
      `${name}: the list moved after it appeared (${JSON.stringify(seen.slice(0, 3))})`,
    );
    // Focus on the list; the chosen row in view inside it.
    check(
      await list.evaluate((element) => document.activeElement === element),
      `${name}: focus is not on the list`,
    );
    const chosen = await page.evaluate(() => {
      const scroller =
        document.querySelector<HTMLElement>("[data-select-list]")!;
      const row = scroller.querySelector('[aria-selected="true"]');
      if (!row) return { visible: false, scrolls: false, height: 0 };
      const outer = scroller.getBoundingClientRect();
      const r = row.getBoundingClientRect();
      return {
        visible: r.top >= outer.top - 0.5 && r.bottom <= outer.bottom + 0.5,
        scrolls: scroller.scrollHeight > scroller.clientHeight + 1,
        height: outer.height,
      };
    });
    check(chosen.visible, `${name}: the chosen row is out of view`);
    if (label === "State") {
      check(
        chosen.scrolls,
        `${name}: a long list does not scroll inside itself`,
      );
      check(
        chosen.height <= 360.5,
        `${name}: a long list is ${chosen.height}px tall`,
      );
      await shot("select-long");
      // Scrolling inside the list keeps it open.
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.wheel(0, 240);
      await frames(page, 3);
      check(
        (await page.getByRole("listbox").count()) === 1,
        `${name}: scrolling the list closed it`,
      );
    } else if (label === "How often") await shot("select-flipped");
    else await shot("select-open");
    await page.keyboard.press("Escape");
    await list.waitFor({ state: "detached" });
    // In the same frame the list leaves: never a moment on the page's body.
    check(
      await trigger.evaluate((element) => document.activeElement === element),
      `${name}: Escape did not return focus to the field`,
    );
  }
  // Choosing by keyboard changes the field and moves nothing.
  const minutes = field(page, "Minutes a day");
  await minutes.focus();
  await page.keyboard.press("ArrowDown");
  await page.getByRole("listbox", { name: "Minutes a day" }).waitFor();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.getByRole("listbox").waitFor({ state: "detached" });
  check(
    (await minutes.getAttribute("data-value")) === "45",
    `${at}: Enter did not choose 45 minutes`,
  );
  const shift = await shifts(page);
  check(
    shift === 0,
    `${at}: the page shifted ${shift} while selects opened and closed`,
  );

  // In a sheet: over the sheet, uncut, one scrim.
  await open(page, "select-sheet");
  const { list } = await openList(page, "State");
  const sheet = await page.getByRole("dialog", { name: "Practice plan" });
  check(
    !(await sheet.evaluate(
      (element, listbox) => element.contains(listbox),
      await list.elementHandle(),
    )),
    `${at} sheet: the list is inside the sheet's clipping body`,
  );
  const top = await page.evaluate(() => {
    const list = document.querySelector("[data-select-list]")!;
    const r = list.getBoundingClientRect();
    const points = [
      [r.left + 8, r.top + 8],
      [r.right - 8, r.bottom - 8],
      [r.left + r.width / 2, r.top + r.height / 2],
    ];
    return points.every(([x, y]) =>
      list.contains(document.elementFromPoint(x!, y!)),
    );
  });
  check(top, `${at} sheet: something is drawn over the list`);
  check(
    (await page.locator("[data-scrim]:not([data-scrim-covered])").count()) ===
      1,
    `${at} sheet: not exactly one dimming scrim with the list open`,
  );
  await shot("select-in-sheet");
  await page.keyboard.press("Escape");
  await list.waitFor({ state: "detached" });
  check(
    (await sheet.count()) === 1,
    `${at} sheet: Escape on the list closed the sheet`,
  );
}

/** The page's own pixel at a point, as painted (under every scrim). */
async function pixel(page: Page, x: number, y: number) {
  const png = await page.screenshot({ clip: { x, y, width: 1, height: 1 } });
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  }, png.toString("base64"));
}

async function scrims(
  width: number,
  theme: (typeof THEMES)[number],
  page: Page,
) {
  const at = `${width} ${theme}`;
  // A point on the page outside the sheet and the dialog: the top left.
  const x = 6;
  const y = 6;
  // Each layer's entrance has played.
  await open(page, "sheet");
  await page.waitForTimeout(400);
  const one = await pixel(page, x, y);
  await open(page, "dialog-over-sheet");
  await page.waitForTimeout(400);
  const dimming = await page.evaluate(() => {
    // A backdrop's color as painted, whatever its notation (color-mix…).
    const context = document.createElement("canvas").getContext("2d", {
      willReadFrequently: true,
    })!;
    const alpha = (color: string) => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = "rgba(0, 0, 0, 0)";
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return context.getImageData(0, 0, 1, 1).data[3]!;
    };
    return [...document.querySelectorAll("[data-scrim]")].filter(
      (scrim) => alpha(getComputedStyle(scrim).backgroundColor) > 0,
    ).length;
  });
  check(
    dimming === 1,
    `${at}: ${dimming} dimming backdrops under a dialog over a sheet`,
  );
  const two = await pixel(page, x, y);
  const off = Math.max(
    ...one.map((value, index) => Math.abs(value - two[index]!)),
  );
  check(
    off <= 2,
    `${at}: the page is darker under two layers (${one} vs ${two})`,
  );
  if (shots)
    await page.screenshot({
      path: `${shots}/dialog-over-sheet-${width}-${theme}.png`,
    });
}

async function waits(
  width: number,
  theme: (typeof THEMES)[number],
  page: Page,
) {
  const at = `${width} ${theme}`;
  for (const [specimen, mark] of [
    ["sheet-loading", ".app-loading-mark"],
    ["sheet-wait", ".amp-loading"],
  ] as const) {
    await open(page, specimen);
    // The sheet's entrance has played: it is in its place.
    await page.waitForTimeout(400);
    const offset = await page.evaluate((mark) => {
      const body = document.querySelector("[role=dialog] [data-layer-body]")!;
      const wave = body.querySelector(mark)!;
      const b = body.getBoundingClientRect();
      const w = wave.getBoundingClientRect();
      return {
        x: w.left + w.width / 2 - (b.left + b.width / 2),
        y: w.top + w.height / 2 - (b.top + b.height / 2),
      };
    }, mark);
    check(
      Math.abs(offset.x) <= 1.5 && Math.abs(offset.y) <= 1.5,
      `${at} ${specimen}: the wave is ${offset.x.toFixed(1)}, ${offset.y.toFixed(1)} px from the middle of the sheet's body`,
    );
    if (shots)
      await page.screenshot({
        path: `${shots}/${specimen}-${width}-${theme}.png`,
      });
  }
}

const browser = await chromium.launch();
try {
  for (const width of WIDTHS)
    for (const theme of THEMES) {
      const context = await browser.newContext({
        viewport: { width, height: HEIGHT(width) },
        colorScheme: theme,
        reducedMotion: "no-preference",
      });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      await selects(width, theme, page);
      await scrims(width, theme, page);
      await waits(width, theme, page);
      for (const error of errors) failures.push(`${width} ${theme}: ${error}`);
      await context.close();
    }
} finally {
  await browser.close();
  await vite?.close();
}
if (failures.length) {
  console.error(failures.join("\n"));
  assert.fail(`${failures.length} overlay layer check(s) failed`);
}
console.log(
  `Overlay layers: selects, one scrim and waits in layers hold at ${WIDTHS.join(", ")} px, light and dark.`,
);
