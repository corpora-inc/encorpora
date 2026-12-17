/**
 * The open library's search (web/library-search.ts, library/find.tsx) in a
 * real browser, from the production build as nginx serves it
 * (lib/dist-server.ts).
 *
 * At 320, 390, 768 and 1280, light and dark:
 * - a lesson page loads nothing of search; the header's Search opens the
 *   search over the page, its field focused;
 * - typing, letter by letter: the field and the panel never move or change
 *   size, nothing spills sideways, every result is at least 44 px tall;
 * - while the index loads, the wait shows in the same place; a failed load
 *   says so and Try again recovers;
 * - the keyboard: `/` opens, arrows move a visible selection, Enter opens
 *   the selected page, Escape closes;
 * - the search screen (`/find/<words>`): results from the address, kept on
 *   a reload, the address following the words, Back and Forward between
 *   searches and pages; no match leads to the map and the starters;
 * - no accessibility violations (WCAG 2.1 AA), open and with results;
 * - the films (`/films`): every film's card, nothing loaded of search and
 *   no picture below the screen until wanted; layout shift 0; a search
 *   shows the same cards at `/films/find/<words>`, kept on a reload; a
 *   phrase said in a film finds it; clearing it brings every film back;
 * - films found show their pictures, in a box that is there before them;
 * - events: a search's count of words and results and a pick's rank and
 *   page, never the words searched;
 * - JavaScript off: the header's Search is a link to `/find`, which leads
 *   to the map.
 *
 * The API is synthetic; nothing leaves the machine.
 *
 *     npm run build && npx tsx scripts/verify-library-search-ui.ts
 *       [--port 4822] [--dist dist] [--widths 320,390,768,1280]
 *       [--shots <dir>]
 */
import AxeBuilder from "@axe-core/playwright";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium as rawChromium, type Browser, type Page } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { distServer } from "./lib/dist-server";

const argument = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const dist = argument("dist") ?? "dist";
const port = Number(argument("port") ?? 4822);
const widths = (argument("widths") ?? "320,390,768,1280").split(",").map(Number);
const shots = argument("shots");
const themes = ["light", "dark"] as const;
const LESSON = "/pathways/fraction-addition";
const chromium = secureChromium(rawChromium);

const failures: string[] = [];
function check(label: string, ok: boolean, detail: unknown = "") {
  if (ok) console.log(`ok ${label}`);
  else failures.push(`${label}: ${JSON.stringify(detail)}`);
}

type Sent = { path: string; body: string };
let sent: Sent[] = [];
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
    if (path === "/api/v1/auth-config")
      return json(200, { mode: "accounts", passwords: true, providers: [] });
    if (path === "/api/auth/get-session") return json(200, null);
    response.writeHead(204).end();
  },
});
await server.listen();
const origin = server.origin;

const events = () =>
  sent
    .filter((request) => request.path === "/api/v1/events")
    .flatMap(
      (request) =>
        (JSON.parse(request.body) as { events: { event: string; props: Record<string, unknown> }[] })
          .events,
    );

async function context(
  browser: Browser,
  width: number,
  theme: "light" | "dark",
  options: { javaScriptEnabled?: boolean } = {},
) {
  const made = await browser.newContext({
    viewport: { width, height: width < 600 ? 800 : 900 },
    colorScheme: theme,
    ...options,
  });
  await made.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  );
  // tsx names functions with `__name`; pages don't have it.
  await made.addInitScript("globalThis.__name ??= (f) => f;");
  return made;
}

async function shot(page: Page, name: string) {
  if (!shots) return;
  await mkdir(shots, { recursive: true });
  await page.screenshot({ path: join(shots, `${name}.png`) });
}

/** The finder's frame: what must hold still while words are typed. */
async function frame(page: Page, finder: string) {
  return page.evaluate((finder) => {
    const root = document.querySelector<HTMLElement>(finder)!;
    const box = (element: Element | null) => {
      if (!element) return null;
      const { x, y, width, height } = element.getBoundingClientRect();
      return [x, y, width, height].map((n) => Math.round(n)).join(",");
    };
    const body = root.querySelector(".library-find-body");
    const options = [...root.querySelectorAll<HTMLElement>('[role="option"]')];
    return {
      state: root.getAttribute("data-find-state"),
      field: box(root.querySelector(".library-find-field")),
      // The panel's own box; the page's body grows with its results.
      panel: box(root.closest("dialog") ?? null),
      bodyTop: Math.round(body?.getBoundingClientRect().top ?? 0),
      spill:
        document.documentElement.scrollWidth - innerWidth +
        Math.max(0, (body?.scrollWidth ?? 0) - (body?.clientWidth ?? 0)),
      short: options.filter((o) => o.getBoundingClientRect().height < 44).length,
      results: options.length,
    };
  }, finder);
}

