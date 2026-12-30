import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import type { SignedInMe } from "../src/account/contracts.js";
import type { ClassResource, OrgResource } from "../src/schools/contracts.js";
import {
  resolveSpace,
  type SpaceDescriptor,
  type SpaceMatch,
  type SpaceResources,
  type SpaceSession,
} from "../src/web/features/spaces/resolve.js";
import { spaceOfPath, SPACES } from "../src/web/features/spaces/space.js";
import { spaceWords } from "../src/web/features/spaces/words.js";
import { familyPlaceTabs } from "../src/web/features/spaces/tabs.js";
import { featureOf, repeatsIn } from "./menu-repeats.js";

/*
 * The resolution truth table (docs/architecture/spaces.md): every session
 * kind, every role, the power user, every route family, and the states a
 * stale, refused or mismatched resource leaves behind.
 */

const ID = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const FAMILY = ID(1);
const FAMILY_CLASS = ID(2);
const OTHER_FAMILY = ID(3);
const OTHER_FAMILY_CLASS = ID(4);
const SCHOOL = ID(5);
const ROOM = ID(6);
const ROOM_TWO = ID(7);
const DISTRICT = ID(8);
const TUTOR_FAMILY = ID(9);
const TUTOR_CLASS = ID(10);

const child = (id: string, name: string) => ({
  id,
  name,
  birthYear: 2017,
  entitlement: { active: true, plan: null, endsAt: null },
});

function me(overrides: Partial<SignedInMe> = {}): SignedInMe {
  const account = {
    signedIn: true,
    account: { id: "amp|adult", email: null, emailVerified: true },
    consent: { status: "active", method: null },
    learners: [],
    family: {
      consent: {
        status: "active",
        policyVersion: null,
        recordedAt: null,
        withdrawnAt: null,
      },
      learners: [],
      retained: {
        identity: "",
        financial: "",
        backups: "",
        privacyAuditDays: 0,
      },
    },
    next: "practice",
    ...overrides,
  } as SignedInMe;
  // The server's access for each of their own children: they may practice.
  account.family = {
    ...account.family,
    learners: account.learners.map((learner) => ({
      id: learner.id,
      name: learner.name,
      deletedAt: null,
      access: [],
      stripeLinked: false,
      canPractice: true,
    })),
  };
  return account;
}

/** Jonah: Pip and Wren's holder, his own practice, a teacher at Alder
 * Grove, and the second parent of the Lund family. */
const power = me({
  learners: [child("pip", "Pip"), child("wren", "Wren")],
  familyClass: {
    orgId: FAMILY,
    classId: FAMILY_CLASS,
    className: "Pell family",
    notice: false,
  },
  secondParentOf: [
    {
      orgId: OTHER_FAMILY,
      classId: OTHER_FAMILY_CLASS,
      className: "Lund family",
      learners: [child("kai", "Kai")],
    },
  ],
  staffOf: [{ orgId: SCHOOL, orgName: "Alder Grove", role: "teacher" }],
  adultPractice: {
    eligible: true,
    learner: { id: "jonah", name: "Jonah", active: true },
  },
  practiceProfiles: [
    {
      id: "profile-4",
      label: "Grade 4",
    } as NonNullable<SignedInMe["practiceProfiles"]>[number],
  ],
});
const holder = me({
  learners: [child("pip", "Pip"), child("wren", "Wren")],
  familyClass: {
    orgId: FAMILY,
    classId: FAMILY_CLASS,
    className: "Pell family",
    notice: false,
  },
});
const secondParent = me({
  secondParentOf: power.secondParentOf,
});
const adultOnly = me({
  adultPractice: {
    eligible: true,
    learner: { id: "rowan", name: "Rowan", active: true },
  },
});
const staffOnly = me({
  staffOf: [{ orgId: SCHOOL, orgName: "Alder Grove", role: "admin" }],
});

function org(
  overrides: Partial<OrgResource> & Pick<OrgResource, "id" | "kind">,
): OrgResource {
  return {
    name: "Alder Grove",
    parentId: null,
    timezone: "America/New_York",
    roles: [],
    can: [],
    ...overrides,
  };
}
const klass = (id: string, orgId: string, name: string, studentCount = 20) =>
  ({
    id,
    orgId,
    sessionId: ID(99),
    name,
    courseBands: [],
    gradingKind: "year",
    joinCode: "ABCDEF",
    studentCount,
    teachers: [],
  }) satisfies ClassResource;

/** The server's answer for a class: under every org these tests name, with
 * every read a class screen asks. */
const YEAR = {
  past: false,
  path: [DISTRICT, SCHOOL, FAMILY, OTHER_FAMILY, TUTOR_FAMILY],
  can: [
    "classes.read",
    "students.read",
    "grades.read",
    "workbooks.read",
    "settings.read",
    "signin.read",
  ],
};
const ADMIN_CAN = [
  "org.read",
  "classes.read",
  "staff.read",
  "overview.read",
  "license.read",
  "calendar.read",
  "privacy.read",
  "activity.read",
  "settings.read",
  "integrations.read",
] as const;
const FAMILY_CAN = [
  "org.read",
  "classes.read",
  "calendar.read",
  "settings.read",
  "staff.read",
] as const;

const school = (overrides: Partial<OrgResource> = {}) =>
  org({ id: SCHOOL, kind: "school", can: [...ADMIN_CAN], ...overrides });
const familyOrg = (id = FAMILY, name = "Pell family") =>
  org({ id, kind: "family", name, can: [...FAMILY_CAN] });

const adult = (account: SignedInMe | null, learnerId: string | null = null) =>
  ({ kind: "adult", me: account, learnerId }) satisfies SpaceSession;
const at = (pathname: string, extra: Partial<SpaceMatch> = {}): SpaceMatch => ({
  pathname,
  ...extra,
});
const classPath = (orgId: string, classId: string, leaf = "today") =>
  `/school/${orgId}/classes/${classId}/${leaf}`;
const ids = (space: SpaceDescriptor) => space.tabs.map((tab) => tab.id);
/** Every screen the tabs reach, a tab's views counted one by one: what a
 * person may open, however it is grouped. */
const screens = (space: SpaceDescriptor) =>
  space.tabs.flatMap((tab) => (tab.views ?? [tab]).map((view) => view.id));
const destinations = (space: SpaceDescriptor) =>
  space.destinations.map((entry) => entry.label);
function expectSpace<S extends SpaceDescriptor["space"]>(
  space: SpaceDescriptor,
  kind: S,
): asserts space is Extract<SpaceDescriptor, { space: S }> {
  assert.equal(space.space, kind);
}

