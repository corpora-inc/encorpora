/**
 * The public arcade (docs/public-arcade.md) in a real browser, beside the
 * real app and API (app-shell-fixture.ts) on a test database, with a real
 * shelf of games. The arcade is switched on for this run only.
 *
 * - Every page at 320, 390, 768 and 1440 px, light and dark: nothing past
 *   the edge, no small target, no layout shift.
 * - Every game on the public shelf starts signed out, draws, and counts the
 *   day's free play; the avatar maker opens and keeps the avatar.
 * - The ladder: an ask halfway only once a round has ended, with a way on;
 *   the open round finishes when the free play runs out, then the last ask;
 *   that day, the game is not loaded again; the ask leads to sign-up, whose
 *   words say why. What was counted is in the database, and nothing else.
 * - A page directed to children (16 CFR 312.2, 312.5): nothing in all this
 *   asks another site for anything, no cookie is set, and an ad tag put on a
 *   page is refused by the browser.
 * - A student's device is offered no way in.
 *
 * `--shots <dir>` (default artifacts/public-arcade); `--shelf <dir>` names a
 * shelf already built (default artifacts/arcade-shelf, built when missing);
 * `--port` moves the web server.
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
import { timeLimit } from "./lib/time-limit";
import { arcadePages, avatarPage, publicGames } from "../src/public-arcade/catalog";
import { FREE_PLAY_SECONDS } from "../src/public-arcade/free-play";

timeLimit("public arcade", 20);

const argument = (key: string) => {
  const i = process.argv.indexOf(`--${key}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const shots = argument("shots") ?? "artifacts/public-arcade";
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
/** Every address a browser asked of any site but this one. */
const elsewhere: string[] = [];
/** What an arcade page asked of AMP's own server, past files and pages. */
const asked = new Set<string>();

async function open(
  viewport: { width: number; height: number },
  colorScheme: "light" | "dark" = "light",
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await fixture.context(browser, "guest", {
    viewport,
    colorScheme,
    userAgent: PERSON,
    hasTouch: viewport.width < 1000,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("pageerror", (error) => errors.push(`${page.url()}: ${error.message}`));
  context.on("request", (request) => {
    const url = new URL(request.url());
    if (/^(?:https?|wss?):$/.test(url.protocol) && url.origin !== fixture.origin)
      elsewhere.push(`${page.url()} asked ${url.origin}`);
    else if (url.pathname.startsWith("/api/") && new URL(page.url()).pathname.startsWith("/games"))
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
  for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1440, 900]] as const)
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
  console.log("ok pages");

  // ─── Every game, and the avatar maker, signed out ──────────────────────────
  for (const [width, height] of [[390, 844], [1440, 900]] as const) {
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
  {
    const { context, page } = await open({ width: 390, height: 844 });
    await go(page, "/games/avatar-maker");
    await page.route(/AvatarMaker/, (route) => route.abort());
    await page.locator(".arcade-play").click();
    await page.getByText("That didn’t start.").waitFor();
    assert.equal(await page.locator("[inert]").count(), 0, "the page is given back");
    await context.close();
  }
  console.log("ok every game");

  // ─── The ladder ────────────────────────────────────────────────────────────
  // Flip Canyon: hold the pedal and a drive ends within half a minute.
  for (const [width, height] of [[390, 844], [1440, 900]] as const) {
    const { context, page } = await open({ width, height });
    const before = await counted();
    const game = page.frameLocator("[data-game-page] iframe");
    const drive = async () => {
      await game.getByRole("button", { name: /play/i }).first().dispatchEvent("click");
      await page.waitForTimeout(500);
      await game.locator("body").evaluate(() => {
        const key = (type: string) =>
          window.dispatchEvent(new KeyboardEvent(type, { key: "ArrowRight", code: "ArrowRight", bubbles: true }));
        key("keydown");
      });
    };
    await go(page, "/games/flip-canyon");
    await played(page, FREE_PLAY_SECONDS / 2 - 4);
    await play(page);
    await playing(page);
    await page.waitForTimeout(6_000);
    // Past half on the title screen: no round has ended, so nothing is asked.
    assert.ok((await used(page)) > FREE_PLAY_SECONDS / 2, `${width}: past half`);
    assert.equal(await page.locator("[data-arcade-ask]").count(), 0, `${width}: no ask before a round ends`);
    await drive();
    await ask(page, "halfway").waitFor({ timeout: 90_000 });
    await settle(page, 300);
    await sound(page, `halfway ${width}`);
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

    // The free play runs out inside a round: the round finishes.
    await go(page, "/games/flip-canyon");
    await played(page, FREE_PLAY_SECONDS - 6);
    await play(page);
    await playing(page);
    await drive();
    await page.locator("[data-game-bar]", { hasText: "Last round" }).waitFor();
    assert.equal(await page.locator("[data-arcade-ask]").count(), 0, `${width}: no ask inside the round`);
    await shot(page, `last-round-${width}`);
    await ask(page, "limit").waitFor({ timeout: 90_000 });
    await settle(page, 300);
    await sound(page, `limit ${width}`);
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
    await page.getByRole("heading", { name: "Create your account to keep playing" }).waitFor();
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
  console.log("ok ladder");

  // ─── What a page directed to children may ask for ──────────────────────────
  {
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

  // ─── A student's device ────────────────────────────────────────────────────
  {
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
