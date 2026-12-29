import { secureChromium } from "../../amp/browser-security.mjs";
import assert from "node:assert/strict";
import { guidedFundingFixture as fundingFixture } from "../tests/funding-fixture.js";
import { commandFixture } from "../tests/command-fixture.js";
import { resolve } from "node:path";
import { buildSite } from "../src/build.js";
import { configSchema } from "../src/config.js";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium as rawChromium } from "playwright";
const chromium = secureChromium(rawChromium);
import AxeBuilder from "@axe-core/playwright";
import lighthouse from "lighthouse";
import { launch } from "chrome-launcher";
import { startServer } from "./server.js";
import { verifyFromGames } from "./verify-from-games.js";
import { routes as paths } from "../src/pages.js";
import { ampSite } from "../src/retired.js";
// AMP's site, where a retired page sends its reader, is not asked for anything here.
const ampStub = { contentType: "text/html", body: "<!doctype html><title>AMP</title><h1>AMP</h1>" };
await mkdir("artifacts", { recursive: true });
const { server, url } = await startServer();
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
let production: Awaited<ReturnType<typeof startServer>> | undefined;
try {
  browser = await chromium.launch();
  const checkedLinks = new Set<string>();
  const representative = new Set(["/", "/amp/", "/corpan/", "/apps/", "/workbooks/", "/workbooks/grade-3/", "/tutors/", "/personalized-workbooks/", "/plans/", "/amp/how-it-works/", "/philosophy/guided-discovery/"]);
  for (const width of [320, 390, 768, 1280]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    for (const path of paths) {
      assert.equal((await page.goto(url + path))?.status(), 200);
      assert.equal(await page.locator("h1").count(), 1);
      assert.deepEqual(await page.locator('a[href^="https://"],a[href^="http://"],a[href^="//"]').evaluateAll(links => links.filter(link => link instanceof HTMLAnchorElement && new URL(link.href).origin !== "https://corpora.inc" && (link.target !== "_blank" || !link.relList.contains("noopener"))).map(link => link.getAttribute("href"))), [], `External links must open safely in a new tab: ${path}`);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        `Horizontal overflow ${path} at ${width}`,
      );
      if(width===320 || representative.has(path)) {
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      assert.deepEqual(
        results.violations.map((v) => ({
          id: v.id,
          nodes: v.nodes.map((n) => n.target),
        })),
        [],
        `${path} ${width} accessibility`,
      );
      }
      if (
        representative.has(path) ||
        path === "/" ||
        path === "/amp/" ||
        path === "/schools/" ||
        path === "/amp/how-it-works/" ||
        path === "/philosophy/guided-discovery/" ||
        path === "/legal/privacy/"
      ) {
        await page.locator("img").evaluateAll(async nodes=>{await Promise.all(nodes.map(async image=>{if(image instanceof HTMLImageElement){image.loading="eager"; await image.decode();}}));});
        await page.screenshot({
          path: `artifacts/${path === "/" ? "home" : path === "/amp/" ? "amp" : path === "/schools/" ? "schools" : path.replaceAll("/", "-")}-${width}.png`,
          fullPage: true,
        });
      }
      const links = await page
        .locator('a[href^="/"]')
        .evaluateAll((nodes) => [
          ...new Set(nodes.map((n) => n.getAttribute("href")!.split("#")[0]!)),
        ]);
      for (const link of links.filter(Boolean)) {
        if(checkedLinks.has(link)) continue;
        checkedLinks.add(link);
        assert.equal(
          (await page.request.get(url + link)).status(),
          200,
          `Broken link ${link}`,
        );
      }
    }
    // A retired page sends its reader on with the query it came with: to AMP's
    // site, or to a page here, where the section named is kept.
    await context.route(`${ampSite}/**`, (route) => route.fulfill(ampStub));
    for (const [old, now] of [["/compare/amp-vs-ctcmath/", "/versus/ctcmath"], ["/videos/count-objects/", "/films/count-objects"], ["/learn/area/", "/pathways/rectangle-area"], ["/grades/3/", "/worksheets/3rd-grade"]]) {
      await page.goto(`${url}${old}?utm_source=alias-check`);
      await page.waitForURL(`${ampSite}${now}?utm_source=alias-check`);
    }
    await page.goto(`${url}/resources/?utm_source=alias-check#grade-3`);
    await page.waitForURL(`${url}/workbooks/?utm_source=alias-check#grade-3`);
    await page.locator("#grade-3").waitFor();
    // A tab from AMP's free games hands its mark to AMP's site, from the
    // address it opens and from any retired address after it.
    const games = await context.newPage();
    await games.goto(`${url}/compare/?utm_source=alias-check#from-games`);
    await games.waitForURL(`${ampSite}/versus?utm_source=alias-check#from-games`);
    await games.goto(`${url}/lessons/#grade-3`);
    await games.waitForURL(`${ampSite}/pathways#from-games`);
    await games.close();
    for (const fragment of ["understanding", "paper"]) {
      await page.goto(`${url}/how-it-works/?utm_source=alias-check#${fragment}`);
      await page.waitForURL(`${url}/amp/how-it-works/?utm_source=alias-check#${fragment}`);
      await page.locator(`#${fragment}`).waitFor();
    }
    const paper = page.locator("#paper");
    assert.equal(await paper.locator(".article-gallery img").count(), 2);
    assert.equal(await paper.locator('a[href="/personalized-workbooks/"]').count(), 1);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await paper.locator("img").evaluateAll(async images => { await Promise.all(images.map(image => (image as HTMLImageElement).decode())); });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await paper.screenshot({ path: `artifacts/workbook-gallery-${colorScheme}-${width}.png` });
    }
    await page.emulateMedia({ colorScheme: "light" });
    // AMP's page has the sample problem; the home page has the company's menu.
    await page.goto(url + "/amp/");
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(":focus").innerText(), "Skip to content");
    await page.keyboard.press("Enter");
    await page.locator(".solution summary").first().focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.locator(".solution[open]").count(), 1);
    await page.goto(url);
    if (width <= 900) {
      // A narrow window folds the header's links into one menu.
      await page.locator(".site-menu summary").focus();
      await page.keyboard.press("Enter");
      const menu = await page.locator(".site-menu-links").boundingBox();
      assert.ok(menu && menu.x >= 0 && menu.x + menu.width <= width, `Menu clipped at ${width}`);
      await page.keyboard.press("Tab");
      assert.equal(await page.locator(":focus").getAttribute("href"), "/amp/");
    } else {
      assert.equal(await page.locator(".site-menu").isVisible(), false);
      assert.equal(await page.locator('.site-header nav > a[href="/amp/"]').isVisible(), true);
    }
    await page.goto(url + "/samples/");
    await page.emulateMedia({ media: "print" });
    if (width === 1280)
      await page.pdf({
        path: "artifacts/sample.pdf",
        format: "A4",
        printBackground: true,
      });
    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log(
    `All ${paths.length} pages: 320/390/768/1280, no overflow, axe violations, broken internal links, or console errors. Keyboard solution reveal and printable PDF passed.`,
  );
  const noScript = await browser.newContext({ javaScriptEnabled: false });
  const noScriptPage = await noScript.newPage();
  await noScriptPage.goto(url + "/how-it-works/");
  await noScriptPage.waitForURL(url + "/amp/how-it-works/");
  assert.equal(await noScriptPage.locator("h1").innerText(), "You put in the time. AMP does the rest.");
  await noScript.route(`${ampSite}/**`, (route) => route.fulfill(ampStub));
  await noScriptPage.goto(url + "/compare/amp-vs-ixl/");
  await noScriptPage.waitForURL(`${ampSite}/versus/ixl`);
  await noScript.close();
  // Synthetic production configuration exercises indexing, contacts, prices and
  // state guidance without a merchant credential or real commercial data.
  await buildSite(
    configSchema.parse({
      mode: "production",
      siteUrl: "https://www.example.invalid",
      appUrl: "https://app.example.invalid",
      supportEmail: "support@example.invalid",
      legalReviewed: true,
      operator: {
        legalName: "Synthetic test operator",
        postalAddress: "Synthetic test address",
        telephone: "Synthetic test telephone",
      },
      privacy: {
        retention: "Synthetic retention fixture, not a public policy.",
        placementBasis:
          "Synthetic fixture only; no legal basis for collecting real data is asserted.",
        providers: [
          {
            name: "Synthetic provider",
            purpose: "Test rendering only.",
            retention: "Synthetic test duration.",
          },
        ],
      },
      plans: [
        { interval: "year", amountMinor: 1234, currency: "USD", renews: false },
        { interval: "month", amountMinor: 234, currency: "USD", renews: true },
      ],
      command: commandFixture,
      funding: [fundingFixture, { ...fundingFixture, state: "AR", kind: "classwallet-direct-pay",
        page: { ...fundingFixture.page, slug: "arkansas-efa",
          presentation: { ...fundingFixture.page.presentation, invoiceForm: "arkansas-efa" } } }, { ...fundingFixture, state: "AZ", kind: "classwallet-direct-pay", page: { ...fundingFixture.page, slug: "arizona-esa", presentation: { ...fundingFixture.page.presentation, invoiceForm: "arizona-esa" } } }, { ...fundingFixture, state: "NH", program: "New Hampshire EFA", kind: "classwallet-direct-pay", page: { ...fundingFixture.page, slug: "new-hampshire-efa", presentation: { ...fundingFixture.page.presentation, invoiceForm: "new-hampshire-efa" } } }],
    }),
    "artifacts/production",
  );
  production = await startServer(resolve("artifacts/production"));
  const fixtureContext = await browser.newContext({
    viewport: { width: 320, height: 900 },
  });
  const fixturePage = await fixtureContext.newPage();
  for (const path of [
    "/",
    "/amp/",
    "/apps/",
    "/esa/",
    "/esa/synthetic-program/",
    "/schools/",
    "/command/",
    "/legal/privacy/",
  ]) {
    await fixturePage.goto(production.url + path);
    assert.ok(
      await fixturePage.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `Configured layout overflow ${path}`,
    );
    const result = await new AxeBuilder({ page: fixturePage })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    assert.equal(
      result.violations.length,
      0,
      `Configured accessibility ${path}`,
    );
  }
  // One look on every page: the same ground, ink, typeface, measure and
  // header, whichever product the page is about.
  for (const width of [320, 375, 390, 430, 768, 1280, 1548]) {
    await fixturePage.setViewportSize({ width, height: 900 });
    const shells: Record<string, string> = {};
    for (const path of ["/", "/amp/", "/command/", "/apps/", "/plans/", "/workbooks/", "/esa/", "/amp/how-it-works/", "/legal/privacy/"]) {
      await fixturePage.goto(production.url + path);
      // A string, so the build tool adds nothing the page does not have.
      shells[path] = (await fixturePage.evaluate(`(() => {
        const style = (selector) => getComputedStyle(document.querySelector(selector));
        const box = (selector) => document.querySelector(selector).getBoundingClientRect();
        const header = box(".site-header"), brand = box(".site-header .brand"), action = box(".site-header .button");
        return JSON.stringify({
          ground: style("body").backgroundColor,
          ink: style("body").color,
          face: style("body").fontFamily,
          headline: [style("h1").fontFamily, style("h1").fontWeight, style("h1").color],
          button: [style(".site-header .button").backgroundColor, style(".site-header .button").color, Math.round(action.height)],
          links: [style(".site-header .brand").color, style(".site-header nav a").color],
          header: [Math.round(header.top), Math.round(header.height), Math.round(brand.left), Math.round(brand.top), Math.round(innerWidth - action.right), Math.round(action.top), Math.round(action.width), Math.round(box(".site-header nav").left)],
        });
      })()`)) as string;
    }
    for (const [path, shell] of Object.entries(shells)) assert.equal(shell, shells["/"], `${path} at ${width} does not wear the home page's shell`);
  }
  // Corpora Command's page is scanned at every width; and each picture has
  // the shape its place was given, so none moves the page.
  for (const width of [320, 390, 768, 1280]) {
    await fixturePage.setViewportSize({ width, height: 900 });
    await fixturePage.goto(production.url + "/command/");
    assert.ok(await fixturePage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Command overflow at ${width}`);
    assert.deepEqual((await new AxeBuilder({ page: fixturePage }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map(v => v.id), [], `Command accessibility at ${width}`);
    assert.equal((await fixturePage.locator(".site-header .button").innerText()).includes("Ask about an order"), true);
    const misshapen = await fixturePage.locator(".command-screen img").evaluateAll(async images => {
      const wrong: string[] = [];
      for (const image of images as HTMLImageElement[]) {
        image.loading = "eager";
        await image.decode();
        if (Math.abs(image.naturalWidth / image.naturalHeight - image.clientWidth / image.clientHeight) > 0.01) wrong.push(image.currentSrc);
      }
      return wrong;
    });
    assert.deepEqual(misshapen, [], `Command pictures at ${width}`);
  }
  for (const width of [320, 390, 1280]) {
    await fixturePage.setViewportSize({ width, height: 900 });
    await fixturePage.goto(production.url + "/esa/synthetic-program/");
    const action = fixturePage.locator(".funding-intro .funding-actions .button");
    const href = new URL((await action.getAttribute("href"))!);
    assert.equal(href.protocol, "mailto:");
    assert.equal(
      href.searchParams.get("subject"),
      "Curriculum invoice & purchase question",
    );
    assert.ok(
      await fixturePage.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.equal(
      (
        await new AxeBuilder({ page: fixturePage })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze()
      ).violations.length,
      0,
    );
    await fixturePage.screenshot({
      path: `artifacts/funding-guided-${width}.png`,
      fullPage: true,
    });
  }
  for (const slug of ["arkansas-efa", "arizona-esa", "new-hampshire-efa"]) for (const width of [320, 390, 768, 1280]) {
    await fixturePage.setViewportSize({ width, height: 900 });
    await fixturePage.goto(production.url + `/esa/${slug}/`);
    const proof = fixturePage.locator(".funding-product-proof");
    await proof.getByText("See what your child gets.", { exact: true }).waitFor();
    const assessment = new URL((await proof.getByRole("link", { name: "Start your free assessment" }).getAttribute("href"))!);
    assert.equal(assessment.pathname, "/try");
    assert.equal(assessment.searchParams.get("program"), slug === "arkansas-efa" ? "ar-efa" : slug === "arizona-esa" ? "az-esa" : "nh-efa");
    await proof.locator(".solution summary").focus();
    await fixturePage.keyboard.press("Enter");
    assert.equal(await proof.locator(".solution[open]").count(), 1);
    assert.equal((await new AxeBuilder({ page: fixturePage }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations.length, 0);
    await proof.screenshot({ path: `artifacts/funding-proof-${slug}-${width}.png` });
    const action = fixturePage.locator(".funding-intro .funding-actions .button");
    assert.ok((await action.textContent())?.includes("Create your invoice"));
    const destination = new URL((await action.getAttribute("href"))!);
    assert.equal(destination.pathname, `/invoice/${slug}`);
    assert.equal(destination.protocol, "https:");
    assert.ok(await fixturePage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await fixturePage.context().route(destination.href, route => route.fulfill({ contentType: "text/html", body: '<!doctype html><html><body><label>Student name<input></label><button>Download invoice</button></body></html>' }));
    assert.equal(await action.getAttribute("target"), "_blank");
    const [invoiceTab] = await Promise.all([fixturePage.waitForEvent("popup"), action.click()]);
    await invoiceTab.getByRole("button", { name: "Download invoice" }).waitFor();
    assert.equal(await invoiceTab.evaluate(() => window.opener), null);
    assert.equal(fixturePage.url(), production.url + `/esa/${slug}/`);
    assert.equal(await fixturePage.locator("[data-invoice-dialog][open]").count(), 0);
    await invoiceTab.screenshot({ path: `artifacts/invoice-form-${slug}-${width}.png` });
    await invoiceTab.close();
    assert.equal(await action.evaluate(el => el === document.activeElement), true);
  }
  await fixturePage.goto(production.url + "/schools/");
  const inquiry = new URL(
    (await fixturePage
      .getByRole("link", { name: "Ask about school licenses" })
      .getAttribute("href"))!,
  );
  assert.equal(inquiry.protocol, "mailto:");
  assert.equal(
    inquiry.searchParams.get("subject"),
    "AMP Mathematics school inquiry",
  );
  assert.ok(
    inquiry.searchParams
      .get("body")
      ?.includes("Approximate number of learners:"),
  );
  assert.ok(
    inquiry.searchParams
      .get("body")
      ?.includes("Please do not include student names or records."),
  );
  await fixturePage.goto(production.url + "/amp/");
  assert.equal(await fixturePage.locator(".plan").count(), 2);
  assert.match(await fixturePage.locator("#plans").innerText(), /\$12.34/);
  assert.equal(
    await fixturePage.locator(".site-header .button").getAttribute("href"),
    "https://app.example.invalid",
  );
  await fixturePage.goto(production.url + "/esa/");
  assert.match(
    await fixturePage.locator("#state-AZ").innerText(),
    /Synthetic education funding program/,
  );
  for (const width of [320, 390, 1280]) {
    await fixturePage.setViewportSize({ width, height: 900 });
    await fixturePage.goto(production.url + "/esa/synthetic-program/");
    assert.equal(await fixturePage.locator("h1").count(), 1);
    assert.ok(
      await fixturePage.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.equal(
      (
        await new AxeBuilder({ page: fixturePage })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze()
      ).violations.length,
      0,
    );
    await fixturePage.screenshot({
      path: `artifacts/program-${width}.png`,
      fullPage: true,
    });
  }
  await fixtureContext.close();
  await verifyFromGames(browser, production.url);
  const chrome = await launch({
    chromePath: chromium.executablePath(),
    chromeFlags: ["--headless"],
  });
  try {
    for (const path of ["/", "/amp/"]) {
      const report = await lighthouse(production.url + path, {
        port: chrome.port,
        output: "json",
        onlyCategories: [
          "performance",
          "accessibility",
          "best-practices",
          "seo",
        ],
        logLevel: "error",
      });
      assert.ok(report);
      const scores = Object.fromEntries(
        Object.entries(report.lhr.categories).map(([key, value]) => [
          key,
          Math.round((value.score ?? 0) * 100),
        ]),
      );
      await writeFile(
        `artifacts/lighthouse-${path === "/" ? "home" : path === "/amp/" ? "amp" : "privacy"}.json`,
        JSON.stringify(report.lhr, null, 2),
      );
      // Scores are evidence, not a speed-dependent required status check.
      // Deterministic axe, overflow, keyboard and link checks above remain gates.
      if (Object.values(scores).some((score) => score < 95))
        console.warn(`Lighthouse target below 95: ${JSON.stringify(scores)}`);
      console.log(
        `Lighthouse ${path}: ${JSON.stringify(scores)} (synthetic production configuration)`,
      );
    }
  } finally {
    await chrome.kill();
  }
} finally {
  if (production)
    await new Promise<void>((resolve) =>
      production!.server.close(() => resolve()),
    );
  await browser?.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
}