test("sessions: none is public, a student always wins, an adult resolves the route", () => {
  for (const path of ["/", "/practice", classPath(SCHOOL, ROOM), "/me"])
    expectSpace(resolveSpace(at(path), { kind: "none" }), "public");
  const student = me({
    account: {
      id: "school:person",
      email: null,
      emailVerified: false,
      kind: "student",
    },
    learners: [child("ana", "Ana")],
    school: { orgName: "Alder Grove", levels: "shown", standings: true },
  });
  for (const path of [
    "/practice",
    "/overview",
    classPath(FAMILY, FAMILY_CLASS),
    "/me",
    "/family/security",
  ]) {
    const space = resolveSpace(at(path), { kind: "student", me: student });
    expectSpace(space, "student");
    assert.equal(space.learner?.name, "Ana");
    // Nothing of a parent's or a class's: practice, their own record, and
    // the class's board when it is on.
    for (const destination of space.destinations)
      assert.ok(["practice", "progress", "standings"].includes(destination.id));
  }
  // During a problem the board is hidden, so their record is the way to it.
  assert.deepEqual(
    resolveSpace(at("/practice"), {
      kind: "student",
      me: student,
    }).destinations.map((destination) => destination.id),
    ["practice", "progress"],
  );
  assert.deepEqual(
    resolveSpace(at("/overview"), {
      kind: "student",
      me: student,
    }).destinations.map((destination) => destination.id),
    ["practice", "progress", "standings"],
  );
  assert.deepEqual(
    resolveSpace(at("/practice"), { kind: "student", me: student }).actions,
    ["sign-out"],
  );
});

test("a parent's cookie beside a student's session never brings the parent's chrome", () => {
  // The device's `/me` is still the parent's from before the handover.
  const space = resolveSpace(
    at(classPath(FAMILY, FAMILY_CLASS)),
    { kind: "student", me: holder },
    { org: familyOrg(), year: YEAR },
  );
  expectSpace(space, "student");
  assert.deepEqual(space.tabs, []);
  assert.ok(!destinations(space).some((label) => label.includes("Pip")));
  assert.equal(space.place, null);
});

test("a family's class at its class address is its tutoring group: the whole group's classroom", () => {
  // A parent's own family opens at /family/<family> (family-space.test.ts);
  // what renders at the class address is the classroom composition.
  const space = resolveSpace(
    at(classPath(FAMILY, FAMILY_CLASS)),
    adult(holder, "wren"),
    {
      org: familyOrg(),
      classes: [klass(FAMILY_CLASS, FAMILY, "Pell family", 2)],
      year: YEAR,
    },
  );
  expectSpace(space, "classroom");
  assert.equal(space.status, "ready");
  assert.equal(space.label, "Tutoring group");
  // Never the class's name as a phone's shorter name, never a school above.
  assert.equal(space.shortLabel, null);
  assert.equal(space.place, `group:${FAMILY}`);
  assert.deepEqual(ids(space), ["today", "students", "settings"]);
  assert.deepEqual(screens(space), [
    "today",
    "map",
    "gradebook",
    "time",
    "workbooks",
    "roster",
    "settings",
  ]);
  assert.deepEqual(destinations(space), ["Tutoring group"]);
  assert.equal(space.words.learner, "student");
  // The holder's own children are never this place's learners.
  assert.ok(!("learners" in space));
});

test("second parent at the family class's address: the group, never her own practice", () => {
  const space = resolveSpace(
    at(classPath(OTHER_FAMILY, OTHER_FAMILY_CLASS)),
    adult(secondParent),
    { org: familyOrg(OTHER_FAMILY, "Lund family"), year: YEAR },
  );
  expectSpace(space, "classroom");
  assert.equal(space.label, "Tutoring group");
  assert.ok(!destinations(space).includes("Practice"));
});

test("family co-teacher: a tutoring group, none of its children as theirs", () => {
  const space = resolveSpace(
    at(classPath(TUTOR_FAMILY, TUTOR_CLASS)),
    adult(adultOnly),
    {
      org: familyOrg(TUTOR_FAMILY, "Lund co-op"),
      classes: [klass(TUTOR_CLASS, TUTOR_FAMILY, "Lund co-op", 12)],
      year: YEAR,
    },
  );
  expectSpace(space, "classroom");
  assert.equal(space.label, "Tutoring group");
  assert.equal(space.place, `group:${TUTOR_FAMILY}`);
  assert.ok(screens(space).includes("gradebook"));
});

test("a family's tabs never look like a classroom's", () => {
  const family = familyPlaceTabs(FAMILY);
  const room = resolveSpace(at(classPath(SCHOOL, ROOM)), adult(staffOnly), {
    org: school({ teaches: [ROOM] }),
    classes: [klass(ROOM, SCHOOL, "Grade 4 Math")],
    year: YEAR,
  });
  assert.notDeepEqual(
    family.map((tab) => tab.id),
    ids(room),
  );
  assert.notDeepEqual(
    family.map((tab) => tab.label),
    room.tabs.map((tab) => tab.label),
  );
  assert.notEqual(spaceWords("family").tabs, room.words.tabs);
});

test("classroom roles: teacher, aide, viewer and admin each reach the class as themselves", () => {
  const resources = (overrides: Partial<OrgResource>): SpaceResources => ({
    org: school(overrides),
    classes: [
      klass(ROOM, SCHOOL, "Grade 4 Math"),
      klass(ROOM_TWO, SCHOOL, "Grade 5 Math"),
    ],
    year: YEAR,
  });
  const cases = [
    [
      {
        roles: ["teacher"],
        teaches: [ROOM],
        can: ["org.read", "classes.read"],
      },
      "teacher",
    ],
    [{ roles: ["aide"], can: ["org.read", "classes.read"] }, "aide"],
    [{ roles: ["viewer"], can: ["org.read", "overview.read"] }, "viewer"],
    [{ roles: ["admin"] }, "admin"],
  ] as const;
  for (const [overrides, role] of cases) {
    const space = resolveSpace(
      at(classPath(SCHOOL, ROOM)),
      adult(staffOnly),
      resources(overrides as unknown as Partial<OrgResource>),
    );
    expectSpace(space, "classroom");
    assert.equal(space.role, role, role);
    assert.equal(space.label, "Grade 4 Math · Alder Grove");
    assert.deepEqual(ids(space), ["today", "students", "settings"]);
    assert.deepEqual(screens(space), [
      "today",
      "map",
      "gradebook",
      "time",
      "workbooks",
      "roster",
      "settings",
    ]);
    assert.deepEqual(
      space.tabs.filter((tab) => tab.phone).map((tab) => tab.label),
      ["Today", "Students", "Settings"],
    );
    // Its capabilities are the org's, named as the org's.
    assert.deepEqual(space.capabilities[0]?.target, {
      kind: "org",
      id: SCHOOL,
    });
    assert.equal(space.words.learner, "student");
    assert.ok(!("learner" in space));
  }
});

