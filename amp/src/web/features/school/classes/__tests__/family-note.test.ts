import { expect, test } from "vitest";
import { familyNote } from "../family-note";

const at = Date.parse("2026-11-20T12:00:00Z");
const record = {
  student: { id: "k", name: "Kai Nakamura", first: "Kai", gradeLevel: 5 },
  weeks: [
    { week: "2026-11-09", minutes: 40.4 },
    { week: "2026-11-16", minutes: 13.2 },
  ],
  level: { overall: { level: 4, sd: 0.5, low: 3, high: 5 }, strands: [] },
  objectives: [
    { skillId: "a", title: "Rounding", strand: "number", day: "2026-11-18" },
    { skillId: "b", title: "Angles", strand: "geometry", day: "2026-09-01" },
  ],
  now: {
    targetMinutes: 60,
    missing: [{ skillId: "c", title: "Sides, angles, and faces" }],
  },
} as never;

test("the note says the time, the level, what was shown lately and what is next", () => {
  expect(familyNote(record, "https://amp.example/f/1", at)).toBe(
    [
      "Kai has done 13 minutes of math in AMP this week, and did 40 minutes last week.",
      "Overall, Kai’s likely level is Grade 3 to Grade 5.",
      "Shown without help lately: Rounding.",
      "Good to practice next: Sides, angles, and faces.",
      "See more of Kai’s progress here: https://amp.example/f/1",
    ].join("\n\n"),
  );
});

test("a line with nothing to say is left out", () => {
  expect(
    familyNote(
      {
        ...(record as object),
        weeks: [{ week: "2026-11-16", minutes: 0 }],
        level: null,
        objectives: [],
        now: undefined,
      } as never,
      undefined,
      at,
    ),
  ).toBe("");
});
