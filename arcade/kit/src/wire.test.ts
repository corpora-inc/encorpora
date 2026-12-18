// `wire.ts` is the pack SDK's envelope without an import (see its header).
// These tests pin it to the SDK: the constants, what both parsers say about
// every kind of message, and the types, each assignable to the other. A
// change on either side that the other does not make fails here.

import assert from "node:assert/strict"
import { test } from "node:test"

import * as sdk from "../../../dynawalla/packs/sdk/src/index.ts"
import { HOST_SIDE, reach } from "../bin/imports.ts"
import { METHODS, isMethod } from "./contract.ts"
import * as wire from "./wire.ts"

// ─── Types: each assignable to the other ─────────────────────────────────────

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
const sameTypes: [
  Same<wire.ErrorCode, sdk.ErrorCode>,
  Same<wire.Response, sdk.Response>,
  Same<wire.RequestOf<"round.begin">, sdk.RequestOf<"round.begin">>,
  Same<wire.ParsedRequestOf<"round.begin">, sdk.ParsedRequestOf<"round.begin">>,
] = [true, true, true, true]

test("the types are the SDK's, each assignable to the other", () => {
  assert.deepEqual(sameTypes, [true, true, true, true])
})

// ─── Constants ───────────────────────────────────────────────────────────────

test("every constant wire.ts exports is the SDK's", () => {
  const constants = Object.entries(wire).filter(([, value]) => typeof value !== "function")
  assert.ok(constants.length > 0)
  for (const [name, value] of constants) {
    assert.ok(Object.hasOwn(sdk, name), `the SDK exports no ${name}`)
    assert.deepEqual(value, (sdk as Record<string, unknown>)[name], name)
  }
})

test("every function wire.ts exports is the SDK's name", () => {
  for (const [name, value] of Object.entries(wire)) {
    if (typeof value === "function") assert.equal(typeof (sdk as Record<string, unknown>)[name], "function", name)
  }
})

// ─── The parser ──────────────────────────────────────────────────────────────

const big = Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`k${i}`, i]))

/** Every request kind, every error the parser can give, and malformed input. */
const messages: readonly unknown[] = [
  // every method the kit's table has, with and without params
  ...Object.keys(METHODS).flatMap((method, id) => [
    { id, method, params: {} },
    { id, method },
    { id, method, params: { sku: "magnet", revision: 3, data: { a: [1, 2] } } },
  ]),
  // an envelope from another protocol version: the envelope has no version, both read it alike
  { id: 1, method: "round.begin", params: {}, protocol: 2 },
  { id: 1, method: "round.begin", params: {}, contract: "arcade/2" },
  // unknown_method
  { id: 2, method: "no.such" },
  { id: 2, method: "" },
  { id: 2, method: 7 },
  { id: 2 },
  { id: 2, method: "__proto__" },
  { id: 2, method: "toString" },
  // invalid_params: the envelope
  null,
  undefined,
  0,
  "round.begin",
  [],
  [{ id: 1, method: "round.begin" }],
  {},
  { method: "round.begin" },
  { id: -1, method: "round.begin" },
  { id: 1.5, method: "round.begin" },
  { id: "1", method: "round.begin" },
  { id: Number.MAX_SAFE_INTEGER + 1, method: "round.begin" },
  { id: Number.NaN, method: "round.begin" },
  { id: Number.POSITIVE_INFINITY, method: "round.begin" },
  // invalid_params: params
  { id: 3, method: "round.end", params: null },
  { id: 3, method: "round.end", params: [] },
  { id: 3, method: "round.end", params: "score" },
  { id: 3, method: "round.end", params: 5 },
  // oversize: many params, a long method name, the largest id
  { id: 4, method: "event.report", params: big },
  { id: 4, method: "x".repeat(100_000) },
  { id: Number.MAX_SAFE_INTEGER, method: "game.end", params: { reason: "quit" } },
]

test("both parsers say the same of every message", () => {
  for (const message of messages) {
    assert.deepEqual(wire.parseRequestWith(message, isMethod), sdk.parseRequestWith(message, isMethod), JSON.stringify(message)?.slice(0, 120))
  }
})

test("the table reaches both of the parser's error codes and an accepted request", () => {
  const codes = new Set(messages.map((message) => {
    const parsed = wire.parseRequestWith(message, isMethod)
    return parsed.ok ? "ok" : parsed.code
  }))
  assert.deepEqual([...codes].sort(), ["invalid_params", "ok", "unknown_method"])
})

test("isSemver says what the SDK's says", () => {
  const versions = ["0.1.0", "1.0.0", "10.20.30", "1.0.0-alpha.1", "1.0.0+build.5", "1.0.0-rc.1+b", "01.0.0", "1.0", "1.0.0.0", "v1.0.0", "", " 1.0.0", "1.0.0-", "1.0.0-a..b", "1.2.3-0a", "1.2.3-00"]
  for (const version of versions) assert.equal(wire.isSemver(version), sdk.isSemver(version), version)
})

// ─── Where the host side reaches ─────────────────────────────────────────────

test("the host side reaches nothing outside arcade/kit/src", () => {
  const { files, outside } = reach(HOST_SIDE)
  assert.deepEqual(outside, [])
  assert.deepEqual(files, [...HOST_SIDE].sort())
})

test("the reach check sees an import outside the kit: the game's side imports the SDK", () => {
  const { outside } = reach(["guest.ts"])
  assert.ok(outside.some((entry) => entry.includes("dynawalla/packs/sdk")), outside.join("\n"))
})