test("Start class only for a real class with practice running, never in a past year", () => {
  const base = {
    org: school({ teaches: [ROOM] }),
    classes: [klass(ROOM, SCHOOL, "Grade 4 Math")],
  };
  const space = (resources: SpaceResources) =>
    resolveSpace(at(classPath(SCHOOL, ROOM)), adult(staffOnly), resources);
  assert.deepEqual(space({ ...base, year: YEAR, covered: 3 }).actions, [
    "start-class",
  ]);
  assert.deepEqual(space({ ...base, year: YEAR, covered: 0 }).actions, []);
  const past = space({ ...base, year: { ...YEAR, past: true }, covered: 3 });
  assert.deepEqual(past.actions, []);
  assert.deepEqual(screens(past), ["gradebook", "time"]);
  const demo = space({
    ...base,
    org: school({ demo: true, teaches: [ROOM] }),
    year: YEAR,
  });
  assert.deepEqual(demo.actions, ["demo-setup"]);
});

/** Every screen this admin may read: not Students or Import students, which
 * ask for permissions `ADMIN_CAN` doesn't hold. */
const SCHOOL_SCREENS = [
  "overview",
  "practice",
  "standing",
  "classes",
  "staff",
  "sign-in-help",
  "activity",
  "settings",
  "license",
  "calendar",
  "privacy",
  "integrations",
];

test("school and district tabs follow the server's capabilities exactly", () => {
  const admin = resolveSpace(at(`/school/${SCHOOL}`), adult(staffOnly), {
    org: school({ roles: ["admin"] }),
    classes: [klass(ROOM, SCHOOL, "A"), klass(ROOM_TWO, SCHOOL, "B")],
  });
  expectSpace(admin, "school");
  assert.deepEqual(ids(admin), ["overview", "classes", "staff", "settings"]);
  assert.deepEqual(screens(admin), SCHOOL_SCREENS);
  assert.deepEqual(
    admin.tabs.filter((tab) => tab.phone).map((tab) => tab.label),
    ["Overview", "Classes", "Staff", "Settings"],
  );
  const viewer = resolveSpace(at(`/school/${SCHOOL}`), adult(staffOnly), {
    org: school({
      roles: ["viewer"],
      can: ["org.read", "classes.read", "overview.read"],
    }),
  });
  assert.deepEqual(ids(viewer), ["overview", "classes"]);
  const district = resolveSpace(
    at(`/school/${DISTRICT}/schools`),
    adult(staffOnly),
    {
      org: org({
        id: DISTRICT,
        kind: "district",
        name: "Lake District",
        can: [...ADMIN_CAN],
      }),
    },
  );
  // A district's schools are a list on its Overview, with Add school: no
  // tab of their own, and the old address is the Overview's.
  assert.ok(!ids(district).includes("schools"));
  assert.equal(district.active, "overview");
  // A one-class school is its class: no overview or activity, and its year
  // is the class's Settings (its Calendar address opens there). Its staff
  // stay, for whoever may read them.
  const lone = resolveSpace(at(`/school/${SCHOOL}/classes`), adult(staffOnly), {
    org: school({ solo: true }),
    classes: [klass(ROOM, SCHOOL, "A")],
  });
  assert.deepEqual(ids(lone), ["classes", "staff", "settings"]);
  assert.deepEqual(
    screens(lone),
    SCHOOL_SCREENS.filter(
      (id) =>
        !["overview", "practice", "standing", "activity", "calendar"].includes(
          id,
        ),
    ),
  );
  for (const [leaf, active] of [
    ["license", "license"],
    ["calendar", "calendar"],
    ["privacy", "privacy"],
    ["integrations", "integrations"],
    // Starting a new year is the Calendar's, a view of Settings.
    ["year", "calendar"],
    ["sign-in-help", "staff"],
    // A view of the Classes tab, marked in its row of views.
    ["students", "students"],
  ])
    assert.equal(
      resolveSpace(at(`/school/${SCHOOL}/${leaf}`), adult(staffOnly), {
        org: school(),
      }).active,
      active,
      leaf,
    );
});

test("late, refused and mismatched resources never describe another place", () => {
  // An answer for another org (a late response after switching): loading.
  const late = resolveSpace(at(classPath(SCHOOL, ROOM)), adult(staffOnly), {
    org: org({ id: DISTRICT, kind: "district", can: [...ADMIN_CAN] }),
    year: YEAR,
  });
  expectSpace(late, "classroom");
  assert.equal(late.status, "loading");
  assert.deepEqual(late.tabs, []);
  // Refused or gone (an ended role): unavailable, nothing to open.
  const refused = resolveSpace(at(classPath(SCHOOL, ROOM)), adult(staffOnly), {
    org: null,
  });
  expectSpace(refused, "classroom");
  assert.equal(refused.status, "unavailable");
  assert.deepEqual(refused.tabs, []);
  assert.deepEqual(refused.destinations, []);
  const yearRefused = resolveSpace(
    at(classPath(SCHOOL, ROOM)),
    adult(staffOnly),
    {
      org: school(),
      year: null,
    },
  );
  assert.equal((yearRefused as { status: string }).status, "unavailable");
  // A holder's family address naming a class that isn't the family's: never
  // swapped for the family's own class.
  const mismatch = resolveSpace(
    at(classPath(FAMILY, ROOM_TWO)),
    adult(holder),
    {
      org: familyOrg(),
      year: YEAR,
    },
  );
  expectSpace(mismatch, "classroom");
  assert.equal(mismatch.status, "unavailable");
  assert.deepEqual(mismatch.tabs, []);
  assert.deepEqual(mismatch.destinations, []);
  assert.equal(mismatch.class.id, ROOM_TWO);
  // Before its org answers: loading, no tabs, never another place.
  const early = resolveSpace(
    at(classPath(FAMILY, FAMILY_CLASS)),
    adult(holder),
  );
  expectSpace(early, "classroom");
  assert.equal(early.status, "loading");
  assert.deepEqual(early.tabs, []);
});

