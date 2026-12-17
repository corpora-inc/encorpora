import { useRouter, useRouterState } from "@tanstack/react-router";
import { useCallback } from "react";
import { closeSheet, sheetOf, showSheet } from "./sheet-state";

/*
 * A sheet opened over a screen without an address of its own (docs/design/
 * ia.md; the IA v2 spec, "Two overlay mechanisms"): adding a child, an
 * invitation, the year's dates, the devices, one child's settings.
 *
 * The screen's address names the screen; which sheet is open over it lives
 * in the history entry's state (`state.sheet`). Opening pushes the same
 * address with that state: a history entry with no URL change, so the
 * browser's Back (and Android's) closes the sheet, as ✕ and Escape do. A
 * reload keeps it, because history state survives a reload. A shared link
 * carries no state, so it opens the screen behind. A legacy address opens one
 * on its one hop: `redirect({ href, state: sheetState(name), replace: true })`.
 *
 * One sheet at a time: opening another replaces the open one's entry, never a
 * stack of sheets for Back to walk through.
 */

export { SHEET_KEY, closesBack, sheetOf, sheetState } from "./sheet-state";

/** Opening and closing any named sheet over the current screen (a screen
 * that hosts a sheet per row, `child:<learner>`). */
export function useSheetNav() {
  const router = useRouter();
  const show = useCallback((name: string) => showSheet(router, name), [router]);
  const close = useCallback(
    (name: string) => closeSheet(router, name),
    [router],
  );
  return { show, close };
}

/**
 * One named sheet over the current screen: whether it is open, and the way
 * to open and close it. `onOpenChange` fits `ui/Sheet` directly.
 */
export function useSheet(name: string) {
  const nav = useSheetNav();
  // Going on to another address (an overlay route, as "See plans" at a
  // checkpoint opens "Choose your plan"), the sheet stays while the screen
  // under it still shows, and goes as the next one shows: one change, the
  // page never un-dimmed between them (app/router.tsx's one change per
  // navigation).
  const open = useRouterState({
    select: (state) =>
      sheetOf(state.location.state) === name ||
      (state.status === "pending" &&
        !!state.resolvedLocation &&
        state.resolvedLocation.pathname !== state.location.pathname &&
        sheetOf(state.resolvedLocation.state) === name),
  });
  const show = useCallback(() => nav.show(name), [nav, name]);
  const close = useCallback(() => nav.close(name), [nav, name]);
  const onOpenChange = useCallback(
    (next: boolean) => (next ? show() : close()),
    [show, close],
  );
  return { open, show, close, onOpenChange };
}

/** Which sheet is open over this screen, for a screen that hosts several
 * keyed sheets (`child:<learner>`). */
export function useOpenSheet(): string | null {
  return useRouterState({ select: (state) => sheetOf(state.location.state) });
}
