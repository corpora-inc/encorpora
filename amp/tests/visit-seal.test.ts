import test from "node:test";
import assert from "node:assert/strict";
import {
  digestOf,
  isVisitNonce,
  newVisitNonce,
  seal,
  signEntry,
  unseal,
  verifyEntries,
  visitExpired,
  visitKeys,
  type SentEntry,
  type VisitKeys,
} from "../src/server/visit/seal.js";
import { visitPrior, visitStarts } from "../src/learning/visit-start.js";
import { ADULT_START_SD } from "../src/learning/frontier.js";

/* Answering before an account: the browser holds the visit, and these keep it
   honest (src/server/visit/seal.ts). */
const LINK = "l".repeat(16) + "k".repeat(16);
const keys = () => visitKeys({}, LINK)!;
const place = (nonce: string, index = 0) =>
  ({ nonce, start: "3-5", index }) as const;

/** A signed visit of `count` answers, as the attempt route builds it. */
function signed(k: VisitKeys, nonce: string, count: number) {
  const entries: SentEntry[] = [];
  for (let index = 0; index < count; index++) {
    const digest = digestOf(seal(k, place(nonce, index), { index }));
    const record = JSON.stringify({ index, correct: index % 2 === 0 });
    const mac = signEntry(
      k,
      { nonce, start: "3-5" },
      index,
      digest,
      record,
      entries.at(-1)?.mac ?? "",
    );
    entries.push({ digest, record, mac });
  }
  return entries;
}

test("visit keys derive from the link secret, and none without one", () => {
  const derived = visitKeys({}, LINK);
  assert.ok(derived);
  assert.equal(derived.current.id, "l");
  // A fixed label: the same secret gives the same keys after a restart...
  assert.deepEqual(visitKeys({}, LINK)!.current.seal, derived.current.seal);
  // ...never the secret itself, and sealing and signing differ.
  assert.notDeepEqual(derived.current.seal, Buffer.from(LINK).subarray(0, 32));
  assert.notDeepEqual(derived.current.seal, derived.current.sign);
  // No secret, or one too short to trust: visits are unavailable.
  assert.equal(visitKeys({}, null), null);
  assert.equal(visitKeys({}, undefined), null);
  assert.equal(visitKeys({}, "short"), null);
});

test("AMP_VISIT_KEYS replaces the link secret and rotates", () => {
  const a = "a".repeat(40);
  const b = "b".repeat(40);
  const old = visitKeys({ AMP_VISIT_KEYS: `v1:${a}` }, LINK)!;
  assert.equal(old.current.id, "v1");
  const nonce = newVisitNonce();
  const sealed = seal(old, place(nonce), { answer: "42" });
  const entries = signed(old, nonce, 2);
  // A new current key keeps the old one readable until it is dropped.
  const rotated = visitKeys({ AMP_VISIT_KEYS: `v2:${b}, v1:${a}` }, LINK)!;
  assert.equal(rotated.current.id, "v2");
  assert.deepEqual(unseal(rotated, place(nonce), sealed), { answer: "42" });
  assert.equal(verifyEntries(rotated, { nonce, start: "3-5" }, entries), true);
  const dropped = visitKeys({ AMP_VISIT_KEYS: `v2:${b}` }, LINK)!;
  assert.equal(unseal(dropped, place(nonce), sealed), null);
  assert.equal(verifyEntries(dropped, { nonce, start: "3-5" }, entries), false);
  // A malformed setting stops the server at boot rather than guessing.
  for (const bad of ["v1", `l:${a}`, "v1:short", `V1:${a}`, `:${a}`])
    assert.throws(
      () => visitKeys({ AMP_VISIT_KEYS: bad }, LINK),
      /AMP_VISIT_KEYS/,
    );
});

