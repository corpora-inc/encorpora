import assert from "node:assert/strict";
import test from "node:test";
import type { SignedInMe } from "../src/account/contracts.js";
import type { FamilyProjection } from "../src/family/projection-contracts.js";
import {
  canOn,
  ownClassOf,
  resolveSpace,
} from "../src/web/features/spaces/resolve.js";
import { shellFrame } from "../src/web/features/navigation/shell-frame.js";
import { spaceOfPath } from "../src/web/features/spaces/space.js";
import { placeGroups } from "../src/web/features/spaces/places.js";
import {
  childrenElsewhere,
  landingFamily,
} from "../src/web/features/family/redirects.js";
import { sharedAccessOf } from "../src/web/features/family/access.js";
import { repeatsIn } from "./menu-repeats.js";
import { settingsFamilyOf } from "../src/web/features/family/settings-family.js";
import type { FamilyPlaces } from "../src/family/projection-contracts.js";

/*
 * The Family space at its own address (docs/architecture/spaces.md, P2):
 * `/family/<family>/…` resolves from the family projection that address
 * names, shows only that family's own children, and never another family,
 * a class's other students or a tutoring group's children.
 */

const ID = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = ID(1);
const A_CLASS = ID(2);
const B = ID(3);
const B_CLASS = ID(4);
const HOSTED = ID(5);

const caps = (
  over: Partial<FamilyProjection["children"][number]["capabilities"]> = {},
) => ({
  readProgress: true,
  readWorkbooks: true,
  createWorkbook: true,
  recordWorkbook: true,
  practiceHere: true,
  continuePurchase: true,
  purchase: true,
  rename: true,
  changeBirthYear: true,
  changePracticeSettings: true,
  allowAiHelp: false,
  manageConsent: true,
  delete: true,
  readGrades: true,
  editGrades: true,
  manageDevices: true,
  ...over,
});
const kid = (
  id: string,
  name: string,
  over: Partial<FamilyProjection["children"][number]> = {},
): FamilyProjection["children"][number] => ({
  id,
  name,
  birthYear: 2016,
  gradeLevel: 4,
  access: {
    grants: [],
    hasAccess: true,
    canPractice: true,
    learningAllowed: true,
    freeAllowance: {
      problems: { total: 100, used: 0, remaining: 100 },
      workbooks: { total: 0, earned: 0, made: 0, available: 0, nextAt: null },
    },
  } as FamilyProjection["children"][number]["access"],
  week: { minutes: 0, problems: 0, lastPracticed: null },
  nextUp: { kind: "adaptive-practice", learnerId: id, task: null },
  capabilities: caps(),
  classes: [],
  paths: {
    progress: "",
    workbooks: null,
    practiceHere: null,
    continue: `/pay/${id}`,
  },
  ...over,
});
const projection = (
  family: string,
  role: "holder" | "second-parent",
  children: FamilyProjection["children"],
  over: Partial<FamilyProjection> = {},
): FamilyProjection => ({
  familyId: family,
  displayName: family === A ? "Pell family" : "Lund family",
  role,
  teachingPlace: null,
  capabilities: {
    readFamily: true,
    addChildren: role === "holder",
    manageConsent: role === "holder",
    manageBilling: role === "holder",
    inviteSecondParent: role === "holder",
    manageSecondParent: role === "holder",
    readTeaching: true,
    askInsights: false,
  },
  children,
  holderName: null,
  today: {
    date: "2026-11-14",
    tasks: [],
    week: {
      from: "2026-11-09",
      minutes: 0,
      problems: 0,
      skills: 0,
      objectives: 0,
      working: 0,
      students: children.length,
    },
  },
  ...over,
});
const me = (over: Partial<SignedInMe> = {}) =>
  ({
    signedIn: true,
    account: { id: "amp|holder", email: null, emailVerified: true },
    consent: { status: "active", method: null },
    learners: [],
    family: { learners: [] },
    next: "practice",
    ...over,
  }) as unknown as SignedInMe;
