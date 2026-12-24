// Generated from ui/parts/src/layers.ts by `npm run vendor` in ui/parts. Do not edit.
/** What is open over the page and holds the focus, in the order it opened: a modal sheet, a dialog. Only the one on top answers a key pressed with
 *  the focus nowhere, so a dialog opened from a sheet is closed by Escape and the sheet under it is not, and Tab is not taken from the dialog. */
const open: symbol[] = [];

/** One opening. `top()`: nothing has opened over it since. `leave()` when it closes: it is still over the rest until the key or touch that
 *  closed it has been heard by everything, because the focus goes back a moment after it has gone, and the layer under it would take that
 *  same Escape, pressed with the focus nowhere, for its own. */
export function layer(): { top(): boolean; leave(): void } {
  const mine = Symbol("layer");
  open.push(mine);
  return {
    top: () => open[open.length - 1] === mine,
    leave: () => {
      setTimeout(() => {
        const at = open.indexOf(mine);
        if (at >= 0) open.splice(at, 1);
      }, 0);
    },
  };
}
