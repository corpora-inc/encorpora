import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { fromGamesScript } from "../src/from-games.js";
import { redirects } from "../src/navigation.js";
import { ampSite, movedAddresses, redirectScript, retired, type Moved } from "../src/retired.js";
import { Page, routesFor, title } from "../src/pages.js";
import { configSchema } from "../src/config.js";
import React, { renderToStaticMarkup } from "../src/react.js";
import { skills } from "../../amp/src/curriculum/catalog.js";
import { templates } from "../../amp/src/math/engine.js";
import { commandFixture } from "./command-fixture.js";
import { guidedFundingFixture } from "./funding-fixture.js";

type Tab = { getItem(key: string): string | null; setItem(key: string, value: string): void };
const tab = (): Tab => {
  const kept = new Map<string, string>();
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) };
};
const refused: Tab = {
  getItem: () => { throw new Error("refused"); },
  setItem: () => { throw new Error("refused"); },
};
/** Opens an old address in a tab, as the browser does, and says where its page sends the tab. */
function follow(destination: string, arrival: { search?: string; hash?: string; sessionStorage?: Tab } = {}) {
  let sent: string | undefined;
  const context: Record<string, unknown> = {
    location: { search: arrival.search ?? "", hash: arrival.hash ?? "", replace: (url: string) => { sent = url; } },
    sessionStorage: arrival.sessionStorage ?? tab(),
  };
  context.window = context;
  runInNewContext(redirectScript(destination), context);
  return sent;
}
/** Opens a page of this site in the tab: the gate every page runs. */
function open(hash: string, sessionStorage: Tab) {
  const context: Record<string, unknown> = { location: { hash }, sessionStorage };
  context.window = context;
  runInNewContext(fromGamesScript, context);
}

test("an old address sends its query and section on to the new one", () => {
  assert.equal(follow("/amp/how-it-works/"), "/amp/how-it-works/");
  assert.equal(follow("/amp/how-it-works/", { search: "?utm_source=x", hash: "#paper" }), "/amp/how-it-works/?utm_source=x#paper");
  assert.equal(follow(`${ampSite}/versus/ixl`, { search: "?utm_source=x&gclid=Ad_1" }), `${ampSite}/versus/ixl?utm_source=x&gclid=Ad_1`);
  assert.equal(follow(`${ampSite}/versus/ixl`, { search: "?" }), `${ampSite}/versus/ixl`);
});

test("a new address with its own section or query is joined, not appended to", () => {
  assert.equal(follow("/amp/#plans", { search: "?utm_source=x" }), "/amp/?utm_source=x#plans");
  assert.equal(follow("/amp/#plans", { search: "?utm_source=x", hash: "#families" }), "/amp/?utm_source=x#plans");
  assert.equal(follow(`${ampSite}/try?program=ar-efa`, { search: "?utm_source=x", hash: "#start" }), `${ampSite}/try?program=ar-efa&utm_source=x#start`);
  assert.equal(follow(`${ampSite}/try?program=ar-efa#start`, { search: "?utm_source=x" }), `${ampSite}/try?program=ar-efa&utm_source=x#start`);
});

test("a tab from the games carries its mark to the new address, in place of any section", () => {
  for (const destination of ["/amp/how-it-works/", "/amp/#plans", `${ampSite}/versus/ixl`, `${ampSite}/try?program=ar-efa#start`]) {
    const page = destination.split("#")[0]!;
    // Arriving with the mark.
    assert.equal(follow(destination, { hash: "#from-games" }), `${page}#from-games`);
    assert.equal(follow(destination, { hash: "#from-games", search: "?utm_source=x" }), `${page}${page.includes("?") ? "&" : "?"}utm_source=x#from-games`);
    // A later address in a tab that a page of this site marked.
    const visit = tab();
    open("#from-games", visit);
    assert.equal(follow(destination, { sessionStorage: visit }), `${page}#from-games`);
    assert.equal(follow(destination, { sessionStorage: visit, hash: "#paper" }), `${page}#from-games`);
    // A browser that refuses session storage cannot say, so the answer is yes.
    assert.equal(follow(destination, { sessionStorage: refused }), `${page}#from-games`);
    // Any other tab, and any other word, carries no mark.
    assert.ok(!follow(destination)!.includes("from-games"));
    assert.ok(!follow(destination, { hash: "#from-games-2" })!.endsWith("#from-games"));
  }
});

test("an old address opened from the games marks the tab for this site's later pages", () => {
  const visit = tab();
  follow(`${ampSite}/versus`, { hash: "#from-games", sessionStorage: visit });
  assert.equal(follow("/amp/how-it-works/", { sessionStorage: visit }), "/amp/how-it-works/#from-games");
});