// Holder of A (Pip, Wren; and a tutored child Zed in A's class), second
// parent of B (Kai).
const power = me({
  learners: [
    { id: "pip", name: "Pip" },
    { id: "wren", name: "Wren" },
  ] as SignedInMe["learners"],
  familyClass: {
    orgId: A,
    classId: A_CLASS,
    className: "Pell class",
    notice: false,
  },
  secondParentOf: [
    {
      orgId: B,
      classId: B_CLASS,
      className: "Lund class",
      learners: [{ id: "kai", name: "Kai" }] as SignedInMe["learners"],
    },
  ],
});
const adult = (account: SignedInMe) =>
  ({ kind: "adult", me: account, learnerId: null }) as const;
const familyA = projection(
  A,
  "holder",
  [kid("pip", "Pip"), kid("wren", "Wren")],
  {
    teachingPlace: {
      classId: A_CLASS,
      displayName: "Pell class",
      scope: "whole-class",
      path: `/api/v1/families/${A}/teaching`,
    },
  },
);

test("the settings family is a parent's own, never a teaching-only family; /account stays neutral", () => {
  const place = (
    familyId: string,
    role: FamilyPlaces["families"][number]["role"],
  ) => ({
    familyId,
    role,
    displayName: "Fixture family",
    classId: null,
    orgId: null,
    teachingPlace: null,
    capabilities: { readFamily: true, readTeaching: false },
  });
  const families: FamilyPlaces = {
    families: [place(B, "second-parent"), place(A, "holder")],
    next: null,
  };
  assert.equal(settingsFamilyOf(families)?.familyId, A);
  // `/account` and its overlays are the neutral account hub for anyone,
  // family parents too (IA v2 §4): never the family's chrome.
  for (const path of [
    "/account",
    "/account/billing",
    "/account/privacy",
    "/account/security",
    "/account/delete-account",
  ]) {
    const space = resolveSpace(
      { pathname: path, space: "account" },
      adult(power),
      { families, family: familyA },
    );
    assert.equal(space.space, "account", path);
    assert.deepEqual(space.tabs, [], path);
  }
  assert.equal(
    settingsFamilyOf({ families: [place(B, "second-parent")], next: null })
      ?.familyId,
    B,
  );
  assert.equal(
    settingsFamilyOf({ families: [place(B, "co-teacher")], next: null }),
    null,
  );
});

test("paying for a learner highlights no Settings tab: it is a step, not a setting", () => {
  const families: FamilyPlaces = {
    families: [
      {
        familyId: A,
        role: "holder",
        displayName: "Fixture family",
        classId: null,
        orgId: null,
        teachingPlace: null,
        capabilities: { readFamily: true, readTeaching: false },
      },
    ],
    next: null,
  };
  for (const path of [
    "/pay/child-1",
    "/pay/child-1/card",
    "/pay/child-1/esa/plan",
  ]) {
    const space = resolveSpace(
      { pathname: path, space: "account" },
      adult(power),
      {
        families,
        family: familyA,
      },
    );
    assert.equal(space.space, "account", path);
    assert.notEqual(space.active, "settings", path);
    assert.deepEqual(space.tabs, [], path);
  }
});

test("a family's address is its own frame, Today at its root and a child's page under it", () => {
  assert.equal(spaceOfPath(`/family/${A}`), "family");
  assert.equal(spaceOfPath(`/family/${A}/kids/pip`), "family");
  assert.equal(spaceOfPath("/family/learners"), "account");
  assert.deepEqual(shellFrame(`/family/${A}`), {
    kind: "family",
    family: A,
    active: "today",
    leaf: "",
  });
  assert.equal(
    (shellFrame(`/family/${A}/kids/pip`) as { active: string }).active,
    "today",
  );
  assert.equal(
    (shellFrame(`/family/${A}/reports/grades`) as { active: string }).active,
    "today",
  );
  // The family's games (what is on, the limits, who played) are settings,
  // from Today's games or from Settings: never marked Today.
  assert.equal(
    (shellFrame(`/family/${A}/rewards`) as { active: string }).active,
    "settings",
  );
  assert.equal(shellFrame("/family")?.kind, "plain");
});

