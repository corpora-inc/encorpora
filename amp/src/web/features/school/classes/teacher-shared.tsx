import { EntityLink } from "../../../nav/links";
import type { Entity } from "../../../nav/entities";
import { Link } from "@tanstack/react-router";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import type {
  ClassTabId,
  WorkItem,
} from "../../../../schools/teacher-contracts";
import { MathText } from "../../../MathText";
import { promptLine } from "./prompt-line";
import { Badge, type BadgeTone } from "../../../ui/Badge";
import { Button, buttonClass } from "../../../ui/Button";
import type { GridSort } from "../../../ui/DataGrid";
import { EmptyState } from "../../../ui/EmptyState";
import { usePopover } from "../../../ui/popover-owner";
import { useOpenSheet, useSheetNav } from "../../../nav/sheet";
import { useScreenView } from "../view-store";
import "katex/dist/katex.min.css";
import styles from "./Teacher.module.css";

/** A class's screen, without the leading slash. */
export const classUrl = (
  org: string,
  id: string,
  tab: ClassTabId | "start" | "report-cards" | "import",
) => `school/${org}/classes/${id}/${tab}`;
export { buttonClass };

/** A class screen's view (its sort, lens, term, period…): one store keyed by
 * the account and the screen (view-store.ts), so Back, Forward and a refresh
 * all restore it, and the address carries nothing. */
export function useClassView() {
  const [view, set, clear] = useScreenView();
  return [view as Record<string, unknown>, set, clear] as const;
}
/** A sheet over this screen for one of several things (`student:<id>`), in
 * history state (nav/sheet.ts): Back, ✕ and Escape close it alike. */
export function useKeyedSheet(prefix: string) {
  const sheets = useSheetNav();
  const open = useOpenSheet();
  const id = open?.startsWith(`${prefix}:`)
    ? open.slice(prefix.length + 1)
    : undefined;
  return {
    id,
    show: (next: string) => sheets.show(`${prefix}:${next}`),
    close: () => {
      if (id !== undefined) sheets.close(`${prefix}:${id}`);
    },
  };
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A value from the address bar that may be nonsense: it recovers, not errors. */
export const uuidOr = (raw: unknown) =>
  typeof raw === "string" && UUID.test(raw) ? raw : undefined;
export function parseSort(raw: unknown): GridSort | undefined {
  if (typeof raw !== "string") return undefined;
  const [column, direction] = raw.split(":");
  if (!column || (direction !== "ascending" && direction !== "descending"))
    return undefined;
  return { column, direction };
}

const dayAt = (iso: string) => new Date(`${iso}T12:00:00Z`);
const inUtc = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });
const SHORT = inUtc({ month: "short", day: "numeric" });
const LONG = inUtc({ month: "long", day: "numeric" });
const WEEKDAY = inUtc({ weekday: "long", month: "long", day: "numeric" });
export const shortDay = (iso: string) => SHORT.format(dayAt(iso));
export const longDay = (iso: string) => LONG.format(dayAt(iso));
export const fullDay = (iso: string) => WEEKDAY.format(dayAt(iso));
const YEAR_DAY = inUtc({ month: "long", day: "numeric", year: "numeric" });
/** "July 1 to November 14"; a range across a new year names both years. */
export const dayRange = (from: string, to: string) =>
  from === to
    ? longDay(from)
    : from.slice(0, 4) === to.slice(0, 4)
      ? `${longDay(from)} to ${longDay(to)}`
      : `${YEAR_DAY.format(dayAt(from))} to ${YEAR_DAY.format(dayAt(to))}`;
export const number = (value: number) => value.toLocaleString("en-US");
/** A tip that is a small designed card rather than a line of text: a title,
 * one large figure, the distribution behind it, and a share with its bar.
 * Every part is optional; the same card serves every heat map. */
export type TipCard = {
  title: string;
  figure?: string;
  /** Under the figure: what it counts ("minutes per student, mean"). */
  unit?: string;
  stats?: { label: string; value: string }[];
  share?: { done: number; of: number; label: string };
  note?: string;
};
const cardText = (card: TipCard) =>
  [
    card.title,
    card.figure ? `${card.figure} ${card.unit ?? ""}`.trim() : "",
    card.stats?.map((stat) => `${stat.label} ${stat.value}`).join(" · ") ?? "",
    card.share?.label ?? "",
    card.note ?? "",
  ]
    .filter(Boolean)
    .join("\n");
