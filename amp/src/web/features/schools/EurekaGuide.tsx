import {
  Link,
  notFound,
  useLoaderData,
  useNavigate,
} from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useSessionOrNull, forSession } from "../../lib/session";
import { queryClient, meOptions, sessionOptions } from "../../lib/query";
import { logAhead } from "../../lib/ahead";
import { skillPagePath } from "../../nav/links";
import { publicOrigin } from "../../app/route-head";
import { buttonClass } from "../../ui/Button";
import { Page } from "../../ui/Page";
import { Select } from "../../ui/Select";
import { CopyButton } from "../school/parts";
import { practiceParams } from "../spaces/identity";
import { PublicFrame } from "./PublicFrame";
import {
  books,
  lessonCount,
  lessonFor,
  studentBook,
  type Grade,
} from "./eureka-math";
import styles from "./EurekaGuide.module.css";

const guide = "/schools/eureka-math/{-$lesson}";
export async function loadGuide(key?: string) {
  const found = lessonFor(key);
  if (!found) throw notFound();
  const { grade, unit, lesson } = found;
  // Only a school student's tab needs an account to choose a practice link.
  const session = await queryClient
    .ensureQueryData(sessionOptions)
    .catch((error: unknown) =>
      logAhead("The session didn't load ahead", error),
    );
  if (session && session.accountId.startsWith("school:")) {
    await queryClient
      .ensureQueryData(meOptions(session))
      .catch((error: unknown) =>
        logAhead("The student's practice didn't load ahead", error),
      );
  }
  return {
    ...found,
    documentTitle: `Grade ${grade}, Module ${unit}, Lesson ${lesson} · Eureka Math practice | AMP`,
  };
}

function Picker({
  label,
  values,
  value,
  change,
}: {
  label: string;
  values: number[];
  value: number;
  change: (n: number) => void;
}) {
  return (
    <div className={styles.picker}>
      <span>{label}</span>
      <Select
        aria-label={label}
        value={String(value)}
        onValueChange={(v) => change(Number(v))}
      >
        {values.map((n) => (
          <option key={n} value={String(n)}>
            {n}
          </option>
        ))}
      </Select>
    </div>
  );
}

const numbers = (count: number) =>
  Array.from({ length: count }, (_, i) => i + 1);

// Keep a measurement together at the end of a line on a phone.
const measure = (s: string) =>
  s.replace(/(\d) (km|cm|m|kg|g|mL|L|ft|in|lb|oz)(?=[²³]?[^a-zA-Z]|$)/g, "$1\u00a0$2");