test("holder: the family's own children only, its tabs, its name, its children as rows", () => {
  const space = resolveSpace(
    { pathname: `/family/${A}`, space: "family" },
    adult(power),
    {
      family: familyA,
    },
  );
  assert.equal(space.space, "family");
  if (space.space !== "family") return;
  assert.equal(space.status, "ready");
  assert.equal(space.relation, "holder");
  assert.equal(space.label, "Pell family");
  assert.equal(space.place, "home");
  assert.deepEqual(
    space.learners.map((child) => child.id),
    ["pip", "wren"],
  );
  assert.deepEqual(
    space.tabs.map((tab) => tab.id),
    ["today", "settings"],
  );
  assert.deepEqual(
    space.tabs.filter((tab) => tab.phone).map((tab) => tab.id),
    ["today", "settings"],
  );
  assert.deepEqual(
    space.tabs.map((tab) => tab.label),
    ["Today", "Settings"],
  );
  assert.deepEqual(
    space.destinations.map((entry) => [entry.label, entry.path]),
    [
      ["Today", `family/${A}`],
      ["Pip", `family/${A}/kids/pip`],
      ["Wren", `family/${A}/kids/wren`],
    ],
  );
  assert.equal(space.class?.id, A_CLASS);
  // No "Practice" in the bar: the adult's own practice is My practice.
  assert.deepEqual(space.actions, []);
});

test("the bar's question mark: a family that may ask, with a child to ask about; Insights has the whole window", () => {
  const at = (
    leaf: string,
    askInsights: boolean,
    children = familyA.children,
  ) =>
    resolveSpace(
      { pathname: `/family/${A}${leaf}`, space: "family" },
      adult(power),
      {
        family: {
          ...familyA,
          children,
          capabilities: { ...familyA.capabilities, askInsights },
        },
      },
    );
  assert.deepEqual(at("", true).actions, ["ask"]);
  assert.deepEqual(at("/settings", true).actions, ["ask"]);
  assert.deepEqual(at("", false).actions, []);
  assert.deepEqual(at("", true, []).actions, []);
  assert.equal(at("", true).bar, "tabs");
  // Still this family's screen, without the app's bar.
  assert.equal(at("/ask", true).bar, null);
  assert.equal(at("/ask", true).space, "family");
});

test("two destinations: the family's records are reached from Today", () => {
  const family = projection(A, "holder", [kid("pip", "Pip")]);
  for (const [leaf, active] of [
    ["", "today"],
    ["time", "today"],
    ["reports", "today"],
    ["reports/grades", "today"],
    ["settings", "settings"],
    ["settings/privacy", "settings"],
  ]) {
    const space = resolveSpace(
      { pathname: `/family/${A}${leaf ? `/${leaf}` : ""}`, space: "family" },
      adult(power),
      { family },
    );
    assert.equal(space.active, active, leaf);
    assert.deepEqual(
      space.tabs.map((tab) => tab.path),
      [`family/${A}`, `family/${A}/settings`],
    );
  }
});

test("a child's page marks that child, and only one of the family's own", () => {
  const space = resolveSpace(
    { pathname: `/family/${A}/kids/wren`, space: "family" },
    adult(power),
    { family: familyA },
  );
  if (space.space !== "family") throw new Error(space.space);
  assert.equal(space.learner?.id, "wren");
  assert.equal(
    space.destinations.find((entry) => entry.current)?.label,
    "Wren",
  );
  const stranger = resolveSpace(
    { pathname: `/family/${A}/kids/zed`, space: "family" },
    adult(power),
    { family: familyA },
  );
  if (stranger.space !== "family") throw new Error(stranger.space);
  assert.equal(stranger.learner, null);
});

