/**
 * The open library's skill pages in a real browser, from the production
 * build as nginx serves it (lib/dist-server.ts). Three skills: an early
 * grade with a film, a middle grade with math, a high-school course; and
 * two watch pages (`/films/<slug>`): the film's box on the first screen,
 * with its transcript, a LearningResource and no video file anywhere.
 *
 * At 320, 390, 768 and 1280, light and dark:
 * - no horizontal overflow, no layout shift (CLS 0) through the whole page,
 *   with its film's poster, fonts and math;
 * - every control at least 44 px tall;
 * - no accessibility violations (WCAG 2.1 AA);
 * - the pitch ("What AMP adds", library/pitch.tsx) is in the flow, never
 *   on the first screen of a phone, nothing in it overflows or is cut, and
 *   its path, action and terms are whole;
 * - the header is one row, and one Try it free shows at a time; and, for a
 *   reader and a signed-in browser, one row at every width from 320 to 1440;
 * - "On this page" links each part, at 44 px: one link a row on phones, a
 *   wrapping row on one baseline wider, the rows an even step apart, at
 *   320, 390, 768 and 1280.
 *
 * Then, on one page, what each visitor gets:
 * - a reader: the pitch on every page, every visit, with nothing to
 *   dismiss; seen once a page view as it scrolls into view, and each of its
 *   links recorded;
 * - a signed-in browser: no pitch, "Practice in AMP" in its place, a plain
 *   link;
 * - a student's device: no pitch, no price, no ask and no events;
 * - a browser holding a visit: "Pick up where you left off", or "See your
 *   result";
 * - Try it free: to `/try-it` where answers are taken before an account,
 *   else to sign-up, which learns why; no visit request before the click;
 * - events: first-party, catalog ids and fixed words only; none under GPC;
 * - JavaScript off: the whole page reads, Check opens, the links work;
 * - one address, one page: the lesson on every load, reload and Back (in a
 *   tab whose history entry the app made too), "See it on the map" the map
 *   at `/pathways` with the skill's sheet (kept on a reload), and no frame
 *   of either painted when the other is the destination; every frame of a
 *   lesson load is the settled page (its stylesheets, colors, column and
 *   header from the first frame, no shift);
 * - a signed-in browser's header says "Open AMP", a reader's "Sign in", each after Search and the map;
 * - the legacy `/pathways?skill=` address serves the skill's page;
 * - "On this page" lands each part at the top, where it stays, and find in
 *   page reaches the end of a long page;
 * - every figure kind on the 336 pages, in the dark theme: its words,
 *   strokes and fills meet contrast (lib/figure-contrast.ts);
 * - a film plays in the app's live player, drawn in the page (a still and a
 *   card, at 320 and 1440, light and dark): nothing of the player or the
 *   film is fetched before a visitor reaches for it; reaching fetches only
 *   the player's code; play starts the film in the same box as the
 *   placeholder, with no shift, in the tall edition on a phone and the wide
 *   one on a desktop; a keyboard starts and pauses it; its play is recorded,
 *   and the time watched as the page is left;
 * - a speed kept from an earlier visit is the speed each film plays, and
 *   full screen is an icon named for the state it would change;
 * - nothing is requested from another origin but the film's still, and,
 *   once it is played, its data and narration;
 * - a lesson reads as the app's lesson sheet: its example frame, labels,
 *   numerals, answer line, "Watch for" callout, principle panel, glossary
 *   words and math compute the same styles as the app's sheet (the practice
 *   panel, scripts/lib/lesson-sheet-harness.ts) for the same lesson, at 320,
 *   768 and 1280, light and dark, so the two can't drift;
 * - a glossary word opens its definition, with a pointer, by keyboard and
 *   with JavaScript off, and Escape closes it.
 *
 * `--shots` saves each page whole; a page taller than Chromium's 16,384 px
 * capture is saved a screen at a time.
 *
 * The API is synthetic; nothing leaves the machine but GETs of a film's
 * published still, data and narration from the CDN.
 *
 *     npm run build && npx tsx scripts/verify-library-ui.ts
 *       [--port 4821] [--dist dist] [--widths 320,390,768,1280]
 *       [--shots <dir>]
 */
import AxeBuilder from "@axe-core/playwright";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  chromium as rawChromium,
  type Browser,
  type BrowserContextOptions,
  type Page,
} from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { visitStarts, VISIT_ANSWERS } from "../src/learning/visit-start";
import { skills as curriculum } from "../src/curriculum/catalog";
import { templates } from "../src/math/engine";
import { distServer } from "./lib/dist-server";
import { lessonSheetHarness } from "./lib/lesson-sheet-harness";
import { FIGURES, coveringPages, figureContrast, figureKinds } from "./lib/figure-contrast";

const chromium = secureChromium(rawChromium);
const argument = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const port = Number(argument("port") ?? 4821);
const dist = resolve(argument("dist") ?? "dist");
const widths = (argument("widths") ?? "320,390,768,1280").split(",").map(Number);
const shots = argument("shots");
const themes = ["light", "dark"] as const;
/** Early grade with a film; middle grade with math; high school. */
const skills = ["fraction-addition", "exponent-laws", "complex-numbers"];
/** Two watch pages: kindergarten and Algebra 2. */
const films = ["count-objects", "complex-plane-forms"];
const pages = [
  ...skills.map((skill) => `/pathways/${skill}`),
  ...films.map((film) => `/films/${film}`),
];
const CDN = "d38iwc9748jekz.cloudfront.net";

if (!existsSync(join(dist, "pathways", skills[0]!, "index.html")))
  throw new Error(`${dist} has no library pages: run \`npm run build\` first`);
if (shots) await mkdir(shots, { recursive: true });

const failures: string[] = [];
let passed = 0;
function check(label: string, ok: boolean, detail: unknown = "") {
  if (ok) passed++;
  else failures.push(`${label}: ${JSON.stringify(detail)}`);
}

// What the synthetic API was asked and sent.
type Sent = { path: string; body: string };
let sent: Sent[] = [];
let visitAvailable = true;
const server = distServer({
  dist,
  port,
  api: (request, response, body) => {
    const path = new URL(request.url ?? "/", "http://x").pathname;
    sent.push({ path, body });
    const json = (status: number, value: unknown) =>
      response
        .writeHead(status, { "Content-Type": "application/json" })
        .end(JSON.stringify(value));
    if (path === "/api/v1/events") return json(202, { accepted: 1 });
    if (path === "/api/v1/visit")
      return visitAvailable
        ? json(200, { available: true })
        : json(503, { error: "busy" });
    if (path === "/api/v1/auth-config")
      return json(200, { mode: "accounts", passwords: true, providers: [] });
    if (path === "/api/auth/get-session") return json(200, null);
    // The map's curriculum, as the server sends it (server/app.ts).
    if (path === "/api/v1/catalog/map")
      return json(200, {
        trial: { free: 100, placement: 20 },
        skills: curriculum,
        templates: templates.map(({ id, skillId, title }) => ({ id, skillId, title })),
      });
    response.writeHead(204).end();
  },
});
await server.listen();
const origin = server.origin;

