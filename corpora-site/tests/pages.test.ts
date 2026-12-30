import assert from "node:assert/strict";
import test from "node:test";
import React, { renderToStaticMarkup } from "../src/react.js";
const { createElement } = React;
import { FractionPracticeFigure } from "../../amp/src/web/FractionPracticeFigure.js";
import { Page, routesFor } from "../src/pages.js";
import { configSchema } from "../src/config.js";
import { product } from "../src/product.js";
import { levelGuide, levels, skillsFor } from "../src/resources/catalog.js";
import { apps, corpan } from "../src/apps.js";
import { exact, figures, under } from "../src/figures.js";
import { readdirSync } from "node:fs";
import { commandFixture } from "./command-fixture.js";
import { guidedFundingFixture } from "./funding-fixture.js";
import { ico } from "../src/icons.js";
import { title } from "../src/pages.js";
import { dataUse, effectiveLabel } from "../../amp/src/policy/data-use.js";
import { report, researchPage } from "../../amp/src/research/report.js";
import { collaborators } from "../src/research.js";
import { partnerEmail } from "../src/page-copy.js";
test("pages encode configured content and keep scripts first-party", () => {
  const config = configSchema.parse({
    operator: {
      legalName: '<img src=x onerror="alert(1)">',
      postalAddress: "Example address",
      telephone: "Example phone",
    },
  });
  const html = renderToStaticMarkup(
    createElement(Page, { route: "/legal/terms/", config }),
  );
  assert.ok(html.includes("&lt;img"));
  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("Draft for counsel review"));
  assert.ok(
    html.includes("a particular learning result, grade placement or test"),
  );
  assert.ok(!html.includes("complete grade-level coverage"));
  assert.ok(html.includes('name="robots" content="noindex, nofollow"'));
  assert.ok(!html.includes("<script"));
});
test("the AMP page claims the complete curriculum and shows its size from the catalog", () => {
  assert.ok(product.summary.templatesPresent > 0);
  const html = renderToStaticMarkup(
    createElement(Page, { route: "/amp/", config: configSchema.parse({}) }),
  );
  assert.ok(
    html.includes("A complete math curriculum, from counting to precalculus."),
  );
  assert.ok(html.includes(`more than</small> ${figures.problemTypes}`));
  // The levels list accounts for every skill that has problems.
  assert.equal(
    levels.reduce((sum, level) => sum + skillsFor(level).length, 0),
    product.skillsWithProblems,
  );
  for (const level of levels) assert.ok(html.includes(`href="${levelGuide(level)}"`));
  assert.ok(
    html.includes('id="coverage"'),
    "legal and funding pages link to this anchor",
  );
  assert.ok(html.includes("katex-mathml"));
  assert.ok(!html.includes("choiceFeedback"));
});

test("the home page and navigation show every product", () => {
  const config = configSchema.parse({
    supportEmail: "support@example.test",
    command: commandFixture,
  });
  const html = renderToStaticMarkup(createElement(Page, { route: "/", config }));
  const main = html.split("<main")[1]!.split("</main>")[0]!;
  const header = html.split("<header")[1]!.split("</header>")[0]!;
  for (const path of ["/amp/", "/corpan/", "/command/"])
    assert.ok(main.includes(`href="${path}"`), path);
  // The header names the two largest products and the page that lists the rest.
  for (const path of ["/amp/", "/command/", "/apps/"])
    assert.ok(header.includes(`href="${path}"`), path);
  // "Work with us" reaches the founder, not the support queue.
  const close = main.split('id="work-with-us"')[1]!;
  assert.ok(close.includes(`href="mailto:${partnerEmail}"`));
  assert.ok(!close.includes("support@example.test"));
});

test("the research page repeats AMP's published studies and names nobody who has not agreed", () => {
  const config = configSchema.parse({ supportEmail: "support@example.test", appUrl: "https://amp.example.test/" });
  const html = renderToStaticMarkup(createElement(Page, { route: "/research/", config }));
  const main = html.split("<main")[1]!.split("</main>")[0]!;
  const header = html.split("<header")[1]!.split("</header>")[0]!;
  // The header's link leads here from every page, and this page speaks for the company.
  assert.ok(header.includes('href="/research/"'));
  assert.ok(header.includes("<span>Work with us</span>"));
  // The studies and the report are AMP's own account of them, word for word.
  for (const phase of researchPage.testing.phases)
    assert.ok(main.includes(phase.name) && main.includes(phase.what.replaceAll("’", "’")), phase.name);
  assert.ok(main.includes(`href="https://amp.example.test${report.pdf}"`));
  assert.ok(main.includes('href="https://amp.example.test/research/pilot"'));
  // A collaborator is named only from the list of those who agreed.
  assert.equal(collaborators.length, 0);
  assert.ok(main.includes("Each is named here once they have agreed to be."));
  for (const name of collaborators) assert.ok(main.includes(name.name));
});