test("Q-209: a child's Pathways and Inventory are their own addresses, with their record's tabs", () => {
  for (const screen of ["pathways", "inventory"] as const) {
    const pathname = `/family/${A}/kids/wren/${screen}`;
    assert.equal(spaceOfPath(pathname), "family");
    const space = resolveSpace({ pathname, space: "family" }, adult(power), {
      family: familyA,
    });
    if (space.space !== "family") throw new Error(space.space);
    assert.equal(space.status, "ready");
    assert.equal(space.learner?.id, "wren");
    assert.equal(space.label, "Wren");
    assert.equal(space.active, screen);
    assert.deepEqual(
      space.tabs.map((tab) => [
        tab.id,
        tab.path,
        "search" in tab ? tab.search : undefined,
      ]),
      [
        ["overview", `family/${A}/kids/wren`, undefined],
        ["pathways", `family/${A}/kids/wren/pathways`, undefined],
        ["inventory", `family/${A}/kids/wren/inventory`, undefined],
      ],
    );
    // A child's practice is their own session (their page, Today): no
    // adult's /practice from here.
    assert.deepEqual(space.actions, []);
    // Across to another child keeps the screen; up to the family is Today.
    const across = space.destinations.filter((entry) =>
      entry.id.startsWith("child:"),
    );
    assert.ok(across.length > 1);
    for (const entry of across)
      assert.equal(
        entry.path,
        `family/${A}/kids/${entry.id.slice("child:".length)}/${screen}`,
      );
    assert.equal(
      space.destinations.find((entry) => entry.id === "today")?.path,
      `family/${A}`,
    );
  }
  // From a child's page, across is to the other's page.
  const page = resolveSpace(
    { pathname: `/family/${A}/kids/wren`, space: "family" },
    adult(power),
    { family: familyA },
  );
  if (page.space !== "family") throw new Error(page.space);
  for (const entry of page.destinations.filter((entry) =>
    entry.id.startsWith("child:"),
  ))
    assert.equal(
      entry.path,
      `family/${A}/kids/${entry.id.slice("child:".length)}`,
    );
  // A child who isn't this family's: unavailable, never another child.
  const stranger = resolveSpace(
    { pathname: `/family/${A}/kids/zed/pathways`, space: "family" },
    adult(power),
    { family: familyA },
  );
  if (stranger.space !== "family") throw new Error(stranger.space);
  assert.equal(stranger.status, "unavailable");
  assert.equal(stranger.learner, null);
  assert.deepEqual(stranger.tabs, []);
  assert.deepEqual(stranger.destinations, []);
});

test("a child's page has their own bar: their name, Overview marked, the family over it", () => {
  const page = resolveSpace(
    { pathname: `/family/${A}/kids/wren`, space: "family" },
    adult(power),
    { family: familyA },
  );
  if (page.space !== "family") throw new Error(page.space);
  // The same bar as their Pathways and Inventory: the row never changes
  // under a parent going between the three.
  assert.equal(page.label, "Wren");
  assert.equal(page.active, "overview");
  assert.deepEqual(
    page.tabs.map((tab) => tab.path),
    [
      `family/${A}/kids/wren`,
      `family/${A}/kids/wren/pathways`,
      `family/${A}/kids/wren/inventory`,
    ],
  );
  // The name leads up to the family (navigation/PlaceMenu.tsx).
  assert.deepEqual(page.above, [
    { id: A, name: "Pell family", kind: "family", path: `family/${A}` },
  ]);
  for (const screen of ["pathways", "inventory"]) {
    const record = resolveSpace(
      { pathname: `/family/${A}/kids/wren/${screen}`, space: "family" },
      adult(power),
      { family: familyA },
    );
    assert.deepEqual(record.above, page.above);
  }
  // A sheet over their page (a workbook's day) is their Overview's.
  const sheet = resolveSpace(
    {
      pathname: `/family/${A}/kids/wren/workbooks/2026-12-01`,
      space: "family",
    },
    adult(power),
    { family: familyA },
  );
  assert.equal(sheet.label, "Wren");
  assert.equal(sheet.active, "overview");
  // Today and Settings name the family, with nothing over it.
  const today = resolveSpace(
    { pathname: `/family/${A}`, space: "family" },
    adult(power),
    { family: familyA },
  );
  assert.deepEqual(today.above, []);
  // A reader who may not read a child's progress: the other two screens
  // are shut to them, so the page keeps the family's bar.
  const shut = resolveSpace(
    { pathname: `/family/${A}/kids/wren`, space: "family" },
    adult(power),
    {
      family: projection(A, "second-parent", [
        kid("wren", "Wren", { capabilities: caps({ readProgress: false }) }),
      ]),
    },
  );
  assert.equal(shut.tabs[0]?.path, `family/${A}`);
  assert.equal(shut.active, "today");
  assert.deepEqual(shut.above, []);
  // A child who isn't this family's: the family's bar, nobody named.
  const stranger = resolveSpace(
    { pathname: `/family/${A}/kids/zed`, space: "family" },
    adult(power),
    { family: familyA },
  );
  assert.equal(stranger.tabs[0]?.path, `family/${A}`);
  assert.deepEqual(stranger.above, []);
});