test("role loss: the same route with the role gone keeps no tab and no action", () => {
  const before = resolveSpace(at(`/school/${SCHOOL}`), adult(staffOnly), {
    org: school(),
  });
  const after = resolveSpace(at(`/school/${SCHOOL}`), adult(staffOnly), {
    org: school({ roles: [], can: ["org.read"] }),
  });
  assert.ok(before.tabs.length > 3);
  assert.deepEqual(ids(after), []);
});

test("shared learning routes: the route's learner, a profile, then yourself (the profile practiced as)", () => {
  // Explicit in the address (an older `?learner=` link, before its route
  // redirects it): whoever another tab chose. Its tabs are the child's own
  // addresses, never `?learner=` (Q-209).
  const named = resolveSpace(
    at("/pathways", { search: { learner: "pip" } }),
    adult(power, "wren"),
  );
  expectSpace(named, "family");
  assert.equal(named.learner?.id, "pip");
  assert.equal(named.label, "Pip");
  assert.deepEqual(
    named.tabs.map((tab) => [
      tab.path,
      "search" in tab ? tab.search : undefined,
    ]),
    [
      [`family/${FAMILY}/kids/pip`, undefined],
      [`family/${FAMILY}/kids/pip/pathways`, undefined],
      [`family/${FAMILY}/kids/pip/inventory`, undefined],
    ],
  );
  // The route's own `$learnerId`.
  const workbooks = resolveSpace(
    at("/learners/kai/workbooks", { learner: "kai" }),
    adult(power, "pip"),
  );
  expectSpace(workbooks, "family");
  assert.equal(workbooks.family.id, OTHER_FAMILY);
  assert.equal(workbooks.relation, "second-parent");
  // A profile's practice names it: the adult's own practice, as it.
  const profile = resolveSpace(at("/practice/profile-4"), adult(power, "pip"));
  expectSpace(profile, "me");
  assert.equal(profile.mode, "profile");
  // Optional practice preserves the parent’s family context.
  assert.equal(profile.label, "Your family");
  assert.equal(profile.learner?.id, "profile-4");
  // Practicing as it (the device's current learner), a screen that names
  // nobody is the profile's.
  const asProfile = resolveSpace(at("/overview"), adult(power, "profile-4"));
  expectSpace(asProfile, "me");
  assert.equal(asProfile.mode, "profile");
  assert.equal(asProfile.learner?.id, "profile-4");
  // A learner who isn't this account's is nobody's here: never another child.
  const foreign = resolveSpace(
    at("/overview", { search: { learner: "stranger" } }),
    adult(power, "pip"),
  );
  expectSpace(foreign, "me");
  assert.equal(foreign.learner, null);
  assert.deepEqual(foreign.tabs, []);
  // Without any: yourself (Q-209), whatever this device chose.
  const self = resolveSpace(at("/overview"), adult(power, "wren"));
  expectSpace(self, "me");
  assert.equal(self.learner?.id, "jonah");
  assert.ok(self.tabs.every((tab) => !("search" in tab)));
  // An account with no practice of its own has no self: the device's
  // choice, as before (its route sends Pathways, Inventory and the Overview
  // to that child's own address).
  const parent = { ...power, adultPractice: { eligible: true, learner: null } };
  const chosen = resolveSpace(at("/practice"), adult(parent, "wren"));
  expectSpace(chosen, "family");
  assert.equal(chosen.learner?.id, "wren");
});

test("Back and two tabs: the same inputs always describe the same place", () => {
  const match = at("/inventory", { search: { learner: "pip" } });
  const a = resolveSpace(match, adult(power, "pip"));
  const b = resolveSpace(match, adult(power, "wren"));
  assert.deepEqual(a, b);
  const there = at(classPath(SCHOOL, ROOM));
  const resources = {
    org: school({ teaches: [ROOM] }),
    classes: [klass(ROOM, SCHOOL, "Grade 4 Math")],
    year: YEAR,
  };
  assert.deepEqual(
    resolveSpace(there, adult(power), resources),
    resolveSpace(there, adult(power), resources),
  );
});

test("power user: each place looks right on its own terms, and nothing follows them", () => {
  const mine = resolveSpace(at("/me"), adult(power, "pip"));
  expectSpace(mine, "me");
  // Parents have a stable family home even when opening their own record.
  assert.equal(mine.label, "Your family");
  assert.deepEqual(ids(mine), [
    "practice",
    "levels",
    "workbooks",
    "pathways",
    "inventory",
  ]);
  // A parent returns to family; simulation tools are not a primary destination.
  assert.deepEqual(destinations(mine), [
    "Your family",
    "Practice",
    "Levels",
    "Workbooks",
  ]);
  // Audit #8: Me never carries the family's class or a child.
  assert.ok(!JSON.stringify(mine.destinations).includes(FAMILY));
  assert.equal(mine.learner?.id, "jonah");
  const family = resolveSpace(
    at(classPath(FAMILY, FAMILY_CLASS)),
    adult(power, "jonah"),
    {
      org: familyOrg(),
      year: YEAR,
    },
  );
  // The family class's address is its tutoring group; the family itself is
  // /family/<family> (family-space.test.ts).
  expectSpace(family, "classroom");
  assert.equal(family.label, "Tutoring group");
  assert.ok(!destinations(family).includes("Practice"));
  const room = resolveSpace(at(classPath(SCHOOL, ROOM)), adult(power, "pip"), {
    org: school({
      roles: ["teacher"],
      teaches: [ROOM],
      can: ["org.read", "classes.read"],
    }),
    classes: [klass(ROOM, SCHOOL, "Grade 4 Math")],
    year: YEAR,
  });
  expectSpace(room, "classroom");
  assert.ok(!("learner" in room));
  assert.ok(!JSON.stringify(room).includes("Pip"));
  // Their one class is the place: no School row that opens it again
  // (schools/opening.ts). A second class brings the school's Classes back.
  assert.deepEqual(destinations(room), ["Grade 4 Math"]);
  const rooms = resolveSpace(at(classPath(SCHOOL, ROOM)), adult(power, "pip"), {
    org: school({
      roles: ["teacher"],
      teaches: [ROOM, ROOM_TWO],
      can: ["org.read", "classes.read"],
    }),
    classes: [
      klass(ROOM, SCHOOL, "Grade 4 Math"),
      klass(ROOM_TWO, SCHOOL, "Grade 5 Math"),
    ],
    year: YEAR,
  });
  assert.deepEqual(
    rooms.destinations.map((entry) => [entry.label, entry.path]),
    [
      ["Grade 4 Math", `school/${SCHOOL}/classes/${ROOM}/today`],
      ["School", `school/${SCHOOL}/classes`],
    ],
  );
  const other = resolveSpace(
    at(classPath(OTHER_FAMILY, OTHER_FAMILY_CLASS)),
    adult(power, "pip"),
    { org: familyOrg(OTHER_FAMILY, "Lund family"), year: YEAR },
  );
  expectSpace(other, "classroom");
  assert.equal(other.label, "Tutoring group");
  assert.ok(!JSON.stringify(other).includes("Pip"));
});

