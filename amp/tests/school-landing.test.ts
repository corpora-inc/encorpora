import assert from "node:assert/strict";
import test from "node:test";
import type { SignedInMe } from "../src/account/contracts.js";
import { can, rosterScope, type Actor } from "../src/schools/authz.js";
import {
  schoolActions,
  type ClassResource,
  type OrgKind,
  type OrgResource,
  type StaffRole,
} from "../src/schools/contracts.js";
import { readPlaces } from "../src/schools/places.js";
import {
  schoolCalendar,
  schoolLanding,
} from "../src/web/features/school/landing.js";
import type { SchoolRepository } from "../src/schools/repository.js";
import { placeGroups } from "../src/web/features/spaces/places.js";
import {
  resolveSpace,
  type SpaceResources,
} from "../src/web/features/spaces/resolve.js";

/*
 * Where a school opens for one person, and every control that leads there.
 * The founder, a teacher at Birch Lane School with one class, Room 12 Math,
 * tapped "Birch Lane School" in the switcher and the rail's School row, and
 * landed on Room 12 Math again: two controls that went nowhere.
 */

const ID = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const BIRCH = ID(1);
const ROOM_12 = ID(2);
const ROOM_14 = ID(3);

type Org = {
  id: string;
  kind: OrgKind;
  name: string;
  path: string[];
  solo?: boolean;
  sharedDemo?: boolean;
};
type Klass = { id: string; orgId: string; name: string };

/** A small world: its orgs and classes, and one person's live access. */
type World = { orgs: Org[]; classes: Klass[]; actor: Actor };

const orgOf = (world: World, id: string) =>
  world.orgs.find((entry) => entry.id === id)!;

/** An org's classes in a roster scope, as the repository reads them. */
const scoped = (
  world: World,
  orgId: string,
  { classIds }: { classIds: string[] | null },
): ClassResource[] =>
  world.classes
    .filter(
      (entry) =>
        orgOf(world, entry.orgId).path.includes(orgId) &&
        (classIds === null || classIds.includes(entry.id)),
    )
    .map((entry) => ({
      ...entry,
      sessionId: ID(99),
      courseBands: [],
      gradingKind: "year",
      joinCode: "ABCDEF",
      studentCount: 6,
      teachers: [],
    }));

/** The classes this person reads at an org, as the classes read answers. */
const classesAt = (world: World, orgId: string) =>
  scoped(
    world,
    orgId,
    rosterScope(world.actor, {
      kind: "org",
      orgId,
      path: orgOf(world, orgId).path,
    }),
  );

/** The org as `GET /orgs/<org>` answers this person. */
function orgResourceOf(world: World, id: string): OrgResource {
  const org = orgOf(world, id);
  const target = { kind: "org" as const, orgId: id, path: org.path };
  const roles = [
    ...new Set(
      world.actor.roles
        .filter((role) => role.orgId === id)
        .map((role) => role.role),
    ),
  ].sort();
  return {
    id,
    kind: org.kind,
    name: org.name,
    parentId: org.path.length > 1 ? org.path[org.path.length - 2]! : null,
    timezone: "America/New_York",
    roles,
    solo: org.sharedDemo ? !roles.includes("admin") : org.solo === true,
    can: schoolActions.filter((action) => can(world.actor, action, target)),
    teaches: world.actor.classes
      .filter((entry) => entry.orgId === id)
      .map((entry) => entry.classId),
  };
}

/** A repository over the world, answering the places read's queries. */
function repositoryOf(world: World): SchoolRepository {
  return {
    classes: async (orgId: string, scope: { classIds: string[] | null }) =>
      scoped(world, orgId, scope),
    pool: {
      query: async (sql: string, params: unknown[]) => {
        if (/FROM amp_classes c/.test(sql))
          return {
            rows: world.classes
              .filter((entry) => (params[0] as string[]).includes(entry.id))
              .map((entry) => ({
                ...entry,
                orgName: orgOf(world, entry.orgId).name,
              })),
          };
        if (/o\.path && \$1/.test(sql))
          return {
            rows: world.orgs
              .filter(
                (entry) =>
                  entry.kind === "school" &&
                  !(params[0] as string[]).includes(entry.id) &&
                  entry.path.some((id) => (params[0] as string[]).includes(id)),
              )
              .map((entry) => ({
                id: entry.id,
                name: entry.name,
                parentId: entry.path[entry.path.length - 2] ?? null,
              })),
          };
        return {
          rows: world.orgs
            .filter((entry) => (params[0] as string[]).includes(entry.id))
            .map((entry) => ({
              id: entry.id,
              kind: entry.kind,
              name: entry.name,
              parentId: entry.path[entry.path.length - 2] ?? null,
              timezone: "America/New_York",
              solo: entry.solo === true,
              sharedDemo: entry.sharedDemo === true,
              setupPending: false,
              demo: entry.sharedDemo === true,
            })),
        };
      },
    },
  } as unknown as SchoolRepository;
}

