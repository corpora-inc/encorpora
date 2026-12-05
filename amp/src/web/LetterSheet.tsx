import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import type { Scene } from "../math/scene";
import { SceneFigure } from "./scene/SceneFigure";
import { fitLetterFigureIn, floorLetterFigure } from "./scene/fit";

/** Where the figure goes: above the options; to their left (a phone on its
 * side); or, where it reads in neither, after them at its least legible
 * size, so the options are what the sheet opens on. */
type Arrange = "stack" | "beside" | "after";
type Plan = {
  key: string;
  arrange: Arrange;
  figure: { width: number; height: number };
};

/** The options column beside the figure, at most. */
const COLUMN = 200;

const outer = (e: Element) => {
  const style = getComputedStyle(e);
  return (
    e.getBoundingClientRect().height +
    (parseFloat(style.marginTop) || 0) +
    (parseFloat(style.marginBottom) || 0)
  );
};

/**
 * The answer sheet's body for options that name lettered parts of a figure
 * ("Prism A"): the figure, then the options straight after it, with the
 * count and Check (siblings in the form) under them. The question is not
 * repeated: it is on the page, and the action that opened the sheet names
 * the task. The figure is fitted to the sheet so that all the options show
 * with it, or at least their first row; side by side where the window is
 * wider than tall.
 */
export function LetterSheet({
  scene,
  problemId,
  compact,
  children,
}: {
  scene: Scene;
  problemId: string;
  compact: boolean;
  children: ReactNode;
}) {
  const options = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(() => `${innerWidth}x${innerHeight}`);
  useEffect(() => {
    const resized = () => setSize(`${innerWidth}x${innerHeight}`);
    addEventListener("resize", resized);
    return () => removeEventListener("resize", resized);
  }, []);
  // Options that settle into new columns as the sheet opens are measured
  // again (ChoiceList decides them once it has a width).
  const [relaid, setRelaid] = useState(0);
  const key = `${problemId}:${size}:${relaid}`;
  const [plan, setPlan] = useState<Plan | null>(null);
  // The size of an option the plan was made for: options that change
  // columns change it.
  const planned = useRef("");
  const [, setOpened] = useState(0);
  const current = plan?.key === key ? plan : null;
  useLayoutEffect(() => {
    if (current) return;
    // Measured once per problem and window, before paint: the figure is
    // first drawn whole, which holds the sheet at its full height.
    // The sheet opens in its dialog's own layout effect, after this one:
    // measure again once it is open, still before paint.
    const dialog = options.current?.closest("dialog");
    if (dialog && !dialog.open) {
      queueMicrotask(() => {
        if (dialog.open) flushSync(() => setOpened((n) => n + 1));
      });
      return;
    }
    const form = options.current?.parentElement;
    const list = options.current?.querySelector(".choice-options");
    const first = list?.querySelector(".choice-option");
    // Not laid out (a test document): the figure stays as drawn.
    if (!form || !list || !first || !form.clientWidth) return;
    const gap = parseFloat(getComputedStyle(form).rowGap) || 0;
    // The count and Check, under the options in every arrangement.
    let tail = 0;
    for (const child of form.children)
      if (
        child !== options.current &&
        !child.classList.contains("letter-sheet-figure")
      )
        tail += outer(child) + gap;
    const height = form.clientHeight;
    const width = form.clientWidth;
    const option = first.getBoundingClientRect();
    planned.current = `${Math.round(option.width)}x${Math.round(option.height)}`;
    // The list's own inset for focus rings (practice.css) and a hair for
    // rounding. The list scrolls when it must, its lower edge fading over
    // 36 px (--scroll-fade-down): the first row clears the fade, and the
    // next shows faded under it, so there are plainly more.
    const inset = 8;
    const whole = list.scrollHeight + inset;
    const row = option.height + 36 + inset;
    const choose = (): Plan => {
      if (innerWidth > innerHeight) {
        const column = Math.min(COLUMN, width * 0.4);
        const figure = fitLetterFigureIn(scene, width - column - 16, height);
        if (figure) return { key, arrange: "beside", figure };
      }
      // All the options under the figure, else their first row.
      for (const below of [whole, row]) {
        const figure = fitLetterFigureIn(
          scene,
          width,
          height - tail - below - gap,
        );
        if (figure) return { key, arrange: "stack", figure };
      }
      return {
        key,
        arrange: "after",
        figure: floorLetterFigure(scene, compact),
      };
    };
    const next = choose();
    if (next.arrange === "after")
      console.warn(
        `AMP figure for problem ${problemId} does not read beside its options in a ${width}x${height} sheet; showing the options first`,
      );
    setPlan(next);
  });
  useEffect(() => {
    const first = options.current?.querySelector(".choice-option");
    if (!first || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const box = first.getBoundingClientRect();
      const now = `${Math.round(box.width)}x${Math.round(box.height)}`;
      if (planned.current && planned.current !== now)
        flushSync(() => setRelaid((n) => n + 1));
    });
    observer.observe(first);
    return () => observer.disconnect();
  }, [problemId]);
  const figure = (
    <div
      className="choice-model letter-sheet-figure"
      data-arrange={current?.arrange ?? "stack"}
    >
      <SceneFigure scene={scene} fit={current?.figure} />
    </div>
  );
  return (
    <>
      {current?.arrange !== "after" && figure}
      <div
        className="letter-sheet-options"
        data-arrange={current?.arrange ?? "stack"}
        ref={options}
      >
        {children}
        {current?.arrange === "after" && figure}
      </div>
    </>
  );
}