test("me: Practice, Levels and Workbooks on a phone; the rest under More", () => {
  const space = resolveSpace(
    at("/learners/rowan/workbooks", { learner: "rowan" }),
    adult(adultOnly, "rowan"),
  );
  expectSpace(space, "me");
  assert.equal(space.active, "workbooks");
  assert.deepEqual(
    space.tabs.filter((tab) => tab.phone).map((tab) => tab.label),
    ["Practice", "Levels", "Workbooks"],
  );
  assert.deepEqual(space.actions, []);
  assert.equal(
    resolveSpace(at("/me/profiles"), adult(adultOnly)).active,
    "profiles",
  );
  assert.deepEqual(
    resolveSpace(at("/practice"), adult(adultOnly, "rowan")).actions,
    ["profile-back"],
  );
});

test("account: one page and its overlays, no tabs, never family chrome", () => {
  for (const path of [
    "/account",
    "/account/security",
    "/account/billing",
    "/account/privacy",
    "/account/delete-account",
    "/account/pay/l1",
  ]) {
    const space = resolveSpace(at(path), adult(holder));
    expectSpace(space, "account");
    assert.equal(space.scope, "settings", path);
    assert.deepEqual(space.tabs, [], path);
    assert.equal(space.label, "Account");
    assert.deepEqual(space.destinations, []);
  }
  for (const [path, scope] of [
    ["/start", "starter"],
    ["/start/parent", "starter"],
    ["/school/start", "setup"],
    ["/school/connect", "setup"],
    ["/school/new", "setup"],
    ["/school/11111111-1111-4111-8111-111111111111/setup", "setup"],
    [
      "/school/11111111-1111-4111-8111-111111111111/setup/students/names",
      "setup",
    ],
    ["/purchase/arizona-esa", "steps"],
    ["/access", "steps"],
  ] as const) {
    const space = resolveSpace(at(path), adult(power));
    expectSpace(space, "account");
    assert.equal(space.scope, scope, path);
  }
});

test("paying for one learner keeps the account frame with or without route metadata", () => {
  const match = at("/pay/rowan");
  const fallback = resolveSpace(match, adult(adultOnly, "rowan"));
  assert.equal(fallback.space, "account");
  assert.equal(fallback.bar, "plain");
  assert.deepEqual(fallback.tabs, []);
  assert.deepEqual(
    fallback,
    resolveSpace({ ...match, space: "account" }, adult(adultOnly, "rowan")),
  );
});

test("links with their own authority are entries, never an ambient workspace", () => {
  for (const [path, entry] of [
    ["/school/invite", "invite"],
    ["/family/approve", "approval"],
    ["/family/approvals/abc", "approval"],
    ["/schools/continue", "buyer"],
    ["/p", "page"],
    ["/join/ABC123", "student-entry"],
    ["/c", "student-entry"],
  ] as const) {
    const space = resolveSpace(at(path), adult(power));
    expectSpace(space, "public");
    assert.equal(space.entry, entry, path);
    assert.deepEqual(space.tabs, []);
    assert.deepEqual(space.destinations, []);
    assert.equal(space.place, null);
  }
});

test("every route family has its space", () => {
  const table: [string, string][] = [
    ["/", "learner"],
    ["/practice", "learner"],
    ["/overview", "learner"],
    ["/progress", "learner"],
    ["/pathways/fractions", "learner"],
    ["/inventory", "learner"],
    ["/lessons/abc", "learner"],
    ["/books/x", "learner"],
    ["/learners/a/workbooks/2026-11-09", "learner"],
    ["/pay/a", "account"],
    ["/profile/birth-year", "learner"],
    ["/me", "me"],
    ["/me/start", "me"],
    ["/me/profiles/new", "me"],
    ["/join", "student"],
    ["/join/ABC/def", "student"],
    ["/c", "student"],
    ["/standings", "student"],
    ["/sign-in", "public"],
    ["/sign-up", "public"],
    ["/reset-password", "public"],
    ["/schools", "public"],
    ["/schools/trust", "public"],
    ["/schools/continue", "public"],
    ["/p", "public"],
    ["/design", "public"],
    ["/dev/personas", "public"],
    ["/school/invite", "public"],
    ["/family/approve", "public"],
    ["/family/approvals/x", "public"],
    ["/school", "account"],
    ["/school/new", "account"],
    ["/school/start", "account"],
    ["/school/connect", "account"],
    ["/school/adopt", "account"],
    ["/start", "account"],
    ["/start/plan", "account"],
    ["/family", "account"],
    ["/family/learners/new", "account"],
    ["/family/security/delete", "account"],
    ["/account/security", "account"],
    ["/account/security/delete", "account"],
    ["/account/billing/purchases", "account"],
    ["/account/ready", "account"],
    ["/access", "account"],
    ["/purchase/annual", "account"],
    ["/invoice/arizona-esa", "account"],
    ["/consent", "account"],
    [`/school/${SCHOOL}`, "school"],
    [`/school/${SCHOOL}/staff`, "school"],
    [`/school/${SCHOOL}/students/x/work/y`, "school"],
    [classPath(SCHOOL, ROOM), "classroom"],
    [classPath(SCHOOL, ROOM, "workbooks/2026-11-09"), "classroom"],
  ];
  for (const [path, space] of table)
    assert.equal(spaceOfPath(path), space, path);
});

