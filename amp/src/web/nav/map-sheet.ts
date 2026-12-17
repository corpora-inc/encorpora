import { MAP_ARRIVAL_KEY } from "../../library/contract";
import { sheetOf, sheetState } from "./sheet-state";

/*
 * Your own map (`/pathways`) and the skill open over it.
 *
 * One address, one page: `/pathways` is the map, and `/pathways/<skill>` is
 * the skill's lesson page, a document of the open library that never runs
 * the app (scripts/build-library.tsx). A skill opened over the map is a
 * sheet in the map's history entry (nav/sheet.ts): opening it pushes the
 * same address, so Back and ✕ close it, Forward reopens it and a reload
 * keeps it; a new tab or a shared `/pathways` opens the map alone. What
 * opens over that skill (a lesson) is the layer store's, as on any screen.
 */

/** Your own map's address. */
export const OWN_MAP = "/pathways";

const PREFIX = "skill:";
/** The sheet that names a skill open over your own map. */
export const skillSheet = (id: string) => `${PREFIX}${id}`;

/** The skill a history entry's state has open over the map, if any. */
export function sheetSkill(state: unknown): string | undefined {
  const sheet = sheetOf(state);
  return sheet?.startsWith(PREFIX) && sheet.length > PREFIX.length
    ? sheet.slice(PREFIX.length)
    : undefined;
}

/** Whether `pathname` is your own map. */
export const onOwnMap = (pathname: string) =>
  (pathname.replace(/\/+$/, "") || "/") === OWN_MAP;

/** The map with `skill` open over it, as a navigation (a close with no
 * entry behind it, an older address's one hop). */
export const skillOnMap = (skill: string) => ({
  href: OWN_MAP,
  state: sheetState(skillSheet(skill)),
});

/** Whether a lesson page handed this tab a skill to open on the map ("See
 * it on the map", web/library-entry.ts): the map's one hop in place reads
 * it (app/legacy-aliases.ts, nav/map-arrival.ts). */
export function mapArrivalPending() {
  try {
    return sessionStorage.getItem(MAP_ARRIVAL_KEY) !== null;
  } catch (error) {
    console.warn("AMP: the map's hand-off wasn't read", error);
    return false;
  }
}
