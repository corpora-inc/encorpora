/**
 * One scrim, however many modal layers are open. A dialog over a sheet, a
 * glossary card over a hint, the drawer's confirmation over the drawer: the
 * page is dimmed exactly once, never darker for each layer on it.
 *
 * Every modal layer's backdrop registers here while it is shown: a Radix
 * overlay through `scrimRef`, a native `<dialog>` (its `::backdrop`) through
 * `holdScrim` as it opens. Only the most recent one dims (`ui/scrim.css`);
 * the ones beneath it turn clear in the same commit, before a frame is
 * painted, and dim again the moment the layer above them closes. A layer
 * opened over another finds the page already dimmed, so its scrim does not
 * fade in a second time. The scrims stay in place, clear or not, so a press
 * outside the top layer still lands on its own scrim.
 *
 * The color is painted only by `ui/scrim.css`, part of the app's stylesheet
 * (through theme.css, so no layer's chunk waits on a sheet of its own); a
 * layer chooses only its blur and strength (`--scrim-blur`,
 * `--scrim-strength`). `ui/__tests__/scrim.test` fails on a backdrop painted
 * anywhere else or a layer that does not register, and
 * `scripts/verify-overlay-layers-ui.ts` measures the page's darkness under a
 * dialog over a sheet against a sheet alone.
 */
const held: Element[] = [];

function settle() {
  held.forEach((element, index) =>
    element.toggleAttribute("data-scrim-covered", index < held.length - 1),
  );
}

/** This backdrop is shown, over every one already held. Returns its
 * release. */
export function holdScrim(element: Element): () => void {
  // The page is already dimmed: this one takes over without a fade.
  element.toggleAttribute("data-scrim-over", held.length > 0);
  if (!element.hasAttribute("data-scrim"))
    element.setAttribute("data-scrim", "");
  const at = held.indexOf(element);
  if (at >= 0) held.splice(at, 1);
  held.push(element);
  settle();
  return () => {
    const index = held.indexOf(element);
    if (index >= 0) held.splice(index, 1);
    element.removeAttribute("data-scrim-covered");
    settle();
  };
}

/** The ref for a layer's backdrop element (a Radix `Dialog.Overlay`): held
 * while it is mounted. */
export function scrimRef(element: Element | null) {
  if (element) return holdScrim(element);
}

/** The backdrops held now, the dimming one last (for tests). */
export const heldScrims = (): readonly Element[] => held;
