import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  AGREEMENT_VERSION,
  agreements,
  currentAgreement,
} from "../src/schools/agreement.js";
import { AI_RECORDS_AGREEMENTS } from "../src/schools/ai-records.js";

const EARLIER = "2026-11-06";

test("the text a school accepted is still there, word for word", () => {
  const { lead, promises, sections } = agreements.get(EARLIER)!;
  assert.equal(
    createHash("sha256")
      .update(JSON.stringify([lead, promises, sections]))
      .digest("hex"),
    "3dddd4480a2f165d5f4a47a5e5f79f96b77f7a687c0c88a721736be64f44b9e4",
    "a published version never changes: publish a new one",
  );
});

test("the current version covers AI help and research; the earlier does not", () => {
  assert.equal(agreements.get(AGREEMENT_VERSION), currentAgreement);
  assert.ok(AGREEMENT_VERSION > EARLIER, "versions are dates, in order");
  assert.deepEqual([...AI_RECORDS_AGREEMENTS], [AGREEMENT_VERSION]);
  const text = (version: string) =>
    JSON.stringify(agreements.get(version)!.sections);
  for (const words of [
    "share data in that form with researchers",
    "to provide AI help",
    "potential child sexual abuse material",
    "The School can turn AI help off.",
  ]) {
    assert.ok(text(AGREEMENT_VERSION).includes(words), words);
    assert.ok(!text(EARLIER).includes(words), words);
  }
  assert.deepEqual(
    currentAgreement.sections.map(({ heading }) => heading),
    agreements.get(EARLIER)!.sections.map(({ heading }) => heading),
  );
});
