/**
 * The founder's walk of 2026-12-04, in a real browser at 1280 and 390, light
 * and dark: each place it found something wrong, checked as drawn.
 *
 * - Adding a child's birth year opens a list anchored to its field
 *   (ui/YearField.tsx): a listbox, no dialog, no second scrim, the years
 *   just below or above the field and on screen. Account's "Change birth
 *   year" is the same list.
 * - The place switcher's list is never narrower than its trigger
 *   (ui/Menu.module.css).
 * - The pause at 100 names the level the Levels page under it shows
 *   (features/continue/Recap.tsx), and its price leads with the year
 *   (features/plans/offers.ts), as a checkpoint's does.
 * - "Continue with AMP" on `/me` and "See plans" at a practice checkpoint
 *   open "Choose your plan" over the very screen (features/pay/address.ts):
 *   the screen stays where it was behind the sheet, a refresh keeps both,
 *   and closing returns to it.
 * - An adult buying their own practice sees no additional child's price
 *   (features/pay/CardPanel.tsx).
 * - `/dev/personas`' "Signed out: the pitch" signs out and shows `/`.
 *
 * By default it starts its own stack (the real API on a fresh schema of
 * AMP_TEST_DATABASE_URL, Vite in front, preview prices), or points at a
 * running, seeded one:
 *
 *   AMP_TEST_DATABASE_URL=postgres://…/amp_test npx tsx scripts/verify-founder-walk-ui.ts [--port 4962]
 *   npx tsx scripts/verify-founder-walk-ui.ts --origin http://127.0.0.1:4960
 *     [--out artifacts/founder-walk]
 */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium as rawChromium, type Browser, type Page } from "playwright";
import { secureChromium } from "../browser-security.mjs";
import { startPersonaStack } from "./persona-stack";
import {
  PERSONA_PASSPHRASE,
  personaEmail,
} from "../src/web/features/dev/persona-list";
import { openHome } from "./launcher";

const chromium = secureChromium(rawChromium);
const argument = (name: string) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const OUT = argument("out") ?? "artifacts/founder-walk";
// The plans' prices, as the preview shows them (scripts/preview-billing.mjs).
process.env.AMP_PREVIEW_PRICES ??= "1";
const stack = argument("origin")
  ? null
  : await startPersonaStack({
      webPort: Number(argument("port") ?? 4962),
      personas: [
        "adult-paused",
        "adult-19",
        "adult-3wk",
        "parent-one",
        "teacher",
      ],
      name: "founder_walk",
      out: OUT,
    });
const origin = argument("origin") ?? stack!.origin;
const WIDTHS = (argument("widths") ?? "1280,390").split(",").map(Number);
const THEMES = (argument("themes") ?? "light,dark").split(",") as (
  "light" | "dark"
)[];

async function signedIn(
  browser: Browser,
  slug: string | null,
  width: number,
  theme: "light" | "dark",
) {
  const context = await browser.newContext({
    viewport: { width, height: width < 720 ? 844 : 860 },
    colorScheme: theme,
  });
  if (slug) {
    const response = await context.request.post(
      `${origin}/api/auth/sign-in/email`,
      {
        headers: { Origin: origin },
        data: { email: personaEmail(slug), password: PERSONA_PASSPHRASE },
      },
    );
    assert.ok(response.ok(), `sign in ${slug}: ${response.status()}`);
  }
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // The stack's API has no billing pool, so a learner's card status answers
  // as a live account's would: ready to buy.
  await page.route("**/api/v1/billing/status/*", (route) => {
    const id = decodeURIComponent(
      new URL(route.request().url()).pathname.split("/").pop()!,
    );
    return route.fulfill({
      json: { learnerId: id, phase: "ready", tier: "full" },
    });
  });
  return { context, page, errors };
}

/** The modal layers' backdrops held (ui/scrim.ts): the years add none. */
const scrims = (page: Page) => page.locator("[data-scrim]").count();
const path = (page: Page) => new URL(page.url()).pathname;

async function yearList(page: Page, tag: string, trigger: string) {
  const field = page.locator(trigger);
  const scrimsBefore = await scrims(page);
  const dialogs = await page.getByRole("dialog").count();
  await field.click();
  const list = page.locator("[data-year-list]");
  await list.waitFor();
  await page.waitForTimeout(250);
  assert.equal(await list.getByRole("listbox").count(), 1, `${tag}: a listbox`);
  assert.equal(
    await page.getByRole("dialog").count(),
    dialogs,
    `${tag}: no dialog of its own`,
  );
  assert.equal(await scrims(page), scrimsBefore, `${tag}: no second scrim`);
  const [box, at] = [await field.boundingBox(), await list.boundingBox()];
  assert.ok(box && at, `${tag}: measured`);
  const viewport = page.viewportSize()!;
  // Anchored: just below the field, or just above it.
  const below = Math.abs(at.y - (box.y + box.height) - 4) <= 2;
  const above = Math.abs(box.y - (at.y + at.height) - 4) <= 2;
  assert.ok(
    below || above,
    `${tag}: anchored to its field (${JSON.stringify({ box, at })})`,
  );
  assert.ok(
    at.x >= 0 && at.x + at.width <= viewport.width && at.y >= 0,
    `${tag}: on screen`,
  );
  return list;
}

