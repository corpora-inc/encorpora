/**
 * The house's parts in AMP: the interface every Corpora product shares
 * (ui/README.md at the repository's root). `src/house-ui` is a copy of
 * `ui/parts/src`, written by `npm run vendor` there and held to it by the
 * parts' own test; AMP's images build from `amp/` alone.
 *
 * A part is styled by its marks (`data-ui`), and takes AMP's look from the
 * theme `amp`, which follows AMP's own tokens (ui/tokens.css), so the dark
 * theme and the looks carry through. A screen imports a part from here, never
 * from the copy, so the styles and the theme come with it.
 */
import "../../house-ui/styles/tokens.css";
import "../../house-ui/styles/dialog.css";
import "../../house-ui/themes/amp.css";
import "./house.css";
import { watchViewport } from "../../house-ui/viewport.ts";

if (typeof document !== "undefined") {
  // The theme hangs on the root: a dialog opens in the page's body or in a
  // screen of its own, and the root is over both.
  document.documentElement.setAttribute("data-ui-theme", "amp");
  // What can be seen, kept on the root for the parts' styles: a dialog
  // stands in what a keyboard leaves, and scrolls whole in a low window.
  // (Not where nothing is laid out: a unit test's page has no `matchMedia`.)
  if (typeof window.matchMedia === "function") watchViewport();
}

export { Dialog } from "../../house-ui/Dialog.tsx";
