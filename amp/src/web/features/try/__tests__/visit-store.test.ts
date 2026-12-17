// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import {
  clearVisit,
  heldVisit,
  holdVisit,
  visitPresence,
  type HeldVisit,
} from "../visit-store";

const day = 86_400_000;
const now = Date.UTC(2026, 11, 3);
const nonce = (at: number) =>
  `${"a".repeat(22)}.${Math.floor(at / 1000).toString(36)}`;
const entry = { problem: "v1.l.x.y", digest: "d", record: "{}", mac: "l.m" };
const visit = (answers: number, at = now): HeldVisit => ({
  start: "3-5",
  nonce: nonce(at),
  entries: Array.from({ length: answers }, () => entry),
  open: null,
});

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

test("a visit lives in this browser until it is cleared", () => {
  expect(heldVisit(now)).toBeNull();
  holdVisit(visit(3));
  expect(heldVisit(now)).toEqual(visit(3));
  expect(visitPresence(now)).toMatchObject({ answered: 3, done: false });
  holdVisit(visit(8));
  expect(visitPresence(now)).toMatchObject({ answered: 8, done: true });
  clearVisit();
  expect(heldVisit(now)).toBeNull();
  expect(visitPresence(now)).toBeNull();
});

test("after 14 days a visit is gone, and its storage with it", () => {
  holdVisit(visit(5));
  expect(heldVisit(now + 13 * day)).not.toBeNull();
  expect(heldVisit(now + 15 * day)).toBeNull();
  expect(localStorage.getItem("amp.visit.v1")).toBeNull();
});

test("a visit started but not yet answered says nothing to the pitch", () => {
  holdVisit(visit(0));
  expect(visitPresence(now)).toBeNull();
  holdVisit({ ...visit(0), open: { served: {}, sealed: "s", index: 0 } });
  expect(visitPresence(now)).toEqual({ answered: 0, done: false, right: [] });
});

test("each answer reads as right or not from its signed record", () => {
  const record = (correct: boolean) =>
    JSON.stringify({ correct, assisted: false });
  holdVisit({
    ...visit(0),
    entries: [true, false, true].map((correct) => ({
      ...entry,
      record: record(correct),
    })),
  });
  expect(visitPresence(now)?.right).toEqual([true, false, true]);
  // A record that can't be read is not right, and says so.
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  holdVisit({ ...visit(0), entries: [{ ...entry, record: "not json" }] });
  expect(visitPresence(now)?.right).toEqual([false]);
  expect(warn).toHaveBeenCalled();
});

test("anything else in its place is cleared, noisily", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  for (const bad of [
    "not json",
    JSON.stringify({ ...visit(1), start: "grade-3" }),
    JSON.stringify({ ...visit(1), entries: [{ problem: 1 }] }),
    JSON.stringify(visit(9)),
  ]) {
    localStorage.setItem("amp.visit.v1", bad);
    expect(heldVisit(now)).toBeNull();
    expect(localStorage.getItem("amp.visit.v1")).toBeNull();
  }
  expect(warn).toHaveBeenCalled();
});