test("no page states an exact count of anything that grows", () => {
  const config = configSchema.parse({ supportEmail: "support@example.test", appUrl: "https://amp.example.test/", command: commandFixture });
  // A floor is under the count and round, so it stays true as the product grows.
  for (const [name, value] of Object.entries(exact)) {
    assert.ok(under(value) < value, name);
    assert.equal(under(value) % (value > 20 ? 10 : 1), 0, name);
  }
  for (const [value, floor] of [[423, 400], [450, 400], [470, 450], [1_617, 1_600], [51, 50], [540_000, 500_000]] as const)
    assert.equal(under(value), floor);
  const counted = (["skills", "problemTypes", "films", "characters", "atlasArticles", "atlasQuestions", "commandChapters"] as const)
    .map((name) => exact[name].toLocaleString("en-US"));
  for (const route of routesFor(config)) {
    const html = renderToStaticMarkup(createElement(Page, { route, config }));
    const seen = (html.match(/<main.*<\/main>/s)?.[0] ?? "")
      .replace(/<(script|style|svg)[^>]*>.*?<\/\1>/gs, " ")
      .replace(/<[^>]*>/g, " ");
    for (const figure of counted)
      assert.ok(!new RegExp(`(?<![\\d,.$])${figure}(?![\\d,])`).test(seen), `${figure} on ${route}`);
    assert.ok(!/\b(?:\d+|eight|thirteen) games\b/i.test(seen), `a count of games on ${route}`);
  }
  // The home page and Corpora Command's own page give the same floors.
  const page = (route: string) => renderToStaticMarkup(createElement(Page, { route, config }));
  for (const figure of [figures.commandChapters, figures.commandItems])
    for (const route of ["/", "/command/"]) assert.ok(page(route).includes(figure), `${figure} on ${route}`);
});

test("the apps page links each app to the stores it ships in", () => {
  const html = renderToStaticMarkup(
    createElement(Page, { route: "/apps/", config: configSchema.parse({}) }),
  );
  for (const app of apps)
    for (const { link } of app.platforms)
      assert.ok(html.includes(link.replaceAll("&", "&amp;")), link);
  assert.deepEqual(corpan.platforms.map((p) => p.name), ["iOS", "Android"]);
  // The experiments are listed at the workshop, which this page ends on.
  assert.ok(html.includes('href="https://encorpora.io/"'));
  for (const elsewhere of ["Yìjīng", "PaKO"]) assert.ok(!html.includes(elsewhere), elsewhere);
});

test("Corpán's language claim holds for the locales it ships", () => {
  const locales = readdirSync(
    new URL("../../corpan/corpan-app/public/locales", import.meta.url),
    { withFileTypes: true },
  ).filter((entry) => entry.isDirectory());
  const languages = new Set(locales.map(({ name }) => name.split("-")[0]));
  assert.ok(languages.size > 50, `${languages.size} languages`);
});

test("marketing pages never undersell AMP (#1996); legal pages are exempt", () => {
  const config = configSchema.parse({
    funding: [
      {
        ...guidedFundingFixture,
        kind: "classwallet-direct-pay",
        page: { ...guidedFundingFixture.page, slug: "arkansas-efa" },
      },
    ],
  });
  const marketing = routesFor(config).filter(
    (route) => !route.startsWith("/legal/"),
  );
  assert.ok(marketing.includes("/esa/arkansas-efa/"));
  for (const route of marketing) {
    const html = renderToStaticMarkup(createElement(Page, { route, config }));
    for (const retired of [
      "not a complete",
      "selected skills",
      "cannot prove",
      "not a placement",
      "not an assessment",
      "Catalog inventory and limitations",
      "Coverage, stated precisely",
    ])
      assert.ok(!html.includes(retired), `${route} says "${retired}"`);
  }
});

