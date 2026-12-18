/**
 * AMP builds from its own directory only. Nothing under `amp/` imports a
 * file from the repository's `dynawalla/` tree, bundles one, or records a
 * hash of one, so a change in Dynawalla can never turn AMP's checks red
 * (docs/rewards.md, "Games").
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const amp = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repository = resolve(amp, "..");
const self = fileURLToPath(import.meta.url);

/** Built, installed or vendored output: never AMP's own source. */
const skipped = new Set(["node_modules", "dist", "artifacts", "models", ".git"]);
/** Files that can import, bundle, copy or hash another file. Prose (`.md`)
 * may name Dynawalla; it builds nothing. */
const code = new Set([
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".mjs",
  ".cjs",
  ".json",
  ".html",
  ".css",
  ".conf",
  ".yml",
  ".yaml",
  ".sh",
  ".sql",
]);

function* files(directory: string): Generator<string> {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (skipped.has(entry.name)) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (
      entry.isFile() &&
      (code.has(extname(entry.name)) || entry.name === "Dockerfile")
    )
      yield path;
  }
}

/** A path into the repository's `dynawalla/` tree, however it is spelled:
 * `../dynawalla/…`, `dynawalla/games/…`, or with any run of `../` before it. */
const dynawallaPath = /(?:^|[^\w.@-])(?:\.\.?\/)*dynawalla\//;
/** A module specifier: `from "…"`, `import("…")`, `require("…")`. */
const specifier =
  /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)["']([^"']+)["']/g;

test("nothing under amp/ imports, bundles or hashes a file under dynawalla/", () => {
  const dynawalla = join(repository, "dynawalla") + sep;
  const found: string[] = [];
  for (const path of files(amp)) {
    if (path === self) continue;
    const text = readFileSync(path, "utf8");
    const at = relative(amp, path);
    if (dynawallaPath.test(text)) found.push(`${at}: names a dynawalla/ path`);
    for (const [, spec] of text.matchAll(specifier))
      if (
        spec.startsWith(".") &&
        resolve(dirname(path), spec).startsWith(dynawalla)
      )
        found.push(`${at}: imports ${spec}`);
  }
  assert.deepEqual(found, []);
});
