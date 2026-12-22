import assert from "node:assert/strict";
import test from "node:test";
import React, { renderToStaticMarkup } from "../src/react.js";
const { createElement } = React;
import { configSchema } from "../src/config.js";
import { bandEnds, commandPath, exampleCounts, firstOrder, licence } from "../src/command.js";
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
  for (const shown of ["$2 per source page", "$400 minimum", "$9 per source page", "$900 minimum", "$50 for each of the first 2,000 learners", "$40 for each of the next 3,000", "$20 for each learner beyond 5,000", "only to the learners in its band", "$10,000 a year minimum", "up to 200 learners", "200 learners: $10,000", "600 learners: $30,000", "1,000 learners: $50,000", "2,000 learners: $100,000", "5,000 learners: $220,000", "10,000 learners: $320,000", "counted once", "named on the", "2027 list prices", "February 2027", "The Navy has not reviewed or endorsed it", "a price list, not a contract"])
    assert.ok(html.includes(shown), shown);
  // One 1,000-page open module and a year at the minimum; 300 private pages and the same.
  assert.equal(firstOrder(withList.command!, 1000, "open"), 1_200_000);
  assert.equal(firstOrder(withList.command!, 300, "private"), 1_270_000);
  assert.ok(html.includes("$12,000") && html.includes("$12,700"));
  assert.ok(!html.includes("maximum") && !html.includes("per site"));
  assert.ok(html.includes("mailto:support@example.test"));
  assert.equal(title(commandPath, withList), "Corpora Command · Your manuals, taught to mastery");
  assert.equal(cardSpec(commandPath, withList).art.kind, "words");
});

test("a licence is priced in bands, so one more learner never costs less", () => {
  const prices = withList.command!;
  assert.deepEqual(bandEnds(prices), [2_000, 5_000]);
  assert.deepEqual(exampleCounts(prices), [200, 600, 1_000, 2_000, 5_000, 10_000]);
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
  const flat = configSchema.parse({ supportEmail: "support@example.test", command: { ...commandFixture, learnerBands: [{ perLearnerMinor: 5_000 }] } }).command!;
  assert.equal(licence(flat, 1_000_000), 5_000_000_000);
  assert.deepEqual(exampleCounts(flat), [200, 600, 1_000]);
});

test("a Command list needs a contact address and coherent bands", () => {
  const list = (change: object) => ({ supportEmail: "support@example.test", command: { ...commandFixture, ...change } });
  assert.throws(() => configSchema.parse({ command: commandFixture }));
  // A later band may not cost more than the one before it.
  assert.throws(() => configSchema.parse(list({ learnerBands: [{ learners: 2_000, perLearnerMinor: 5_000 }, { perLearnerMinor: 6_000 }] })));
  // Only the last band is open-ended, and the last band must be.
  assert.throws(() => configSchema.parse(list({ learnerBands: [{ perLearnerMinor: 5_000 }, { perLearnerMinor: 4_000 }] })));
  assert.throws(() => configSchema.parse(list({ learnerBands: [{ learners: 2_000, perLearnerMinor: 5_000 }] })));
  // The minimum is a whole number of learners, inside the first band.
  assert.throws(() => configSchema.parse(list({ licenceMinimumMinor: 1_002_000 })));
  assert.throws(() => configSchema.parse(list({ licenceMinimumMinor: 15_000_000 })));
});
