import type { ReactNode } from "react";
import { areaOf, areas } from "../curriculum/areas";
import { skills } from "../curriculum/catalog";
import type { GradeBand, Skill } from "../curriculum/types";
import { LessonSheet } from "../content/LessonSheet";
import { lessons } from "../content/lessons";
import { PrintMathText } from "../content/PrintMathText";
import { PrintExerciseBody } from "../content/print-exercise";
import { VISIT_DAYS, type VisitStart } from "../learning/visit-start";
import { visitStartNames } from "../learning/visit-start-names";
import { templates } from "../math/engine";
import type { GeneratedProblem } from "../math/contracts";
import {
  workbookMinutes,
  workbookProblems,
  type WorkbookSpec,
} from "../workbook/compose";
import {
  composePublicEdition,
  PUBLIC_GRADES,
} from "../workbook/public-edition";
import { sectionCopy } from "../workbook/render";
import { studyOffer } from "../web/features/try/offer-words";
import {
  absoluteUrl,
  clockTime,
  filmPath,
  firstSentence,
  hasPage,
  libraryFilms,
  skillPath,
  type LibraryFilm,
} from "./catalog";
import { CheckedProblem, WorkedAnswer } from "./checked-problem";
import { renderLibraryDocument } from "./document";
import { ExampleSheet } from "./lesson-sheet";
import { PITCH_ACTION, PITCH_POINTS, visitLine } from "./pitch";
import { workedExamples } from "./problems";
import {
  algebraSkills,
  gradeName,
  gradeSubject,
  guidePagePath,
  listed,
  searchPages,
  worksheetPath,
  worksheetPages,
  WORKSHEETS_PATH,
  type GuidePage,
  type SearchPage,
  type WorksheetHubPage,
  type WorksheetPage,
} from "./search-pages";
import { DATA } from "./contract";
import { FILMS_PATH, filmsGradeId } from "./search/format";
import {
  breadcrumbData,
  TryLink,
  visitAnswersWord,
  type LibraryAssets,
  type ShareImage,
} from "./shell";
import { ORGANIZATION_ID } from "./structured-data";

/*
 * The search pages' documents (search-pages.ts owns their addresses and
 * heads). Everything a page shows is read from AMP itself: the curriculum's
 * skills and areas, the library's lessons and films, and problems from the
 * real generator, made by the same composer that makes a learner’s
 * workbooks. No price, no reader assumed. The hand-off to `/try-it` is the
 * pitch's own (pitch.tsx `TryLink`), so the library script hands it off and
 * a signed-in browser sees "Practice in AMP".
 */

/** The sample workbooks' fixed inputs: a build makes the same samples, so a
 * page's words change only when AMP’s content does. */
export const SAMPLE_DATE = "2026-12-15";
export const SAMPLE_SEED = "search-sample-v1";
export const SAMPLE_MINUTES = 30;

const skillById = new Map(skills.map((skill) => [skill.id, skill]));
const lessonById = new Map(lessons.map((lesson) => [lesson.id, lesson]));
const areaTitle = (id: string) =>
  areas.find((area) => area.id === id)?.title ?? id;

/** A grade's sample: its workbook, the problems in order, and what they
 * cover. */
export function gradeSample(band: GradeBand) {
  const edition = composePublicEdition({
    grade: band,
    date: SAMPLE_DATE,
    minutes: SAMPLE_MINUTES,
    seed: SAMPLE_SEED,
  });
  if (!edition)
    throw new Error(
      `${band}: no sample workbook fills ${SAMPLE_MINUTES} minutes`,
    );
  const spec = edition.spec;
  const problems = workbookProblems(spec);
  const items = spec.sections.flatMap((section) => section.items);
  const covered = areas
    .map((area) => area.id)
    .filter((id) =>
      items.some((item) => areaOf(skillById.get(item.skillId)!) === id),
    );
  return {
    spec,
    problems,
    minutes: Math.round(workbookMinutes(spec)),
    areas: covered.map(areaTitle),
  };
}

