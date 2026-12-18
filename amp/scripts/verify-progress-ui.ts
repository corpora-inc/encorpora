import { secureChromium } from "../browser-security.mjs";
import { assertProgressPolish } from "./app-shell-review";
import {
  choose,
  navigateApp,
  practiceHere,
  returnToParent,
} from "./ui-controls";
import { resume } from "./ui-practice";
import {
  preparePracticeAnswer,
  trackPracticeProblems,
} from "./ui-practice-answer";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium as rawChromium, webkit, type Page } from "playwright";
const chromium = secureChromium(rawChromium);
import { createServer } from "vite";
import { buildApp } from "../src/server/app.js";
import { PostgresRepository } from "../src/server/repository.js";
import { developmentAuth } from "../src/server/auth.js";
import { registerFamilyRoutes } from "../src/family/routes.js";
import { migrate } from "./migrate.js";
import { seedProgress } from "../tests/progress.fixture.js";
import { assertPhoneLandscapeSmoke, isPhoneLandscape } from "./ui-viewports";
/** Return through browser history, preserving the mounted workspace and races. */
async function returnToHistory(page: Page) {
  await page.evaluate(() => {
    (window as Window & { __historyDocument?: boolean }).__historyDocument =
      true;
  });
  // Progress and an idea's detail are each an address of their own
  // (/progress, /progress/skills/<id>).
  const atProgress = () =>
    /^\/progress(\/|$)/.test(new URL(page.url()).pathname);
  if (atProgress()) await navigateApp(page, "Progress");
  for (let n = 0; n < 6 && !atProgress(); n++) await page.goBack();
  assert.ok(atProgress(), new URL(page.url()).pathname);
  assert.equal(
    await page.evaluate(
      () =>
        (window as Window & { __historyDocument?: boolean }).__historyDocument,
    ),
    true,
    "history returns without replacing the document",
  );
  await page.locator(".progress-workspace").waitFor();
}
// Its ports and Vite cache may be moved (a worktree's own range).
const WEB_PORT = Number(process.env.AMP_UI_WEB_PORT ?? 4400);
/** A child's detailed progress is their own session's screen: the parent
 * hands the device to that child (and takes it back from the one before). */
let practicing: string | null = null;
async function progressOf(page: Page, id: string) {
  if (practicing) await returnToParent(page);
  await practiceHere(page, id);
  practicing = id;
  await page.goto(`http://127.0.0.1:${WEB_PORT}/progress`);
}
const url = process.env.AMP_TEST_DATABASE_URL;
if (!url) throw new Error("AMP_TEST_DATABASE_URL required");
await migrate(url);
const repository = new PostgresRepository(url, { development: true });
const learner = await seedProgress(repository, "development-household"),
  fresh = await repository.create("development-household", "New explorer");
