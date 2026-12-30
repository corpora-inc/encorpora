/**
 * The public arcade (docs/public-arcade.md) in a real browser, beside the
 * real app and API (app-shell-fixture.ts) on a test database, with a real
 * shelf of games. The arcade is switched on for this run only.
 *
 * - Every page at 320, 390, 768 and 1440 px, light and dark: nothing past
 *   the edge, no small target, no layout shift.
 * - Every game on the public shelf starts signed out, draws, and counts the
 *   day's free play; the avatar maker opens and keeps the avatar.
 * - The ladder: the bar has a line for the grown-up, as the schedule in use
 *   says (public-arcade/schedule.ts), and nothing moves or stops; one ask pauses play, only once a round has ended,
 *   with a way on; at the end of the free play a round that goes on is
 *   stopped, then the last ask with every way on; that day, the game is not
 *   loaded again; the asks lead to sign-up, whose words say why, and to the
 *   other pages. What was counted is in the database, and nothing else.
 * - A page directed to children (16 CFR 312.2, 312.5): nothing in all this
 *   asks another site for anything, no cookie is set, and an ad tag put on a
 *   page is refused by the browser.
 * - Clean arrival (src/web/lib/clean-arrival.ts): every page of AMP's that a
 *   link here opens asks nothing of Google, sends no event and sets no cookie
 *   or visitor id; the same page opened otherwise does.
 * - An ask is upright (the ladder, in docs/public-arcade.md): on every
 *   landscape game, and on an upright one presented as landscape, at phones
 *   held upright and sideways, the last screen (in play, and with the day's
 *   play spent) and the ask that pauses play read the way the device is held:
 *   nothing they are in is turned, their lines run left to right, every way
 *   on is whole on the screen and under a finger, and the bar and the game
 *   they cover are out of reach. So is every other ask this script meets.
 * - A game opens while a release rolls out: from an address no server has,
 *   from one some answer 404 for, and with its document there and its script
 *   or its stylesheet not; nothing moves, no free play is spent, and one that never answers
 *   says so, stops asking, and starts from "Try again".
 * - A student's device is offered no way in.
 *
 * `--shots <dir>` (default artifacts/public-arcade); `--shelf <dir>` names a
 * shelf already built (default artifacts/arcade-shelf, built when missing);
 * `--port` moves the web server; `--only upright` (or `pages`, `games`,
 * `release`, `bar`, `ladder`, `leads`, `student`, several with commas) narrows the run.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium as rawChromium, type BrowserContext, type Page } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { startShellFixture } from "./app-shell-fixture";
import { resetRecord, settle, shellRecord } from "./app-shell-probe";
import { publicArcadeSite } from "./lib/public-arcade-site";
import { onlyNamed } from "./lib/only";
import { timeLimit } from "./lib/time-limit";
import { arcadePages, avatarPage, publicGames } from "../src/public-arcade/catalog";
import { SHELF_PATH } from "../src/public-arcade/contracts";
import { LIMIT_WAYS, lineDue } from "../src/public-arcade/asks";
import { FROM_GAMES } from "../src/web/lib/clean-arrival";
import { localDay } from "../src/public-arcade/free-play";
import { WAYS } from "../src/public-arcade/pages";
import { SCHEDULE } from "../src/public-arcade/schedule";

timeLimit("public arcade", 20);
/** Sign-up speaks to the grown-up (features/auth/SignInScreen.tsx). */
const SIGN_UP = "Grown-ups: create your free AMP account";
const {
  line: LINE,
  pauseAtSeconds: ASK_PAUSE_AT_SECONDS,
  stopAtSeconds: FREE_PLAY_SECONDS,
  lastRoundSeconds: LAST_ROUND_SECONDS,
} = SCHEDULE;

