import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { fromGamesScript } from "../src/from-games.js";

type Tab = { getItem(key: string): string | null; setItem(key: string, value: string): void };
const tab = (): Tab => {
  const kept = new Map<string, string>();
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) };
};
const refused: Tab = {
  getItem: () => { throw new Error("refused"); },
  setItem: () => { throw new Error("refused"); },
};
/** Opens one page in a tab, as the browser does: the gate, then a client. */
function open(hash: string, sessionStorage: Tab, client?: string, search = "") {
  const sent: string[] = [];
  const context: Record<string, unknown> = {
    location: { hash, search, pathname: "/esa/arkansas-efa/" },
    sessionStorage,
    navigator: {},
    URL,
    URLSearchParams,
    history: { state: null, replaceState: () => {} },
    fetch: (url: string) => { sent.push(url); return Promise.resolve(); },
    document: {
      cookie: "",
      querySelector: (selector: string) =>
        selector.startsWith("script")
          ? { dataset: { campaignEndpoint: "/campaign", acquisitionEndpoint: "/acquisition", acquisitionSource: "/esa/arkansas-efa/" } }
          : { dataset: { campaignProgram: "arkansas-efa" }, querySelectorAll: () => [], addEventListener: () => {} },
    },
  };
  context.window = context;
  runInNewContext(fromGamesScript, context);
  if (client) runInNewContext(readFileSync(new URL(`../src/${client}`, import.meta.url), "utf8"), context);
  return { sent, fromGames: (context.fromGames as () => boolean)() };
}

test("the mark holds for the page it opens and later pages in that tab only", () => {
  const visit = tab();
  assert.equal(open("", visit).fromGames, false);
  assert.equal(open("#from-games", visit).fromGames, true);
  assert.equal(open("", visit).fromGames, true);
  assert.equal(open("#state-AR", visit).fromGames, true);
  assert.equal(open("", tab()).fromGames, false);
  assert.equal(open("#from-games-2", tab()).fromGames, false);
});

test("a browser that refuses session storage is not measured", () => {
  assert.equal(open("", refused).fromGames, true);
  assert.equal(open("#from-games", refused).fromGames, true);
});

test("campaign counts and ad attribution send nothing in a tab from the games", () => {
  for (const [client, search] of [["campaign-client.js", ""], ["acquisition-client.js", "?gclid=Ad_1"]] as const) {
    assert.equal(open("", tab(), client, search).sent.length, 1, client);
    const visit = tab();
    assert.deepEqual(open("#from-games", visit, client, search).sent, [], client);
    assert.deepEqual(open("", visit, client, search).sent, [], client);
  }
});