export function EurekaGuide() {
  const {
    grade,
    unit,
    lesson,
    book,
    first,
    last,
    target,
    review,
    question,
    explanation,
  } = useLoaderData({ from: guide });
  const move = useNavigate();
  const session = useSessionOrNull();
  const student = session?.accountId.startsWith("school:") ? session : null;
  const me = useQuery(forSession(student, meOptions)).data;
  const learnerId =
    me?.signedIn &&
    me.account.kind === "student" &&
    me.account.id === student?.accountId
      ? me.family.learners.find(
          (l) => l.canPractice && me.learners.some((own) => own.id === l.id),
        )?.id
      : undefined;
  const go = (g: Grade, m: number, l: number) =>
    void move({
      to: guide,
      params: { lesson: `${g}-${m}-${l}` },
      resetScroll: false,
    });
  const key = `${grade}-${unit}-${lesson}`;
  const url = `${window.location.origin}/schools/eureka-math/${key}`;
  return (
    <PublicFrame signIn={!session}>
      <Page width="full" className={styles.main}>
        <div className={styles.intro}>
          <h1 className={styles.title}>AMP alongside Eureka Math</h1>
          <p>
            Choose a lesson from the original 2015 edition to practice one skill
            from class.
          </p>
        </div>
        <div className={styles.choices}>
          <Picker
            label="Grade"
            value={grade}
            values={[4, 5]}
            change={(n) => go(n as Grade, 1, 1)}
          />
          <Picker
            label="Module"
            value={unit}
            values={numbers(books[grade].length)}
            change={(m) => go(grade, m, 1)}
          />
          <Picker
            label="Lesson"
            value={lesson}
            values={numbers(lessonCount(book))}
            change={(l) => go(grade, unit, l)}
          />
        </div>
        <div className={styles.body} aria-live="polite">
          <section className={styles.plan}>
            <p className={styles.module}>
              {book.title} ·{" "}
              {first === last ? `Lesson ${first}` : `Lessons ${first}–${last}`}
            </p>
            <h2>{target.title}</h2>
            <div className={styles.actions}>
              {learnerId ? (
                <Link
                  className={buttonClass("primary")}
                  to="/$"
                  params={practiceParams(learnerId, { template: target.id })}
                >
                  Practice
                </Link>
              ) : (
                !student && (
                  <CopyButton
                    key={key}
                    primary
                    label="Copy lesson link"
                    text={url}
                    shareUrl={url}
                  />
                )
              )}
              <a
                href={skillPagePath(target.skill)}
                className={buttonClass("secondary")}
              >
                Explore the skill
              </a>
            </div>
            {!student && (
              <p className={styles.instructions}>
                Share with your class. Students with practice access can open
                the link in their signed-in AMP tab and choose Practice.
              </p>
            )}
            <div className={styles.review}>
              <h3>Review first</h3>
              {learnerId ? (
                <Link
                  to="/$"
                  params={practiceParams(learnerId, { template: review.id })}
                >
                  {review.title} →
                </Link>
              ) : (
                <a href={skillPagePath(review.skill)}>{review.title} →</a>
              )}
            </div>
          </section>
          <section className={styles.check}>
            <h3>After practice</h3>
            <p>{measure(question)}</p>
            <details key={key}>
              <summary>Check the reasoning</summary>
              <p>{measure(explanation)}</p>
            </details>
          </section>
        </div>
        {!student && (
          <section className={styles.use}>
            <h3>Teaching with the guide</h3>
            <p>
              Use the lesson’s models and discussion in class. If students get
              stuck, try the review skill first. Ask them to explain the check
              on paper before opening the answer. Then return to mixed practice
              to see whether they recognize the idea on their own.
            </p>
            <p>
              For optional practice after school or on weekends, send families
              the lesson link or a printed worksheet from the student’s AMP
              workbook. Ask the student to explain one problem to someone at
              home.
            </p>
            <p>
              Lesson numbers follow Great Minds’{" "}
              <a href={studentBook(grade, unit, lesson)}>
                Eureka Math student workbook, grade {grade}, module {unit},
                lesson {lesson} (PDF)
              </a>
              . Eureka Math² has a different sequence.
            </p>
            <a href={guideSheet} download="amp-eureka-math-grades-4-5.csv">
              Download both grades (CSV)
            </a>
          </section>
        )}
      </Page>
    </PublicFrame>
  );
}

// One row per lesson so a teacher can filter a planning sheet by number.
const guideSheet = (() => {
  const rows = [
    [
      "Grade",
      "Module",
      "Lesson",
      "Module topic",
      "AMP skill",
      "Problem type",
      "Review",
      "Review skill",
      "Check",
      "Reasoning",
      "Guide",
      "Original workbook",
    ],
  ];
  for (const grade of [4, 5] as const) {
    books[grade].forEach((book, i) => {
      for (let lesson = 1; lesson <= lessonCount(book); lesson++) {
        const id = `${grade}-${i + 1}-${lesson}`;
        const { target, review, question, explanation } = lessonFor(id)!;
        rows.push([
          String(grade),
          String(i + 1),
          String(lesson),
          book.title,
          target.skill,
          target.title,
          review.title,
          review.skill,
          question,
          explanation,
          `${publicOrigin}/schools/eureka-math/${id}`,
          studentBook(grade, i + 1, lesson),
        ]);
      }
    });
  }
  const csv = rows
    .map((row) =>
      row.map((item) => `"${item.replaceAll('"', '""')}"`).join(","),
    )
    .join("\r\n");
  return "data:text/csv;charset=utf-8," + encodeURIComponent("\uFEFF" + csv);
})();
