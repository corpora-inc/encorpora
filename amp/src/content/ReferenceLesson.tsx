import { Figure } from "../web/Figure";
import type { ReactNode } from "react";
import type { Lesson } from "./lessons";
import { LessonIllustration } from "./LessonIllustration";
import { PrintMathText } from "./PrintMathText";

/** A lesson's teaching layers: what it builds on, then how, then why. */
export type LessonStage = "intuition" | "method" | "formal";

/** The sections of one layer, in order: untagged sections explain the
 * method, and closing ones state the principle. */
export function lessonLayer(lesson: Lesson, stage: LessonStage) {
  return [
    ...lesson.sections.map((section) => ({
      ...section,
      stage: section.stage ?? "method",
    })),
    ...(lesson.closingSections ?? []).map((section) => ({
      ...section,
      stage: section.stage ?? "formal",
    })),
  ].filter((section) => section.stage === stage);
}

/** The app's reader and printable lesson share the same teaching sequence;
 * the open library sets it as a lesson sheet (library/lesson-sheet.tsx). */
export function ReferenceLesson({
  lesson,
  print = false,
  representation,
  partner = true,
  still = print,
}: {
  lesson: Lesson;
  print?: boolean;
  /** Illustrations as their final frame, with no player: printed pages. */
  still?: boolean;
  representation?: ReactNode;
  /** The note for a parent or learning partner; off for an adult learning
   * on their own. */
  partner?: boolean;
}) {
  const Heading = print ? "h2" : "h3";
  const Subheading = print ? "h3" : "h4";
  const layer = (stage: LessonStage) =>
    lessonLayer(lesson, stage).map((section, index) => (
      <section
        key={`${section.title}:${index}`}
        className={
          print && section.keepTogetherInPrint ? "keep-together" : undefined
        }
      >
        <Subheading>{section.title}</Subheading>
        {section.paragraphs.map((paragraph, i) => (
          <p key={i}>
            <PrintMathText text={paragraph} />
          </p>
        ))}
        {section.illustration && (
          <LessonIllustration kind={section.illustration} print={still} />
        )}
      </section>
    ));
  const formal = layer("formal");
  return (
    <div className="reference-lesson">
      <div data-lesson-stage="intuition">
        <p className="summary">
          <PrintMathText text={lesson.summary} />
        </p>
        {layer("intuition")}
      </div>
      <section className="example worked-example" data-lesson-stage="example">
        <Heading>A worked example</Heading>
        <p>
          <PrintMathText text={lesson.workedExample.prompt} />
        </p>
        {lesson.workedExample.figure && (
          <Figure figure={lesson.workedExample.figure} />
        )}
        {lesson.workedExample.choices && (
          <ul className="worked-example-choices">
            {lesson.workedExample.choices.map((choice, i) => (
              <li key={i}>
                <PrintMathText text={choice} />
              </li>
            ))}
          </ul>
        )}
        <ol>
          {lesson.workedExample.steps.map((step, i) => (
            <li key={i}>
              <PrintMathText text={step} />
            </li>
          ))}
        </ol>
        <p className="worked-answer">
          <strong>Answer:</strong>{" "}
          <PrintMathText
            text={[lesson.workedExample.answer, lesson.workedExample.answerUnit]
              .filter(Boolean)
              .join(" ")}
          />
        </p>
      </section>
      <section data-lesson-stage="method">
        <Heading>Method</Heading>
        {representation}
        {layer("method")}
      </section>
      <section data-lesson-stage="watch">
        <Heading>Watch for</Heading>
        <ul>
          {lesson.pitfalls.map((pitfall, i) => (
            <li key={i}>
              <PrintMathText text={pitfall} />
            </li>
          ))}
        </ul>
      </section>
      {partner && (
        <aside className="lesson-partner">
          <Heading>For a parent or learning partner</Heading>
          <p>
            <PrintMathText text={lesson.parentGuide} />
          </p>
        </aside>
      )}
      {formal.length > 0 && (
        <section data-lesson-stage="formal">
          <Heading>Principle and definitions</Heading>
          {formal}
        </section>
      )}
    </div>
  );
}
