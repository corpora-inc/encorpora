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

/** A school's class: a teacher's day-to-day on a phone. A past year keeps
 * its grades and time. */
export function classroomTabs(
  org: string,
  classId: string,
  { past = false, can }: { past?: boolean; can?: readonly string[] } = {},
): TabItem[] {
  const at = (leaf: string) => `school/${org}/classes/${classId}/${leaf}`;
  const items = [
    tab("today", "Today", at("today"), true),
    tab("map", "Map", at("map"), true),
    tab("gradebook", "Grades", at("gradebook"), true),
    tab("roster", "Students", at("roster"), true),
    tab("time", "Time", at("time")),
    tab("workbooks", "Workbooks", at("workbooks")),
    tab("settings", "Settings", at("settings")),
  ];
  return (
    past
      ? items.filter((item) => item.id === "gradebook" || item.id === "time")
      : items
  ).filter(allowed(can));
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

/** A school, network or district: exactly what its API says this person may
 * read. Where the school doesn't open on its overview for them (`lone`,
 * schools/opening.ts), it has none of the overview's weight; a one-class
 * school's (`solo`) year is its class's Settings, so it has no Calendar. */
export function schoolTabs(
  org: Pick<OrgResource, "id" | "kind" | "can" | "solo">,
  { lone = false }: { lone?: boolean } = {},
): TabItem[] {
  const can = new Set<string>(org.can ?? []);
  const at = (leaf: string) =>
    leaf === "overview" ? `school/${org.id}` : `school/${org.id}/${leaf}`;
  const district = org.kind === "district" || org.kind === "network";
  return (
    [
      ["overview", "Overview", "overview.read", true, !lone],
      ["schools", "Schools", "overview.read", false, district && !lone],
      ["classes", "Classes", "classes.read", true, true],
      // A one-class school keeps its staff for whoever may read them: the
      // co-teacher to invite, the aide to add.
      ["staff", "Staff", "staff.read", true, true],
      ["license", "License", "license.read", true, true],
      ["calendar", "Calendar", "calendar.read", false, !org.solo],
      ["privacy", "Privacy", "privacy.read", false, true],
      ["activity", "Activity", "activity.read", false, !lone],
      ["settings", "Settings", "settings.read", false, true],
      ["integrations", "Integrations", "integrations.read", false, true],
    ] as const
  )
    .filter(([, , permission, , shown]) => shown && can.has(permission))
    .map(([id, label, , phone]) => tab(id, label, at(id), phone));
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
