import assert from "node:assert/strict";
import test from "node:test";
import React, { renderToStaticMarkup } from "../src/react.js";
const { createElement } = React;
import { configSchema } from "../src/config.js";
import { commandPath, firstOrder, siteLicence } from "../src/command.js";
import { Page, routesFor, title } from "../src/pages.js";
import { cardSpec } from "../src/social-card.js";
import { commandFixture } from "./command-fixture.js";

const withList = configSchema.parse({ supportEmail: "support@example.test", command: commandFixture });

test("the Command page exists only when its price list is configured", () => {
  assert.ok(!routesFor(configSchema.parse({})).includes(commandPath));
  assert.ok(routesFor(withList).includes(commandPath));
  const footer = renderToStaticMarkup(createElement(Page, { route: "/", config: configSchema.parse({}) }));
  assert.ok(!footer.includes(commandPath));
});

test("every figure on the Command page comes from the configured list", () => {
  const html = renderToStaticMarkup(createElement(Page, { route: commandPath, config: withList }));
  for (const shown of ["$2 per source page", "$400 minimum", "$9 per source page", "$900 minimum", "$50 per learner", "for the first 500 learners", "$20 for each learner after that", "$10,000 minimum", "up to 200 learners", "200 learners: $10,000", "500 learners: $25,000", "1,000 learners: $35,000", "counted once", "2027 list prices", "February 2027"])
    assert.ok(html.includes(shown), shown);
  // One 1,000-page open module and one site; 300 private pages and one site.
  assert.equal(firstOrder(withList.command!, 1000, "open"), 1_200_000);
  assert.equal(firstOrder(withList.command!, 300, "private"), 1_270_000);
  assert.ok(html.includes("$12,000") && html.includes("$12,700"));
  assert.ok(!html.includes("maximum"));
  assert.equal(siteLicence(withList.command!, 10), 1_000_000);
  assert.equal(siteLicence(withList.command!, 501), 2_502_000);
  assert.ok(html.includes("mailto:support@example.test"));
  assert.equal(title(commandPath, withList), "Corpora Command · Your manuals, taught to mastery");
  assert.equal(cardSpec(commandPath, withList).art.kind, "words");
});

test("a Command list needs a contact address and a coherent site price", () => {
  assert.throws(() => configSchema.parse({ command: commandFixture }));
  assert.throws(() => configSchema.parse({ supportEmail: "support@example.test", command: { ...commandFixture, learnerAfterTierMinor: 6_000 } }));
  assert.throws(() => configSchema.parse({ supportEmail: "support@example.test", command: { ...commandFixture, siteMinimumMinor: 1_002_000 } }));
});