/** Every request this context makes from another origin. */
let foreign: string[] = [];
async function open(
  browser: Browser,
  options: BrowserContextOptions & {
    storage?: { local?: Record<string, string>; session?: Record<string, string> };
    gpc?: boolean;
  } = {},
) {
  const { storage, gpc, ...contextOptions } = options;
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    ...contextOptions,
  });
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    foreign.push(`${route.request().resourceType()} ${url.host}${url.pathname}`);
    // A film's still, data and narration are public GETs (when each is
    // asked for is checked where films play).
    if (
      url.host === CDN &&
      ["image", "fetch", "media"].includes(route.request().resourceType())
    )
      return route.continue();
    return route.abort();
  });
  // tsx names functions with `__name`; pages don't have it.
  await context.addInitScript("globalThis.__name ??= (f) => f;");
  await context.addInitScript(
    ({ storage, gpc }) => {
      // Layout shifts, from the first paint on.
      const w = window as unknown as { __cls: number; __shifts: string[] };
      w.__cls = 0;
      w.__shifts = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as {
          value: number;
          hadRecentInput: boolean;
          sources?: { node?: Node }[];
        }[]) {
          if (entry.hadRecentInput) continue;
          w.__cls += entry.value;
          w.__shifts.push(
            (entry.sources ?? [])
              .map((s) => (s.node as Element | undefined)?.className ?? "?")
              .join(","),
          );
        }
      }).observe({ type: "layout-shift", buffered: true });
      if (gpc)
        Object.defineProperty(navigator, "globalPrivacyControl", { value: true });
      if (storage && !sessionStorage.getItem("__seeded")) {
        sessionStorage.setItem("__seeded", "1");
        for (const [k, v] of Object.entries(storage.local ?? {}))
          localStorage.setItem(k, v);
        for (const [k, v] of Object.entries(storage.session ?? {}))
          sessionStorage.setItem(k, v);
      }
    },
    { storage, gpc },
  );
  return context;
}

/** Closes a context, and lets what it sent as it closed arrive, so the next
 * check's record starts clean. */
async function done(context: { close: () => Promise<void> }) {
  await context.close();
  await new Promise((settled) => setTimeout(settled, 300));
}

async function load(page: Page, path: string) {
  await page.goto(`${origin}${path}`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
}

/** Scrolls the whole page, so every poster, font and figure has drawn, and
 * returns what shifted. */
async function shifted(page: Page) {
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) {
      scrollTo(0, y);
      await new Promise((done) => setTimeout(done, 40));
    }
    scrollTo(0, 0);
    await new Promise((done) => setTimeout(done, 200));
  });
  return page.evaluate(() => {
    const w = window as unknown as { __cls: number; __shifts: string[] };
    return { cls: w.__cls, shifts: w.__shifts };
  });
}

const html = (page: Page, name: string) =>
  page.evaluate((name) => document.documentElement.getAttribute(name), name);
const visible = (page: Page, selector: string) =>
  page.locator(selector).first().isVisible();
/** The words of the hand-offs a visitor can see. */
const tryWords = (page: Page) =>
  page
    .locator("a[data-try] [data-try-label]")
    .evaluateAll((labels) =>
      labels
        .filter((label) => label.getClientRects().length > 0)
        .map((label) => label.textContent),
    );
/** The header's links a reader can see. */
const headerWay = (page: Page) =>
  page
    .locator(".library-header nav a")
    .evaluateAll((links) =>
      links
        .filter((link) => link.getClientRects().length > 0)
        .map((link) => link.textContent?.trim())
        .join(),
    );

/**
 * Every frame a document paints, from its start (an init script): each
 * animation frame records what is on screen and how it is styled, so a
 * check can say that no frame between navigation and settle differs in
 * kind from the settled page.
 */
type Frame = {
  body: boolean;
  library: boolean;
  /** The map document's words for a reader without JavaScript, painted. */
  prerender: boolean;
  app: boolean;
  sheets: string;
  bg: string;
  color: string;
  main: string;
  way: string;
};
function recordFrames() {
  const w = window as unknown as { __frames: Frame[] };
  w.__frames = [];
  const sample = () => {
    const body = document.body;
    const style = body ? getComputedStyle(body) : null;
    const main = document.querySelector("main")?.getBoundingClientRect();
    w.__frames.push({
      body: !!body,
      library: !!document.querySelector("body.library, .library-page"),
      prerender: !!document
        .querySelector(".pathways-static")
        ?.getClientRects().length,
      app:
        !!document.getElementById("root")?.firstElementChild ||
        document.documentElement.hasAttribute("data-amp-runtime"),
      sheets: [...document.querySelectorAll('link[rel="stylesheet"]')]
        .filter((link) => !(link as HTMLLinkElement).disabled)
        .map((link) => link.getAttribute("href"))
        .join(" "),
      bg: style?.backgroundColor ?? "",
      color: style?.color ?? "",
      main: main ? `${Math.round(main.x)},${Math.round(main.width)}` : "",
      way: [...document.querySelectorAll(".library-header nav a")]
        .filter((link) => link.getClientRects().length > 0)
        .map((link) => link.textContent?.trim())
        .join(),
    });
    if (w.__frames.length < 900) requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
}
const framesOf = (page: Page) =>
  page.evaluate(() => (window as unknown as { __frames: Frame[] }).__frames);
/** What differs between a lesson document's painted frames and its
 * settled one: no frame without the lesson, none with the app, and the
 * same stylesheets, colors, column and header from the first frame. */
function lessonFlashes(frames: Frame[]): string[] {
  const painted = frames.filter((frame) => frame.body);
  const settled = painted.at(-1);
  if (!settled) return ["no frame painted"];
  const wrong: string[] = [];
  painted.forEach((frame, i) => {
    if (!frame.library) wrong.push(`${i}: no lesson`);
    if (frame.app) wrong.push(`${i}: the app`);
    for (const key of ["sheets", "bg", "color"] as const)
      if (frame[key] !== settled[key])
        wrong.push(`${i}: ${key} ${frame[key]} ≠ ${settled[key]}`);
    if (frame.main && frame.main !== settled.main)
      wrong.push(`${i}: column ${frame.main} ≠ ${settled.main}`);
    if (frame.way && frame.way !== settled.way)
      wrong.push(`${i}: header ${frame.way} ≠ ${settled.way}`);
  });
  return wrong;
}
/** A map document's frames that show any of a lesson document, or its own
 * words for a reader without JavaScript before the map. */
const lessonInMap = (frames: Frame[]) =>
  frames.flatMap((frame, i) => [
    ...(frame.library ? [`${i}: lesson`] : []),
    ...(frame.prerender ? [`${i}: the map's words without JavaScript`] : []),
  ]);

/** The Try it free links a reader can see. */
const shownTries = (page: Page) =>
  page
    .locator("a[data-try]")
    .evaluateAll((links) => links.filter((link) => link.getClientRects().length > 0).length);

/** Chromium draws at most 16,384 px in one capture; past that a full-page
 * shot repeats its top. A long page is shot a screen at a time instead:
 * `<name>-1.png`, `<name>-2.png`, … */
const CAPTURE_LIMIT = 16_384;
async function capture(page: Page, name: string) {
  if (!shots) return;
  const { height, screen } = await page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    screen: innerHeight,
  }));
  if (height <= CAPTURE_LIMIT) {
    await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
    return;
  }
  for (let part = 0; part * screen < height; part++) {
    await page.evaluate((y) => scrollTo(0, y), part * screen);
    await page.waitForTimeout(80);
    await page.screenshot({ path: join(shots, `${name}-${part + 1}.png`) });
  }
  await page.evaluate(() => scrollTo(0, 0));
}

const events = () =>
  sent
    .filter((request) => request.path === "/api/v1/events")
    .flatMap(
      (request) =>
        (JSON.parse(request.body) as { events: { event: string; props: unknown }[] })
          .events,
    );

