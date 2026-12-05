import { renderToStaticMarkup } from "react-dom/server";
import { ReferenceLesson } from "../content/ReferenceLesson";
import { PrintMathText } from "../content/PrintMathText";
import { PrintExerciseBody } from "../content/print-exercise";
import type { ExampleParts } from "../content/example-parts";
import type { ProblemLessonView } from "../content/problem-lessons";
import type { GeneratedProblem } from "../math/contracts";
import { answerText } from "../math/selection-response";
import { skills } from "../curriculum/catalog";
import { Figure } from "../web/Figure";
import { neighborLabel, skillNeighbors } from "../web/features/pathways/neighbors";
import { filmPath, hasPage, skillPath, type LibraryFilm, type SkillPage } from "./catalog";
import { DATA } from "./contract";
import { tryProblems, workedExamples } from "./problems";
import {
  AskSlot,
  LibraryDocument,
  TryLink,
  visitAnswersWord,
  type LibraryAssets,
  type ShareImage,
} from "./shell";
import { skillPageData } from "./structured-data";

/*
 * A skill's page, `/pathways/<skill>` (design §2.1): the lesson, worked
 * examples, the skill's film when it has a real video file, three problems
 * to try with "Check" panels, the hand-off to `/try-it`, the ask slot, and
 * the skill's neighbors. All of it is in the HTML, with math typeset at
 * build time; the page loads no app code.
 */

/** Lessons shown open; the rest are one tap away, in the document. */
const OPEN_LESSONS = 3;
/** Worked examples shown open. */
const OPEN_EXAMPLES = 3;

