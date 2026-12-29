import { Fragment, useState, type ReactNode } from "react";
import { learnerWhere } from "../../lib/learner-where";
import {
  gradeName,
  levelDetails,
  shownGrades,
  type ShownRange,
} from "../../../learning/level-check";
import { proseGrade, rangeInWords } from "../../../learning/range-words";
import { LevelAxis, LevelBar, LevelNotStarted } from "./LevelBar";
import { LevelPath, type PathPoint } from "./LevelPath";
import {
  fitScale,
  likelyRange,
  rangeWords,
  type Estimate,
  type RangeScale,
} from "./scale";
import styles from "./LevelRange.module.css";

/** One area of the curriculum as the view draws it. `id` is its strand, for
 * its hue; `estimated` marks an estimate with too little work behind it. */
export type LevelRangeArea = {
  id: string;
  label: string;
  /** Null: nothing answered yet (only ever the overall row). */
  estimate: Estimate | null;
  estimated?: boolean;
  /** The area of math over this row (`byArea`): its name above the group's
   * first row, and the group's rows set in under it. */
  heading?: string;
  nested?: boolean;
};

/** What a row hands its link: the page decides where an area opens (a
 * layer over it, a route); the widget draws the row inside it. */
export type RowLinkProps = {
  className: string;
  "aria-label": string;
  children: ReactNode;
  "data-level-row": string;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onFocus: () => void;
  onBlur: () => void;
};
/** An area's row as a link: `area` is the strand's id, or `overall`. */
export type RowLink = (area: string, props: RowLinkProps) => ReactNode;

/** A likely range's grades by name, as the bar draws them (`shownRange`): an
 * open top is "and above", never a grade the answers have not reached. */
type Named = { from: string; to: string; range: ShownRange };
const named = (
  range: ShownRange,
  name: (level: number) => string = gradeName,
): Named => ({ from: name(range.from), to: name(range.to), range });
/** An estimate in plain words: "Most likely Grade 8 · somewhere between
 * Grade 6 and Algebra 2". */
export function plainLevel(estimate: Estimate) {
  const n = named(shownGrades(likelyRange(estimate)), proseGrade);
  const best = proseGrade(estimate.level);
  if (n.range.openLow && n.range.openHigh)
    return `Most likely ${best} · anywhere from ${n.from} to ${n.to}`;
  if (n.range.openHigh) return `Most likely ${best} · ${n.from} or above`;
  return n.from === n.to
    ? `Most likely ${best}`
    : `Most likely ${best} · somewhere between ${n.from} and ${n.to}`;
}

/** What the first answers found, as the line under a level says it: "Best
 * guess Grade 8, likely Grade 6 and above." */
export function foundLevel(estimate: Estimate) {
  const where = learnerWhere(estimate);
  return where ? words.found(where.bestName, named(where.range)) : words.notYet;
}

/** A likely range in short grade words (`scale.ts`). */
export { rangeWords };

/** A likely range as the Overall sentence says it: "Likely Kindergarten
 * to Grade 1". */
export function likelyInWords(range: readonly [number, number]) {
  return `Likely ${rangeInWords(shownGrades(range))}`;
}

/** "Likely …" inside a sentence. */
const lower = (sentence: string) =>
  sentence.charAt(0).toLowerCase() + sentence.slice(1);
/** Whole sentences with named slots, so each translates as a unit. `who`
 * is a learner's name when someone else reads their level; without it the
 * sentences speak to the learner. */
const problems = (n: number) => `${n} ${n === 1 ? "problem" : "problems"}`;
const words = {
  /** "Likely Grade 5 to Geometry", "Likely Grade 6 and above". */
  likely: ({ range }: Named) => `Likely ${rangeInWords(range, gradeName)}`,
  /** What the estimate rests on; the likely range above already says where. */
  summary: (answered: number) => `${problems(answered)} answered.`,
  /** With grade numbers hidden: what the bands mean, without a grade. */
  unnumbered: (answered: number, who?: string) =>
    who
      ? `${problems(answered)} answered. Each band is where ${who} is likely working.`
      : `${problems(answered)} answered. Each band is where you’re likely working.`,
  row: (area: string, level: string, likely: Named) =>
    `${area}: best guess ${level}, ${lower(words.likely(likely))}`,
  rowUnnumbered: (area: string) =>
    `${area}: a likely range, narrowing with practice`,
  /** A row that opens its area: what it is, then what opening it shows. */
  open: (row: string) => `${row}. Open its skills`,
  /** Before the first answer: no grade named, only how soon it's known. */
  notYet: "Level not measured yet: anywhere from kindergarten to precalculus",
  find: (who?: string) =>
    who
      ? `We’ll find ${who}’s level in a few minutes of practice.`
      : "We’ll find your level in a few minutes. Just start answering.",
  found: (best: string, likely: Named) =>
    likely.from === likely.to && !likely.range.openHigh
      ? `Best guess ${best}.`
      : `${words.foundLabel(best, likely)}.`,
  foundLabel: (best: string, likely: Named) =>
    `Best guess ${best}, ${lower(words.likely(likely))}`,
  answeredSoFar: (n: number) => `${problems(n)} answered. Keep going.`,
  premise: (who?: string) =>
    who
      ? "No planning needed: AMP makes every minute count."
      : "Spend the time; AMP makes every minute count.",
};

