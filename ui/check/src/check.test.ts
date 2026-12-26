// The check, checked: a page that passes must pass at every size, and each
// fault put into it must fail its own rules and no others. Starts a browser.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { type BrowserContext, chromium } from "playwright";
import { broken, FAULTS, ODD_SIZE, OVER_INSET, SOUND } from "../fixtures/faults.ts";
import { gather, render } from "./report.ts";
import { RULES, SIZES } from "./rules.ts";
import { check, type Report } from "./run.ts";
import type { Product, Screen } from "./screens.ts";

const FINE = fileURLToPath(new URL("../fixtures/fine.html", import.meta.url));
let server: Server;
let url = "";

before(async () => {
  const page = await readFile(FINE, "utf8");
  server = createServer((request, response) => {
    const name = (request.url ?? "/").replace(/^\/+/, "").split("?")[0] ?? "";
    const fault = [...FAULTS, ODD_SIZE, OVER_INSET, ...SOUND].find((f) => f.name === name);
    if (name !== "fine" && !fault) {
      response.writeHead(404).end("no such page");
      return;
    }
    response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    response.end(fault ? broken(page, fault) : page);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test("a name that is not there is an error, also beside one that is, before a browser starts", async () => {
  const product: Product = { product: "fixture", screens: [{ name: "fine", path: "/fine", ready: "main" }] };
  await assert.rejects(check(product, { url, dir: ".", screens: ["fine", "fnie"] }), /no screen named fnie: one of fine/);
  await assert.rejects(check(product, { url, dir: ".", screens: ["fine"], sizes: ["390x844", "391x844"] }), /no size 391x844/);
});

after(async () => {
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
});

function screen(name: string): Screen {
  return {
    name,
    path: `/${name}`,
    ready: "#note",
    states: [{ name: "a note added", steps: [{ fill: "#note", text: "Buy milk" }, { click: ".composer button" }] }],
    overlays: [{ name: "Rename", open: [{ click: "#rename" }] }],
  };
}

function run(screens: Screen[], sizes?: string[]): Promise<Report> {
  const product: Product = { product: "fixture", screens };
  return check(product, { url, dir: ".", jobs: 4, ...(sizes ? { sizes } : {}) });
}

test("the page that passes, passes every rule at all sixteen sizes", { timeout: 600_000 }, async () => {
  const report = await run([screen("fine")]);
  assert.equal(report.judged.length, SIZES.length);
  assert.deepEqual(
    gather(report.findings).map((line) => `${line.rule}: ${line.what} ${line.fault} (${line.when}; ${line.sizes.join(", ")})`),
    [],
  );
  assert.match(render(report), /^ui-check: pass\. 1 screen, 16 screen-sizes/m);
});

const TRIED = ["360x740", "1180x820"];

test("each fault fails its own rules and no others, and each sound page fails none, at each size on its own", { timeout: 900_000 }, async () => {
  // A phone upright, and a tablet on its side with a keyboard that takes half of it.
  const report = await run([...FAULTS, ...SOUND].map((fault) => screen(fault.name)), TRIED);
  const wrong: string[] = [];
  for (const fault of [...FAULTS, ...SOUND]) {
    for (const size of TRIED) {
      const found = report.findings.filter((f) => f.screen === fault.name && f.size === size);
      const failed = [...new Set(found.map((f) => f.rule))].sort();
      const missed = fault.fails.filter((rule) => !failed.includes(rule));
      const more = failed.filter((rule) => !fault.fails.includes(rule) && !(fault.also ?? []).includes(rule));
      if (missed.length === 0 && more.length === 0) continue;
      const detail = found.map((f) => `\n    ${f.rule}, ${f.when}: ${f.what} ${f.fault}`).join("");
      wrong.push(`${fault.name} at ${size} (${fault.says})\n  failed [${failed.join(", ")}], meant [${[...fault.fails].sort().join(", ")}]${fault.also ? `, and perhaps [${fault.also.join(", ")}]` : ""}${detail}`);
    }
  }
  assert.equal(wrong.join("\n"), "");
  assert.match(render(report), /^ui-check: FAIL\./m);
});

test("a text of a size that is none of the product's is found where the product lists them, and nowhere else; the steps grow with the reader's letters", { timeout: 120_000 }, async () => {
  const sizes = async (types?: number[], letters = "") => {
    const product: Product = { product: "fixture", screens: [screen("fine"), screen(ODD_SIZE.name)], ...(types ? { types } : {}) };
    const prepare = async (context: BrowserContext) => {
      // Everything on the page follows the root, as on a page that sets its text in rem.
      if (letters) await context.addInitScript((size) => addEventListener("DOMContentLoaded", () => document.head.insertAdjacentHTML("beforeend", `<style>:root { font-size: ${size} } html, body { font-size: 1.0625rem } h1, h2 { font-size: 1.25rem !important } textarea, input { font-size: 1.0625rem !important }</style>`)), letters);
    };
    const report = await check(product, { url, dir: ".", only: ["type-scale"], sizes: ["390x844"], prepare });
    return [...new Set(report.findings.map((f) => `${f.screen}: ${f.fault}`))];
  };
  assert.deepEqual(await sizes(), []);
  assert.deepEqual(await sizes([12, 17, 20]), ["odd-size: its text is 15 px, none of the steps 12, 17, 20"]);
  assert.deepEqual(await sizes([12, 17, 20], "120%"), ["odd-size: its text is 15 px, none of the steps 12, 17, 20"], "20.4 and 24 px are the steps 17 and 20 in larger letters");
});

test("a bar held above the home indicator is found where there is one, by its height, and nowhere else", { timeout: 300_000 }, async () => {
  const report = await run([screen(OVER_INSET.name)], ["360x740", "390x844", "844x390", "1024x1366"]);
  const off = (size: string) => [...new Set(report.findings.filter((f) => f.size === size && f.when === "as loaded").map((f) => `${f.rule}: ${f.fault}`))];
  assert.deepEqual(off("360x740"), []);
  for (const [size, px] of [["390x844", 34], ["844x390", 21], ["1024x1366", 20]] as const)
    assert.deepEqual(off(size), [`bar-bottom: its bottom edge is ${px} px above the bottom edge of the visual viewport`], size);
});

test("under a keyboard that covers the page, a page that asks for an element is given it in what the keyboard leaves", { timeout: 60_000 }, async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await page.addInitScript({ path: fileURLToPath(new URL("page.js", import.meta.url)) });
    await page.goto(`${url}/fine`);
    // Nothing here scrolls: only what is seen can move.
    await page.setContent('<body style="margin:0"><button id="high" style="position:fixed;top:20px;height:44px">High</button><button id="low" style="position:fixed;top:500px;height:44px;scroll-margin-bottom:12px">Low</button>');
    const at = (keys: number, id: string) =>
      page.evaluate(
        ([k, name]) => {
          const { __ui } = window as unknown as { __ui: { keyboard(height: number, pan: number): void } };
          if (k >= 0) __ui.keyboard(k, 0);
          document.getElementById(name)!.scrollIntoView({ block: "nearest" });
          return window.visualViewport!.offsetTop;
        },
        [keys, id] as const,
      );
    assert.equal(await at(0, "low"), 0, "no keyboard: nothing moves");
    assert.equal(await at(300, "low"), 256, "its lower edge and its margin rest on the keys");
    assert.equal(await at(-1, "high"), 20, "drawn back only as far as the element asked for");
    assert.equal(await at(300, "high"), 0, "in view already: nothing moves");
    // The page asks first, then the browser: what the browser adds is added to where the page left it.
    const both = await page.evaluate(() => {
      const { __ui } = window as unknown as { __ui: { keyboard(height: number, pan: number): void; reveal(id: number): number } };
      document.body.innerHTML = '<div style="height:600px;position:relative"><input data-ui-check-field="7" style="position:absolute;top:450px;height:44px;box-sizing:border-box"></div>';
      __ui.keyboard(300, 0);
      document.querySelector("input")!.scrollIntoView({ block: "nearest" });
      return [window.visualViewport!.offsetTop, __ui.reveal(7)];
    });
    assert.deepEqual(both, [194, 202]);
  } finally {
    await browser.close();
  }
});

test("a control on a dividing line: what is one, what is not, and how near", { timeout: 60_000 }, async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 400, height: 600 } });
    await page.addInitScript({ path: fileURLToPath(new URL("page.js", import.meta.url)) });
    await page.goto(`${url}/fine`);
    const found = async (button: string, below: string, wrap = "") => {
      await page.setContent(`<body style="margin:0"><div style="padding-top:40px;${wrap}"><button style="display:block;height:44px;width:120px;margin:0;box-sizing:border-box;border:1px solid #333;background:#fff;${button}">Go</button></div>${below}`);
      return page.evaluate(() => {
        const { __ui } = window as unknown as { __ui: { onLines(room: number, excuses: string[], modal: boolean): { fault: string }[] } };
        return __ui.onLines(4, [], false).map((f) => f.fault.replace(/,.*/, ""));
      });
    };
    const line = (css: string) => `<p style="margin:0;height:60px;${css}"></p>`;
    const rests = ["rests on the line below it"];
    assert.deepEqual(await found("", line("border-top:1px solid #ccc")), rests);
    assert.deepEqual(await found("", line("border-top:1px solid rgb(0, 0, 0)")), rests, "black is a colour");
    assert.deepEqual(await found("border:0;background:rgb(255, 0, 0)", line("border-top:1px solid #ccc")), rests, "red is a fill");
    assert.deepEqual(await found("", line("box-shadow:inset 0 2px 0 #ccc")), rests, "a shadow drawn as a line");
    assert.deepEqual(await found("width:384px", line("border-top:1px solid #ccc")), rests, "a wide button on a line a little wider");
    assert.deepEqual(await found("", line("border-top:1px solid #ccc"), "overflow-x:auto"), rests, "in a box with nothing to scroll");
    assert.deepEqual(await found("margin-bottom:3px", line("border-top:1px solid #ccc")), ["stands 3 px from the line below it"]);
    assert.deepEqual(await found("margin-bottom:4px", line("border-top:1px solid #ccc")), []);
    assert.deepEqual(await found("", line("border-top:1px solid rgba(0, 0, 0, 0)")), [], "a line of no colour");
    assert.deepEqual(await found("", line("border:1px solid #ccc")), [], "a box is not a line");
    assert.deepEqual(await found("", line("border-top:1px solid #ccc;clip-path:inset(50%)")), [], "a line clipped to nothing");
    assert.deepEqual(await found("", `<div style="height:0;overflow:hidden">${line("border-top:1px solid #ccc")}</div>`), [], "a row folded away");
    assert.deepEqual(await found("", line("border-top:6px solid transparent;box-shadow:inset 0 1px 0 #ccc")), [], "a shadow is drawn inside the border");
    assert.deepEqual(await found("border:0;background:none", line("border-top:1px solid #ccc")), [], "words with no box");
  } finally {
    await browser.close();
  }
});