test("a sealed problem opens only with the key, at its own place", () => {
  const k = keys();
  const nonce = newVisitNonce();
  // The answer is long on purpose: random bytes hold any two given characters
  // about once in a thousand runs, and never hold twenty.
  const answer = "seventeen-and-a-half";
  const problem = { public: { id: "p1" }, answer, explanation: "why" };
  const sealed = seal(k, place(nonce, 3), problem);
  // Nothing readable in what the browser holds.
  const body = Buffer.from(sealed.split(".")[3]!, "base64url").toString(
    "latin1",
  );
  assert.equal(body.includes("answer"), false);
  assert.equal(body.includes(answer), false);
  assert.deepEqual(unseal(k, place(nonce, 3), sealed), problem);
  // Another place, visit or start; another server; a changed byte.
  assert.equal(unseal(k, place(nonce, 4), sealed), null);
  assert.equal(unseal(k, place(newVisitNonce(), 3), sealed), null);
  assert.equal(unseal(k, { nonce, start: "6-8", index: 3 }, sealed), null);
  assert.equal(
    unseal(visitKeys({}, "x".repeat(32))!, place(nonce, 3), sealed),
    null,
  );
  const parts = sealed.split(".");
  const bytes = Buffer.from(parts[3]!, "base64url");
  bytes[0] ^= 1;
  parts[3] = bytes.toString("base64url");
  assert.equal(unseal(k, place(nonce, 3), parts.join(".")), null);
  assert.equal(unseal(k, place(nonce, 3), "v1.l.x.y"), null);
  assert.equal(unseal(k, place(nonce, 3), "nonsense"), null);
});

test("signed answers can't be changed, reordered, dropped or spliced", () => {
  const k = keys();
  const nonce = newVisitNonce();
  const visit = { nonce, start: "3-5" } as const;
  const entries = signed(k, nonce, 4);
  assert.equal(verifyEntries(k, visit, entries), true);
  assert.equal(verifyEntries(k, visit, []), true);
  const changed = entries.map((e) => ({ ...e }));
  changed[1]!.record = changed[1]!.record.replace("false", "true");
  assert.equal(verifyEntries(k, visit, changed), false);
  assert.equal(verifyEntries(k, visit, [...entries].reverse()), false);
  // The first answer dropped: every later one names its place.
  assert.equal(verifyEntries(k, visit, entries.slice(1)), false);
  const other = signed(k, newVisitNonce(), 4);
  assert.equal(
    verifyEntries(k, visit, [entries[0]!, other[1]!, ...entries.slice(2)]),
    false,
  );
  assert.equal(verifyEntries(k, { ...visit, start: "6-8" }, entries), false);
  const swapped = entries.map((e) => ({ ...e }));
  swapped[2]!.digest = entries[3]!.digest;
  assert.equal(verifyEntries(k, visit, swapped), false);
  assert.equal(
    verifyEntries(k, visit, [{ ...entries[0]!, mac: "l.forged" }]),
    false,
  );
  assert.equal(
    verifyEntries(k, visit, [{ ...entries[0]!, mac: "zz.forged" }]),
    false,
  );
});

test("a visit's name carries when it began, and it lasts 14 days", () => {
  const now = Date.UTC(2026, 11, 3);
  const nonce = newVisitNonce(now);
  assert.equal(isVisitNonce(nonce), true);
  assert.equal(isVisitNonce("short.abc"), false);
  assert.equal(isVisitNonce(`${nonce}.x`), false);
  assert.equal(visitExpired(nonce, now + 13 * 86_400_000), false);
  assert.equal(visitExpired(nonce, now + 15 * 86_400_000), true);
  // From the future (a forged time): refused too.
  assert.equal(visitExpired(nonce, now - 10 * 60_000), true);
});

test("each start is a place on the grade axis; Not sure is wide at grade 3", () => {
  assert.deepEqual(
    visitStarts.map((start) => visitPrior(start).start),
    [1, 4, 7, 9, 10, 11, 12, 3],
  );
  assert.equal(visitPrior("not-sure").startSd, ADULT_START_SD);
  for (const start of visitStarts) {
    assert.equal(visitPrior(start).gradeStart, false);
    if (start !== "not-sure")
      assert.equal(visitPrior(start).startSd, undefined);
  }
});
