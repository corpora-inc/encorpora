import { equalAddendsScene } from "../math/equal-addends-practice";
import { readFileSync } from "node:fs";
import { shapeComposerScene } from "../math/shape-composer-scene";
import { pegBoardScene } from "../math/peg-board-scene";
import React, { type ReactNode } from "react";
import { Figure } from "../web/Figure";
import type { GeneratedProblem } from "../math/contracts";
import { answerText } from "../math/selection-response";
import { plotPoints, pointPlotScene } from "../math/point-plot";
import { LinePlotBuildDrawing } from "../web/LinePlotBuildInput";
import { counterBuilderScene } from "../math/counter-objects";
import {
  trendLineScene,
  trendPoints,
  throughTrendPoints,
} from "../math/trend-line-fit";
import {
  cardRows,
  draftChoices,
  type MultiPartChoiceResponse,
} from "../math/multi-part-choice";
import {
  figureChoiceName,
  figureOptionLetters,
  PRINT_OPTION_BOX,
  type FigureChoiceResponse,
} from "../math/figure-choice";
import {
  draftRows,
  fieldText,
  numberTex,
  powerBase,
  powerTex,
  rowShape,
  rowText,
  type StructuredWorkResponse,
} from "../math/structured-work";
import { SceneFigure } from "../web/scene/SceneFigure";
import { LEGIBLE_PX } from "../web/scene/SceneSvg";
import { layoutScene, type Scene } from "../math/scene";
import { isPorted, legacyScene } from "../math/scene/legacy";
import { PrintMathText, printMathStyles } from "./PrintMathText";

/** One printed exercise, shared by lesson workbooks and workbooks for a learner: the
 * prompt, its figure and the paper form of its response. Solutions show the
 * worked steps and answer; otherwise `workspace` (ruled lines by default)
 * gives room to work. Lesson editions depend on this markup byte for byte. */

/** Figure options on paper: lettered small figures, two across. The
 * solutions ring the correct figure and tick its letter. */
function PrintFigureChoice({
  response,
  answer,
}: {
  response: FigureChoiceResponse;
  answer?: string;
}) {
  return (
    <div className="print-figures">
      {response.options.map((option, i) => (
        <div
          key={option.id}
          className={
            option.id === answer
              ? "print-figure print-figure--answer"
              : "print-figure"
          }
        >
          <span className="print-figure-letter">
            {option.id === answer ? "☑ " : ""}
            {figureOptionLetters[i]}
          </span>
          <SceneFigure
            medium="print"
            scene={{
              ...option.scene,
              width: Math.min(
                option.scene.width ?? 360,
                PRINT_OPTION_BOX.width,
              ),
            }}
            maxHeight={PRINT_OPTION_BOX.maxHeight}
          />
        </div>
      ))}
    </div>
  );
}
/** The line plot to mark draws no wider than its view box on paper; its
 * smallest labels are 14 view-box units. */
const LINE_PLOT_DRAWING = { width: 360, floor: LEGIBLE_PX / 14 };
/** A figure's width on paper, and the fraction of it that keeps its
 * smallest label at LEGIBLE_PX: side by side, it narrows no further. */
type PrintSize = { width: number; floor: number };
const printWidth = ({ width, floor }: PrintSize) =>
  ({
    "--print-width": width,
    "--print-floor": Math.min(1, floor),
  }) as React.CSSProperties;
/** A scene as SceneFigure lays it out, measured as SceneSvg does. */
function sceneSize(scene: Scene, reveal = false): PrintSize {
  const layout = layoutScene(scene, { reveal });
  const smallest = Math.min(
    ...layout.items.flatMap((d) =>
      d.k === "text" ? d.t.runs.map((r) => r.size) : [],
    ),
  );
  // Without labels, half its width still shows the drawing plainly.
  return {
    width: layout.width,
    floor: Number.isFinite(smallest) ? LEGIBLE_PX / smallest : 0.5,
  };
}
type ProblemFigure = NonNullable<GeneratedProblem["public"]["figure"]>;
/** A problem figure as a scene, where it is one or is ported to one. */
const figureScene = (figure: ProblemFigure): Scene | null =>
  figure.kind === "scene"
    ? figure.scene
    : isPorted(figure)
      ? legacyScene(figure)
      : null;
/** A problem figure on paper: a scene's layout, else a legacy figure at the
 * column's figure width, which never narrows. */
