/**
 * Module keys (scripts/module-key.mjs, docs/deployment.md "Modules"). The
 * deploy pipeline builds a module only when no stored output has its key, so
 * a key that misses an input ships a stale output: these tests hold the key
 * to every input of the real build, and away from code it can't reach.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
// esbuild comes with tsx and vite; the render image bundles with it too.
import { build } from "esbuild";
import { renderStages } from "../scripts/publication-cache";
import { moduleInputs, moduleKey } from "../scripts/module-key.mjs";

const amp = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** A small repository shaped like this one. */
const fixture: Record<string, string> = {
  "amp/Dockerfile": `ARG NODE_IMAGE=node:22
FROM \${NODE_IMAGE} AS node-base
RUN apt-get install ca-certificates
FROM node-base AS dependencies
COPY package.json package-lock.json ./
RUN npm ci
FROM node-base AS chrome
COPY browser-security.mjs ./browser-security.mjs
RUN install chromium
FROM chrome AS pdf-build
COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
RUN tsx scripts/build-pdf-release.ts /app/pdf-release
FROM scratch AS module-publications
COPY --from=pdf-build /app/pdf-release /app/artifacts
FROM scratch AS arcade
FROM node-base AS arcade-shelf
COPY --from=arcade . ./
RUN node arcade/kit/shelf.ts arcade/games /app/arcade-shelf
FROM scratch AS module-shelf
COPY --from=arcade-shelf /app/arcade-shelf /app/arcade-shelf
FROM node-base AS api
COPY --link --from=module-shelf / /
COPY --link --from=module-publications / /
CMD ["node", "main.mjs"]
`,
  "amp/scripts/build-pdf-release.ts": `import { lessons } from "../src/content/lessons";
import type { Meter } from "../src/rewards/meter";
export type Unused = Meter;
console.log(lessons);
`,
  "amp/scripts/publications.ts": `import { Worker } from "node:worker_threads";
import { documents } from "./publication-documents";
const out = new URL("../artifacts/publications/", import.meta.url);
new Worker(new URL("./publication-hashes.ts", import.meta.url));
console.log(documents, out);
`,
  "amp/scripts/publication-documents.ts": `export const documents = [];\n`,
  "amp/scripts/publication-hashes.ts": `import { lessons } from "../src/content/lessons.js";\nconsole.log(lessons);\n`,
  "amp/scripts/publish-book.ts": `import { book } from "../books/garden/book.js";\nconsole.log(book);\n`,
  "amp/scripts/install-browser.mjs": `export {};\n`,
  "amp/src/content/lessons.ts": `import { print } from "./print";\nexport const lessons = [print];\n`,
  "amp/src/content/print.tsx": `import { readFileSync } from "node:fs";
export const print = readFileSync(new URL("../web/theme.css", import.meta.url), "utf8");
`,
  "amp/src/web/theme.css": `body { color: black; }\n`,
  "amp/src/web/features/Games.tsx": `export const Games = () => null;\n`,
  "amp/src/rewards/meter.ts": `export type Meter = { seconds: number };\n`,
  "amp/src/rewards/store.ts": `export const store = 1;\n`,
  "amp/books/garden/book.ts": `export const book = "garden";\n`,
  "amp/src/publishing/book.ts": `export const render = 1;\n`,
  "amp/package.json": `{"type":"module"}\n`,
  "amp/package-lock.json": `{"lockfileVersion":3}\n`,
  "amp/tsconfig.json": `{}\n`,
  "amp/.dockerignore": `node_modules\n`,
  "amp/browser-security.mjs": `export {};\n`,
  "arcade/kit/shelf.ts": `export const shelf = 1;\n`,
  // A game that uses the engine beside the arcade (the shelf follows no imports).
  "arcade/games/hop/index.ts": `export const hop = "built with the engine";\n`,
  "engine/sdk.ts": `export const sdk = 1;\n`,
  "docs/readme.md": `# repository\n`,
};

