import {
  LessonAnswer,
  LessonPart,
  LessonSheet,
  LessonTerms,
  LessonWatch,
} from "../content/LessonSheet";
import { LessonIllustration } from "../content/LessonIllustration";
import type { Lesson } from "../content/lessons";
import type { ProblemLessonView } from "../content/problem-lessons";
import { PrintMathText } from "../content/PrintMathText";
import { lessonLayer, type LessonStage } from "../content/ReferenceLesson";
import { Figure } from "../web/Figure";
import { LibraryGlossary, LibraryGlossaryBlock } from "./glossary";
import { readingExample } from "./problems";
import { ReadingMath } from "./reading-math";

/*
 * A library page's lessons, set as the app sets a lesson (the lesson sheet:
 * content/LessonSheet.tsx, web/lesson-sheet.css): a label over each part,
 * the worked example in its frame, "Watch for" as a callout and the
 * principle in its tinted panel. A full lesson keeps its own words, topics
 * and illustrations; a problem type's short lesson and its worked example
 * link their glossary words as they do in the app.
 */

/** A full lesson's topics in one layer: each a title over its paragraphs
 * and illustration. */
function Topics({ lesson, stage }: { lesson: Lesson; stage: LessonStage }) {
  return lessonLayer(lesson, stage).map((section, index) => (
    <section className="lesson-topic" key={`${section.title}:${index}`}>
      <h4>{section.title}</h4>
      {section.paragraphs.map((paragraph, i) => (
        <p key={i}>
          <PrintMathText text={paragraph} />
        </p>
      ))}
      {section.illustration && (
        <LessonIllustration kind={section.illustration} print />
      )}
    </section>
  ));
}

const mathItems = (texts: readonly string[]) =>
  texts.map((text, i) => (
    <li key={i}>
      <PrintMathText text={text} />
    </li>
  ));

/** A full lesson (content/lessons.ts) with its goals, without the note for
 * a parent: these pages don't know who is reading. */
export function ReferenceSheet({ lesson }: { lesson: Lesson }) {
  const example = lesson.workedExample;
  const formal = lessonLayer(lesson, "formal").length > 0;
  return (
    <LessonSheet as="div">
      <LessonPart label="Goals">
        <ul className="lesson-goals">{mathItems(lesson.objectives)}</ul>
      </LessonPart>
      <div className="lesson-opening" data-lesson-stage="intuition">
        <p className="lesson-goal">
          <PrintMathText text={lesson.summary} />
        </p>
        <Topics lesson={lesson} stage="intuition" />
      </div>
      <LessonPart
        label="A worked example"
        className="lesson-example"
        stage="example"
      >
        <p className="lesson-example-prompt">
          <PrintMathText text={example.prompt} />
        </p>
        {example.figure && <Figure figure={example.figure} />}
        {example.choices && (
          <ol type="A" aria-label="Example choices">
            {mathItems(example.choices)}
          </ol>
        )}
        <ol>{mathItems(example.steps)}</ol>
        <LessonAnswer>
          <PrintMathText
            text={[example.answer, example.answerUnit]
              .filter(Boolean)
              .join(" ")}
          />
        </LessonAnswer>
      </LessonPart>
      <LessonPart label="Method" stage="method">
        <Topics lesson={lesson} stage="method" />
      </LessonPart>
      {lesson.pitfalls.length > 0 && (
        <LessonWatch
          stage="watch"
          items={lesson.pitfalls.map((pitfall, i) => (
            <PrintMathText key={i} text={pitfall} />
          ))}
        />
      )}
      {formal && (
        <LessonPart
          label="Principle and definitions"
          className="lesson-formal"
          stage="formal"
        >
          <div className="lesson-principle">
            <Topics lesson={lesson} stage="formal" />
          </div>
        </LessonPart>
      )}
    </LessonSheet>
  );
}

