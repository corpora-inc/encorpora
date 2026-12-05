import { Fragment } from "react";
import katex from "katex";
import { segments } from "../content/math-segments";
import { trailingDisplayMath } from "../content/prompt-structure";
import { DisplayMath } from "../content/DisplayMath";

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

const rendered = new Map<string, string | null>();
function tex(source: string): string | null {
  let html = rendered.get(source);
  if (html !== undefined) return html;
  try {
    html = katex.renderToString(`\\displaystyle ${source}`, {
      output: "htmlAndMathml",
      throwOnError: true,
      trust: false,
    });
  } catch (error) {
    console.warn("AMP library: TeX shown as its source", source, error);
    html = null;
  }
  rendered.set(source, html);
  return html;
}

/** Static, accessible mathematics in a worked example's text. */
export function ReadingMath({ text }: { text: string }) {
  const display = trailingDisplayMath(text);
  if (display)
    return (
      <>
        {display.lead && (
          <>
            <ReadingMath text={display.lead} />{" "}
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
          ? tex(segment.text.replace(/\\tfrac\b/g, "\\frac"))
          : null;
        return html === null ? (
          <Fragment key={i}>{segment.plain ?? segment.text}</Fragment>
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
