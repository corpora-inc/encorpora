import { Fragment } from "react";
import katex from "katex";
import { segments } from "../content/math-segments";
import { trailingDisplayMath } from "../content/prompt-structure";
import { DisplayMath } from "../content/DisplayMath";
import { linkProse } from "../glossary/scan";
import type { TermId } from "../glossary/types";
import { LibraryTerm, useTermLinks } from "./term-links";

/*
 * A worked example's text as a page reads it: the app's own split of prose
 * from mathematics (content/math-segments.ts, what MathText typesets in the
 * lesson a learner opens), set by KaTeX at build time in the library's
 * markup (`print-math`, as PrintMathText sets it). The app's split reads
 * mixed numbers ("2 5/8") and `$…$` TeX alike; the print split does not.
 */

/** A fraction, mixed number or blank written as plain text: `3/4`,
 * `(1)/18`, `18/(2)`. Shown outside mathematics, it reads raw. */
export const RAW_MATH =
  /(?:^|[^\w./?])\d+\s*\/\s*\d+(?![\w/])|\(\d+\)\s*\/|\/\s*\(\d+\)/;

/** Pieces of `text` that would still read raw: plain text that holds a
 * fraction or a blank's number. Empty when it all reads. */
export function rawMath(text: string): string[] {
  const display = trailingDisplayMath(text);
  const prose = display ? display.lead : text;
  return segments(prose)
    .filter((segment) => !segment.math && RAW_MATH.test(segment.text))
    .map((segment) => segment.text.trim());
}

/** The app's blank, an empty box (content/math-segments.ts `toTex`). */
const BOX = "\\boxed{\\phantom{0}}";
/** A fraction's part: a whole number or a blank. */
const PART = `(\\d+|${BOX.replace(/[\\{}]/g, "\\$&")})`;
const BLANK_FRACTION = new RegExp(`${PART}\\/${PART}`, "g");

/** A fraction with a blank for a part (`□/18`) stays on one line in the
 * app's split; a page stacks it, as it stacks every other fraction. */
export function stackBlanks(source: string): string {
  return source.replace(BLANK_FRACTION, (fraction, top: string, bottom: string) =>
    top === BOX || bottom === BOX ? `\\frac{${top}}{${bottom}}` : fraction,
  );
}

/** A blank's MathML as a screen reader should say it: "blank", not the
 * hidden 0 that sizes its box. */
const BLANK_MATHML =
  /<menclose notation="box">(?:<mstyle[^>]*>)*<mphantom><mn>0<\/mn><\/mphantom>(?:<\/mstyle>)*<\/menclose>/g;

const rendered = new Map<string, string | null>();
function tex(source: string): string | null {
  let html = rendered.get(source);
  if (html !== undefined) return html;
  try {
    html = katex.renderToString(`\\displaystyle ${source}`, {
      output: "htmlAndMathml",
      throwOnError: true,
      trust: false,
    }).replace(BLANK_MATHML, "<mtext>blank</mtext>");
  } catch (error) {
    console.warn("AMP library: TeX shown as its source", source, error);
    html = null;
  }
  rendered.set(source, html);
  return html;
}

/** Static, accessible mathematics in a worked example's text. Inside a
 * glossary block (term-links.tsx), its prose links the block's first use of
 * each term, as the app's MathText does; formulas are never linked. */
export function ReadingMath({
  text,
  sourceText = text,
}: {
  text: string;
  /** The whole text, as its block holds it (a displayed formula's lead is
   * part of it). */
  sourceText?: string;
}) {
  const links = useTermLinks(sourceText);
  const linked = new Set<TermId>();
  const prose = (run: string) =>
    links
      ? linkProse(run, links.scope.glossary.lexicon).map((piece, j) => {
          const id = piece.id;
          if (
            !id ||
            linked.has(id) ||
            !links.scope.glossary.cards.has(id) ||
            links.block.first.get(id) !== links.index
          )
            return piece.text;
          linked.add(id);
          return (
            <LibraryTerm
              key={j}
              scope={links.scope}
              id={id}
              text={piece.text}
            />
          );
        })
      : run;
  const display = trailingDisplayMath(text);
  if (display)
    return (
      <>
        {display.lead && (
          <>
            <ReadingMath text={display.lead} sourceText={sourceText} />{" "}
          </>
        )}
        <DisplayMath tex={display.tex} source={display.source} />
      </>
    );
  return (
    <>
      {segments(text).map((segment, i) => {
        // Fractions at full size, as the lessons above set them (the app's
        // split writes `\tfrac` for prose in its own smaller type).
        const html = segment.math
          ? tex(stackBlanks(segment.text.replace(/\\tfrac\b/g, "\\frac")))
          : null;
        return html === null ? (
          <Fragment key={i}>
            {segment.math
              ? (segment.plain ?? segment.text)
              : prose(segment.plain ?? segment.text)}
          </Fragment>
        ) : (
          <span
            key={i}
            className="print-math"
            data-plain={segment.plain ?? segment.text}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </>
  );
}