/**
 * One learner's level: the best guess with its likely range, the path that
 * range took as the answers came in, and every area on one shared scale,
 * each with its own error bar. Plain numbers in, nothing fetched.
 */
export function LevelRange({
  overall,
  answered,
  areas,
  path = null,
  pathState = "ready",
  grade = null,
  title = "Where you are",
  labelledBy,
  action,
  footer,
  numbers = true,
  decimals = numbers,
  who,
  rowLink,
}: {
  overall: Estimate;
  /** Problems the estimate rests on. */
  answered: number;
  /** In display order. */
  areas: readonly LevelRangeArea[];
  path?: readonly PathPoint[] | null;
  pathState?: "ready" | "loading" | "failed";
  /** The learner's own grade, painted behind every bar. */
  grade?: readonly [from: number, to: number] | null;
  /** The view's own heading; null where the page title already names it
   * (then `labelledBy` names the page title's id). */
  title?: string | null;
  labelledBy?: string;
  /** The next step, beside the best guess: Practice. */
  action?: ReactNode;
  footer?: ReactNode;
  /** Grade names and numbers; off where a learner's levels are hidden, which
   * leaves the bars, their bands and the learner's own grade. */
  numbers?: boolean;
  /** The working level's decimals ("10.69", "8.02–13.00") beside the grade
   * names: only where grade numbers are switched on. */
  decimals?: boolean;
  /** The learner's name when someone else reads it. */
  who?: string;
  /** Each row opens its area (and Overall the whole level). */
  rowLink?: RowLink;
}) {
  const likely = named(shownGrades(likelyRange(overall)));
  const detail = levelDetails(overall);
  const scale = fitScale(
    [overall, ...areas.flatMap((area) => area.estimate ?? [])],
    {
      minSpan: 5,
      include: grade ? [...grade] : [],
    },
  );
  // The path says something once the range has really narrowed; before
  // that it would be a lone segment or a flat band, so it waits.
  const pathShown =
    answered >= PATH_FROM && !!path && pathState === "ready" && narrowed(path);
  return (
    <section
      className={styles.view}
      aria-labelledby={labelledBy ?? "level-range-title"}
      data-level-view
    >
      <div className={styles.head}>
        {numbers ? (
          <div className={styles.estimate} data-testid="level-readout">
            {title && (
              <h2 id="level-range-title" className={styles.eyebrow}>
                {title}
              </h2>
            )}
            <p className={styles.bestLabel}>Best guess</p>
            <p className={styles.best}>
              <span className={styles.bestName}>
                {gradeName(overall.level)}
              </span>
              {decimals && (
                <span className={styles.bestPoint}>{detail.point}</span>
              )}
            </p>
            <p className={styles.likely}>
              {words.likely(likely)}
              {decimals && (
                <span className={styles.likelyNumbers}>
                  {likely.range.openHigh
                    ? `${detail.from}+`
                    : `${detail.from}–${detail.to}`}
                </span>
              )}
            </p>
            <p className={styles.summary}>{words.summary(answered)}</p>
          </div>
        ) : (
          <div className={styles.estimate}>
            {title && (
              <h2 id="level-range-title" className={styles.eyebrow}>
                {title}
              </h2>
            )}
            <p className={styles.summary}>{words.unnumbered(answered, who)}</p>
          </div>
        )}
        {action && <div className={styles.action}>{action}</div>}
      </div>
      <div className={styles.areas}>
        <h3 className={styles.caption}>By area</h3>
        <LevelRows
          overall={overall}
          areas={areas}
          scale={scale}
          grade={grade}
          numbers={numbers}
          decimals={decimals}
          rowLink={rowLink}
        />
      </div>
      {pathShown && (
        <figure className={styles.pathFigure}>
          <figcaption className={styles.caption}>How it narrowed</figcaption>
          <LevelPath points={path} state={pathState} labels={numbers} />
          <Legend grade={!!grade} />
        </figure>
      )}
      {footer && <div className={styles.footer}>{footer}</div>}
    </section>
  );
}