function figureSize(figure: ProblemFigure): PrintSize {
  const scene = figureScene(figure);
  return scene ? sceneSize(scene) : { width: 480, floor: 1 };
}
/** A scene figure taller than it is wide. */
function portraitFigure(figure: ProblemFigure): boolean {
  const scene = figureScene(figure);
  if (!scene) return false;
  const { width, height } = layoutScene(scene, { reveal: false });
  return height > width;
}
/** A worked list can replace repeated choices only when it quotes every label in order. */
// A stacked fraction needs room above and below inside its border.
const printBox = {
  display: "inline-block",
  minWidth: "40px",
  minHeight: "1.5em",
  margin: "0 4px",
  padding: "0.2em 6px",
  boxSizing: "border-box",
  border: "1.5px solid #18332f",
  borderRadius: "6px",
  textAlign: "center",
  verticalAlign: "middle",
  lineHeight: 1.5,
} as const;
// Cards in a row share one size: the row is a grid of equal columns that
// stretch to the tallest card, and a stacked fraction gets room above and
// below inside its border.
const printCardRow = {
  display: "inline-grid",
  gridAutoFlow: "column",
  gridAutoColumns: "1fr",
  gap: "8px",
  margin: "2px 8px",
  verticalAlign: "middle",
} as const;
const printCard = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: "2.2em",
  padding: "0.3em 10px",
  border: "1px solid #6f8a85",
  borderRadius: "6px",
  lineHeight: 1.4,
  boxSizing: "border-box",
} as const;
/** A multi-part item on paper: the sentence, table or slots with a box per
 * option, or an equation with empty boxes over its cards. Solutions tick the
 * correct box in each part, or write each card in its box. */