/** The attributes that give an element a tip: a line, or a card. */
export const tipAttributes = (tip: string | TipCard | undefined) =>
  tip === undefined
    ? {}
    : typeof tip === "string"
      ? { "data-tip": tip }
      : { "data-tip": cardText(tip), "data-tip-card": JSON.stringify(tip) };

function TipCardView({ card }: { card: TipCard }) {
  return (
    <>
      <span className={styles.tipTitle}>{card.title}</span>
      {card.figure && (
        <span className={styles.tipFigure}>
          <b>{card.figure}</b>
          {card.unit && <span>{card.unit}</span>}
        </span>
      )}
      {card.stats && (
        <span className={styles.tipStats}>
          {card.stats.map((stat) => (
            <span key={stat.label}>
              <span>{stat.label}</span>
              <b>{stat.value}</b>
            </span>
          ))}
        </span>
      )}
      {card.share && (
        <span className={styles.tipShare}>
          <span>{card.share.label}</span>
          <span className={styles.tipBar} aria-hidden="true">
            <span
              style={{
                width: `${card.share.of ? (100 * card.share.done) / card.share.of : 0}%`,
              }}
            />
          </span>
        </span>
      )}
      {card.note && <span className={styles.tipNote}>{card.note}</span>}
    </>
  );
}

type OpenTip = {
  target: HTMLElement;
  text: string;
  card: TipCard | null;
  box: { left: number; top: number; bottom: number; width: number };
  /** A finger or mouse opened it, or keyboard focus. */
  via: "pointer" | "focus";
};
const boxOf = (target: HTMLElement) => {
  const box = target.getBoundingClientRect();
  return { left: box.left, top: box.top, bottom: box.bottom, width: box.width };
};

/**
 * What makes a row of marks one control (put it on the row, inside a
 * `TipZone`): for marks too narrow for a finger to press one by one, as a
 * chart's days are on a phone. A finger pressed anywhere on the row shows the
 * tip of the mark nearest it, and slid along the row moves the tip with it;
 * the row is one keyboard stop, and the arrow keys, Home and End walk its
 * marks. The marks themselves are then no stops.
 */
export const tipRow = { "data-tip-row": "", tabIndex: 0 } as const;
const rowOf = (element: Element | null) =>
  element?.closest<HTMLElement>("[data-tip-row]") ?? null;
const marksOf = (row: HTMLElement) => [
  ...row.querySelectorAll<HTMLElement>("[data-tip]"),
];
/** The mark of a row nearest a point across it. */
function nearestMark(row: HTMLElement, x: number) {
  let best: HTMLElement | null = null;
  let least = Infinity;
  for (const mark of marksOf(row)) {
    const box = mark.getBoundingClientRect();
    const away = Math.abs(box.left + box.width / 2 - x);
    if (away < least) [best, least] = [mark, away];
  }
  return best;
}
/** How far across, in px, a finger moves before it is sliding along a row
 * and no longer tapping it. */
const SLIDE = 6;

/** Hover (a mouse), tap (a finger) or keyboard focus shows an element's
 * `data-tip`, floating over the content without moving it: above the element,
 * or below it when there's more room there, never over it when either side
 * fits, and always inside the viewport. It is the app's one open popover
 * (`ui/popover-owner`): opening it closes any other, and a tap anywhere
 * outside, a scroll, Escape or Back closes it. A tap on the same element
 * again closes it; a tap on another moves it. A row of small marks answers
 * as one control (`tipRow`). */
