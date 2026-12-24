#!/usr/bin/env node
// ui-check-device <screens.json> --url <where the product runs, as the device reaches it> | --serve <built directory>
//                 [--device ipad|android] [--udid <id>] [--python <path>] [--host <this machine's address on the network>] [--port n]
//                 [--screens name,...] [--only rule,rule] [--ways upright,sideways] [--shots dir] [--json file] [--lock dir] [--rules]
// ui-check-device --prove [--device ...] [--lock dir]
//
// The rules an emulated browser cannot prove, on a real browser on a device joined by a cable.
// --prove asks the device for the check's own page: it must pass, and each fault put into it must be found.

import { mkdir, readFile, rm, rmdir, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { networkInterfaces, userInfo } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { broken, DEVICE_FAULTS } from "../fixtures/faults.ts";
import { android } from "../src/android.ts";
import { type Device, DEVICE_RULES, onDevice, type Way } from "../src/device.ts";
import { ipad } from "../src/ipad.ts";
import { verdict } from "../src/report.ts";
import type { RuleId } from "../src/rules.ts";
import { type Product, readProduct, type Screen } from "../src/screens.ts";
import { serve } from "../src/serve.ts";

function list(value: string | undefined): string[] | undefined {
  return value === undefined ? undefined : value.split(",").map((part) => part.trim()).filter(Boolean);
}

/** The screens asked for. A name may hold a comma: the whole of what was typed is tried as one name first, then each name as far as it goes. */
function named(value: string | undefined, product: Product): string[] | undefined {
  if (value === undefined) return undefined;
  const all = product.screens.map((screen) => screen.name);
  if (all.includes(value.trim())) return [value.trim()];
  const out: string[] = [];
  let rest = value.split(",").map((part) => part.trim()).filter(Boolean);
  while (rest.length > 0) {
    // The longest run of parts that is a screen's name.
    let took = 0;
    for (let n = rest.length; n > 0 && took === 0; n--) if (all.includes(rest.slice(0, n).join(", "))) took = n;
    if (took === 0) throw new Error(`no screen named ${rest[0]}: one of ${all.join("; ")}`);
    out.push(rest.slice(0, took).join(", "));
    rest = rest.slice(took);
  }
  return out;
}

/** This machine's address on the network the device is on: the first one that is not its own loopback. */
function address(): string {
  for (const found of Object.values(networkInterfaces())) for (const a of found ?? []) if (a.family === "IPv4" && !a.internal) return a.address;
  throw new Error("this machine has no address on a network: say one with --host");
}

/** One rig, one user: the directory is made by whoever holds the device, and nobody else can make it. */
async function hold(dir: string): Promise<() => Promise<void>> {
  try {
    await mkdir(dir);
  } catch {
    throw new Error(`${dir} is there: someone else holds the device. Its file says who.`);
  }
  const note = path.join(dir, "owner");
  const release = async () => {
    await rm(note, { force: true });
    await rmdir(dir).catch((error: unknown) => console.error(`ui-check-device: ${dir} could not be removed (${error instanceof Error ? error.message : String(error)}): remove it by hand`));
  };
  try {
    await writeFile(note, `ui-check-device, ${userInfo().username}, pid ${process.pid}\ntaken ${new Date().toISOString()}\n`);
  } catch (error) {
    await release();
    throw error;
  }
  return release;
}

/** The check's own page and each fault put into it, served to the network. */
async function fixture(host: string, port: number): Promise<{ close(): Promise<void> }> {
  const page = await readFile(fileURLToPath(new URL("../fixtures/fine.html", import.meta.url)), "utf8");
  const server = createServer((request, response) => {
    const name = (request.url ?? "/").replace(/^\/+/, "").split(/[?#]/)[0] ?? "";
    const fault = DEVICE_FAULTS.find((f) => f.name === name);
    if (name !== "fine" && !fault) {
      response.writeHead(404).end("no such page");
      return;
    }
    response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    response.end(fault ? broken(page, fault) : page);
  });
  await new Promise<void>((done, fail) => {
    server.once("error", fail);
    server.listen(port, host, done);
  });
  return {
    close: () =>
      new Promise((done) => {
        server.closeAllConnections();
        server.close(() => done());
      }),
  };
}

/** The lane, proved on the device: each way up, the page that passes must pass, and each fault must fail its own rules and no others.
 *  A keyboard must have come up, or nothing under one was proved. */
async function prove(device: Device, url: string, log: (line: string) => void): Promise<number> {
  const screen = (name: string): Screen => ({ name, path: `/${name}`, ready: "#note", overlays: [{ name: "Rename", open: [{ click: "#rename" }] }] });
  const product: Product = { product: "the check's own page", screens: [screen("fine"), ...DEVICE_FAULTS.map((fault) => screen(fault.name))] };
  const report = await onDevice(product, { url, device, log });
  let wrong = 0;
  const shown = new Set<string>();
  const unshown = new Set<string>();
  for (const judged of report.judged) {
    const fault = DEVICE_FAULTS.find((f) => f.name === judged.screen);
    const mine = report.findings.filter((f) => f.screen === judged.screen && f.size === judged.size);
    const found = [...new Set(mine.map((f) => f.rule))].sort();
    // A fault only one browser shows is asked only of that browser; a device that keeps none of its screen for itself has no home bar to lie under.
    const cannot = fault?.shows && fault.shows !== report.kind ? `${report.kind === "chrome" ? "Chrome" : "Safari"} does not show it` : fault?.fails.includes("safe-area") && report.insets === 0 ? "this device keeps none of its screen for itself" : "";
    const must = cannot ? [] : (fault?.fails ?? []);
    const may = new Set([...(fault?.fails ?? []), ...(fault?.also ?? [])]);
    const missed = must.filter((rule) => !found.includes(rule));
    const extra = found.filter((rule) => !may.has(rule));
    const good = missed.length === 0 && extra.length === 0;
    if (!good) wrong++;
    else if (fault && cannot) unshown.add(`${fault.name} (${cannot})`);
    else if (fault) shown.add(fault.name);
    console.log(`${good ? "ok   " : "WRONG"}  ${judged.screen} on ${judged.size}: ${found.length ? `found ${found.join(", ")}` : "nothing found"}${cannot ? `; not asked: ${cannot}` : ""}${missed.length ? `; missed ${missed.join(", ")}` : ""}${extra.length ? `; not its own: ${extra.join(", ")}` : ""}`);
    if (!good) for (const f of mine.filter((f) => extra.includes(f.rule) || missed.length > 0)) console.log(`        ${f.rule}: ${f.what} ${f.fault} (${f.when})`);
  }
  if (report.keyboards.length === 0) {
    wrong++;
    console.log("WRONG  no keyboard came up on the device: nothing under one was proved");
  }
  const ways = new Set(report.judged.map((j) => j.size)).size;
  const not = unshown.size ? ` Not asked of it: ${[...unshown].join("; ")}.` : "";
  console.log(`\nui-check-device --prove: ${wrong === 0 ? `proved on ${report.device}, ${ways} way${ways === 1 ? "" : "s"} up: the page that passes, passes, and each of the ${shown.size} faults asked of it is found.${not}` : `NOT proved on ${report.device}: ${wrong} wrong.`}`);
  return wrong === 0 ? 0 : 1;
}

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      url: { type: "string" },
      serve: { type: "string" },
      device: { type: "string", default: "ipad" },
      udid: { type: "string" },
      python: { type: "string" },
      host: { type: "string" },
      port: { type: "string" },
      screens: { type: "string" },
      only: { type: "string" },
      ways: { type: "string" },
      prove: { type: "boolean" },
      shots: { type: "string" },
      json: { type: "string" },
      lock: { type: "string" },
      rules: { type: "boolean" },
    },
  });
  if (values.rules) {
    for (const rule of DEVICE_RULES) console.log(`${rule.id}\n    ${rule.fails}`);
    return 0;
  }
  const file = positionals[0];
  if (!file && !values.prove) {
    console.error("ui-check-device <screens.json> --url <url the device reaches> | --serve <dir> [--device ipad|android] [--udid id] [--host address] [--port n] [--screens name,...] [--only rule,rule] [--ways upright,sideways] [--shots dir] [--json file] [--lock dir] [--rules]\nui-check-device --prove [--device ipad|android] [--lock dir]");
    return 2;
  }
  if (values.device !== "ipad" && values.device !== "android") throw new Error(`--device ${values.device}: ipad or android`);
  if (values.prove && (file || values.serve || values.screens || values.only)) throw new Error("--prove judges the check's own page and nothing else: leave out the list, --serve, --screens and --only, or leave out --prove");
  if (values.url && (values.serve || values.prove)) throw new Error("--url names a product that is already running: leave out --serve and --prove, which serve one themselves");
  const ways = list(values.ways);
  for (const way of ways ?? []) if (way !== "upright" && way !== "sideways") throw new Error(`--ways ${way}: upright, sideways or both`);
  const product: Product = file ? (await readProduct(file)).product : { product: "", screens: [] };
  const screens = named(values.screens, product);
  const only = list(values.only);
  if (only?.length === 0) throw new Error("--only names no rule: nothing would be judged");
  for (const rule of only ?? []) if (!DEVICE_RULES.some((known) => known.id === rule)) throw new Error(`no rule ${rule} on a device: one of ${DEVICE_RULES.map((r) => r.id).join(", ")}`);
  const log = (line: string) => console.error(line);
  let release = async () => {};
  let served: { close(): Promise<void> } | null = null;
  let device: Device | null = null;
  // Whatever way the run ends, the device, the server and the lock are let go: also when it is stopped from the keyboard.
  let tidied = false;
  const tidy = async () => {
    if (tidied) return;
    tidied = true;
    await device?.close().catch(() => {});
    await served?.close().catch(() => {});
    await release();
  };
  const stopped = () => void tidy().finally(() => process.exit(130));
  process.once("SIGINT", stopped);
  process.once("SIGTERM", stopped);
  try {
    if (values.lock) release = await hold(values.lock);
    // What is served is served at one address of this machine, the one the device is given, on a port that stays the same so the device's tab
    // is used again. An Android device reaches this machine through the cable (`adb reverse`), by the machine's own name for itself.
    const port = Number(values.port ?? 4801);
    const host = values.device === "android" ? "127.0.0.1" : (values.host ?? address());
    if (values.prove) served = await fixture(host, port);
    else if (values.serve) served = await serve(values.serve, { host, port });
    const url = values.url ?? (served ? `http://${host}:${port}` : product.url);
    if (!url) throw new Error("say where the product runs, as the device reaches it: --url <url>, or --serve <built directory>");
    if (values.shots) await mkdir(values.shots, { recursive: true });
    device = values.device === "android" ? await android({ ...(values.udid ? { serial: values.udid } : {}), url, log }) : await ipad({ ...(values.udid ? { udid: values.udid } : {}), ...(values.python ? { python: values.python } : {}), log });
    log(`${device.name}, at ${url}`);
    if (values.prove) return await prove(device, url, log);
    const report = await onDevice(product, { url, device, log, ...(screens ? { screens } : {}), ...(only ? { only: only as RuleId[] } : {}), ...(ways ? { ways: ways as Way[] } : {}), ...(values.shots ? { shots: values.shots } : {}) });
    if (values.json) await writeFile(values.json, `${JSON.stringify(report, null, 2)}\n`);
    // Sorted as a browser run's: a fault on the product's known list and an advisory rule's finding are printed and fail nothing.
    const sorted = verdict(report);
    const failing = sorted.blocking;
    const waiting = [...sorted.known.map(({ line, known }) => ({ line, mark: "known", why: known.why })), ...sorted.advisory.map((line) => ({ line, mark: "advisory", why: "" }))];
    const waits = waiting.length;
    for (const judged of report.judged) {
      const here = (line: { screen: string; sizes: string[] }) => line.screen === judged.screen && line.sizes.includes(judged.size);
      const mine = failing.filter(here);
      const others = waiting.filter(({ line }) => here(line));
      console.log(`${mine.length > 0 ? "FAIL" : others.length > 0 ? "known" : "pass"}  ${report.product} · ${judged.screen}  (${judged.size})`);
      for (const line of mine) console.log(`      ${line.rule}: ${line.what} ${line.fault}\n        ${line.when}`);
      for (const { line, mark, why } of others) console.log(`      ${mark}  ${line.rule}: ${line.what} ${line.fault}\n        ${line.when}${why ? `\n        waits: ${why}` : ""}`);
    }
    const keys = report.keyboards.length ? `; its keyboard came up ${report.keyboards.length} times, ${Math.min(...report.keyboards)} to ${Math.max(...report.keyboards)} px` : "; no keyboard came up";
    console.log(`\nui-check-device: ${failing.length === 0 ? "pass" : `FAIL, ${failing.length} fault${failing.length === 1 ? "" : "s"}`}${waits > 0 ? `, ${waits} known or advisory` : ""}. ${report.judged.length} screen${report.judged.length === 1 ? "" : "s"} on ${report.device}${keys}.`);
    return failing.length === 0 ? 0 : 1;
  } finally {
    await tidy();
  }
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(`ui-check-device: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  },
);
