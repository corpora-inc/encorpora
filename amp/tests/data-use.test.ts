import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { DATA_USE_STUDY, dataUse } from "../src/policy/data-use.js";
import { STUDY_CODE } from "../src/research/participants.js";

const read = (path: string) =>
  readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("the notice, the ask and the server share one version and one date", async () => {
  assert.match(DATA_USE_STUDY, STUDY_CODE);
  // The newest migration that records the terms basis holds both.
  const names = (await readdir(new URL("../migrations/", import.meta.url)))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  let grant = "";
  for (const name of names) {
    const sql = await read(`migrations/${name}`);
    if (sql.includes("FUNCTION amp_research_grant_terms_basis()")) grant = sql;
  }
  assert.ok(grant.includes(`'${dataUse.version}'`), "the version");
  assert.ok(
    grant.includes(`timestamptz '${dataUse.effective} 00:00 America/New_York'`),
    "the effective date",
  );
  assert.ok(grant.includes(`'${DATA_USE_STUDY}'`), "the study");

  // Every place that shows or records the words reads the module, and none
  // holds a copy.
  for (const path of [
    "../corpora-site/src/legal.tsx",
    "src/web/features/research/DataUseAsk.tsx",
    "src/web/features/privacy/DataUsePanel.tsx",
    "src/web/features/research/api.ts",
    "src/research/data-use.ts",
  ]) {
    const source = await read(path);
    assert.match(source, /from "[./a-z]*policy\/data-use(\.js)?"/, path);
    for (const words of [dataUse.version, dataUse.ask.body, dataUse.effective])
      assert.ok(!source.includes(words), `${path} copies "${words}"`);
  }
});