test("each child's rights are a learner target of their own", () => {
  const space = resolveSpace(
    { pathname: `/family/${B}`, space: "family" },
    adult(power),
    {
      family: projection(B, "second-parent", [
        kid("kai", "Kai", {
          capabilities: caps({
            rename: false,
            purchase: false,
            continuePurchase: false,
            manageConsent: false,
            delete: false,
          }),
        }),
      ]),
    },
  );
  assert.ok(canOn(space, { kind: "learner", id: "kai" }, "practiceHere"));
  assert.ok(!canOn(space, { kind: "learner", id: "kai" }, "rename"));
  assert.ok(!canOn(space, { kind: "learner", id: "kai" }, "purchase"));
  assert.ok(!canOn(space, { kind: "learner", id: "pip" }, "practiceHere"));
  const holder = resolveSpace(
    { pathname: `/family/${A}`, space: "family" },
    adult(power),
    {
      family: familyA,
    },
  );
  assert.ok(canOn(holder, { kind: "learner", id: "pip" }, "rename"));
  assert.ok(canOn(holder, { kind: "org", id: A }, "inviteSecondParent"));
});

test("second parent of B: B's children, B's name, never A's children or A's class", () => {
  const space = resolveSpace(
    { pathname: `/family/${B}`, space: "family" },
    adult(power),
    {
      family: projection(B, "second-parent", [
        kid("kai", "Kai", {
          classes: [
            {
              id: B_CLASS,
              name: "Lund class",
              orgId: B,
              personId: ID(81),
              hostedByFamily: true,
              canOpen: true,
            },
          ],

          capabilities: caps({
            readWorkbooks: false,
            continuePurchase: false,
            purchase: false,
            rename: false,
            delete: false,
            manageConsent: false,
          }),
        }),
      ]),
    },
  );
  if (space.space !== "family") throw new Error(space.space);
  assert.equal(space.relation, "second-parent");
  assert.equal(space.place, `family:${B}`);
  assert.equal(space.label, "Lund family");
  assert.deepEqual(
    space.learners.map((child) => child.id),
    ["kai"],
  );
  assert.equal(space.class?.id, B_CLASS);
  // Workbook creation is not a family navigation destination.
  assert.ok(!space.tabs.some((tab) => tab.id === "workbooks"));
});

test("a late, refused or other family's projection never describes this family", () => {
  const loading = resolveSpace(
    { pathname: `/family/${B}`, space: "family" },
    adult(power),
    {
      family: familyA,
    },
  );
  if (loading.space !== "family") throw new Error(loading.space);
  assert.equal(loading.status, "loading");
  assert.deepEqual(loading.learners, []);
  assert.deepEqual(loading.tabs, []);
  const refused = resolveSpace(
    { pathname: `/family/${B}`, space: "family" },
    adult(power),
    {
      family: null,
    },
  );
  if (refused.space !== "family") throw new Error(refused.space);
  assert.equal(refused.status, "unavailable");
  assert.deepEqual(refused.destinations, []);
  assert.equal(refused.place, null);
});

test("a hosted-only parent: their children, no class, no devices", () => {
  const hosted = me({
    learners: [{ id: "ivy", name: "Ivy" }] as SignedInMe["learners"],
  });
  const space = resolveSpace(
    { pathname: `/family/${HOSTED}`, space: "family" },
    adult(hosted),
    {
      family: projection(HOSTED, "holder", [
        kid("ivy", "Ivy", {
          capabilities: caps({
            manageDevices: false,
            readGrades: false,
            editGrades: false,
          }),
        }),
      ]),
    },
  );
  if (space.space !== "family") throw new Error(space.space);
  assert.equal(space.status, "ready");
  assert.equal(space.class, null);
  assert.deepEqual(
    space.learners.map((child) => child.id),
    ["ivy"],
  );
});

test("a tutoring group is a teaching place of its own, never the family", () => {
  const space = resolveSpace(
    { pathname: `/family/${A}/group`, space: "family" },
    adult(power),
    {
      family: familyA,
    },
  );
  assert.equal(space.space, "classroom");
  assert.equal(space.place, `group:${A}`);
  assert.match(space.label ?? "", /^Tutoring group/);
  const none = resolveSpace(
    { pathname: `/family/${B}/group`, space: "family" },
    adult(power),
    {
      family: projection(B, "second-parent", []),
    },
  );
  if (none.space !== "classroom") throw new Error(none.space);
  assert.equal(none.status, "unavailable");
});

