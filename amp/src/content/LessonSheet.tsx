import type { ReactNode } from "react";

/*
 * The lesson sheet's parts: the markup web/lesson-sheet.css styles. The
 * app's short lesson (web/ProblemLesson.tsx) and the open library's lessons
 * (src/library/lesson-sheet.tsx) are built from these, so a lesson reads
 * the same in both: a label over each part, the worked example in its
 * frame, "Watch for" as a callout and the principle in its panel. Each part
 * takes its text already set (MathText in the app, typeset at build time in
 * the library).
 */

/** The sheet: its parts in one reading column. */
export function LessonSheet({
  as: Tag = "article",
  children,
}: {
  /** `div` where the sheet sits inside a lesson's own article. */
  as?: "article" | "div";
  children: ReactNode;
}) {
  return <Tag className="problem-lesson">{children}</Tag>;
}

/** One part under its label (Method, Principle and definitions); the
 * worked example's frame is `className="lesson-example"`. */
export function LessonPart({
  label,
  className,
  as: Tag = "section",
  template,
  stage,
  children,
}: {
  label: ReactNode;
  className?: string;
  as?: "section" | "article";
  /** The example's problem type (`data-template`). */
  template?: string;
  /** The teaching layer the part belongs to (`data-lesson-stage`). */
  stage?: string;
  children: ReactNode;
}) {
  return (
    <Tag
      className={className}
      data-template={template}
      data-lesson-stage={stage}
    >
      <h3>{label}</h3>
      {children}
    </Tag>
  );
}

/** The worked example's answer, under its rule. The label and its space
 * stay two text nodes, as the app has always set them (the line's text
 * shaping, to the hundredth of a pixel). */
const ANSWER = ["Answer:", " "];
export function LessonAnswer({ children }: { children: ReactNode }) {
  return (
    <p className="lesson-example-answer">
      {ANSWER[0]}
      {ANSWER[1]}
      <strong>{children}</strong>
    </p>
  );
}

/** "Watch for": the callout. A caution is a line of text (`children`);
 * a full lesson's several are a list (`items`). */
export function LessonWatch({
  children,
  items,
  stage,
}: {
  children?: ReactNode;
  items?: readonly ReactNode[];
  stage?: string;
}) {
  if (!items)
    return (
      <p className="lesson-watch" data-lesson-stage={stage}>
        <strong>Watch for</strong>
        {children}
      </p>
    );
  return (
    <div className="lesson-watch" data-lesson-stage={stage}>
      <strong>Watch for</strong>
      <ul>
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** The definitions: each term beside (or over) its meaning. */
export function LessonTerms({
  terms,
}: {
  terms: readonly { key: string; term: ReactNode; meaning: ReactNode }[];
}) {
  return (
    <dl className="lesson-terms">
      {terms.map(({ key, term, meaning }) => (
        <div key={key}>
          <dt>{term}</dt>
          <dd>{meaning}</dd>
        </div>
      ))}
    </dl>
  );
}
