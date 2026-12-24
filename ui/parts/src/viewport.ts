/** What of the page can be seen, and what a keyboard covers. Call `watchViewport()` once, before the first screen is drawn. It keeps on the root element:
 *
 *    --ui-view        the height that can be seen, in px (the visual viewport's)
 *    --ui-view-top    where that begins, in px from the top of the layout (an iPhone pans the page when its keyboard opens)
 *    --ui-keyboard    what a keyboard covers at the bottom of the layout, in px: `bottom: var(--ui-keyboard, 0px)` stands a fixed part on the keyboard
 *    data-ui-keys     there while a keyboard is up; "low" when it leaves less than 560 px to see, and a screen gives up what it can spare
 *    data-ui-low      there while the layout is lower than 24rem and no keyboard made it so: most often a window enlarged to 400%, where nothing is held
 *
 *  The whole height is measured on a part fixed to the top and the bottom of the glass, which follows a phone's moving bars exactly as the layout does.
 *  `innerHeight` and `clientHeight` do not: in Chrome on Android they disagree with what is seen while the bars move and when the keyboard opens, and a
 *  part stood on them comes loose from the bottom edge or goes under the keys. Each change is measured again shortly after, because a phone tells of its
 *  bars and its keyboard in several steps. The page is left as the browser makes it (no `interactive-widget`): a keyboard shortens what is seen, not the
 *  layout, on an iPhone always and on Android by default, so there is one way to stand on it and the layout's own height keeps meaning the screen's. */
export function watchViewport(): () => void {
  if (typeof window === "undefined") return () => {}; // drawn on a server: there is nothing to watch
  const view = window.visualViewport, page = document.documentElement;
  const glass = document.body.appendChild(Object.assign(document.createElement("div"), { className: "ui-glass" }));
  glass.style.cssText = "position:fixed;top:0;bottom:0;left:0;width:0;visibility:hidden;pointer-events:none";
  const measure = () => {
    const whole = glass.getBoundingClientRect().bottom, zoomed = !view || view.scale > 1.01; // enlarged with two fingers, the glass shows a part of the page: nothing is fitted to it
    const keys = zoomed ? 0 : Math.max(0, Math.round(whole - view.height - view.offsetTop));
    page.style.setProperty("--ui-keyboard", `${keys}px`);
    if (zoomed) {
      page.style.removeProperty("--ui-view");
      page.style.removeProperty("--ui-view-top");
    } else {
      page.style.setProperty("--ui-view", `${Math.round(view.height * 100) / 100}px`);
      page.style.setProperty("--ui-view-top", `${Math.round(view.offsetTop * 100) / 100}px`);
    }
    // Where a keyboard shortens the layout itself (an app's web view that resizes, a page that asks for it), nothing is covered: a low layout on a
    // touch screen with the focus in a field is a keyboard all the same, and not a window enlarged to 400%.
    // A keyboard is up while far less can be seen than the layout is high. Not `keys`: with the page drawn up under the keyboard (an iPhone lets a
    // finger do that) less of the layout is covered at the bottom, and the keyboard is up all the same.
    const up = !zoomed && whole - view.height > 120;
    const low = matchMedia("(max-height: 24rem)").matches, field = document.activeElement?.matches("textarea, input, select, [contenteditable]") ?? false;
    const shortened = !up && low && field && navigator.maxTouchPoints > 0;
    if (up || shortened) page.dataset["uiKeys"] = view && view.height < 560 ? "low" : "";
    else delete page.dataset["uiKeys"];
    page.toggleAttribute("data-ui-low", low && !up && !shortened);
  };
  let later: ReturnType<typeof setTimeout>[] = [];
  const changed = () => {
    measure();
    later.forEach(clearTimeout);
    later = [60, 250, 1000].map((ms) => setTimeout(measure, ms));
  };
  view?.addEventListener("resize", changed);
  view?.addEventListener("scroll", changed);
  window.addEventListener("resize", changed);
  window.addEventListener("orientationchange", changed);
  document.addEventListener("focusin", changed);
  document.addEventListener("focusout", changed);
  changed();
  return () => {
    view?.removeEventListener("resize", changed);
    view?.removeEventListener("scroll", changed);
    window.removeEventListener("resize", changed);
    window.removeEventListener("orientationchange", changed);
    document.removeEventListener("focusin", changed);
    document.removeEventListener("focusout", changed);
    later.forEach(clearTimeout);
    glass.remove();
    for (const name of ["--ui-view", "--ui-view-top", "--ui-keyboard"]) page.style.removeProperty(name);
    delete page.dataset["uiKeys"];
    page.removeAttribute("data-ui-low");
  };
}
