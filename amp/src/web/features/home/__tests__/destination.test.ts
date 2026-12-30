import { expect, test } from "vitest";
import { placeGroups, type PlaceGroup } from "../../spaces/places";
import { launches, onlyLaunch } from "../destination";

const me = (over: Record<string, unknown> = {}) =>
  ({
    signedIn: true,
    account: { id: "a", kind: "adult" },
    next: "practice",
    learners: [],
    ...over,
  }) as never;
const groups: PlaceGroup[] = [
  {
    id: "family",
    label: "Family",
    entries: [
      { id: "home", name: "Your family", detail: "Ada", path: "family/f1" },
    ],
  },
  {
    id: "teaching",
    label: "Teaching",
    entries: [
      {
        id: "school:s1",
        name: "Grade 5 Math",
        detail: "Teacher",
        path: "school/s1",
      },
    ],
  },
  {
    id: "practice",
    label: "Practice",
    entries: [
      { id: "me", name: "Dana", detail: "", path: "me" },
      {
        id: "level",
        name: "Practice at a level",
        detail: "",
        path: "me/level",
      },
    ],
  },
];

test("`/` offers the place last used first, each at its own address", () => {
  const all = launches(me(), groups, "school:s1");
  expect(all.map((entry) => [entry.label, entry.path])).toEqual([
    ["Open Grade 5 Math", "school/s1"],
    ["Open Your family", "family/f1"],
    ["Continue practicing", "me"],
  ]);
});

test("nothing remembered: the first place, in its group's order", () => {
  expect(launches(me(), groups, null)[0]!.path).toBe("family/f1");
});

test("a new account starts; a student's device practices, at its own address", () => {
  expect(launches(me({ next: "start" }), [], null)).toMatchObject([
    { id: "start", action: "Get started", path: "start" },
  ]);
  // Their learner's practice, never bare /practice (a second hop).
  expect(
    launches(
      me({ account: { id: "s", kind: "student" }, learners: [{ id: "l 1" }] }),
      groups,
      null,
    )[0],
  ).toMatchObject({ label: "Continue practicing", path: "practice/l%201" });
  // No learner to name: practice finds them.
  expect(
    launches(me({ account: { id: "s", kind: "student" } }), groups, null)[0],
  ).toMatchObject({ path: "practice" });
});

test("a waiting gift opens first only while no child has access", () => {
  const gift = launches(me({ next: "accept-gift" }), groups, null)[0]!;
  expect(gift.path).toBe("access");
  const covered = launches(
    me({
      next: "accept-gift",
      learners: [{ entitlement: { active: true } }],
    }),
    groups,
    null,
  )[0]!;
  expect(covered.path).toBe("family/f1");
});

test("one place: `/` opens it (onlyLaunch), a parent with one family never meets a chooser of one", () => {
  const family = [groups[0]!];
  expect(onlyLaunch(me(), family, null)?.path).toBe("family/f1");
  // Several places: the launcher chooses.
  expect(onlyLaunch(me(), groups, null)).toBeNull();
  // No place yet, a gift, a student: not a place, so `/` shows its screen.
  expect(onlyLaunch(me({ next: "start" }), family, null)).toBeNull();
  expect(
    onlyLaunch(me({ account: { id: "s", kind: "student" } }), family, null),
  ).toBeNull();
  expect(
    onlyLaunch(me({ next: "accept-gift", learners: [] }), family, null),
  ).toBeNull();
  // A level to practice at is a choice, never a place: own practice alone
  // is still one place.
  expect(onlyLaunch(me(), [groups[2]!], null)?.path).toBe("me");
});

/* A teacher with one class, as `/me` and the places read say it (the shape
   tests/starter.integration.ts asserts): a place, own practice on offer and
   no learner. Where they land never reads `setup`: an open first run, left
   by a class made before a class start closed it, opens the same class. */
test("a teacher with one class: sign-in and `/` open the class, first run open or done", () => {
  const org = "7c1f0c7e-3d1b-4b56-9d55-0d6a3f1f2a10";
  const klass = "2f0f6a53-8a0e-4c57-b2b1-5a7c0f6f3b21";
  const places = {
    orgs: [
      {
        id: org,
        kind: "school",
        name: "Birchwood Elementary",
        parentId: null,
        roles: ["admin"],
        solo: true,
        opens: "class",
        only: { id: klass, name: "Grade 7 Math" },
      },
    ],
    schools: [],
    classes: [
      {
        id: klass,
        orgId: org,
        orgName: "Birchwood Elementary",
        name: "Grade 7 Math",
        role: "teacher",
      },
    ],
    more: false,
  } as never;
  for (const done of [false, true]) {
    const teacher = me({
      setup: { persona: "teacher", done },
      staffOf: [{ orgId: org, orgName: "Birchwood Elementary", role: "admin" }],
      adultPractice: { eligible: true, learner: null },
      consent: { status: "none", method: null },
    });
    const all = launches(teacher, placeGroups(teacher, places), null);
    // What a sign-in opens (`homeDestination` takes the first): the class.
    expect(all[0]).toMatchObject({
      name: "Grade 7 Math",
      action: "Open",
      path: `school/${org}/classes/${klass}/today`,
    });
    // Their own practice, not begun, is an offer and no place: `/` opens
    // the class.
    expect(all.map((launch) => launch.name)).toEqual(["Grade 7 Math"]);
    expect(onlyLaunch(teacher, placeGroups(teacher, places), null)?.path).toBe(
      `school/${org}/classes/${klass}/today`,
    );
    // Never the first question.
    expect(all.some((launch) => launch.id === "start")).toBe(false);
  }
});

const teaching = (...entries: PlaceGroup["entries"]): PlaceGroup[] => [
  { id: "teaching", label: "Teaching", entries },
];
const school = {
  id: "school:s1",
  name: "Brightwater",
  detail: "Admin",
  path: "school/s1",
} as const;
const klass = {
  id: "class:s1:c1",
  name: "Grade 5 Math",
  detail: "Teacher",
  path: "school/s1/classes/c1/today",
} as const;

test("a school leader who teaches in it: `/` opens the one last used, else the school", () => {
  const places = teaching(school, klass);
  expect(onlyLaunch(me(), places, null)?.path).toBe("school/s1");
  expect(onlyLaunch(me(), places, "class:s1:c1")?.path).toBe(klass.path);
  // Another school's class: a choice.
  const other = { ...klass, id: "class:s2:c2" as const, path: "x" };
  expect(onlyLaunch(me(), teaching(school, klass, other), null)).toBeNull();
});

test("a demo stands aside once there is a real class, and opens while it is all there is", () => {
  const demo = {
    ...klass,
    id: "class:d1:c9" as const,
    path: "d",
    demo: true as const,
  };
  expect(onlyLaunch(me(), teaching(demo), null)?.path).toBe("d");
  expect(onlyLaunch(me(), teaching(demo, klass), "class:d1:c9")?.path).toBe(
    klass.path,
  );
});