export function TipZone({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const zone = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<OpenTip | null>(null);
  const shown = useRef<OpenTip | null>(null);
  shown.current = tip;
  const floating = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ x: number; y: number } | null>(null);
  // The last press's pointer: a tap's click opens a tip, a mouse's hover does.
  const pressedWith = useRef("mouse");
  // A finger down on a row of marks: which pointer, where it went down, and
  // whether it has slid along the row since.
  const press = useRef<{
    id: number;
    row: HTMLElement;
    x: number;
    slid: boolean;
  } | null>(null);
  // The press that just lifted was a slide: its click, if the browser sends
  // one, is not a tap.
  const slid = useRef(false);
  const tipId = useId();
  const open = tip !== null;
  usePopover(open, {
    contains: (node) => !!zone.current?.contains(node),
    anchor: () => zone.current,
    close: () => setTip(null),
    // Opened by focus, it follows its target as a keyboard walk scrolls.
    keepOnScroll: () => {
      const shownTip = shown.current;
      if (shownTip?.via !== "focus") return false;
      setPlace(null);
      setTip({ ...shownTip, box: boxOf(shownTip.target) });
      return true;
    },
  });
  // A tip opened by focus describes its target to a screen reader: the
  // row, where focus is, for a mark of one.
  const described =
    tip?.via === "focus" ? (rowOf(tip.target) ?? tip.target) : null;
  useEffect(() => {
    if (!described) return;
    described.setAttribute("aria-describedby", tipId);
    return () => described.removeAttribute("aria-describedby");
  }, [described, tipId]);
  const show = (target: HTMLElement | null, via: OpenTip["via"]) => {
    if (!target?.dataset.tip) return setTip(null);
    const card = target.dataset.tipCard;
    setPlace(null);
    setTip({
      target,
      text: target.dataset.tip,
      card: card ? (JSON.parse(card) as TipCard) : null,
      box: boxOf(target),
      via,
    });
  };
  // Placed once its size is known, so it never shows anywhere else first.
  useLayoutEffect(() => {
    const element = floating.current;
    if (!tip || !element) return;
    const gap = 6;
    const edge = 8;
    const { width, height } = element.getBoundingClientRect();
    const centre = tip.box.left + tip.box.width / 2;
    const x = Math.min(
      innerWidth - edge - width,
      Math.max(edge, centre - width / 2),
    );
    const above = tip.box.top - gap - height;
    const below = tip.box.bottom + gap;
    const y =
      above >= edge
        ? above
        : below + height <= innerHeight - edge
          ? below
          : // Neither side fits: the roomier one, kept on screen.
            tip.box.top > innerHeight - tip.box.bottom
            ? Math.max(edge, above)
            : Math.min(below, innerHeight - edge - height);
    setPlace({ x, y });
  }, [tip]);
  const tipOf = (element: Element | null) =>
    element?.closest<HTMLElement>("[data-tip]") ?? null;
  return (
    <div
      ref={zone}
      className={className ? `${styles.tipZone} ${className}` : styles.tipZone}
      onPointerDown={(event: PointerEvent) => {
        pressedWith.current = event.pointerType;
        slid.current = false;
        // A second finger is no part of the first one's press. (A press whose
        // lift never came here, a pen let go outside, is replaced by the
        // next.)
        if (!event.isPrimary) return;
        const row =
          event.pointerType === "mouse" ? null : rowOf(event.target as Element);
        press.current = row
          ? { id: event.pointerId, row, x: event.clientX, slid: false }
          : null;
      }}
      // A finger sliding along a row of marks takes the tip with it. Up and
      // down the page scrolls (the row's `touch-action`), which ends the
      // press.
      onPointerMove={(event: PointerEvent) => {
        const held = press.current;
        if (!held || held.id !== event.pointerId) return;
        // Let go outside the row, the lift never came here: it hovers now.
        if (event.buttons === 0) {
          press.current = null;
          return;
        }
        if (!held.slid && Math.abs(event.clientX - held.x) < SLIDE) return;
        held.slid = true;
        const mark = nearestMark(held.row, event.clientX);
        if (mark && shown.current?.target !== mark) show(mark, "pointer");
      }}
      onPointerUp={(event: PointerEvent) => {
        if (press.current?.id !== event.pointerId) return;
        slid.current = press.current.slid;
        press.current = null;
      }}
      // The browser took the press (the page scrolls): a tip the slide had
      // shown goes with it.
      onPointerCancel={(event: PointerEvent) => {
        if (press.current?.id !== event.pointerId) return;
        if (press.current.slid) setTip(null);
        press.current = null;
      }}
      onPointerOver={(event: PointerEvent) =>
        event.pointerType === "mouse" &&
        show(tipOf(event.target as Element), "pointer")
      }
      // A finger lifting also "leaves": only a mouse leaving puts it away.
      onPointerLeave={(event: PointerEvent) =>
        event.pointerType === "mouse" && setTip(null)
      }
      // A tap, not a press: a finger that goes on to scroll never opens one.
      onClick={(event: MouseEvent) => {
        if (pressedWith.current === "mouse" || event.detail === 0) return;
        // The slide showed its tip already; lifting the finger keeps it.
        if (slid.current) {
          slid.current = false;
          return;
        }
        const row = rowOf(event.target as Element);
        const target = row
          ? nearestMark(row, event.clientX)
          : tipOf(event.target as Element);
        if (target && shown.current?.target === target) setTip(null);
        else show(target, "pointer");
      }}
      onFocus={(event: FocusEvent) => {
        const element = event.target as HTMLElement;
        // A tap focuses too; only the keyboard shows a tip by focus.
        if (!element.matches?.(":focus-visible")) return;
        show(
          element.matches("[data-tip]")
            ? element
            : element.matches("[data-tip-row]")
              ? // The latest mark: a chart's most recent day.
                (marksOf(element).at(-1) ?? null)
              : element.querySelector<HTMLElement>("[data-tip]"),
          "focus",
        );
      }}
      onKeyDown={(event: KeyboardEvent) => {
        const row = event.target as HTMLElement;
        if (!row.matches?.("[data-tip-row]")) return;
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const marks = marksOf(row);
        const at = shown.current ? marks.indexOf(shown.current.target) : -1;
        const last = marks.length - 1;
        const to =
          event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : event.key === "ArrowLeft" || event.key === "ArrowUp"
                ? at < 0
                  ? last
                  : Math.max(0, at - 1)
                : event.key === "ArrowRight" || event.key === "ArrowDown"
                  ? at < 0
                    ? last
                    : Math.min(last, at + 1)
                  : null;
        if (to === null || !marks[to]) return;
        event.preventDefault();
        show(marks[to], "focus");
      }}
      onBlur={() => shown.current?.via === "focus" && setTip(null)}
    >
      {children}
      {tip && (
        <div
          ref={floating}
          className={tip.card ? styles.tipCard : styles.tip}
          style={{
            left: place?.x ?? 0,
            top: place?.y ?? 0,
            visibility: place ? undefined : "hidden",
          }}
          id={tipId}
          role="tooltip"
          aria-hidden={tip.via === "focus" ? undefined : true}
          // Walked with the arrow keys along a row, each mark's words are
          // said as they change. Any other tip describes what has the focus.
          aria-live={
            tip.via === "focus" && rowOf(tip.target) ? "polite" : undefined
          }
          data-tip-open=""
        >
          {tip.card ? <TipCardView card={tip.card} /> : tip.text}
        </div>
      )}
    </div>
  );
}

