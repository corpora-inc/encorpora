import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import React, { renderToStaticMarkup } from "../src/react.js";
const { createElement } = React;
import { configSchema } from "../src/config.js";
import {
  bandEnds,
  commandPath,
  exampleCounts,
  firstOrder,
  licence,
} from "../src/command.js";
import { Page, routesFor, title } from "../src/pages.js";
import { cardSpec } from "../src/social-card.js";
import {
  commandScreens,
  screenFile,
  screenSizes,
  type ScreenId,
} from "../src/command-screens.js";
import { commandTheme, commandThemeCss } from "../src/command-theme.js";
import { commandFixture } from "./command-fixture.js";

const withList = configSchema.parse({
  supportEmail: "support@example.test",
  command: commandFixture,
});

test("the Command page exists only when its price list is configured", () => {
  assert.ok(!routesFor(configSchema.parse({})).includes(commandPath));
  assert.ok(routesFor(withList).includes(commandPath));
  const footer = renderToStaticMarkup(
    createElement(Page, { route: "/", config: configSchema.parse({}) }),
  );
  assert.ok(!footer.includes(commandPath));
});

test("every figure on the Command page comes from the configured list", () => {
  const html = renderToStaticMarkup(
    createElement(Page, { route: commandPath, config: withList }),
  );
  for (const shown of [
    "$2 per source page",
    "$9 per source page",
    "standard setup and your first modules, built once from up to 100 pages of your own material and 800 pages of public material",
    "$10,000: 200 learners, one year, your first 100 pages built into modules.",
    "$50 for each of the first 2,000 learners",
    "$40 for each of the next 3,000",
    "$20 for each learner beyond 5,000",
    "only to the learners in its band",
    "$10,000 a year minimum",
    "up to 200 learners",
    "200 learners: $10,000",
    "600 learners: $30,000",
    "1,000 learners: $50,000",
    "2,000 learners: $100,000",
    "5,000 learners: $220,000",
    "10,000 learners: $320,000",
    "counted once",
    "named on the",
    "2027 list prices",
    "February 2027",
    "No agency has reviewed or endorsed these modules",

    "a price list, not a contract",
    "databases, learning-system libraries and APIs",
    "hosting and a hosted model",
  ])
    assert.ok(html.includes(shown), shown);
  // A year at the minimum, and only the pages beyond those the first year includes:
  // 200 of 1,000 public pages, and 200 of 300 pages of the buyer's own.
  assert.equal(firstOrder(withList.command!, 1000, "open"), 1_040_000);
  assert.equal(firstOrder(withList.command!, 300, "private"), 1_180_000);
  assert.equal(firstOrder(withList.command!, 800, "open"), 1_000_000);
  assert.equal(firstOrder(withList.command!, 40, "private"), 1_000_000);
  assert.ok(
    html.includes("With one 1,000-page public manual: $10,400.") &&
      html.includes("With 300 pages of your own material: $11,800."),
  );
  assert.ok(
    !html.includes("maximum") &&
      !html.includes("per site") &&
      !html.includes("minimum, which covers up to 200 learners."),
  );
  // One set of nouns: modules and knowledge items.
  const words = html.replace(/<[^>]+>/g, " ");
  assert.ok(!/\bcourses?\b/i.test(words) && !/\bideas?\b/i.test(words));
  // Plain nouns: a model, a tutor, a search by words.
  assert.ok(!/\b(AI|RAG|semantic|by meaning)\b/i.test(words));
  assert.ok(!/(?<!knowledge )\bitems\b/i.test(words));
  // A purchasing limit is named only when the list carries one and both orders fall under it.
  assert.ok(!html.includes("contracting office"));
  const limited = (amountMinor: number) =>
    renderToStaticMarkup(
      createElement(Page, {
        route: commandPath,
        config: configSchema.parse({
          supportEmail: "support@example.test",
          command: {
            ...commandFixture,
            purchaseLimit: {
              amountMinor,
              name: "example purchase limit",
              source: "Rule 1",
            },
          },
        }),
      }),
    );
  assert.ok(
    limited(1_500_000).includes(
      "Each is under the example purchase limit of $15,000 (Rule 1), before any quoted work. Lower limits apply to some purchases, and your contracting office decides which applies.",
    ),
  );
  assert.ok(!limited(1_100_000).includes("contracting office"));
  // With no pages included, the first year still includes setup.
  const none = renderToStaticMarkup(
    createElement(Page, {
      route: commandPath,
      config: configSchema.parse({
        supportEmail: "support@example.test",
        command: {
          ...commandFixture,
          includedPrivatePages: 0,
          includedOpenPages: 0,
        },
      }),
    }),
  );
  assert.ok(
    none.includes("The first year also includes standard setup.") &&
      !none.includes("first modules") &&
      none.includes("$10,000: 200 learners, one year.") &&
      !none.includes("built into modules"),
  );
  // With public pages alone, the first order's line names their kind.
  const publicOnly = renderToStaticMarkup(
    createElement(Page, {
      route: commandPath,
      config: configSchema.parse({
        supportEmail: "support@example.test",
        command: { ...commandFixture, includedPrivatePages: 0 },
      }),
    }),
  );
  assert.ok(
    publicOnly.includes(
      "$10,000: 200 learners, one year, your first 800 pages of public material built into modules.",
    ),
  );
  assert.ok(html.includes("mailto:support@example.test"));
  assert.equal(
    title(commandPath, withList),
    "Corpora Command · Take command of your corpora",
  );
  assert.equal(cardSpec(commandPath, withList).art.kind, "words");
});

