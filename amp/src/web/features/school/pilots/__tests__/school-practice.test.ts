import { expect, test } from "vitest";
import type { PilotState } from "../../../../../schools/pilot-contracts";
import { practiceWords, schoolPractice } from "../SchoolPractice";

const state = (over: Partial<PilotState>): PilotState => ({
  status: "ready",
  startedAt: null,
  endsAt: null,
  graceEndsAt: null,
  eligible: true,
  authorized: true,
  coverage: { students: 3, covered: 0, paid: 0 },
  ...over,
});
const active = state({
  status: "active",
  startedAt: "2026-12-28T00:00:00Z",
  endsAt: "2027-01-27T12:00:00Z",
  graceEndsAt: "2027-02-10T12:00:00Z",
});

test("a roster's classes wait for one press that starts them all", () => {
  expect(
    schoolPractice([
      { id: "a", pilot: state({}) },
      { id: "b", pilot: state({}) },
    ]),
  ).toEqual({ kind: "start", classIds: ["a", "b"], until: null });
});

test("a class brought in later joins the days already running", () => {
  expect(
    schoolPractice([
      { id: "a", pilot: active },
      { id: "b", pilot: state({}) },
    ]),
  ).toEqual({ kind: "start", classIds: ["b"], until: active.endsAt });
});

test("running, over and unknown each say only what is known", () => {
  expect(schoolPractice([{ id: "a", pilot: active }])).toEqual({
    kind: "active",
    until: active.endsAt,
  });
  expect(
    schoolPractice([{ id: "a", pilot: { ...active, status: "grace" } }]),
  ).toEqual({ kind: "ending", until: active.graceEndsAt });
  expect(
    schoolPractice([{ id: "a", pilot: { ...active, status: "expired" } }]),
  ).toEqual({ kind: "ended" });
  expect(schoolPractice([{ id: "a", pilot: undefined }])).toEqual({
    kind: "none",
  });
  // Its teacher accepts the agreement first, on the class.
  expect(
    schoolPractice([{ id: "a", pilot: state({ authorized: false }) }]),
  ).toEqual({ kind: "none" });
});

test("the words name the date only once there is one", () => {
  expect(practiceWords({ kind: "start", classIds: ["a"], until: null })).toBe(
    "Free for 30 days, then practice needs seats.",
  );
});