/** Answers before the path of the estimate is drawn: two steps of five. */
const PATH_FROM = 10;
/** Grades the likely range must have narrowed by for its path to be worth
 * a chart. */
const NARROWED_BY = 0.75;
function narrowed(path: readonly PathPoint[]) {
  const width = (point: PathPoint) => {
    const [from, to] = likelyRange(point);
    return to - from;
  };
  return (
    path.length >= 3 && width(path[0]!) - width(path.at(-1)!) >= NARROWED_BY
  );
}

/**
 * Every area as an error bar on one scale, the overall estimate first and
 * larger, with the grade axis under them. The parts of `LevelRange`, for a
 * place that shows several learners on one shared scale (the class map).
 *
 * With `rowLink`, every measured row is a link that opens its area: a 44 px
 * target with a chevron, and (where a pointer hovers) a reserved line under
 * the axis that says the hovered or focused row's range in plain words, so
 * nothing moves. A row not measured yet is never a link: there is nothing
 * behind it to open.
 */
export function LevelRows({
  overall,
  overallLabel = "Overall",
  areas,
  scale,
  grade = null,
  numbers = true,
  decimals = numbers,
  wordRanges = false,
  overallEstimated = false,
  axis = true,
  axisAt = "bottom",
  readoutAt = "bottom",
  note,
  guesses = false,
  moving = false,
  rowLink,
  notStarted,
}: {
  /** Null before the first answer: the row is not measured yet. */
  overall: Estimate | null;
  /** Others on this scale are measured: an unmeasured row shows this pill
   * instead of a bar (LevelNotStarted), never a range on their scale.
   * Without it, the full-scale "?". */
  notStarted?: string;
  overallLabel?: string;
  areas: readonly LevelRangeArea[];
  scale: RangeScale;
  grade?: readonly [from: number, to: number] | null;
  numbers?: boolean;
  /** Each row's likely range in numbers, at the row's end. */
  decimals?: boolean;
  /** Those ranges in short grade words ("K–Gr 1") instead: for a parent. */
  wordRanges?: boolean;
  /** The overall estimate is a starting guess, drawn dashed. */
  overallEstimated?: boolean;
  axis?: boolean;
  /** Where the grade axis sits: over the rows, so a long stack shows its
   * scale on the first screen (the class map), or under them. */
  axisAt?: "top" | "bottom";
  /** Where the level is in a sentence: under the rows, for a pointer only, or
   * over them on every screen (a parent's), so the words come first. */
  readoutAt?: "top" | "bottom";
  /** One more sentence about the rows, under the one over them; empty, its
   * line is kept. */
  note?: string | null;
  /** A starting guess's row says its likely range too, quieter, rather than
   * a word ("Starting", "Not yet"): the dashed bar already says it's a
   * guess. A row with no estimate says nothing at its end. */
  guesses?: boolean;
  /** A lone learner's unmeasured row searches (LevelBar's `moving`); a
   * column of many stays still. */
  moving?: boolean;
  /** Each measured row opens its area. */
  rowLink?: RowLink;
}) {
  const overallArea: LevelRangeArea = {
    id: "",
    label: overallLabel,
    estimate: overall,
    estimated: overallEstimated,
  };
  // The row the pointer or focus is on, for the plain-words line.
  const [pointed, setPointed] = useState<string | null>(null);
  const interactive =
    !!rowLink && [overallArea, ...areas].some((area) => area.estimate !== null);
  const readoutArea = interactive
    ? ([overallArea, ...areas].find(
        (area) => (area.id || "overall") === pointed && area.estimate,
      ) ?? (overall ? overallArea : null))
    : null;
  // The end column says only "Not yet" or "Starting" without the range
  // numbers; with neither to say, it takes no room.
  const silent =
    !numbers ||
    (!decimals &&
      [overallArea, ...areas].every(
        (area) => area.estimate && !area.estimated,
      ));
  const bare = silent
    ? styles.rowsSilent
    : !decimals
      ? styles.rowsBare
      : wordRanges
        ? styles.rowsWords
        : "";
  const rowClass = `${styles.rows} ${bare}`;
  const point = {
    enter: (id: string) => setPointed(id),
    leave: (id: string) =>
      setPointed((current) => (current === id ? null : current)),
  };
  const axisRow = numbers && axis && (
    <div
      className={`${styles.axisRow} ${bare} ${axisAt === "top" ? styles.axisTop : ""}`}
      data-interactive={interactive ? "" : undefined}
      data-level-axis-at={axisAt}
    >
      <span />
      <LevelAxis scale={scale} />
      <span />
    </div>
  );
  const readout = interactive && numbers && readoutArea?.estimate && (
    // Reserved for the pointer: the same two lines whatever it says.
    <p
      className={styles.readout}
      data-level-readout=""
      data-at={readoutAt}
      // Each row says its own to a screen reader.
      aria-hidden="true"
    >
      <span className={styles.readoutName}>{readoutArea.label}</span>{" "}
      {plainLevel(readoutArea.estimate)}
    </p>
  );
  return (
    <>
      {readoutAt === "top" && readout}
      {note != null && (
        <p className={styles.note} data-level-note="">
          {note}
        </p>
      )}
      {axisAt === "top" && axisRow}
      <ul className={rowClass} data-interactive={interactive ? "" : undefined}>
        <AreaRow
          area={overallArea}
          scale={scale}
          grade={grade}
          numbers={numbers}
          decimals={decimals}
          wordRanges={wordRanges}
          moving={moving}
          notStarted={notStarted}
          rowLink={rowLink}
          point={point}
          guesses={guesses}
          strong
        />
        {areas.map((area) => (
          <Fragment key={area.id}>
            {area.heading && (
              <li className={styles.groupHead} data-level-group="">
                {area.heading}
              </li>
            )}
            <AreaRow
              area={area}
              scale={scale}
              grade={grade}
              numbers={numbers}
              decimals={decimals}
              wordRanges={wordRanges}
              rowLink={rowLink}
              point={point}
              guesses={guesses}
            />
          </Fragment>
        ))}
      </ul>
      {axisAt === "bottom" && axisRow}
      {readoutAt === "bottom" && readout}
    </>
  );
}