test("a student's session on a parent's device never resolves a family", () => {
  const space = resolveSpace(
    { pathname: `/family/${A}`, space: "family" },
    {
      kind: "student",
      me: me({
        account: {
          id: "school:p",
          email: null,
          emailVerified: false,
          kind: "student",
        } as SignedInMe["account"],
        learners: [{ id: "pip", name: "Pip" }] as SignedInMe["learners"],
      }),
    },
    { family: familyA },
  );
  assert.equal(space.space, "student");
});

test("the switcher names each family as the family, with a tutoring group under Teaching", () => {
  const groups = placeGroups(power, null, {
    families: [
      {
        familyId: A,
        displayName: "Pell family",
        classId: null,
        orgId: null,
        role: "holder",
        teachingPlace: familyA.teachingPlace,
        capabilities: { readFamily: true, readTeaching: true },
      },
      {
        familyId: B,
        displayName: "Lund family",
        classId: null,
        orgId: null,
        role: "second-parent",
        teachingPlace: null,
        capabilities: { readFamily: true, readTeaching: false },
      },
    ],
    next: null,
  });
  const family = groups.find((group) => group.id === "family")!;
  assert.deepEqual(
    family.entries.map((entry) => [entry.id, entry.name, entry.path]),
    [
      ["home", "Pell family", `family/${A}`],
      [`family:${B}`, "Lund family", `family/${B}`],
    ],
  );
  const teaching = groups.find((group) => group.id === "teaching")!;
  assert.deepEqual(
    teaching.entries.map((entry) => [entry.id, entry.name, entry.path]),
    // Its class's classroom, under the org that holds that class.
    [[`group:${A}`, "Tutoring group", `school/${A}/classes/${A_CLASS}/today`]],
  );
  // Never a class's name for a family.
  assert.ok(!family.entries.some((entry) => /class/i.test(entry.name)));
});

test("/family opens the holder's own family, else the one they belong to, else a chooser", () => {
  const place = (
    familyId: string,
    role: "holder" | "second-parent" | "co-teacher",
  ) => ({
    familyId,
    displayName: "",
    classId: null,
    orgId: null,
    role,
    teachingPlace: null,
    capabilities: { readFamily: role !== "co-teacher", readTeaching: false },
  });
  assert.equal(
    landingFamily({
      families: [place(B, "second-parent"), place(A, "holder")],
      next: null,
    }),
    A,
  );
  assert.equal(
    landingFamily({ families: [place(B, "second-parent")], next: null }),
    B,
  );
  assert.equal(
    landingFamily({
      families: [place(B, "second-parent"), place(HOSTED, "second-parent")],
      next: null,
    }),
    null,
  );
  assert.equal(
    landingFamily({ families: [place(B, "co-teacher")], next: null }),
    null,
  );
  assert.equal(landingFamily(null), null);
});

test("a family's id need not be its class's org: the class comes from the projection", () => {
  const ORG = ID(77);
  const legacy = me({
    learners: [{ id: "pip", name: "Pip" }] as SignedInMe["learners"],
    familyClass: {
      orgId: ORG,
      classId: A_CLASS,
      className: "Pell class",
      notice: false,
    },
  });
  const data = projection(A, "holder", [
    kid("pip", "Pip", {
      classes: [
        {
          id: A_CLASS,
          name: "Pell class",
          orgId: ORG,
          personId: ID(80),
          hostedByFamily: true,
          canOpen: true,
        },
      ],
    }),
  ]);
  assert.deepEqual(ownClassOf(legacy, A, data), {
    id: A_CLASS,
    name: "Pell class",
    org: ORG,
  });
  // A holder before any child: their own family class.
  assert.deepEqual(ownClassOf(legacy, A, projection(A, "holder", [])), {
    id: A_CLASS,
    name: "Pell class",
    org: ORG,
  });
  // Never another family's class by an id that happens to match.
  assert.equal(ownClassOf(legacy, B, projection(B, "second-parent", [])), null);
  const space = resolveSpace(
    { pathname: `/family/${A}`, space: "family" },
    adult(legacy),
    { family: data },
  );
  if (space.space !== "family") throw new Error(space.space);
  assert.equal(space.class?.id, A_CLASS);
});

