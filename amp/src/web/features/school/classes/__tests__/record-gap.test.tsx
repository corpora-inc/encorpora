import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ProgressRecord } from "../../../../../schools/teacher-contracts";
import { RecordLevels } from "../ProgressRecord";

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const at = (level: number) => ({
  level,
  sd: 0.5,
  low: level - 0.7,
  high: level + 0.7,
});
const record = (operations: number, fractions: number) =>
  ({
    reference: null,
    strands: [
      { id: "operations", label: "Operations" },
      { id: "fractions", label: "Fractions" },
    ],
    level: {
      overall: { ...at(4), answered: 90 },
      strands: { operations: at(operations), fractions: at(fractions) },
    },
  }) as unknown as ProgressRecord;
const levels = (operations: number, fractions: number) => (
  <RecordLevels plain empty="" record={record(operations, fractions)} />
);
const note = () => document.querySelector("[data-level-note]");

test("the sentence says what the bars show now, and keeps its line", () => {
  const { rerender } = render(levels(7, 2));
  expect(note()?.textContent).toBe(
    "Further along in operations than in fractions.",
  );
  // A refetch while the page is open.
  rerender(levels(2, 7));
  expect(note()?.textContent).toBe(
    "Further along in fractions than in operations.",
  );
  rerender(levels(4, 4));
  expect(note()?.textContent).toBe("");
});

test("a page opened without it does not make room for it later", () => {
  const { rerender } = render(levels(4, 4));
  expect(note()).toBeNull();
  rerender(levels(7, 2));
  expect(note()).toBeNull();
});
