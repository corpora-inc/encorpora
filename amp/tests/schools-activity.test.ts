import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  describeEvent,
  describeRun,
  RUN,
  runsOf,
  type EventWords,
} from "../src/schools/activity.js";

const event = (action: string, rest: Partial<EventWords> = {}) =>
  describeEvent({
    action,
    actor: "Robin Vale",
    person: null,
    className: null,
    orgName: "Alder Creek School",
    sessionName: null,
    detail: {},
    names: new Map(),
    ...rest,
  });

describe("the activity log says who changed games", () => {
  it("names the class and which way the switch went", () => {
    const className = "Grade 4 Math";
    assert.equal(
      event("games.switched", { className, detail: { after: { on: true } } }),
      "Robin Vale turned games on in Grade 4 Math",
    );
    assert.equal(
      event("games.switched", { className, detail: { after: { on: false } } }),
      "Robin Vale turned games off in Grade 4 Math",
    );
    assert.equal(
      event("games.limits", { className }),
      "Robin Vale changed the time and limits for games in Grade 4 Math",
    );
    assert.equal(
      event("games.game", {
        className,
        detail: { after: { on: false, game: "Skyline" } },
      }),
      "Robin Vale turned Skyline off in Grade 4 Math",
    );
  });
  it("names the student left out, and of what", () => {
    const names = new Map([["c1", "Grade 4 Math"]]);
    assert.equal(
      event("games.student", {
        person: "Ana Ruiz",
        names,
        detail: { after: { leftOff: true, classId: "c1" } },
      }),
      "Robin Vale left Ana Ruiz out of games in Grade 4 Math",
    );
    assert.equal(
      event("games.student", {
        person: "Ana Ruiz",
        names,
        detail: { after: { leftOff: false, classId: "c1", game: "Skyline" } },
      }),
      "Robin Vale let Ana Ruiz back into Skyline in Grade 4 Math",
    );
  });
});

describe("a school's games setting is said as it was stored", () => {
  const line = (
    before: [string | null, string[]],
    after: [string | null, string[]],
  ) => {
    const side = ([games, locked]: [string | null, string[]]) => ({
      values: { games },
      locked,
    });
    return event("settings.changed", {
      detail: { before: side(before), after: side(after) },
    });
  };
  it("unlocked, a class can still choose", () => {
    assert.equal(
      line([null, []], ["off", []]),
      "Robin Vale set games to off; a class can still choose",
    );
    assert.equal(
      line(["off", []], [null, []]),
      "Robin Vale stopped setting games",
    );
  });
  it("one press that sets and locks is one line that says both", () => {
    assert.equal(
      line([null, []], ["off", ["games"]]),
      "Robin Vale set games to off for every class and locked it",
    );
    assert.equal(
      line(["off", []], ["off", ["games"]]),
      "Robin Vale locked games",
    );
    assert.equal(
      line(["off", ["games"]], ["off", []]),
      "Robin Vale unlocked games",
    );
    assert.equal(
      line(["off", ["games"]], ["on", []]),
      "Robin Vale unlocked games and set them to on; a class can still choose",
    );
    assert.equal(
      line(["off", ["games"]], [null, []]),
      "Robin Vale unlocked games and stopped setting them",
    );
    assert.equal(
      line(["off", ["games"]], ["on", ["games"]]),
      "Robin Vale set games to on for every class",
    );
  });
});

describe("one press that changed many is one line", () => {
  const row = (action: string, on?: boolean, time = "2:24 PM") => ({
    action,
    actor_person_id: "p1",
    day: "2026-12-28",
    time,
    detail: on === undefined ? {} : { after: { on } },
  });
  const sizes = (rows: ReturnType<typeof row>[]) =>
    runsOf(rows).map((run) => run.length);
  it("gathers a run of one action in one minute", () => {
    assert.deepEqual(
      sizes([
        ...Array.from({ length: 11 }, () => row("student.card-issued")),
        row("class.created"),
      ]),
      [11, 1],
    );
    assert.equal(
      describeRun("student.card-issued", "Robin Vale", 11, {}),
      "Robin Vale made 11 sign-in cards",
    );
    assert.equal(
      describeRun("games.switched", "Robin Vale", 6, { after: { on: true } }),
      "Robin Vale turned games on in 6 classes",
    );
  });
  it("keeps a few apart, with their names", () => {
    assert.deepEqual(
      sizes(Array.from({ length: RUN - 1 }, () => row("games.switched", true))),
      [1, 1, 1],
    );
  });
  it("never joins on with off, another minute, or changes that differ", () => {
    const on = Array.from({ length: RUN }, () => row("games.switched", true));
    const off = Array.from({ length: RUN }, () => row("games.switched", false));
    assert.deepEqual(sizes([...on, ...off]), [RUN, RUN]);
    assert.deepEqual(
      sizes([
        ...on.slice(0, 2),
        ...Array.from({ length: 2 }, () =>
          row("games.switched", true, "2:25 PM"),
        ),
      ]),
      [1, 1, 1, 1],
    );
    assert.deepEqual(
      sizes(Array.from({ length: 5 }, () => row("student.updated"))),
      [1, 1, 1, 1, 1],
    );
  });
});
