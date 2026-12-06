import { MAP_ARRIVAL_KEY } from "../../library/contract";
import { onOwnMap, skillSheet } from "./map-sheet";
import { sheetState } from "./sheet-state";

/*
 * A lesson page's "See it on the map" (web/library-entry.ts): the page hands
 * this tab the skill (`sessionStorage`, MAP_ARRIVAL_KEY) and goes to the map,
 * where one hop in place opens that skill as the entry's sheet before the
 * map's first frame (app/legacy-aliases.ts). Loaded only when a hand-off is
 * waiting.
 */

/** The press, then the map loading: moments. An older hand-off is not this
 * visit's. */
const ARRIVAL_MS = 120_000;
const SKILL_ID = /^[\w.:-]{1,100}$/;

/**
 * The history state the map opens with, the hand-off's skill as its sheet;
 * undefined when there is none to open (another address, an old or
 * malformed hand-off). The hand-off is read once, whatever it held.
 */
export function arrivalState(
  pathname: string,
  storage: Pick<Storage, "getItem" | "removeItem"> = sessionStorage,
  now = Date.now(),
): Record<string, unknown> | undefined {
  let raw: string | null;
  try {
    raw = storage.getItem(MAP_ARRIVAL_KEY);
    if (raw === null) return undefined;
    storage.removeItem(MAP_ARRIVAL_KEY);
  } catch (error) {
    console.warn("AMP: the map's skill from a lesson page wasn't read", error);
    return undefined;
  }
  if (!onOwnMap(pathname)) return undefined;
  let arrival: { skill?: unknown; at?: unknown };
  try {
    arrival = (JSON.parse(raw) ?? {}) as typeof arrival;
  } catch (error) {
    console.warn("AMP: a lesson page's hand-off to the map didn't read", error);
    return undefined;
  }
  const { skill, at } = arrival;
  if (
    typeof skill !== "string" ||
    !SKILL_ID.test(skill) ||
    typeof at !== "number" ||
    now - at > ARRIVAL_MS ||
    at > now + 1000
  )
    return undefined;
  return sheetState(skillSheet(skill));
}