const argument = (key: string) => {
  const i = process.argv.indexOf(`--${key}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const shots = argument("shots") ?? "artifacts/public-arcade";
const only = argument("only")?.split(",");
/** Whether this part of the check is run. */
const wants = onlyNamed(argument("only"), ["pages", "games", "release", "bar", "upright", "ladder", "leads", "student"]);
await mkdir(shots, { recursive: true });
const shelfDir = resolve(argument("shelf") ?? "artifacts/arcade-shelf");
if (!existsSync(`${shelfDir}/shelf.json`))
  execFileSync("npm", ["run", "-s", "shelf", "--", shelfDir], {
    cwd: "../arcade/kit",
    stdio: "inherit",
  });
process.env.AMP_PUBLIC_ARCADE = "on";
process.env.AMP_REWARDS = "all";
process.env.AMP_ARCADE_SHELF = shelfDir;

const site = await publicArcadeSite();
const fixture = await startShellFixture({
  webPort: Number(argument("port") ?? 4990),
  middleware: site.handle,
});
const browser = await secureChromium(rawChromium).launch();
const errors: string[] = [];
/** A person's browser: a headless one is no visitor to the counts
 * (src/analytics/automated-client.ts). */
const PERSON =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36";
/** A person's phone. */
const PHONE =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36";
/** Every address a browser asked of any site but this one. */
const elsewhere: string[] = [];
/** What an arcade page asked of AMP's own server, past files and pages. */
const asked = new Set<string>();

async function open(
  viewport: { width: number; height: number },
  colorScheme: "light" | "dark" = "light",
  userAgent = PERSON,
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await fixture.context(browser, "guest", {
    viewport,
    colorScheme,
    userAgent,
    isMobile: userAgent === PHONE,
    hasTouch: viewport.width < 1000,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", (error) => errors.push(`${page.url()}: ${error.message}`));
  context.on("request", (request) => {
    const url = new URL(request.url());
    // An ask's link opens a tab of its own, which asks for itself.
    const from = context.pages().length > 1 ? request.frame().page().url() : page.url();
    if (/^(?:https?|wss?):$/.test(url.protocol) && url.origin !== fixture.origin)
      elsewhere.push(`${from} asked ${url.origin}`);
    else if (url.pathname.startsWith("/api/") && new URL(from).pathname.startsWith("/games"))
      asked.add(url.pathname);
  });
  return { context, page };
}
const go = (page: Page, path: string) => page.goto(fixture.origin + path);
const shot = (page: Page, name: string, fullPage = false) =>
  page.screenshot({ path: `${shots}/${name}.png`, fullPage });

/** This much of today's free play already used, as an earlier visit left it. */
const played = (page: Page, seconds: number) =>
  page.evaluate((used) => {
    const at = new Date();
    const two = (n: number) => String(n).padStart(2, "0");
    localStorage.setItem(
      "amp.arcade.free",
      JSON.stringify({
        day: `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`,
        used,
      }),
    );
  }, seconds);
const used = (page: Page) =>
  page.evaluate(
    () => (JSON.parse(localStorage.getItem("amp.arcade.free") ?? "null") as { used: number } | null)?.used ?? 0,
  );
const counted = async () =>
  Object.fromEntries(
    (
      await fixture.pool.query<{ key: string; n: string }>(
        "SELECT concat_ws(' ',page,what,NULLIF(ask,'')) AS key,n FROM amp_public_arcade_counts",
      )
    ).rows.map((row) => [row.key, Number(row.n)]),
  );

/** Nothing past the edge, every target 44 px each way. Links in a sentence
 * are text (WCAG 2.5.8's inline exception), as the crumbs are. */
async function sound(page: Page, label: string) {
  const found = await page.evaluate(() => {
    const wide = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
    const small = [
      ...document.querySelectorAll<HTMLElement>(
        ".arcade-main button, .arcade-main a[href], [data-game-page] button, [data-game-page] a[href], [data-avatar-maker] button, [data-avatar-maker] a[href]",
      ),
    ]
      .map((node) => ({ name: node.getAttribute("aria-label") ?? node.textContent ?? "", box: node.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 0 && (box.width < 43.5 || box.height < 43.5))
      .map(({ name, box }) => `${name} ${box.width}x${box.height}`);
    return { wide, small };
  });
  assert.ok(found.wide <= page.viewportSize()!.width + 1, `${label}: ${found.wide} px wide`);
  assert.deepEqual(found.small, [], `${label}: small targets`);
}
async function steady(page: Page, label: string) {
  const { cls, shifts } = (await shellRecord(page)) as { cls: number; shifts: string[] };
  assert.equal(cls, 0, `${label}: layout shift ${shifts.join(" ; ")}`);
}
/**
 * An ask is for the grown-up and leads to upright pages, so it reads the way
 * the device is held, whatever the game under it does (a landscape game's
 * screen is turned on an upright phone: features/games/Game.module.css).
 * Nothing it is in is turned, its lines run left to right, it and every way
 * on are whole on the screen, apart and under a finger, and what it covers
 * (the bar, the game) is out of reach. `fits`: it does not scroll either.
 */
async function upright(page: Page, label: string, fits = true) {
  const wrong = await page.evaluate((fits) => {
    const wrong: string[] = [];
    const ask = document.querySelector<HTMLElement>("[data-arcade-ask]")!;
    const said = (node: Element) => `"${node.textContent!.trim().slice(0, 28)}"`;
    for (let node: HTMLElement | null = ask; node; node = node.parentElement) {
      const { transform, rotate } = getComputedStyle(node);
      // `matrix(a, b, c, d, x, y)`: turned or skewed when b or c is not 0.
      const [, b = 0, c = 0] = (/^matrix\(([^)]+)\)$/.exec(transform)?.[1] ?? "").split(",").map(Number);
      if (transform.startsWith("matrix3d") || Math.abs(b) > 1e-6 || Math.abs(c) > 1e-6 || rotate !== "none")
        wrong.push(`turned: <${node.tagName.toLowerCase()} class="${node.className}"> ${transform} ${rotate}`);
    }
    const box = ask.getBoundingClientRect();
    // Turned a quarter, a box's sides on the screen are its own, swapped.
    if (Math.abs(box.width - ask.offsetWidth) > 1 || Math.abs(box.height - ask.offsetHeight) > 1)
      wrong.push(`the ask is ${ask.offsetWidth}x${ask.offsetHeight} and takes ${box.width}x${box.height} of the screen`);
    for (const node of ask.querySelectorAll("h2, p, a, button")) {
      const range = document.createRange();
      range.selectNodeContents(node);
      const lines = [...range.getClientRects()].filter((line) => line.width > 0);
      const long = Math.max(...lines.map((line) => line.width));
      const high = Math.max(...lines.map((line) => line.height));
      if (!(long > high)) wrong.push(`${said(node)} runs up the screen: its longest line is ${long} wide and ${high} high`);
    }
    const whole = ({ left, top, right, bottom }: DOMRect) =>
      left >= -0.5 && top >= -0.5 && right <= innerWidth + 0.5 && bottom <= innerHeight + 0.5;
    if (!whole(box)) wrong.push(`the ask is past the screen: ${box.left},${box.top} to ${box.right},${box.bottom} of ${innerWidth}x${innerHeight}`);
    if (fits && ask.scrollHeight > ask.clientHeight + 1)
      wrong.push(`the ask scrolls: ${ask.scrollHeight} px in ${ask.clientHeight}`);
    const ways = [...ask.querySelectorAll<HTMLElement>("a[href], button")];
    const boxes = ways.map((way) => way.getBoundingClientRect());
    ways.forEach((way, i) => {
      const at = boxes[i]!;
      if (!whole(at)) wrong.push(`${said(way)} is past the screen`);
      const under = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2);
      if (fits && !(under && way.contains(under))) wrong.push(`${said(way)} is not under a finger at its middle`);
      for (const [j, other] of boxes.entries())
        if (j > i && at.left < other.right - 0.5 && other.left < at.right - 0.5 && at.top < other.bottom - 0.5 && other.top < at.bottom - 0.5)
          wrong.push(`${said(way)} and ${said(ways[j]!)} overlap`);
    });
    // The player's own controls under it: the bar's, the avatar maker's.
    const player = ask.closest("[data-game-page], [data-avatar-maker]")!;
    for (const control of player.querySelectorAll<HTMLElement>("button:not(:disabled), a[href]"))
      if (!ask.contains(control) && !control.closest("[inert]"))
        wrong.push(`${control.getAttribute("aria-label") ?? said(control)} can be reached under the ask`);
    return wrong;
  }, fits);
  assert.deepEqual(wrong, [], `${label}: the ask is upright, whole and alone`);
  // It keeps the focus (the house's dialog: ui/house.ts): Tab goes round its
  // own ways on and never out to the page behind the player.
  const held = () =>
    page.evaluate(() => {
      const at = document.activeElement;
      return at?.closest("[data-arcade-ask]") ? null : `<${at?.tagName.toLowerCase()}> "${at?.textContent?.trim().slice(0, 28)}"`;
    });
  assert.equal(await held(), null, `${label}: the focus starts in the ask`);
  const ways = await page.locator("[data-arcade-ask] :is(a[href], button)").count();
  const started = await page.evaluateHandle(() => document.activeElement as HTMLElement);
  for (let press = 0; press <= ways; press += 1) {
    await page.keyboard.press("Tab");
    assert.equal(await held(), null, `${label}: Tab ${press + 1} stays in the ask`);
  }
  // A touch outside it answers nothing: it is still up, with the focus in it.
  const outside = await page.evaluate(() => {
    const box = document.querySelector("[data-arcade-ask]")!.getBoundingClientRect();
    // A corner of the screen the ask does not reach, if there is one.
    return box.top > 12 ? { x: innerWidth / 2, y: 6 } : box.left > 12 ? { x: 6, y: innerHeight / 2 } : null;
  });
  if (outside) {
    if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(outside.x, outside.y);
    else await page.mouse.click(outside.x, outside.y);
    await page.waitForTimeout(150);
    assert.equal(await page.locator("[data-arcade-ask]").count(), 1, `${label}: a touch outside the ask leaves it up`);
    assert.equal(await held(), null, `${label}: and the focus stays in it`);
  }
  // Left as it was found, for what the caller holds next.
  await started.evaluate((node) => node.focus());
}
/** Whether the game's screen is turned a quarter (a landscape game on an
 * upright phone). */
const turned = (page: Page) =>
  page.locator("[data-game-screen]").evaluate((screen) => /^matrix\(/.test(getComputedStyle(screen).transform) && new DOMMatrix(getComputedStyle(screen).transform).b !== 0);
/** Flip Canyon: Play, and with the pedal held a drive ends within half a
 * minute. */
async function drive(page: Page, pedal = true) {
  const game = page.frameLocator("[data-game-page] iframe");
  await game.getByRole("button", { name: /play/i }).first().dispatchEvent("click");
  await page.waitForTimeout(500);
  if (!pedal) return;
  await game.locator("body").evaluate(() => {
    const key = (type: string) =>
      window.dispatchEvent(new KeyboardEvent(type, { key: "ArrowRight", code: "ArrowRight", bubbles: true }));
    key("keydown");
  });
}
/** How a round is begun and ended in each landscape game, so the ask that
 * waits for a round's end can be seen on it. */
const ROUND: Record<string, (page: Page) => Promise<void>> = {
  "flip-canyon": (page) => drive(page),
};
const play = (page: Page) => page.locator(".arcade-play").click();
const playing = (page: Page) =>
  page.locator("[data-game-page][data-phase=playing]").waitFor();
const ask = (page: Page, kind: string) => page.locator(`[data-arcade-ask=${kind}]`);

/** Two pictures of the game's frame, a moment apart, differ. */
async function draws(page: Page, label: string) {
  const frame = page.locator("[data-game-page] iframe");
  const first = await frame.screenshot();
  const deadline = Date.now() + 15_000;
  for (;;) {
    await page.waitForTimeout(400);
    if (!(await frame.screenshot()).equals(first)) return;
    assert.ok(Date.now() < deadline, `${label}: the game draws no frames`);
  }
}

try {
  // ─── The pages ─────────────────────────────────────────────────────────────
  for (const [width, height] of wants("pages") ? ([[320, 640], [390, 844], [768, 1024], [1440, 900]] as const) : [])
    for (const scheme of ["light", "dark"] as const) {
      const { context, page } = await open({ width, height }, scheme);
      for (const { id, path } of arcadePages()) {
        const label = `${path} ${width} ${scheme}`;
        await go(page, path);
        await page.waitForLoadState("networkidle");
        await settle(page, 100);
        await sound(page, label);
        await steady(page, label);
        await shot(page, `page-${id}-${width}-${scheme}`, true);
      }
      assert.deepEqual(await context.cookies(), [], `${width} ${scheme}: cookies`);
      await context.close();
    }
  if (wants("pages")) console.log("ok pages");

  // ─── Every game, and the avatar maker, signed out ──────────────────────────
  for (const [width, height] of wants("games") ? ([[390, 844], [1440, 900]] as const) : []) {
    const { context, page } = await open({ width, height });
    for (const game of publicGames) {
      const label = `${game.id} ${width}`;
      await go(page, `/games/${game.id}`);
      const before = await used(page);
      await play(page);
      await playing(page);
      await draws(page, label);
      await sound(page, label);
      await page.waitForFunction(
        (was) => (JSON.parse(localStorage.getItem("amp.arcade.free") ?? "{}") as { used?: number }).used! > was,
        before,
      );
      await shot(page, `play-${label.replace(" ", "-")}`);
      // The browser's Back closes it, and the page is as it was.
      await page.goBack();
      await page.locator("[data-game-page]").waitFor({ state: "detached" });
      assert.ok(await page.locator(".arcade-play").evaluate((node) => node === document.activeElement), `${label}: focus returns`);
    }
    await go(page, avatarPage.path);
    await play(page);
    await page.locator("[data-avatar-maker] canvas").first().waitFor();
    await page.getByRole("button", { name: "Hats", exact: true }).click();
    const hat = page.locator("[data-avatar-maker] ul button").nth(1);
    const name = (await hat.textContent())!.trim();
    await hat.click();
    await settle(page, 500);
    await sound(page, `avatar ${width}`);
    await shot(page, `play-avatar-maker-${width}`);
    await page.getByRole("button", { name: "Keep it" }).click();
    await ask(page, "avatar").waitFor();
    await settle(page, 300);
    await sound(page, `avatar's ask ${width}`);
    await upright(page, `avatar's ask ${width}`);
    await shot(page, `ask-avatar-${width}`);
    await page.getByRole("button", { name: "Keep styling" }).click();
    await ask(page, "avatar").waitFor({ state: "detached" });
    // It is there next time.
    await page.reload();
    await play(page);
    await page.getByRole("button", { name: "Hats", exact: true }).click();
    assert.equal(
      (await page.locator("[data-avatar-maker] ul button[aria-pressed=true]").textContent())!.trim(),
      name,
      `${width}: the avatar is kept`,
    );
    assert.deepEqual(await context.cookies(), [], `${width}: cookies`);
    await context.close();
  }
  // The avatar maker's own code does not arrive: the page stays usable.
  if (wants("games")) {
    const { context, page } = await open({ width: 390, height: 844 });
    await go(page, "/games/avatar-maker");
    await page.route(/AvatarMaker/, (route) => route.abort());
    await page.locator(".arcade-play").click();
    await page.getByText("That didn’t start.").waitFor();
    assert.equal(await page.locator("[inert]").count(), 0, "the page is given back");
    await context.close();
  }
  if (wants("games")) console.log("ok every game");

  // ─── While a release rolls out ─────────────────────────────────────────────
  // Two servers side by side, each with its own build (features/games/start.tsx).
  for (const [width, height] of wants("release") ? ([[390, 844], [1440, 900]] as const) : []) {
    const id = "foldfox";
    const gone = { status: 404, contentType: "text/plain", body: "Not on the shelf" };
    const files = new RegExp(`/api/arcade/${id}/`);
    const visit = async (label: string, upset: (page: Page) => Promise<unknown>) => {
      const { context, page } = await open({ width, height });
      let reads = 0;
      page.on("request", (request) => void (request.url().endsWith(SHELF_PATH) && reads++));
      await go(page, `/games/${id}`);
      await settle(page, 300);
      await upset(page);
      await resetRecord(page);
      await play(page);
      await page.locator("[data-game-page]").waitFor();
      return { context, page, reads: () => reads, label: `${label} ${width}` };
    };
    type Visit = Awaited<ReturnType<typeof visit>>;
    const plays = async ({ page, label, reads }: Visit) => {
      await playing(page);
      await draws(page, label);
      await steady(page, label);
      assert.ok(reads() >= 2, `${label}: the shelf is read again`);
    };
    const missing = (page: Page, file: RegExp, times: number) =>
      page.route(file, (route) => route.fulfill(gone), { times });
    // The shelf a page (or its cache) still has names the release before.
    const before = await visit("the release before", (page) =>
      page.route(
        `**${SHELF_PATH}`,
        async (route) => {
          const response = await route.fetch();
          const shelf = (await response.json()) as { games: { entry: string }[] };
          for (const game of shelf.games) game.entry = game.entry.replace(/[0-9a-f]{20}/, "0".repeat(20));
          await route.fulfill({ response, json: shelf });
        },
        { times: 1 },
      ),
    );
    await plays(before);
    await before.context.close();
    const other = await visit("the other server", (page) => missing(page, files, 2));
    await plays(other);
    await other.context.close();
    const script = await visit("its script on the other server", (page) =>
      missing(page, new RegExp(`${files.source}.*\\.js$`), 1),
    );
    await plays(script);
    await script.context.close();
    // A game with no stylesheet runs, and cannot be seen: it has not started
    // (arcade/kit/src/guest.ts).
    let bare = 0;
    const styles = await visit("its stylesheet on the other server", (page) =>
      page.route(new RegExp(`${files.source}.*\\.css$`), async (route) => {
        if (bare === 2) return route.continue();
        bare++;
        assert.equal(await page.locator("[data-phase=playing]").count(), 0, "play never begins on a bare page");
        await route.fulfill(gone);
      }),
    );
    await playing(styles.page);
    assert.equal(bare, 2, `${styles.label}: framed again until its stylesheet came`);
    assert.ok(
      await styles.page.frameLocator("[data-game-page] iframe").locator("body").evaluate(() =>
        [...document.styleSheets].some((sheet) => sheet.cssRules.length > 0),
      ),
      `${styles.label}: the game in play is styled`,
    );
    assert.ok((await used(styles.page)) < 1.5, `${styles.label}: the wait is not play`);
    await plays(styles);
    await styles.context.close();

    const never = await visit("no server has it", (page) => page.route(files, (route) => route.fulfill(gone)));
    const { page, label } = never;
    await settle(page, 1_000);
    await shot(page, `release-waiting-${width}`);
    await page.locator("[data-game-failed]").waitFor({ timeout: 45_000 });
    await settle(page, 300);
    await shot(page, `release-failed-${width}`);
    await sound(page, label);
    await steady(page, label);
    assert.equal(await used(page), 0, `${label}: waiting is not play`);
    assert.deepEqual(
      await page.locator("[data-game-failed] button").allTextContents(),
      ["Try again", "Close"],
      label,
    );
    const asks = never.reads();
    assert.ok(asks > 3 && asks < 14, `${label}: the shelf read ${asks} times`);
    await page.waitForTimeout(5_000);
    assert.equal(never.reads(), asks, `${label}: it stops asking`);
    await page.unroute(files);
    await page.getByRole("button", { name: "Try again" }).click();
    await plays(never);
    await never.context.close();
  }
  if (wants("release")) console.log("ok while a release rolls out");

  // ─── The bar's line ────────────────────────────────────────────────────────
  // At the narrowest phone, a common one, a phone held sideways and a laptop;
  // Flip Canyon is a landscape game (its screen is turned on an upright
  // phone), Foldfox an upright one.
  const barAt = [
    [320, 640, "foldfox"],
    [390, 844, "foldfox"],
    [320, 568, "flip-canyon"],
    [375, 553, "flip-canyon"],
    [390, 844, "flip-canyon"],
    [844, 390, "flip-canyon"],
    [1440, 900, "foldfox"],
  ] as const;
  for (const [width, height, id] of wants("bar") ? barAt : [])
    for (const scheme of ["light", "dark"] as const) {
      const label = `${id} ${width} ${scheme}`;
      const { context, page } = await open({ width, height }, scheme);
      const boxes = () =>
        page.evaluate(() =>
          ["[data-game-page] iframe", "[data-game-bar]", "[data-game-bar] [role=timer]", "[data-arcade-bar]", "[data-game-pause]"].map((at) => {
            const { x, y, width, height } = document.querySelector(at)!.getBoundingClientRect();
            return [x, y, width, height].join(" ");
          }),
        );
      const today = localDay(new Date());
      const line = page.locator("[data-arcade-bar]");
      await go(page, `/games/${id}`);
      await play(page);
      await playing(page);
      await settle(page, 300);
      const quiet = await boxes();
      if (id === "flip-canyon") {
        const bar = (await page.locator("[data-game-bar]").boundingBox())!;
        assert.ok(Math.min(bar.width, bar.height) <= 70, `${label}: the bar takes one row of a turned game`);
      }
      await page.goBack();
      // A whole day's lines at the width they are most cramped.
      const every = LINE.kind === "rotate" ? LINE.everySeconds : 0;
      const turns = !every ? 1 : width < 390 ? Math.ceil(FREE_PLAY_SECONDS / every) - 1 : 4;
      for (let nth = 1; nth <= turns; nth++) {
        const at0 = every * nth;
        const due = lineDue(SCHEDULE, every ? at0 - 1 : null, at0, today, true)!;
        await page.reload();
        await played(page, Math.max(0, at0 - 2));
        await play(page);
        await playing(page);
        await page.locator(`[data-arcade-bar="${due.id}"]`).waitFor({ timeout: 15_000 });
        await resetRecord(page);
        await settle(page, 700);
        assert.deepEqual(await boxes(), quiet, `${label} ${due.id}: the bar and the game keep their boxes`);
        await steady(page, `${label} ${due.id}`);
        await sound(page, `${label} ${due.id}`);
        const spill = await line.evaluate((node) => {
          const p = node.querySelector("p")!;
          return Math.max(p.scrollHeight - node.clientHeight, p.scrollWidth - node.clientWidth);
        });
        assert.ok(spill <= 0, `${label} ${due.id}: the line runs ${spill} px past its box`);
        // Play goes on under it: nothing covers the game, and its clock runs.
        const at = await used(page);
        await page.waitForFunction(
          (was) => (JSON.parse(localStorage.getItem("amp.arcade.free")!) as { used: number }).used > was,
          at,
        );
        assert.equal(await page.locator("[data-arcade-ask]").count(), 0, `${label}: nothing over the game`);
        await shot(page, `bar-${id}-${width}-${scheme}-${due.id}`);
        if (nth < turns) continue;
        assert.deepEqual(await context.cookies(), [], `${label}: cookies`);
        if (due.way !== "account") continue;
        // Its link is a tab of its own; the game waits in this one.
        const before = await counted();
        const [tab] = await Promise.all([context.waitForEvent("page"), line.getByRole("link").click()]);
        await tab.waitForURL(`${fixture.origin}/sign-up`);
        await tab.getByRole("heading", { name: SIGN_UP }).waitFor();
        await tab.close();
        assert.ok(await page.locator("[data-game-page][data-phase=playing]").isVisible(), `${label}: the game is still there`);
        assert.equal((await counted())[`${id} taken ${due.id}`], (before[`${id} taken ${due.id}`] ?? 0) + 1);
      }
      await context.close();
    }
  if (wants("bar")) console.log("ok the bar's line");

  // ─── An ask is upright ─────────────────────────────────────────────────────
  // Every landscape game on the shelf, and an upright one presented as
  // landscape: the rule is the page's, so the next landscape game has it. At
  // a small and a large phone upright, where such a game's screen is turned,
  // the shortest common one, the narrowest, and a phone held sideways, where
  // it is not.
  if (wants("upright")) {
    const landscape = publicGames.filter(({ orientation }) => orientation === "landscape").map(({ id }) => id);
    const presented = "foldfox";
    const phone = async (width: number, height: number, id: string) => {
      const opened = await open({ width, height }, "dark", PHONE);
      if (id === presented)
        await opened.page.route(`**${SHELF_PATH}`, async (route) => {
          const response = await route.fetch();
          const shelf = (await response.json()) as { games: { manifest: { id: string; orientation: string } }[] };
          for (const { manifest } of shelf.games) if (manifest.id === id) manifest.orientation = "landscape";
          await route.fulfill({ response, json: shelf });
        });
      await go(opened.page, `/games/${id}`);
      return opened;
    };
    const sizes = [[360, 740], [412, 915], [360, 640], [320, 568], [740, 360]] as const;
    for (const [width, height] of sizes)
      // The one presented as landscape: once upright, once sideways.
      for (const id of [...landscape, ...(height === 740 || width === 740 ? [presented] : [])]) {
        const label = `${id} ${width}x${height}`;
        const { context, page } = await phone(width, height, id);
        // The free play runs out on the title screen: the last screen at once.
        await played(page, FREE_PLAY_SECONDS - 3);
        await play(page);
        await playing(page);
        assert.equal(await turned(page), height > width, `${label}: the game's screen is turned on an upright phone only`);
        await ask(page, "limit").waitFor();
        await settle(page, 300);
        await shot(page, `upright-limit-${id}-${width}x${height}`);
        await upright(page, label);
        await sound(page, label);
        assert.ok(
          await page.getByRole("button", { name: "Done" }).evaluate((node) => node === document.activeElement),
          `${label}: a keyboard starts on the way on`,
        );
        // The phone is turned with the ask up: it is laid out for that.
        await page.setViewportSize({ width: height, height: width });
        await settle(page, 300);
        await shot(page, `upright-limit-${id}-${width}x${height}-turned-to-${height}x${width}`);
        await upright(page, `${label}, the phone turned`);
        await page.setViewportSize({ width, height });
        await settle(page, 300);
        await upright(page, `${label}, the phone turned back`);
        await page.getByRole("button", { name: "Done" }).click();
        await page.locator("[data-game-page]").waitFor({ state: "detached" });
        // The same day: the last screen over the game's picture, with no game.
        await play(page);
        await ask(page, "limit").waitFor();
        await settle(page, 300);
        assert.equal(await page.locator("iframe").count(), 0, `${label}: no game loads`);
        await shot(page, `upright-spent-${id}-${width}x${height}`);
        await upright(page, `${label}, the day's play spent`);
        await sound(page, `${label}, the day's play spent`);
        await page.goBack();
        await page.locator("[data-game-page]").waitFor({ state: "detached" });
        await context.close();
      }
    // The ask that pauses play, after a round, with the game still under it.
    for (const id of landscape) {
      const ends = ROUND[id];
      assert.ok(ends, `${id} is a landscape game: say in ROUND how a round of it is begun and ended`);
      const label = `${id} 360x740 halfway`;
      const { context, page } = await phone(360, 740, id);
      await played(page, ASK_PAUSE_AT_SECONDS - 4);
      await play(page);
      await playing(page);
      await page.waitForFunction(
        (due) => (JSON.parse(localStorage.getItem("amp.arcade.free")!) as { used: number }).used > due,
        ASK_PAUSE_AT_SECONDS,
      );
      await ends(page);
      await ask(page, "halfway").waitFor({ timeout: 90_000 });
      await settle(page, 300);
      await shot(page, `upright-halfway-${id}-360x740`);
      await upright(page, label);
      await sound(page, label);
      assert.ok(await turned(page), `${label}: the game stays turned under it`);
      await page.getByRole("button", { name: "Keep playing" }).click();
      await ask(page, "halfway").waitFor({ state: "detached" });
      assert.equal(await page.evaluate(() => document.activeElement?.tagName), "IFRAME", `${label}: keys go to the game again`);
      assert.equal(await page.locator("[data-game-page] [inert]").count(), 0, `${label}: the bar and the game are in reach again`);
      // And stay there: a dialog gives the focus back a moment after it has
      // gone, and never over where the player has just sent it (the parts'
      // own test holds that: ui/parts/test/controls.test.ts).
      await settle(page, 400);
      assert.equal(await page.evaluate(() => document.activeElement?.tagName), "IFRAME", `${label}: keys stay with the game`);
      await context.close();
    }
    console.log("ok an ask is upright");
  }

  // ─── The ladder ────────────────────────────────────────────────────────────
  // Flip Canyon: hold the pedal and a drive ends within half a minute.
  for (const [width, height] of wants("ladder") ? ([[390, 844], [1440, 900]] as const) : []) {
    const { context, page } = await open({ width, height });
    const before = await counted();
    await go(page, "/games/flip-canyon");
    await played(page, ASK_PAUSE_AT_SECONDS - 4);
    await play(page);
    await playing(page);
    await page.waitForTimeout(6_000);
    // Its time has come on the title screen: no round has ended, so nothing
    // pauses.
    assert.ok((await used(page)) > ASK_PAUSE_AT_SECONDS, `${width}: due`);
    assert.equal(await page.locator("[data-arcade-ask]").count(), 0, `${width}: no ask before a round ends`);
    await drive(page);
    await ask(page, "halfway").waitFor({ timeout: 90_000 });
    await settle(page, 300);
    await sound(page, `halfway ${width}`);
    await upright(page, `halfway ${width}`);
    await shot(page, `ask-halfway-${width}`);
    const held = await used(page);
    await page.waitForTimeout(1_500);
    assert.ok((await used(page)) - held < 0.5, `${width}: an ask spends no play`);
    await page.getByRole("button", { name: "Keep playing" }).click();
    await ask(page, "halfway").waitFor({ state: "detached" });
    assert.equal(
      await page.evaluate(() => document.activeElement?.tagName),
      "IFRAME",
      `${width}: keys go to the game again`,
    );
    // The game's clock runs again: it plays on where it was.
    await page.waitForFunction(
      (was) => (JSON.parse(localStorage.getItem("amp.arcade.free")!) as { used: number }).used > was + 1,
      held,
    );

    // The free play runs out inside a round that would never end (no one
    // drives): it gets its last seconds, then play is stopped.
    await go(page, "/games/flip-canyon");
    await played(page, FREE_PLAY_SECONDS - 6);
    await play(page);
    await playing(page);
    await drive(page, false);
    await page.locator("[data-game-bar]", { hasText: "Last round" }).waitFor();
    const cut = Date.now();
    assert.equal(await page.locator("[data-arcade-ask]").count(), 0, `${width}: no ask inside the round`);
    await shot(page, `last-round-${width}`);
    await ask(page, "limit").waitFor({ timeout: 90_000 });
    const past = (Date.now() - cut) / 1000;
    assert.ok(past < LAST_ROUND_SECONDS + 8, `${width}: play went on ${past} s past the free play`);
    await settle(page, 300);
    for (const { way, link } of LIMIT_WAYS) {
      const href = await ask(page, "limit").getByRole("link", { name: link, exact: true }).getAttribute("href");
      assert.equal(href, (way === "sign-in" ? "/sign-in" : WAYS.find((entry) => entry.way === way)!.href) + FROM_GAMES, link);
    }
    await sound(page, `limit ${width}`);
    await upright(page, `limit ${width}`);
    await shot(page, `ask-limit-${width}`);
    await page.getByRole("button", { name: "Done" }).click();
    await page.locator("[data-game-page]").waitFor({ state: "detached" });
    // Any other game, the same day: the ask, and no game is loaded.
    await go(page, "/games/dragonjar");
    await play(page);
    await ask(page, "limit").waitFor();
    assert.equal(await page.locator("iframe").count(), 0, `${width}: no game loads`);
    await page.getByRole("link", { name: "Make a free account" }).click();
    await page.waitForURL(`${fixture.origin}/sign-up`);
    await page.getByRole("heading", { name: SIGN_UP }).waitFor();
    await settle(page, 500);
    await shot(page, `sign-up-${width}`);

    const after = await counted();
    const more = (key: string) => (after[key] ?? 0) - (before[key] ?? 0);
    for (const [key, n] of [
      ["flip-canyon opened", 2],
      ["flip-canyon started", 2],
      ["flip-canyon asked halfway", 1],
      ["flip-canyon taken halfway", 0],
      ["flip-canyon asked limit", 1],
      ["dragonjar started", 0],
      ["dragonjar asked limit", 1],
      ["dragonjar taken limit", 1],
    ] as const)
      assert.equal(more(key), n, `${width}: ${key}`);
    await context.close();
  }
  if (wants("ladder")) console.log("ok ladder");

  // ─── What a page directed to children may ask for ──────────────────────────
  // Of everything above: judged on a whole run.
  if (!only) {
    // The sign-up screen is the adult's, and the site's own.
    assert.deepEqual(
      elsewhere.filter((line) => !line.includes("/sign-up ")),
      [],
      "an arcade page asked another site for something",
    );
    // Of AMP: the shelf, the games' files and the day's totals. No event with
    // a visitor id (library/collect.ts), so no time watched or played either.
    assert.ok(asked.has("/api/arcade/shelf") && asked.has("/api/arcade/counts"));
    assert.deepEqual(
      [...asked].filter((path) => !path.startsWith("/api/arcade/")),
      [],
      "an arcade page asked AMP for something that is not the arcade's",
    );
    const { context, page } = await open({ width: 1440, height: 900 });
    await go(page, "/games/foldfox");
    const refused = await page.evaluate(
      () =>
        new Promise<string>((done) => {
          document.addEventListener("securitypolicyviolation", (event) => done(event.blockedURI), { once: true });
          const tag = document.createElement("script");
          tag.src = "https://www.googletagmanager.com/gtag/js?id=G-TEST";
          tag.onload = () => done("loaded");
          document.head.append(tag);
        }),
    );
    assert.match(refused, /^https:\/\/www\.googletagmanager\.com/, "an ad tag on the page is refused");
    await context.close();
  }

  // ─── Where the asks lead ───────────────────────────────────────────────────
  // Every page of AMP's an ask or a link here opens, as a browser meets it in
  // production: at AMP's own address, where the Google tag loads and the
  // visitor's cookies are set. This fixture answers for that address, and
  // nothing leaves the machine. (corpora.inc's pages are another
  // repository's: here, that each link to one carries the word.)
  if (wants("leads")) {
    const SITE = "https://amp.corpora.inc";
    const arrive = async (href: string) => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, userAgent: PERSON });
      // A driven browser is never measured: this one says it is a person's.
      // As text: a function here would carry the build's helpers, which the
      // page does not have.
      await context.addInitScript({
        content: 'Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false });',
      });
      // The development server's reload channel would go to the real site.
      await context.routeWebSocket(/.*/, (socket) => void socket.close());
      const measured: string[] = [];
      await context.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== SITE) {
          measured.push(url.origin + url.pathname);
          return route.abort();
        }
        if (/^\/api\/v1\/(?:events|site-events|advertising)\b/.test(url.pathname)) {
          measured.push(url.pathname);
          return route.fulfill({ status: 204 });
        }
        return route.fulfill({
          response: await route.fetch({
            url: fixture.origin + url.pathname + url.search,
            // A kept-alive connection the server has just closed.
            maxRetries: 4,
            // The app's server answers only to a name it knows.
            headers: {
              ...route.request().headers(),
              host: new URL(fixture.origin).host,
              origin: fixture.origin,
            },
          }),
        });
      });
      const page = await context.newPage();
      page.setDefaultTimeout(60_000);
      const said: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") said.push(message.text().slice(0, 200));
      });
      await page.goto(`${SITE}/games/foldfox`);
      await page.evaluate((to) => location.assign(to), href);
      await page.waitForURL((url) => !url.pathname.startsWith("/games"));
      // The app itself is up: a page that never started measures no one either.
      await page
        .waitForFunction(() => (document.querySelector<HTMLElement>("#root")?.innerText.length ?? 0) > 20)
        .catch(async (error: unknown) => {
          const seen = (await page.locator("body").innerText()).slice(0, 300);
          throw new Error(`${href} did not start: ${seen} | ${said.join(" | ")}`, { cause: error });
        });
      // Past the events' own wait (lib/analytics.ts, 2 s).
      await page.waitForTimeout(5_000);
      const kept = await page.evaluate(() =>
        Object.keys(localStorage).filter((key) => /visitor|analytics/.test(key)),
      );
      const cookies = (await context.cookies()).map(({ name }) => name);
      assert.equal(await page.evaluate(() => navigator.webdriver), false, "this browser says it is a person's");
      const word = await page.evaluate(() => [location.hash, sessionStorage.getItem("amp.from-games")]);
      return { context, page, measured, kept, cookies, word, said };
    };
    const { context, page } = await open({ width: 1280, height: 800 });
    await go(page, "/games/foldfox");
    const links = await page.locator("a[href]").evaluateAll((all) => all.map((a) => a.getAttribute("href")!));
    await context.close();
    const out = new Set(links.filter((href) => !/^(?:#main$|\/games(?:\/|$))/.test(href)));
    for (const way of ["sign-up", "sign-in"]) out.add(`/${way}${FROM_GAMES}`);
    for (const href of out) assert.ok(href.endsWith(FROM_GAMES), `${href} says where it came from`);
    const there = [...out].filter((href) => href.startsWith("https://corpora.inc/")).sort();
    assert.deepEqual(
      there,
      ["esa", "legal/privacy", "plans", "support"].map((at) => `https://corpora.inc/${at}/${FROM_GAMES}`),
      "the links to corpora.inc, each with the word",
    );
    const here = [...out].filter((href) => href.startsWith("/"));
    for (const href of ["/sign-up", "/sign-in", "/research/pilot", "/try-it"])
      assert.ok(here.includes(href + FROM_GAMES), `${href} is followed`);
    // The library's and the search's own documents are not in this fixture.
    const app = here.filter((href) => /^\/(?:sign-up|sign-in|research\/pilot|try-it|schools)?#/.test(href));
    for (const href of app) {
      const visit = await arrive(href);
      // `new`, or `out` once a session check has found no one signed in.
      assert.match(visit.word.join("|"), /^\|(?:new|out)$/, `${href}: the tab has the word, and the address no longer does`);
      assert.deepEqual(visit.measured, [], `${href}: measured`);
      assert.deepEqual(visit.kept, [], `${href}: an id is kept`);
      assert.deepEqual(visit.cookies, [], `${href}: cookies`);
      // On to another page of the app in the same tab: still not.
      await visit.page.goto(`${SITE}/sign-in`);
      await visit.page.waitForTimeout(3_000);
      assert.deepEqual([...visit.measured, ...(await visit.context.cookies())], [], `${href}, then on`);
      await visit.context.close();
    }
    // The same visit without the word is measured: the check can see it.
    const plain = await arrive("/sign-up");
    assert.ok(plain.measured.some((at) => at.includes("googletagmanager.com")), `the tag loads for anyone else: ${JSON.stringify([plain.measured, plain.cookies, plain.said])}`);
    assert.ok(plain.measured.includes("/api/v1/events"), "and AMP's events are sent");
    assert.ok(plain.cookies.includes("amp_analytics_visitor"), "with a visitor's cookie");
    await plain.context.close();
  }
  if (wants("leads")) console.log("ok where the asks lead");

  // ─── A student's device ────────────────────────────────────────────────────
  if (wants("student")) {
    const { context, page } = await open({ width: 768, height: 1024 });
    await go(page, "/games/foldfox");
    // It became a student's while the page was open: Play opens nothing.
    await page.evaluate(() => localStorage.setItem("amp.student", "{}"));
    await page.locator(".arcade-play").click();
    await settle(page, 300);
    assert.equal(await page.locator("[data-game-page]").count(), 0, "no game on a student's device");
    assert.equal(await page.locator("html").getAttribute("data-ask"), "off");
    assert.equal(await page.locator(".arcade-play").isVisible(), false, "no way in on a student's device");
    assert.ok(await page.getByRole("link", { name: "Open AMP" }).isVisible());
    assert.equal(await page.locator(".arcade-ways").isVisible(), false, "nothing to buy on a student's device");
    await shot(page, "student-device-768");
    await context.close();
  }
  assert.deepEqual(errors, [], "no page errors");
  console.log(`public arcade verified; screenshots in ${shots}`);
} finally {
  await browser.close();
  await fixture.close();
}
process.exit(0);
