import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  DATA_USE_STUDY,
  dataUse,
  effectiveAt,
} from "../src/policy/data-use.js";
import { STUDY_CODE } from "../src/research/participants.js";

const read = (path: string) =>
  readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("the notice, the ask and the server share one version and one date", async () => {
  assert.match(DATA_USE_STUDY, STUDY_CODE);
  // The day begins at midnight Eastern.
  assert.equal(effectiveAt.toISOString(), `${dataUse.effective}T05:00:00.000Z`);

  // Every place that shows or records the words reads the module, and none
  // holds a copy.
  for (const path of [
    "../corpora-site/src/legal.tsx",
    "src/web/features/research/DataUseAsk.tsx",
    "src/web/features/privacy/DataUsePanel.tsx",
    "src/web/features/research/api.ts",
    "src/research/data-use.ts",
    "src/web/lib/terms-shown.ts",
  ]) {
    const source = await read(path);
    assert.match(source, /from "[./a-z]*policy\/data-use(\.js)?"/, path);
    for (const words of [dataUse.version, dataUse.ask.body, dataUse.effective])
      assert.ok(!source.includes(words), `${path} copies "${words}"`);
  }
});