test("a licence is priced in bands, so one more learner never costs less", () => {
  const prices = withList.command!;
  assert.deepEqual(bandEnds(prices), [2_000, 5_000]);
  assert.deepEqual(
    exampleCounts(prices),
    [200, 600, 1_000, 2_000, 5_000, 10_000],
  );
  assert.equal(licence(prices, 10), 1_000_000);
  assert.equal(licence(prices, 200), 1_000_000);
  assert.equal(licence(prices, 201), 1_005_000);
  // Each band's rate applies only inside it: no drop at a band's edge.
  assert.equal(licence(prices, 2_000), 10_000_000);
  assert.equal(licence(prices, 2_001), 10_004_000);
  assert.equal(licence(prices, 5_000), 22_000_000);
  assert.equal(licence(prices, 5_001), 22_002_000);
  let last = 0;
  for (let learners = 0; learners <= 12_000; learners += 1) {
    const total = licence(prices, learners);
    assert.ok(total >= last, `${learners} learners`);
    last = total;
  }
  // One band alone is a flat rate with a minimum.
  const flat = configSchema.parse({
    supportEmail: "support@example.test",
    command: { ...commandFixture, learnerBands: [{ perLearnerMinor: 5_000 }] },
  }).command!;
  assert.equal(licence(flat, 1_000_000), 5_000_000_000);
  assert.deepEqual(exampleCounts(flat), [200, 600, 1_000]);
});

test("a Command list needs a contact address and coherent bands", () => {
  const list = (change: object) => ({
    supportEmail: "support@example.test",
    command: { ...commandFixture, ...change },
  });
  assert.throws(() => configSchema.parse({ command: commandFixture }));
  // A later band may not cost more than the one before it.
  assert.throws(() =>
    configSchema.parse(
      list({
        learnerBands: [
          { learners: 2_000, perLearnerMinor: 5_000 },
          { perLearnerMinor: 6_000 },
        ],
      }),
    ),
  );
  // Only the last band is open-ended, and the last band must be.
  assert.throws(() =>
    configSchema.parse(
      list({
        learnerBands: [{ perLearnerMinor: 5_000 }, { perLearnerMinor: 4_000 }],
      }),
    ),
  );
  assert.throws(() =>
    configSchema.parse(
      list({ learnerBands: [{ learners: 2_000, perLearnerMinor: 5_000 }] }),
    ),
  );
  // The minimum is a whole number of learners, inside the first band.
  assert.throws(() =>
    configSchema.parse(list({ licenceMinimumMinor: 1_002_000 })),
  );
  assert.throws(() =>
    configSchema.parse(list({ licenceMinimumMinor: 15_000_000 })),
  );
});

