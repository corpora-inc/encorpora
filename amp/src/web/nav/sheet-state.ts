import type { useRouter } from "@tanstack/react-router";

/*
 * A sheet in a history entry's state (nav/sheet.ts has the whole rule and
 * its hooks): what opening and closing one does, without React, for the
 * code every screen loads first (your own map's skill, nav/map-sheet.ts).
 */

/** Where a history entry names its sheet. */
export const SHEET_KEY = "sheet";
/** Set on an entry an open pushed: closing it goes Back to the screen. */
const PUSHED_KEY = "sheetPushed";

type State = Record<string, unknown>;

/** The sheet a history entry's state names, or null. */
export function sheetOf(state: unknown): string | null {
  const value =
    state && typeof state === "object" ? (state as State)[SHEET_KEY] : null;
  return typeof value === "string" && value ? value : null;
}

/** The history state a legacy hop writes to open a sheet on arrival. */
export function sheetState(name: string): State {
  return { [SHEET_KEY]: name };
}

/** The state with the sheet put down (and an open's own mark gone). */
function without(state: unknown): State {
  const {
    [SHEET_KEY]: _sheet,
    [PUSHED_KEY]: _pushed,
    ...rest
  } = state && typeof state === "object" ? (state as State) : {};
  return rest;
}

/** Whether closing goes Back: this entry was pushed by an open over the same
 * screen, so the entry before it is that screen without the sheet. */
export function closesBack(state: unknown) {
  return (
    !!state &&
    typeof state === "object" &&
    (state as State)[PUSHED_KEY] === true &&
    sheetOf(state) !== null
  );
}

type Router = ReturnType<typeof useRouter>;

/** Opens `name` over the current screen: the same address pushed with it,
 * or, over another open sheet, that sheet's entry taken (Back still closes
 * to the screen, never to the sheet before). */
export function showSheet(router: Router, name: string) {
  const here = router.history.location;
  const current = sheetOf(here.state);
  if (current === name) return;
  const replace = current !== null;
  void router.navigate({
    href: here.href,
    replace,
    resetScroll: false,
    state: {
      ...without(here.state),
      [SHEET_KEY]: name,
      [PUSHED_KEY]: replace ? closesBack(here.state) : true,
    } as never,
  });
}

/** Closes `name`: Back where an open pushed it; else (opened on arrival: a
 * legacy hop, a restored tab with no entry behind) put down in place, never
 * a new entry. */
export function closeSheet(router: Router, name: string) {
  const here = router.history.location;
  if (sheetOf(here.state) !== name) return;
  if (closesBack(here.state)) router.history.back();
  else
    void router.navigate({
      href: here.href,
      replace: true,
      resetScroll: false,
      state: without(here.state) as never,
    });
}
