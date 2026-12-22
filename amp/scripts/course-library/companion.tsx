import { studentChecks } from "../../src/curriculum/investigation-checks";
/** Native lesson and practice editions. Run with node --import tsx and an output directory. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { chromium } from "playwright";
import { secureChromium } from "../../browser-security.mjs";
import { courses } from "../../src/curriculum/courses";
import { upperMath } from "../../src/curriculum/alignment/upper-math";
import { templateGrade } from "../../src/learning/item-calibration";
import { skills, standards } from "../../src/curriculum/catalog";
import { problemLesson } from "../../src/content/problem-lessons";
import { printMathCss } from "../../src/content/print-fonts";
import {
  PrintMathProse,
  PrintMathText as Text,
} from "../../src/content/PrintMathText";
import {
  PrintExerciseBody,
  printFitCss,
  printTokens,
  publicationCss,
} from "../../src/content/print-exercise";
import { displayMathFitScript } from "../../src/content/display-math-styles";
import { generateProblem, gradeAnswer, templates } from "../../src/math/engine";
import { Figure } from "../../src/web/Figure";
import { readingExample } from "../../src/library/problems";
import { absoluteUrl, skillPath } from "../../src/library/catalog";

import {
  objectives,
  stateChecks,
} from "../../src/curriculum/precalculus-audit";
import { labs } from "../../src/curriculum/precalculus-labs";
import { frqPoints } from "../../src/curriculum/precalculus-evidence";

const out = process.argv[2];
if (!out) throw Error("Choose an output directory");
mkdirSync(resolve(out), { recursive: true });
const save = (name: string, data: Buffer | string) =>
  writeFileSync(join(out, name), data);
const nodes = new Map(skills.map((s) => [s.id, s]));
const types = new Map(templates.map((t) => [t.id, t]));
const css =
  printMathCss() +
  printTokens() +
  publicationCss +
  printFitCss +
  `
@page {size:letter;margin:0}
body {margin:0;color:#173833;font-size:11pt;line-height:1.45}
.sheet {box-sizing:border-box;width:8.5in;height:10.99in;break-after:page;padding:.62in .72in;position:relative}
.sheet:last-child{break-after:auto}
header,footer,.tag{color:#22665a;font:bold 9pt/1.3 Arial,sans-serif;letter-spacing:.08em;text-transform:uppercase}
header{margin-bottom:15px;border-color:#88b9ac}
footer{position:absolute;bottom:.42in;right:.72in;left:.72in;display:flex;justify-content:space-between}
h1,h2,h3,p,ol,ul{margin:0 0 10px}h1{font:normal 23pt/1.15 Georgia,serif}
h2{font:normal 17pt/1.23 Georgia,serif}h3{font:bold 11pt/1.3 Arial,sans-serif;color:#1a6254;margin-top:14px}
ol,ul{padding-left:24px}
a{color:inherit;text-decoration:underline;text-decoration-color:#84b4a5;text-underline-offset:3px}
.callout{background:#edf6f3;padding:14px 18px;margin:12px 0;border-left:3px solid #3c8574}
.callout>*:last-child{margin-bottom:0}
.lead{font:normal 17pt/1.3 Georgia,serif}
.cover h1{font-size:33pt;margin:24px 0}
.contents{display:grid;grid-template-columns:36px 1fr 50px;align-items:baseline;border-bottom:1px solid #dee9e6;padding:7px 0}
.contents span:last-child{text-align:right}
.sheet .exercise{margin:16px 0;border:none;padding:0}
.sheet .exercise h2{font:normal 11pt/1.45 Arial,sans-serif}
.sheet .exercise h2 b{font-weight:bold}
.sheet .figure,.sheet .scene-figure{margin:12px auto;max-height:3.4in}
.sheet svg{max-width:100%;max-height:3.4in}
.sheet .writing{min-height:1.3in}
.compact{line-height:1.27}
.compact p,.compact h1,.compact h2,.compact h3,.compact ol,.compact li,.compact .figure,.compact .scene-figure,.compact .exercise,.compact .callout{margin-top:4px;margin-bottom:5px}
.compact svg,.compact .scene-figure,.compact .figure{max-height:2.55in}
.compact .callout{padding:7px 11px}
.compact .exercise h2{line-height:1.27}
.sheet .ruled{background:repeating-linear-gradient(transparent 0 32px,#ccdcd8 32px 33px);height:165px}
`;
function pair(id: string) {
  const lesson = problemLesson(
    id,
    id === "fd-tour-gap" ? "library" : "course-example",
  );
  const sample = readingExample(lesson);
  let practice = generateProblem(id, "course-practice");
  // The same generator can also ask for a derivation of the quadratic
  // formula. Pair this factoring lesson with a factoring exercise.
  // Identical stems can introduce different option sets or graphs.
  const differentOptions = () => {
    const r = practice.public.response;
    if (
      (r.kind !== "choice" && r.kind !== "multi-select") ||
      !lesson.example.choices
    )
      return false;
    return r.options.some((o) => !lesson.example.choices!.includes(o.label));
  };
  const suitable = () =>
    (practice.public.prompt !== sample.prompt ||
      differentOptions() ||
      (practice.public.figure &&
        JSON.stringify(practice.public.figure) !==
          JSON.stringify(sample.figure) &&
        practice.explanation.join(" ") !== sample.steps.join(" "))) &&
    (id !== "solve-justify-quadratic" ||
      practice.public.prompt.includes("by factoring"));
  for (let i = 0; !suitable() && i < 32; i++)
    practice = generateProblem(id, "course-practice-" + i);
  if (!suitable()) throw Error("No distinct practice for " + id);
  if (!gradeAnswer(practice, practice.answer)) throw Error("Grading " + id);
  const skill = nodes.get(types.get(id)!.skillId)!;
  return { id, lesson, sample, practice, skill };
}
const csv = (rows: string[][]) =>
  rows
    .map((r) =>
      r
        .map(
          (v) =>
            '"' + v.replace(/^(\s*[+@=-])/, "'$1").replaceAll('"', '""') + '"',
        )
        .join(","),
    )
    .join("\r\n") + "\r\n";
const alignment = upperMath({ skills, standards, families: templates });
const browser = await secureChromium(chromium, { trustedBuild: true }).launch({
  headless: true,
});
try {
  for (const [slug, guide] of Object.entries(courses)) {
    if (process.argv[3] && process.argv[3] !== slug) continue;
    const units = guide.units.map((u) => ({
      ...u,
      pairs: u.templateIds.map(pair),
    }));
    const contents = units.map((u, i) => ({
      number: i + 1,
      title: u.title,
      page:
        2 +
        units
          .slice(0, i)
          .reduce(
            (a, v) =>
              a + 1 + Math.ceil(v.pairs.length / 15) + 2 * v.pairs.length,
            0,
          ),
    }));
    const locations = new Map<string, string>();
    const briefs = [
      [
        "Unit",
        "Type",
        "Lesson",
        "Opening question",
        "Visual",
        "Worked reasoning",
        "Watch for",
        "Check",
        "Answer",
        "Reasoning",
      ],
    ];
    for (const teacher of [false, true]) {
      const label = teacher ? "Teacher guide" : "Student book";
      const pages: React.ReactNode[] = [];
      function sheet(title: string, children: React.ReactNode) {
        const n = pages.length + 1;
        pages.push(
          <div key={n} className="sheet" id={"page-" + n}>
            <header>
              <span>Adaptive Math Pathways</span>
              <span>{label}</span>
            </header>
            <main>{children}</main>
            <footer>
              <span>{title}</span>
              <span>{n}</span>
            </footer>
          </div>,
        );
      }
      sheet(
        guide.title,
        <div className="cover">
          <h1>{guide.title}</h1>
          <p className="lead">
            {teacher
              ? "Choose an entry point using the review skills. Ask students to explain a second case before moving on."
              : "Use the unit questions to choose a starting point. Try each example before reading its solution."}
          </p>
          {contents.map((c) => (
            <div className="contents" key={c.number}>
              <span>{c.number}</span>
              <a href={"#page-" + c.page}>{c.title}</a>
              <span>{c.page}</span>
            </div>
          ))}
          <div className="callout">
            {teacher
              ? "The facing practice pages match the student edition by page number. Ask for a prediction first. Offer the hint only after an attempt. Use the unit task to check reasoning independently."
              : "Each lesson includes a worked example and a fresh problem. Write your reasoning on paper. Follow a lesson title to open the skill in AMP."}
          </div>
          <p>
            For mixed practice, search for {guide.title} in AMP Pathways. Select
            a skill to focus on it. Return to mixed practice to revisit earlier
            ideas.
          </p>
        </div>,
      );
      for (const [i, u] of units.entries()) {
        const unit = "Unit " + (i + 1);
        const firstLesson = pages.length + 1 + Math.ceil(u.pairs.length / 15);
        for (let start = 0; start < u.pairs.length; start += 15) {
          sheet(
            guide.title,
            <>
              <p className="tag">
                Semester {u.semester} · {unit}
              </p>
              <h1>{u.title}</h1>
              <p className="lead">{u.question}</p>
              <h3>Skills to revisit</h3>
              <ul>
                {u.review.map((id) => (
                  <li key={id}>
                    <a href={absoluteUrl(skillPath(id))}>
                      {nodes.get(id)!.title}
                    </a>
                  </li>
                ))}
              </ul>
              <h3>Lessons and practice</h3>
              {u.pairs.slice(start, start + 15).map(({ id, lesson }, j) => (
                <div key={id} className="contents">
                  <span>{start + j + 1}</span>
                  <a href={"#page-" + (firstLesson + 2 * (start + j))}>
                    {lesson.title}
                  </a>
                  <span>{firstLesson + 2 * (start + j)}</span>
                </div>
              ))}
            </>,
          );
        }
        for (const [
          j,
          { id, lesson, sample, practice, skill },
        ] of u.pairs.entries()) {
          const tag = unit + " · Lesson " + (j + 1);
          locations.set(id, String(pages.length + 1));
          if (!teacher)
            briefs.push([
              u.title,
              id,
              lesson.title,
              sample.prompt,
              sample.figure?.kind === "scene"
                ? [
                    sample.figure.scene.title,
                    ...(sample.figure.scene.steps ?? []).map(
                      (step) => step.caption,
                    ),
                  ]
                    .filter(Boolean)
                    .join(" → ") || lesson.goal
                : lesson.goal,
              sample.steps.join(" "),
              lesson.watch ?? "",
              practice.public.prompt,
              practice.answer,
              practice.explanation.join(" "),
            ]);
          sheet(
            guide.title,
            <>
              <p className="tag">{tag}</p>
              <h1>
                <a href={absoluteUrl(skillPath(skill.id)) + "#lesson-" + id}>
                  {lesson.title}
                </a>
              </h1>
              {(lesson.intuition ?? lesson.goal)
                .split(/\n\n/)
                .map((text, k) => (
                  <p key={k}>
                    <Text text={text} />
                  </p>
                ))}
              <h3>Worked example</h3>
              <p>
                <Text text={sample.prompt} />
              </p>
              {sample.sentence && (
                <p>
                  <Text text={sample.sentence} />
                </p>
              )}
              {lesson.example.choices && (
                <ul>
                  {lesson.example.choices.map((v, k) => (
                    <li key={k}>
                      <Text text={v} />
                    </li>
                  ))}
                </ul>
              )}
              {sample.figure && <Figure figure={sample.figure} />}
              <ol>
                {sample.steps.map((s, k) => (
                  <li key={k}>
                    <Text text={s} />
                  </li>
                ))}
              </ol>
              <div className="callout">
                <b>Answer </b>
                <Text text={sample.answer} />
              </div>
            </>,
          );
          sheet(
            guide.title,
            <>
              <p className="tag">{tag}</p>
              <h2>
                {teacher
                  ? "Teaching notes and solution"
                  : "Method and practice"}
              </h2>
              {!teacher && (
                <ol>
                  {lesson.method.map((s, k) => (
                    <li key={k}>
                      <Text text={s} />
                    </li>
                  ))}
                </ol>
              )}
              {lesson.watch && (
                <div className="callout">
                  <b>Watch for </b>
                  <Text text={lesson.watch} />
                </div>
              )}
              {!teacher && lesson.principle && (
                <p>
                  <Text text={lesson.principle} />
                </p>
              )}
              <h3>{teacher ? "Worked solution" : "Try it"}</h3>
              <div
                className={
                  teacher ? "exercise exercise--solutions" : "exercise"
                }
              >
                <PrintExerciseBody
                  number={1}
                  numberLabel={<></>}
                  problem={practice}
                  solutions={teacher}
                />
              </div>
              {teacher && practice.hint && (
                <p>
                  <b>Hint </b>
                  <Text text={practice.hint} />
                </p>
              )}
            </>,
          );
        }
        sheet(
          guide.title,
          <>
            <p className="tag">{unit} · Apply it</p>
            <h1>{u.question}</h1>
            <div className="callout">{u.task}</div>
            {teacher ? (
              <>
                <h3>Reasoning to expect</h3>
                <p>{u.solution}</p>
                <h3>Give one point for each piece of evidence</h3>
              </>
            ) : (
              <>
                <div className="ruled" />
                <h3>Check your work</h3>
              </>
            )}
            <ul>
              {(teacher ? u.rubric : studentChecks(u)).map((r, k) => (
                <li key={k}>{r}</li>
              ))}
            </ul>
          </>,
        );
      }
      if (slug === "precalculus")
        for (const lab of labs) {
          sheet(
            guide.title,
            <>
              <p className="tag">Independent investigation · {lab.id}</p>
              <h1>{lab.title}</h1>
              <div className="callout">
                <Text text={lab.prompt} />
              </div>
              {teacher ? (
                <>
                  <h3>Worked reasoning</h3>
                  <p>
                    <Text text={lab.key} />
                  </p>
                </>
              ) : (
                <>
                  <div className="ruled" />
                  <div className="ruled" />
                </>
              )}
              <h3>{teacher ? "Evidence to collect" : "Check your work"}</h3>
              <p>{lab.check}</p>
            </>,
          );
        }
      if (teacher)
        for (let i = 0; i < guide.benchmarks.length; i += 5) {
          sheet(
            guide.title,
            <>
              <h1>Evidence by objective</h1>
              <p>
                <a href={guide.sourceUrl}>{guide.source}</a>
              </p>
              <p>
                Use the pages for practice. Check the requested explanation or
                demonstration separately.
              </p>
              {guide.benchmarks.slice(i, i + 5).map((b) => (
                <div key={b.id}>
                  <h3>
                    {b.id} · {b.goal}
                  </h3>
                  <p>{b.teacherEvidence}</p>
                  <p>
                    Lesson pages{" "}
                    {b.templateIds.map((id) => locations.get(id)).join(", ")}
                  </p>
                </div>
              ))}
            </>,
          );
        }
      const html =
        "<!doctype html>" +
        renderToStaticMarkup(
          <html lang="en">
            <head>
              <meta charSet="UTF-8" />
              <title>{guide.title + " · " + label}</title>
              <style>{css}</style>
            </head>
            <body>
              <PrintMathProse.Provider value={true}>
                {pages}
              </PrintMathProse.Provider>
            </body>
          </html>,
        );
      const page = await browser.newPage();
      await page.route("**/*", (r) => r.abort());
      await page.setContent(html);
      await page.addScriptTag({
        content: displayMathFitScript + "\nfitDisplayMath(document);",
      });
      const diagnostics = await page.evaluate(async () => {
        await document.fonts.ready;
        const diagnostics = [];
        // Keep the book and key in lockstep. Detailed proofs that would
        // require small print get their own linked page after the key.
        const sheets = Array.from(
          document.querySelectorAll<HTMLElement>(".sheet"),
        );
        for (const [i, sheet] of sheets.entries()) {
          const m = sheet.querySelector("main")!;
          const limit = 891;
          if (m.getBoundingClientRect().height > limit) {
            m.classList.add("compact");
          }
          let scale = 1;
          while (m.getBoundingClientRect().height > limit && scale > 0.65) {
            scale -= 0.01;
            m.style.zoom = String(scale);
          }
          const proof = m.querySelector(".exercise--solutions > ol");
          if (scale < 0.78 && proof) {
            const n = sheets.length + 1;
            const extra = sheet.cloneNode(true) as HTMLElement;
            extra.id = "page-" + n;
            const target = extra.querySelector("main")!;
            const heading = document.createElement("h2");
            const link = document.createElement("a");
            link.href = "#page-" + (i + 1);
            link.textContent = "Reasoning for page " + (i + 1);
            heading.append(link);
            target.replaceChildren(heading, proof);
            target.style.zoom = "1";
            extra.querySelector("footer span:last-child")!.textContent =
              String(n);
            document.body.append(extra);
            sheets.push(extra);
            const reference = document.createElement("a");
            reference.href = "#page-" + n;
            reference.textContent = "See the full reasoning on page " + n + ".";
            m.append(reference);
            scale = 1;
            m.style.zoom = "1";
            while (m.getBoundingClientRect().height > limit && scale > 0.65) {
              scale -= 0.01;
              m.style.zoom = String(scale);
            }
          }
          diagnostics.push({
            page: i + 1,
            scale: Math.round(scale * 100),
            overflow: m.scrollWidth - m.clientWidth,
            height: m.getBoundingClientRect().height,
          });
        }
        return diagnostics;
      });
      const name = slug + (teacher ? "-teacher" : "-student");
      const bad = diagnostics.filter(
        (d) => d.scale < 78 || d.overflow > 2 || d.height > 892,
      );
      console.log(name, diagnostics.length, "pages", JSON.stringify(bad));
      save(
        name + ".pdf",
        await page.pdf({
          format: "Letter",
          printBackground: true,
          preferCSSPageSize: true,
          tagged: true,
          outline: true,
        }),
      );
      await page.close();
      if (bad.length) process.exitCode = 1;
    }
    if (slug === "precalculus") {
      save(
        "precalculus-objectives.csv",
        csv([
          ["Objective", "Link", "Practice", "Teacher check"],
          ...objectives.map((o) => [
            o.id,
            o.level,
            o.templateIds.join(" | "),
            o.check,
          ]),
        ]),
      );
      save(
        "precalculus-state-checks.csv",
        csv([
          ["Florida", "Texas", "Practice", "Prompt", "Teacher key"],
          ...stateChecks.map((o) => [
            o.florida.join(" | "),
            o.texas.join(" | "),
            o.templateIds.join(" | "),
            o.prompt,
            o.key,
          ]),
        ]),
      );
      save(
        "precalculus-released.csv",
        csv([
          [
            "Year",
            "Question",
            "Point",
            "Topic",
            "Rehearsal",
            "Problem types",
            "Written evidence",
          ],
          ...frqPoints.map((o) => [
            String(o.year),
            String(o.question),
            o.point,
            o.topic,
            o.rehearsal,
            o.templateIds.join(" | "),
            o.evidence,
          ]),
        ]),
      );
    }
    save(slug + "-outlines.csv", csv(briefs));
    save(
      slug + "-standards.csv",
      csv([
        [
          "Framework",
          "Reference",
          "Standard",
          "Learning goal",
          "Problem types",
          "Book pages",
          "Teacher evidence",
        ],
        ...guide.benchmarks.map((b) => [
          guide.source,
          guide.sourceUrl,
          b.id,
          b.goal,
          b.templateIds.join(" | "),
          b.templateIds.map((id) => locations.get(id)!).join(", "),
          b.teacherEvidence ?? "",
        ]),
      ]),
    );
    const plan = alignment.courses.find((c) => c.id === slug)!;
    const review = plan.nodes.filter((n) => n.targetShares);
    const totals = review.map((n) =>
      Object.values(n.targetShares!).reduce((a, b) => a + b, 0),
    );
    save(
      slug + "-practice.csv",
      csv([
        [
          "Book page",
          "Lesson",
          "Type",
          "Generator version",
          "Skill",
          "Immediate prerequisites",
          "Editorial entry level",
          "AMP",
          ...review.map((n) => n.label + " (initial fraction)"),
        ],
        ...units.flatMap((unit) =>
          unit.templateIds.map((id) => {
            const t = types.get(id)!;
            return [
              locations.get(id)!,
              t.title,
              id,
              String(t.version),
              t.skillId,
              nodes.get(t.skillId)!.prerequisites.join(" | "),
              String(templateGrade(t, nodes)),
              absoluteUrl("/pathways?lesson=" + id),
              ...review.map((n, i) =>
                String((n.targetShares![id] ?? 0) / totals[i]!),
              ),
            ];
          }),
        ),
      ]),
    );
  }
} finally {
  await browser.close();
}
