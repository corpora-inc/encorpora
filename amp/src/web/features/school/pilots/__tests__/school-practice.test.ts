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

test("a class the AMP study holds has no date, on the class and on the school", async () => {
  const { STUDY_FREE, accessView, pilotLeft, pilotTerms } =
    await import("../presentation");
  // Past the pilot's 30 days: its grace date is the study's far horizon.
  const held: PilotState = {
    ...active,
    status: "grace",
    graceEndsAt: "2100-01-15T00:00:00Z",
    study: true,
  };
  for (const pilot of [held, { ...active, study: true }]) {
    const view = accessView(pilot, true);
    expect(view).toEqual({ kind: "study" });
    expect(pilotLeft(view)).toBe(STUDY_FREE);
    expect(pilotLeft(view)).not.toMatch(/days? left|pilot|Grace/);
    expect(pilotTerms(view, pilot.graceEndsAt)).toBe(
      "Practice is free while this class is in the AMP study.",
    );
  }
  expect(schoolPractice([{ id: "a", pilot: held }])).toEqual({
    kind: "study",
  });
  expect(practiceWords({ kind: "study" })).toBe(`${STUDY_FREE}.`);
  // Study access ended: the class reads as any class in its last days.
  const after: PilotState = {
    ...active,
    status: "grace",
    graceEndsAt: "2027-03-01T00:00:00Z",
    study: false,
  };
  expect(accessView(after, true)).toEqual({
    kind: "ending",
    until: after.graceEndsAt,
  });
  expect(schoolPractice([{ id: "a", pilot: after }])).toEqual({
    kind: "ending",
    until: after.graceEndsAt,
  });
  // A class still to be started that the study will hold names no date.
  const idle = state({
    startedAt: active.startedAt,
    endsAt: "2026-11-01T00:00:00Z",
    graceEndsAt: "2100-01-15T00:00:00Z",
    study: true,
  });
  expect(accessView(idle, true)).toEqual({
    kind: "start",
    joining: true,
    study: true,
    until: idle.graceEndsAt,
  });
  const start = schoolPractice([{ id: "a", pilot: idle }]);
  expect(start).toEqual({
    kind: "start",
    classIds: ["a"],
    until: null,
    study: true,
  });
  if (start.kind === "start")
    expect(practiceWords(start)).toBe(`${STUDY_FREE}.`);
  // A page loaded before the field reads the dates as before.
  const { study: _, ...older } = held;
  expect(accessView(older, true)).toEqual({
    kind: "ending",
    until: held.graceEndsAt,
  });
});