/**
 * A figure whose uncertainty is a tap away: the point value stays on the
 * page, quietly underlined, and its 95% range, n and spread open in the
 * shared tip (it must sit inside a `TipZone`). A real button, so a finger, a
 * mouse and the keyboard all reach it, and in a row that is a link it is its
 * own target, above the link. Its hit area reaches 44 px without moving the
 * line it sits on.
 */
export function FigureTip({
  tip,
  children,
  className = "",
}: {
  tip: TipCard;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={`${styles.figureTip} ${className}`}
      aria-label={cardText(tip).replace(/\n/g, ". ")}
      data-figure-tip=""
      {...tipAttributes(tip)}
    >
      {children}
    </button>
  );
}

/** A screen's data didn't arrive: what happened, and the step that works. */
export function LoadFailed({
  what,
  onRetry,
}: {
  what: string;
  onRetry: () => void;
}) {
  return (
    <EmptyState
      title={`${what} didn’t load`}
      action={
        <Button variant="primary" onClick={onRetry}>
          Try again
        </Button>
      }
    >
      Check your connection, then try again.
    </EmptyState>
  );
}

/** Who reads a record: a teacher or parent reads someone else's ("On their
 * own"); a learner reading their own work reads it to them ("On your own").
 * The other results read the same to both. */
