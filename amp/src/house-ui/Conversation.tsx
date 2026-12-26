// Generated from ui/parts/src/Conversation.tsx by `npm run vendor` in ui/parts. Do not edit.
import { type ComponentProps, type ReactNode, type Ref, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { Button } from "./Button.tsx";
import { Composer } from "./Composer.tsx";
import { tabRound, useOpening } from "./modal.ts";
import { Skeleton } from "./Skeleton.tsx";

/** What stands beside the talk: the source of a sentence, an answer's details, a form about an answer. */
export type Aside = { title: string; detail?: ReactNode; children: ReactNode; /** Another thing to read: it starts from its top. */ key?: string | undefined; /** Without it, it is not put away, and is there only on a wide screen. */ onClose?: (() => void) | undefined };

/** A talk that fills the screen, on every device: one bar that says whom it asks, the talk, which is the one part that scrolls, and the field on the
 *  bottom edge or on the keyboard (styles/conversation.css). Its children are `Turn`s, the oldest first.
 *  - A new turn (`newest`, its key) is drawn up to the top of the room, and stays there: its answer comes into the empty space under it. Nothing follows
 *    the answer. When it runs past the bottom, a button over the field goes to its end.
 *  - `aside`: wide, a column that has its place from the start, so what fills it moves nothing; on an upright tablet the part between the
 *    talk and the field, neither of which moves; on a phone it takes the talk's place, the bar names it and leads back, to the same line. It never lies over the
 *    talk as a layer of its own. One without `onClose` is what the product keeps beside the talk by itself: it shows only where there is a column for it.
 *  - `over`: it lies over a page (a child of the shell, as a modal `Sheet` is): the page is inert, keeps its place, and has the focus back at the end.
 *    Without it, it is a screen of its own. `onLeave` is the bar's first button and Escape; Escape puts an aside away first.
 *  - `first`: the field has the focus when it opens. On a phone that brings the keyboard: say it for a talk with nothing in it yet.
 *  - `empty` stands just over the field while there is no turn: what one can ask. `quick`: a row of ready words over the field; it gives way to a keyboard.
 *  - `icons`: the product's own; without them, plain characters. */
export function Conversation({ ref, title, detail, onLeave, leaves = "close", over = false, actions, newest, children, empty, quick, composer, aside: given, asideLabel = "Source", talkLabel = "The talk", first = false, icons = {}, words = {}, className }: {
  ref?: Ref<HTMLElement | null> | undefined; /** Whom or what it asks: said once, here. */ title: string; /** What bounds it, small beside the name: an edition, a count. */ detail?: ReactNode;
  onLeave: () => void; /** What the first button says and shows: it closes a talk over a page, or goes back from a screen. */ leaves?: "close" | "back" | undefined; over?: boolean | undefined; actions?: ReactNode;
  newest?: string | number | undefined; children?: ReactNode; empty?: ReactNode; quick?: ReactNode; /** Without it, nothing can be said now: `empty` says why. */ composer?: Omit<ComponentProps<typeof Composer>, "first"> | undefined; aside?: Aside | null | undefined; asideLabel?: string | undefined; talkLabel?: string | undefined; first?: boolean | undefined;
  icons?: { close?: ReactNode; back?: ReactNode; latest?: ReactNode } | undefined; words?: { close?: string; back?: string; latest?: string } | undefined; className?: string | undefined }) {
  const box = useRef<HTMLElement>(null), talk = useRef<HTMLDivElement>(null), side = useRef<HTMLElement>(null), foot = useRef<HTMLDivElement>(null);
  const name = useId(), shape = useShape(), small = shape === "small", wide = shape === "wide", aside = given?.onClose || wide ? given : null, talks = newest !== undefined;
  // A layout made low by the keyboard for this very field (an app's web view shortens it) is the same screen: the field is not covered under the person's hands.
  const held = useRef(small);
  if (!foot.current?.contains(document.activeElement)) held.current = small;
  const covered = !!aside && held.current, putAway = aside?.onClose;
  useImperativeHandle<HTMLElement | null, HTMLElement | null>(ref, () => box.current, []);
  useOpening(box, over, putAway ?? onLeave);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as it opens
  useLayoutEffect(() => {
    if (over || first) ((first && foot.current?.querySelector<HTMLElement>("textarea")) || box.current)?.focus({ preventScroll: true });
  }, []);

  // Each new turn begins at the top of the room, under the bar. The one before it gives up the height it was kept at in the same moment, below its
  // own words, so what is read does not move until the talk is drawn up.
  const seen = useRef<string | number | undefined>(undefined);
  useLayoutEffect(() => {
    const room = talk.current, turn = room?.querySelector<HTMLElement>(NEWEST);
    if (!room || newest === seen.current) return;
    const opening = seen.current === undefined && !room.dataset["begun"];
    seen.current = newest;
    room.dataset["begun"] = "";
    if (!turn) return;
    /** Whether there was anything to draw. */
    const draw = (behavior: ScrollBehavior): boolean => {
      const top = Math.max(0, room.scrollTop + turn.getBoundingClientRect().top - room.getBoundingClientRect().top - (parseFloat(getComputedStyle(turn).scrollMarginTop) || 0));
      const far = Math.abs(Math.min(top, room.scrollHeight - room.clientHeight) - room.scrollTop) >= 1;
      room.scrollTo({ top, behavior });
      return far;
    };
    if (opening || matchMedia("(prefers-reduced-motion: reduce)").matches) return void draw("instant");
    // Nothing moves, so no scroll of its own will end: it must not wait for one, and take somebody else's for it (the one a keyboard brings).
    if (!draw("smooth")) return;
    // Where the turn before it went on growing meanwhile, the place it was drawn to is no longer its own. A reader who takes the talk in hand has it.
    const leave = () => {
      room.removeEventListener("scrollend", settle);
      for (const k of TAKEN) room.removeEventListener(k, leave);
    };
    const settle = () => {
      leave();
      draw("instant");
    };
    room.addEventListener("scrollend", settle);
    for (const k of TAKEN) room.addEventListener(k, leave, { passive: true });
    return leave;
  }, [newest]);

  // Whether the end of the newest answer is out of sight below, for the button that goes there. The turn is as high as the room whatever it holds, so
  // the place asked for is the end of its words.
  const [below, setBelow] = useState(false);
  useEffect(() => {
    const room = talk.current;
    if (!room) return;
    let frame = 0;
    const look = () => {
      frame = 0;
      const end = room.querySelector(END)?.getBoundingClientRect().bottom;
      setBelow(end !== undefined && end > room.getBoundingClientRect().bottom + 24);
    };
    const soon = () => {
      frame ||= requestAnimationFrame(look);
    };
    soon();
    const grown = new MutationObserver(soon), sized = new ResizeObserver(soon);
    grown.observe(room, { subtree: true, childList: true, characterData: true });
    sized.observe(room);
    room.addEventListener("scroll", soon, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      grown.disconnect();
      sized.disconnect();
      room.removeEventListener("scroll", soon);
    };
  }, []);
  const latest = () => {
    const room = talk.current, end = room?.querySelector(END)?.getBoundingClientRect().bottom;
    if (!room || end === undefined) return;
    room.scrollBy({ top: end - room.getBoundingClientRect().bottom + 24, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    room.focus({ preventScroll: true }); // the button goes away with the press
  };

  // The room shrinks under a field that is written in (a keyboard comes up, the field grows by a line): the last words keep their place over the field.
  // A reader who is further up is left there, but for a keyboard's coming: somebody at the newest turn is about to answer its last words.
  // What is to be answered, where the product marks it (`data-asks`), is not pushed off the top by what stands under it: its first word stays in sight.
  // It shrinks for an aside too, on an upright tablet: then what was pressed stays in sight.
  useEffect(() => {
    const room = talk.current;
    if (!room) return;
    let was = room.clientHeight;
    const sized = new ResizeObserver(() => {
      const now = room.clientHeight, before = was;
      was = now;
      if (now >= before) return;
      const top = room.getBoundingClientRect().top;
      if (!foot.current?.contains(document.activeElement)) {
        // Only the talk is scrolled: `scrollIntoView` moves whatever can move, on a phone also what is seen of the page.
        const at = document.activeElement, r = at && at !== room && room.contains(at) ? at.getBoundingClientRect() : null;
        if (r && r.bottom > top + now) room.scrollTop += Math.min(r.bottom - (top + now) + 8, r.top - top);
        return;
      }
      const turn = room.querySelector(NEWEST)?.getBoundingClientRect(), end = room.querySelector(END)?.getBoundingClientRect().bottom;
      if (!turn || end === undefined || end <= top + now - 8) return;
      const had = end <= top + before + 8, answering = before - now > 120 && turn.top < top + before;
      const asks = before - now > 120 ? room.querySelector(`${NEWEST} [data-asks]`)?.getBoundingClientRect().top : undefined;
      if (had || answering) room.scrollTop += Math.max(0, Math.min(end - (top + now) + 8, asks === undefined ? Infinity : asks - top - 12));
    });
    sized.observe(room);
    return () => sized.disconnect();
  }, []);

  // The focus goes back to what opened an aside when the aside goes with the focus in it. On a phone the aside is what is read now, and has it from the start.
  const opener = useRef<HTMLElement | null>(null), asked = aside ? (aside.key ?? aside.title) : undefined, opened = !!putAway;
  // biome-ignore lint/correctness/useExhaustiveDependencies: another aside has another opener
  useLayoutEffect(() => {
    const at = document.activeElement;
    if (opened && at instanceof HTMLElement && talk.current?.contains(at)) opener.current = at;
  }, [opened, asked]);
  useLayoutEffect(() => {
    if (!opened) return;
    const el = box.current, was = el?.scrollTop ?? 0; // only in a low window does the whole of it scroll
    if (covered) {
      el?.focus({ preventScroll: true });
      el?.scrollTo({ top: 0, behavior: "instant" });
    }
    return () => {
      if (covered) el?.scrollTo({ top: was, behavior: "instant" });
      const back = opener.current, at = document.activeElement, lost = at === document.body || at === el || (covered && !!at?.closest('[data-ui~="talk-bar"]')); // the bar's Back
      if (lost) queueMicrotask(() => back?.isConnected && back.focus({ preventScroll: true })); // once the talk can take it again
    };
  }, [covered, opened]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another source is read from its top, from what it was opened for
  useLayoutEffect(() => {
    const el = side.current, mark = el?.querySelector("mark, [data-mark]")?.getBoundingClientRect(), frame = el?.getBoundingClientRect();
    if (!el || !frame) return;
    el.scrollTop = mark && mark.bottom > frame.bottom - 48 ? el.scrollTop + mark.top - frame.top - frame.height * 0.35 : 0;
  }, [asked]);

  const away = covered && putAway ? putAway : onLeave, back = covered || leaves === "back";
  return (
    <section ref={box} data-ui="conversation" className={className} {...(over ? { role: "dialog", "aria-modal": true } : {})} aria-labelledby={name} tabIndex={-1} data-over={over ? "" : undefined} data-aside={aside ? "" : undefined} data-covered={covered ? "" : undefined}
      onKeyDown={(e) => {
        if (!e.currentTarget.contains(e.target as Node) || e.defaultPrevented) return;
        if (e.key === "Escape") {
          if (e.nativeEvent.isComposing || (!over && !putAway)) return;
          e.preventDefault();
          e.stopPropagation();
          (putAway ?? onLeave)();
        } else if (e.key === "Tab" && over) tabRound(e);
      }}>
      <header data-ui="talk-bar">
        <button type="button" data-ui="talk-leave" aria-label={back ? (words.back ?? "Back") : (words.close ?? "Close")} onClick={away}>{back ? (icons.back ?? "\u2039") : (icons.close ?? "\u00d7")}</button>
        <h1 id={name}>{covered ? aside?.title : title}</h1>
        <span data-ui="talk-detail">{covered ? aside?.detail : detail}</span>
        {!covered && actions && <div data-ui="talk-actions">{actions}</div>}
      </header>
      <div data-ui="talk-body">
        <div data-ui="talk-column" inert={covered}>
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a region that scrolls must take the focus, or the keyboard cannot scroll it */}
          <div ref={talk} data-ui="talk" role="log" aria-label={talkLabel} tabIndex={0}>
            {children}
            {!talks && empty && <div data-ui="talk-empty">{empty}</div>}
          </div>
          <div data-ui="talk-over">
            <button type="button" data-ui="talk-latest" aria-label={words.latest ?? "Go to the end"} hidden={!below} onClick={latest}>{icons.latest ?? "\u2193"}</button>
          </div>
          <div ref={foot} data-ui="bar talk-foot">
            {quick && <div data-ui="talk-quick">{quick}</div>}
            {composer && <Composer {...composer} />}
          </div>
        </div>
        <aside ref={side} data-ui="talk-aside" aria-label={aside?.title ?? asideLabel} hidden={!aside && small} tabIndex={aside ? 0 : undefined}>
          {aside && (
            <>
              {!covered && (
                <header data-ui="talk-aside-head">
                  <h2>{aside.title}{aside.detail && <> <span data-ui="talk-detail">{aside.detail}</span></>}</h2>
                  {aside.onClose && <button type="button" aria-label={`${words.close ?? "Close"}: ${aside.title}`} onClick={aside.onClose}>{icons.close ?? "\u00d7"}</button>}
                </header>
              )}
              {aside.children}
            </>
          )}
        </aside>
      </div>
    </section>
  );
}
const TAKEN = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
const NEWEST = ':scope > [data-ui~="turn"]:last-of-type', END = `${NEWEST} > [data-ui~="turn-end"]`;

/** The shape styles/conversation.css is in, as it says it itself (--ui-talk-shape). `small`: no room for an aside but in the talk's place; `wide`: a column of
 *  its own. It is not asked of `matchMedia` again: a page may count the styles' widths by the reader's letters, where a browser does not, and the two would differ. */
function useShape(): string {
  const [shape, setShape] = useState(shapeNow);
  useEffect(() => {
    let frame = 0;
    const changed = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setShape(shapeNow()));
    };
    changed();
    window.addEventListener("resize", changed);
    const letters = new MutationObserver(changed); // the size of the letters is on the root
    letters.observe(document.documentElement, { attributeFilter: ["style", "class"] });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", changed);
      letters.disconnect();
    };
  }, []);
  return shape;
}
const shapeNow = (): string => (typeof document === "undefined" ? "" : getComputedStyle(document.documentElement).getPropertyValue("--ui-talk-shape").trim());

