#!/usr/bin/env node
/**
 * A module's key (docs/deployment.md, "Modules"): the SHA-256 of every input
 * that can change what the module builds. The deploy pipeline stores each
 * module's output under its key and builds it only when no output has that
 * key, so an input left out here ships a stale output, and an extra input only
 * costs a rebuild. When unsure, include it.
 *
 *   node scripts/module-key.mjs <module> [--root <repository>] [--with <dir>]...
 *        [--files git|disk] [--list]
 *
 * prints the key, or with --list the inputs, one repository path a line.
 * `--with` adds a directory of the repository (for the shelf, the caller adds
 * the code the games import: the same directories it gives the build).
 *
 * The key hashes, in a fixed order, each input's repository path, whether it
 * is executable or a link, and its bytes; never a time. Directories count
 * their files tracked by git (`--files git`, the default), or every file on
 * disk (`--files disk`): on a fresh checkout both give the same key. The
 * Dockerfile counts only the module target's stages
 * (scripts/dockerfile-stages.mjs). Node's standard library only (and git in
 * git mode): the deploy pipeline runs this in a sandbox with no network, no
 * credentials and nothing installed, in disk mode.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  lstatSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  statSync,
} from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { dockerfileStages } from "./dockerfile-stages.mjs";

/** Bump to change every key at once. */
const VERSION = "amp-module-key 1";

/**
 * Each module: the Dockerfile target that builds it alone, and its inputs,
 * as paths relative to the app directory (`amp/`).
 *
 * - `entries`: scripts the build runs; every file they import, or open by
 *   `new URL("…", import.meta.url)`, follows, transitively. Type-only imports
 *   are erased and are not followed. Packages are `package-lock.json`.
 * - `trees`: directories counted whole (their tracked files).
 * - `files`: single files.
 * - `omit`: top-level fields of a JSON file in `files` that can't change the
 *   output, left out of its hash.
 */
export const modules = {
  publications: {
    target: "module-publications",
    // The release build and the two scripts it runs by path. Their imports
    // reach the print HTML's sources (lessons, content, figures, styles read
    // by URL) and the hashing workers.
    entries: [
      "scripts/build-pdf-release.ts",
      "scripts/publications.ts",
      "scripts/publish-book.ts",
    ],
    // Read by path, not imported: each book's validation.json records the
    // hash of every source under these (src/publishing/source-manifest.ts).
    trees: ["books", "src/publishing"],
    // The toolchain: dependencies (Chromium, KaTeX's fonts, tsx), compiler
    // settings, the browser install the image runs (the Dockerfile's chrome
    // stage copies these two), and what the build context leaves out.
    files: [
      "package.json",
      "package-lock.json",
      "tsconfig.json",
      ".dockerignore",
      "browser-security.mjs",
      "scripts/install-browser.mjs",
    ],
    // npm scripts: the image installs with --ignore-scripts and runs tsx
    // directly, so a new test script renders nothing again.
    omit: { "package.json": ["scripts"] },
  },
  shelf: {
    target: "module-shelf",
    // The arcade: the kit and every game. The build reads nothing of amp/.
    entries: [],
    trees: ["../arcade"],
    files: [],
  },
};