export type RecordReader = "other" | "self";
const RESULTS: Record<WorkItem["result"], { label: string; tone: BadgeTone }> =
  {
    independent: { label: "On their own", tone: "success" },
    hint: { label: "With a hint", tone: "info" },
    paper: { label: "Marked on paper", tone: "neutral" },
    missed: { label: "Missed", tone: "danger" },
  };
export const resultTone = (result: WorkItem["result"]) => RESULTS[result].tone;
export function resultLabel(
  result: WorkItem["result"],
  reader: RecordReader = "other",
) {
  return result === "independent" && reader === "self"
    ? "On your own"
    : RESULTS[result].label;
}
/** The time of day an answer was given, in the reader's clock. */
export const clockTime = (iso: string) =>
  iso
    ? new Date(iso).toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      })
    : "";

/** Real problems a student worked, newest first: when, the skill, the prompt
 * on one line, the answer and how it went. With `href`, each row opens its
 * replay (`WorkReplay`). */
const workChevron = (
  <svg className={styles.workChevron} viewBox="0 0 16 16" aria-hidden="true">
    <path d="M6 3.5 10.5 8 6 12.5" />
  </svg>
);

export function WorkList({
  work,
  reader = "other",
  href,
}: {
  work: readonly WorkItem[];
  reader?: RecordReader;
  /** Where a row's replay lives, as a splat path. */
  href?: (item: WorkItem) =>
    | { path: string }
    /** A layer over this page (nav/entities.ts). */
    | { entity: Entity }
    /** This row opens nothing. */
    | undefined;
}) {
  return (
    <ul className={styles.problems}>
      {work.map((item) => {
        // What they wrote, then the key where it differs, a line each.
        // Marked from paper with nothing typed: what they wrote isn't known
        // here, so the key is only ever called the key.
        const answered =
          item.answer === null
            ? []
            : [
                ...(item.response !== null
                  ? [
                      `Answered ${promptLine(item.result === "missed" ? item.response : item.answer)}`,
                    ]
                  : []),
                ...(item.response === null || item.result === "missed"
                  ? [`Correct answer ${promptLine(item.answer)}`]
                  : []),
              ].map((line) => line.replace(/\.$/, ""));
        if (answered.length && item.review)
          answered[answered.length - 1] += " · spaced review";
        const body = (
          <>
            <span className={styles.when}>
              <span>{shortDay(item.day)}</span>
              <span>{clockTime(item.at)}</span>
            </span>
            <span className={styles.workSkill}>{item.skill}</span>
            <span className={styles.workResult}>
              <Badge tone={RESULTS[item.result].tone}>
                {resultLabel(item.result, reader)}
              </Badge>
            </span>
            {item.prompt ? (
              // Typeset as practice set it (fractions, mixed numbers,
              // exponents), on one line of text; the title reads it plainly.
              <span
                className={styles.prompt}
                title={promptLine(item.prompt)}
                data-work-prompt=""
              >
                <MathText
                  inline
                  text={item.prompt.replace(/\s+/g, " ").trim()}
                />
              </span>
            ) : (
              <span className={styles.promptMissing}>
                Problem text not stored
              </span>
            )}
            {answered.length > 0 && (
              <span className={styles.answered}>
                {answered.map((line) => (
                  <span key={line}>{line}</span>
                ))}
              </span>
            )}
          </>
        );
        const target = href?.(item);
        return (
          <li key={item.id}>
            {target && "entity" in target ? (
              <EntityLink
                entity={target.entity}
                className={styles.workRow}
                data-work-item={item.id}
              >
                {body}
                {workChevron}
              </EntityLink>
            ) : target ? (
              <Link
                to="/$"
                params={{ _splat: target.path }}
                className={styles.workRow}
                data-work-item={item.id}
              >
                {body}
                {workChevron}
              </Link>
            ) : (
              <div className={styles.workRow}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
