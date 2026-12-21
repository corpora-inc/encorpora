import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { libraryPreview } from "../scripts/lib/dist-server";

test("library preview serves skill documents and leaves the learner's map to Vite", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "amp-library-"));
  t.after(() => rm(root, { force: true, recursive: true }));
  for (const [file, contents] of [
    ["pathways/paired-records/index.html", "Reading pairs in a list"],
    ["assets/library.js", "library script"],
    ["find/index.html", "library search"],
    ["films/count-objects/index.html", "lesson film"],
  ] as const) {
    await mkdir(join(root, file, ".."), { recursive: true });
    await writeFile(join(root, file), contents);
  }
  const preview = libraryPreview(root);
  const server = createServer((request, response) =>
    preview(request, response, () => response.end("app")),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.close();
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const get = (path: string) =>
    fetch(`http://127.0.0.1:${address.port}${path}`);

  for (const path of [
    "/pathways/paired-records",
    "/pathways/paired-records/?ref=map",
  ]) {
    const response = await get(path);
    assert.equal(response.status, 200);
    assert.equal(response.redirected, false);
    assert.match(response.headers.get("content-type")!, /^text\/html/);
    assert.equal(await response.text(), "Reading pairs in a list");
  }
  assert.equal((await get("/pathways/unknown")).status, 404);
  assert.equal(
    await (await get("/assets/library.js")).text(),
    "library script",
  );
  assert.equal(await (await get("/find/pairs")).text(), "library search");
  assert.equal(await (await get("/films/count-objects")).text(), "lesson film");
  for (const path of [
    "/pathways",
    "/pathways/",
    "/pathways?lesson=fd-link-count",
    "/family/f/kids/k/pathways",
    "/inventory",
    "/api/v1/catalog",
    "/assets/live-module.js",
  ]) {
    assert.equal(await (await get(path)).text(), "app", path);
  }
});