/** Types the words a letter at a time, checking the frame after each. */
async function typeSteady(page: Page, finder: string, words: string, tag: string) {
  const before = await frame(page, finder);
  const moved: string[] = [];
  for (const letter of words) {
    await page.keyboard.type(letter);
    await page.waitForTimeout(40);
    const now = await frame(page, finder);
    if (now.field !== before.field) moved.push(`field ${before.field} → ${now.field} at "${letter}"`);
    if (now.panel !== before.panel) moved.push(`panel ${before.panel} → ${now.panel} at "${letter}"`);
    if (now.bodyTop !== before.bodyTop) moved.push(`results top ${before.bodyTop} → ${now.bodyTop}`);
    if (now.spill > 0) moved.push(`spills ${now.spill} px`);
    if (now.short) moved.push(`${now.short} results under 44 px`);
  }
  check(`${tag} typing moves nothing, spills nothing`, !moved.length, moved.slice(0, 4));
  return frame(page, finder);
}

async function accessible(page: Page, tag: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  check(
    `${tag} accessible`,
    !violations.length,
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`),
  );
}

const DIALOG = ".library-find-dialog [data-finder]";
const PAGE = ".library-main [data-finder]";
const searchFiles = (urls: string[]) => urls.filter((url) => /library-search-/.test(url));

const browser = await chromium.launch();
try {
  for (const theme of themes)
    for (const width of widths) {
      const tag = `${width} ${theme}`;
      const made = await context(browser, width, theme);
      const page = await made.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      const fetched: string[] = [];
      page.on("request", (request) => fetched.push(request.url()));

      // ---- The search over a page -----------------------------------------
      await page.goto(`${origin}${LESSON}`, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      check(`${tag} a page loads nothing of search`, !searchFiles(fetched).length, searchFiles(fetched));
      const header = await page.locator(".library-header").evaluate((el) => el.getBoundingClientRect().height);
      const link = page.locator("a[data-find-link]");
      const target = await link.evaluate((el) => {
        const { width, height } = el.getBoundingClientRect();
        return { width, height };
      });
      check(`${tag} the header's Search is a 44 px target in one row`, target.height >= 44 && target.width >= 44 && header < 80, { target, header });
      // A slow index: the wait shows where the results will be.
      let release = () => {};
      const held = new Promise<void>((done) => (release = done));
      await page.route("**/library-search-index-*.json", async (route) => {
        await held;
        await route.continue();
      });
      await link.click();
      await page.waitForSelector(".library-find-dialog[open]");
      check(`${tag} Search focuses the field`, await page.evaluate(() => document.activeElement?.matches(".library-find-dialog input") ?? false));
      const empty = await frame(page, DIALOG);
      await page.keyboard.type("sl");
      await page.waitForTimeout(500);
      const waiting = await frame(page, DIALOG);
      check(`${tag} Search fetches the script and the index`, searchFiles(fetched).length === 2, searchFiles(fetched));
      check(`${tag} the wait shows while the index loads`, waiting.state === "wait", waiting.state);
      check(`${tag} the wait moves nothing`, waiting.field === empty.field && waiting.panel === empty.panel, { empty, waiting });
      if (width === 390) await shot(page, `${width}-${theme}-loading`);
      release();
      await page.waitForFunction((f) => document.querySelector(f)?.getAttribute("data-find-state") === "results", DIALOG);
      await page.locator(`${DIALOG} input`).fill("");
      const typed = await typeSteady(page, DIALOG, "dividing fractions", tag);
      check(`${tag} results as typed`, typed.state === "results" && typed.results > 3, typed);
      const first = await page.locator(`${DIALOG} [role="option"]`).first().getAttribute("href");
      check(`${tag} dividing fractions leads with its lesson`, first === "/pathways/fraction-division", first);
      if (width === 390 || width === 1280) await accessible(page, `${tag} the open search`);
      await shot(page, `${width}-${theme}-typing`);

      // The keyboard: a visible selection, then Enter opens it.
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      const selected = await page.evaluate((f) => {
        const input = document.querySelector<HTMLInputElement>(`${f} input`)!;
        const option = document.getElementById(input.getAttribute("aria-activedescendant") ?? "");
        const style = option && getComputedStyle(option);
        return {
          rank: option?.getAttribute("data-rank"),
          href: option?.getAttribute("href"),
          ring: !!style && (style.outlineStyle !== "none" || style.boxShadow !== "none"),
          focus: document.activeElement === input,
        };
      }, DIALOG);
      check(`${tag} arrows select a result, visibly, the field keeping focus`, selected.rank === "2" && selected.ring && selected.focus, selected);
      if (width === 1280) await shot(page, `${width}-${theme}-keyboard`);
      await Promise.all([page.waitForURL(`${origin}${selected.href}`), page.keyboard.press("Enter")]);
      check(`${tag} Enter opens the selected page`, new URL(page.url()).pathname === selected.href, page.url());

      // `/` opens it again, empty; Escape closes it.
      await page.waitForLoadState("load");
      await page.keyboard.press("/");
      await page.waitForSelector(".library-find-dialog[open]");
      const reopened = await frame(page, DIALOG);
      check(`${tag} / opens the search, empty, with its starters`, reopened.state === "empty", reopened.state);
      await page.keyboard.press("Escape");
      check(`${tag} Escape closes it`, !(await page.locator(".library-find-dialog[open]").count()));
      check(`${tag} no script errors`, !errors.length, errors);
      await made.close();
    }

  // ---- The search screen ------------------------------------------------------
  for (const theme of themes)
    for (const width of widths) {
      const tag = `/find ${width} ${theme}`;
      const made = await context(browser, width, theme);
      const page = await made.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      await page.goto(`${origin}/find/6ns1`, { waitUntil: "load" });
      await page.waitForFunction((f) => document.querySelector(f)?.getAttribute("data-find-state") === "results", PAGE);
      const code = await page.evaluate((f) => ({
        value: document.querySelector<HTMLInputElement>(`${f} input`)!.value,
        first: document.querySelector(`${f} [role="option"]`)?.getAttribute("href"),
        mark: document.querySelector(`${f} [role="option"] mark`)?.textContent,
        title: document.title,
        robots: document.querySelector('meta[name="robots"]')?.getAttribute("content"),
      }), PAGE);
      check(`${tag} the address is the search`, code.value === "6ns1" && code.first === "/pathways/fraction-division" && code.mark === "6.NS.A.1" && code.title.startsWith("6ns1"), code);
      check(`${tag} kept out of search engines`, code.robots === "noindex, follow", code.robots);
      await shot(page, `${width}-${theme}-find-code`);
      await page.locator(`${PAGE} input`).fill("");
      const typed = await typeSteady(page, PAGE, "keep change flip", tag);
      check(`${tag} results as typed`, typed.state === "results", typed.state);
      await page.waitForURL(`${origin}/find/keep-change-flip`);
      await page.reload({ waitUntil: "load" });
      await page.waitForFunction((f) => document.querySelector(f)?.getAttribute("data-find-state") === "results", PAGE);
      const kept = await page.evaluate((f) => document.querySelector<HTMLInputElement>(`${f} input`)!.value, PAGE);
      check(`${tag} a reload keeps the search`, kept === "keep change flip", kept);
      if (width === 390 || width === 1280) await accessible(page, `${tag} results`);
      // A result, then Back to the search, then Forward to the result.
      const result = await page.locator(`${PAGE} [role="option"]`).first().getAttribute("href");
      await Promise.all([page.waitForURL(`${origin}${result}`), page.locator(`${PAGE} [role="option"]`).first().click()]);
      await page.goBack({ waitUntil: "load" });
      await page.waitForFunction((f) => document.querySelector(f)?.getAttribute("data-find-state") === "results", PAGE);
      const back = await page.evaluate((f) => ({ path: location.pathname, value: document.querySelector<HTMLInputElement>(`${f} input`)!.value }), PAGE);
      check(`${tag} Back returns to the search`, back.path === "/find/keep-change-flip" && back.value === "keep change flip", back);
      await page.goForward({ waitUntil: "load" });
      check(`${tag} Forward returns to the page`, new URL(page.url()).pathname === result, page.url());

      // No match: the map and the starters, in the results' place.
      await page.goto(`${origin}/find/zzqx`, { waitUntil: "load" });
      await page.waitForFunction((f) => document.querySelector(f)?.getAttribute("data-find-state") === "none", PAGE);
      const none = await page.evaluate((f) => {
        const root = document.querySelector(f)!;
        const visible = (s: string) => {
          const el = root.querySelector<HTMLElement>(s);
          return !!el && el.getClientRects().length > 0;
        };
        return {
          map: visible('.library-find-none a[href="/pathways"]'),
          starters: root.querySelectorAll("[data-find-starter]").length,
          startersShown: visible("[data-find-starter]"),
          spill: document.documentElement.scrollWidth - innerWidth,
        };
      }, PAGE);
      check(`${tag} no match leads to the map and the starters`, none.map && none.starters === 6 && none.startersShown && none.spill <= 0, none);
      await shot(page, `${width}-${theme}-none`);
      check(`${tag} no script errors`, !errors.length, errors);
      await made.close();
    }

  // ---- Every film, and a search of them -------------------------------------------
  const FILMS = '[data-finder="films"]';
  const stateIs = (page: Page, finder: string, state: string) =>
    page.waitForFunction(
      ([f, s]) => document.querySelector(f!)?.getAttribute("data-find-state") === s,
      [finder, state],
    );
  // The films' pictures come from their own address, which never leaves
  // here: a stand-in of their size.
  const still = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#e7efe6"/><circle cx="320" cy="180" r="90" fill="#1f6f63"/></svg>',
  );
  for (const theme of themes)
    for (const width of widths) {
      const tag = `/films ${width} ${theme}`;
      const made = await context(browser, width, theme);
      const pictures: string[] = [];
      await made.route("**/posters/*.webp", (route) => {
        pictures.push(route.request().url());
        return route.fulfill({ contentType: "image/svg+xml", body: still });
      });
      const page = await made.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(String(error)));
      const fetched: string[] = [];
      page.on("request", (request) => fetched.push(request.url()));
      await page.addInitScript(() => {
        const shifts: number[] = ((globalThis as never as { shifts: number[] }).shifts = []);
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries() as (PerformanceEntry & { value: number })[])
            shifts.push(entry.value);
        }).observe({ type: "layout-shift", buffered: true });
      });
      await page.goto(`${origin}/films`, { waitUntil: "load" });
      await page.waitForTimeout(400);
      const landing = await page.evaluate((f) => {
        const cards = [...document.querySelectorAll<HTMLElement>(`${f} .library-films-all [data-film-card]`)];
        const links = [...document.querySelectorAll<HTMLElement>(`${f} .library-grades a`)];
        const bar = document.querySelector(".library-header .library-bar")!.getBoundingClientRect();
        const main = document.querySelector(".library-page")!.getBoundingClientRect();
        return {
          cards: cards.length,
          once: new Set(cards.map((card) => card.getAttribute("href"))).size,
          boxes: cards.every((card) => {
            const box = card.querySelector(".library-film-poster")!.getBoundingClientRect();
            return Math.abs(box.width / box.height - 16 / 9) < 0.05;
          }),
          short: links.filter((a) => a.getBoundingClientRect().height < 44 || a.getBoundingClientRect().width < 44).length,
          aligned: Math.round(bar.left) === Math.round(main.left),
          spill: document.documentElement.scrollWidth - innerWidth,
        };
      }, FILMS);
      check(`${tag} shows every film once, each with its picture's box`, landing.cards > 300 && landing.once === landing.cards && landing.boxes, landing);
      check(`${tag} its grades are 44 px targets, nothing spills`, !landing.short && landing.spill <= 0 && landing.aligned, landing);
      check(`${tag} loads nothing of search, and few pictures`, !searchFiles(fetched).length && pictures.length < 60, { search: searchFiles(fetched), pictures: pictures.length });
      await shot(page, `films-${width}-${theme}`);
      if (width === 390 || width === 1280) await accessible(page, tag);

      // The header's Search is this page's field: no search over the page.
      await page.locator("a[data-find-link]").click();
      check(`${tag} Search focuses the page's own field`, await page.evaluate((f) => document.activeElement?.matches(`${f} input`) ?? false, FILMS));
      const typed = await typeSteady(page, FILMS, "borrowing", tag);
      await stateIs(page, FILMS, "results");
      const found = await page.evaluate((f) => {
        const cards = [...document.querySelectorAll<HTMLElement>(`${f} [role="option"]`)];
        return {
          first: cards[0]?.getAttribute("href"),
          pictures: cards.every((card) => !!card.querySelector(".library-film-poster img")),
          every: !!document.querySelector<HTMLElement>(".library-films-all")!.getClientRects().length,
        };
      }, FILMS);
      check(`${tag} results are the films' cards, in their place`, typed.spill <= 0 && found.pictures && !found.every, found);
      check(`${tag} borrowing leads with regrouping`, found.first === "/films/subtract-with-regrouping", found.first);
      await shot(page, `films-${width}-${theme}-found`);
      if (width === 390 || width === 1280) await accessible(page, `${tag} results`);
      await page.waitForURL(`${origin}/films/find/borrowing`);
      await page.reload({ waitUntil: "load" });
      await stateIs(page, FILMS, "results");
      check(`${tag} a reload keeps the search`, (await page.locator(`${FILMS} input`).inputValue()) === "borrowing");

      // Words as a film says them.
      await page.locator(`${FILMS} input`).fill("the last number tells how many");
      await page.waitForFunction((f) => document.querySelector(`${f} [role="option"]`)?.getAttribute("href") === "/films/count-objects", FILMS, { timeout: 5000 }).catch(() => {});
      const said = await page.locator(`${FILMS} [role="option"]`).first().getAttribute("href");
      check(`${tag} a phrase said in a film finds it`, said === "/films/count-objects", said);

      // Cleared: every film again, at its own address.
      await page.locator(`${FILMS} [data-find-clear]`).click();
      await page.waitForURL(`${origin}/films`);
      check(`${tag} clearing brings every film back`, await page.locator(".library-films-all").isVisible());

      // A search from far down the page starts at its first result.
      await page.evaluate(() => {
        (document.activeElement as HTMLElement | null)?.blur();
        scrollTo(0, 6000);
      });
      await page.keyboard.press("/");
      await page.keyboard.type("slope");
      await stateIs(page, FILMS, "results");
      const top = await page.locator(`${FILMS} [role="option"]`).first().evaluate((el) => el.getBoundingClientRect().top);
      check(`${tag} a search from down the page shows its first result`, top >= 0 && top < 400, top);
      const result = await page.locator(`${FILMS} [role="option"]`).first().getAttribute("href");
      await page.waitForURL(`${origin}/films/find/slope`);
      await Promise.all([page.waitForURL(`${origin}${result}`), page.locator(`${FILMS} [role="option"]`).first().click()]);
      await page.goBack({ waitUntil: "load" });
      await stateIs(page, FILMS, "results");
      check(`${tag} Back returns to the search`, (await page.locator(`${FILMS} input`).inputValue()) === "slope");

      // Layout shift on a fresh visit, scrolled through: none.
      await page.goto(`${origin}/films`, { waitUntil: "load" });
      for (let i = 0; i < 6; i++) {
        await page.mouse.wheel(0, 900);
        await page.waitForTimeout(80);
      }
      const shifted = await page.evaluate(() => (globalThis as never as { shifts: number[] }).shifts.reduce((a, b) => a + b, 0));
      check(`${tag} nothing shifts`, shifted < 0.001, shifted);
      check(`${tag} no script errors`, !errors.length, errors);

      // The whole library's search shows a film's picture too.
      await page.goto(`${origin}/find/slope-films`, { waitUntil: "load" });
      await stateIs(page, PAGE, "results");
      const mixed = await page.evaluate((f) => {
        const films = [...document.querySelectorAll<HTMLElement>(`${f} [data-kind="film"]`)];
        return {
          films: films.length,
          pictures: films.filter((film) => {
            const box = film.querySelector(".library-film-poster")?.getBoundingClientRect();
            return box && Math.abs(box.width / box.height - 16 / 9) < 0.05;
          }).length,
          spill: document.documentElement.scrollWidth - innerWidth,
        };
      }, PAGE);
      check(`${tag} films found in the whole library show their pictures`, mixed.films > 0 && mixed.pictures === mixed.films && mixed.spill <= 0, mixed);
      await page.waitForTimeout(200);
      await shot(page, `find-${width}-${theme}-films`);
      await made.close();
    }

  // ---- A failed index, then Try again -----------------------------------------
  {
    const made = await context(browser, 390, "light");
    const page = await made.newPage();
    let fail = true;
    await page.route("**/library-search-index-*.json", (route) => (fail ? route.abort() : route.continue()));
    await page.goto(`${origin}/find`, { waitUntil: "load" });
    await page.waitForFunction((f) => document.querySelector(f)?.getAttribute("data-find-state") === "error", PAGE);
    check("a failed index says so", await page.locator(`${PAGE} .library-find-error`).isVisible());
    await shot(page, "390-light-error");
    fail = false;
    await page.locator(`${PAGE} [data-find-retry]`).click();
    await page.waitForFunction((f) => document.querySelector(f)?.getAttribute("data-find-state") === "empty", PAGE);
    await page.locator(`${PAGE} input`).fill("slope");
    await page.waitForFunction((f) => document.querySelector(f)?.getAttribute("data-find-state") === "results", PAGE);
    check("Try again recovers", true);
    await made.close();
  }

  // ---- Events: counts and picks, never words ------------------------------------
  {
    // What the last context sent as it closed arrives first.
    await new Promise((done) => setTimeout(done, 500));
    sent = [];
    const made = await context(browser, 1280, "light");
    const page = await made.newPage();
    await page.goto(`${origin}${LESSON}`, { waitUntil: "load" });
    await page.locator("a[data-find-link]").click();
    await page.waitForSelector(".library-find-dialog[open]");
    await page.keyboard.type("pythagorus");
    await page.waitForFunction((f) => document.querySelector(f)?.getAttribute("data-find-state") === "results", DIALOG);
    await page.keyboard.press("ArrowDown");
    await Promise.all([page.waitForURL(/\/pathways\/|\/films\//), page.keyboard.press("Enter")]);
    await page.waitForLoadState("load");
    await made.close();
    await new Promise((done) => setTimeout(done, 300));
    const recorded = events().filter((e) => e.event.startsWith("library_search"));
    const search = recorded.find((e) => e.event === "library_search")?.props;
    const pick = recorded.find((e) => e.event === "library_search_pick")?.props;
    check("a search is counted: place, results, words", search?.place === "dialog" && Number(search?.results) > 0 && search?.words === 1, search);
    check("a pick is counted: rank and page", pick?.place === "dialog" && pick?.rank === 1 && typeof (pick?.skill ?? pick?.film) === "string", pick);
    const bodies = sent.map((r) => r.body).join("\n");
    check("the words searched are never sent", !/pythagorus/i.test(bodies), recorded);
  }

  // ---- JavaScript off ---------------------------------------------------------
  {
    const made = await context(browser, 390, "light", { javaScriptEnabled: false });
    const page = await made.newPage();
    await page.goto(`${origin}${LESSON}`, { waitUntil: "load" });
    check("no script: Search is a link to the search screen", (await page.locator("a[data-find-link]").getAttribute("href")) === "/find");
    await page.goto(`${origin}/find/slope`, { waitUntil: "load" });
    const plain = await page.evaluate(() => ({
      field: !!document.querySelector<HTMLElement>(".library-main [data-finder]")?.getClientRects().length,
      note: document.querySelector<HTMLElement>(".library-find-nojs")?.innerText,
      map: !!document.querySelector('.library-find-nojs a[href="/pathways"]'),
    }));
    check("no script: the search screen leads to the map, no dead field", !plain.field && plain.map && !!plain.note, plain);
    await shot(page, "390-light-no-script");
    await page.goto(`${origin}/films`, { waitUntil: "load" });
    const films = await page.evaluate(() => ({
      field: !!document.querySelector<HTMLElement>(".library-find-field")?.getClientRects().length,
      cards: document.querySelector<HTMLElement>(".library-films-all")!.getClientRects().length,
    }));
    check("no script: every film, and no dead field", !films.field && !!films.cards, films);
    await made.close();
  }
} finally {
  await browser.close();
  await server.close();
}

if (failures.length) {
  console.error(`${failures.length} failed:\n${failures.join("\n")}`);
  process.exit(1);
}
console.log("Library search verified.");
