// AMP's copy of the parts (bin/vendor.ts) is what the command writes, byte for byte: a part changed and not copied, or the copy edited by
// hand, fails here.

import assert from "node:assert/strict";
import { test } from "node:test";
import { present, vendored } from "../bin/vendor.ts";

test("AMP's copy of the parts is what `npm run vendor` writes", () => {
  const copy = vendored(), held = present();
  const said = "run `npm run vendor` in ui/parts";
  assert.deepEqual([...held.keys()].sort(), [...copy.keys()].sort(), `amp/src/house-ui holds other files than the parts: ${said}`);
  for (const [name, text] of copy) assert.equal(held.get(name), text, `amp/src/house-ui/${name} differs from ui/parts/src: ${said}`);
});

test("the copy carries AMP's theme and no other product's", () => {
  const themes = [...vendored().keys()].filter((name) => name.startsWith("themes/"));
  assert.deepEqual(themes, ["themes/amp.css"]);
});
