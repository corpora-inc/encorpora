// Generated from ui/parts/src/viewport.ts by `npm run vendor` in ui/parts. Do not edit.
/** What of the page can be seen, and what a keyboard covers. Call `watchViewport()` once, before the first screen is drawn. It keeps on the root element:
 *
 *    --ui-view        the height that can be seen, in px (the visual viewport's), while a keyboard is up or the page is drawn up. Else it is not there, and
 *                     `var(--ui-view, 100dvh)` is the browser's own word: it moves with the browser's bars, and what the visual viewport says of them can be
 *                     old. Safari on an iPad, its bar shrunk by a scroll and back, said 1202 px were seen of a layout of 1244 for minutes, at rest
 *    --ui-view-top    where that begins, in px from the top of the layout (an iPhone pans the page when its keyboard opens)
 *    --ui-keyboard    what a keyboard covers at the bottom of the layout, in px: `bottom: var(--ui-keyboard, 0px)` stands a fixed part on the keyboard.
 *                     It can be 0 with a keyboard up: Safari on an iPad draws the layout up over the keys instead (seen on an iPad Pro, iPadOS 27.2)
 *    data-ui-keys     there while a keyboard is up; "low" when it leaves less than 560 px to see, and a screen gives up what it can spare
 *    --ui-scrollbar   the width a scrollbar takes from what it scrolls, in px: 0 where it is drawn over it (a phone, a tablet)
 *    data-ui-low      there while the layout is lower than 24rem and no keyboard made it so: most often a window enlarged to 400%, where nothing is held
 *
 *    data-ui-side     there while a phone is held on its side with no keyboard up: as low as such a window, and no enlarged one. The screen holds as it
 *                     does upright, and what stands at its foot gives up what it can. A Galaxy S26 on its side leaves 747 by 241; let go there, the
 *                     field of a long talk was 13,000 px down the page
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
  const rail = glass.appendChild(Object.assign(document.createElement("div"), { className: "ui-rail" })); // a scrollbar of the page's own look: what styles the bars styles this
  rail.style.cssText = "width:60px;height:60px;overflow-y:scroll;scrollbar-gutter:stable"; // as the regions ask: a browser that hides its bars still keeps their room
  const tall = new Map<number, number>(); // the highest the layout has been at each width: turned and turned back, a screen keeps what it knew
  // What has the focus takes words. A box to tick, a slider or a field that is only read brings up no keyboard.
  const typing = () => {
    const at = document.activeElement;
    if (at instanceof HTMLInputElement) return !at.readOnly && !["checkbox", "radio", "range", "button", "submit", "reset", "file", "color", "image"].includes(at.type);
    return at instanceof HTMLTextAreaElement ? !at.readOnly : at instanceof HTMLElement && at.isContentEditable;
  };
  let old = 0; // what the browser said was not seen while nothing was typed: its own bars, told late
  const measure = () => {
    page.style.setProperty("--ui-scrollbar", `${rail.offsetWidth - rail.clientWidth}px`);
    if (!view) {
      // A browser that does not tell what is seen: nothing is known of a keyboard, and a low window is a low window.
      page.style.setProperty("--ui-keyboard", "0px");
      page.toggleAttribute("data-ui-low", matchMedia("(max-height: 24rem)").matches);
      return;
    }
    if (view.scale > 1.01) return; // enlarged with two fingers: what was fitted stays as it was, and the browser moves the enlarged page under the fingers
    // The layout's height is the HEIGHT of the fixed part. Its lower edge will not do: Safari on an iPad counts a part's box from the top of what is
    // seen, and draws the page up over the keys (offsetTop) where Chrome leaves it and covers it. So what the keys cover of the layout's lower end
    // may be nothing while a keyboard is up, and a keyboard is up when far less is seen than the layout is high.
    const whole = glass.getBoundingClientRect().height, keys = Math.max(0, Math.round(whole - view.height - view.offsetTop)), up = whole - view.height > 120;
    if (!up && !typing()) old = keys;
    // The page can be drawn up with nothing covered and no keyboard: Safari on an iPad does it by 20 px for a field that takes the focus as the screen
    // opens, and left it drawn up by 383 for 8 s after a keyboard had gone. What is seen begins lower then, and the screen goes with it.
    const drawn = view.offsetTop > 4;
    const held = up || drawn || (typing() && keys - old > 8);
    // `held`: what is seen is not the layout.
    // A phone's browser tells of its own bars before it lays the page out for them: for a moment less is seen than the layout is high, by a bar's
    // height, and nothing is typed in. That is no keyboard: a part stood on it would hop up and back at every change of the finger's direction. With
    // the focus in a field a small part covered is a keyboard's (the strip an iPad shows over the page when real keys are joined to it).
    page.style.setProperty("--ui-keyboard", `${held ? keys : 0}px`);
    if (held) {
      page.style.setProperty("--ui-view", `${Math.round(view.height * 100) / 100}px`);
      page.style.setProperty("--ui-view-top", `${Math.round(view.offsetTop * 100) / 100}px`);
    } else for (const name of ["--ui-view", "--ui-view-top"]) page.style.removeProperty(name);
    // Where a keyboard shortens the layout itself (an app's web view that resizes, a page that asks for it), nothing is covered and all of it is seen:
    // a layout that has just lost more than 120 px at the same width, on a touch screen with the focus in a field, is a keyboard all the same, and
    // not a window enlarged to 400%. A low screen that was never higher (a phone on its side with keys of its own) is not.
    const wide = page.clientWidth, high = page.clientHeight, most = Math.max(tall.get(wide) ?? 0, high);
    tall.set(wide, most);
    const low = matchMedia("(max-height: 24rem)").matches, field = typing();
    const shortened = !up && low && field && navigator.maxTouchPoints > 0 && most - high > 120;
    if (up || shortened) page.dataset["uiKeys"] = view.height < 560 ? "low" : "";
    else delete page.dataset["uiKeys"];
    // A finger is what it is used with, and it is wider than any window at 400%: a phone on its side.
    const side = low && !up && !shortened && wide > 520 && wide > high && matchMedia("(pointer: coarse)").matches;
    page.toggleAttribute("data-ui-side", side);
    page.toggleAttribute("data-ui-low", low && !up && !shortened && !side);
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
    for (const name of ["--ui-view", "--ui-view-top", "--ui-keyboard", "--ui-scrollbar"]) page.style.removeProperty(name);
    delete page.dataset["uiKeys"];
    page.removeAttribute("data-ui-low");
    page.removeAttribute("data-ui-side");
  };
}
