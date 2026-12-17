/**
 * A public page's static copy as its first paint (docs/seo.md, "First
 * paint"): who gets it (web/static-paint-rule.ts), and how the app's screen
 * takes its place (web/app/static-paint.ts).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { SIGNED_IN_KEY, STUDENT_KEY, TAB_KEY } from "../src/web/lib/device-keys";
import { PAGE_STATE_SLOTS } from "../src/web/lib/page-state-keys";

class Memory {
  #items = new Map<string, string>();
  getItem(key: string) {
    return this.#items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.#items.set(key, String(value));
  }
  removeItem(key: string) {
    this.#items.delete(key);
  }
}

const { JSDOM } = createRequire(import.meta.url)("jsdom") as {
  JSDOM: new (
    html: string,
    options: { url: string },
  ) => { window: Window & typeof globalThis };
};

// The screen, as the copy has it and as the app renders it.
const SCREEN =
  '<main><h1>Schools</h1><a href="/schools/trust">Trust</a> <button type="button" data-try-free="">Try it free</button> <a href="https://example.org/source">Source</a> <a href="#talk">Talk to us</a></main>';
// The page the app's module reads as it loads: /schools, with its copy up.
const dom = new JSDOM(
  `<!doctype html><html data-static-paint="on"><body><div id="root"><div class="app-loading" aria-busy="true"></div></div><div class="amp-static" data-static-words="">${SCREEN}</div></body></html>`,
  { url: "https://amp.corpora.inc/schools/" },
);
const globals = globalThis as Record<string, unknown>;
globals.window = dom.window;
globals.document = dom.window.document;
globals.location = dom.window.location;
globals.MutationObserver = dom.window.MutationObserver;
globals.HTMLAnchorElement = dom.window.HTMLAnchorElement;
globals.addEventListener = dom.window.addEventListener.bind(dom.window);
globals.localStorage = new Memory();
globals.sessionStorage = new Memory();
const storage = () => ({
  local: globals.localStorage as Memory,
  session: globals.sessionStorage as Memory,
});
const fresh = () => {
  globals.localStorage = new Memory();
  globals.sessionStorage = new Memory();
};

const { ROOT_QUERY_KEYS, staticPaintFor, staticPaintHere } = await import(
  "../src/web/static-paint-rule"
);
const appStaticPaint = await import("../src/web/app/static-paint");
const { releaseOnFirstScreen, staticPaint, underStaticPaint } = appStaticPaint;

test("a reader with nothing kept gets the static copy, an ad's labels and an anchor too", () => {
  fresh();
  assert.equal(staticPaintFor("", "", ""), "on");
  assert.equal(
    staticPaintFor(
      "?utm_source=google&utm_campaign=schools&gclid=abc&gad_source=1&fbclid=x",
      "#talk",
      "_ga=GA1.1.1; amp.consent=1",
    ),
    "on",
  );
});

test("signed in here, a student's device, or anything kept that a page shows: the app paints", () => {
  fresh();
  storage().local.setItem(SIGNED_IN_KEY, "1");
  assert.equal(staticPaintFor("", "", ""), "off");
  fresh();
  storage().session.setItem(STUDENT_KEY, "{}");
  assert.equal(staticPaintFor("", "", ""), "off");
  fresh();
  storage().local.setItem(STUDENT_KEY, "{}");
  assert.equal(staticPaintFor("", "", ""), "off");
  fresh();
  storage().session.setItem(TAB_KEY, '{"student":{"id":"s"}}');
  assert.equal(staticPaintFor("", "", ""), "off");
  // Signed in through a school's sign-in.
  fresh();
  assert.equal(staticPaintFor("", "", "a=1; amp.provider=1"), "off");
  assert.equal(staticPaintFor("", "", "amp.provider=1"), "off");
  assert.equal(staticPaintFor("", "", "amp.provider=0; xamp.provider=1"), "on");
  // An adult's tab is a reader's.
  fresh();
  storage().session.setItem(TAB_KEY, '{"student":null}');
  assert.equal(staticPaintFor("", "", ""), "on");
  for (const key of PAGE_STATE_SLOTS)
    for (const kind of ["local", "session"] as const) {
      fresh();
      storage()[kind].setItem(key, "{}");
      assert.equal(staticPaintFor("", "", ""), "off", `${kind} ${key}`);
    }
});

test("an address the app acts on as it starts: the app paints", () => {
  fresh();
  for (const key of ROOT_QUERY_KEYS)
    assert.equal(staticPaintFor(`?${key}=1`, "", ""), "off", key);
  assert.equal(staticPaintFor("?sign-in", "", ""), "off");
  assert.equal(staticPaintFor("", "#clever-session=abc", ""), "off");
});

test("storage that can't be read paints nothing early", () => {
  globals.localStorage = {
    getItem() {
      throw new Error("refused");
    },
  };
  const warn = console.warn;
  console.warn = () => {};
  try {
    assert.equal(staticPaintHere(), "off");
  } finally {
    console.warn = warn;
    fresh();
  }
});

test("the gate's query keys are the root route's (app/third-party-returns.ts)", () => {
  const keysOf = (file: string, name: string) => {
    const source = readFileSync(file, "utf8");
    const start = source.indexOf(`export const ${name} = {`);
    assert.ok(start >= 0, name);
    const body = source.slice(start, source.indexOf("\n};", start));
    return [...body.matchAll(/^ {2}(?:"([\w-]+)"|(\w+)):/gm)].map(
      (match) => match[1] ?? match[2],
    );
  };
  assert.deepEqual(
    [...ROOT_QUERY_KEYS].sort(),
    [
      ...keysOf("src/web/app/sign-in-gate.ts", "returnSearchShape"),
      ...keysOf("src/web/app/third-party-returns.ts", "inboundSearchShape"),
    ].sort(),
  );
});

test("a tap on the copy waits for the app, which makes it on its own screen", async () => {
  fresh();
  // The gate, as the document's head runs it: the copy is the page.
  await import("../src/web/static-paint-gate");
  const html = document.documentElement;
  assert.equal(html.getAttribute("data-static-paint"), "on");
  const copy = staticPaint()!;
  const control = (selector: string) => copy.querySelector<HTMLElement>(selector)!;
  const click = (element: HTMLElement, init: MouseEventInit = {}) => {
    const event = new dom.window.MouseEvent("click", { bubbles: true, cancelable: true, ...init });
    element.dispatchEvent(event);
    return event.defaultPrevented;
  };
  // Another site, an anchor on the page, a new tab: at once.
  assert.equal(click(control('a[href^="https:"]')), false);
  assert.equal(click(control('a[href="#talk"]')), false);
  assert.equal(click(control('a[href="/schools/trust"]'), { metaKey: true }), false);
  assert.equal(copy.querySelector("[data-static-click]"), null);
  // A page of the app's, or a button: held, the last one kept.
  assert.equal(click(control('a[href="/schools/trust"]')), true);
  assert.ok(control('a[href="/schools/trust"]').hasAttribute("data-static-click"));
  assert.equal(click(control("button")), true);
  assert.equal(copy.querySelectorAll("[data-static-click]").length, 1);
  assert.ok(control("button").hasAttribute("data-static-click"));
  control('a[href="/schools/trust"]').focus();
});

test("the copy leaves in the task the app's screen renders in, once no wave is left", async () => {
  const listeners: (() => void)[] = [];
  const router = {
    subscribe: (_event: "onRendered", listener: () => void) => {
      listeners.push(listener);
      return () => listeners.splice(listeners.indexOf(listener), 1);
    },
  };
  const html = document.documentElement;
  const copy = staticPaint();
  assert.ok(copy, "the gate said on: the copy is the page");
  // The router's first screen at the copy's own address keeps the scroll.
  assert.ok(underStaticPaint("/schools"));
  assert.ok(!underStaticPaint("/schools/trust"));
  releaseOnFirstScreen(router);
  assert.equal(listeners.length, 1);
  html.setAttribute("data-arriving", "");
  // Rendered, but the router's pending wave is still in #root: it stays.
  listeners[0]!();
  assert.equal(listeners.length, 0, "listens once");
  assert.ok(copy!.isConnected);
  // The wave goes and the screen is up: the copy leaves before the next frame.
  const root = document.getElementById("root")!;
  root.innerHTML = SCREEN;
  const taps: string[] = [];
  root.querySelector("button")!.addEventListener("click", () => taps.push("try"));
  await Promise.resolve();
  assert.ok(!copy!.isConnected);
  assert.equal(staticPaint(), null);
  assert.ok(!underStaticPaint("/schools"));
  assert.ok(!html.hasAttribute("data-static-paint"));
  assert.ok(!html.hasAttribute("data-arriving"), "nothing fades in");
  // Focus is on the screen's own link, and the held tap is made on its button.
  assert.equal(document.activeElement, root.querySelector('a[href="/schools/trust"]'));
  assert.deepEqual(taps, []);
  await new Promise((resolve) => setTimeout(resolve));
  assert.deepEqual(taps, ["try"]);
  // Gone, the gate holds nothing.
  const event = new dom.window.MouseEvent("click", { bubbles: true, cancelable: true });
  root.querySelector("button")!.dispatchEvent(event);
  assert.equal(event.defaultPrevented, false);
});

test("a held tap finds the screen's control by place, or else by what it is", () => {
  const { counterpart } = appStaticPaint;
  const make = (markup: string) => {
    const element = document.createElement("div");
    element.innerHTML = markup;
    return element;
  };
  const copy = make('<a href="/a">A</a><button>B</button><a href="/c">C</a>');
  // Same markup: the same place.
  const root = make('<a href="/a">A</a><button>B</button><a href="/c">C</a>');
  assert.equal(counterpart(copy, copy.querySelector('[href="/c"]')!, root), root.querySelector('[href="/c"]'));
  // A control more on the screen (a skip link, say): found by what it is.
  const more = make('<a href="/skip">Skip</a><a href="/a">A</a><button>B</button><a href="/c">C</a>');
  assert.equal(counterpart(copy, copy.querySelector("button")!, more), more.querySelector("button"));
  // Not there at all: none, never a different control.
  assert.equal(counterpart(copy, copy.querySelector('[href="/c"]')!, make('<a href="/a">A</a>')), null);
});

test("the entry guard's notice never hides under the copy", () => {
  const guard = readFileSync("public/entry-guard.js", "utf8");
  assert.match(guard, /data-static-paint/);
  assert.match(guard, /!painted;/);
});