function PrintMultiPart({
  response,
  answer,
  drawnBoxes = false,
}: {
  response: MultiPartChoiceResponse;
  answer?: string;
  /** Workbooks: drawn boxes in an aligned grid of options. Lesson
   * editions print glyph boxes (a shared option bank is lettered in both). */
  drawnBoxes?: boolean;
}) {
  const key = answer ? draftChoices(response, answer) : {};
  const box = (blankId: string, optionId: string): ReactNode =>
    drawnBoxes ? (
      <span
        className={
          key[blankId] === optionId
            ? "print-check print-check--on"
            : "print-check"
        }
        aria-hidden="true"
      />
    ) : key[blankId] === optionId ? (
      "☑"
    ) : (
      "☐"
    );
  const number = (blankId: string) =>
    response.blanks.findIndex((b) => b.id === blankId) + 1;
  const sentenceText = (text: string, i: number) =>
    text.split(/\s*\n\s*/).map((line, j) => (
      <span key={`${i}-${j}`}>
        {j > 0 && <br />}
        {line && <PrintMathText text={line} />}
      </span>
    ));
  const sentence = response.layout === "inline" && response.sentence && (
    <p className="print-sentence">
      {response.sentence.map((part, i) =>
        "text" in part ? (
          sentenceText(part.text, i)
        ) : (
          <span key={i} className="print-blank">
            ({number(part.blank)})
          </span>
        ),
      )}
    </p>
  );
  // Long options shared by every blank (put statements in order) print once,
  // lettered, with a box per blank for the letter. Repeating five sentences
  // under each of five steps made one problem taller than a page.
  const bank = sharedOptionBank(response);
  if (bank)
    return (
      <>
        {sentence}
        <ol type="A" className="print-bank">
          {bank.map((o) => (
            <li key={o.id}>
              <PrintMathText text={o.label} />
            </li>
          ))}
        </ol>
        <ol className="print-parts print-parts--letters">
          {response.blanks.map((b) => {
            const picked = bank.findIndex((o) => o.id === key[b.id]);
            return (
              <li key={b.id}>
                <span className="print-part-label">
                  <PrintMathText
                    text={b.label.charAt(0).toUpperCase() + b.label.slice(1)}
                  />
                </span>
                <span className="print-letter-box" aria-hidden="true">
                  {picked >= 0 ? optionLetters[picked] : ""}
                </span>
              </li>
            );
          })}
        </ol>
      </>
    );
  if (response.layout === "table") {
    const columns = response.blanks[0]!.options;
    return (
      <table className="print-match">
        <thead>
          <tr>
            <th scope="col">{response.rowHeader ?? ""}</th>
            {columns.map((c) => (
              <th scope="col" key={c.id}>
                <PrintMathText text={c.label} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {response.blanks.map((b) => (
            <tr key={b.id}>
              <th scope="row">
                <PrintMathText text={b.label} />
              </th>
              {columns.map((c) => (
                <td key={c.id}>{box(b.id, c.id)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  if (response.layout === "cards") {
    // Styled inline: the shared publication stylesheet stays unchanged.
    const rows = cardRows(response);
    return (
      <>
        <p
          className="print-sentence"
          style={{ textAlign: "center", fontSize: "13pt" }}
        >
          {(response.sentence ?? []).map((part, i) => {
            if ("text" in part) return sentenceText(part.text, i);
            const blank = response.blanks.find((b) => b.id === part.blank)!;
            const placed = blank.options.find((o) => o.id === key[blank.id]);
            return (
              <span key={i} className="print-box" style={printBox}>
                {placed ? <PrintMathText text={placed.label} /> : "\u00a0"}
              </span>
            );
          })}
        </p>
        {!answer && (
          <p className="print-tray" style={{ textAlign: "center" }}>
            {rows.map((row, r) => (
              <span key={r} className="print-card-row" style={printCardRow}>
                {row.options.map((o) => (
                  <span key={o.id} className="print-card" style={printCard}>
                    <PrintMathText text={o.label} />
                  </span>
                ))}
              </span>
            ))}
            <br />
            {response.reuse
              ? "A card can fill more than one box."
              : "Each card fills one box."}
          </p>
        )}
      </>
    );
  }
  return (
    <>
      {sentence}
      {drawnBoxes ? (
        <ol className="print-parts print-parts--grid">
          {response.blanks.map((b) => (
            <li key={b.id}>
              <span className="print-part-label">
                <PrintMathText
                  text={b.label.charAt(0).toUpperCase() + b.label.slice(1)}
                />
              </span>
              <span
                className={`print-part-options print-part-options--${optionColumns(b.options.map((o) => o.label))}`}
              >
                {b.options.map((o) => (
                  <span key={o.id} className="print-part-option">
                    {box(b.id, o.id)}
                    <span className="print-part-text">
                      <PrintMathText text={o.label} />
                    </span>
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <ol className="print-parts print-choices">
          {response.blanks.map((b) => (
            <li key={b.id}>
              <PrintMathText
                text={b.label.charAt(0).toUpperCase() + b.label.slice(1)}
              />
              :{" "}
              {b.options.map((o) => (
                <span key={o.id} className="print-part-option">
                  {box(b.id, o.id)} <PrintMathText text={o.label} />
                </span>
              ))}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
const optionLetters = "ABCDEFGHIJ";
/** The options every blank of a slots or inline multi-part item shares, when
 * they are too long to sit across a line (`optionColumns` 1) and there are at
 * least three blanks: a workbook prints them once as a lettered bank. Null
 * otherwise. */
export function sharedOptionBank(
  response: MultiPartChoiceResponse,
): MultiPartChoiceResponse["blanks"][number]["options"] | null {
  if (response.layout === "table" || response.layout === "cards") return null;
  const [first, ...rest] = response.blanks;
  if (!first || rest.length < 2) return null;
  if (first.options.length > optionLetters.length) return null;
  const same = rest.every(
    (b) =>
      b.options.length === first.options.length &&
      b.options.every(
        (o, i) =>
          o.id === first.options[i]!.id && o.label === first.options[i]!.label,
      ),
  );
  if (!same || optionColumns(first.options.map((o) => o.label)) !== 1)
    return null;
  return first.options;
}
/** Options of one printed blank: four across when every label is short, two
 * when they fit half a column, otherwise one per line. */
function optionColumns(labels: string[]): 1 | 2 | 4 {
  const longest = Math.max(
    ...labels.map(
      (l) =>
        l
          .replace(/\\(frac|dfrac)\{([^}]*)\}\{([^}]*)\}/g, "$2/$3")
          .replace(/\\[a-zA-Z]+|[{}$^_]/g, "").length,
    ),
  );
  return longest <= 7 ? 4 : longest <= 18 ? 2 : 1;
}
/** Structured work on paper. The workbook prints every step with blank
 * lines for the learner's fields (and the banks to choose from, lettered);
 * an ordering prints its steps lettered with blanks for the order. The
 * solutions print the worked steps from the answer key. */
function PrintStructuredWork({
  response: r,
  answer,
}: {
  response: StructuredWorkResponse;
  answer?: string;
}) {
  const head = (
    <>
      {r.start && (
        <p className="print-work-start">
          <strong>Start:</strong> <PrintMathText text={r.start} />
        </p>
      )}
    </>
  );
  const goal = r.goal ? (
    <p className="print-work-start">
      <strong>Prove:</strong> <PrintMathText text={r.goal} />
    </p>
  ) : null;
  if (r.mode === "order") {
    if (!answer)
      return (
        <>
          {head}
          <ol type="A" className="print-work-order">
            {r.rows.map((row) => (
              <li key={row.id}>
                <PrintMathText text={rowText(r, row, [])} />
              </li>
            ))}
          </ol>
          {goal}
          <p className="print-work-order-line">
            Order:{" "}
            {r.rows.map((row) => (
              <span
                key={row.id}
                className="print-work-blank print-work-blank--short"
              />
            ))}
          </p>
        </>
      );
    const order = JSON.parse(answer) as string[];
    return (
      <>
        {head}
        <ol className="print-work-order">
          {order.map((id) => {
            const row = r.rows.find((x) => x.id === id)!;
            return (
              <li key={id}>
                <PrintMathText text={rowText(r, row, [])} />
              </li>
            );
          })}
        </ol>
        {goal}
      </>
    );
  }
  const values = answer ? draftRows(r, answer) : null;
  const count = values ? values.length : r.open ? r.open.max : r.rows.length;
  const shapes = Array.from({ length: count }, (_, i) => rowShape(r, i));
  const labeled = shapes.some((row) => row.label);
  const columns = shapes[0]!.fields.map((f) => f.label);
  // A labeled step's boxes stand under one heading, "Answer": it spans the
  // widest step, and a step with fewer boxes fills the rest of its line.
  const boxes = (row: (typeof shapes)[number]) =>
    row.fields.filter((f, j) => !(j > 0 && powerBase(row.fields[j - 1]!, f)))
      .length;
  const widest = Math.max(...shapes.map(boxes));
  const spread = (row: (typeof shapes)[number], j: number) => {
    const spare = widest - boxes(row);
    const last = !row.fields
      .slice(j + 1)
      .some((f, k) => !powerBase(row.fields[j + k]!, f));
    return labeled && last && spare ? 1 + spare : undefined;
  };
  // Boxes that stand for different things say so, as in the app.
  const captioned = (row: (typeof shapes)[number]) =>
    labeled && new Set(row.fields.map((f) => f.label)).size > 1;
  const banks = r.banks.filter((b) =>
    shapes.some((row) =>
      row.fields.some(
        (f) => f.kind === "choice" && f.bank === b.id && f.given === undefined,
      ),
    ),
  );
  return (
    <>
      {head}
      <table className="print-work">
        <thead>
          <tr>
            <th scope="col">{r.layout === "proof" ? "Line" : "Step"}</th>
            {labeled ? (
              <th scope="col">Find</th>
            ) : (
              columns.map((c) => (
                <th scope="col" key={c}>
                  {c}
                </th>
              ))
            )}
            {labeled && (
              <th scope="col" colSpan={widest > 1 ? widest : undefined}>
                Answer
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {shapes.map((row, i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              {labeled && (
                <td>
                  <PrintMathText text={row.label ?? ""} />
                </td>
              )}
              {row.fields.map((f, j) => {
                // A power's exponent prints inside its coefficient's cell.
                if (j > 0 && powerBase(row.fields[j - 1]!, f)) return null;
                const next = row.fields[j + 1];
                const base = powerBase(f, next);
                const shown = (field: typeof f, k: number) =>
                  field.given ?? values?.[i]?.[k] ?? "";
                if (base && next) {
                  const a = shown(f, j);
                  const n = shown(next, j + 1);
                  return (
                    <td key={j} colSpan={labeled ? spread(row, j) : 2}>
                      {a && n ? (
                        <PrintMathText text={powerTex(a, base, n)} />
                      ) : (
                        // Coefficient × base, with the exponent's blank
                        // raised where the exponent is written.
                        <span className="print-work-power">
                          {a ? (
                            <PrintMathText text={`$${numberTex(a)}$`} />
                          ) : (
                            <span className="print-work-blank print-work-blank--short" />
                          )}
                          {` × ${base}`}
                          <sup>
                            {n ? (
                              <PrintMathText text={`$${numberTex(n)}$`} />
                            ) : (
                              <span className="print-work-blank print-work-blank--power" />
                            )}
                          </sup>
                        </span>
                      )}
                    </td>
                  );
                }
                return (
                  <td key={j} colSpan={spread(row, j)}>
                    {captioned(row) && !values && f.given === undefined && (
                      <span className="print-work-caption">
                        <PrintMathText text={f.label} />
                      </span>
                    )}
                    {f.given !== undefined || values ? (
                      <PrintMathText
                        text={fieldText(r, f, values?.[i]?.[j] ?? "")}
                      />
                    ) : f.kind === "choice" ? (
                      <span className="print-work-blank print-work-blank--short" />
                    ) : (
                      <span className="print-work-blank" />
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {goal}
      {!answer &&
        banks.map((b) => (
          <div key={b.id} className="print-work-bank">
            <strong>{b.label}s to choose from</strong>
            <ol type="a">
              {b.options.map((o) => (
                <li key={o.id}>
                  <PrintMathText text={o.label} />
                </li>
              ))}
            </ol>
          </div>
        ))}
    </>
  );
}
function explanationsQuoteEveryOption(problem: GeneratedProblem): boolean {
  const response = problem.public.response;
  return (
    response.kind === "multi-select" &&
    problem.explanation.length === response.options.length &&
    response.options.every((option, index) =>
      problem.explanation[index]?.startsWith(`“${option.label}” `),
    )
  );
}

export function PrintExerciseBody({
  number,
  problem,
  solutions,
  workspace,
  numberLabel,
  drawnBoxes = false,
  questionHeading: Question = "h2",
}: {
  number: number;
  problem: GeneratedProblem;
  solutions: boolean;
  workspace?: ReactNode;
  /** Replaces the default "7. " prefix; lesson editions never pass it. */
  numberLabel?: ReactNode;
  /** Drawn checkboxes in an aligned grid for multi-part items (daily
   * workbooks); lesson editions never pass it. */
  drawnBoxes?: boolean;
  /** The question's heading level: a page that puts problems under its
   * own section heading (the open library) passes "h3", or "h4" under a
   * section's own heading (a worksheet page's sample workbook). */
  questionHeading?: "h2" | "h3" | "h4";
}) {
  const figure = problem.public.figure && (
    <Figure figure={problem.public.figure} />
  );
  // A response drawn on paper: the grid to plot on, or the line plot to mark
  // (the solutions draw the answer on it).
  const grid =
    problem.public.response.kind === "point-plot"
      ? pointPlotScene(problem.public.response, {
          answer: solutions ? plotPoints(problem.answer) : undefined,
        })
      : null;
  const drawing = grid ? (
    <SceneFigure medium="print" reveal scene={grid} />
  ) : problem.public.response.kind === "line-plot-build" ? (
    <figure>
      <LinePlotBuildDrawing
        response={problem.public.response}
        value={solutions ? problem.answer : '{"counts":{}}'}
      />
      <figcaption>{problem.public.response.axis.unit}</figcaption>
    </figure>
  ) : null;
  // A table of boxes under a portrait figure (five rulers to read, then a
  // count at each length) stood taller than a printed page; beside it, the
  // two fit, as a figure and a drawn response do.
  const response = problem.public.response;
  const tableBeside =
    !drawing &&
    !!problem.public.figure &&
    response.kind === "multi-part-choice" &&
    response.layout === "table" &&
    portraitFigure(problem.public.figure);
  const multiPart = response.kind === "multi-part-choice" && (
    <PrintMultiPart
      response={response}
      answer={solutions ? problem.answer : undefined}
      drawnBoxes={drawnBoxes}
    />
  );
  // The question: prompt, figure and the paper form of the response. It
  // prints on one page (publicationCss); in solutions it is one box, so the
  // explanation after it may flow on.
  const question = (
    <>
      <Question>
        {numberLabel ?? <>{number}. </>}
        <PrintMathText text={problem.public.prompt} />
      </Question>
      {figure && drawing ? (
        // Side by side; stacked, the prompt's figure and the drawing stood
        // taller than a printed page. Each is given its own width, and both
        // narrow by the same factor when the two are wider than the column
        // (publicationCss). Daily workbooks stack them as before.
        <div className="print-figure-pair">
          <div style={printWidth(figureSize(problem.public.figure!))}>
            {figure}
          </div>
          <div
            style={printWidth(grid ? sceneSize(grid, true) : LINE_PLOT_DRAWING)}
          >
            {drawing}
          </div>
        </div>
      ) : tableBeside ? (
        <div className="print-figure-pair">
          <div style={printWidth(figureSize(problem.public.figure!))}>
            {figure}
          </div>
          <div className="print-pair-response">{multiPart}</div>
        </div>
      ) : (
        (figure ?? drawing)
      )}
      {problem.public.response.kind === "equal-addends" && (
        <>
          {solutions || problem.public.response.mode === "given" ? (
            <SceneFigure
              medium="print"
              reveal
              scene={equalAddendsScene(
                problem.public.response.thing,
                solutions
                  ? JSON.parse(problem.answer).rows
                  : problem.public.response.rows!,
                solutions
                  ? JSON.parse(problem.answer).columns
                  : problem.public.response.columns!,
              )}
            />
          ) : (
            <p>Draw the rows and columns here: ____________________</p>
          )}
          {!solutions && (
            <p>Addition sentence: ____________________________________</p>
          )}
        </>
      )}
      {problem.public.response.kind === "peg-board" && (
        <SceneFigure
          medium="print"
          reveal
          scene={pegBoardScene(
            problem.public.response,
            solutions ? problem.answer : undefined,
          )}
        />
      )}
      {problem.public.response.kind === "trend-line-fit" && (
        <SceneFigure
          medium="print"
          reveal
          scene={trendLineScene(problem.public.response, {
            line: solutions
              ? throughTrendPoints(
                  trendPoints(problem.public.response, problem.answer)!,
                )
              : undefined,
            distances: solutions,
          })}
        />
      )}
      {problem.public.response.kind === "counter-builder" && (
        <>
          <SceneFigure
            medium="print"
            reveal
            scene={counterBuilderScene(
              problem.public.response,
              solutions ? problem.answer : undefined,
            )}
          />
          {!solutions && (
            <p>
              Number sentence: ____ &nbsp; ____ &nbsp; ____ &nbsp; = &nbsp; ____
            </p>
          )}
        </>
      )}
      {problem.public.response.kind === "shape-composer" && (
        <div className="print-shape-composer">
          {problem.public.response.stages.map((stage, i) => {
            const response = {
              ...problem.public.response,
              stages: [stage],
            } as import("../math/shape-composer").ShapeComposerResponse;
            return (
              <div key={i}>
                <p>
                  {problem.public.response.kind === "shape-composer" &&
                  problem.public.response.stages.length > 1
                    ? `Shape ${i + 1}. `
                    : ""}
                  {stage.prompt}
                </p>
                <SceneFigure
                  medium="print"
                  reveal
                  scene={shapeComposerScene(
                    response,
                    solutions
                      ? JSON.stringify([JSON.parse(problem.answer)[i]])
                      : undefined,
                  )}
                />
              </div>
            );
          })}
        </div>
      )}
      {!tableBeside && multiPart}
      {problem.public.response.kind === "structured-work" && (
        <PrintStructuredWork
          response={problem.public.response}
          answer={solutions ? problem.answer : undefined}
        />
      )}
      {problem.public.response.kind === "figure-choice" && (
        <PrintFigureChoice
          response={problem.public.response}
          answer={solutions ? problem.answer : undefined}
        />
      )}
      {(problem.public.response.kind === "choice" ||
        problem.public.response.kind === "multi-select") &&
        !(solutions && explanationsQuoteEveryOption(problem)) && (
          <ol type="A" className="print-choices">
            {problem.public.response.options.map((option) => (
              <li key={option.id}>
                <PrintMathText text={option.label} />
              </li>
            ))}
          </ol>
        )}
    </>
  );
  return (
    <>
      {solutions ? <div className="print-question">{question}</div> : question}
      {solutions ? (
        <>
          <ol type={explanationsQuoteEveryOption(problem) ? "A" : undefined}>
            {problem.explanation.map((s, j) => (
              <li key={j}>
                <PrintMathText text={s} />
              </li>
            ))}
          </ol>
          <p>
            <strong>
              Answer:{" "}
              {problem.public.response.kind === "figure-choice" &&
                `${figureChoiceName(problem.public.response, problem.answer)}. `}
              <PrintMathText
                text={answerText(problem.public.response, problem.answer)}
              />
            </strong>
          </p>
        </>
      ) : (
        (workspace ?? (
          <div className="writing" aria-label="Space to show your work" />
        ))
      )}
    </>
  );
}

/** Print pages use the light color roles: figures paint with role tokens. */
let tokens: string | undefined;
export function printTokens() {
  tokens ??=
    /:root\s*\{[^}]*\}/.exec(
      readFileSync(new URL("../web/ui/tokens.css", import.meta.url), "utf8"),
    )?.[0] ?? "";
  return tokens;
}
/** The app theme's figure rules (fills, outlines, base-ten blocks, scale
 * labels): every top-level rule whose selectors all start with `.figure`.
 * Some figures paint by class rather than inline, so paper needs them too. */
let figureRules: string | undefined;
export function printFigureCss() {
  if (figureRules !== undefined) return figureRules;
  const css = readFileSync(
    new URL("../web/theme.css", import.meta.url),
    "utf8",
  ).replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === "{") {
      if (depth === 0) start = css.lastIndexOf("}", i) + 1;
      depth++;
    } else if (css[i] === "}" && --depth === 0) {
      const rule = css.slice(start, i + 1).trim();
      const selectors = rule.slice(0, rule.indexOf("{")).split(",");
      if (selectors.every((s) => /^\.figure\b/.test(s.trim())))
        rules.push(rule);
    }
  }
  if (!rules.length) throw new Error("theme.css has no figure rules");
  figureRules = rules.join("\n");
  return figureRules;
}
/** Page styles of printed lessons and their exercises. */
// A reference example may span pages. Its question, figure and choices stay
// together, each explanation step stays intact, and the final step keeps its answer.
// A solution's answer line has the steps' top padding: a stacked fraction in
// it rises above the line, and at the top of a page it painted into the
// margin of the page before.
export const publicationCss = `@page{margin:18mm}:root{--scene-sans:Arial,Helvetica,sans-serif}body{font-family:Arial,sans-serif;color:#18332f;line-height:1.55;font-size:10.5pt}header{display:flex;justify-content:space-between;font-size:9pt;letter-spacing:1.3px;border-bottom:1px solid #abc;padding-bottom:10px}h1{font-family:Georgia,serif;font-size:27pt;line-height:1.2;margin:24px 0 8px}h2{font-size:12.5pt;line-height:1.5}h2,h3{break-after:avoid}p,li{orphans:3;widows:3}li{margin:3px 0}section{margin:20px 0}.keep-together{break-inside:avoid}.reference-lesson [data-lesson-stage="watch"] ul,.reference-lesson [data-lesson-stage="watch"] li{break-inside:avoid}.publication-kind{font-size:10pt;letter-spacing:1px;margin:0 0 20px;color:#47635d}.example{padding:22px;border:1px solid #9ab;break-inside:auto}.example>h2{margin-top:0}.example>h2,.example>p:not(.worked-answer),.example>.figure,.example>.figure-text-cap,.example>.worked-example-choices{break-inside:avoid;break-after:avoid}.example>.figure-text-cap{display:block!important}.example>ol>li,.example>.worked-answer{break-inside:avoid}.example>ol>li:last-child{break-after:avoid}.example>.worked-answer{break-before:avoid}.example>ol>li,.exercise>ol:not(.print-choices)>li{margin:0;padding:5px 0;line-height:1.6}.worked-answer{border-top:1px solid #ccd;padding-top:14px;margin:16px 0 0}.representation>.print-question{break-after:avoid}.exercise{break-inside:avoid;border-bottom:1px solid #ccd;padding-top:1px;padding-bottom:15px}.exercise--solutions{break-inside:auto}.exercise--solutions>.print-question{break-after:avoid}.exercise--solutions>ol:not(.print-choices)>li,.exercise--solutions>p:last-child{break-inside:avoid}.exercise--solutions>ol:not(.print-choices)>li:last-child{break-after:avoid}.exercise--solutions>p:last-child{break-before:avoid;padding-top:5px}${printMathStyles}.figure{display:block;width:480px;max-width:100%;max-height:400px;margin:15px auto}.figure text{fill:#183e3a;font:18px Arial}.dataset{display:flex;gap:20px;justify-content:center;font-size:18pt}.print-choices{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:32px;padding-left:24px;line-height:1.8;row-gap:2px}.figure[data-kind="coordinate-plane"]{width:320px;height:300px;max-height:none}.print-match{border-collapse:collapse;margin:12px 0;break-inside:avoid}.print-match th,.print-match td{border:1px solid #9ab;padding:6px 12px;text-align:center}.print-match tbody th{text-align:left;font-weight:normal}.print-sentence{line-height:2}.print-blank{display:inline-block;min-width:64px;border-bottom:1px solid #18332f;text-align:center;margin:0 4px}.print-parts{display:block;padding-left:24px;line-height:1.6}.print-part-option{display:inline-block;margin-right:18px;white-space:nowrap}.print-figures{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px 18px;margin:12px 0;break-inside:avoid}.print-figure{border:1px solid #9ab;border-radius:8px;padding:6px 10px 8px;break-inside:avoid}.print-figure--answer{border:2.5px solid #18332f}.print-figure-letter{font-weight:bold;font-size:11pt}.print-figure .figure{width:100%;max-height:none;margin:4px auto 0}.print-bank{padding-left:24px;line-height:1.5;margin:8px 0}.print-bank>li{margin:0 0 3px}.print-bank>li::marker{font-weight:bold}.print-parts--letters{list-style:none;display:flex;flex-wrap:wrap;gap:8px 22px;margin:8px 0;padding:0}.print-parts--letters>li{display:flex;align-items:center;gap:7px;margin:0}.print-letter-box{display:inline-grid;place-items:center;width:28px;height:28px;border:1.5px solid #18332f;border-radius:6px;box-sizing:border-box;font-weight:bold}.print-work{border-collapse:collapse;margin:10px 0;width:100%;break-inside:avoid}.print-work th,.print-work td{border:1px solid #9ab;padding:4px 8px;text-align:left;vertical-align:top;line-height:1.4}.print-work th{font-size:9pt}.print-work td:first-child{width:28px;text-align:center}.print-work-blank{display:inline-block;width:100%;min-width:120px;height:20px;border-bottom:1px solid #18332f}.print-work-blank--short{width:56px;min-width:56px;margin:0 6px}.print-work-caption{display:block;font-size:8.5pt;line-height:1.25}.print-work-power{white-space:nowrap}.print-work-power sup{font-size:.8em}.print-work-blank--power{width:28px;min-width:28px;height:.9em;margin:0 2px;vertical-align:.5em}.print-work-start{margin:6px 0}.print-work-order{line-height:1.8}.print-work-order-line{margin-top:8px}.print-work-bank{font-size:9.5pt;margin:6px 0;break-inside:avoid}.print-work-bank ol{columns:2;column-gap:24px;margin:4px 0}.writing{height:75px;background:repeating-linear-gradient(white,white 24px,#ddd 25px)}footer{break-before:avoid;break-inside:avoid;font-size:8pt;margin-top:18px;color:#567;border-top:1px solid #ccd;padding-top:10px}`;

/** Lesson editions: every printed problem fits one page. A workbook
 * exercise, and the question box of a solution or representation, is a
 * column no taller than 243 mm (a Letter page less its margins, the shorter
 * paper). When its parts are taller, the ruled workspace gives up nearly all
 * of the room (down to one line) and scene figures the rest, never below
 * the height that keeps their smallest label at the legible 12 px (9 pt,
 * the smallest problem text these styles print). A prompt figure beside a
 * drawn response shares the line by width, narrowing no further than that
 * same floor; a portrait figure keeps its width beside a table of boxes,
 * which takes its own. A display equation keeps its outer spacing but holds
 * most of it as padding: a tall fraction or matrix rises above its block, and
 * at the top of a page a margin is dropped, so the numerator printed in the
 * previous page's margin. Daily workbooks lay out their own fixed sheets and
 * do not load this. */
export const printFitCss = `.exercise:not(.exercise--solutions),.print-question{display:flex;flex-direction:column;box-sizing:border-box;max-height:243mm;break-inside:avoid}.exercise:not(.exercise--solutions)>*,.print-question>*{flex-shrink:0}.exercise>*+*,.print-question>*+*{margin-top:0}.exercise>.scene-figure,.print-question>.scene-figure{flex-shrink:1;min-height:var(--scene-legible-height)}.exercise>.writing{flex-shrink:100;min-height:25px}.print-figure-pair{display:flex;justify-content:center;align-items:flex-start;gap:16px;margin:15px 0}.print-figure-pair>div{flex:var(--print-width) var(--print-width) 0px;max-width:calc(var(--print-width) * 1px);min-width:calc(var(--print-width) * var(--print-floor) * 1px)}.print-figure-pair>.print-pair-response{flex:0 1 auto;max-width:none;min-width:0}.print-figure-pair .figure,.print-figure-pair figure{width:100%;margin:0}.line-build-drawing{max-width:${LINE_PLOT_DRAWING.width}px!important}.math-display{padding:.5em 0;margin:.15em 0}`;