const browser = await chromium.launch();
await mkdir(OUT, { recursive: true });
try {
  for (const width of WIDTHS)
    for (const theme of THEMES) {
      const tag = `${width}-${theme}`;
      // The birth year of a child being added.
      {
        const { context, page } = await signedIn(
          browser,
          "parent-one",
          width,
          theme,
        );
        await openHome(page, origin);
        await page.waitForURL(/\/family\/[^/]+$/);
        await page.goto(`${page.url()}/settings`);
        await page
          .getByRole("button", { name: "Add a child", exact: true })
          .click();
        const sheet = page.getByRole("dialog", { name: "Add a child" });
        await sheet.waitFor();
        const list = await yearList(
          page,
          `${tag} add a child`,
          '[role=dialog] [data-year-field][aria-label^="Birth year"] >> nth=-1',
        );
        await page.screenshot({ path: `${OUT}/year-add-child-${tag}.png` });
        await page.keyboard.press("Escape");
        await list.waitFor({ state: "detached" });
        assert.ok(
          await sheet.isVisible(),
          `${tag}: Escape closes the years alone`,
        );
        await context.close();
      }
      // Account's "Change birth year": the same list.
      {
        const { context, page } = await signedIn(
          browser,
          "adult-3wk",
          width,
          theme,
        );
        await page.goto(`${origin}/account`);
        const change = page.locator("[data-own-birth-year] [data-year-field]");
        await change.scrollIntoViewIfNeeded();
        await yearList(
          page,
          `${tag} account`,
          "[data-own-birth-year] [data-year-field]",
        );
        await page.screenshot({ path: `${OUT}/year-account-${tag}.png` });
        await context.close();
      }
      // The place switcher's list against its trigger.
      {
        const { context, page } = await signedIn(
          browser,
          "teacher",
          width,
          theme,
        );
        await openHome(page, origin);
        await page
          .getByRole("button", { name: /AMP menu$/ })
          .first()
          .click();
        const trigger = page.getByRole("button", { name: /switch place$/ });
        const box = await trigger.boundingBox();
        await trigger.click();
        const menu = page.getByRole("menu");
        await menu.waitFor();
        await page.waitForTimeout(250);
        const list = await menu.boundingBox();
        assert.ok(box && list, `${tag}: switcher measured`);
        assert.ok(
          list.width >= box.width - 0.5,
          `${tag}: the list (${list.width}) is at least its trigger's width (${box.width})`,
        );
        await page.screenshot({ path: `${OUT}/switcher-${tag}.png` });
        await context.close();
      }
      // The pause on `/me`: its level is the page's, its price the year's
      // first; Continue with AMP opens over `/me` and closes back to it.
      {
        const { context, page, errors } = await signedIn(
          browser,
          "adult-paused",
          width,
          theme,
        );
        await page.goto(`${origin}/me`);
        const pause = page.locator("[data-allowance-pause]");
        await pause.waitFor();
        const readout = page.getByTestId("level-readout");
        await readout.waitFor();
        const shown = (await readout.innerText()).match(
          /Grade \d+|Algebra 1|Geometry|Algebra 2|Precalculus/,
        )?.[0];
        const recap = await pause.innerText();
        assert.ok(
          shown && recap.includes(`Working at ${shown}`),
          `${tag}: the pause names ${shown}: ${recap}`,
        );
        assert.match(
          recap,
          /a\s+year or \S+\s+a\s+month/,
          `${tag}: the year first`,
        );
        const button = page.locator("[data-continue-with-amp]");
        await button.scrollIntoViewIfNeeded();
        await page.evaluate(() => window.scrollBy(0, 80));
        const before = await page.evaluate(() => window.scrollY);
        const at = (await button.boundingBox())!.y;
        await button.click();
        await page.locator("[data-pay]").waitFor();
        assert.match(
          path(page),
          /^\/me\/pay\/[^/]+$/,
          `${tag}: the sheet over /me`,
        );
        assert.equal(
          await page.evaluate(() => window.scrollY),
          before,
          `${tag}: /me stays where it was`,
        );
        assert.equal(
          (await button.boundingBox())!.y,
          at,
          `${tag}: nothing behind moves`,
        );
        assert.equal(
          await page.locator("[data-additional-child]").count(),
          0,
          `${tag}: no additional child for one's own practice`,
        );
        await page.screenshot({ path: `${OUT}/pay-over-me-${tag}.png` });
        await page.reload();
        await page.locator("[data-pay]").waitFor();
        assert.ok(
          await page.getByTestId("level-readout").isVisible(),
          `${tag}: a refresh keeps /me behind`,
        );
        await page.keyboard.press("Escape");
        await page.waitForURL(`${origin}/me`);
        await page.locator("[data-pay]").waitFor({ state: "detached" });
        assert.deepEqual(errors, [], `${tag}: no page errors`);
        await context.close();
      }
      // `/dev/personas`: the pitch, signed out.
      if (theme === "light") {
        const { context, page } = await signedIn(
          browser,
          "adult-paused",
          width,
          theme,
        );
        await page.goto(`${origin}/dev/personas`);
        await page.getByText("Signed out: the pitch").click();
        await page.waitForURL(`${origin}/`);
        await page.locator("#pitch-title").waitFor();
        const session = await (
          await context.request.get(`${origin}/api/auth/get-session`)
        ).json();
        assert.equal(session, null, `${tag}: signed out`);
        await context.close();
      }
    }
  // A checkpoint's See plans, over practice: the problem stays behind the
  // sheet, a refresh keeps both, and closing returns to the practice.
  for (const width of WIDTHS) {
    const tag = `${width}-light`;
    const { context, page, errors } = await signedIn(
      browser,
      "adult-19",
      width,
      "light",
    );
    await page.goto(`${origin}/me`);
    await page
      .getByRole("link", { name: "Practice", exact: true })
      .first()
      .click();
    await page.waitForURL(/\/practice\/[^/]+$/);
    const practice = path(page);
    for (
      let i = 0;
      i < 60 && !(await page.locator("[data-checkpoint]").count());
      i++
    ) {
      await page.getByRole("button", { name: "Skip" }).click();
      await page.getByRole("button", { name: /^Next/ }).click();
      await page.waitForFunction(
        () =>
          !!document.querySelector("[data-checkpoint]") ||
          [...document.querySelectorAll("button")].some(
            (b) => b.textContent === "Skip" && !b.disabled,
          ),
      );
    }
    assert.match(
      await page.locator("[data-ask-offer]").innerText(),
      /a\s+year or \S+\s+a\s+month/,
      `${tag}: the checkpoint leads with the year`,
    );
    // Every frame from the press until the plan sheet is up: practice
    // shows, and the page stays dimmed once (the checkpoint's sheet goes as
    // the plan's arrives, never a frame with neither).
    await page.evaluate(`(() => {
      const frames = (window.__frames = []);
      const tick = () => {
        const main = document.querySelector("main");
        frames.push({
          main: !!main && main.getBoundingClientRect().height > 0,
          scrims: document.querySelectorAll("[data-scrim]:not([data-scrim-covered])").length,
        });
        if (!document.querySelector("[data-pay]") || frames.length < 400)
          requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    })()`);
    await page.locator("[data-ask-plans]").click();
    await page.locator("[data-pay]").waitFor();
    await page.waitForTimeout(300);
    const frames = (await page.evaluate("window.__frames")) as {
      main: boolean;
      scrims: number;
    }[];
    assert.ok(
      frames.every((frame) => frame.main),
      `${tag}: practice never leaves`,
    );
    assert.ok(
      frames.every((frame) => frame.scrims === 1),
      `${tag}: one scrim throughout: ${[...new Set(frames.map((frame) => frame.scrims))]}`,
    );
    assert.equal(
      path(page),
      `${practice}/pay/${practice.split("/")[2]}`,
      `${tag}: the sheet over practice`,
    );
    await page.screenshot({ path: `${OUT}/pay-over-practice-${tag}.png` });
    assert.ok(
      await page.locator("main").first().isVisible(),
      `${tag}: practice stays behind`,
    );
    await page.reload();
    await page.locator("[data-pay]").waitFor();
    // Under the modal sheet, practice is hidden from the accessibility tree,
    // not from view.
    await page.locator("main button", { hasText: /^Skip$/ }).waitFor();
    assert.ok(
      await page.locator("main").first().isVisible(),
      `${tag}: a refresh keeps practice behind`,
    );
    await page.keyboard.press("Escape");
    await page.waitForURL(`${origin}${practice}`);
    await page.locator("[data-pay]").waitFor({ state: "detached" });
    assert.ok(
      await page.getByRole("button", { name: "Skip" }).isVisible(),
      `${tag}: closing returns to the problem`,
    );
    assert.deepEqual(errors, [], `${tag}: no page errors`);
    await context.close();
  }
  console.log(`PASS founder walk (${WIDTHS.join(", ")}; ${THEMES.join(", ")})`);
} finally {
  await browser.close();
  await stack?.stop();
}