test("every typed route declares its space, and the declaration matches its address", () => {
  const sample = (path: string) =>
    path
      .replace("$org", SCHOOL)
      .replace("$class", ROOM)
      .replace(/\$[A-Za-z]+/g, "x")
      .replace(/\/\$$/, "/x")
      .replace("${path}", "/staff");
  let checked = 0;
  for (const file of ["router.tsx", "school-routes.tsx"]) {
    const source = readFileSync(
      new URL(`../src/web/app/${file}`, import.meta.url),
      "utf8",
    );
    const pattern =
      /path: [`"]([^`"]+)[`"],\n\s+staticData: \{[^}]*space: "([a-z]+)"/g;
    for (const [, path, declared] of source.matchAll(pattern)) {
      assert.ok(path!.startsWith("/"), path);
      assert.equal(spaceOfPath(sample(path!)), declared, path);
      checked++;
    }
    // A top-level route with an address declares one.
    for (const [, path] of source.matchAll(
      /getParentRoute: \(\) => root,\n\s+path: [`"]([^`"]+)[`"],\n(?!\s+staticData)/g,
    ))
      assert.fail(`${file}: ${path} declares no space`);
  }
  assert.ok(checked > 60, `checked ${checked}`);
});

test("every space has its words, and a family's never say student", () => {
  for (const space of SPACES) assert.ok(spaceWords(space).tabs !== undefined);
  const family = Object.values(spaceWords("family")).join(" ").toLowerCase();
  assert.ok(!/\bstudents?\b/.test(family));
  assert.ok(!/\bclass\b/.test(family));
  const room = Object.values(spaceWords("classroom")).join(" ").toLowerCase();
  assert.ok(!/\b(child|children|kids)\b/.test(room));
});

test("a one-class school's admin reaches the school from the class; its own pilot teacher does not", () => {
  const lone = (can: readonly string[], roles: OrgResource["roles"]) =>
    resolveSpace(at(classPath(SCHOOL, ROOM)), adult(staffOnly), {
      org: school({
        solo: true,
        roles,
        teaches: [ROOM],
        can: can as OrgResource["can"],
      }),
      classes: [klass(ROOM, SCHOOL, "Grade 4 Math")],
      year: { past: false },
    });
  const admin = lone(ADMIN_CAN, ["admin"]);
  expectSpace(admin, "classroom");
  // The class and its school, by name, a one-class school too (R16).
  assert.equal(admin.label, "Grade 4 Math · Alder Grove");
  assert.equal(admin.role, "teacher");
  const above = admin.destinations.find((entry) => entry.id === "school");
  assert.ok(above, "the school is a destination");
  // `/school/<org>` would open the class again: its first tab instead.
  assert.equal(above.path, `school/${SCHOOL}/classes`);
  assert.equal(above.detail, "Alder Grove");
  const pilot = lone(
    [
      "org.read",
      "classes.read",
      "students.read",
      "calendar.read",
      "settings.read",
    ],
    ["teacher"],
  );
  expectSpace(pilot, "classroom");
  assert.deepEqual(destinations(pilot), ["Grade 4 Math"]);
  assert.equal(pilot.label, "Grade 4 Math · Alder Grove");
  // A phone's bar names the class alone; the drawer says its school.
  assert.equal(pilot.shortLabel, "Grade 4 Math");
  assert.equal(pilot.destinations[0]?.detail, "Alder Grove");
  assert.equal(
    admin.destinations[0]?.detail,
    undefined,
    "its School row says it",
  );
});

test("an admin or viewer inspecting a class keeps their own role; only teaching makes them its teacher", () => {
  for (const role of ["admin", "viewer"] as const) {
    const space = resolveSpace(at(classPath(SCHOOL, ROOM)), adult(staffOnly), {
      org: school({ roles: [role], teaches: [] }),
      classes: [
        klass(ROOM, SCHOOL, "Grade 4 Math"),
        klass(ROOM_TWO, SCHOOL, "B"),
      ],
      year: { past: false },
      covered: 3,
    });
    expectSpace(space, "classroom");
    assert.equal(space.role, role);
    // Start class is the class's teacher's, on the server's terms: never
    // offered on the strength of oversight.
    assert.ok(destinations(space).includes("School"));
  }
});

test("CP-2 H2: one learner per address, the same order as adoption", () => {
  // The path outranks ?learner=: a profile's practice is the profile's,
  // not Pip's.
  const both = resolveSpace(
    at("/practice/profile-4", { search: { learner: "pip" } }),
    adult(power, "wren"),
  );
  expectSpace(both, "me");
  assert.equal(both.mode, "profile");
  assert.equal(both.learner?.id, "profile-4");
  // A profile's tabs, while it is practiced as: its practice and levels
  // by address, its map and inventory self's; none carries a query.
  const tabs = resolveSpace(at("/pathways"), adult(power, "profile-4"));
  assert.deepEqual(
    tabs.tabs.map((tab) => [tab.id, tab.path]),
    [
      ["practice", "practice/profile-4"],
      ["levels", "me/profiles/profile-4"],
      ["pathways", "pathways"],
      ["inventory", "inventory"],
    ],
  );
  assert.ok(tabs.tabs.every((tab) => !("search" in tab)));
  // A learner this account doesn't read is unavailable, never another.
  const foreign = resolveSpace(
    at("/practice", { search: { learner: "stranger" } }),
    adult(power, "wren"),
  );
  expectSpace(foreign, "me");
  assert.equal(foreign.status, "unavailable");
  assert.equal(foreign.learner, null);
  assert.deepEqual(foreign.tabs, []);
});

test("CP-2 H4: their own child hosted in another family's class stays theirs", () => {
  const hosted = me({ learners: [child("pip", "Pip")] });
  const space = resolveSpace(
    at("/overview", { search: { learner: "pip" } }),
    adult(hosted, null),
  );
  expectSpace(space, "family");
  assert.equal(space.learner?.id, "pip");
  assert.equal(space.label, "Pip");
  assert.equal(space.family.id, null);
  assert.deepEqual(
    space.learners.map((learner) => learner.id),
    ["pip"],
  );
});