/** A problem type's short lesson (content/problem-lessons.ts), for a skill
 * with no full lesson: its opening, method, caution, principle and
 * definitions, as the app's lesson shows them. Its worked example is the
 * page's first. */
export function ShortSheet({ lesson }: { lesson: ProblemLessonView }) {
  const opening = (lesson.intuition ?? lesson.goal).split(/\n{2,}/);
  const goal = lesson.intuition ? [lesson.goal] : [];
  const watch = lesson.watch ? [lesson.watch] : [];
  const formal = [
    ...(lesson.principle ? [lesson.principle] : []),
    ...lesson.terms.map((t) => t.meaning),
  ];
  const blocks = [[...opening, ...goal], lesson.method, watch, formal];
  return (
    <LibraryGlossary
      lesson={lesson}
      prefix={`term-${lesson.templateId}`}
      blocks={blocks}
    >
      <LessonSheet as="div">
        <LibraryGlossaryBlock texts={blocks[0]!}>
          <div className="lesson-opening">
            {opening.map((text, i) => (
              <p className="lesson-goal" key={i}>
                <ReadingMath text={text} />
              </p>
            ))}
            {goal.map((text) => (
              <p key={text}>
                <ReadingMath text={text} />
              </p>
            ))}
          </div>
        </LibraryGlossaryBlock>
        <LessonPart label="Method">
          <LibraryGlossaryBlock texts={lesson.method}>
            <ol className="lesson-method">
              {lesson.method.map((step, index) => (
                <li key={`${index}:${step}`}>
                  <ReadingMath text={step} />
                </li>
              ))}
            </ol>
          </LibraryGlossaryBlock>
        </LessonPart>
        {lesson.watch && (
          <LibraryGlossaryBlock texts={watch}>
            <LessonWatch>
              <ReadingMath text={lesson.watch} />
            </LessonWatch>
          </LibraryGlossaryBlock>
        )}
        {formal.length > 0 && (
          <LibraryGlossaryBlock texts={formal}>
            <LessonPart
              label="Principle and definitions"
              className="lesson-formal"
            >
              {lesson.principle && (
                <p className="lesson-principle">
                  <ReadingMath text={lesson.principle} />
                </p>
              )}
              {lesson.terms.length > 0 && (
                <LessonTerms
                  terms={lesson.terms.map(({ term, meaning }) => ({
                    key: term,
                    term: <ReadingMath text={term} />,
                    meaning: <ReadingMath text={meaning} />,
                  }))}
                />
              )}
            </LessonPart>
          </LibraryGlossaryBlock>
        )}
      </LessonSheet>
    </LibraryGlossary>
  );
}

/** A worked example in its reading form (problems.ts `readingExample`), in
 * the lesson's example frame under its problem type's name. */
export function ExampleSheet({ lesson }: { lesson: ProblemLessonView }) {
  const example = readingExample(lesson);
  const texts = [
    example.prompt,
    ...(example.sentence ? [example.sentence] : []),
    ...example.steps,
    example.answer,
  ];
  return (
    <LibraryGlossary
      lesson={lesson}
      prefix={`term-example-${lesson.templateId}`}
      blocks={[texts]}
    >
      <LessonPart
        as="article"
        label={example.title}
        className="lesson-example"
        template={example.templateId}
      >
        <LibraryGlossaryBlock texts={texts}>
          <p className="lesson-example-prompt">
            <ReadingMath text={example.prompt} />
          </p>
          {example.sentence && (
            <p className="lesson-example-sentence">
              <ReadingMath text={example.sentence} />
            </p>
          )}
          {example.figure && <Figure figure={example.figure} />}
          <ol>
            {example.steps.map((step, i) => (
              <li key={`${i}:${step}`}>
                <ReadingMath text={step} />
              </li>
            ))}
          </ol>
          <LessonAnswer>
            <ReadingMath text={example.answer} />
          </LessonAnswer>
        </LibraryGlossaryBlock>
      </LessonPart>
    </LibraryGlossary>
  );
}