const app = buildApp({
  repository,
  authenticate: developmentAuth(),
  development: true,
});
await registerFamilyRoutes(app, {
  pool: repository.pool,
  authenticate: developmentAuth(),
  development: true,
});
await app.listen({ host: "127.0.0.1", port: WEB_PORT + 1 });
const vite = await createServer({
  cacheDir:
    process.env.AMP_VITE_CACHE_DIR ?? "node_modules/.vite-progress-proof",
  configFile: new URL("../vite.config.ts", import.meta.url).pathname,
  server: {
    host: "127.0.0.1",
    port: WEB_PORT,
    strictPort: true,
    proxy: { "/api": { target: `http://127.0.0.1:${WEB_PORT + 1}` } },
  },
});
await vite.listen();
const browser = await (
  process.env.AMP_BROWSER === "webkit" ? webkit : chromium
).launch();
const dir = new URL("../artifacts/progress-review/", import.meta.url);
await mkdir(dir, { recursive: true });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  trackPracticeProblems(page);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let accountReads = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/v1/me") accountReads++;
  });
  await page.goto(`http://127.0.0.1:${WEB_PORT}/overview`);
  for (const size of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 768, height: 900 },
    { width: 1024, height: 768 },
    { width: 844, height: 390 },
    { width: 1280, height: 900 },
  ]) {
    console.log(`Progress viewport ${size.width}×${size.height}`);
    // Phone landscape only has to stay usable; the others must fit.
    const strict = !isPhoneLandscape(size);
    await page.setViewportSize(size);
    await progressOf(page, fresh.id);
    await page
      .getByRole("heading", { name: "None yet", exact: true })
      .waitFor();
    await page.screenshot({
      path: new URL(`empty-${size.width}.png`, dir).pathname,
    });
    await progressOf(page, learner.id);
    await page.locator(".progress-skill-card").first().waitFor();
    await page.waitForTimeout(100);
    const readsBeforeFilters = accountReads;
    await page.getByRole("button", { name: "Explore", exact: true }).click();
    await page.getByRole("button", { name: "Practiced", exact: true }).click();
    await page.waitForTimeout(100);
    assert.equal(
      accountReads,
      readsBeforeFilters,
      "progress filters reuse the current account without refreshing it",
    );
    await page.waitForTimeout(100);
    await page.screenshot({
      path: new URL(`overview-${size.width}.png`, dir).pathname,
    });
    const layout = await page.evaluate(() => {
      const stage = document.querySelector(".progress-card-stage")!;
      const footer = document
        .querySelector(".progress-page-controls")!
        .getBoundingClientRect();
      return {
        scroll: stage.scrollHeight,
        height: stage.clientHeight,
        footerBottom: footer.bottom,
        body: document.documentElement.scrollWidth,
        width: innerWidth,
        heightWindow: innerHeight,
      };
    });
    if (!strict) await assertPhoneLandscapeSmoke(page, "Progress overview");
    else {
      assert.ok(
        layout.scroll <= layout.height + 2,
        `Overview scroll ${size.width}: ${JSON.stringify(layout)}`,
      );
      assert.ok(
        layout.footerBottom <= size.height && layout.body <= size.width,
      );
      // A full page never leaves room for one more card (a phone used to
      // show two cards above a card-sized gap).
      if (
        !(await page
          .getByRole("button", { name: "Next ideas", exact: true })
          .isDisabled())
      ) {
        const room = await page.evaluate(() => {
          const stage = document.querySelector<HTMLElement>(
            ".progress-card-stage",
          )!;
          const grid = stage.querySelector(".progress-cards")!;
          const cards = [...grid.querySelectorAll(".progress-skill-card")];
          const last = Math.max(
            ...cards.map((c) => c.getBoundingClientRect().bottom),
          );
          const tallest = Math.max(
            ...cards.map((c) => c.getBoundingClientRect().height),
          );
          return {
            spare:
              stage.getBoundingClientRect().top + stage.clientHeight - last,
            tallest,
            gap: Number.parseFloat(getComputedStyle(grid).rowGap) || 0,
          };
        });
        assert.ok(
          room.spare < room.tallest,
          `Overview ${size.width}: ${Math.round(room.spare)}px left empty under the cards`,
        );
      }
    }
    for (const name of ["Math area", "Open AMP menu"]) {
      const target = await page
        .getByRole("button", { name, exact: true })
        .boundingBox();
      assert.ok(target && target.height >= 44, `${name} needs a 44px target`);
    }
    for (const scheme of (size.width === 320 || size.width === 1280
      ? ["light", "dark"]
      : ["light"]) as ("light" | "dark")[]) {
      await page.emulateMedia({ colorScheme: scheme });
      await assertProgressPolish(page, `progress ${size.width} ${scheme}`);
    }
    await page.emulateMedia({ colorScheme: "light" });
    await choose(page.getByRole("button", { name: "Math area" }), "number");
    await page.locator('[data-progress-skill="count-to-20"]').click();
    await page.locator(".progress-detail-content").waitFor();
    await page.screenshot({
      path: new URL(`detail-${size.width}.png`, dir).pathname,
    });
    const detail = await page
      .locator(".progress-detail-content")
      .evaluate((e) => ({ scroll: e.scrollHeight, height: e.clientHeight }));
    if (!strict) await assertPhoneLandscapeSmoke(page, "Progress detail");
    else
      assert.ok(
        detail.scroll <= detail.height + 2,
        `Detail scroll ${size.width}: ${JSON.stringify(detail)}`,
      );
    await page.getByRole("button", { name: "All ideas", exact: false }).click();
    await page.waitForFunction(
      () =>
        document.activeElement?.getAttribute("data-progress-skill") ===
        "count-to-20",
    );
    await choose(page.getByRole("button", { name: "Math area" }), "");
    await page.getByRole("button", { name: "Explore", exact: true }).click();
    await page.locator(".progress-skill-card").first().waitFor();
    await page.screenshot({
      path: new URL(`explore-${size.width}.png`, dir).pathname,
    });
    for (const filterName of ["Explore", "Practiced", /^Review/]) {
      await page
        .getByRole("button", {
          name: filterName,
          exact: typeof filterName === "string",
        })
        .click();
      // The first two pages of each filter: every card's detail fits, and
      // paging forward keeps them fitting. (Explore lists every idea, over
      // 300; walking them all at every width took hours and proved no more.)
      for (let pageNumber = 0; pageNumber < 2; pageNumber++) {
        await page.waitForTimeout(30);
        if (!strict) await assertPhoneLandscapeSmoke(page, String(filterName));
        const fits =
          !strict ||
          (await page
            .locator(".progress-card-stage")
            .evaluate((e) => e.scrollHeight <= e.clientHeight + 2));
        if (!fits)
          await page.screenshot({
            path: new URL(`overflow-${size.width}.png`, dir).pathname,
          });
        assert.ok(
          fits,
          `${String(filterName)} ${size.width}: ${await page.locator(".progress-page-controls").innerText()}`,
        );
        // Each card on the page, by its place: the learner's session served
        // a problem on arrival, so a refresh may reorder the ideas meanwhile.
        const cardCount = await page.locator(".progress-skill-card").count();
        for (let card = 0; card < cardCount; card++) {
          const target = page.locator(".progress-skill-card").nth(card);
          const id = await target.getAttribute("data-progress-skill");
          await target.click();
          const bounds = await page
            .locator(".progress-detail-content")
            .evaluate((e) => ({
              height: e.clientHeight,
              scroll: e.scrollHeight,
            }));
          if (strict && bounds.scroll > bounds.height + 2)
            await page.screenshot({
              path: new URL(`detail-overflow-${size.width}-${id}.png`, dir)
                .pathname,
            });
          if (!strict) await assertPhoneLandscapeSmoke(page, `${id} detail`);
          else
            assert.ok(
              bounds.scroll <= bounds.height + 2,
              `${id} ${size.width} detail: ${JSON.stringify(bounds)}`,
            );
          await page.getByRole("button", { name: /All ideas/ }).click();
        }
        const next = page.getByRole("button", {
          name: "Next ideas",
          exact: true,
        });
        if (await next.isDisabled()) break;
        await next.click();
      }
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Practiced", exact: true }).click();
  await choose(page.getByRole("button", { name: "Math area" }), "number");
  await page.locator('[data-progress-skill="count-to-20"]').click();
  await page.getByRole("button", { name: "About practice history" }).click();
  await page.getByRole("heading", { name: "Reading your practice" }).waitFor();
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () =>
      document.activeElement?.getAttribute("aria-label") ===
      "About practice history",
  );
  await page
    .getByRole("button", { name: "Open related book", exact: true })
    .click();
  await page
    .getByRole("main", { name: "Number Builders", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Close book", exact: true }).click();
  await page.waitForFunction(
    () =>
      document.activeElement?.getAttribute("data-book-id") ===
      "number-builders",
  );
  assert.equal(new URL(page.url()).pathname, "/progress/skills/count-to-20");
  const batchPromise = page.waitForResponse(
    (r) => r.url().endsWith("/batches") && r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Try one problem", exact: true })
    .click();
  const batch = await (await batchPromise).json();
  assert.equal(batch.problems.length, 1);
  const problem = batch.problems[0];
  assert.equal(problem.skillId, "count-to-20");
  await returnToHistory(page);
  assert.equal(new URL(page.url()).pathname, "/progress/skills/count-to-20");
  await page
    .getByRole("button", { name: "Open related book", exact: true })
    .click();
  await page
    .getByRole("main", { name: "Number Builders", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Close book", exact: true }).click();
  await resume(page);
  // Answered right through the controls it was served with: count-objects
  // asks for a typed count or, in its standard-parts tasks, a choice.
  const shown = await preparePracticeAnswer(page, true);
  assert.equal(shown.problem.id, problem.id);
  // The next problem is planned as soon as the answer is recorded.
  const mixPromise = page.waitForResponse(
    (r) => r.url().endsWith("/batches") && r.request().method() === "POST",
  );
  await shown.submit();
  await page
    .locator(".feedback")
    .filter({ hasText: /with (a hint|the lesson)/i })
    .waitFor();
  assert.match(
    await page.locator(".feedback").innerText(),
    /with (a hint|the lesson)/i,
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Next/ }).click();
  const mixResponse = await mixPromise;
  assert.equal(mixResponse.request().postDataJSON().templateId, undefined);
  assert.equal((await mixResponse.json()).problems.length, 1);
  await returnToHistory(page);
  await page
    .locator(".progress-counts strong")
    .first()
    .filter({ hasText: "6" })
    .waitFor();
  assert.equal(
    await page.locator(".progress-counts strong").nth(1).innerText(),
    "5",
  );

  await page.route("**/progress", (route) =>
    route.fulfill({
      status: 503,
      json: { error: "History temporarily unavailable" },
    }),
  );
  await returnToHistory(page);
  await page
    .getByRole("alert")
    .filter({ hasText: "History temporarily unavailable" })
    .waitFor();
  assert.match(
    await page.getByRole("alert").innerText(),
    /Showing history from/,
  );
  await page.unroute("**/progress");
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await page.getByRole("alert").waitFor({ state: "hidden" });

  // A superseded failed refresh must not cover a newer successful snapshot.
  let releaseOld!: () => void, sawOld!: () => void;
  const oldWait = new Promise<void>((resolve) => (releaseOld = resolve));
  const oldStarted = new Promise<void>((resolve) => (sawOld = resolve));
  let refreshRequests = 0;
  await page.route("**/progress", async (route) => {
    if (++refreshRequests === 1) {
      sawOld();
      await oldWait;
      await route.fulfill({
        status: 503,
        json: { error: "Superseded refresh" },
      });
    } else await route.continue();
  });
  await returnToHistory(page);
  await oldStarted;
  await returnToHistory(page);
  await page.locator('.progress-workspace[aria-busy="false"]').waitFor();
  assert.ok(
    refreshRequests >= 2,
    "a new refresh completes while the old request is held",
  );
  const currentCounts = await page.locator(".progress-counts").innerText();
  assert.equal(await page.getByRole("alert").count(), 0);
  const staleFailure = page.waitForResponse(
    (response) =>
      response.url().endsWith("/progress") && response.status() === 503,
  );
  releaseOld();
  await (await staleFailure).finished();
  await page.unrouteAll({ behavior: "wait" });
  assert.equal(await page.getByRole("alert").count(), 0);
  assert.equal(
    await page.locator(".progress-counts").innerText(),
    currentCounts,
  );

  // Obsolete failures and license redirects cannot replace the chosen screen.
  for (const failure of [
    { status: 503, error: "Obsolete practice request" },
    { status: 403, error: "A license is required" },
  ]) {
    let releaseBatch!: () => void, sawBatch!: () => void;
    const batchWait = new Promise<void>((resolve) => (releaseBatch = resolve));
    const batchStarted = new Promise<void>((resolve) => (sawBatch = resolve));
    await page.route("**/batches", async (route) => {
      sawBatch();
      await batchWait;
      await route.fulfill({
        status: failure.status,
        json: { error: failure.error },
      });
    });
    await page
      .getByRole("button", { name: "Try one problem", exact: true })
      .click();
    await batchStarted;
    // The learner moves on, by the menu, to their record (practice shows
    // no tabs; its way out is the menu).
    await navigateApp(page, "Progress");
    const obsoleteBatch = page.waitForResponse(
      (response) =>
        response.url().endsWith("/batches") &&
        response.status() === failure.status,
    );
    releaseBatch();
    await (await obsoleteBatch).finished();
    await page.unrouteAll({ behavior: "wait" });
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    assert.equal(await page.getByRole("alert").count(), 0, failure.error);
    // The late answer never pulls them back into practice.
    assert.equal(new URL(page.url()).pathname, "/overview", failure.error);
    await returnToHistory(page);
  }

  // Returning after an orientation change retains the selected card and keyboard focus.
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole("button", { name: /All ideas/ }).click();
  await page.waitForFunction(
    () =>
      document.activeElement?.getAttribute("data-progress-skill") ===
      "count-to-20",
  );
  // Unbound skills retain the reference-lesson route and its return focus.
  await choose(page.getByRole("button", { name: "Math area" }), "data");
  await page.locator('[data-progress-skill="statistics-mean"]').click();
  await page
    .getByRole("button", { name: "Read the lesson", exact: true })
    .click();
  await page.getByRole("button", { name: "Your idea", exact: false }).click();
  await page.waitForFunction(
    () =>
      document.activeElement?.getAttribute("data-progress-lesson") ===
      "statistics-mean",
  );
  await page.getByRole("button", { name: /All ideas/ }).click();
  await choose(page.getByRole("button", { name: "Math area" }), "fractions");
  await page.locator('[data-progress-skill="fraction-equivalence"]').click();
  await page
    .getByRole("button", { name: "Open related book", exact: true })
    .click();
  await page.getByRole("button", { name: "Close book", exact: true }).click();
  await page.waitForFunction(
    () =>
      document.activeElement?.getAttribute("data-book-id") ===
      "fraction-field-guide",
  );
  // Capability-gated books must also open from an idea and restore its action.
  await page.getByRole("button", { name: /All ideas/ }).click();
  await choose(page.getByRole("button", { name: "Math area" }), "algebra");
  await page.locator('[data-progress-skill="linear-equations"]').click();
  await page
    .getByRole("button", { name: "Open related book", exact: true })
    .click();
  await page
    .getByRole("main", { name: "Balance and Change", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Close book", exact: true }).click();
  await page.waitForFunction(
    () =>
      document.activeElement?.getAttribute("data-book-id") ===
      "balance-and-change",
  );

  // An old learner's completed response cannot repaint a newly selected learner.
  let release!: () => void, captured!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  const started = new Promise<void>((resolve) => (captured = resolve));
  await page.route(`**/learners/${learner.id}/progress`, async (route) => {
    const response = await route.fetch();
    captured();
    await held;
    await route.fulfill({ response });
  });
  await returnToHistory(page);
  await started;
  // The device goes back to the parent and on to the other child.
  await progressOf(page, fresh.id);
  await page.getByRole("heading", { name: "None yet", exact: true }).waitFor();
  release();
  await page.unrouteAll({ behavior: "wait" });
  assert.equal(await page.locator(".progress-skill-card").count(), 0);

  // Text enlargement preserves access to every action without horizontal clipping.
  await progressOf(page, learner.id);
  await page.locator(".progress-skill-card").first().waitFor();
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await choose(page.getByRole("button", { name: "Math area" }), "number");
  await page.locator('[data-progress-skill="count-to-20"]').click();
  await page.getByRole("button", { name: "About practice history" }).click();
  await page
    .getByRole("button", { name: "Back to your idea", exact: true })
    .click();
  await page.screenshot({ path: new URL("large-text-320.png", dir).pathname });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.ok(
    await page
      .getByRole("button", { name: "Try one problem", exact: true })
      .isVisible(),
  );
  const largeAction = page.getByRole("button", {
    name: "Try one problem",
    exact: true,
  });
  await largeAction.scrollIntoViewIfNeeded();
  assert.ok(
    await largeAction.evaluate((e) => {
      const r = e.getBoundingClientRect();
      return (
        r.left >= 0 &&
        r.right <= innerWidth &&
        r.top >= 0 &&
        r.bottom <= innerHeight
      );
    }),
  );
  await page.screenshot({
    path: new URL("large-text-actions-320.png", dir).pathname,
  });
  assert.deepEqual(errors, []);
  console.log(
    "Progress geometry, lesson assistance, mixed continuation, book return, retry, stale responses, focus and enlarged text passed.",
  );
} finally {
  await browser.close();
  await vite.close();
  await app.close();
  await repository.pool.query(
    "DELETE FROM amp_learners WHERE id=ANY($1::text[])",
    [[learner.id, fresh.id]],
  );
  await repository.close();
}
