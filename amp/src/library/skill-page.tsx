import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ReferenceLesson } from "../content/ReferenceLesson";
import { PrintMathText } from "../content/PrintMathText";
import { PrintExerciseBody } from "../content/print-exercise";
import type { ProblemLessonView } from "../content/problem-lessons";
import type { GeneratedProblem } from "../math/contracts";
import { answerText } from "../math/selection-response";
import { skills } from "../curriculum/catalog";
import { Figure } from "../web/Figure";
import { neighborLabel, skillNeighbors } from "../web/features/pathways/neighbors";
import {
  clockTime,
  filmPath,
  MAP_PATH,
  hasPage,
  skillPath,
  type LibraryFilm,
  type SkillPage,
} from "./catalog";
import { FilmPlayer } from "./film-player";
import { DATA } from "./contract";
import { readingExample, tryProblems, workedExamples } from "./problems";
import { ReadingMath } from "./reading-math";
import { shareMathPaths } from "./math-paths";
import { markPaper } from "./paper";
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
 * examples, the skill's film when it has one, three problems
 * to try with "Check" panels, the hand-off to `/try-it`, the ask slot, and
 * the skill's neighbors. All of it is in the HTML, with math typeset at
 * build time; the page loads no app code.
 */

/** Lessons shown open; the rest are one tap away, in the document. */
const OPEN_LESSONS = 3;
/** Worked examples shown open. */
const OPEN_EXAMPLES = 3;

/** The skill's films: the first plays here; any others are a link each
 * to their own page. */
function Films({ films }: { films: readonly LibraryFilm[] }) {
  const [first, ...more] = films;
  if (!first) return null;
  const watch = filmPath(first.slug);
  return (
    <section className="library-film" aria-labelledby="library-film-heading">
      <h2 id="library-film-heading" className="library-visually-hidden">
        Film
      </h2>
      <FilmPlayer film={first} />
      {hasPage(watch) && (
        <p className="library-film-watch">
          <a href={watch}>
            {first.transcript ? "Watch with transcript" : "Open the film’s page"}
          </a>
        </p>
      )}
      {more.some((film) => hasPage(filmPath(film.slug))) && (
        <ul className="library-film-more" aria-label="More films">
          {more
            .filter((film) => hasPage(filmPath(film.slug)))
            .map((film) => (
              <li key={film.id}>
                <a href={filmPath(film.slug)}>{film.title}</a>
                <span className="library-note">
                  {" "}
                  · {clockTime(film.durationSeconds)}
                </span>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}

/** The page's own addresses for its parts, `#…`, as "On this page" links
 * them. */
const lessonAnchor = (id: string) => `lesson-${id}`;
const SHORT_LESSON = "lesson";
const MORE_LESSONS = "more-lessons";
const EXAMPLES = "library-examples";
const TRY = "library-try";
const moreLessons = (count: number) =>
  count === 1 ? "One more lesson" : `${count} more lessons`;

/** "On this page": plain links to the page's parts, so a long page is one
 * tap from each, with no script. */
function OnThisPage({
  page,
  examples,
}: {
  page: SkillPage;
  examples: readonly ProblemLessonView[];
}) {
  const more = page.lessons.length - OPEN_LESSONS;
  const links: { href: string; label: ReactNode }[] = [
    ...(page.lessons.length
      ? page.lessons.slice(0, OPEN_LESSONS).map((lesson) => ({
          href: `#${lessonAnchor(lesson.id)}`,
          label: <PrintMathText text={lesson.title} />,
        }))
      : examples[0]
        ? [{ href: `#${SHORT_LESSON}`, label: examples[0].title }]
        : []),
    ...(more > 0 ? [{ href: `#${MORE_LESSONS}`, label: moreLessons(more) }] : []),
    ...(examples.length ? [{ href: `#${EXAMPLES}`, label: "Worked examples" }] : []),
    { href: `#${TRY}`, label: "Try these" },
  ];
  return (
    <nav className="library-toc" aria-labelledby="library-toc-heading">
      <h2 id="library-toc-heading">On this page</h2>
      <ul>
        {links.map((link) => (
          <li key={link.href}>
            {/* One box for the label, math and all: the link's line. */}
            <a href={link.href}>
              <span>{link.label}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Lessons({ page }: { page: SkillPage }) {
  const render = (lesson: SkillPage["lessons"][number]) => (
    <article className="library-lesson" key={lesson.id}>
      <h2 id={lessonAnchor(lesson.id)}>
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
        <details className="library-more" id={MORE_LESSONS}>
          <summary>
            {moreLessons(more.length)}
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
      <h2 id={SHORT_LESSON}>{lesson.title}</h2>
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

/** A worked example in its reading form (problems.ts `readingExample`). */
function Example({ lesson }: { lesson: ProblemLessonView }) {
  const example = readingExample(lesson);
  return (
    <article className="library-example">
      <h3>{example.title}</h3>
      <p>
        <ReadingMath text={example.prompt} />
      </p>
      {example.sentence && (
        <p className="library-sentence">
          <ReadingMath text={example.sentence} />
        </p>
      )}
      {example.figure && <Figure figure={example.figure} />}
      <ol className="library-steps">
        {example.steps.map((step, i) => (
          <li key={i}>
            <ReadingMath text={step} />
          </li>
        ))}
      </ol>
      <p className="library-answer">
        <strong>Answer:</strong> <ReadingMath text={example.answer} />
      </p>
    </article>
  );
}

function Examples({ examples }: { examples: ProblemLessonView[] }) {
  const open = examples.slice(0, OPEN_EXAMPLES);
  const more = examples.slice(OPEN_EXAMPLES);
  return (
    <section className="library-section" aria-labelledby={EXAMPLES}>
      <h2 id={EXAMPLES}>Worked examples</h2>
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
    <section className="library-section" aria-labelledby={TRY}>
      <h2 id={TRY}>Try these</h2>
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
      <OnThisPage page={page} examples={examples} />
      <Films films={page.films} />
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
        <a
          className="library-button library-button--quiet"
          href={MAP_PATH}
          {...{ [DATA.mapLink]: page.skill.id }}
        >
          See it on the map
        </a>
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
  const shared = shareMathPaths(
    markPaper(renderToStaticMarkup(<SkillPageView page={page} />)),
  );
  // At the end: an absolute <svg> adds nothing to the flow, and a <use> finds
  // its path anywhere in the document.
  const main = shared.html + shared.defs;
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
      film={page.films.length > 0}
    >
      <div data-library-slot="" />
    </LibraryDocument>,
  );
  if (html.split(slot).length !== 2)
    throw new Error(`${page.path}: the page shell has no single content slot`);
  return `<!doctype html>${html.replace(slot, () => main)}`;
}
