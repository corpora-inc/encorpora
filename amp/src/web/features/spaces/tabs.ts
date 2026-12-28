import { practicePath } from "./identity";
import type { OrgResource } from "../../../schools/contracts";
import type { SchoolOpening } from "../../../schools/opening";
import { setupPath } from "../school/paths";
import type { TabItem } from "../../ui/Tabs";

/**
 * Each space's tabs, one URL each (docs/architecture/spaces.md, "Shell").
 * A phone shows the ones marked `phone` and puts the rest under More; a wider
 * screen shows every tab inline, in the same order. Paths have no leading
 * slash.
 */
/** What each class tab's screen asks the server (its route's action): a tab
 * shows only where the class's own `can` allows it. */
const CLASS_READS: Record<string, string> = {
  today: "students.read",
  map: "students.read",
  gradebook: "grades.read",
  "report-cards": "grades.read",
  time: "students.read",
  workbooks: "workbooks.read",
  roster: "students.read",
  settings: "settings.read",
};
const allowed = (can: readonly string[] | undefined) => (item: TabItem) =>
  !can || can.includes(CLASS_READS[item.id] ?? "classes.read");

const tab = (
  id: string,
  label: string,
  path: string,
  phone = false,
): TabItem => ({ id, label, path, ...(phone ? { phone: true } : {}) });

/** One tab over several views, those this person may open: it leads to the
 * first, holds the rest as its row of views, and is gone with none. */
const group = (
  id: string,
  label: string,
  views: readonly TabItem[],
): TabItem[] =>
  views.length
    ? [
        {
          ...tab(id, label, views[0]!.path, true),
          ...(views.length > 1 ? { views } : {}),
        },
      ]
    : [];

/** A class this size or smaller, in a family, has no Grades tab: each
 * child's grade is a line on the Map, and report cards are their own tab. */
export const SMALL_CLASS = 6;

/** A family's class: its children's day-to-day on a phone, the rest under
 * More. A past year keeps its records: report cards and time. */
export function familyTabs(
  org: string,
  classId: string,
  {
    past = false,
    learners = 0,
    can,
  }: { past?: boolean; learners?: number; can?: readonly string[] } = {},
): TabItem[] {
  const at = (leaf: string) => `school/${org}/classes/${classId}/${leaf}`;
  const items = [
    tab("today", "Today", at("today"), true),
    tab("map", "Map", at("map"), true),
    tab("workbooks", "Workbooks", at("workbooks"), true),
    tab("time", "Time", at("time"), true),
    tab("report-cards", "Report cards", at("report-cards")),
    // A tutor's larger group keeps the gradebook it uses.
    ...(learners > SMALL_CLASS
      ? [tab("gradebook", "Grades", at("gradebook"))]
      : []),
    tab("roster", "People", at("roster")),
    tab("settings", "Settings", at("settings")),
  ];
  return (
    past
      ? items.filter((item) =>
          ["report-cards", "gradebook", "time"].includes(item.id),
        )
      : items
  ).filter(allowed(can));
}

/** A family has two destinations at every size: Today, its home (each
 * child's card, then the family's week), and Settings. A child's progress,
 * workbooks, time and reports are their page, opened from their card. */
export function familyPlaceTabs(family: string): TabItem[] {
  const at = (leaf: string) =>
    leaf ? `family/${family}/${leaf}` : `family/${family}`;
  return [
    tab("today", "Today", at(""), true),
    tab("settings", "Settings", at("settings"), true),
  ];
}

/** A school's class: Today, its students, its settings. Every view of the
 * same students (where they are, their grades, their time, their paper, how
 * they sign in) is under Students, one row of views, never tabs of their
 * own. A past year keeps its grades and time. */
export function classroomTabs(
  org: string,
  classId: string,
  { past = false, can }: { past?: boolean; can?: readonly string[] } = {},
): TabItem[] {
  const at = (leaf: string) => `school/${org}/classes/${classId}/${leaf}`;
  const students = [
    tab("map", "Levels", at("map")),
    tab("gradebook", "Grades", at("gradebook")),
    tab("time", "Time", at("time")),
    tab("workbooks", "Workbooks", at("workbooks")),
    tab("roster", "Roster", at("roster")),
  ]
    .filter((item) => !past || item.id === "gradebook" || item.id === "time")
    .filter(allowed(can));
  const own = past
    ? []
    : [
        tab("today", "Today", at("today"), true),
        tab("settings", "Settings", at("settings"), true),
      ].filter(allowed(can));
  return [
    ...own.filter((item) => item.id === "today"),
    ...group("students", "Students", students),
    ...own.filter((item) => item.id === "settings"),
  ];
}

/** A class's Today, its home. */
export const classToday = (org: string, classId: string) =>
  `school/${org}/classes/${classId}/today`;

/** Where a school's entry leads (schools/opening.ts): its setup until it is
 * finished, then its overview, its one class's Today or their classes,
 * never an address that sends them on. Not knowing, its own address
 * decides. */