function repository(files = fixture): string {
  const root = mkdtempSync(join(tmpdir(), "amp-module-key-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  execFileSync("git", ["init", "-q"], { cwd: root });
  execFileSync("git", ["add", "-A"], { cwd: root });
  return root;
}

const keys = (root: string) => ({
  publications: moduleKey("publications", { root, app: join(root, "amp") }),
  shelf: moduleKey("shelf", { root, app: join(root, "amp"), with: ["engine"] }),
});

function edit(root: string, path: string, change: (text: string) => string) {
  const file = join(root, path);
  writeFileSync(file, change(readFileSync(file, "utf8")));
}

test("the same tree gives the same keys, wherever it is and whenever its files were written", () => {
  const a = repository();
  const b = mkdtempSync(join(tmpdir(), "amp-module-key-copy-"));
  try {
    const before = keys(a);
    assert.match(before.publications, /^[0-9a-f]{64}$/);
    assert.match(before.shelf, /^[0-9a-f]{64}$/);
    assert.notEqual(before.publications, before.shelf);
    assert.deepEqual(keys(a), before);
    const later = new Date("2030-01-01T00:00:00Z");
    utimesSync(join(a, "amp/src/content/lessons.ts"), later, later);
    utimesSync(join(a, "arcade/kit/shelf.ts"), later, later);
    assert.deepEqual(keys(a), before);
    cpSync(a, b, { recursive: true });
    assert.deepEqual(keys(b), before);
  } finally {
    rmSync(a, { recursive: true, force: true });
    rmSync(b, { recursive: true, force: true });
  }
});

test("a change inside a module changes its key and only its key", () => {
  const cases: [string, (text: string) => string, "publications" | "shelf"][] =
    [
      // Reached by import, by .js specifier, by a worker URL, by a stylesheet URL.
      ["amp/src/content/lessons.ts", (t) => t + "// more\n", "publications"],
      [
        "amp/scripts/publication-hashes.ts",
        (t) => t + "// more\n",
        "publications",
      ],
      [
        "amp/src/web/theme.css",
        (t) => t.replace("black", "navy"),
        "publications",
      ],
      [
        "amp/books/garden/book.ts",
        (t) => t.replace("garden", "meadow"),
        "publications",
      ],
      ["amp/src/publishing/book.ts", (t) => t + "// more\n", "publications"],
      ["amp/package-lock.json", (t) => t.replace("3", "4"), "publications"],
      [
        "amp/package.json",
        () => `{"type":"module","dependencies":{"katex":"1"}}\n`,
        "publications",
      ],
      ["amp/tsconfig.json", () => `{"compilerOptions":{}}\n`, "publications"],
      [
        "amp/Dockerfile",
        (t) => t.replace("install chromium", "install chromium-beta"),
        "publications",
      ],
      [
        "amp/Dockerfile",
        (t) => t.replace("RUN npm ci", "RUN npm install"),
        "publications",
      ],
      ["arcade/kit/shelf.ts", (t) => t + "// more\n", "shelf"],
      ["arcade/games/hop/index.ts", (t) => t + "// more\n", "shelf"],
      ["engine/sdk.ts", (t) => t + "// more\n", "shelf"],
      [
        "amp/Dockerfile",
        (t) => t.replace("arcade/games /app", "arcade/games --lean /app"),
        "shelf",
      ],
    ];
  for (const [path, change, module] of cases) {
    const root = repository();
    try {
      const before = keys(root);
      edit(root, path, change);
      const after = keys(root);
      const other = module === "shelf" ? "publications" : "shelf";
      assert.notEqual(
        after[module],
        before[module],
        `${path} changes ${module}`,
      );
      assert.equal(after[other], before[other], `${path} leaves ${other}`);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

test("a change elsewhere in AMP (rewards, the app's screens, the api image, docs) leaves both keys", () => {
  for (const [path, change] of [
    ["amp/src/rewards/meter.ts", (t: string) => t + "export const x = 1;\n"],
    ["amp/src/rewards/store.ts", (t: string) => t + "// more\n"],
    ["amp/src/web/features/Games.tsx", (t: string) => t + "// more\n"],
    [
      "amp/Dockerfile",
      (t: string) =>
        t.replace(
          'CMD ["node", "main.mjs"]',
          'CMD ["node", "--flag", "main.mjs"]',
        ),
    ],
    ["docs/readme.md", (t: string) => t + "more\n"],
    // npm scripts: the image never runs one to build the PDFs.
    [
      "amp/package.json",
      () => `{"type":"module","scripts":{"test:new":"tsx x"}}\n`,
    ],
  ] as const) {
    const root = repository();
    try {
      const before = keys(root);
      edit(root, path, change);
      assert.deepEqual(keys(root), before, path);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

test("executable bits count; untracked files in a checkout don't", () => {
  const root = repository();
  try {
    const before = keys(root);
    writeFileSync(join(root, "arcade/games/hop/notes.txt"), "local\n");
    mkdirSync(join(root, "arcade/games/hop/node_modules"), { recursive: true });
    writeFileSync(join(root, "arcade/games/hop/node_modules/x.js"), "1\n");
    assert.deepEqual(keys(root), before);
    execFileSync("chmod", ["+x", join(root, "arcade/kit/shelf.ts")]);
    assert.notEqual(keys(root).shelf, before.shelf);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

const diskKeys = (root: string) => ({
  publications: moduleKey("publications", {
    root,
    app: join(root, "amp"),
    files: "disk",
  }),
  shelf: moduleKey("shelf", {
    root,
    app: join(root, "amp"),
    with: ["engine"],
    files: "disk",
  }),
});

test("on a fresh checkout, files on disk give the keys git's tracked files give", () => {
  const origin = repository();
  const clone = mkdtempSync(join(tmpdir(), "amp-module-key-clone-"));
  try {
    execFileSync(
      "git",
      ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "tree"],
      { cwd: origin },
    );
    execFileSync("git", ["clone", "-q", origin, clone]);
    const tracked = keys(clone);
    assert.deepEqual(diskKeys(clone), tracked);
    assert.deepEqual(keys(origin), tracked);
    // Installed dependencies are never input, in either mode.
    for (const at of ["arcade/games/hop", "engine", "amp/books/garden"]) {
      mkdirSync(join(clone, at, "node_modules/x"), { recursive: true });
      writeFileSync(join(clone, at, "node_modules/x/index.js"), "1\n");
    }
    assert.deepEqual(diskKeys(clone), tracked);
    assert.deepEqual(keys(clone), tracked);
    // Disk mode reads what is there: a stray file changes its key, not git's.
    writeFileSync(join(clone, "arcade/games/hop/notes.txt"), "local\n");
    assert.notEqual(diskKeys(clone).shelf, tracked.shelf);
    assert.deepEqual(keys(clone), tracked);
  } finally {
    rmSync(origin, { recursive: true, force: true });
    rmSync(clone, { recursive: true, force: true });
  }
});

test("an import the key can't follow fails it, never a narrower key", () => {
  for (const [path, text, message] of [
    [
      "amp/src/content/lessons.ts",
      `import { x } from "./missing";\n`,
      /can't resolve \.\/missing/,
    ],
    [
      "amp/src/content/lessons.ts",
      "const m = await import(`./${name}.ts`);\n",
      /computed import/,
    ],
    [
      "amp/src/content/lessons.ts",
      `const m = await import(name);\n`,
      /computed import/,
    ],
    [
      "amp/src/content/print.tsx",
      "readFileSync(new URL(name, import.meta.url));\n",
      /computed import/,
    ],
  ] as const) {
    const root = repository({ ...fixture, [path]: text });
    try {
      assert.throws(() => keys(root), message, path);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
  const root = repository();
  try {
    // Tracked, not on disk: a sparse checkout that left it out.
    rmSync(join(root, "engine/sdk.ts"));
    assert.throws(() => keys(root), /tracked but missing/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the CLI prints the key the function computes", () => {
  const root = repository();
  try {
    const script = join(amp, "scripts/module-key.mjs");
    // The CLI's app directory is its own: run a copy inside the fixture.
    cpSync(script, join(root, "amp/scripts/module-key.mjs"));
    cpSync(
      join(amp, "scripts/dockerfile-stages.mjs"),
      join(root, "amp/scripts/dockerfile-stages.mjs"),
    );
    execFileSync("git", ["add", "-A"], { cwd: root });
    const run = (...args: string[]) =>
      execFileSync(
        process.execPath,
        [join(root, "amp/scripts/module-key.mjs"), ...args],
        {
          encoding: "utf8",
        },
      ).trim();
    assert.equal(run("publications", "--root", root), keys(root).publications);
    assert.equal(
      run("shelf", "--root", root, "--with", "engine"),
      keys(root).shelf,
    );
    assert.deepEqual(run("shelf", "--root", root, "--list").split("\n"), [
      "arcade/games/hop/index.ts",
      "arcade/kit/shelf.ts",
      "amp/Dockerfile (stages of module-shelf)",
    ]);
    assert.throws(() => run("nothing"), /no module nothing/);
    assert.throws(() => run("shelf", "--files", "tree"), /git or disk/);
    // Disk mode needs no git: the pipeline runs it where there is none.
    const noGit = (...args: string[]) =>
      execFileSync(
        process.execPath,
        [join(root, "amp/scripts/module-key.mjs"), ...args],
        { encoding: "utf8", env: { PATH: "/nonexistent" } },
      ).trim();
    assert.equal(
      noGit("publications", "--root", root, "--files", "disk"),
      keys(root).publications,
    );
    assert.equal(
      noGit("shelf", "--root", root, "--files", "disk", "--with", "engine"),
      keys(root).shelf,
    );
    assert.throws(() => noGit("shelf", "--root", root), /git|ENOENT/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// The real tree.

const real = moduleInputs("publications");
const realPaths = new Set(real.paths);

test("the PDFs' key holds every file the release build imports", async () => {
  // esbuild follows imports as the build's tsx does; the key must hold all
  // of them (and may hold more: URLs it opens, whole trees, the toolchain).
  const result = await build({
    absWorkingDir: amp,
    entryPoints: [
      "scripts/build-pdf-release.ts",
      "scripts/publications.ts",
      "scripts/publication-hashes.ts",
      "scripts/publish-book.ts",
    ],
    bundle: true,
    platform: "node",
    format: "esm",
    packages: "external",
    metafile: true,
    write: false,
    outdir: "out",
    logLevel: "silent",
  });
  const imported = Object.keys(result.metafile.inputs).map((p) => `amp/${p}`);
  assert.ok(imported.length > 500, `${imported.length} files imported`);
  assert.deepEqual(
    imported.filter((p) => !realPaths.has(p)),
    [],
  );
});

test("the PDFs' key holds no rewards, app screens or server code", () => {
  const outside = real.paths.filter((p) =>
    /^amp\/src\/(rewards|web\/features|web\/app|server\/(?!api-error\.ts$))/.test(
      p,
    ),
  );
  assert.deepEqual(outside, []);
  for (const p of [
    "amp/src/web/theme.css",
    "amp/src/web/ui/tokens.css",
    "amp/scripts/publication-hashes.ts",
  ])
    assert.ok(realPaths.has(p), `${p}: opened by URL`);
});

test("the shelf's key holds the arcade and what the caller adds, nothing of AMP", () => {
  const shelf = moduleInputs("shelf");
  assert.ok(shelf.paths.length > 50);
  assert.deepEqual(
    shelf.paths.filter((p) => !p.startsWith("arcade/")),
    [],
  );
  assert.match(shelf.stages, /AS module-shelf\b/);
  assert.match(shelf.stages, /AS arcade-shelf\b/);
  assert.doesNotMatch(shelf.stages, /AS (pdf-build|api|build)$/m);
});

test("every file the PDF stages copy from the build context is in the key", () => {
  // COPY lines without --from in the stages the module reaches. `.` is the
  // whole context: the build reads from it only what its imports reach.
  const sources = [
    ...real.stages.matchAll(/^\s*COPY\s+(?!.*--from)(.*)$/gm),
  ].flatMap((m) =>
    m[1]!
      .trim()
      .split(/\s+/)
      .filter((t) => !t.startsWith("--"))
      .slice(0, -1),
  );
  assert.ok(sources.includes("package-lock.json"), sources.join(" "));
  assert.deepEqual(
    sources.filter((s) => s !== "." && !realPaths.has(`amp/${s}`)),
    [],
  );
});

test("every file the PDF build reaches that opens files by path is accounted for", () => {
  // What each opens. Imports and `new URL` files are followed by the key;
  // what is opened by a computed path is listed here, with why the key
  // covers it. A new one fails until it is added (to the key if it reads an
  // input, here either way).
  const known: Record<string, string> = {
    "amp/browser-security.mjs": "checks the installed browser exists",
    "amp/scripts/install-browser.mjs": "checks the installed browser exists",
    "amp/scripts/build-pdf-release.ts":
      "src/ and books/ for the books' rebuild check, and its own outputs",
    "amp/scripts/pdf-release.ts": "the release it verifies",
    "amp/scripts/publication-cache.ts":
      "prior PDFs and manifests (outputs and the seed)",
    "amp/scripts/publish-book.ts": "the PDF it wrote",
    "amp/src/books/publication.ts": "built book PDFs",
    "amp/src/content/print-exercise.tsx": "stylesheets by URL (followed)",
    "amp/src/content/print-fonts.ts":
      "KaTeX's stylesheet and fonts (package-lock.json)",
    "amp/src/publishing/source-manifest.ts":
      "books/ and src/publishing/ (trees in the key)",
  };
  const readers = real.paths.filter(
    (p) =>
      /\.(m?[jt]sx?)$/.test(p) &&
      /\b(readFileSync|readFile|readdirSync|readdir|createReadStream|opendirSync|opendir|existsSync|statSync)\b/.test(
        readFileSync(join(real.root, p), "utf8"),
      ),
  );
  assert.deepEqual(readers.filter((p) => !(p in known)).sort(), []);
});

test("the module stages leave the PDF renderer's fingerprint as it was", () => {
  const dockerfile = readFileSync(join(amp, "Dockerfile"), "utf8");
  const stages = renderStages(dockerfile);
  assert.doesNotMatch(stages, /module-/);
  assert.match(real.stages, /AS module-publications\b/);
  assert.match(real.stages, /AS pdf-build\b/);
  assert.doesNotMatch(real.stages, /AS (api|web|render|build|arcade-shelf)$/m);
  // The api image takes both modules whole, by named context or built here.
  assert.match(dockerfile, /^COPY --link --from=module-publications \/ \/$/m);
  assert.match(dockerfile, /^COPY --link --from=module-shelf \/ \/$/m);
});