test("CP-2 H4: a class is framed only under its own org", () => {
  const resources = (year: SpaceResources["year"]): SpaceResources => ({
    org: school({ roles: ["admin"] }),
    classes: [],
    year,
  });
  // The server says the class belongs elsewhere: unavailable, no tabs.
  const elsewhere = resolveSpace(
    at(classPath(SCHOOL, ROOM)),
    adult(staffOnly),
    resources({ past: false, orgId: DISTRICT, path: [DISTRICT] }),
  );
  expectSpace(elsewhere, "classroom");
  assert.equal(elsewhere.status, "unavailable");
  assert.deepEqual(elsewhere.tabs, []);
  assert.equal(elsewhere.label, null);
  // Its own org, or one above it: ready, named by the server's answer even
  // past the first page of the class list.
  const own = resolveSpace(
    at(classPath(SCHOOL, ROOM)),
    adult(staffOnly),
    resources({
      past: false,
      orgId: SCHOOL,
      path: [DISTRICT, SCHOOL],
      name: "Grade 4 Math",
      can: ["classes.read", "signin.read", "grades.write"],
    }),
  );
  expectSpace(own, "classroom");
  assert.equal(own.status, "ready");
  assert.equal(own.class.name, "Grade 4 Math");
  // Its capabilities are the class's own, beside the org's.
  assert.deepEqual(
    own.capabilities.map((entry) => entry.target),
    [
      { kind: "org", id: SCHOOL },
      { kind: "class", id: ROOM },
    ],
  );
  assert.deepEqual(own.capabilities[1]!.can, [
    "classes.read",
    "signin.read",
    "grades.write",
  ]);
  // A family co-teacher's class in another org is unavailable too.
  const family = resolveSpace(
    at(classPath(TUTOR_FAMILY, TUTOR_CLASS)),
    adult(adultOnly),
    {
      org: familyOrg(TUTOR_FAMILY, "Lund co-op"),
      year: { past: false, orgId: SCHOOL, path: [SCHOOL] },
    },
  );
  expectSpace(family, "classroom");
  assert.equal(family.status, "unavailable");
  assert.deepEqual(family.tabs, []);
});

test("CP-2 H4: a role from above reads as what it may do here; Start needs the board", () => {
  const inherited = (can: string[]) =>
    resolveSpace(at(classPath(SCHOOL, ROOM)), adult(staffOnly), {
      org: school({ roles: [], can: can as OrgResource["can"] }),
      classes: [klass(ROOM, SCHOOL, "Grade 4 Math")],
      year: { past: false, orgId: SCHOOL, path: [SCHOOL] },
    });
  const admin = inherited(["org.read", "overview.read", "staff.manage"]);
  expectSpace(admin, "classroom");
  assert.equal(admin.role, "admin");
  const viewer = inherited(["org.read", "overview.read"]);
  expectSpace(viewer, "classroom");
  assert.equal(viewer.role, "viewer");
  // Practice is running, but this person can't open its sign-in board.
  const noBoard = resolveSpace(at(classPath(SCHOOL, ROOM)), adult(staffOnly), {
    org: school({ teaches: [ROOM] }),
    classes: [klass(ROOM, SCHOOL, "Grade 4 Math")],
    year: { past: false, orgId: SCHOOL, path: [SCHOOL], can: ["classes.read"] },
    covered: 3,
  });
  assert.deepEqual(noBoard.actions, []);
});

test("CP-2 r2 H4: an answer that doesn't prove where the class is proves nothing", () => {
  const unproven = resolveSpace(at(classPath(SCHOOL, ROOM)), adult(staffOnly), {
    org: school({ teaches: [ROOM] }),
    classes: [],
    year: { past: false },
    covered: 3,
  });
  expectSpace(unproven, "classroom");
  assert.equal(unproven.status, "loading");
  assert.deepEqual(unproven.tabs, []);
  assert.deepEqual(unproven.actions, []);
});

test("CP-2 r2 H4: a class's tabs are what its own capabilities allow", () => {
  const only = (can: string[]) =>
    resolveSpace(at(classPath(SCHOOL, ROOM)), adult(staffOnly), {
      org: school({ teaches: [ROOM] }),
      classes: [klass(ROOM, SCHOOL, "Grade 4 Math")],
      year: { past: false, orgId: SCHOOL, path: [SCHOOL], can },
    });
  assert.deepEqual(ids(only(["classes.read"])), []);
  assert.deepEqual(screens(only(["classes.read", "students.read"])), [
    "today",
    "map",
    "time",
    "roster",
  ]);
  const family = resolveSpace(
    at(classPath(FAMILY, FAMILY_CLASS)),
    adult(holder),
    {
      org: familyOrg(),
      year: {
        past: false,
        orgId: FAMILY,
        path: [FAMILY],
        can: ["students.read", "workbooks.read"],
      },
    },
  );
  // A family class at its class address is its tutoring group: the
  // classroom's tabs, filtered by the class's own capabilities.
  assert.deepEqual(screens(family), [
    "today",
    "map",
    "time",
    "workbooks",
    "roster",
  ]);
});

test("CP-2 r2 H4: a learner's own target: the holder's child, a second parent's, the adult's own", () => {
  const family = resolveSpace(
    at("/overview", { search: { learner: "pip" } }),
    adult(power, null),
  );
  expectSpace(family, "family");
  assert.deepEqual(
    family.capabilities.find((entry) => entry.target.kind === "learner"),
    {
      target: { kind: "learner", id: "pip" },
      can: [
        "learner.read",
        "learner.practice",
        "learner.name",
        "learner.consent",
        "learner.purchase",
      ],
    },
  );
  const shared = resolveSpace(
    at("/overview", { search: { learner: "kai" } }),
    adult(power, null),
  );
  expectSpace(shared, "family");
  assert.deepEqual(
    shared.capabilities.find((entry) => entry.target.kind === "learner")?.can,
    ["learner.read", "learner.handover"],
  );
  // No practice destination for a child the server says can't practice.
  const paused = me({ learners: [child("pip", "Pip")] });
  paused.family = {
    ...paused.family,
    learners: paused.family.learners.map((entry) => ({
      ...entry,
      canPractice: false,
    })),
  };
  const view = resolveSpace(
    at("/overview", { search: { learner: "pip" } }),
    adult(paused, null),
  );
  assert.ok(!destinations(view).some((label) => label.startsWith("Let ")));
});

test("CP-2 r2 H2: a profile this account doesn't have is unavailable, never ?learner= or the device's choice", () => {
  const space = resolveSpace(
    at("/practice/revoked", { search: { learner: "pip" } }),
    adult(power, "wren"),
  );
  expectSpace(space, "me");
  assert.equal(space.status, "unavailable");
  assert.equal(space.learner, null);
});

test("a path that names a practice profile (/learners/<id>) is that profile; the same id in ?learner= is not", () => {
  const byPath = resolveSpace(
    at("/learners/profile-4/overview"),
    adult(power, "jonah"),
  );
  expectSpace(byPath, "me");
  assert.notEqual(byPath.status, "unavailable");
  assert.equal(byPath.learner?.id, "profile-4");
  const byQuery = resolveSpace(
    at("/practice", { search: { learner: "profile-4" } }),
    adult(power, "jonah"),
  );
  expectSpace(byQuery, "me");
  assert.equal(byQuery.status, "unavailable");
});