test("one access line only when every child's access ends the same printed day, none soon", () => {
  const ending = (id: string, endsAt: string) =>
    kid(id, id, {
      access: {
        ...kid(id, id).access,
        hasAccess: true,
        grants: [
          {
            channel: "stripe",
            status: "active",
            startsAt: "2026-01-01T00:00:00Z",
            endsAt,
          },
        ],
      },
    });
  const now = Date.parse("2026-11-14T12:00:00Z");
  // The same day where it's read: grouped and printed on one basis.
  const local = (iso: string) =>
    new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date(iso));
  const a = "2027-01-15T02:00:00Z";
  const b = "2027-01-15T22:00:00Z";
  const shared = sharedAccessOf([ending("p", a), ending("w", b)], now);
  if (local(a) === local(b)) assert.equal(shared, local(a));
  else assert.equal(shared, null);
  // Ending soon for either child: each row says its own.
  assert.equal(
    sharedAccessOf(
      [
        ending("p", "2026-11-20T12:00:00Z"),
        ending("w", "2026-11-20T12:00:00Z"),
      ],
      now,
    ),
    null,
  );
  // A child on free problems: each row says its own.
  assert.equal(
    sharedAccessOf(
      [
        ending("p", a),
        kid("w", "w", {
          access: { ...kid("w", "w").access, hasAccess: false },
        }),
      ],
      now,
    ),
    null,
  );
});

test("Family Time reads every owned child: the class's, and each one practicing elsewhere", () => {
  const local = kid("local", "Local", {
    classes: [
      {
        id: A_CLASS,
        name: "Pell class",
        orgId: A,
        personId: ID(90),
        hostedByFamily: true,
        canOpen: true,
      },
    ],
  });
  const hosted = kid("hosted", "Hosted", {
    classes: [
      {
        id: B_CLASS,
        name: "Tutor's class",
        orgId: B,
        personId: ID(91),
        hostedByFamily: false,
        canOpen: false,
      },
    ],
  });
  assert.deepEqual(
    childrenElsewhere([local, hosted], A_CLASS).map((child) => child.id),
    ["hosted"],
  );
  // Without a class of its own, every child is elsewhere.
  assert.deepEqual(
    childrenElsewhere([local, hosted], null).map((child) => child.id),
    ["local", "hosted"],
  );
});

test("D-8: a child's workbooks stay in the family's frame, under Today", () => {
  for (const pathname of [
    "/learners/pip/workbooks",
    "/learners/pip/workbooks/2026-11-09",
  ]) {
    const space = resolveSpace(
      { pathname, space: spaceOfPath(pathname) },
      adult(power),
    );
    if (space.space !== "family") throw new Error(space.space);
    assert.equal(space.learner?.id, "pip");
    assert.equal(space.active, "today");
    // The family's own tabs, never the child's record (Overview, Pathways…).
    assert.deepEqual(
      space.tabs.map((tab) => tab.path),
      [`family/${A}`, `family/${A}/settings`],
    );
    assert.equal(space.label, "Your family");
  }
  // A child's own record keeps its tabs.
  const record = resolveSpace(
    { pathname: "/overview", space: "learner", search: { learner: "pip" } },
    adult(power),
  );
  if (record.space !== "family") throw new Error(record.space);
  assert.equal(record.tabs[0]?.path, `family/${A}/kids/pip`);
});

test("Q-3: a family's drawer and tabs never offer one feature twice", () => {
  for (const leaf of [
    "",
    "/map",
    "/workbooks",
    "/time",
    "/reports",
    "/people",
    "/settings",
    "/kids/pip",
    "/kids/pip/pathways",
    "/kids/wren/inventory",
  ]) {
    const space = resolveSpace(
      { pathname: `/family/${A}${leaf}`, space: "family" },
      adult(power),
      { family: familyA },
    );
    assert.equal(space.space, "family", leaf);
    assert.equal(space.space === "family" && space.status, "ready", leaf);
    assert.deepEqual(repeatsIn(space), [], `/family/${A}${leaf}`);
  }
});