test("the check waits for a page that is gliding something into view to come to rest", { timeout: 60_000 }, async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 400, height: 600 } });
    await page.addInitScript({ path: fileURLToPath(new URL("page.js", import.meta.url)) });
    await page.goto(`${url}/fine`);
    const tops = await page.evaluate(async () => {
      const { __ui } = window as unknown as { __ui: { settled(most: number): Promise<boolean> } };
      const notes = document.getElementById("notes")!;
      const out: number[] = [];
      for (const to of [300, 0]) {
        requestAnimationFrame(() => notes.scrollTo({ top: to, behavior: "smooth" }));
        await __ui.settled(2500);
        out.push(Math.round(notes.scrollTop));
      }
      return out;
    });
    assert.deepEqual(tops, [300, 0]);
  } finally {
    await browser.close();
  }
});

test("two screens whose names differ by a number are two screens in the report", () => {
  const finding = { rule: "names" as const, size: "360x740", when: "as loaded", what: "button#save", fault: "has no accessible name (role button)" };
  const lines = gather([{ ...finding, screen: "account1" }, { ...finding, screen: "account2" }]);
  assert.deepEqual(lines.map((line) => line.screen), ["account1", "account2"]);
  const sized = gather([{ ...finding, screen: "a", rule: "bar-bottom", fault: "its bottom edge is 56 px above the bottom edge" }, { ...finding, screen: "a", rule: "bar-bottom", size: "412x915", fault: "its bottom edge is 60.5 px above the bottom edge" }]);
  assert.deepEqual(sized.map((line) => line.sizes), [["360x740", "412x915"]]);
});

test("a number of jobs that is no number judges nothing and says so", async () => {
  await assert.rejects(check({ product: "fixture", screens: [screen("fine")] }, { url, dir: ".", jobs: Number.NaN }), /jobs must be a whole number/);
});

test("every rule has a fault that fails it", () => {
  const failed = new Set([...FAULTS, ODD_SIZE].flatMap((fault) => fault.fails));
  // `loads` is the check's own: a screen that never shows, or a step that cannot be done.
  assert.deepEqual(RULES.map((rule) => rule.id).filter((id) => id !== "loads" && !failed.has(id)), []);
});

test("a screen that never shows what its entry says is ready fails, and is not passed over", { timeout: 120_000 }, async () => {
  const report = await run([{ name: "fine", path: "/fine", ready: "#no-such-thing" }], ["360x740"]);
  assert.deepEqual(report.findings.map((f) => f.rule), ["loads"]);
});
