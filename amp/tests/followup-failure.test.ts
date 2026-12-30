/**
 * A failed run of the follow-up job says what failed, and says nothing
 * private (src/parent-followup/failure.ts).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { runFailure, safeWords } from "../src/parent-followup/failure.js";

test("a database timeout is named with its code and where it was thrown", () => {
  const error = Object.assign(
    new Error("canceling statement due to statement timeout"),
    { code: "57014", detail: "Key (email)=(someone@example.com) exists." },
  );
  error.name = "DatabaseError";
  error.stack = [
    "DatabaseError: canceling statement due to statement timeout",
    "    at Parser.parse (/app/node_modules/pg-protocol/dist/parser.js:39:38)",
    "    at deliverDue (/app/amp/src/parent-followup/worker.ts:412:9)",
    "    at main (/app/amp/scripts/parent-followup.ts:40:15)",
  ].join("\n");
  const line = runFailure(error);
  assert.deepEqual(line, {
    event: "parent-followup-failed",
    severity: "ERROR",
    error: "DatabaseError",
    code: "57014",
    message: "canceling statement due to statement timeout",
    at: "src/parent-followup/worker.ts:412",
  });
  assert.ok(!JSON.stringify(line).includes("example.com"));
});

test("an address, a link and a key never reach the log", () => {
  const words = safeWords(
    "send to parent.one@example.com failed at https://api.example.com/emails?key=abc " +
      "with re_AbCdEfGhIjKlMnOpQrStUvWxYz012345",
  );
  assert.equal(words, "send to <address> failed at <link> with <…>");
});

test("a database link with its password is taken out whole", () => {
  assert.equal(
    safeWords("connect postgres://amp:hunter2@db.internal:5432/amp refused"),
    "connect <link> refused",
  );
});

test("long words are cut, and a thrown value that is no error is still named", () => {
  assert.ok(safeWords("word ".repeat(200)).length <= 241);
  assert.deepEqual(runFailure("boom"), {
    event: "parent-followup-failed",
    severity: "ERROR",
    error: "string",
    code: null,
    message: null,
    at: null,
  });
  assert.equal(runFailure(null).error, "object");
});