const chevron = (
  <svg className={styles.rowChevron} viewBox="0 0 16 16" aria-hidden="true">
    <path d="M6 3.5 10.5 8 6 12.5" />
  </svg>
);

function AreaRow({
  area,
  scale,
  grade,
  numbers,
  decimals,
  wordRanges = false,
  strong = false,
  moving = false,
  rowLink,
  point,
  notStarted,
  guesses = false,
}: {
  notStarted?: string;
  guesses?: boolean;
  wordRanges?: boolean;
  area: LevelRangeArea;
  scale: RangeScale;
  grade: readonly [number, number] | null;
  numbers: boolean;
  decimals: boolean;
  strong?: boolean;
  moving?: boolean;
  rowLink?: RowLink;
  point: { enter: (id: string) => void; leave: (id: string) => void };
}) {
  const rowClass = `${styles.row} ${strong ? styles.rowStrong : ""} ${area.nested ? styles.rowNested : ""}`;
  const size = strong ? "large" : "regular";
  const estimate = area.estimate;
  const range = estimate ? likelyRange(estimate) : null;
  // Where this learner is, the answer every screen gives (Pathways too).
  const where = estimate ? learnerWhere(estimate) : null;
  /** The row's likely range at its end, in grade words or the scale's
   * numbers. */
  const rangeText = (shown: readonly [number, number]) =>
    wordRanges
      ? rangeWords(shown)
      : shownGrades(shown).openHigh
        ? `${shown[0].toFixed(1)}+`
        : `${shown[0].toFixed(1)}–${shown[1].toFixed(1)}`;
  const label =
    !estimate || !range || !where
      ? `${area.label}: ${notStarted ?? words.notYet}`
      : numbers
        ? words.row(area.label, where.bestName, named(where.range))
        : words.rowUnnumbered(area.label);
  // One shape before and after the first answer, so the same bar element
  // glides from the whole scale to the estimate (CP-5 r2 #2).
  const parts = (
    <>
      <span className={styles.rowName} aria-hidden="true">
        {area.label}
      </span>
      <span className={styles.rowBar} aria-hidden="true">
        {!estimate && notStarted ? (
          <LevelNotStarted label={notStarted} size={size} />
        ) : (
          <LevelBar
            estimate={estimate}
            scale={scale}
            band={estimate ? grade : null}
            estimated={!!estimate && area.estimated}
            size={size}
            moving={!estimate && moving}
          />
        )}
      </span>
      <span
        className={styles.rowNumbers}
        aria-hidden="true"
        data-guess={guesses && area.estimated && range ? "" : undefined}
      >
        {!numbers
          ? ""
          : !estimate || !range
            ? notStarted || guesses
              ? ""
              : "Not yet"
            : area.estimated
              ? guesses
                ? rangeText(range)
                : strong
                  ? "Starting"
                  : "Not yet"
              : !decimals
                ? ""
                : rangeText(range)}
      </span>
    </>
  );
  if (!estimate)
    return (
      <li
        className={rowClass}
        data-strand={area.id || undefined}
        aria-label={label}
        data-not-started={notStarted ? "" : undefined}
      >
        {parts}
      </li>
    );
  if (rowLink) {
    const id = area.id || "overall";
    return (
      <li className={styles.rowItem} data-strand={area.id || undefined}>
        {rowLink(id, {
          className: `${rowClass} ${styles.rowLink}`,
          "aria-label": words.open(label),
          "data-level-row": id,
          onPointerEnter: () => point.enter(id),
          onPointerLeave: () => point.leave(id),
          onFocus: () => point.enter(id),
          onBlur: () => point.leave(id),
          children: (
            <>
              {parts}
              {chevron}
            </>
          ),
        })}
      </li>
    );
  }
  return (
    <li
      className={rowClass}
      data-strand={area.id || undefined}
      aria-label={label}
    >
      {parts}
    </li>
  );
}

