import { useSyncExternalStore, type ComponentType } from "react";
import type { SpaceDescriptor } from "../spaces/resolve";

/*
 * The bar's menu of places over a school or a class (PlaceMenu.tsx), kept out
 * of the app's entry: only a school's addresses draw it. Their guards, which
 * every one of them waits for (app/school-guards.ts), carry it and put it
 * here, so the bar's first paint already has it.
 */

type PlaceMenu = ComponentType<{ space: SpaceDescriptor }>;
let loaded: PlaceMenu | null = null;
const listeners = new Set<() => void>();

export function setPlaceMenu(menu: PlaceMenu) {
  loaded = menu;
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
/** The menu, once a school's code is here; null before. */
export const usePlaceMenu = () =>
  useSyncExternalStore(
    subscribe,
    () => loaded,
    () => null,
  );