export const openedAt = ({
  id,
  setupPending,
  opens,
  only,
}: {
  id: string;
  setupPending?: boolean;
  opens?: SchoolOpening;
  only?: { id: string };
}): string =>
  setupPending
    ? setupPath(id)
    : opens === "class" && only
      ? classToday(id, only.id)
      : opens === "classes"
        ? `school/${id}/classes`
        : `school/${id}`;

/** A school, network or district: how it is doing, its classes, its staff
 * and its settings, with exactly the views its API says this person may
 * read. What is set once a year or read when asked for (the license, the
 * calendar, privacy, integrations) is a view of Settings. Where the
 * school doesn't open on its overview for them (`lone`, schools/opening.ts),
 * it has none of the overview's weight; a one-class school's (`solo`) year is
 * its class's Settings, so it has no Calendar. */
export function schoolTabs(
  org: Pick<OrgResource, "id" | "kind" | "can" | "solo">,
  { lone = false }: { lone?: boolean } = {},
): TabItem[] {
  const can = new Set<string>(org.can ?? []);
  const at = (leaf: string) =>
    leaf === "overview" ? `school/${org.id}` : `school/${org.id}/${leaf}`;
  const district = org.kind === "district" || org.kind === "network";
  type View = readonly [
    id: string,
    label: string,
    permission: string,
    shown?: boolean,
  ];
  const views = (rows: readonly View[]) =>
    rows
      .filter(([, , permission, shown = true]) => shown && can.has(permission))
      .map(([id, label]) => tab(id, label, at(id), true));
  return [
    // How it is doing: the answer, then the term's practice and where
    // students stand, each a view of the same school.
    ...group(
      "overview",
      "Overview",
      views([
        ["overview", "Summary", "overview.read", !lone],
        ["practice", "Practice", "overview.read", !lone],
        ["standing", "Levels", "overview.read", !lone],
      ]),
    ),
    ...views([["schools", "Schools", "overview.read", district && !lone]]),
    ...group(
      "classes",
      "Classes",
      can.has("classes.read")
        ? views([
            ["classes", "All classes", "classes.read"],
            ["students", "Students", "students.read", org.kind !== "family"],
            [
              "import",
              "Import students",
              "roster.import",
              org.kind === "school",
            ],
          ])
        : [],
    ),
    // A one-class school keeps its staff for whoever may read them: the
    // co-teacher to invite, the aide to add.
    ...group(
      "staff",
      "Staff",
      views([
        ["staff", "All staff", "staff.read"],
        ["sign-in-help", "Sign-in help", "staff.read"],
        // Who did what: a view of the people here, not a setting.
        ["activity", "Activity", "activity.read", !lone],
      ]),
    ),
    ...group(
      "settings",
      "Settings",
      views([
        ["settings", "General", "settings.read"],
        ["license", "License", "license.read"],
        ["calendar", "Calendar", "calendar.read", !org.solo],
        ["privacy", "Privacy", "privacy.read"],
        ["integrations", "Integrations", "integrations.read"],
      ]),
    ),
  ];
}

/** A family's child's record, at the child's own addresses: their page
 * (the Overview), their map and their inventory. */
export function childTabs(family: string, learner: string): TabItem[] {
  const at = `family/${family}/kids/${encodeURIComponent(learner)}`;
  return [
    tab("overview", "Overview", at),
    tab("pathways", "Pathways", `${at}/pathways`),
    tab("inventory", "Inventory", `${at}/inventory`),
  ];
}

/** A student's own record: their level, the map of what they know, and the
 * inventory of their work. Self is implicit: no learner in the address. */
export function learnerTabs(): TabItem[] {
  return [
    tab("overview", "Overview", "overview"),
    tab("pathways", "Pathways", "pathways"),
    tab("inventory", "Inventory", "inventory"),
  ];
}

/** An adult's own practice: practice, where they are, and their workbooks on
 * a phone; their map and inventory under More. Practice at a level (with its
 * saved profiles) is the drawer's one entry, never a tab as well. Their own
 * learning tabs name nobody (self is implicit, and while they practice as a
 * profile, self is that profile: its own levels, and no workbooks). */
export function meTabs(
  ownLearner: string | null,
  profile: string | null = null,
  /** The profile is Practice at a level's: its level is chosen again on
   * `/me/level`, never in a saved profile's editor. */
  levelMode = false,
): TabItem[] {
  if (profile)
    // Practicing as the profile (the account's current learner): its
    // practice names it; its map and inventory are self's (identity.ts).
    return [
      tab("practice", "Practice", practicePath(profile).slice(1), true),
      levelMode
        ? tab("levels", "Level", "me/level", true)
        : tab("levels", "Levels", `me/profiles/${profile}`, true),
      tab("pathways", "Pathways", "pathways", true),
      tab("inventory", "Inventory", "inventory"),
    ];
  return [
    ...(ownLearner
      ? [
          tab("practice", "Practice", practicePath(ownLearner).slice(1), true),
          tab("levels", "Levels", "me", true),
          tab(
            "workbooks",
            "Workbooks",
            `learners/${ownLearner}/workbooks`,
            true,
          ),
        ]
      : []),
    tab("pathways", "Pathways", "pathways"),
    tab("inventory", "Inventory", "inventory"),
  ];
}