function Legend({ grade }: { grade: boolean }) {
  return (
    <div className={styles.legend} aria-hidden="true">
      <span>
        <i className={styles.legendBand} />
        Likely range
      </span>
      <span>
        <i className={styles.legendGuess} />
        Best guess
      </span>
      {grade && (
        <span>
          <i className={styles.legendGrade} />
          Grade for age
        </span>
      )}
    </div>
  );
}

/** The whole curriculum, kindergarten to precalculus: the scale a level
 * that isn't measured yet spans. */
export const WHOLE_SCALE: RangeScale = { lo: 0, hi: 12 };

/**
 * Day 0 (docs/design/ia.md, rule 7): one centred column. One heading, the
 * level not yet measured (the whole scale, its dot searching with a "?"),
 * one promise and the premise under it, the one prominent action, and quiet
 * secondary items below. It names no grade: the first answers find it.
 */
export function LevelRangeStart({
  action,
  title = "Where you are",
  heading = 2,
  secondary,
  who,
  found = null,
}: {
  /** The one prominent action: Start practicing. */
  action?: ReactNode;
  /** The hero's one heading. */
  title?: string;
  /** The heading's level: 1 when the hero is the page. */
  heading?: 1 | 2;
  /** Quiet items under the action: the free problems left, a link. */
  secondary?: ReactNode;
  /** The learner's name when someone else reads it. */
  who?: string;
  /** The first answers came in while this hero was on screen: the same bar
   * glides from the whole scale to the estimate, in place, and the words
   * say what was found. Nothing moves (Q-201, CP-5 #5). */
  found?: { estimate: Estimate; answered: number } | null;
}) {
  const Heading = heading === 1 ? "h1" : "h2";
  const likely = found ? named(shownGrades(likelyRange(found.estimate))) : null;
  return (
    <section
      className={styles.hero}
      aria-labelledby="level-start-title"
      data-level-view
      data-level-start
      data-level-found={found ? "" : undefined}
    >
      <Heading id="level-start-title" className={styles.heroTitle}>
        {title}
      </Heading>
      <figure className={styles.heroFigure}>
        <div
          className={styles.heroBar}
          role="img"
          aria-label={
            found && likely
              ? words.foundLabel(gradeName(found.estimate.level), likely)
              : words.notYet
          }
        >
          <LevelBar
            estimate={found?.estimate ?? null}
            scale={WHOLE_SCALE}
            size="large"
            moving
          />
        </div>
        <LevelAxis scale={WHOLE_SCALE} />
      </figure>
      {/* Both sets of words share one cell, so the change between them
          moves nothing. */}
      <div className={styles.heroWords}>
        <div className={styles.heroWordsSet} aria-hidden={!!found || undefined}>
          <p className={styles.heroBody}>{words.find(who)}</p>
          <p className={styles.heroPremise}>{words.premise(who)}</p>
        </div>
        {/* The words before the first answer stay, hidden, holding the
            cell: what was found is never longer. */}
        {found && likely && (
          <div className={styles.heroWordsSet} data-found-words>
            <p className={styles.heroBody}>
              {words.found(gradeName(found.estimate.level), likely)}
            </p>
            <p className={styles.heroPremise}>
              {words.answeredSoFar(found.answered)}
            </p>
          </div>
        )}
      </div>
      {action && <div className={styles.heroAction}>{action}</div>}
      {secondary && <div className={styles.heroSecondary}>{secondary}</div>}
    </section>
  );
}
