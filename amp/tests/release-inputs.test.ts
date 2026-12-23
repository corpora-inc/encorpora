/**
 * release-inputs.txt is the one list of directories the release images are
 * built from (docs/deployment.md, "Releases"). The deploy poll and CI both
 * read it, so a directory the build reads but the list lacks would merge and
 * wait for some later release. These tests hold the list to the build.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { moduleInputs } from "../scripts/module-key.mjs";

const amp = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function releaseInputs(): string[] {
  return readFileSync(resolve(amp, "release-inputs.txt"), "utf8")
    .split("\n")
    .map((line) => line.replace(/#.*/, "").trim())
    .filter(Boolean);
}

test("the list is plain directory paths, and starts with the build context", () => {
  const inputs = releaseInputs();
  // Every reader (bash, Python, the poll) parses these the same way.
  for (const path of inputs)
    assert.match(path, /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/, path);
  assert.equal(new Set(inputs).size, inputs.length, "no directory twice");
  assert.equal(inputs[0], basename(amp), "the context of every image");
});

test("the Dockerfile reads one directory tree from outside its context: `arcade`", () => {
  // A stage `FROM scratch AS <name>` with no instructions is a place for a
  // build context the pipeline gives (`--build-context <name>=<dir>`). Each
  // one is more directories the images are built from: name them in
  // release-inputs.txt, then here.
  const dockerfile = readFileSync(resolve(amp, "Dockerfile"), "utf8");
  const lines = dockerfile
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
  const given: string[] = [];
  lines.forEach((line, index) => {
    const stage = /^FROM\s+scratch\s+AS\s+(\S+)$/i.exec(line);
    const next = lines[index + 1] ?? "FROM";
    if (stage && /^FROM\s/i.test(next)) given.push(stage[1]);
  });
  assert.deepEqual(given, ["arcade"]);
  const inputs = releaseInputs();
  assert.ok(inputs.includes("arcade"), "the arcade context's games");
});

test("every file a module's key reads is under a listed directory", () => {
  const inputs = releaseInputs();
  const context = basename(amp);
  // The pipeline gives the shelf every listed directory but the context.
  const beside = inputs.filter((path) => path !== context && path !== "arcade");
  const listed = (path: string) =>
    inputs.some((input) => path === input || path.startsWith(`${input}/`));
  for (const [name, options] of [
    ["publications", {}],
    ["shelf", { with: beside }],
  ] as const) {
    const { paths } = moduleInputs(name, options);
    assert.ok(paths.length > 0, name);
    const outside = paths.filter((path: string) => !listed(path));
    assert.deepEqual(outside, [], `${name} reads outside release-inputs.txt`);
  }
  // Each of those is in the arcade context because the games read it.
  const read: string[] = moduleInputs("shelf", { with: beside }).paths;
  for (const input of beside)
    assert.ok(
      read.some((path) => path.startsWith(`${input}/`)),
      input,
    );
});