test("CP-2 r3: the frame reads the address as the learning view does: ?learner= never names a profile", () => {
  const space = resolveSpace(
    at("/practice", { search: { learner: "profile-4" } }),
    adult(power, "jonah"),
  );
  expectSpace(space, "me");
  assert.equal(space.status, "unavailable");
});

test("Start class follows the class's own practice state and board capability, for every role (CP-3 r3 M1)", () => {
  for (const role of ["viewer", "aide", "teacher", "admin"] as const) {
    const space = (practice: "open" | "waiting" | "ended", covered: number) =>
      resolveSpace(at(classPath(SCHOOL, ROOM)), adult(staffOnly), {
        org: school({
          roles: [role],
          teaches: role === "teacher" ? [ROOM] : [],
        }),
        classes: [klass(ROOM, SCHOOL, "Grade 4 Math")],
        year: {
          past: false,
          orgId: SCHOOL,
          path: [SCHOOL],
          can: ["classes.read", "signin.read"],
          practice,
        },
        // A pilot this role can't read reads as nobody covered: never the
        // board's gate.
        covered,
      });
    // Partly paid, never started, or licensed and empty: open, so the
    // board is offered, whatever pilot coverage this person can see.
    assert.deepEqual(space("open", 0).actions, ["start-class"], role);
    // Closed is closed, even with stale coverage.
    assert.deepEqual(space("waiting", 3).actions, [], role);
    assert.deepEqual(space("ended", 3).actions, [], role);
  }
  // Without the board's capability, no Start class.
  const noBoard = resolveSpace(at(classPath(SCHOOL, ROOM)), adult(staffOnly), {
    org: school({ roles: ["viewer"] }),
    classes: [klass(ROOM, SCHOOL, "Grade 4 Math")],
    year: {
      past: false,
      orgId: SCHOOL,
      path: [SCHOOL],
      can: ["classes.read"],
      practice: "open",
    },
  });
  assert.deepEqual(noBoard.actions, []);
});

test("Q-3: no menu offers one feature twice, for any persona on any screen", () => {
  // The rule itself: Practice at a level's addresses are one feature.
  assert.equal(featureOf("me/level"), featureOf("/me/profiles"));
  assert.equal(featureOf("me/profiles/new"), featureOf("me/profiles/x"));
  assert.notEqual(featureOf("me"), featureOf("me/level"));
  const twice = resolveSpace(at("/me"), adult(adultOnly, "rowan"));
  assert.ok(
    repeatsIn({
      ...twice,
      destinations: [
        ...twice.destinations,
        { ...twice.destinations.at(-1)!, label: "Profiles", path: "me/level" },
      ],
    }).length > 0,
  );
  const levelProfile = me({
    adultPractice: adultOnly.adultPractice,
    practiceProfiles: [
      {
        id: "level-1",
        label: "Grade 4",
        level: { grade: 4, pace: "on-level" },
      } as NonNullable<SignedInMe["practiceProfiles"]>[number],
      {
        id: "saved-1",
        label: "Niece",
      } as NonNullable<SignedInMe["practiceProfiles"]>[number],
    ],
  });
  const student = me({
    account: {
      id: "school:person",
      email: null,
      emailVerified: false,
      kind: "student",
    },
    learners: [child("ana", "Ana")],
    school: { orgName: "Alder Grove", levels: "shown", standings: true },
  });
  const personas: [string, SignedInMe, string | null][] = [
    ["power", power, "jonah"],
    ["power, a child chosen", power, "pip"],
    ["holder", holder, "pip"],
    ["second parent", secondParent, null],
    ["own practice", adultOnly, "rowan"],
    [
      "not started",
      me({ adultPractice: { eligible: true, learner: null } }),
      null,
    ],
    ["no practice", me(), null],
    ["staff", staffOnly, null],
    ["profiles", levelProfile, "rowan"],
  ];
  const own = [
    "/",
    "/me",
    "/me/start",
    "/me/level",
    "/me/profiles",
    "/me/profiles/new",
    "/me/profiles/saved-1",
    "/practice",
    "/overview",
    "/pathways",
    "/inventory",
    "/learners/rowan/workbooks",
    "/learners/jonah/workbooks",
    "/account/security",
    "/account/billing",
  ];
  const searches = [
    undefined,
    { profile: "level-1" },
    { profile: "saved-1" },
    { profile: "profile-4" },
  ];
  const places: [string, SpaceResources][] = [
    [classPath(FAMILY, FAMILY_CLASS), { org: familyOrg(), year: YEAR }],
    [
      classPath(SCHOOL, ROOM),
      {
        org: school({ roles: ["teacher"], teaches: [ROOM] }),
        classes: [klass(ROOM, SCHOOL, "Grade 4 Math")],
        year: YEAR,
      },
    ],
    [
      `/school/${SCHOOL}`,
      { org: school(), classes: [klass(ROOM, SCHOOL, "Grade 4 Math")] },
    ],
  ];
  let checked = 0;
  for (const [who, account, learner] of personas) {
    for (const pathname of own)
      for (const search of searches) {
        const space = resolveSpace(
          at(pathname, search ? { search } : {}),
          adult(account, learner),
        );
        assert.deepEqual(repeatsIn(space), [], `${who} at ${pathname}`);
        checked += 1;
      }
    for (const [pathname, resources] of places)
      for (const path of [pathname, `${pathname}/map`, `${pathname}/roster`]) {
        const space = resolveSpace(
          at(path),
          adult(account, learner),
          resources,
        );
        assert.deepEqual(repeatsIn(space), [], `${who} at ${path}`);
        checked += 1;
      }
  }
  for (const pathname of [
    "/practice",
    "/overview",
    "/pathways",
    "/standings",
  ]) {
    const space = resolveSpace(at(pathname), { kind: "student", me: student });
    assert.deepEqual(repeatsIn(space), [], `student at ${pathname}`);
    checked += 1;
  }
  assert.ok(checked > 500);
});

test("a learner's address before the account answers is loading, never unavailable", () => {
  // 2026-11-20: a parent's cold load of a child's printed-workbook link
  // showed "This isn't available to your account" until `/me` arrived.
  const pending = resolveSpace(at("/learners/pip/workbooks/w1/results"), {
    kind: "adult",
    me: null,
    learnerId: null,
  });
  assert.equal((pending as { status: string }).status, "loading");
  // Once it has, a learner who isn't theirs is unavailable.
  const answered = resolveSpace(
    at("/learners/stranger/workbooks/w1/results"),
    adult(me({ learners: [child("pip", "Pip")] }), null),
  );
  assert.equal((answered as { status: string }).status, "unavailable");
});