test("shared AMP figures with hooks use the renderer's React runtime", () => {
  const html = renderToStaticMarkup(
    createElement(FractionPracticeFigure, {
      figure: {
        kind: "rational-line",
        denominator: 4,
        maxWhole: 2,
        points: [{ numerator: 3, label: "P" }],
        unit: "one unit",
      },
    }),
  );
  assert.ok(html.includes("<svg"));
});

test("worksheet markup separates questions from the solution key", () => {
  const html = renderToStaticMarkup(
    createElement(Page, { route: "/samples/", config: configSchema.parse({}) }),
  );
  const questions = html
    .split('class="worksheet"')[1]!
    .split('class="answer-key"')[0]!;
  assert.ok(questions.includes("<svg"));
  assert.ok(!questions.includes("<details"));
  assert.ok(!questions.includes("Answer:"));
});

test("privacy distinguishes placement expiry from trial and event retention", () => {
  const html = renderToStaticMarkup(
    createElement(Page, {
      route: "/legal/privacy/",
      config: configSchema.parse({}),
    }),
  );
  assert.ok(html.includes("Trial milestones"));
  assert.ok(html.includes("random identifier, an event type, and a timestamp"));
  assert.ok(html.includes("90 days after creation"));
  assert.ok(html.includes("including trials saved into a family account"));
  assert.ok(html.includes("14-day cleanup"));
  assert.ok(!html.includes("does not automatically expire"));
  assert.ok(!html.includes("keeps this link until the learner is deleted"));
});

test("funding page titles fit search results without losing the program", () => {
  const titled = (program: string) => {
    const config = {
      funding: [{ program, page: { slug: "example-fund" } }],
    } as never;
    return title("/esa/example-fund/", config);
  };
  assert.equal(
    titled("Short Fund"),
    "Short Fund and AMP Mathematics · Corpora",
  );
  const medium = "A Program With A Name Of About Fifty Characters";
  assert.equal(titled(medium), `${medium} and AMP`);
  const long =
    "Florida Family Empowerment Scholarship for Students with Unique Abilities";
  assert.equal(titled(long), long);
});

test("the ICO header points at each embedded image", () => {
  const png = Buffer.from([1, 2, 3, 4]);
  const file = ico([
    { size: 16, png },
    { size: 32, png },
  ]);
  assert.equal(file.readUInt16LE(2), 1);
  assert.equal(file.readUInt16LE(4), 2);
  assert.equal(file[6], 16);
  assert.equal(file[22], 32);
  assert.equal(file.readUInt32LE(6 + 12), 6 + 32);
  assert.equal(file.readUInt32LE(22 + 12), 6 + 32 + 4);
});

test("the notice and terms carry the data-use policy, its date and its history", () => {
  const text = (route: string) =>
    renderToStaticMarkup(
      createElement(Page, { route, config: configSchema.parse({}) }),
    ).replaceAll("&#x27;", "'");
  const privacy = text("/legal/privacy/");
  for (const words of [
    dataUse.notice.heading,
    ...dataUse.notice.paragraphs,
    ...dataUse.notice.who.items,
    dataUse.notice.stop,
    effectiveLabel,
    dataUse.history,
  ])
    assert.ok(privacy.includes(words), words);
  assert.ok(
    privacy.indexOf(`<h2>${dataUse.notice.heading}`) <
      privacy.indexOf("<h2>Research study"),
  );
  const terms = text("/legal/terms/");
  for (const words of [dataUse.terms.paragraph, effectiveLabel])
    assert.ok(terms.includes(words), words);
});

test("the notice names the free games' one cookie and what a visit from them turns off", () => {
  const html = renderToStaticMarkup(
    createElement(Page, {
      route: "/legal/privacy/",
      config: configSchema.parse({}),
    }),
  );
  const section = html
    .split("<h2>Free games without an account</h2>")[1]!
    .split("<h2>")[0]!;
  // 16 CFR 312.4(d)(3): the operation the identifier serves, and the means
  // that keep it from any other use.
  assert.ok(section.includes("They set one cookie, named GCLB"));
  assert.ok(section.includes("We use it only for that routing."));
  assert.ok(section.includes("No cookie is written to the logs."));
  assert.ok(!section.includes("no cookies"));
  // The word from-games.ts looks for.
  assert.ok(section.includes("#from-games"));
});
