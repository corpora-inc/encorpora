// The device lane's judge, checked without a device: a browser here stands in for the one on the cable, and a keyboard is
// stood in while a field has the focus. What only a device can show is proved on one: `node bin/device.ts --prove`.
// Starts a browser.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { type Browser, chromium, type Page } from "playwright";
import { broken, DEVICE_FAULTS } from "../fixtures/faults.ts";
import { type Device, nearest, onDevice } from "./device.ts";
import type { RuleId } from "./rules.ts";
import type { Product, Screen } from "./screens.ts";

const FINE = fileURLToPath(new URL("../fixtures/fine.html", import.meta.url));
const PROBE = fileURLToPath(new URL("./page.js", import.meta.url));
let server: Server;
let browser: Browser;
let url = "";

before(async () => {
  // The browser first: where none is installed this throws, and a server opened before it would keep the run from ever ending.
  browser = await chromium.launch();
  const page = await readFile(FINE, "utf8");
  server = createServer((request, response) => {
    const name = (request.url ?? "/").replace(/^\/+/, "").split(/[?#]/)[0] ?? "";
    const fault = DEVICE_FAULTS.find((f) => f.name === name);
    response.writeHead(name === "fine" || fault ? 200 : 404, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    response.end(fault ? broken(page, fault) : page);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  await browser?.close();
  if (!server) return;
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
});

/** A phone that is a browser here. `keys`: the px its keyboard takes while a field has the focus; 0, and none comes up.
 *  `deaf`: the id of a field its keyboard never comes up for. */
async function phone(keys: number, deaf = ""): Promise<{ device: Device; page: Page }> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const device: Device = {
    name: "a browser standing in",
    kind: "chrome",
    async open(address) {
      await page.goto(address);
    },
    async evaluate(expression) {
      const value = await page.evaluate(expression);
      // The probe's own stand-in for a keyboard, up while a field really has the focus, as a device's is.
      if (keys > 0 && /\.(focus|blur)\(\)/.test(expression)) {
        await page.evaluate(`(() => {
          if (!window.__ui) return;
          const at = document.activeElement, typed = Boolean(at && at.matches("input, textarea") && at.id !== ${JSON.stringify(deaf)});
          __ui.keyboard(typed ? ${keys} : 0);
        })()`);
      }
      return value;
    },
    close: () => context.close(),
  };
  return { device, page };
}

const screen = (name: string): Screen => ({ name, path: `/${name}`, ready: "#note", overlays: [{ name: "Rename", open: [{ click: "#rename" }] }] });
const found = (findings: { rule: RuleId; screen: string }[], name: string) => [...new Set(findings.filter((f) => f.screen === name).map((f) => f.rule))].sort();

test("on a device the page that passes, passes, and each fault a browser can show is found", { timeout: 600_000 }, async () => {
  const { device } = await phone(300);
  // The part the device keeps for itself is the device's: a browser here keeps none.
  const faults = DEVICE_FAULTS.filter((fault) => !fault.inset);
  const product: Product = { product: "fixture", screens: [screen("fine"), ...faults.map((fault) => screen(fault.name))] };
  try {
    const report = await onDevice(product, { url, device, wait: 3000 });
    assert.deepEqual(report.findings.filter((f) => f.screen === "fine").map((f) => `${f.rule}: ${f.what} ${f.fault} (${f.when})`), []);
    for (const fault of faults) {
      const rules = found(report.findings, fault.name);
      for (const rule of fault.fails) assert.ok(rules.includes(rule), `${fault.name}: ${rule} was not found (found ${rules.join(", ") || "nothing"})`);
      for (const rule of rules) assert.ok([...fault.fails, ...(fault.also ?? [])].includes(rule), `${fault.name}: ${rule} is not its own`);
    }
    // A keyboard that covers the page and does not draw it up (the stand-in's): the field itself is under it, and that is said of the field.
    assert.ok(found(report.findings, "under-keyboard").includes("keyboard"), "a field under the keyboard was not found");
    assert.ok(found(report.findings, "sheet-under-keyboard").includes("keyboard"), "a sheet's field under the keyboard was not found");
    // Small text is found with the focus too, not only at rest.
    assert.ok(report.findings.some((f) => f.screen === "small-text" && f.rule === "field-text" && /with the focus/.test(f.fault)), "small text with the focus was not found");
  } finally {
    await device.close();
  }
});

test("a keyboard that never comes up is a finding for each field, whatever rules were asked for", { timeout: 120_000 }, async () => {
  const none = await phone(0);
  try {
    const report = await onDevice({ product: "fixture", screens: [{ name: "fine", path: "/fine", ready: "#note" }] }, { url, device: none.device, wait: 1500, only: ["bar-bottom"] });
    assert.deepEqual(report.findings.map((f) => f.rule), ["keyboard"]);
    assert.match(report.findings[0]?.fault ?? "", /no keyboard came up/);
    assert.equal(report.keyboards.length, 0);
  } finally {
    await none.device.close();
  }
  // One field's keyboard comes and another's does not: the one that came does not answer for the other.
  const some = await phone(300, "name");
  try {
    const report = await onDevice({ product: "fixture", screens: [screen("fine")] }, { url, device: some.device, wait: 1500 });
    assert.deepEqual(report.findings.map((f) => `${f.rule}: ${f.what}`), ["keyboard: input#name"]);
    assert.equal(report.keyboards.length, 1);
  } finally {
    await some.device.close();
  }
});

test("what a device cannot be given is said, not passed over", async () => {
  const { device } = await phone(0);
  try {
    await assert.rejects(onDevice({ product: "fixture", init: "seed.js", screens: [screen("fine")] }, { url, device }), /init/);
    await assert.rejects(onDevice({ product: "fixture", screens: [screen("fine")] }, { url, device, screens: ["fine", "nowhere"] }), /no screen named nowhere/);
    await assert.rejects(onDevice({ product: "fixture", screens: [screen("fine")] }, { url, device, ways: ["sideways"] }), /cannot turn/);
  } finally {
    await device.close();
  }
});

test("a browser that counts a box from what is seen (Safari on a device) is judged as one that counts from the layout", { timeout: 120_000 }, async () => {
  const { device, page } = await phone(0);
  try {
    await page.addInitScript({ path: PROBE });
    await page.goto(`${url}/fine`);
    const bars = () => page.evaluate(`JSON.stringify({ box: __ui.box(), bars: __ui.bars([]).map((bar) => bar.off), last: document.documentElement.lastElementChild.tagName })`).then((text) => JSON.parse(String(text)) as { box: { top: number; bottom: number }; bars: number[]; last: string });
    const high = (await bars()).box.bottom;
    assert.deepEqual((await bars()).bars, [0], "the composer is on the bottom edge as loaded");
    assert.equal((await bars()).last, "BODY", "the measuring leaves nothing on the page");
    // A keyboard of 300 px that covers the page, the page drawn 300 px up over it: what is seen is the layout's lower part.
    await page.evaluate(`__ui.keyboard(300, 300)`);
    await page.waitForTimeout(300);
    const chrome = await bars();
    assert.equal(chrome.box.top, 300, "Chrome counts from the layout: what is seen begins 300 px down it");
    // The same screen, in a browser that gives every box from the top of what is seen.
    await page.evaluate(`(() => {
      const own = Element.prototype.getBoundingClientRect;
      Element.prototype.getBoundingClientRect = function () {
        const r = own.call(this);
        return new DOMRect(r.x, r.y - 300, r.width, r.height);
      };
    })()`);
    const safari = await bars();
    assert.equal(safari.box.top, 0);
    assert.equal(safari.box.bottom, high - 300);
    assert.deepEqual(safari.bars, chrome.bars, "the bar is as far from the bottom edge of what is seen in both");
  } finally {
    await device.close();
  }
});

test("a device is judged with the screens listed for the size it is nearest to, the same way up", () => {
  assert.equal(nearest(1032, 1230), "1024x1366");
  assert.equal(nearest(1376, 886), "1366x1024");
  assert.equal(nearest(393, 760), "390x844");
  assert.equal(nearest(780, 340), "740x360");
});
