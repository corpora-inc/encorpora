import assert from "node:assert/strict";
import { test } from "node:test";
import { attentionFor } from "../src/schools/org-reads.ts";

const district = "00000000-0000-4000-8000-000000000001";
const north = "00000000-0000-4000-8000-000000000002";
const south = "00000000-0000-4000-8000-000000000003";
const klass = (id: string, org: string, teachers: string[], minutes = 900) => ({
  id: `00000000-0000-4000-8000-0000000000${id}`,
  org,
  name: "Precalculus · Period 3",
  teachers,
  students: 24,
  active: 20,
  minutes,
  growth: 0.3,
  placed: 20,
});
const rollup = (kind: "district" | "school") => ({
  org: {
    id: kind === "district" ? district : north,
    name: "Fixture",
    kind,
    path: kind === "district" ? [district] : [district, north],
    timezone: "UTC",
    // A Friday, so the week's practice counts.
    today: "2026-11-06",
    hour: 9,
  },
  students: [],
  classes: [
    klass("10", north, []),
    klass("11", south, []),
    klass("12", north, ["Ms. Okafor"], 10),
    klass("13", south, ["Mr. Lindgren"], 12),
  ],
  seats: {
    seats: 100,
    used: 96,
    waiting: 0,
    startsAt: null,
    endsAt: "2027-09-01T00:00:00.000Z",
    evaluation: false,
    sharedWith: null,
  },
  unsigned: [],
  year: null,
  schoolNames: new Map([
    [north, "North High School"],
    [south, "South High School"],
  ]),
  manages: true,
});

test("a district's attention list says which school each class is at", () => {
  const items = attentionFor(rollup("district") as never);
  const untaught = items.find((item) => item.id === "no-teacher");
  assert.equal(
    untaught?.detail,
    "Precalculus · Period 3 at North High School and Precalculus · Period 3 at South High School.",
  );
});

test("a school's attention list names its own classes plainly", () => {
  const items = attentionFor(rollup("school") as never);
  assert.doesNotMatch(
    items.find((item) => item.id === "no-teacher")?.detail ?? "",
    / at /,
  );
});

test("needs attention holds only facts with an admin action, never practice", () => {
  // Classes with 10 and 12 minutes a week, on a Friday: shown as data on the
  // overview's heat map, never flagged.
  const items = attentionFor(rollup("school") as never);
  assert.deepEqual(
    items.map((item) => item.id),
    ["no-teacher"],
  );
  for (const item of items) assert.ok(item.rule, item.id);
  assert.doesNotMatch(
    JSON.stringify(items),
    /little practice|usually sorts it out|check-in/i,
  );
  const quiet = attentionFor({
    ...rollup("school"),
    classes: [klass("20", north, ["Ms. Okafor"], 0)],
  } as never);
  assert.deepEqual(quiet, []);
});

test("the activity log has a sentence for every family link, standings and marking event", async () => {
  const { describeEvent } = await import("../src/schools/activity.ts");
  const say = (action: string, after: Record<string, unknown> = {}) =>
    describeEvent({
      action,
      actor: "Ms. Okafor",
      person: "Amara Osei",
      className: "Grade 5 Math",
      orgName: "North High School",
      sessionName: null,
      detail: { after },
      names: new Map(),
    } as never);
  assert.equal(
    say("student.share-created"),
    "Ms. Okafor made a family link for Amara Osei",
  );
  assert.equal(
    say("student.share-rotated"),
    "Ms. Okafor made a new family link for Amara Osei",
  );
  assert.equal(
    say("student.share-revoked"),
    "Ms. Okafor turned off Amara Osei’s family link",
  );
  assert.equal(
    say("standings.left_off", { leftOff: true }),
    "Ms. Okafor left Amara Osei off the standings",
  );
  assert.equal(
    say("standings.teacher_shown", { shown: false }),
    "Ms. Okafor took their own practice off Grade 5 Math’s map and board",
  );
  assert.equal(
    say("standings.teacher_shown", { shown: true }),
    "Ms. Okafor showed their own practice in Grade 5 Math",
  );
  assert.equal(
    say("workbook.marked", { marks: 12 }),
    "Ms. Okafor marked 12 answers in Amara Osei’s workbook",
  );
});

test("an enrolled teacher without a name is not reported as an unstaffed class", () => {
  const items = attentionFor({
    ...rollup("school"),
    classes: [{ ...klass("20", north, []), teacherNames: [null] }],
  } as never);
  assert.ok(!items.some((item) => item.id === "no-teacher"));
});

test("a district is told of a school with no classes, and sent there", () => {
  const only = [klass("12", north, ["Ms. Okafor"], 10)];
  const [item] = attentionFor({
    ...rollup("district"),
    classes: only,
  } as never);
  assert.equal(item?.id, "no-classes");
  assert.equal(item?.title, "South High School has no classes yet");
  assert.deepEqual([item?.action.org, item?.action.path], [south, ""]);
  // A school with none is its own first screen's to say.
  assert.deepEqual(
    attentionFor({ ...rollup("school"), classes: [] } as never),
    [],
  );
});

test("the agreement line opens a page that can fix it", () => {
  const agreementItems = (
    kind: "district" | "school",
    unsigned: { id: string; name: string; ended: boolean }[],
  ) =>
    attentionFor({ ...rollup(kind), unsigned } as never)
      .filter((item) => item.id.startsWith("agreement"))
      .map(({ title, detail, action }) => ({ title, detail, ...action }));
  const none = { id: north, name: "North High School", ended: false };
  const ended = { id: south, name: "South High School", ended: true };
  // No agreement anywhere above: the district's covers it.
  assert.deepEqual(agreementItems("district", [none]), [
    {
      title: "1 school still needs the data agreement",
      detail:
        "North High School. Students there can’t practice until it’s accepted.",
      label: "Read and accept",
      org: district,
      path: "privacy",
    },
  ]);
  // Its own ended: the district's never replaces it, so its own page does.
  const own = {
    title: "South High School’s data agreement has ended",
    detail:
      "Students there can’t practice until it’s accepted again at the school.",
    label: "Read and accept",
    org: south,
    path: "privacy",
  };
  assert.deepEqual(agreementItems("district", [ended]), [own]);
  const both = agreementItems("district", [none, ended]);
  assert.deepEqual(
    both.map((item) => item.org),
    [district, south],
  );
  assert.deepEqual(both[1], own);
  // At the school itself, one line and its own page.
  assert.deepEqual(
    agreementItems("school", [{ ...none, ended: false }]).map(
      (item) => item.org,
    ),
    [north],
  );
});