async function layout(page: Page, tag: string) {
  const found = await page.evaluate(() => {
    const clipped = (element: Element) => {
      for (let at = element.parentElement; at; at = at.parentElement) {
        const overflow = getComputedStyle(at).overflowX;
        if (overflow !== "visible") return true;
      }
      return false;
    };
    const wide = [...document.querySelectorAll("body *")]
      .filter((element) => {
        const box = element.getBoundingClientRect();
        return (
          box.width > 0 &&
          (box.right > innerWidth + 1 || box.left < -1) &&
          !clipped(element)
        );
      })
      .slice(0, 5)
      .map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}`);
    const small = [
      ...document.querySelectorAll(
        "button, summary, .library-button, header a, footer a, .library-crumbs a, .library-links a, .library-film-watch a",
      ),
    ]
      .filter((element) => {
        // A glossary word's target is its 44 px ::after (glossary-term.css),
        // checked with the lesson sheet.
        if (element.classList.contains("glossary-term")) return false;
        const box = element.getBoundingClientRect();
        return box.width > 0 && box.height < 44;
      })
      .slice(0, 5)
      .map((e) => `${e.tagName}.${String(e.className).slice(0, 30)} "${e.textContent?.slice(0, 20)}"`);
    // The pitch: in the flow, and nothing in it past its edges or cut.
    const pitch = document.querySelector<HTMLElement>("[data-library-pitch]");
    const box = pitch?.getBoundingClientRect();
    const spills = pitch
      ? [...pitch.querySelectorAll<HTMLElement>("*")]
          .filter((element) => {
            const at = element.getBoundingClientRect();
            return (
              at.width > 0 &&
              (at.right > box!.right + 0.5 ||
                at.left < box!.left - 0.5 ||
                // Cut: a box that clips, with more in it than it shows.
                (getComputedStyle(element).overflowX !== "visible" &&
                  element.scrollWidth > element.clientWidth + 1))
            );
          })
          .slice(0, 5)
          .map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}`)
      : [];
    // A label breaks inside a word where a word is wider than its line
    // (measured on a canvas: nothing is added to the page, so nothing moves).
    const pen = document.createElement("canvas").getContext("2d")!;
    const broken = pitch
      ? [
          ...pitch.querySelectorAll<HTMLElement>(
            ".library-button [data-try-label], .library-pitch-points strong, .library-pitch-path-label, .library-pitch-path-skill",
          ),
        ]
          .filter((element) => element.getClientRects().length > 0)
          .filter((element) => {
            const style = getComputedStyle(element);
            const line =
              style.display === "inline" ? element.parentElement! : element;
            const lineStyle = getComputedStyle(line);
            const room =
              line.getBoundingClientRect().width -
              parseFloat(lineStyle.paddingLeft) -
              parseFloat(lineStyle.paddingRight) -
              parseFloat(lineStyle.borderLeftWidth) -
              parseFloat(lineStyle.borderRightWidth);
            pen.font = style.font;
            pen.letterSpacing = style.letterSpacing;
            const text =
              style.textTransform === "uppercase"
                ? (element.textContent ?? "").toUpperCase()
                : (element.textContent ?? "");
            return text
              .split(/\s+/)
              .some((word) => pen.measureText(word).width > room + 0.5);
          })
          .map((e) => e.textContent)
      : [];
    return {
      page: document.documentElement.scrollWidth - innerWidth,
      wide,
      small,
      pitchTop: box ? box.top + scrollY : null,
      pitchShown: !!pitch && pitch.getClientRects().length > 0,
      spills,
      broken,
      viewport: innerHeight,
    };
  });
  check(`${tag} no horizontal overflow`, found.page <= 0 && !found.wide.length, found);
  check(`${tag} controls at least 44 px`, !found.small.length, found.small);
  return found;
}

