#!/usr/bin/env node
// What a product makes for itself where the house has a part (README.md). In a pull request it fails on what the change ADDS;
// what was there before is counted by --list.
//
//   node ui/own/own.mjs [--base <commit>] [--root <repository>]     what this change adds (the working tree against where it left main)
//   node ui/own/own.mjs --base <commit> --head <commit>             the same for a change already made, by today's house.json
//   node ui/own/own.mjs --list [product]                            what each product still makes by hand
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { added } from "./src/compare.mjs";
import { judge, READS, sizeNames } from "./src/read.mjs";
import { RULES } from "./src/rules.mjs";
import { products } from "./src/scope.mjs";

const argv = process.argv.slice(2);
const flag = (/** @type {string} */ name) => { const i = argv.indexOf(name); const v = i < 0 ? undefined : argv[i + 1]; return v?.startsWith("--") ? undefined : v; };
const git = (/** @type {string[]} */ ...a) => execFileSync("git", ["-C", root, ...a], { encoding: "utf8", maxBuffer: 1 << 29, stdio: ["ignore", "pipe", "pipe"] });
/** What git says, or nothing where it finds nothing or cannot tell. */
const ask = (/** @type {string[]} */ ...a) => { try { return git(...a); } catch { return ""; } };

let root = resolve(flag("--root") ?? ".");
root = git("rev-parse", "--show-toplevel").trim();
const scope = products(JSON.parse(readFileSync(join(root, "house.json"), "utf8")));
for (const path of scope.paths) if (!existsSync(join(root, path))) { console.log(`own: house.json names ${path}, which is not there: change or drop its line`); process.exitCode = 1; }
const judged = (/** @type {string} */ path) => READS.test(path) && scope.of(path) !== undefined;

if (argv.includes("--list")) list(flag("--list"));
else change();

/** The custom properties each product uses as type sizes, in the working tree or at a commit. All of the product is asked, not only what changed. */
function sizesOf(/** @type {(string | undefined)[]} */ ...at) {
  /** @type {Map<string, Set<string>>} */
  const by = new Map();
  for (const commit of at)
    for (const one of ask("grep", ...(commit ? [] : ["--untracked"]), "-zIE", "font(-size)?[[:space:]]*:[^;]*var\\(", ...(commit ? [commit] : []), "--", "*.css", "*.scss").split("\n")) {
      const cut = one.indexOf("\0"), path = one.slice(0, cut).replace(commit ? `${commit}:` : "", ""), product = cut > 0 ? scope.of(path) : undefined;
      if (product) by.set(product, new Set([...(by.get(product) ?? []), ...sizeNames(one.slice(cut + 1))]));
    }
  return (/** @type {string} */ product) => by.get(product) ?? new Set();
}

/** A file of the working tree: nothing where it is a link, a directory or gone. */
function here(/** @type {string} */ path) {
  const at = join(root, path);
  return existsSync(at) && lstatSync(at).isFile() ? readFileSync(at, "utf8") : "";
}

function list(/** @type {string | undefined} */ only) {
  const rules = Object.keys(RULES), sizes = sizesOf(undefined);
  /** @type {Map<string, Map<string, number>>} */
  const all = new Map();
  /** @type {string[]} */
  const reasons = [], places = [];
  for (const f of git("ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0")) {
    if (!judged(f)) continue;
    const product = /** @type {string} */ (scope.of(f)), mine = all.get(product) ?? new Map();
    all.set(product, mine);
    const { hits, excused } = judge(f, here(f), sizes(product));
    for (const h of hits) { mine.set(h.rule, (mine.get(h.rule) ?? 0) + 1); if (only === product) places.push(`${f}:${h.line}  ${h.text}  (${h.rule})`); }
    for (const e of excused) { mine.set("excused", (mine.get("excused") ?? 0) + 1); if (only === product) reasons.push(`${f}:${e.line}  ${e.rule}: ${e.why}`); }
  }
  if (only && !all.has(only)) { console.log(`own: no product ${only}: one of ${[...all.keys()].join(", ")}`); process.exitCode = 1; return; }
  const cols = [...rules, "excused"], wide = Math.max(8, ...[...all.keys()].map((k) => k.length));
  console.log(["".padEnd(wide), ...cols.map((c) => c.padStart(Math.max(6, c.length)))].join("  "));
  for (const [product, mine] of [...all].sort(([a], [b]) => a.localeCompare(b))) if (!only || only === product) console.log([product.padEnd(wide), ...cols.map((c) => String(mine.get(c) ?? 0).padStart(Math.max(6, c.length)))].join("  "));
  if (only) for (const one of [...places, ...(reasons.length ? ["", "with a reason beside them:"] : []), ...reasons]) console.log(one);
}

function change() {
  const asked = flag("--base") ?? "origin/main", head = flag("--head"), base = ask("merge-base", asked, head ?? "HEAD").trim();
  if (!base) {
    console.log(`own: git finds no commit that ${asked} and ${head ?? "HEAD"} share: fetch the whole history (git fetch --unshallow origin), or name a base with --base`);
    process.exitCode = 2;
    return;
  }
  // Each entry: `:mode mode sha sha kind`, then its path or two. A link or a repository inside this one is no file to read.
  const plain = (/** @type {string | undefined} */ mode) => mode?.startsWith("100");
  /** @type {{ was?: string, now?: string }[]} */
  const files = [];
  const raw = git("diff", "--raw", "-z", "-M", "--abbrev=7", base, ...(head ? [head] : []), "--").split("\0");
  for (let i = 0; i + 1 < raw.length; ) {
    const [before, after, , , kind = ""] = (raw[i++] ?? "").slice(1).split(" "), one = raw[i++] ?? "", two = /^[RC]/.test(kind) ? (raw[i++] ?? "") : one;
    files.push({ ...(plain(before) && kind[0] !== "C" ? { was: one } : {}), ...(plain(after) ? { now: two } : {}) });
  }
  // What git does not know yet, so a run before the commit says the same as the run after it.
  if (!head) for (const f of git("ls-files", "-z", "--others", "--exclude-standard").split("\0")) if (f) files.push({ now: f });
  const mine = files.filter((f) => (f.now !== undefined && judged(f.now)) || (f.was !== undefined && judged(f.was)));
  const side = (/** @type {string | undefined} */ path, /** @type {(p: string) => string} */ read) => (path !== undefined && judged(path) ? { path, product: /** @type {string} */ (scope.of(path)), text: read(path) } : undefined);
  const faults = mine.length === 0 ? [] : added(mine.map((f) => ({ was: side(f.was, (p) => git("show", `${base}:${p}`)), now: side(f.now, (p) => (head ? git("show", `${head}:${p}`) : here(p))) })), sizesOf(base, head));
  if (!faults.length) return void console.log(`own: nothing added that the house has a part for (${mine.length} interface files changed)`);
  for (const f of faults) {
    const rule = RULES[/** @type {keyof typeof RULES} */ (f.rule)];
    console.log(`own: ${f.path}:${f.line}  ${f.text}\n     ${rule.is}. Take ${rule.take}.`);
    if (process.env["GITHUB_ACTIONS"]) console.log(`::error file=${f.path},line=${f.line},title=${f.rule}::${f.text}: ${rule.is}. Take ${rule.take}.`);
  }
  console.log(`\nown: ${faults.length} added. If no part fits, extend ui/parts. If this one is different in kind, say why beside it: ui-own ${faults[0]?.rule}: <the reason> (ui/own/README.md)`);
  process.exitCode = 1;
}