test("the build refuses a redirect that would not arrive", () => {
  const routes = routesFor(configSchema.parse({}));
  const label = (route: string) => route;
  const moved = (pages: Record<string, Moved>) => () => movedAddresses(routes, label, pages);
  const kept = routes.find((route) => route !== "/" && !Object.values(redirects).includes(route))!;
  assert.deepEqual(
    movedAddresses(routes, label, { "/old/": { to: `${ampSite}/versus`, label: "Versus" }, "/older/": { to: `${kept}#part`, label: "Kept" } }).map(([from, { to }]) => [from, to]),
    [...Object.entries(redirects), ["/old/", `${ampSite}/versus`], ["/older/", `${kept}#part`]],
  );
  assert.throws(moved({ [kept]: { to: `${ampSite}/versus`, label: "Still a page" } }), /Invalid page redirect/);
  assert.throws(moved({ "/old/": { to: "/not-a-page/", label: "Nowhere" } }), /Invalid page redirect/);
  assert.throws(moved({ "/old/": { to: "https://example.com/versus", label: "Another site" } }), /Invalid page redirect/);
  assert.throws(moved({ "/old/": { to: "https://amp.corpora.inc.example.com/", label: "Another site" } }), /Invalid page redirect/);
  assert.throws(moved({ "/old/": { to: "/older/", label: "A chain" }, "/older/": { to: kept, label: "Kept" } }), /Invalid page redirect/);
  assert.throws(moved({ [Object.keys(redirects)[0]!]: { to: kept, label: "Listed twice" } }), /Invalid page redirect/);
  assert.throws(moved({ "old/": { to: kept, label: "Not a path" } }), /Invalid page redirect/);
});

test("every retired page has one new address, on AMP's site or among this site's pages", () => {
  const old = Object.keys(retired);
  const count = (prefix: string) => old.filter((path) => path.startsWith(prefix)).length;
  assert.deepEqual(
    [count("/compare/"), count("/videos/"), count("/lessons/"), count("/learn/"), count("/grades/"), count("/courses/"), count("/resources/"), old.length],
    [32, 13, 1, 26, 14, 5, 1, 92],
  );
  for (const config of [configSchema.parse({}), { ...configSchema.parse({ siteUrl: "https://corpora.inc", command: commandFixture, supportEmail: "support@example.test", funding: [guidedFundingFixture] }), mode: "production" as const }]) {
    const routes = routesFor(config);
    const moved = movedAddresses(routes, (route) => title(route, config));
    assert.equal(moved.length, old.length + Object.keys(redirects).length);
    for (const [from, { to, label }] of moved) {
      assert.ok(!routes.includes(from), from);
      assert.ok(label.trim() && !label.includes("undefined"), from);
      assert.ok(to.startsWith("/") ? routes.includes(to) : /^https:\/\/amp\.corpora\.inc\/[a-z0-9/-]+$/.test(to), `${from} leads to ${to}`);
    }
  }
  assert.equal(retired["/compare/amp-vs-ixl/"]!.to, `${ampSite}/versus/ixl`);
  assert.equal(retired["/grades/9/"]!.to, retired["/courses/algebra-1/"]!.to);
  assert.equal(retired["/courses/pre-algebra/"]!.to, retired["/grades/7/"]!.to);
  assert.equal(retired["/resources/"]!.to, "/workbooks/");
});

test("a retired lesson leads to the pathway of a skill AMP teaches", () => {
  for (const [from, { to, label }] of Object.entries(retired)) {
    if (!from.startsWith("/learn/")) continue;
    const skill = skills.find((s) => to === `${ampSite}/pathways/${s.id}`);
    assert.ok(skill && templates.some((t) => t.skillId === skill.id), `${from} leads to ${to}`);
    assert.equal(label, skill.title);
  }
});

test("no page that stays links to an address that moved", () => {
  const moved = new Set([...Object.keys(retired), ...Object.keys(redirects)]);
  for (const config of [configSchema.parse({}), { ...configSchema.parse({ siteUrl: "https://corpora.inc", appUrl: "https://amp.corpora.inc", command: commandFixture, supportEmail: "support@example.test", funding: [guidedFundingFixture] }), mode: "production" as const }])
    for (const route of [...routesFor(config), "/404/"]) {
      const html = renderToStaticMarkup(React.createElement(Page, { route, config }));
      for (const [, href] of html.matchAll(/\shref="([^"]*)"/g)) {
        const address = new URL(href!.replaceAll("&amp;", "&"), "https://corpora.inc");
        if (address.origin === "https://corpora.inc") assert.ok(!moved.has(address.pathname.endsWith("/") ? address.pathname : `${address.pathname}/`), `${route} links to ${href}`);
      }
    }
});