const CODE = /\.(?:[cm]?[jt]sx?)$/;
const EXTENSIONS = [
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".json",
];
// A statement's specifier: `import … from "x"`, `export … from "x"`. Group 1
// is set for a type-only statement.
const FROM =
  /(?:^|[^\w$.])(?:import|export)(\s+type)?\s[^"'`;]*?\bfrom\s*["']([^"'\n]+)["']/g;
const BARE = /(?:^|[^\w$.])import\s*["']([^"'\n]+)["']/g;
const CALL =
  /(?:^|[^\w$.])(?:import|require)\s*\(\s*(["'`])([^"'`\n$]*)\1\s*\)/g;
const URL_REF =
  /\bnew\s+URL\(\s*(["'`])([^"'`\n$]*)\1\s*,\s*import\.meta\.url\s*\)/g;
// What cannot be followed: a computed import, require or URL.
const COMPUTED = [
  /(?:^|[^\w$.])(?:import|require)\s*\(\s*(?![\s)"'`]|`[^`$]*`)/,
  /(?:^|[^\w$.])(?:import|require)\s*\(\s*`[^`]*\$\{/,
  /\bnew\s+URL\(\s*(?!["'`]|`[^`$]*`)[^)]*,\s*import\.meta\.url/,
  /\bnew\s+URL\(\s*`[^`]*\$\{[^)]*,\s*import\.meta\.url/,
];

const isFile = (path) => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

/** The file a relative specifier names, as TypeScript and tsx resolve it. */
function resolveSpecifier(from, specifier) {
  const base = resolve(dirname(from), specifier);
  const candidates = [base];
  const js = /\.[cm]?jsx?$/.exec(base);
  if (js) {
    const stem = base.slice(0, -js[0].length);
    candidates.push(...[".ts", ".tsx", ".mts", ".cts"].map((e) => stem + e));
  }
  candidates.push(
    ...EXTENSIONS.map((e) => base + e),
    ...EXTENSIONS.map((e) => join(base, `index${e}`)),
  );
  return candidates.find(isFile);
}

/** Every file the entries reach, as absolute paths. */
function reach(entries, root) {
  const seen = new Set();
  const queue = [...entries];
  const problems = [];
  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    if (!CODE.test(file)) continue;
    const text = readFileSync(file, "utf8");
    const at = relative(root, file);
    for (const pattern of COMPUTED)
      if (pattern.test(text))
        problems.push(
          `${at}: a computed import, require or URL can't be followed`,
        );
    const imports = [
      ...[...text.matchAll(FROM)].filter((m) => !m[1]).map((m) => m[2]),
      ...[...text.matchAll(BARE)].map((m) => m[1]),
      ...[...text.matchAll(CALL)].map((m) => m[2]),
    ];
    for (const specifier of imports) {
      if (!specifier.startsWith(".")) continue;
      const target = resolveSpecifier(file, specifier);
      if (target) queue.push(target);
      else problems.push(`${at}: can't resolve ${specifier}`);
    }
    // A URL beside the module is a file it opens (a stylesheet, a worker), or
    // a directory or output it writes: only existing files count.
    for (const [, , specifier] of text.matchAll(URL_REF)) {
      const target = resolve(dirname(file), specifier);
      if (isFile(target)) queue.push(target);
    }
  }
  if (problems.length) throw new Error(`module-key: ${problems.join("; ")}`);
  return seen;
}

/**
 * The files of a directory. `git`: those git tracks (a checkout with local
 * files). `disk`: every file under it, for a fresh checkout read where git
 * is not available (the deploy pipeline's sandbox); there the two are the
 * same set. Both leave out `.git` and every `node_modules`: installed
 * dependencies are never an input (packages are their lock files, and the
 * games' stage deletes every node_modules before it builds), so a local
 * install can't change a key and the modes agree.
 */
function tree(root, directory, mode) {
  const skipped = (path) => /(^|\/)(node_modules|\.git)(\/|$)/.test(path);
  if (mode === "git") {
    const path = relative(root, directory).split(sep).join("/");
    const listed = execFileSync(
      "git",
      ["-C", root, "ls-files", "-z", "--", path],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        maxBuffer: 256 * 1024 * 1024,
      },
    );
    const files = listed
      .split("\0")
      .filter((p) => p && !skipped(p))
      .map((p) => join(root, p));
    for (const file of files)
      if (!lstatOrNull(file))
        throw new Error(
          `module-key: ${relative(root, file)} is tracked but missing (a sparse checkout without it?)`,
        );
    return files;
  }
  const files = [];
  const walk = (at) => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      if (skipped(entry.name)) continue;
      const child = join(at, entry.name);
      if (entry.isDirectory()) walk(child);
      else files.push(child);
    }
  };
  walk(directory);
  return files;
}

const lstatOrNull = (path) => {
  try {
    return lstatSync(path);
  } catch {
    return null;
  }
};

const defaultApp = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function gitRoot(app) {
  try {
    return execFileSync("git", ["-C", app, "rev-parse", "--show-toplevel"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return dirname(app);
  }
}

/**
 * A module's inputs: repository paths, sorted, and the Dockerfile stages.
 * @param {string} name
 * @param {{ app?: string, root?: string, with?: readonly string[], files?: "git" | "disk" }} [options]
 */
export function moduleInputs(name, options = {}) {
  const module = modules[name];
  if (!module)
    throw new Error(
      `module-key: no module ${name} (${Object.keys(modules).join(", ")})`,
    );
  // Real paths, so a root given through a link still contains the app.
  const mode = options.files ?? "git";
  if (mode !== "git" && mode !== "disk")
    throw new Error(`module-key: --files is git or disk, not ${mode}`);
  const app = realpathSync(resolve(options.app ?? defaultApp));
  const root = realpathSync(
    resolve(options.root ?? (mode === "git" ? gitRoot(app) : dirname(app))),
  );
  const files = new Set();
  const inside = (path) => {
    const at = relative(root, path);
    if (at.startsWith("..") || resolve(root, at) !== path)
      throw new Error(`module-key: ${path} is outside the repository ${root}`);
    return at;
  };
  for (const file of reach(
    module.entries.map((entry) => join(app, entry)),
    root,
  ))
    files.add(inside(file));
  for (const directory of [
    ...module.trees.map((t) => join(app, t)),
    ...(options.with ?? []).map((w) => join(root, w)),
  ]) {
    if (!lstatOrNull(directory)?.isDirectory())
      throw new Error(
        `module-key: ${relative(root, directory)} is not a directory`,
      );
    for (const file of tree(root, directory, mode)) files.add(inside(file));
  }
  /** @type {Record<string, string[]>} repository path -> fields left out */
  const omit = {};
  for (const file of module.files) {
    const path = join(app, file);
    if (!isFile(path))
      throw new Error(`module-key: ${relative(root, path)} is missing`);
    files.add(inside(path));
    const fields = module.omit?.[file];
    if (fields) omit[inside(path).split(sep).join("/")] = fields;
  }
  const dockerfile = join(app, "Dockerfile");
  const stages = dockerfileStages(
    readFileSync(dockerfile, "utf8"),
    module.target,
  );
  // The stages decide the Dockerfile's part; the file itself is not an input.
  files.delete(inside(dockerfile));
  const paths = [...files]
    .map((p) => p.split(sep).join("/"))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return {
    root,
    paths,
    dockerfile: inside(dockerfile).split(sep).join("/"),
    target: module.target,
    stages,
    omit,
  };
}

/**
 * The module's key: 64 hex characters.
 * @param {string} name
 * @param {{ app?: string, root?: string, with?: readonly string[], files?: "git" | "disk" }} [options]
 */
export function moduleKey(name, options = {}) {
  const { root, paths, dockerfile, target, stages, omit } = moduleInputs(
    name,
    options,
  );
  const hash = createHash("sha256").update(`${VERSION}\0${name}\0`);
  for (const path of paths) {
    const absolute = join(root, path);
    const stat = lstatSync(absolute);
    const link = stat.isSymbolicLink();
    let bytes = link
      ? Buffer.from(readlinkSync(absolute))
      : readFileSync(absolute);
    if (omit[path]) {
      const json = JSON.parse(bytes.toString("utf8"));
      for (const field of omit[path]) delete json[field];
      bytes = Buffer.from(JSON.stringify(json));
    }
    const kind = link ? "l" : stat.mode & 0o111 ? "x" : "-";
    hash.update(`${path}\0${kind}\0${bytes.length}\0`).update(bytes);
  }
  hash
    .update(`${dockerfile}:${target}\0${Buffer.byteLength(stages)}\0`)
    .update(stages);
  return hash.digest("hex");
}

function main(argv) {
  const [name, ...rest] = argv;
  const options = { with: [] };
  let list = false;
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === "--root" && rest[i + 1]) options.root = rest[++i];
    else if (arg === "--with" && rest[i + 1]) options.with.push(rest[++i]);
    else if (arg === "--files" && rest[i + 1]) options.files = rest[++i];
    else if (arg === "--list") list = true;
    else throw new Error(`module-key: unexpected argument ${arg}`);
  }
  if (!name)
    throw new Error(
      `usage: module-key.mjs <${Object.keys(modules).join("|")}> [--root <repository>] [--with <dir>]... [--files git|disk] [--list]`,
    );
  if (list) {
    const { paths, dockerfile, target } = moduleInputs(name, options);
    process.stdout.write(
      [...paths, `${dockerfile} (stages of ${target})`].join("\n") + "\n",
    );
  } else process.stdout.write(`${moduleKey(name, options)}\n`);
}

// Run directly (the main module's URL is its real path, links resolved).
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : error}\n`);
    process.exit(1);
  }
}
