// The check, checked: a page that passes must pass at every size, and each
// fault put into it must fail its own rules and no others. Starts a browser.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { broken, FAULTS, SOUND } from "../fixtures/faults.ts";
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
    const fault = [...FAULTS, ...SOUND].find((f) => f.name === name);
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
  const failed = new Set(FAULTS.flatMap((fault) => fault.fails));
  // `loads` is the check's own: a screen that never shows, or a step that cannot be done.
  assert.deepEqual(RULES.map((rule) => rule.id).filter((id) => id !== "loads" && !failed.has(id)), []);
});

test("a screen that never shows what its entry says is ready fails, and is not passed over", { timeout: 120_000 }, async () => {
  const report = await run([{ name: "fine", path: "/fine", ready: "#no-such-thing" }], ["360x740"]);
  assert.deepEqual(report.findings.map((f) => f.rule), ["loads"]);
});
