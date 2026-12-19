/**
 * AMP builds from its own directory only. Nothing under `amp/` imports a
 * file from the repository's `dynawalla/` tree, bundles one, or records a
 * hash of one, so a change in Dynawalla can never turn AMP's checks red
 * (docs/rewards.md, "Games"). Nothing under `src/` imports outside `amp/`
 * at all: the images build from `amp/` alone. The arcade kit's host side is
 * a generated copy (`src/arcade-kit`), checked here to reach only itself.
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

/** An import or export statement's specifier, statement by statement: the
 * kit's code has no semicolons and reads `value["from"]`. */
const statementSpecifier =
  /^\s*(?:import|export)\s[^"'`;]*?\bfrom\s*["']([^"'\n]+)["']|\bimport\(\s*["']([^"'\n]+)["']/gm;

/** AMP's copy of the arcade kit's host side (`npm run vendor` in arcade/kit). */
const kitCopy = join(amp, "src", "arcade-kit") + sep;

test("nothing under amp/src imports a file outside amp/: the images build from amp/ alone", () => {
  const found: string[] = [];
  for (const path of files(join(amp, "src"))) {
    if (path === self) continue;
    const text = readFileSync(path, "utf8");
    for (const [, spec] of text.matchAll(specifier))
      if (
        spec.startsWith(".") &&
        !resolve(dirname(path), spec).startsWith(amp + sep)
      )
        found.push(`${relative(amp, path)}: imports ${spec}`);
  }
  assert.deepEqual(found, []);
});

test("the arcade kit's copy reaches only itself, never dynawalla/", () => {
  const seen = new Set<string>();
  const queue = readdirSync(kitCopy)
    .filter((name) => name.endsWith(".ts"))
    .map((name) => join(kitCopy, name));
  assert.ok(queue.length > 0, "src/arcade-kit holds the kit's host side");
  const outside: string[] = [];
  while (queue.length > 0) {
    const path = queue.shift()!;
    if (seen.has(path)) continue;
    seen.add(path);
    const text = readFileSync(path, "utf8");
    if (dynawallaPath.test(text))
      outside.push(`${relative(amp, path)}: names a dynawalla/ path`);
    for (const [, statement, dynamic] of text.matchAll(statementSpecifier)) {
      const spec = (statement ?? dynamic)!;
      const target = resolve(dirname(path), spec);
      if (!spec.startsWith(".") || !target.startsWith(kitCopy))
        outside.push(`${relative(amp, path)}: imports ${spec}`);
      else queue.push(target);
    }
  }
  assert.deepEqual(outside, []);
});