const time = (seconds: number) => {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

function Film({ film }: { film: LibraryFilm }) {
  const watch = filmPath(film.slug);
  return (
    <section className="library-film" aria-labelledby="library-film-heading">
      <h2 id="library-film-heading" className="library-visually-hidden">
        Video
      </h2>
      <div className="library-video">
        <video
          controls
          preload="none"
          playsInline
          crossOrigin="anonymous"
          poster={film.posterUrl}
          width={film.width}
          height={film.height}
          {...{ [DATA.video]: film.id }}
        >
          <source src={film.videoUrl} type="video/mp4" />
          <track
            kind="captions"
            src={film.captionsUrl}
            srcLang="en"
            label="English"
            default
          />
        </video>
      </div>
      <p className="library-film-meta">
        <span>{film.title}</span>
        <span>
          {time(film.durationSeconds)} · English captions
          {hasPage(watch) && (
            <>
              {" · "}
              <a href={watch}>Watch with transcript</a>
            </>
          )}
        </span>
      </p>
    </section>
  );
}

function Lessons({ page }: { page: SkillPage }) {
  const render = (lesson: SkillPage["lessons"][number]) => (
    <article className="library-lesson" key={lesson.id}>
      <h2>
        <PrintMathText text={lesson.title} />
      </h2>
      <h3>Goals</h3>
      <ul className="library-goals">
        {lesson.objectives.map((objective, i) => (
          <li key={i}>
            <PrintMathText text={objective} />
          </li>
        ))}
      </ul>
      {/* No partner note: it speaks to a parent, and these pages don't
          know who is reading. */}
      <ReferenceLesson lesson={lesson} partner={false} still />
    </article>
  );
  const open = page.lessons.slice(0, OPEN_LESSONS);
  const more = page.lessons.slice(OPEN_LESSONS);
  return (
    <>
      {open.map(render)}
      {more.length > 0 && (
        <details className="library-more">
          <summary>
            {more.length === 1 ? "One more lesson" : `${more.length} more lessons`}
          </summary>
          {more.map(render)}
        </details>
      )}
    </>
  );
}

/** A skill with no print lesson: its first problem type's short lesson. */
function ShortLesson({ lesson }: { lesson: ProblemLessonView }) {
  return (
    <article className="library-lesson">
      <h2>{lesson.title}</h2>
      <p className="summary">
        <PrintMathText text={lesson.intuition ?? lesson.goal} />
      </p>
      {lesson.intuition && (
        <p>
          <PrintMathText text={lesson.goal} />
        </p>
      )}
      <h3>Method</h3>
      <ol>
        {lesson.method.map((step, i) => (
          <li key={i}>
            <PrintMathText text={step} />
          </li>
        ))}
      </ol>
      {lesson.watch && (
        <>
          <h3>Watch for</h3>
          <p>
            <PrintMathText text={lesson.watch} />
          </p>
        </>
      )}
      {lesson.principle && (
        <>
          <h3>Principle</h3>
          <p>
            <PrintMathText text={lesson.principle} />
          </p>
        </>
      )}
    </article>
  );
}

function Parts({ parts }: { parts: ExampleParts }) {
  return (
    <>
      {parts.sentence && (
        <p>
          {parts.sentence.map((part, i) =>
            "text" in part ? (
              <PrintMathText key={i} text={part.text} />
            ) : (
              <span key={i} className="library-blank">
                ({part.blank})
              </span>
            ),
          )}
        </p>
      )}
      <ol>
        {parts.blanks.map((blank, i) => (
          <li key={i}>
            <PrintMathText text={blank.label} />
            {blank.options && (
              <>
                {": "}
                {blank.options.map((option, j) => (
                  <span key={j}>
                    {j > 0 && ", "}
                    <PrintMathText text={option} />
                  </span>
                ))}
              </>
            )}
          </li>
        ))}
      </ol>
      {parts.options && (
        <p>
          Choices:{" "}
          {parts.options.map((option, j) => (
            <span key={j}>
              {j > 0 && ", "}
              <PrintMathText text={option} />
            </span>
          ))}
        </p>
      )}
    </>
  );
}

function Example({ lesson }: { lesson: ProblemLessonView }) {
  const { example } = lesson;
  return (
    <article className="library-example">
      <h3>{lesson.title}</h3>
      <p>
        <PrintMathText text={example.prompt} />
      </p>
      {example.figure && <Figure figure={example.figure} />}
      {example.choices && (
        <ul className="library-choices">
          {example.choices.map((choice, i) => (
            <li key={i}>
              <PrintMathText text={choice} />
            </li>
          ))}
        </ul>
      )}
      {example.parts && <Parts parts={example.parts} />}
      <ol className="library-steps">
        {example.steps.map((step, i) => (
          <li key={i}>
            <PrintMathText text={step} />
          </li>
        ))}
      </ol>
      <p className="library-answer">
        <strong>Answer:</strong> <PrintMathText text={example.answer} />
      </p>
    </article>
  );
}

function Examples({ examples }: { examples: ProblemLessonView[] }) {
  const open = examples.slice(0, OPEN_EXAMPLES);
  const more = examples.slice(OPEN_EXAMPLES);
  return (
    <section className="library-section" aria-labelledby="library-examples">
      <h2 id="library-examples">Worked examples</h2>
      {open.map((lesson) => (
        <Example key={lesson.templateId} lesson={lesson} />
      ))}
      {more.length > 0 && (
        <details className="library-more">
          <summary>
            {more.length === 1
              ? "One more example"
              : `${more.length} more examples`}
          </summary>
          {more.map((lesson) => (
            <Example key={lesson.templateId} lesson={lesson} />
          ))}
        </details>
      )}
    </section>
  );
}

function TryThese({ problems }: { problems: GeneratedProblem[] }) {
  return (
    <section className="library-section" aria-labelledby="library-try">
      <h2 id="library-try">Try these</h2>
      <p>Work each one on paper. Then check.</p>
      <ol className="library-problems">
        {problems.map((problem, i) => (
          <li className="library-problem" key={i}>
            <PrintExerciseBody
              number={i + 1}
              problem={problem}
              solutions={false}
              workspace={<></>}
              questionHeading="h3"
            />
            <details className="library-check" {...{ [DATA.check]: i + 1 }}>
              <summary>Check</summary>
              <div className="library-check-body">
                <ol className="library-steps">
                  {problem.explanation.map((step, j) => (
                    <li key={j}>
                      <PrintMathText text={step} />
                    </li>
                  ))}
                </ol>
                <p className="library-answer">
                  <strong>Answer:</strong>{" "}
                  <PrintMathText
                    text={answerText(problem.public.response, problem.answer)}
                  />
                </p>
              </div>
            </details>
          </li>
        ))}
      </ol>
      <div className="library-handoff">
        <p>
          AMP grades each answer and picks the next one. Answer{" "}
          {visitAnswersWord()}, with no account.
        </p>
        <TryLink place="page" />
      </div>
    </section>
  );
}

function Neighbors({ page }: { page: SkillPage }) {
  const neighbors = skillNeighbors(skills, page.skill.id, { shared: true });
  const list = (
    heading: string,
    id: string,
    items: (typeof neighbors)["buildsOn"],
  ) =>
    items.length > 0 && (
      <section className="library-links" aria-labelledby={id}>
        <h2 id={id}>{heading}</h2>
        <ul>
          {items.map((item) => {
            const label = neighborLabel(item);
            return (
              <li key={item.skill.id}>
                <a href={skillPath(item.skill.id)}>{item.skill.title}</a>
                {label && <span className="library-note"> · {label}</span>}
              </li>
            );
          })}
        </ul>
      </section>
    );
  return (
    <div className="library-neighbors">
      {list("Builds on", "library-builds-on", neighbors.buildsOn)}
      {list("Leads to", "library-leads-to", neighbors.leadsTo)}
      {list("Related", "library-related", neighbors.related)}
    </div>
  );
}

export function SkillPageView({ page }: { page: SkillPage }) {
  const problems = tryProblems(page.skill.id, page.templates);
  const examples = workedExamples(page.skill.id, page.templates);
  return (
    <>
      <header className="library-intro">
        <h1>{page.heading}</h1>
        <p className="library-lead">{page.skill.description}</p>
        <p className="library-placement">
          Curriculum placement: {page.gradeLabel}, {page.strandLabel}. This
          describes the skill, not a learner estimate.
        </p>
      </header>
      {page.films.map((film) => (
        <Film key={film.id} film={film} />
      ))}
      <section className="library-section" aria-label="Lesson">
        {page.lessons.length ? (
          <Lessons page={page} />
        ) : (
          examples[0] && <ShortLesson lesson={examples[0]} />
        )}
      </section>
      {examples.length > 0 && <Examples examples={examples} />}
      <TryThese problems={problems} />
      <AskSlot heading="Practice this with AMP." />
      <Neighbors page={page} />
      <p className="library-map">
        <button
          type="button"
          className="library-button library-button--quiet"
          {...{ [DATA.mapBoot]: "" }}
        >
          See it on the map
        </button>
      </p>
    </>
  );
}

/** The whole document of a skill page. */
export function renderSkillPage(
  page: SkillPage,
  assets: LibraryAssets,
  image?: ShareImage,
): string {
  const main = renderToStaticMarkup(<SkillPageView page={page} />);
  // Math decides the document's head (KaTeX's stylesheet and fonts), so the
  // page renders first and goes into its slot.
  const math = main.includes('class="katex');
  const slot = '<div data-library-slot=""></div>';
  const html = renderToStaticMarkup(
    <LibraryDocument
      page={page}
      assets={assets}
      image={image}
      data={skillPageData(page)}
      math={math}
    >
      <div data-library-slot="" />
    </LibraryDocument>,
  );
  if (html.split(slot).length !== 2)
    throw new Error(`${page.path}: the page shell has no single content slot`);
  return `<!doctype html>${html.replace(slot, () => main)}`;
}