/** An area list in a sentence: "number & operations, geometry and data". */
const areaList = (titles: readonly string[]) =>
  listed(titles.map((title) => title.toLowerCase()));

/** The intro's action: the hand-off, and what it asks. */
function IntroAction({ note = visitLine() }: { note?: string }) {
  return (
    <div className="library-intro-action" {...{ [DATA.pitchAction]: "" }}>
      <TryLink place="pitch" fresh={PITCH_ACTION} />
      <p>{note}</p>
    </div>
  );
}

/** What AMP adds and the hand-off: the pitch's panel, without terms or
 * prices. A signed-in browser gets the plain "Practice in AMP" instead. */
export function TryPanel({
  heading,
  points = true,
}: {
  heading: string;
  points?: boolean;
}) {
  return (
    <>
      <section
        className="library-pitch"
        aria-labelledby="library-pitch-heading"
        data-library-pitch=""
      >
        <h2 id="library-pitch-heading">{heading}</h2>
        {points && (
          <ul className="library-pitch-points">
            {PITCH_POINTS.map((point) => (
              <li key={point.title}>
                <strong>{point.title}</strong>
                <span>{point.text}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="library-pitch-action">
          <TryLink place="pitch" fresh={PITCH_ACTION} />
          <p>{visitLine()}</p>
        </div>
        <p className="library-pitch-terms">
          Free to start, no card. <a href="/">How AMP works</a> ·{" "}
          <a href="/research/pilot">{studyOffer.link}</a>
        </p>
      </section>
      <p className="library-member-practice">
        <TryLink place="page" />
      </p>
    </>
  );
}

/** "On this page": plain links to the page's parts. */
function OnThisPage({ links }: { links: { href: string; label: string }[] }) {
  return (
    <nav className="library-toc" aria-labelledby="library-toc-heading">
      <h2 id="library-toc-heading">On this page</h2>
      <ul>
        {links.map((link) => (
          <li key={link.href}>
            <a href={link.href}>
              <span>{link.label}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Skills as links, each with its first sentence. */
function SkillList({ list }: { list: readonly Skill[] }) {
  return (
    <ul className="library-skill-list">
      {list.map((skill) => (
        <li key={skill.id}>
          <a href={skillPath(skill.id)}>{skill.title}</a>
          <span>
            <PrintMathText text={firstSentence(skill.description)} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Films as links, with their running time; the first `open` shown. */
function FilmList({
  films,
  open = 6,
}: {
  films: readonly LibraryFilm[];
  open?: number;
}) {
  const item = (film: LibraryFilm) => (
    <li key={film.id}>
      <a href={filmPath(film.slug)}>{film.title}</a>
      <span className="library-note">{clockTime(film.durationSeconds)}</span>
    </li>
  );
  const more = films.slice(open);
  return (
    <>
      <ul className="library-film-list">{films.slice(0, open).map(item)}</ul>
      {more.length > 0 && (
        <details className="library-more">
          <summary>
            {more.length === 1 ? "One more film" : `${more.length} more films`}
          </summary>
          <ul className="library-film-list">{more.map(item)}</ul>
        </details>
      )}
    </>
  );
}

/** The films made for these skills, in the skills' order. */
function filmsFor(list: readonly Skill[]): LibraryFilm[] {
  const order = new Map(list.map((skill, i) => [skill.id, i]));
  return libraryFilms()
    .filter(
      (film) =>
        film.skillId && order.has(film.skillId) && hasPage(filmPath(film.slug)),
    )
    .sort((a, b) => order.get(a.skillId!)! - order.get(b.skillId!)!);
}

/* ---- A grade's page ------------------------------------------------------ */

const SAMPLE = "sample";
const KEY = "answer-key";
const COVERS = "covers";
const FILMS = "films";

/** The sample workbook, section by section, as AMP prints it: the same
 * headings and order, the problems numbered through. */
function SampleSheet({
  spec,
  problems,
  minutes,
  name,
}: {
  spec: WorkbookSpec;
  problems: GeneratedProblem[];
  minutes: number;
  name: string;
}) {
  let n = 0;
  return (
    <div className="library-sheet">
      <div className="library-sheet-head">
        <p className="library-sheet-title">Workbook · {name}</p>
        <dl className="library-sheet-facts">
          <div>
            <dt>Time</dt>
            <dd>About {Math.round(minutes / 5) * 5} min</dd>
          </div>
          <div>
            <dt>Problems</dt>
            <dd>{problems.length}</dd>
          </div>
        </dl>
      </div>
      {spec.sections.map((section) => {
        const copy = sectionCopy[section.kind];
        const lesson = section.lessonId
          ? lessonById.get(section.lessonId)
          : undefined;
        const taught = section.items[0]?.skillId;
        return (
          <section
            key={section.kind}
            className="library-sheet-section"
            data-section={section.kind}
            aria-label={copy.title}
          >
            <h3>{copy.title}</h3>
            <p className="library-note">
              {lesson && taught ? (
                <>
                  <a href={skillPath(taught)}>
                    <PrintMathText text={lesson.title} />
                  </a>
                  . Read the lesson, then try these.
                </>
              ) : (
                copy.note
              )}
            </p>
            <ol className="library-problems">
              {section.items.map((item) => {
                const number = ++n;
                return (
                  <li className="library-problem" key={item.seed}>
                    <PrintExerciseBody
                      number={number}
                      problem={problems[number - 1]!}
                      solutions={false}
                      workspace={<></>}
                      questionHeading="h4"
                    />
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

function AnswerKey({ problems }: { problems: GeneratedProblem[] }) {
  return (
    <details className="library-more library-key" id={KEY}>
      <summary>Answer key, with worked steps</summary>
      <ol className="library-key-list">
        {problems.map((problem, i) => (
          <li key={i}>
            <p className="library-key-number">Problem {i + 1}</p>
            <WorkedAnswer problem={problem} />
          </li>
        ))}
      </ol>
    </details>
  );
}

function GradeNeighbors({ page }: { page: WorksheetPage }) {
  const at = PUBLIC_GRADES.indexOf(page.band);
  const before = PUBLIC_GRADES[at - 1];
  const after = PUBLIC_GRADES[at + 1];
  return (
    <section className="library-links" aria-labelledby="library-other-grades">
      <h2 id="library-other-grades">Other grades</h2>
      <ul>
        {before && (
          <li>
            <a href={worksheetPath(before)}>
              {gradeSubject(before)} worksheets
            </a>
            <span className="library-note"> · before</span>
          </li>
        )}
        {after && (
          <li>
            <a href={worksheetPath(after)}>{gradeSubject(after)} worksheets</a>
            <span className="library-note"> · after</span>
          </li>
        )}
        <li>
          <a href={WORKSHEETS_PATH}>Every grade</a>
        </li>
      </ul>
    </section>
  );
}

export function WorksheetPageView({ page }: { page: WorksheetPage }) {
  const sample = gradeSample(page.band);
  const films = filmsFor(page.skills);
  const subject = gradeSubject(page.band);
  const starting = page.gradeName.startsWith("K")
    ? "kindergarten"
    : page.gradeName;
  return (
    <>
      <header className="library-intro">
        <h1>{page.heading}</h1>
        <p className="library-lead">
          AMP makes each workbook on the spot for one learner, at their level
          that day. No two are alike, and there is no end to them. Below is a
          real one, made for a learner starting {starting}, with its answer key.
        </p>
        <IntroAction />
      </header>
      <OnThisPage
        links={[
          { href: `#${SAMPLE}`, label: "Sample workbook" },
          { href: `#${KEY}`, label: "Answer key" },
          { href: `#${COVERS}`, label: `What ${subject} covers` },
          ...(films.length
            ? [{ href: `#${FILMS}`, label: "Lesson films" }]
            : []),
        ]}
      />
      <section className="library-section" aria-labelledby={SAMPLE}>
        <h2 id={SAMPLE}>A sample {subject} workbook</h2>
        <p>
          {sample.problems.length} problems in {areaList(sample.areas)}, about{" "}
          {sample.minutes} minutes. This learner has no answers yet, so the
          workbook starts at the grade. Once a learner answers, each workbook
          follows their own level in each area.
        </p>
        <SampleSheet
          spec={sample.spec}
          problems={sample.problems}
          minutes={sample.minutes}
          name={page.gradeName}
        />
        <AnswerKey problems={sample.problems} />
      </section>
      <section className="library-section" aria-labelledby={COVERS}>
        <h2 id={COVERS}>What {subject} covers in AMP</h2>
        <p>
          {page.skills.length} skills. Each one has a free lesson with worked
          examples and problems to check.
        </p>
        {page.areas.map((area) => (
          <section key={area.id} aria-labelledby={`area-${area.id}`}>
            <h3 id={`area-${area.id}`}>{area.title}</h3>
            <SkillList list={area.skills} />
          </section>
        ))}
      </section>
      {films.length > 0 && (
        <section className="library-section" aria-labelledby={FILMS}>
          <h2 id={FILMS}>{subject} lesson films</h2>
          <FilmList films={films} />
          <p>
            <a href={`${FILMS_PATH}#${filmsGradeId(page.band)}`}>
              Every {subject} film
            </a>
          </p>
        </section>
      )}
      <TryPanel heading={`What AMP adds to a ${subject} workbook`} />
      <GradeNeighbors page={page} />
    </>
  );
}

/* ---- Every grade ---------------------------------------------------------- */

const GRADES = "grades";
const HOW = "how";
const GUIDES_ID = "guides";

/** What each part of a workbook holds (docs/daily-workbooks.md,
 * "Structure"), under the heading AMP prints for it. */
const partWords: readonly [keyof typeof sectionCopy, string][] = [
  ["warm-up", "Quick work on skills the learner already holds."],
  ["lesson", "One lesson on a card, then a few guided problems."],
  ["practice", "The main work, at the learner’s level, across areas."],
  ["review", "Earlier skills that are due to come back."],
  ["challenge", "One problem just beyond the learner’s level."],
];

export function WorksheetHubView({ page }: { page: WorksheetHubPage }) {
  const sections = partWords.map(([kind, text]) => ({
    title: sectionCopy[kind].title,
    note: text,
  }));
  return (
    <>
      <header className="library-intro">
        <h1>{page.heading}</h1>
        <p className="library-lead">
          Choose a grade to see a real workbook from AMP, with its answer key. A
          learner’s own workbooks are made from their answers: infinite,
          personalized, and never the same twice.
        </p>
        <IntroAction />
      </header>
      <section className="library-section" aria-labelledby={GRADES}>
        <h2 id={GRADES}>Grades and courses</h2>
        <ul className="library-grade-grid">
          {worksheetPages().map((grade) => (
            <li key={grade.band}>
              <a href={grade.path}>
                <strong>{gradeSubject(grade.band)}</strong>
                <span>
                  {grade.skills.length} skills, from{" "}
                  {grade.skills
                    .slice(0, 3)
                    .map((skill) => skill.title)
                    .join(" · ")}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
      <section className="library-section" aria-labelledby={HOW}>
        <h2 id={HOW}>How each workbook is made</h2>
        <p>
          AMP reads the learner’s answers and builds each workbook from them. A
          workbook has up to five parts, in this order.
        </p>
        <ol className="library-parts">
          {sections.map((section) => (
            <li key={section.title}>
              <strong>{section.title}</strong>
              <span>{section.note}</span>
            </li>
          ))}
        </ol>
        <p>
          A workbook runs about 30, 45 or 60 minutes and prints on Letter or A4
          paper. An answer key with worked steps follows the problems. The
          areas, the level and the lesson can each be chosen, and the next
          workbook avoids what the last ones printed.
        </p>
      </section>
      <section className="library-links" aria-labelledby={GUIDES_ID}>
        <h2 id={GUIDES_ID}>Where to begin</h2>
        <ul>
          <li>
            <a href={guidePagePath("placement")}>Free math placement test</a>
          </li>
          <li>
            <a href={guidePagePath("algebra")}>How to learn algebra</a>
          </li>
          <li>
            <a href={guidePagePath("math-ai")}>Math AI, checked by code</a>
          </li>
        </ul>
      </section>
      <TryPanel heading="What AMP adds to a workbook" />
    </>
  );
}

/* ---- Guides ----------------------------------------------------------------- */

/** One problem from the start of each band the placement offers. */
const placementBands: readonly [VisitStart, GradeBand][] = [
  ["k-2", "1"],
  ["3-5", "4"],
  ["6-8", "7"],
  ["algebra-1", "algebra-1"],
  ["geometry", "geometry"],
  ["algebra-2", "algebra-2"],
  ["precalculus", "precalculus"],
];

/** The first practice problem in a band's sample: work at the band's own
 * level, as a placement asks it. */
export function placementSamples() {
  return placementBands.map(([start, band]) => {
    const { spec, problems } = gradeSample(band);
    let at = 0;
    for (const section of spec.sections) {
      if (section.kind === "practice") break;
      at += section.items.length;
    }
    return { start, band, problem: problems[at]! };
  });
}

function PlacementView({ page }: { page: GuidePage }) {
  const samples = placementSamples();
  const starts = Object.values(visitStartNames);
  const answersWord = visitAnswersWord();
  return (
    <>
      <header className="library-intro">
        <h1>{page.heading}</h1>
        <p className="library-lead">
          {answersWord[0]!.toUpperCase() + answersWord.slice(1)} questions show
          where math practice should start, from kindergarten to precalculus.
        </p>
        <IntroAction note="Free. No account needed." />
      </header>
      <section className="library-section" aria-labelledby="how-it-works">
        <h2 id="how-it-works">How it works</h2>
        <ol className="library-parts">
          <li>
            <strong>Choose where to start</strong>
            <span>
              {starts.slice(0, -1).join(", ")}, or {starts.at(-1)}.
            </span>
          </li>
          <li>
            <strong>Answer {answersWord} questions</strong>
            <span>
              They are the first questions a new learner answers in AMP, with
              the same hints and lessons. Each answer moves the estimate.
            </span>
          </li>
          <li>
            <strong>See the starting point</strong>
            <span>
              One pathway for each area of math:{" "}
              {listed(areas.map((area) => area.title))}. It shows where practice
              starts, not a grade, and it climbs from there.
            </span>
          </li>
          <li>
            <strong>Keep it with a free account</strong>
            <span>
              The answers are kept, and practice picks up right there. Until
              then they stay in this browser for {VISIT_DAYS} days.
            </span>
          </li>
        </ol>
      </section>
      <section className="library-section" aria-labelledby="questions">
        <h2 id="questions">Questions like these</h2>
        <p>
          One problem from the start of each place to begin, made by AMP’s
          problem generator. Work it on paper, then check.
        </p>
        <ol className="library-problems">
          {samples.map((sample, i) => (
            <CheckedProblem
              key={sample.start}
              problem={sample.problem}
              number={i + 1}
              label={visitStartNames[sample.start]}
            />
          ))}
        </ol>
      </section>
      <section className="library-links" aria-labelledby="practice-by-grade">
        <h2 id="practice-by-grade">Practice by grade</h2>
        <ul>
          {worksheetPages().map((grade) => (
            <li key={grade.band}>
              <a href={grade.path}>{gradeSubject(grade.band)}</a>
              <span className="library-note"> · sample workbook</span>
            </li>
          ))}
        </ul>
      </section>
      <TryPanel heading="What AMP does after the placement" />
    </>
  );
}

/** A problem type that reads well as one worked problem: algebra's
 * two-step equations, the middle of the path. */
const AI_SAMPLE_SKILL = "two-step-equations";

function MathAiView({ page }: { page: GuidePage }) {
  const skill = skillById.get(AI_SAMPLE_SKILL)!;
  const example = workedExamples(
    skill.id,
    templates.filter((template) => template.skillId === skill.id),
  )[0];
  const films = libraryFilms();
  return (
    <>
      <header className="library-intro">
        <h1>{page.heading}</h1>
        <p className="library-lead">
          AMP is a complete math course, from kindergarten to precalculus. It
          was built with AI and is checked by code. It reads every answer and
          chooses what comes next.
        </p>
        <IntroAction />
      </header>
      <section className="library-section" aria-labelledby="built">
        <h2 id="built">Built with AI, checked by code</h2>
        <p>
          Generative AI wrote AMP’s problem types, lessons, hints and films.
          Each problem type is a small program: it makes a new problem every
          time and works out its answer and steps. So answers are checked
          exactly, and the steps always match the problem.
        </p>
        <ul className="library-facts">
          <li>
            <strong>{skills.length}</strong>
            <span>skills, from counting to precalculus</span>
          </li>
          <li>
            <strong>{templates.length.toLocaleString("en-US")}</strong>
            <span>problem types, each making new problems</span>
          </li>
          <li>
            <strong>{films.length}</strong>
            <span>lesson films</span>
          </li>
        </ul>
      </section>
      <section className="library-section" aria-labelledby="adapts">
        <h2 id="adapts">How it adapts</h2>
        <ul className="library-parts">
          {PITCH_POINTS.map((point) => (
            <li key={point.title}>
              <strong>{point.title}</strong>
              <span>{point.text}</span>
            </li>
          ))}
          <li>
            <strong>Help that teaches</strong>
            <span>
              A hint gives the first step, never the answer. An answer after a
              hint counts as helped, not learned.
            </span>
          </li>
        </ul>
      </section>
      {example && (
        <section className="library-section" aria-labelledby="worked">
          <h2 id="worked">One problem, worked</h2>
          <p>
            From <a href={skillPath(skill.id)}>{skill.title}</a>. Every problem
            in AMP comes with steps like these.
          </p>
          <LessonSheet as="div">
            <ExampleSheet lesson={example} />
          </LessonSheet>
        </section>
      )}
      <section className="library-links" aria-labelledby="start-here">
        <h2 id="start-here">Start here</h2>
        <ul>
          <li>
            <a href={guidePagePath("placement")}>Free math placement test</a>
          </li>
          <li>
            <a href={WORKSHEETS_PATH}>Math worksheets by grade</a>
          </li>
          <li>
            <a href={guidePagePath("algebra")}>How to learn algebra</a>
          </li>
          <li>
            <a href="/pathways">The map of math skills</a>
          </li>
        </ul>
      </section>
      <TryPanel heading="Try AMP free" points={false} />
    </>
  );
}

/** The bands the algebra path is told in; earlier skills sit before them. */
const ALGEBRA_STAGES: readonly GradeBand[] = [
  "6",
  "7",
  "8",
  "algebra-1",
  "algebra-2",
];
const ALGEBRA_EXAMPLE = "one-step-equations";

function AlgebraView({ page }: { page: GuidePage }) {
  const path = algebraSkills();
  const early = path.filter(
    (skill) => !ALGEBRA_STAGES.includes(skill.gradeBand),
  );
  const films = filmsFor(path);
  const firstSkill = skillById.get(ALGEBRA_EXAMPLE)!;
  const example = workedExamples(
    firstSkill.id,
    templates.filter((template) => template.skillId === firstSkill.id),
  )[0];
  return (
    <>
      <header className="library-intro">
        <h1>{page.heading}</h1>
        <p className="library-lead">
          Algebra is built in layers, and each skill needs the ones before it.
          Here is the path through AMP’s curriculum, from first equations to
          Algebra 2, with a free lesson for every step.
        </p>
        <IntroAction />
      </header>
      <section className="library-section" aria-labelledby="method">
        <h2 id="method">How to learn each step</h2>
        <ol className="library-parts">
          <li>
            <strong>Read the lesson</strong>
            <span>Each step’s page has a lesson and worked examples.</span>
          </li>
          <li>
            <strong>Watch the film</strong>
            <span>{films.length} lesson films cover these steps.</span>
          </li>
          <li>
            <strong>Work problems on paper</strong>
            <span>Then check each one against its worked steps.</span>
          </li>
          <li>
            <strong>Come back later</strong>
            <span>
              In AMP, earlier skills come back at growing intervals, mixed with
              new work.
            </span>
          </li>
        </ol>
      </section>
      {example && (
        <section className="library-section" aria-labelledby="first-step">
          <h2 id="first-step">A first step, worked</h2>
          <p>
            From <a href={skillPath(firstSkill.id)}>{firstSkill.title}</a>,{" "}
            {gradeName(firstSkill.gradeBand)}.
          </p>
          <LessonSheet as="div">
            <ExampleSheet lesson={example} />
          </LessonSheet>
        </section>
      )}
      <section className="library-section" aria-labelledby="path">
        <h2 id="path">The algebra path</h2>
        <p>{path.length} skills, in order. Each links to its lesson.</p>
        {early.length > 0 && (
          <details className="library-more">
            <summary>Before 6th grade: {early.length} skills</summary>
            <SkillList list={early} />
          </details>
        )}
        {ALGEBRA_STAGES.map((band) => {
          const stage = path.filter((skill) => skill.gradeBand === band);
          return (
            stage.length > 0 && (
              <section key={band} aria-labelledby={`stage-${band}`}>
                <h3 id={`stage-${band}`}>{gradeName(band)}</h3>
                <SkillList list={stage} />
              </section>
            )
          );
        })}
      </section>
      {films.length > 0 && (
        <section className="library-section" aria-labelledby="algebra-films">
          <h2 id="algebra-films">Algebra lesson films</h2>
          <FilmList films={films} />
          <p>
            <a href={FILMS_PATH}>Every lesson film</a>
          </p>
        </section>
      )}
      <TryPanel heading="Learn algebra with AMP" />
    </>
  );
}

const guideViews: Record<
  GuidePage["guide"],
  (props: { page: GuidePage }) => ReactNode
> = {
  placement: PlacementView,
  "math-ai": MathAiView,
  algebra: AlgebraView,
};

/* ---- Documents -------------------------------------------------------------- */

/** A search page's structured data: what the page is, and its breadcrumbs. */
export function searchPageData(page: SearchPage) {
  const url = absoluteUrl(page.path);
  const own =
    page.kind === "worksheet"
      ? {
          "@type": "LearningResource",
          "@id": `${url}#worksheets`,
          name: page.heading,
          description: page.description,
          url,
          inLanguage: "en",
          isAccessibleForFree: true,
          educationalLevel: page.gradeName,
          learningResourceType: ["Worksheet", "Practice problem", "Answer key"],
          hasPart: page.skills.map((skill) => ({
            "@id": `${absoluteUrl(skillPath(skill.id))}#lesson`,
          })),
          publisher: { "@id": ORGANIZATION_ID },
        }
      : page.kind === "hub"
        ? {
            "@type": "CollectionPage",
            "@id": `${url}#page`,
            name: page.heading,
            description: page.description,
            url,
            inLanguage: "en",
            hasPart: worksheetPages().map((grade) => ({
              "@id": `${absoluteUrl(grade.path)}#worksheets`,
            })),
            publisher: { "@id": ORGANIZATION_ID },
          }
        : {
            "@type": "WebPage",
            "@id": `${url}#page`,
            name: page.heading,
            description: page.description,
            url,
            inLanguage: "en",
            publisher: { "@id": ORGANIZATION_ID },
          };
  return {
    "@context": "https://schema.org",
    "@graph": [own, breadcrumbData(page)],
  };
}

export function SearchPageView({ page }: { page: SearchPage }) {
  if (page.kind === "worksheet") return <WorksheetPageView page={page} />;
  if (page.kind === "hub") return <WorksheetHubView page={page} />;
  const View = guideViews[page.guide];
  return <View page={page} />;
}

/** The whole document of a search page. */
export function renderSearchPage(
  page: SearchPage,
  assets: LibraryAssets,
  image: ShareImage,
): string {
  return renderLibraryDocument({
    page,
    assets,
    image,
    data: searchPageData(page),
    view: <SearchPageView page={page} />,
  });
}

/** The search page at a path, if any. */
export const searchPageAt = (path: string) =>
  searchPages().find((page) => page.path === path);
