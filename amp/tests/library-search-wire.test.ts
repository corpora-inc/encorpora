import assert from "node:assert/strict";
import test from "node:test";
import { buildSearchIndex } from "../src/library/search/build-index";
import { createLibrarySearch } from "../src/library/search/engine";
import { restoreIndex, serializeIndex } from "../src/library/search/wire";

test("library and film indexes preserve every row, weight and result through JSON", async () => {
  for (const scope of ["library", "films"] as const) {
    const { index } = await buildSearchIndex({ scope });
    const copy = restoreIndex(JSON.parse(serializeIndex(index)));
    assert.deepEqual(copy, index);
    const before = createLibrarySearch(index),
      after = createLibrarySearch(copy);
    for (const query of [
      "spanning tree",
      "logical equivalence",
      "6.NS.A.1",
      "pythagorus",
    ])
      assert.deepEqual(after.search(query), before.search(query));
    if (scope === "library")
      assert.ok(
        after
          .search("spanning tree")
          .pages.some((page) => page.path === "/pathways/spanning-trees"),
      );
  }
});

test("semantic entries preserve empty rows, escaped characters and large page numbers", async () => {
  const { index } = await buildSearchIndex();
  const data = {
    ...index,
    semantic: true,
    near: [[], [57, 80, 0, 35], [], [65536, 100], [0xd800 - 35, 57]],
  };
  const stored = JSON.parse(serializeIndex(data));
  assert.deepEqual(restoreIndex(stored), data);
  assert.throws(() => restoreIndex({ ...stored, v: 1 }), /version/);
  stored.near[2] = "";
  assert.throws(() => restoreIndex(stored), /columns/);
  assert.throws(() => serializeIndex({ ...data, near: [[1]] }), /integer/);
});
