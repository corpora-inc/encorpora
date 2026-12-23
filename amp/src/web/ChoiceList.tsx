import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { MathText } from "./MathText";

/** Text that wraps once fills well under two full lines (math breaks only
 * at its relations). */
const TWO_LINES = 1.6;

/** A choice's legend and its options, sized to show every option whenever
 * the dock has room. When they truly cannot fit, the list scrolls inside the
 * dock and says so: the edge with more options past it fades, a shadow falls
 * under the list, and the legend's line counts the options ("6 options").
 * The count's place is reserved, so nothing moves when it appears. */
export function ChoiceList({
  legend,
  count,
  across = false,
  children,
}: {
  legend: string;
  count: number;
  /** Short options that name parts of the figure ("Prism A"): all in one
   * row, or in two rows, wherever each fits on one line, so the figure
   * they name keeps the height. */
  across?: boolean;
  children: ReactNode;
}) {
  const list = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    // Two across when every option reads in at most two lines at half the
    // width (short measurements, numbers, names); else one statement a row.
    const columns = () => {
      // Not laid out yet (inside a closed answer dialog): decide when it
      // opens, so its options never draw in one layout and then the other.
      if (!el.clientWidth) return;
      el.setAttribute("data-measure", "");
      const style = getComputedStyle(el);
      const inner =
        el.clientWidth -
        (parseFloat(style.paddingLeft) || 0) -
        (parseFloat(style.paddingRight) || 0);
      const gap = parseFloat(style.columnGap) || 0;
      const contentWidth = (option: Element) =>
        option.querySelector(".choice-content")?.getBoundingClientRect().width;
      const sizes = [...el.children].map((option) => {
        const whole = option.getBoundingClientRect().width;
        const text = contentWidth(option) ?? whole;
        return { text, frame: whole - text, solid: 0 };
      });
      // The widest piece that cannot break: a word, or a formula between
      // its relations (a list of numbers set as one formula, a matrix).
      el.setAttribute("data-measure", "solid");
      [...el.children].forEach((option, index) => {
        sizes[index]!.solid = contentWidth(option) ?? 0;
      });
      // Every option reads within `lines` at 1/n of the width, and no piece
      // of it is wider than its column (it would be cut at the edge).
      const fitsIn = (n: number, lines: number) =>
        sizes.every(({ text, frame, solid }) => {
          const room = (inner - gap * (n - 1)) / n - frame;
          return room > 0 && text <= lines * room && solid <= room + 0.5;
        });
      el.removeAttribute("data-measure");
      const rows = across
        ? [count, Math.ceil(count / 2)].filter((n) => n > 2)
        : [];
      const next = String(
        rows.find((n) => fitsIn(n, 1)) ?? (fitsIn(2, TWO_LINES) ? 2 : 1),
      );
      if (el.dataset.columns !== next) el.dataset.columns = next;
    };
    // The edges with more options past them, as the list scrolls.
    const scrolled = () => {
      const more = el.scrollHeight - el.clientHeight > 1;
      el.toggleAttribute("data-more-above", more && el.scrollTop > 1);
      el.toggleAttribute(
        "data-more-below",
        more && el.scrollTop + el.clientHeight < el.scrollHeight - 1,
      );
      return more;
    };
    const update = () => {
      columns();
      setOverflow(scrolled());
    };
    update();
    // Inside an answer sheet that opens in its dialog's own layout effect,
    // after this one: measured as soon as it is open, in the same task, so
    // the sheet's first frame already has its columns (ChoiceSheetContext
    // decides its fold from them before that frame). The ResizeObserver
    // alone would bring them a rendering step later, after the sheet had
    // been laid out once without them.
    let live = true;
    if (!el.clientWidth)
      queueMicrotask(() => {
        if (live && el.clientWidth) update();
      });
    el.addEventListener("scroll", scrolled, { passive: true });
    if (typeof ResizeObserver === "undefined") {
      // No later measure: one statement a row, never left unseen.
      el.dataset.columns ??= "1";
      return () => {
        live = false;
        el.removeEventListener("scroll", scrolled);
      };
    }
    const observer = new ResizeObserver(update);
    observer.observe(el);
    for (const option of el.children) observer.observe(option);
    return () => {
      live = false;
      el.removeEventListener("scroll", scrolled);
      observer.disconnect();
    };
  }, [across]);
  return (
    <>
      <legend className="choice-legend">
        <span className="choice-legend-text">
          <MathText text={legend} />
        </span>
        <span
          className="choice-total"
          aria-hidden="true"
          data-shown={overflow ? "" : undefined}
        >
          {count} options
        </span>
      </legend>
      <div ref={list} className="choice-options">
        {children}
      </div>
    </>
  );
}
