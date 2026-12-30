// Generated from ui/parts/src/AppShell.tsx by `npm run vendor` in ui/parts. Do not edit.
import { type ReactNode, useLayoutEffect, useRef } from "react";

/** This screen fills the glass, and only its `[data-ui~="fit-scroll"]` scrolls (styles/shell.css). For a product whose shell is its own: it puts the
 *  marks on its own elements and calls this in each screen that fits. `AppShell` does both. */
export function useFit(): void {
  useLayoutEffect(() => {
    fitted += 1;
    document.documentElement.dataset["uiFit"] = "";
    window.scrollTo(0, 0);
    return () => {
      // One screen that fits may give way to another: the mark goes with the last.
      fitted -= 1;
      if (fitted === 0) delete document.documentElement.dataset["uiFit"];
    };
  }, []);
}
let fitted = 0;

/** A screen that fills the glass: what is above keeps its height, one region scrolls, and what is said or pressed stands under it on the bottom edge,
 *  or on the keyboard. The document itself never scrolls, so the bottom part cannot come loose from the edge. Needs `watchViewport()` called once.
 *  - `top`: the bar above. `foot`: the bottom bar (a composer, the screen's main buttons).
 *  - `beside`: what stands over or beside the work (a `Sheet`): it is a child of the shell, so a modal one makes the rest inert.
 *  - The region that scrolls takes the focus, so the keyboard can scroll it; `label` is what a screen reader calls it.
 *  - The shell says how high its bottom bar is (`--ui-bar-high`, on the root), so a message can stand above it (Toast). A `foot` that is
 *    nothing (`undefined`, `null`, `false`) is no bar. */
export function AppShell({ top, foot, beside, children, label, className, classes = {} }: {
  top?: ReactNode; foot?: ReactNode; beside?: ReactNode; children: ReactNode; /** What a screen reader calls the region that scrolls. */ label: string; className?: string | undefined;
  /** The product's own class for a part. */ classes?: { main?: string | undefined; column?: string | undefined; scroll?: string | undefined; foot?: string | undefined } | undefined }) {
  useFit();
  const bar = useRef<HTMLDivElement>(null), has = foot !== undefined && foot !== null && foot !== false;
  // biome-ignore lint/correctness/useExhaustiveDependencies: measured again when the bar comes or goes
  useLayoutEffect(() => {
    const all = document.documentElement, low = bar.current;
    if (!low) return;
    const say = () => all.style.setProperty("--ui-bar-high", `${low.offsetHeight}px`);
    say();
    const grown = new ResizeObserver(say);
    grown.observe(low, { box: "border-box" });
    return () => {
      grown.disconnect();
      all.style.removeProperty("--ui-bar-high");
    };
  }, [has]);
  return (
    <div data-ui="shell" className={className}>
      {top}
      <main data-ui="fit" className={classes.main}>
        <div data-ui="fit-col" className={classes.column}>
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a region that scrolls must take the focus, or the keyboard cannot scroll it */}
          {/* biome-ignore lint/a11y/useSemanticElements: a named group, not a form's fieldset */}
          <div data-ui="fit-scroll" className={classes.scroll} tabIndex={0} role="group" aria-label={label}>{children}</div>
          {has && <div ref={bar} data-ui="bar" className={classes.foot}>{foot}</div>}
        </div>
      </main>
      {beside}
    </div>
  );
}