/** One thing said and what came back.
 *  - `waiting`: the skeleton stands where the first words will. `coming`: they are being written. `stopped`, `failed`: what there is stays, `why` says
 *    what happened, and `onRetry` is offered.
 *  - `foot`: what is said of the whole answer (who wrote it) and done with it. It comes with the end of the answer. */
export function Turn({ said, label, state = "done", waits = "Reading", meanwhile, why, onRetry, retry = "Try again", foot, children, className }: {
  /** The person's own words. None: the other side begins. */ said?: ReactNode; label?: string | undefined; state?: "waiting" | "coming" | "done" | "stopped" | "failed" | undefined; /** Said to a screen reader while nothing has come. */ waits?: string | undefined; /** Something to read until the first words come: it stands under the skeleton, in the empty room, and may come late. */ meanwhile?: ReactNode;
  why?: ReactNode; onRetry?: (() => void) | undefined; retry?: string | undefined; foot?: ReactNode; children?: ReactNode; className?: string | undefined }) {
  const halted = state === "stopped" || state === "failed";
  return (
    <article data-ui="turn" data-state={state} aria-label={label} aria-busy={state === "waiting" || state === "coming" || undefined} className={className}>
      {said && <p data-ui="turn-said">{said}</p>}
      {children}
      {state === "waiting" && <Skeleton label={waits} />}
      {state === "waiting" && meanwhile}
      {state === "coming" && <Skeleton lines={1} />}
      {halted && (
        <div data-ui="turn-halt" role={state === "failed" ? "alert" : undefined}>
          {why && <p>{why}</p>}
          {onRetry && <Button onClick={onRetry}>{retry}</Button>}
        </div>
      )}
      {foot && !halted && state === "done" && <div data-ui="turn-foot">{foot}</div>}
      <span data-ui="turn-end" />
    </article>
  );
}