test("only the Command page wears Command's look and asks for an order in its header", () => {
  const page = (route: string) =>
    renderToStaticMarkup(createElement(Page, { route, config: withList }));
  const header = (html: string) =>
    html.slice(html.indexOf("<header"), html.indexOf("</header>"));
  const command = page(commandPath);
  assert.match(command, /<html[^>]* data-site-theme="command"/);
  assert.ok(header(command).includes("Ask about an order"));
  assert.ok(!header(command).includes("Try AMP free"));
  // The company's own pages wear the company's look and ask for work.
  for (const route of ["/", "/support/"]) {
    const other = page(route);
    assert.match(other, /<html[^>]* data-site-theme="company"/, route);
    assert.ok(!other.includes('data-site-theme="command"'), route);
    assert.ok(header(other).includes("Work with us"), route);
    assert.ok(!header(other).includes("Ask about an order"), route);
    assert.ok(!header(other).includes("Try AMP free"), route);
  }
  // AMP's pages wear no theme and keep AMP's own action.
  for (const route of ["/amp/", "/esa/"]) {
    const other = page(route);
    assert.ok(!other.includes("data-site-theme"), route);
    assert.ok(header(other).includes("Try AMP free"), route);
    assert.ok(!header(other).includes("Ask about an order"), route);
  }
  assert.ok(commandThemeCss.startsWith(':root[data-site-theme="command"] {'));
});

test("a reader sees Corpora Command by its whole name, on every page", () => {
  const config = configSchema.parse({
    supportEmail: "support@example.test",
    command: commandFixture,
  });
  for (const route of routesFor(config)) {
    const html = renderToStaticMarkup(createElement(Page, { route, config }));
    const seen = html
      .replace(/<(script|style)[^>]*>.*?<\/\1>/gs, " ")
      .replace(/<[^>]*\b(?:alt|content|aria-label)="([^"]*)"[^>]*>/g, " $1 ")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ");
    const short = [...seen.matchAll(/(?<!Corpora )\bCommand\b/g)].map((m) => seen.slice(Math.max(0, m.index - 40), m.index + 30));
    assert.deepEqual(short, [], route);
  }
});

test("Command's text and controls keep the contrast WCAG 2.2 asks for", () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (one: string, two: string) => {
    const [dark, light] = [commandTheme[one]!, commandTheme[two]!]
      .map(luminance)
      .sort((x, y) => x - y) as [number, number];
    return (light + 0.05) / (dark + 0.05);
  };
  // 1.4.3: text, on the page, on a raised panel and in an empty place.
  for (const surface of ["", "-raised", "-sunken"])
    for (const ink of ["on-surface", "muted-text", "primary"])
      assert.ok(
        contrast(`--color-${ink}`, `--color-surface${surface}`) >= 4.5,
        `${ink} on surface${surface}`,
      );
  // The site letters its buttons in the page's color, at rest and pressed.
  for (const fill of ["primary", "on-secondary"])
    assert.ok(contrast(`--color-${fill}`, "--color-surface") >= 4.5, fill);
  // 1.4.11: the ring around what has focus.
  assert.ok(contrast("--color-focus-ring", "--color-surface") >= 3);
});

test("a picture of Command is published only once it is taken", () => {
  const production = renderToStaticMarkup(
    createElement(Page, {
      route: commandPath,
      config: { ...withList, mode: "production" },
    }),
  );
  const preview = renderToStaticMarkup(
    createElement(Page, { route: commandPath, config: withList }),
  );
  assert.ok(!production.includes("Picture to come"));
  assert.equal(
    preview.split("Picture to come").length - 1,
    Object.values(commandScreens).filter(({ taken }) => !taken).length,
  );
  for (const id of Object.keys(commandScreens) as ScreenId[]) {
    const { taken, alt } = commandScreens[id];
    assert.ok(alt, id);
    assert.equal(production.includes(screenFile(id, "wide")), taken, id);
    for (const size of ["wide", "phone"] as const) {
      const file = `public${screenFile(id, size)}`;
      assert.equal(existsSync(file), taken, id);
      if (!taken) continue;
      // The page states each picture's size, two image pixels to each of the
      // app's: a file of another size would move the text as it loads.
      const head = readFileSync(file).subarray(0, 30);
      assert.equal(head.toString("latin1", 8, 16), "WEBPVP8 ", file);
      assert.deepEqual(
        [head.readUInt16LE(26) & 0x3fff, head.readUInt16LE(28) & 0x3fff],
        [screenSizes[size].width * 2, screenSizes[size].height * 2],
        file,
      );
    }
  }
});
