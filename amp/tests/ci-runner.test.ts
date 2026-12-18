import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

test("CI executes only selected entrypoints, propagates failures, and rejects unknown paths", () => {
  const directory = mkdtempSync(join(tmpdir(), "amp ci runner "));
  try {
    mkdirSync(join(directory, "scripts"));
    mkdirSync(join(directory, "tests"));
    for (const name of ["run-ci-tests.mjs", "ci-test-weights.json"])
      cpSync(
        new URL(`../scripts/${name}`, import.meta.url),
        join(directory, `scripts/${name}`),
      );
    symlinkSync(
      fileURLToPath(new URL("../node_modules", import.meta.url)),
      join(directory, "node_modules"),
      "dir",
    );
    writeFileSync(
      join(directory, "package.json"),
      JSON.stringify({
        type: "module",
        scripts: { "test:ui": "tsx scripts/verify-pass.ts" },
      }),
    );
    writeFileSync(
      join(directory, "tests/pass.test.ts"),
      'import test from "node:test"; test("selected pass", () => {});',
    );
    writeFileSync(
      join(directory, "tests/fail.test.ts"),
      'throw new Error("selected failure");',
    );
    writeFileSync(
      join(directory, "tests/pass.integration.ts"),
      'import test from "node:test"; test("selected database", () => {});',
    );
    writeFileSync(
      join(directory, "scripts/verify-pass.ts"),
      'console.log("selected browser");',
    );
    const environment = { ...process.env };
    delete environment.NODE_TEST_CONTEXT;
    const run = (lane: string, plan: unknown) =>
      spawnSync(
        process.execPath,
        [join(directory, "scripts/run-ci-tests.mjs"), lane],
        {
          encoding: "utf8",
          env: { ...environment, AMP_CI_PLAN: JSON.stringify(plan) },
        },
      );
    for (const [lane, selection] of [
      ["core", { core: ["tests/pass.test.ts"] }],
      ["database", { database: ["tests/pass.integration.ts"] }],
      ["browser", { browser_scripts: ["scripts/verify-pass.ts"] }],
    ] as const) {
      const result = run(lane, selection);
      assert.equal(result.status, 0, result.stderr + result.stdout);
      assert.match(result.stdout, /selected (pass|database|browser)/);
      assert.doesNotMatch(result.stdout, /selected failure/);
    }
    assert.notEqual(run("core", { core: ["tests/fail.test.ts"] }).status, 0);
    for (const plan of [
      null,
      {},
      { core: [] },
      { core: ["../escape.test.ts"] },
      { core: ["tests/missing.test.ts"] },
    ])
      assert.notEqual(run("core", plan).status, 0);
    assert.notEqual(run("typo", { core: ["tests/pass.test.ts"] }).status, 0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("CI shards run their own files and refuse a split that drops or repeats one", () => {
  const directory = mkdtempSync(join(tmpdir(), "amp ci shards "));
  try {
    mkdirSync(join(directory, "scripts"));
    mkdirSync(join(directory, "tests"));
    for (const name of ["run-ci-tests.mjs", "ci-test-weights.json"])
      cpSync(
        new URL(`../scripts/${name}`, import.meta.url),
        join(directory, `scripts/${name}`),
      );
    symlinkSync(
      fileURLToPath(new URL("../node_modules", import.meta.url)),
      join(directory, "node_modules"),
      "dir",
    );
    writeFileSync(
      join(directory, "package.json"),
      JSON.stringify({ type: "module", scripts: {} }),
    );
    for (const name of ["a", "b", "c"])
      writeFileSync(
        join(directory, `tests/${name}.test.ts`),
        `import test from "node:test"; test("ran ${name}", () => {});`,
      );
    const environment = { ...process.env };
    delete environment.NODE_TEST_CONTEXT;
    const run = (shard: string, plan: unknown, lane = "core") =>
      spawnSync(
        process.execPath,
        [join(directory, "scripts/run-ci-tests.mjs"), lane, "--shard", shard],
        {
          encoding: "utf8",
          env: { ...environment, AMP_CI_PLAN: JSON.stringify(plan) },
        },
      );
    const core = ["tests/a.test.ts", "tests/b.test.ts", "tests/c.test.ts"];
    const plan = (shards: string[][]) => ({ core, shards: { core: shards } });
    const first = run(
      "1/2",
      plan([["tests/a.test.ts", "tests/c.test.ts"], ["tests/b.test.ts"]]),
    );
    assert.equal(first.status, 0, first.stderr + first.stdout);
    assert.match(first.stdout, /ran a/);
    assert.match(first.stdout, /ran c/);
    assert.doesNotMatch(first.stdout, /ran b/);
    assert.match(first.stdout, /\[\d\/2\] ok [\d.]+s tests\/c\.test\.ts/);
    const second = run(
      "2/2",
      plan([["tests/a.test.ts", "tests/c.test.ts"], ["tests/b.test.ts"]]),
    );
    assert.equal(second.status, 0, second.stderr + second.stdout);
    assert.match(second.stdout, /ran b/);
    assert.doesNotMatch(second.stdout, /ran [ac]/);
    for (const [shard, shards] of [
      ["1/2", [["tests/a.test.ts"], ["tests/b.test.ts"]]], // c is in no shard
      [
        "1/2",
        [
          ["tests/a.test.ts", "tests/c.test.ts"],
          ["tests/b.test.ts", "tests/a.test.ts"],
        ],
      ],
      [
        "1/2",
        [
          ["tests/a.test.ts", "tests/c.test.ts"],
          ["tests/b.test.ts", "tests/d.test.ts"],
        ],
      ],
      ["2/2", [["tests/a.test.ts", "tests/b.test.ts", "tests/c.test.ts"], []]],
      ["1/3", [["tests/a.test.ts", "tests/c.test.ts"], ["tests/b.test.ts"]]],
      ["0/2", [["tests/a.test.ts", "tests/c.test.ts"], ["tests/b.test.ts"]]],
      ["first", [["tests/a.test.ts", "tests/c.test.ts"], ["tests/b.test.ts"]]],
    ] as const) {
      const result = run(shard, plan(shards.map((files) => [...files])));
      assert.notEqual(result.status, 0, `${shard} ${JSON.stringify(shards)}`);
      assert.doesNotMatch(result.stdout, /ran [abc]/);
    }
    assert.notEqual(run("1/1", { core }).status, 0);
    assert.notEqual(run("1/1", { browser_scripts: [] }, "browser").status, 0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("CI stops a file stuck in a synchronous child process and names it", () => {
  const directory = mkdtempSync(join(tmpdir(), "amp ci hang "));
  try {
    mkdirSync(join(directory, "scripts"));
    mkdirSync(join(directory, "tests"));
    cpSync(
      new URL("../scripts/run-ci-tests.mjs", import.meta.url),
      join(directory, "scripts/run-ci-tests.mjs"),
    );
    const weights = JSON.parse(
      readFileSync(
        new URL("../scripts/ci-test-weights.json", import.meta.url),
        "utf8",
      ),
    );
    // Two seconds for every file: the real floor is ten minutes.
    weights.limit = { multiple: 0, floor_seconds: 2 };
    writeFileSync(
      join(directory, "scripts/ci-test-weights.json"),
      JSON.stringify(weights),
    );
    symlinkSync(
      fileURLToPath(new URL("../node_modules", import.meta.url)),
      join(directory, "node_modules"),
      "dir",
    );
    writeFileSync(
      join(directory, "package.json"),
      JSON.stringify({ type: "module", scripts: {} }),
    );
    const pidFile = join(directory, "child.pid");
    // Like #2936: spawnSync with piped input, and a child that never ends.
    // spawnSync blocks the file's event loop, so no timer inside it can fire.
    writeFileSync(
      join(directory, "tests/hang.test.ts"),
      `import { spawnSync } from "node:child_process";
import test from "node:test";
test("waits on its child forever", () => {
  spawnSync(process.execPath, ["-e", ${JSON.stringify(
    'require("fs").writeFileSync(process.argv[1], String(process.pid)); setInterval(() => {}, 1000);',
  )}, ${JSON.stringify(pidFile)}], { input: "problems" });
});`,
    );
    writeFileSync(
      join(directory, "tests/pass.test.ts"),
      'import test from "node:test"; test("selected pass", () => {});',
    );
    const environment = { ...process.env };
    delete environment.NODE_TEST_CONTEXT;
    const started = Date.now();
    const result = spawnSync(
      process.execPath,
      [join(directory, "scripts/run-ci-tests.mjs"), "core"],
      {
        encoding: "utf8",
        env: {
          ...environment,
          AMP_CI_PLAN: JSON.stringify({
            core: ["tests/hang.test.ts", "tests/pass.test.ts"],
          }),
        },
        timeout: 60_000,
      },
    );
    assert.equal(result.status, 1, result.stderr + result.stdout);
    assert.ok(Date.now() - started < 30_000, "the limit did not stop the file");
    assert.match(result.stdout, /\] TIMEOUT [\d.]+s tests\/hang\.test\.ts/);
    assert.match(
      result.stdout,
      /tests\/hang\.test\.ts ran past its 2\.0s limit and was stopped/,
    );
    assert.match(result.stdout, /\] ok [\d.]+s tests\/pass\.test\.ts/);
    // The file's own child process is stopped with it.
    const pid = Number(readFileSync(pidFile, "utf8"));
    let alive = true;
    for (let attempt = 0; attempt < 20 && alive; attempt += 1) {
      try {
        process.kill(pid, 0);
        spawnSync("sleep", ["0.1"]);
      } catch {
        alive = false;
      }
    }
    assert.ok(!alive, `child process ${pid} outlived the stopped file`);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