const staffMe = (world: World): SignedInMe =>
  ({
    signedIn: true,
    account: { id: world.actor.accountId, email: null, emailVerified: true },
    consent: { status: "none", method: null },
    learners: [],
    family: {
      consent: {
        status: "none",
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
    staffOf: [...new Set(world.actor.roles.map((role) => role.orgId))].map(
      (orgId) => ({
        orgId,
        orgName: orgOf(world, orgId).name,
        role: world.actor.roles.find((role) => role.orgId === orgId)!.role,
      }),
    ),
    next: "school",
  }) as unknown as SignedInMe;

/** The founder: a teacher at an ordinary school, with one class. */
const oneClassTeacher: World = {
  orgs: [
    { id: BIRCH, kind: "school", name: "Birch Lane School", path: [BIRCH] },
  ],
  classes: [
    { id: ROOM_12, orgId: BIRCH, name: "Room 12 Math" },
    { id: ROOM_14, orgId: BIRCH, name: "Room 14 Math" },
  ],
  actor: {
    accountId: "amp|owen",
    roles: [{ personId: "p", orgId: BIRCH, path: [BIRCH], role: "teacher" }],
    classes: [
      {
        personId: "p",
        classId: ROOM_12,
        orgId: BIRCH,
        path: [BIRCH],
        role: "teacher",
      },
    ],
  },
};

test("the founder's case: a teacher with one class at an ordinary school sees the class, never a school that opens it again", async () => {
  const world = oneClassTeacher;
  const places = await readPlaces(repositoryOf(world), world.actor);
  const me = staffMe(world);
  const teaching = placeGroups(me, places).find(
    (group) => group.id === "teaching",
  );
  // One entry: the class, with their role.
  assert.deepEqual(
    teaching?.entries.map((entry) => [entry.name, entry.detail, entry.path]),
    [["Room 12 Math", "Teacher", `school/${BIRCH}/classes/${ROOM_12}/today`]],
  );
});

test("the founder's case: on the class, the rail has no School row that opens the class again", () => {
  const world = oneClassTeacher;
  const me = staffMe(world);
  const space = resolveSpace(
    { pathname: `/school/${BIRCH}/classes/${ROOM_12}/today` },
    { kind: "adult", me, learnerId: null },
    {
      org: orgResourceOf(world, BIRCH),
      classes: classesAt(world, BIRCH),
      year: { past: false, orgId: BIRCH, path: [BIRCH], can: [] },
    },
  );
  assert.deepEqual(
    space.destinations.map((entry) => [entry.id, entry.path]),
    [["class", `school/${BIRCH}/classes/${ROOM_12}/today`]],
  );
});

/* The guardrail: for each kind of person, every place the switcher offers,
   every row of the drawer and every tab, on every screen those lead to,
   opens where it says (its guard sends nobody on), and no two of one list
   land on the same screen. */

const DISTRICT = ID(4);
const CEDAR = ID(5);
const SOLO = ID(6);
const ROOM_3 = ID(7);
const DEMO = ID(8);
const ROOM_5 = ID(9);
const ROOM_6 = ID(10);

const birch = (path = [BIRCH]): Org => ({
  id: BIRCH,
  kind: "school",
  name: "Birch Lane School",
  path,
});
const birchClasses: Klass[] = [
  { id: ROOM_12, orgId: BIRCH, name: "Room 12 Math" },
  { id: ROOM_14, orgId: BIRCH, name: "Room 14 Math" },
];
const role = (orgId: string, path: string[], name: StaffRole) => ({
  personId: "p",
  orgId,
  path,
  role: name,
});
const enrolled = (
  classId: string,
  orgId: string,
  path: string[],
  name: "teacher" | "aide",
) => ({ personId: "p", classId, orgId, path, role: name });

type Person = {
  world: World;
  /** The switcher's teaching places: name · detail → address. */
  switcher: string[];
  /** The drawer's rows on the first place: id → address. */
  rail: string[];
};

const people: Record<string, Person> = {
  "a teacher with one class at an ordinary school": {
    world: oneClassTeacher,
    switcher: [
      `Room 12 Math · Teacher → school/${BIRCH}/classes/${ROOM_12}/today`,
    ],
    rail: [`class → school/${BIRCH}/classes/${ROOM_12}/today`],
  },
  "a teacher with two classes": {
    world: {
      orgs: [birch()],
      classes: birchClasses,
      actor: {
        accountId: "amp|two",
        roles: [role(BIRCH, [BIRCH], "teacher")],
        classes: [
          enrolled(ROOM_12, BIRCH, [BIRCH], "teacher"),
          enrolled(ROOM_14, BIRCH, [BIRCH], "teacher"),
        ],
      },
    },
    switcher: [
      `Birch Lane School · Teacher → school/${BIRCH}/classes`,
      `Room 12 Math · Teacher → school/${BIRCH}/classes/${ROOM_12}/today`,
      `Room 14 Math · Teacher → school/${BIRCH}/classes/${ROOM_14}/today`,
    ],
    rail: [`school → school/${BIRCH}/classes`],
  },
  "an aide in one class": {
    world: {
      orgs: [birch()],
      classes: birchClasses,
      actor: {
        accountId: "amp|aide",
        roles: [role(BIRCH, [BIRCH], "aide")],
        classes: [enrolled(ROOM_12, BIRCH, [BIRCH], "aide")],
      },
    },
    switcher: [
      `Room 12 Math · Aide → school/${BIRCH}/classes/${ROOM_12}/today`,
    ],
    rail: [`class → school/${BIRCH}/classes/${ROOM_12}/today`],
  },
  "a head of school": {
    world: {
      orgs: [birch()],
      classes: birchClasses,
      actor: {
        accountId: "amp|head",
        roles: [role(BIRCH, [BIRCH], "admin")],
        classes: [],
      },
    },
    switcher: [`Birch Lane School · Admin → school/${BIRCH}`],
    rail: [`school → school/${BIRCH}`],
  },
  "a head who teaches one class": {
    world: {
      orgs: [birch()],
      classes: birchClasses,
      actor: {
        accountId: "amp|head-teacher",
        roles: [role(BIRCH, [BIRCH], "admin")],
        classes: [enrolled(ROOM_12, BIRCH, [BIRCH], "teacher")],
      },
    },
    switcher: [
      `Birch Lane School · Admin → school/${BIRCH}`,
      `Room 12 Math · Teacher → school/${BIRCH}/classes/${ROOM_12}/today`,
    ],
    rail: [`school → school/${BIRCH}`],
  },
  "a district admin": {
    world: {
      orgs: [
        {
          id: DISTRICT,
          kind: "district",
          name: "Lake District",
          path: [DISTRICT],
        },
        birch([DISTRICT, BIRCH]),
        {
          id: CEDAR,
          kind: "school",
          name: "Cedar Elementary",
          path: [DISTRICT, CEDAR],
        },
      ],
      classes: birchClasses,
      actor: {
        accountId: "amp|district",
        roles: [role(DISTRICT, [DISTRICT], "admin")],
        classes: [],
      },
    },
    switcher: [
      `Lake District · Admin → school/${DISTRICT}`,
      `Birch Lane School · Admin, Lake District → school/${BIRCH}`,
      `Cedar Elementary · Admin, Lake District → school/${CEDAR}`,
    ],
    rail: [`school → school/${DISTRICT}`],
  },
  "a solo teacher (their own one-class school)": {
    world: {
      orgs: [
        {
          id: SOLO,
          kind: "school",
          name: "Ms. Reyes's class",
          path: [SOLO],
          solo: true,
        },
      ],
      classes: [{ id: ROOM_3, orgId: SOLO, name: "Room 3" }],
      actor: {
        accountId: "amp|solo",
        roles: [role(SOLO, [SOLO], "admin")],
        classes: [enrolled(ROOM_3, SOLO, [SOLO], "teacher")],
      },
    },
    switcher: [`Room 3 · Teacher → school/${SOLO}/classes/${ROOM_3}/today`],
    // They administer it: the school's other screens stay a row away.
    rail: [
      `class → school/${SOLO}/classes/${ROOM_3}/today`,
      `school → school/${SOLO}/classes`,
    ],
  },
  "a visitor to the shared demo": {
    world: {
      orgs: [
        {
          id: DEMO,
          kind: "school",
          name: "Demo School",
          path: [DEMO],
          sharedDemo: true,
        },
      ],
      classes: [
        { id: ROOM_5, orgId: DEMO, name: "Room 5" },
        { id: ROOM_6, orgId: DEMO, name: "Room 6" },
      ],
      actor: {
        accountId: "amp|visitor",
        roles: [role(DEMO, [DEMO], "teacher")],
        classes: [enrolled(ROOM_5, DEMO, [DEMO], "teacher")],
      },
    },
    switcher: [`Room 5 · Teacher → school/${DEMO}/classes/${ROOM_5}/today`],
    rail: [`class → school/${DEMO}/classes/${ROOM_5}/today`],
  },
};

/** What a school address's screen reads first, for this person. */
function resourcesAt(world: World, path: string): SpaceResources {
  const [, orgId, , classId] = path.split("/");
  const org = orgOf(world, orgId!);
  return {
    org: orgResourceOf(world, org.id),
    classes: classesAt(world, org.id),
    ...(classId
      ? {
          year: {
            past: false,
            orgId: org.id,
            path: org.path,
            can: schoolActions.filter((action) =>
              can(world.actor, action, {
                kind: "class",
                classId,
                orgId: org.id,
                path: org.path,
              }),
            ),
          },
        }
      : {}),
  };
}

/** Where a school address opens for this person: the guards' own rules
 * (app/school-guards.ts) for the addresses that send someone on, else
 * itself. */
function opensAt(world: World, path: string): string {
  const [, orgId, leaf, ...rest] = path.split("/");
  const org = orgResourceOf(world, orgId!);
  const classes = classesAt(world, orgId!);
  if (leaf === undefined) return schoolLanding(org, classes).slice(1);
  if (leaf === "calendar" && !rest.length)
    return schoolCalendar(org, classes).slice(1);
  return path;
}

for (const [who, person] of Object.entries(people))
  test(`every control leads where it says, never back: ${who}`, async () => {
    const { world } = person;
    const me = staffMe(world);
    const session = { kind: "adult" as const, me, learnerId: null };
    const places = await readPlaces(repositoryOf(world), world.actor);
    const entries = placeGroups(me, places).flatMap((group) =>
      group.id === "teaching" ? group.entries : [],
    );
    assert.deepEqual(
      entries.map((entry) => `${entry.name} · ${entry.detail} → ${entry.path}`),
      person.switcher,
      "the switcher",
    );
    // No two places land on the same screen.
    const landed = entries.map((entry) => opensAt(world, entry.path));
    assert.equal(new Set(landed).size, landed.length, "two places, one screen");
    const first = resolveSpace(
      { pathname: `/${entries[0]!.path}` },
      session,
      resourcesAt(world, entries[0]!.path),
    );
    assert.deepEqual(
      first.destinations.map((row) => `${row.id} → ${row.path}`),
      person.rail,
      "the drawer's rows",
    );
    // Every screen the switcher, a row or a tab leads to, and everything
    // offered there.
    const seen = new Set<string>();
    const queue = entries.map((entry) => entry.path);
    while (queue.length) {
      const path = queue.shift()!;
      if (seen.has(path)) continue;
      seen.add(path);
      assert.equal(opensAt(world, path), path, `${path} sends them on`);
      const space = resolveSpace(
        { pathname: `/${path}` },
        session,
        resourcesAt(world, path),
      );
      assert.equal("status" in space && space.status, "ready", path);
      const rows = space.destinations.map((row) => row.path);
      assert.equal(
        new Set(rows.map((row) => opensAt(world, row))).size,
        rows.length,
        `two rows, one screen, on ${path}`,
      );
      queue.push(...rows, ...space.tabs.map((tab) => tab.path));
    }
  });