async function accessible(page: Page, tag: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  check(
    `${tag} accessible`,
    violations.length === 0,
    violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`,
    ),
  );
}

/** The lesson sheet's parts, by name: each side's selector for it. The
 * app's is the short lesson in the practice panel; the library's, the
 * page's full lesson and its worked example of the same problem type. */
const SHEET_PARTS: Record<
  string,
  { app: string; library: string; only?: readonly string[] }
> = {
  "example frame": {
    app: ".lesson-example",
    library: ".library-lesson .lesson-example",
  },
  "example label": {
    app: ".lesson-example > h3",
    library: ".library-lesson .lesson-example > h3",
  },
  "example prompt": {
    app: ".lesson-example-prompt",
    library: ".library-lesson .lesson-example-prompt",
  },
  "example step": {
    app: ".lesson-example > ol:not([type]) > li",
    library: ".library-lesson .lesson-example > ol:not([type]) > li",
  },
  "answer line": {
    app: ".lesson-example-answer",
    library: ".library-lesson .lesson-example-answer",
  },
  answer: {
    app: ".lesson-example-answer strong",
    library: ".library-lesson .lesson-example-answer strong",
  },
  "part label": {
    app: ".lesson-formal > h3",
    library: ".library-lesson .lesson-formal > h3",
  },
  opening: { app: ".lesson-goal", library: ".library-lesson .lesson-goal" },
  callout: { app: ".lesson-watch", library: ".library-lesson .lesson-watch" },
  "callout label": {
    app: ".lesson-watch > strong",
    library: ".library-lesson .lesson-watch > strong",
  },
  panel: {
    app: ".lesson-principle",
    library: ".library-lesson .lesson-principle",
  },
  "panel text": {
    app: ".lesson-principle",
    library: ".library-lesson .lesson-principle p",
    only: ["color", "font-family", "font-size", "font-weight", "line-height"],
  },
  "worked example frame": {
    app: ".lesson-example",
    library:
      "#library-examples ~ .problem-lesson [data-template='add-fractions']",
  },
  "worked example step": {
    app: ".lesson-example > ol:not([type]) > li",
    library:
      "#library-examples ~ .problem-lesson [data-template='add-fractions'] > ol > li",
  },
  "worked example answer": {
    app: ".lesson-example-answer strong",
    library:
      "#library-examples ~ .problem-lesson [data-template='add-fractions'] .lesson-example-answer strong",
  },
  "glossary word": {
    app: ".lesson-example .glossary-term",
    library: "#library-examples ~ .problem-lesson .glossary-term",
  },
  "glossary mark": {
    app: ".lesson-example .glossary-term-mark",
    library: "#library-examples ~ .problem-lesson .glossary-term-mark",
  },
  math: {
    app: ".lesson-example li .katex",
    library: "#library-examples ~ .problem-lesson li .katex",
  },
};
/** What a part's look is, and its list numeral's. */
const SHEET_STYLES = [
  "color",
  "background-color",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "line-height",
  "letter-spacing",
  "text-transform",
  "text-decoration-line",
  "text-decoration-style",
  "text-decoration-color",
  "border-top-width",
  "border-top-style",
  "border-top-color",
  "border-left-width",
  "border-left-style",
  "border-left-color",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-left-radius",
  "border-bottom-right-radius",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "margin-bottom",
];
async function sheetStyles(page: Page, side: "app" | "library") {
  return page.evaluate(
    ({ parts, styles }) => {
      const out: Record<string, Record<string, string> | null> = {};
      for (const [name, selector] of Object.entries(parts)) {
        const element = document.querySelector(selector);
        if (!element) {
          out[name] = null;
          continue;
        }
        const style = getComputedStyle(element);
        const values: Record<string, string> = {};
        for (const property of styles)
          values[property] = style.getPropertyValue(property);
        if (element.tagName === "LI") {
          const marker = getComputedStyle(element, "::marker");
          for (const property of [
            "color",
            "font-weight",
            "font-size",
            "font-variant-numeric",
          ])
            values[`::marker ${property}`] = marker.getPropertyValue(property);
        }
        if (element.classList.contains("glossary-term")) {
          const target = getComputedStyle(element, "::after");
          values["::after height"] = target.height;
        }
        out[name] = values;
      }
      return out;
    },
    {
      parts: Object.fromEntries(
        Object.entries(SHEET_PARTS).map(([name, part]) => [name, part[side]]),
      ),
      styles: SHEET_STYLES,
    },
  );
}

const browser = await chromium.launch();
try {
  // ---- Every width and theme ------------------------------------------------
  for (const address of pages)
    for (const theme of themes)
      for (const width of widths) {
        const tag = `${address} ${width} ${theme}`;
        const context = await open(browser, {
          viewport: { width, height: width < 600 ? 800 : 900 },
          colorScheme: theme,
        });
        const page = await context.newPage();
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(String(error)));
        await load(page, address);
        check(`${tag} the pitch shows to a reader`, (await html(page, "data-ask")) === "reader");
        const found = await layout(page, tag);
        check(`${tag} the pitch is in the page`, found.pitchShown);
        check(`${tag} nothing in the pitch spills or is cut`, !found.spills.length, found.spills);
        check(`${tag} no label in the pitch breaks inside a word`, !found.broken.length, found.broken);
        if (width < 600)
          check(`${tag} the pitch is below the first screen`, (found.pitchTop ?? 0) > found.viewport, found.pitchTop);
        const motion = await shifted(page);
        check(`${tag} no layout shift`, motion.cls === 0, motion);
        if (width === 390 || width === 1280) await accessible(page, tag);
        check(`${tag} no script errors`, !errors.length, errors);
        if (address.startsWith("/films/")) {
          const film = await page.evaluate(() => ({
            box: !!document.querySelector("[data-library-film] button[data-film-start]"),
            video: document.querySelectorAll("video").length,
            mp4: /\.mp4|\.vtt/.test(document.documentElement.outerHTML),
            transcript: (document.querySelector(".library-transcript")?.textContent ?? "").length,
            data: [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap(
              (s) => (JSON.parse(s.textContent ?? "{}")["@graph"] ?? []).map((n: { "@type": string }) => n["@type"]),
            ),
            top: document.querySelector("[data-library-film]")?.getBoundingClientRect().top ?? 9e9,
          }));
          check(`${tag} the film's box and its transcript, no video file`, film.box && !film.video && !film.mp4 && film.transcript > 200, film);
          check(`${tag} a LearningResource, no VideoObject`, film.data.includes("LearningResource") && !film.data.includes("VideoObject"), film.data);
          check(`${tag} the film starts on the first screen`, film.top < found.viewport, film.top);
        }
        // The header is one row; one Try it free shows at a time.
        const header = await page.locator(".library-header").evaluate((el) => el.getBoundingClientRect().height);
        check(`${tag} the header is one row`, header <= 66, header);
        check(`${tag} one Try it free at a time`, (await shownTries(page)) === 1, await shownTries(page));
        if (address.startsWith("/pathways/")) {
          const jumps = await page.evaluate(() =>
            [...document.querySelectorAll<HTMLAnchorElement>(".library-toc a")].map((a) => ({
              href: a.getAttribute("href")!,
              found: !!document.getElementById(a.getAttribute("href")!.slice(1)),
              height: a.getBoundingClientRect().height,
            })),
          );
          check(`${tag} On this page: every link has its part`, jumps.length >= 2 && jumps.every((j) => j.found), jumps);
          check(`${tag} On this page: 44 px links`, jumps.every((j) => j.height >= 44), jumps);
        }
        await capture(page, `${address.split("/").at(-1)}-${width}-${theme}`);
        await done(context);
      }

  // ---- A lesson reads as the app's lesson sheet ------------------------------
  // The same parts compute the same styles as the app's sheet for the same
  // lesson (Adding fractions, and its problem type's short lesson), so the
  // library's lessons and the app's can't drift.
  {
    const sheet = await lessonSheetHarness();
    try {
      for (const width of [320, 768, 1280])
        for (const theme of themes) {
          const tag = `lesson sheet ${width} ${theme}`;
          const viewport = { width, height: 900 };
          const appContext = await browser.newContext({
            viewport,
            colorScheme: theme,
          });
          await appContext.addInitScript("globalThis.__name ??= (f) => f;");
          const appPage = await appContext.newPage();
          await appPage.goto(sheet.url("dialog", "add-fractions"));
          await appPage.locator(".problem-lesson").waitFor();
          await appPage.evaluate(() => document.fonts.ready);
          const app = await sheetStyles(appPage, "app");
          await appContext.close();
          const context = await open(browser, { viewport, colorScheme: theme });
          const page = await context.newPage();
          await load(page, "/pathways/fraction-addition");
          const library = await sheetStyles(page, "library");
          for (const name of Object.keys(SHEET_PARTS)) {
            const a = app[name];
            const b = library[name];
            check(`${tag} ${name}: on both pages`, !!a && !!b, {
              app: !!a,
              library: !!b,
            });
            if (!a || !b) continue;
            const differ = (SHEET_PARTS[name]!.only ?? Object.keys(a)).filter(
              (property) => a[property] !== b[property],
            );
            check(
              `${tag} ${name}: as the app sets it`,
              !differ.length,
              differ.map(
                (property) =>
                  `${property}: app ${a[property]}, library ${b[property]}`,
              ),
            );
          }
          if (width === 320 && theme === "light") {
            // A glossary word opens its definition: by keyboard, Escape
            // closes it and the word keeps the focus.
            const word = page
              .locator("#library-examples ~ .problem-lesson .glossary-term")
              .first();
            const target = await word.getAttribute("popovertarget");
            const definition = page.locator(`[id="${target}"]`);
            check(
              `${tag} a glossary word names its definition`,
              !!target && (await definition.count()) === 1,
              target,
            );
            check(
              `${tag} a definition is hidden until asked for`,
              !(await definition.isVisible()),
            );
            await word.focus();
            await page.keyboard.press("Enter");
            check(
              `${tag} Enter opens the definition`,
              await definition.isVisible(),
            );
            const placed = await definition.boundingBox();
            check(
              `${tag} the definition sits on the screen`,
              !!placed &&
                placed.y >= 0 &&
                placed.y + placed.height <= 900 + 1 &&
                placed.x >= 0 &&
                placed.x + placed.width <= width + 1,
              placed,
            );
            await accessible(page, `${tag} with a definition open`);
            await page.keyboard.press("Escape");
            check(`${tag} Escape closes it`, !(await definition.isVisible()));
            check(
              `${tag} the word keeps the focus`,
              await word.evaluate((el) => el === document.activeElement),
            );
            await word.click();
            check(`${tag} a press opens it`, await definition.isVisible());
            await definition.locator(".term-card-close").click();
            check(`${tag} Close closes it`, !(await definition.isVisible()));
          }
          await done(context);
        }
      // Without JavaScript the definitions open as well: they're popovers.
      const context = await open(browser, { javaScriptEnabled: false });
      const page = await context.newPage();
      await load(page, "/pathways/fraction-addition");
      const word = page
        .locator("#library-examples ~ .problem-lesson .glossary-term")
        .first();
      const definition = page.locator(
        `[id="${await word.getAttribute("popovertarget")}"]`,
      );
      await word.click();
      check(
        "JavaScript off: a glossary word opens its definition",
        await definition.isVisible(),
      );
      await done(context);
    } finally {
      await sheet.close();
    }
  }

  // ---- Films play in the app's live player, in the page -----------------------
  // A watch page whose film has a still, and a skill page whose film is a
  // card; a phone and a desktop; light and dark.
  for (const [address, film] of [
    ["/films/count-objects", "count-objects"],
    ["/pathways/fraction-addition", "add-fractions--sa"],
  ] as const)
    for (const width of [320, 1440])
      for (const theme of themes) {
        const tag = `film ${address} ${width} ${theme}`;
        sent = [];
        const context = await open(browser, {
          viewport: { width, height: width < 600 ? 740 : 900 },
          colorScheme: theme,
        });
        const page = await context.newPage();
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(String(error)));
        const asked: string[] = [];
        page.on("request", (request) => asked.push(`${request.resourceType()} ${request.url()}`));
        // The player's module and stylesheet (a skill page's own math
        // faces are the page's, preloaded with it).
        const ofPlayer = (list: string[]) => list.filter((r) => /library-film-/.test(r));
        const ofFilm = (list: string[]) => list.filter((r) => /\/data\.json|\/audio\.m4a/.test(r));
        await load(page, address);
        const box = page.locator("[data-library-film]").first();
        await box.scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        check(`${tag}: nothing of the player or the film before it's wanted`, !ofPlayer(asked).length && !ofFilm(asked).length, [...ofPlayer(asked), ...ofFilm(asked)]);
        const rest = await box.boundingBox();
        if (shots) await page.screenshot({ path: join(shots, `film-${address.split("/").at(-1)}-${width}-${theme}-rest.png`) });
        // Reaching for it fetches the player's code, and nothing of the film.
        await page.locator("[data-film-start]").first().hover();
        await page.waitForTimeout(1500);
        check(`${tag}: reaching for it fetches only the player's code`, ofPlayer(asked).some((r) => /library-film-[\w-]+\.js$/.test(r)) && !ofFilm(asked).length, [...ofPlayer(asked), ...ofFilm(asked)]);
        await page.locator("[data-film-start]").first().click();
        await page.waitForSelector('[data-film-state="playing"]', { timeout: 30_000 }).catch(() => {});
        check(`${tag}: play starts the film`, (await page.locator('[data-film-state="playing"]').count()) === 1);
        const t0 = await page.evaluate(() => (document.querySelector(".library-player audio") as HTMLAudioElement | null)?.currentTime ?? -1);
        await page.waitForTimeout(1500);
        const playing = await page.evaluate(() => {
          const audio = document.querySelector(".library-player audio") as HTMLAudioElement | null;
          const live = document.querySelector(".library-player .live")?.getBoundingClientRect();
          return {
            time: audio?.currentTime ?? -1,
            paused: audio?.paused ?? true,
            layout: document.querySelector(".library-player #film")?.getAttribute("data-layout"),
            live: live && { x: live.x + scrollX, y: live.y + scrollY, width: live.width, height: live.height },
            cls: (window as unknown as { __cls: number }).__cls,
            overflow: document.documentElement.scrollWidth - innerWidth,
          };
        });
        check(`${tag}: the narration runs`, !playing.paused && playing.time > t0 + 0.5, { t0, ...playing });
        const after = await box.boundingBox();
        check(`${tag}: the playing film fills the placeholder's box`,
          !!rest && !!after && !!playing.live &&
          Math.abs(rest.y - after.y) < 1 && Math.abs(rest.height - after.height) < 1 && Math.abs(rest.width - after.width) < 1 &&
          Math.abs(playing.live.width - (after.width - 2)) < 2 && Math.abs(playing.live.height - (after.height - 2)) < 2,
          { rest, after, live: playing.live });
        check(`${tag}: the ${width < 600 ? "tall" : "wide"} edition`, playing.layout === (width < 600 ? "tall" : "wide"), playing.layout);
        check(`${tag}: no shift, no overflow`, playing.cls === 0 && playing.overflow <= 0, playing);
        check(`${tag}: the film's data and narration from its published files`, ofFilm(asked).length >= 2, ofFilm(asked));
        if (shots) await page.screenshot({ path: join(shots, `film-${address.split("/").at(-1)}-${width}-${theme}-playing.png`) });
        // Space pauses it: the player has the keys.
        await page.keyboard.press("Space");
        await page.waitForTimeout(400);
        check(`${tag}: Space pauses`, await page.evaluate(() => (document.querySelector(".library-player audio") as HTMLAudioElement).paused));
        if (shots) await page.screenshot({ path: join(shots, `film-${address.split("/").at(-1)}-${width}-${theme}-paused.png`) });
        await page.waitForTimeout(2500);
        const recorded = events().filter((e) => e.event === "library_video");
        check(`${tag}: library_video play recorded`, recorded.length === 1 && JSON.stringify(recorded[0]!.props) === JSON.stringify({ film, place: address.startsWith("/films/") ? "film" : "skill", step: "play" }), recorded);
        // Left for another page: how much was watched, and where it stopped.
        const stoppedAt = await page.evaluate(() => (document.querySelector(".library-player audio") as HTMLAudioElement).currentTime);
        await page.goto("about:blank");
        await new Promise((resolve) => setTimeout(resolve, 500));
        const left = events().filter((e) => e.event === "library_video").slice(1).map((e) => e.props as { step: string; seconds: number; at: number });
        check(`${tag}: the time watched recorded as the page is left`, left.length === 1 && left[0]!.step === "watched" && left[0]!.at === Math.floor(stoppedAt) && left[0]!.seconds >= 1 && left[0]!.seconds <= Math.ceil(stoppedAt), { left, stoppedAt });
        check(`${tag}: no script errors`, !errors.length, errors);
        await done(context);
      }

  // ---- A film by keyboard ------------------------------------------------------
  {
    const context = await open(browser, { viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    await load(page, "/films/count-objects");
    let reached = false;
    for (let i = 0; i < 40 && !reached; i++) {
      await page.keyboard.press("Tab");
      reached = await page.evaluate(() => document.activeElement?.hasAttribute("data-film-start") ?? false);
    }
    check("keyboard: Tab reaches the film's play button", reached);
    const ring = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
    check("keyboard: the play button shows its focus", ring !== "none", ring);
    await page.keyboard.press("Enter");
    await page.waitForSelector('[data-film-state="playing"]', { timeout: 30_000 }).catch(() => {});
    await page.waitForTimeout(800);
    const audio = () => page.evaluate(() => (document.querySelector(".library-player audio") as HTMLAudioElement | null)?.paused ?? true);
    check("keyboard: Enter starts the film", !(await audio()));
    await page.keyboard.press("Space");
    await page.waitForTimeout(300);
    check("keyboard: Space pauses it", await audio());
    await page.keyboard.press("Space");
    await page.waitForTimeout(300);
    check("keyboard: Space plays it again", !(await audio()));
    await done(context);
  }

  // ---- A kept speed, and full screen -----------------------------------------
  // A speed chosen on an earlier visit is the speed each film plays, the
  // first and the next; full screen is an icon whose name follows the state.
  {
    const context = await open(browser, { viewport: { width: 1280, height: 900 }, storage: { local: { "live-speed": "1.5" } } });
    const page = await context.newPage();
    for (const film of films) {
      await load(page, `/films/${film}`);
      await page.locator("[data-film-start]").first().click();
      await page.waitForSelector('[data-film-state="playing"]', { timeout: 30_000 }).catch(() => {});
      const speed = await page.evaluate(() => ({
        shown: document.querySelector(".library-player .live-speed")?.textContent,
        rate: (document.querySelector(".library-player audio") as HTMLAudioElement | null)?.playbackRate,
      }));
      check(`speed ${film}: plays at the 1.5× it shows`, speed.shown === "1.5×" && speed.rate === 1.5, speed);
    }
    const button = page.locator(".library-player .live-fullscreen");
    const named = (name: string) =>
      page.getByRole("button", { name, exact: true }).waitFor({ timeout: 5_000 }).then(() => true, () => false);
    const size = await button.boundingBox();
    check("full screen: an icon at least 44 px", !!size && size.width >= 44 && size.height >= 44 && !(await button.textContent()), size);
    await button.click();
    check("full screen: named to exit once in it", await named("Exit full screen"));
    await page.evaluate(() => document.exitFullscreen());
    check("full screen: named to enter once the browser left it", await named("Full screen"));
    await done(context);
  }

  const skill = skills[0]!;
  const path = `/pathways/${skill}`;

  // ---- The header at every width ---------------------------------------------
  // One row from 320 px to 1440, every 10 px, for a reader ("Sign in") and a
  // signed-in browser ("Open AMP", the longer word): every part on one line,
  // none broken in two, cut or over another, and nothing past the edge. The
  // four widths above can't see a row that breaks between them (it did, from
  // 480 to 640).
  for (const [who, storage] of [
    ["reader", undefined],
    ["signed in", { local: { "amp.signed-in": "1" } }],
  ] as const) {
    const context = await open(browser, storage ? { storage } : {});
    const page = await context.newPage();
    await load(page, path);
    const wrong: string[] = [];
    for (let width = 320; width <= 1440; width += 10) {
      await page.setViewportSize({ width, height: 800 });
      const found = await page.evaluate(() => {
        const header = document.querySelector(".library-header")!;
        const brand = header.querySelector<HTMLElement>(".library-brand")!;
        const nav = header.querySelector("nav")!;
        const parts = [brand, ...header.querySelectorAll<HTMLElement>("nav a")].filter(
          (part) => part.getClientRects().length > 0,
        );
        const boxes = parts.map((part) => part.getBoundingClientRect());
        const middles = boxes.map((box) => box.top + box.height / 2);
        const said: string[] = [];
        if (header.getBoundingClientRect().height > 66) said.push("two rows");
        if (Math.max(...middles) - Math.min(...middles) > 2) said.push("a part off the row");
        if (boxes.some((box) => box.height > 48)) said.push("a part on two lines");
        if (brand.scrollWidth > brand.clientWidth + 1) said.push("the mark is cut");
        if (brand.getBoundingClientRect().right > nav.getBoundingClientRect().left) said.push("the mark meets the links");
        if (document.documentElement.scrollWidth > document.documentElement.clientWidth) said.push("the page scrolls sideways");
        return said;
      });
      if (found.length) wrong.push(`${width}: ${found.join(", ")}`);
    }
    check(`${who}: the header is one row at every width from 320 to 1440`, !wrong.length, wrong.slice(0, 8));
    await context.close();
  }

  // ---- A reader's pitch -----------------------------------------------------
  {
    sent = [];
    const context = await open(browser);
    const page = await context.newPage();
    await load(page, path);
    check("reader: the pitch", (await html(page, "data-ask")) === "reader");
    check("reader: the header says Sign in", (await headerWay(page)) === "Search,Skill map,Sign in", await headerWay(page));
    check("reader: no visit request before a click", !sent.some((r) => r.path === "/api/v1/visit"));
    check("reader: Start with a free assessment", (await tryWords(page)).join() === "Start with a free assessment", await tryWords(page));
    check("reader: no Practice in AMP", !(await visible(page, ".library-member-practice")));
    await page.reload({ waitUntil: "load" });
    check("reader: a reload keeps the pitch", await visible(page, "[data-library-pitch]"));
    await load(page, "/pathways/exponent-laws");
    check("reader: the pitch on every page", await visible(page, "[data-library-pitch]"));
    check("reader: nothing to dismiss", (await page.getByRole("button", { name: "Not now" }).count()) === 0);
    const second = await shifted(page);
    check("reader: no shift on a second page", second.cls === 0, second);
    await page.waitForTimeout(2500);
    const seen = () => events().filter((e) => e.event === "library_pitch_view");
    check("reader: the pitch seen once a page view, as it scrolls in", seen().length === 1 && JSON.stringify(seen()[0]!.props) === JSON.stringify({ kind: "skill", skill: "exponent-laws" }), seen());
    await load(page, path);
    await page.waitForTimeout(2500);
    check("reader: not seen before it is on screen", seen().length === 1, seen());
    const pitch = page.locator("[data-library-pitch]");
    await pitch.locator("h2").scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(300);
    await pitch.locator("h2").scrollIntoViewIfNeeded();
    if (shots) await pitch.screenshot({ path: join(shots, "pitch-reader.png") });
    // Education funds and the guarantee: links out, each press recorded.
    await page.evaluate(() =>
      document
        .querySelectorAll("a[data-pitch-link]")
        .forEach((a) => a.addEventListener("click", (e) => e.preventDefault())),
    );
    await page.locator("a[data-pitch-link='funds']").click();
    await page.locator("a[data-pitch-link='refund']").click();
    await page.waitForTimeout(2500);
    check("reader: the pitch seen once on its own page view, however often it scrolls by", seen().length === 2, seen());
    const presses = events()
      .filter((e) => e.event === "library_pitch_click")
      .map((e) => JSON.stringify(e.props));
    check(
      "reader: education funds and the guarantee recorded",
      presses.join() ===
        [
          { kind: "skill", skill, target: "funds" },
          { kind: "skill", skill, target: "refund" },
        ]
          .map((p) => JSON.stringify(p))
          .join(),
      presses,
    );
    check("reader: the funds link is Corpora's page", (await page.locator("a[data-pitch-link='funds']").getAttribute("href")) === "https://corpora.inc/esa/");
    const names = events().map((e) => e.event);
    for (const name of ["landing_view", "library_view", "library_pitch_view", "library_pitch_click"])
      check(`reader: ${name} recorded`, names.includes(name), names);
    check("reader: no ask card events", !names.some((n) => n.startsWith("library_ask")), names);
    await done(context);
  }

  // ---- Try it free -----------------------------------------------------------
  for (const available of [true, false]) {
    sent = [];
    visitAvailable = available;
    const context = await open(browser);
    const page = await context.newPage();
    await load(page, path);
    await page.locator(".library-problem details[data-check='1'] summary").click();
    // The pitch's action is the one Try it free.
    check(`try (${available ? "on" : "off"}): one hand-off, the pitch's`, (await shownTries(page)) === 1 && (await visible(page, "a[data-try='pitch']")));
    await page.locator("a[data-try='pitch']").click();
    await page.waitForURL(available ? `${origin}/try-it` : `${origin}/sign-up`);
    const intent = await page.evaluate(() => sessionStorage.getItem("amp.sign-up-entry"));
    check(`try (${available ? "on" : "off"}): sign-up learns why`, intent === '{"entry":"pitch-try","free":true}', intent);
    await page.waitForTimeout(500);
    const recorded = events();
    const tried = recorded.find((e) => e.event === "try_click");
    check(`try (${available ? "on" : "off"}): try_click from the library`, JSON.stringify(tried?.props) === JSON.stringify({ place: "library", skill }), tried);
    const pressed = recorded.find((e) => e.event === "library_pitch_click");
    check(`try (${available ? "on" : "off"}): the pitch's press recorded`, JSON.stringify(pressed?.props) === JSON.stringify({ kind: "skill", skill, target: "try" }), pressed);
    check(`try: library_check recorded`, recorded.some((e) => e.event === "library_check" && JSON.stringify(e.props) === JSON.stringify({ skill, index: 1 })), recorded);
    if (!available)
      check("try (off): visit_unavailable recorded", recorded.some((e) => e.event === "visit_unavailable"), recorded);
    await done(context);
  }
  visitAvailable = true;

  // ---- What events carry -----------------------------------------------------
  {
    const bodies = sent.filter((r) => r.path === "/api/v1/events").map((r) => JSON.parse(r.body));
    const allowed = new Set(["visitorId", "context", "traffic", "events"]);
    check("events: only the envelope's fields", bodies.every((b) => Object.keys(b).every((k) => allowed.has(k))), bodies.map((b) => Object.keys(b)));
    const text = JSON.stringify(bodies);
    check("events: no address or query", !/https?:|\?|127\.0\.0\.1/.test(text), text.slice(0, 300));
  }

  // ---- A signed-in browser ---------------------------------------------------
  {
    sent = [];
    const context = await open(browser, { storage: { local: { "amp.signed-in": "1" } } });
    const page = await context.newPage();
    await load(page, path);
    check("signed in: no ask", (await html(page, "data-ask")) === "member");
    check("signed in: no pitch", !(await visible(page, "[data-library-pitch]")));
    check("signed in: Practice in AMP", (await tryWords(page)).join() === "Practice in AMP", await tryWords(page));
    check("signed in: no price", !/\$\d/.test(await page.locator("body").innerText()));
    const member = await shifted(page);
    check("signed in: no layout shift", member.cls === 0, member);
    check("signed in: the header says Open AMP, not Sign in", (await headerWay(page)) === "Search,Skill map,Open AMP", await headerWay(page));
    if (shots) {
      await page.locator(".library-member-practice").scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(shots, "signed-in-practice.png") });
    }
    await page.locator("a[data-try='page']").click();
    await page.waitForURL(`${origin}/try-it`);
    check("signed in: a plain link, no visit request", !sent.some((r) => r.path === "/api/v1/visit"));
    await done(context);
  }

  // ---- A student's device ----------------------------------------------------
  {
    sent = [];
    const context = await open(browser, { storage: { session: { "amp.student": "a-session" } } });
    const page = await context.newPage();
    await load(page, path);
    check("student: no ask", (await html(page, "data-ask")) === "off");
    check("student: no pitch and no hand-off", !(await visible(page, "[data-library-pitch]")) && (await shownTries(page)) === 0);
    check("student: no price", !/\$\d/.test(await page.locator("body").innerText()));
    const student = await shifted(page);
    check("student: no layout shift", student.cls === 0, student);
    await page.locator(".library-problem details[data-check='1'] summary").click();
    await page.waitForTimeout(2500);
    check("student: no events", !sent.some((r) => r.path === "/api/v1/events"), sent.map((r) => r.path));
    await done(context);
  }

  // ---- Global Privacy Control ------------------------------------------------
  {
    sent = [];
    const context = await open(browser, { gpc: true });
    const page = await context.newPage();
    await load(page, path);
    await page.waitForTimeout(2500);
    check("GPC: no events", !sent.some((r) => r.path === "/api/v1/events"));
    await done(context);
  }

  // ---- A held visit ----------------------------------------------------------
  for (const [answered, words] of [
    [3, "Pick up where you left off"],
    [VISIT_ANSWERS, "See your result"],
  ] as const) {
    const visit = {
      start: visitStarts[0],
      nonce: `n.${Math.floor(Date.now() / 1000).toString(36)}`,
      entries: Array.from({ length: answered }, () => ({ problem: "p", digest: "d", record: "r", mac: "m" })),
      open: null,
    };
    const context = await open(browser, { storage: { local: { "amp.visit.v1": JSON.stringify(visit) } } });
    const page = await context.newPage();
    await load(page, path);
    check(`visit ${answered}: ${words}`, (await tryWords(page)).join() === words, await tryWords(page));
    const motion = await shifted(page);
    check(`visit ${answered}: no shift`, motion.cls === 0, motion);
    await done(context);
  }

  // ---- JavaScript off --------------------------------------------------------
  {
    const context = await open(browser, { javaScriptEnabled: false });
    const page = await context.newPage();
    await load(page, path);
    check("no JS: the heading", (await page.locator("h1").textContent()) !== null);
    check("no JS: three problems", (await page.locator(".library-problem").count()) === 3);
    await page.locator(".library-problem details[data-check='1'] summary").click();
    check("no JS: Check opens", await page.locator(".library-problem details[data-check='1']").evaluate((d) => (d as HTMLDetailsElement).open));
    check("no JS: the pitch, its action a plain link", await visible(page, "[data-library-pitch] a[href='/try-it']"));
    check("no JS: no Practice in AMP, no map link", !(await visible(page, ".library-member-practice")) && !(await visible(page, "[data-map-link]")));
    check("no JS: Start with a free assessment", (await tryWords(page)).join() === "Start with a free assessment", await tryWords(page));
    check("no JS: the header says Sign in", (await headerWay(page)) === "Search,Skill map,Sign in", await headerWay(page));
    await capture(page, "no-javascript-390");
    // The map's document reads as its list of skills.
    await load(page, "/pathways");
    check("no JS: the map's words", await visible(page, ".pathways-static h1"));
    await done(context);
  }

  // ---- One address, one page --------------------------------------------------
  // `/pathways/<skill>` is the lesson on every load, reload and Back, signed
  // in or not, whatever this tab's history holds; "See it on the map" is the
  // map (`/pathways`) with the skill's sheet over it, and a reload there
  // keeps both. No frame of one is ever painted when the other is the
  // destination.
  {
    const context = await open(browser, {
      viewport: { width: 1280, height: 800 },
      storage: { local: { "amp.signed-in": "1" } },
    });
    await context.addInitScript(recordFrames);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    const settle = () => page.waitForTimeout(1200);
    const sheet = () =>
      page.evaluate(() => (history.state as { sheet?: string } | null)?.sheet ?? null);
    const onMap = async (label: string) => {
      await page.locator(`[data-skill-layer="${skill}"]`).waitFor({ timeout: 20_000 });
      await settle();
      check(`${label}: the map's address`, page.url() === `${origin}/pathways`, page.url());
      check(`${label}: the skill's sheet`, (await sheet()) === `skill:${skill}`, await sheet());
      const lesson = lessonInMap(await framesOf(page));
      check(`${label}: no frame of the lesson, nor of the map's words before it`, !lesson.length, lesson.slice(0, 8));
    };
    const onLesson = async (label: string) => {
      await page.locator(".library-page").waitFor();
      await settle();
      check(`${label}: the lesson's address`, page.url() === `${origin}${path}`, page.url());
      const flashes = lessonFlashes(await framesOf(page));
      check(`${label}: every frame is the settled lesson`, !flashes.length, flashes.slice(0, 8));
      const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
      check(`${label}: no layout shift`, cls === 0, cls);
    };

    await load(page, path);
    await onLesson("lesson");
    // At 1280 px the row has Films too (from 600 px).
    check("lesson: Open AMP from the first frame", (await framesOf(page)).filter((f) => f.way).every((f) => f.way === "Search,Films,Skill map,Open AMP"), [...new Set((await framesOf(page)).map((f) => f.way))]);
    const map = page.locator("a[data-map-link]");
    check("lesson: See it on the map is a link to the map", (await map.getAttribute("href")) === "/pathways");
    await map.click();
    await onMap("See it on the map");
    if (shots) await page.screenshot({ path: join(shots, "map-from-lesson-1280.png") });
    await page.reload({ waitUntil: "load" });
    await onMap("map, reloaded");
    // Back is the lesson, and a reload of it in a tab whose entry the app's
    // router made (its key and a skill's sheet) is still the lesson.
    await page.goBack({ waitUntil: "load" });
    await page.locator(".library-page").waitFor();
    check("Back: the lesson", page.url() === `${origin}${path}`, page.url());
    await page.evaluate(() =>
      history.replaceState(
        { __TSR_key: "k", __TSR_index: 3, key: "k", sheet: "skill:fraction-addition" },
        "",
      ),
    );
    await page.reload({ waitUntil: "load" });
    await onLesson("lesson, reloaded in an app's entry");
    await page.goForward({ waitUntil: "load" });
    await onMap("Forward: the map");
    // A watch page is its page too, whatever the entry holds.
    await page.goto(`${origin}/films/${films[0]}`, { waitUntil: "load" });
    await page.evaluate(() => history.replaceState({ __TSR_key: "k", key: "k" }, ""));
    await page.reload({ waitUntil: "load" });
    await page.locator(".library-page").waitFor();
    await settle();
    const film = (await framesOf(page)).filter((f) => f.body);
    check("watch page, reloaded in an app's entry: never the app", film.length > 0 && film.every((f) => f.library && !f.app));
    check("one address, one page: no script errors", !errors.length, errors);
    await done(context);
  }

  // ---- Addresses -------------------------------------------------------------
  {
    const context = await open(browser);
    const page = await context.newPage();
    const legacy = await page.goto(`${origin}/pathways?skill=${skill}`);
    check("legacy ?skill= serves the skill's page", legacy?.status() === 200 && (await page.locator("main[data-library-skill]").getAttribute("data-library-skill")) === skill);
    const missing = await page.goto(`${origin}/pathways/not-a-skill`);
    check("an unknown skill is a 404", missing?.status() === 404, missing?.status());
    await done(context);
  }

  // ---- On this page: a list, laid out evenly -------------------------------------
  // One link a row on a phone; wider, a wrapping row on one baseline. Either
  // way the rows are an even step apart, each link a 44 px target.
  for (const address of [path, "/pathways/rational-exponents", "/pathways/linear-systems"])
    for (const width of [320, 390, 768, 1280]) {
      const context = await open(browser, { viewport: { width, height: 900 } });
      const page = await context.newPage();
      await load(page, address);
      const links = await page.locator(".library-toc a").evaluateAll((all) =>
        all.map((a) => {
          const box = a.getBoundingClientRect();
          // The first line of the label's own words: its bottom is the
          // baseline's, the type being the same.
          const walker = document.createTreeWalker(a, NodeFilter.SHOW_TEXT, {
            acceptNode: (node) =>
              node.parentElement?.closest(".katex") || !node.textContent?.trim()
                ? NodeFilter.FILTER_REJECT
                : NodeFilter.FILTER_ACCEPT,
          });
          const text = walker.nextNode();
          const range = document.createRange();
          if (text) range.selectNodeContents(text);
          const line = text ? range.getClientRects()[0] : null;
          // The label's words, first line to last: the space between rows
          // a reader sees.
          const words = document.createRange();
          words.selectNodeContents(a);
          const lines = [...words.getClientRects()].filter((r) => r.height > 0);
          return {
            first: Math.min(...lines.map((r) => r.top)),
            last: Math.max(...lines.map((r) => r.bottom)),
            label: a.textContent!.trim().slice(0, 30),
            left: Math.round(box.left),
            top: Math.round(box.top),
            bottom: Math.round(box.bottom),
            height: box.height,
            base: line ? line.bottom : null,
          };
        }),
      );
      const tag = `${address} ${width}: On this page`;
      check(`${tag} links are 44 px`, links.every((link) => link.height >= 44), links);
      // Rows: links whose boxes overlap in height share one.
      const rows: (typeof links)[] = [];
      for (const link of links) {
        const row = rows.at(-1);
        if (row && link.top < Math.max(...row.map((l) => l.bottom)) - 1 && link.left > row.at(-1)!.left) row.push(link);
        else rows.push([link]);
      }
      if (width < 600)
        check(`${tag} one link a row, flush left`, rows.every((row) => row.length === 1) && new Set(links.map((l) => l.left)).size === 1, links);
      else
        check(
          `${tag} each row on one baseline`,
          rows.every((row) => {
            const bases = row.map((l) => l.base).filter((b): b is number => b !== null);
            return Math.max(...bases) - Math.min(...bases) <= 1;
          }),
          rows,
        );
      const gaps = rows.slice(1).map((row, i) => Math.round(Math.min(...row.map((l) => l.first)) - Math.max(...rows[i]!.map((l) => l.last))));
      check(`${tag} rows an even step apart`, gaps.every((gap) => Math.abs(gap - (gaps[0] ?? 0)) <= 1), { gaps, rows: rows.map((row) => row.map((l) => l.label)) });
      await done(context);
    }

  // ---- On this page, and find in page ------------------------------------------
  for (const width of [390, 1280]) {
    const context = await open(browser, { viewport: { width, height: width < 600 ? 800 : 900 } });
    const page = await context.newPage();
    await load(page, path);
    const links = await page.locator(".library-toc a").evaluateAll((all) => all.map((a) => a.getAttribute("href")!));
    for (const href of links) {
      await page.evaluate(() => scrollTo(0, 0));
      await page.locator(`.library-toc a[href="${href}"]`).click();
      await page.waitForTimeout(600);
      const first = await page.evaluate((id) => document.getElementById(id)!.getBoundingClientRect().top, href.slice(1));
      await page.waitForTimeout(900);
      const settled = await page.evaluate((id) => document.getElementById(id)!.getBoundingClientRect().top, href.slice(1));
      check(`${width} On this page ${href}: lands at the top and stays`, first >= -1 && first <= 64 && Math.abs(settled - first) <= 1, { first, settled });
    }
    // Find in page reaches the last part of a long page.
    await page.evaluate(() => scrollTo(0, 0));
    const phrase = await page.evaluate(() => {
      const last = [...document.querySelectorAll(".library-neighbors a")].at(-1);
      return last?.textContent ?? "";
    });
    const found = await page.evaluate((phrase) => {
      (window as unknown as { find(text: string): boolean }).find(phrase);
      const range = getSelection()?.rangeCount ? getSelection()!.getRangeAt(0) : null;
      const box = range?.getBoundingClientRect();
      return box ? { top: box.top, height: innerHeight } : null;
    }, phrase);
    check(`${width} find in page reaches "${phrase}"`, !!found && found.top >= 0 && found.top < found.height, found);
    await done(context);
  }

  // ---- Figures in the dark ----------------------------------------------------
  // Every figure kind, in both themes. What fails only in the dark is a
  // color that suits one theme (a black label, a print ink): a fault. What
  // fails the same in both is the drawing's own design, listed, not failed.
  {
    const kinds = new Map<string, string[]>();
    for (const slug of readdirSync(join(dist, "pathways"))) {
      const file = join(dist, "pathways", slug, "index.html");
      if (existsSync(file)) kinds.set(`/pathways/${slug}`, figureKinds(readFileSync(file, "utf8")));
    }
    const cover = coveringPages(kinds);
    const found: Record<"light" | "dark", string[]> = { light: [], dark: [] };
    for (const theme of themes) {
      const context = await open(browser, { viewport: { width: 1280, height: 900 }, colorScheme: theme });
      const page = await context.newPage();
      for (const address of cover.pages) {
        await load(page, address);
        // Figures inside closed panels too.
        await page.evaluate(() => {
          for (const panel of document.querySelectorAll("details")) panel.open = true;
        });
        for (const fault of await page.evaluate(figureContrast, FIGURES))
          // Its place, not its colors, which differ by theme.
          found[theme].push(`${address} ${fault.figure} ${fault.part}${fault.text ? ` "${fault.text}"` : ""} (${theme}: ${fault.color} on ${fault.on}, ${fault.ratio} < ${fault.need})`);
      }
      await done(context);
    }
    const place = (fault: string) => fault.slice(0, fault.lastIndexOf(" ("));
    const both = new Set(found.light.map(place));
    const darkOnly = found.dark.filter((fault) => !both.has(place(fault)));
    const design = [...new Set(found.dark.filter((fault) => both.has(place(fault))).map(place))];
    console.log(`Figures: ${cover.kinds} kinds on ${cover.pages.length} pages, light and dark.`);
    if (design.length)
      console.log(`  the same in both themes (the drawing's design), ${design.length}:\n  ${design.slice(0, 12).join("\n  ")}`);
    check(`figures (${cover.kinds} kinds): nothing loses contrast in the dark`, !darkOnly.length, darkOnly.slice(0, 20));
  }

  const elsewhere = [...new Set(foreign)].filter(
    (request) =>
      !request.includes(CDN) ||
      // A still is `poster.<type>`, or `posters/<its hash>.<type>`.
      !(/^image .*\/poster(?:s\/[\w-]+)?\.\w+$/.test(request) ||
        /^fetch .*\/data\.json$/.test(request) ||
        /^media .*\/audio\.m4a$/.test(request)),
  );
  check("nothing from another origin but a film's still, data and narration", !elsewhere.length, elsewhere);
} finally {
  await browser.close();
  await server.close();
}

console.log(`${passed} checks passed.`);
if (failures.length) {
  console.error(`${failures.length} failed:\n${failures.join("\n")}`);
  process.exit(1);
}
console.log("Library UI verified.");
