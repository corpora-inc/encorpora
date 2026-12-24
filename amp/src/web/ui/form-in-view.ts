/**
 * A form under an on-screen keyboard (ui/Form.tsx loads this when a field of
 * a form first takes the focus).
 *
 * A browser brings the field being typed in above its keyboard, and only
 * that: the form's button stays under the keys, though both would fit in
 * what the keys leave (a phone held sideways, a tablet). And where the page
 * has nothing to scroll, Safari still lets it be drawn up and down over the
 * keys, so the field itself can be drawn out of sight.
 *
 * So while a keyboard is up and a field of a form has the focus:
 * - the field and the form's submit button are both brought into what is
 *   seen, where both fit; where they do not, the field alone, as the browser
 *   does;
 * - on a page with nothing of its own to scroll, they come back there after
 *   the page is drawn away. A page or a region that scrolls is left where a
 *   person puts it: they scrolled to read something.
 *
 * Nothing is done with no keyboard up, or while the page is pinched larger.
 */

/** A keyboard is at least this high (the house's own measure, ui/check). */
const KEYS = 120;
/** Room kept over a field for its label, and under a button. */
const ABOVE = 32;
const BELOW = 12;
/** How long the page must be still before it is put back, ms. */
const STILL = 150;

const typed = (el: Element | null): el is HTMLElement =>
  el instanceof HTMLTextAreaElement ||
  (el instanceof HTMLInputElement &&
    !/^(?:button|checkbox|color|file|hidden|image|radio|range|reset|submit)$/.test(
      el.type,
    ) &&
    el.inputMode !== "none");

const shown = (el: HTMLElement) => el.getClientRects().length > 0;

/** The form's submit button, inside it or tied to it by `form`. */
function submitOf(form: HTMLFormElement): HTMLElement | undefined {
  const tied = [
    ...form.querySelectorAll<HTMLElement>("button, input[type=submit]"),
    ...(form.id
      ? document.querySelectorAll<HTMLElement>(
          `[form="${CSS.escape(form.id)}"]`,
        )
      : []),
  ];
  return tied.find(
    (el) =>
      shown(el) &&
      (el instanceof HTMLInputElement
        ? el.type === "submit"
        : (el.getAttribute("type") ?? "submit") === "submit"),
  );
}

/** The layout's height with no keyboard, by its width: a keyboard that
 * shortens the layout itself (an app's web view) is known by the layout
 * having been higher at this width. */
const rest = new Map<number, number>();
function keysUp(): boolean {
  const view = window.visualViewport;
  const root = document.documentElement;
  const high = Math.max(rest.get(root.clientWidth) ?? 0, root.clientHeight);
  rest.set(root.clientWidth, high);
  if (view && view.scale > 1.01) return false;
  return high - (view?.height ?? root.clientHeight) > KEYS;
}

/** Whether the field stays where it is unless the whole page is drawn: no
 * region round it scrolls, and neither does the page. */
function held(field: HTMLElement): boolean {
  for (
    let el = field.parentElement;
    el && el !== document.documentElement;
    el = el.parentElement
  ) {
    const style = getComputedStyle(el);
    if (
      /auto|scroll/.test(style.overflowY) &&
      el.scrollHeight > el.clientHeight + 1
    )
      return false;
    if (style.position === "fixed" || style.position === "sticky") return true;
  }
  const page = document.scrollingElement ?? document.documentElement;
  return page.scrollHeight <= page.clientHeight + 1;
}

function bring(el: HTMLElement, above: number, below: number) {
  const kept = el.style.scrollMargin;
  el.style.scrollMargin = `${above}px 0 ${below}px`;
  el.scrollIntoView({
    block: "nearest",
    inline: "nearest",
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
  });
  el.style.scrollMargin = kept;
}

/** Puts the focused field of a form, and its button where both fit, into
 * what the keyboard leaves. `drawn`: the page was moved, not the keyboard. */
export function place(drawn = false): void {
  const field = document.activeElement;
  if (!typed(field) || !keysUp()) return;
  const form = field.closest("form");
  if (!form || (drawn && !held(field))) return;
  const room = window.visualViewport?.height ?? window.innerHeight;
  const button = submitOf(form);
  const f = field.getBoundingClientRect();
  const b = button?.getBoundingClientRect();
  const spare = b
    ? room - (Math.max(f.bottom, b.bottom) - Math.min(f.top, b.top))
    : -1;
  if (!button || spare < 0) {
    bring(field, Math.min(ABOVE, Math.max(0, room - f.height)), 0);
    return;
  }
  const above = Math.min(ABOVE, Math.floor(spare * 0.7));
  const below = Math.min(BELOW, spare - above);
  // One move for the two: the lower one is asked for, with room over it
  // that reaches past the upper one. (Two moves, one after the other, would
  // each start from where the page was.)
  const [lower, top] = b!.bottom >= f.bottom ? [button, b!] : [field, f];
  bring(lower, top.top - Math.min(f.top, b!.top) + above, below);
}

let watching = false;
/** Starts keeping forms in view, when a field of any form first takes the
 * focus. `wide` and `high`: the layout as the field took the focus, which
 * is before its keyboard came. */
export function keepFormsInView(wide: number, high: number): void {
  rest.set(wide, Math.max(rest.get(wide) ?? 0, high));
  if (watching) return;
  watching = true;
  let still: ReturnType<typeof setTimeout> | undefined;
  const moved = () => {
    clearTimeout(still);
    still = setTimeout(() => place(true), STILL);
  };
  const sized = () => requestAnimationFrame(() => place());
  window.visualViewport?.addEventListener("resize", sized);
  window.visualViewport?.addEventListener("scroll", moved);
  window.addEventListener("resize", sized);
  window.addEventListener("scroll", moved, { passive: true });
  // From one field to the next with the keyboard already up.
  document.addEventListener("focusin", sized);
  sized();
}
